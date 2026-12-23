import { hydrate } from './repo'
import type { UserState } from './types'

/**
 * Accounts for local mode (no Supabase project). Each account has an email and a password,
 * stored in this browser only. Passwords are never stored: only a salted PBKDF2-SHA256 hash.
 * This keeps profiles apart and stops someone at the same browser walking straight in; it is
 * not a substitute for server-side accounts, which cloud mode provides.
 */

// The storage keys keep the app's original "pyquest" prefix on purpose: renaming them would hide every
// account and progress already saved in people's browsers. They are never shown to users.
const ACCOUNTS_KEY = 'pyquest:v1:accounts'
const SESSION_KEY = 'pyquest:v1:session'
const LEGACY_STATE_KEY = 'pyquest:v1:state'
const stateKey = (id: string) => `pyquest:v1:state:${id}`

const ITERATIONS = 210_000
export const MIN_PASSWORD = 8
const LOGIN_ERROR = 'That email or password is not right.'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const isEmail = (text: string): boolean => EMAIL.test(text.trim())

/** `email` is missing on accounts made before sign-up asked for one. */
interface Account { id: string; username: string; email?: string; googleSub?: string; salt: string; hash: string; iterations: number; createdAt: string }

// ── Storage helpers ───────────────────────────────────────────────────────
const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    try {
      return JSON.parse(raw) as T
    } catch (err) {
      // Keep a copy of unreadable data so a later write cannot destroy it for good.
      console.error(`Could not read ${key}; saving a backup copy`, err)
      // One backup per key: this runs on every read, so a fresh copy each time would fill storage.
      try {
        const backupKey = `${key}.corrupt`
        if (localStorage.getItem(backupKey) === null) localStorage.setItem(backupKey, raw)
      } catch { /* storage is full or blocked */ }
      return fallback
    }
  } catch (err) {
    console.error(`Could not read ${key}`, err)
    return fallback
  }
}

const write = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (err) {
    console.error(`Could not write ${key}`, err)
    throw new Error('Your browser blocked saving. Check that site storage is allowed.')
  }
}

const accounts = (): Account[] => {
  const list = read<unknown>(ACCOUNTS_KEY, [])
  // Valid JSON of the wrong shape must not crash start-up.
  return Array.isArray(list) ? list.filter((a): a is Account => typeof a === 'object' && a !== null && typeof (a as Account).id === 'string') : []
}
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// ── Hashing ───────────────────────────────────────────────────────────────
const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

const derive = async (password: string, salt: Uint8Array, iterations: number): Promise<string> => {
  if (!crypto?.subtle) throw new Error('Secure log-in needs HTTPS or localhost.')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)
  return toBase64(new Uint8Array(bits))
}

/** Compares two strings without returning early, so timing does not reveal how much matched. */
const equal = (a: string, b: string): boolean => {
  let diff = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

// ── Accounts ──────────────────────────────────────────────────────────────
export const usernameTaken = (username: string, exceptId?: string): boolean =>
  accounts().some((a) => a.id !== exceptId && sameName(a.username, username))

export const emailTaken = (email: string): boolean => accounts().some((a) => a.email !== undefined && sameName(a.email, email))

export const createAccount = async (username: string, email: string, password: string): Promise<string> => {
  if (!isEmail(email)) throw new Error('Enter a valid email address.')
  if (password.length < MIN_PASSWORD) throw new Error(`Passwords need at least ${MIN_PASSWORD} characters.`)
  if (usernameTaken(username)) throw new Error('That username is already taken on this device. Log in instead, or pick another.')
  if (emailTaken(email)) throw new Error('An account with that email already exists on this device. Log in instead.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const account: Account = {
    id: crypto.randomUUID(),
    username: username.trim(),
    email: email.trim().toLowerCase(),
    salt: toBase64(salt),
    hash: await derive(password, salt, ITERATIONS),
    iterations: ITERATIONS,
    createdAt: new Date().toISOString(),
  }
  // Hashing takes a moment: check again so a double submit cannot create the account twice.
  if (usernameTaken(username) || emailTaken(email)) throw new Error('That username or email is already taken on this device. Log in instead.')
  write(ACCOUNTS_KEY, [...accounts(), account])
  return account.id
}

const USERNAME_MAX = 20

/** A free username built from a Google name or email, such as "ada_lovelace" or "ada_lovelace2". */
const freeUsername = (seed: string): string => {
  const base = seed.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, USERNAME_MAX - 3) || 'explorer'
  const padded = base.length < 3 ? `${base}_${'x'.repeat(3 - base.length)}` : base
  let candidate = padded
  for (let n = 2; usernameTaken(candidate); n += 1) candidate = `${padded}${n}`
  return candidate
}

/**
 * Finds the account for a Google profile, or creates one that has no password. Accounts are matched
 * by Google id first and by email second, so a player who signed up with that email can still use Google.
 */
export const googleAccount = (profile: { sub: string; email: string; name: string }): { id: string; username: string; created: boolean } => {
  const list = accounts()
  const found = list.find((a) => a.googleSub === profile.sub) ?? list.find((a) => a.email !== undefined && sameName(a.email, profile.email))
  if (found) {
    if (found.googleSub !== profile.sub) write(ACCOUNTS_KEY, list.map((a) => (a.id === found.id ? { ...a, googleSub: profile.sub } : a)))
    return { id: found.id, username: found.username, created: false }
  }
  const account: Account = {
    id: crypto.randomUUID(),
    username: freeUsername(profile.name || profile.email.split('@')[0]),
    email: profile.email.trim().toLowerCase(),
    googleSub: profile.sub,
    salt: '',
    hash: '',
    iterations: ITERATIONS,
    createdAt: new Date().toISOString(),
  }
  write(ACCOUNTS_KEY, [...list, account])
  return { id: account.id, username: account.username, created: true }
}

/** Returns the account id when the email and password match. A username still works, for old accounts made without an email. */
export const verifyLogin = async (login: string, password: string): Promise<string> => {
  const account = accounts().find((a) => sameName(a.username, login) || (a.email !== undefined && sameName(a.email, login)))
  // Hash even when the user does not exist, so both failures take the same time.
  const salt = account ? fromBase64(account.salt) : crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(password, salt, account?.iterations ?? ITERATIONS)
  // Accounts made with Google have no password hash, so a password can never match them.
  if (!account || account.hash === '' || !equal(hash, account.hash)) throw new Error(LOGIN_ERROR)
  return account.id
}

/** The stored username for an account id, if it exists. */
export const usernameOf = (id: string): string | undefined => accounts().find((a) => a.id === id)?.username

/** The email a local account signed up with (or its Google email); undefined on old accounts made without one. */
export const emailOf = (id: string): string | undefined => accounts().find((a) => a.id === id)?.email

export const renameAccount = (id: string, username: string): void => {
  const list = accounts()
  const current = list.find((a) => a.id === id)
  if (!current || current.username === username) return
  write(ACCOUNTS_KEY, list.map((a) => (a.id === id ? { ...a, username } : a)))
}

export const deleteAccount = (id: string): void => {
  // Check the stored session before the account disappears, since getSession ignores unknown accounts.
  const wasSignedIn = read<string | null>(SESSION_KEY, null) === id
  write(ACCOUNTS_KEY, accounts().filter((a) => a.id !== id))
  localStorage.removeItem(stateKey(id))
  if (wasSignedIn) setSession(null)
}

// ── Session and progress ──────────────────────────────────────────────────
export const getSession = (): string | null => {
  const id = read<string | null>(SESSION_KEY, null)
  return id && accounts().some((a) => a.id === id) ? id : null
}

export const setSession = (id: string | null): void => {
  if (id) write(SESSION_KEY, id)
  else localStorage.removeItem(SESSION_KEY)
}

export const loadAccountState = (id: string): UserState | null => {
  const account = accounts().find((a) => a.id === id)
  if (!account) return null
  const raw = read<unknown>(stateKey(id), null)
  return raw ? hydrate(raw, account.username) : null
}

export const saveAccountState = (id: string, state: UserState): void => write(stateKey(id), state)

// ── Profiles saved before log-in existed ──────────────────────────────────
/** Progress from the earlier password-less profile, if this browser has one. */
export const legacyProfile = (): UserState | null => {
  const raw = read<unknown>(LEGACY_STATE_KEY, null)
  return raw ? hydrate(raw, 'Explorer') : null
}

export const clearLegacyProfile = (): void => localStorage.removeItem(LEGACY_STATE_KEY)
