/**
 * The shared username list (supabase/usernames.sql, in the coquest-analytics project). Accounts stay in
 * each player's browser, but every username is reserved here, so no two players share one.
 * If the list cannot be reached the answer is 'offline' and nothing is blocked: a later check catches up.
 * Pure apart from fetch, so scripts/test-usernames.ts can run it in Node.
 */
import { publicConfig } from './publicConfig.ts'

export type ClaimOutcome = 'ok' | 'taken' | 'invalid' | 'offline'
export interface RegistryConfig { url?: string; key?: string }

export const TAKEN_MESSAGE = 'Someone else already uses that username. Pick another one.'

const USERNAME_MAX = 20
const MAX_VARIANTS = 25
const ANSWERS: readonly ClaimOutcome[] = ['ok', 'taken', 'invalid']

const defaultConfig = (): RegistryConfig => ({ url: publicConfig.analyticsUrl, key: publicConfig.analyticsKey })

/** Gives `name` to this account if no other account holds it (its previous name is freed). */
export async function claimUsername(accountId: string, name: string, config: RegistryConfig = defaultConfig(), fetchImpl: typeof fetch = fetch): Promise<ClaimOutcome> {
  if (!config.url || !config.key) return 'offline'
  try {
    const res = await fetchImpl(`${config.url}/rest/v1/rpc/claim_username`, {
      method: 'POST',
      headers: { apikey: config.key, Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_account: accountId, p_name: name.trim() }),
    })
    if (!res.ok) {
      console.warn('The username list answered', res.status)
      return 'offline'
    }
    const answer: unknown = await res.json()
    return ANSWERS.includes(answer as ClaimOutcome) ? (answer as ClaimOutcome) : 'offline'
  } catch (err) {
    console.warn('Could not reach the username list', err)
    return 'offline'
  }
}

const STARTER_DIGITS = 6

/** A placeholder name for a new account, such as "explorer_482913". It never comes from the email, because names are public. */
export const starterUsername = (): string => {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return `explorer_${String(n % 10 ** STARTER_DIGITS).padStart(STARTER_DIGITS, '0')}`
}

/** "ada" → "ada2", "ada3", …, cut so each stays within the 20-character limit. */
export const usernameVariants = (name: string): string[] =>
  Array.from({ length: MAX_VARIANTS }, (_, i) => {
    const suffix = String(i + 2)
    return `${name.slice(0, USERNAME_MAX - suffix.length)}${suffix}`
  })

/** Claims the first free variant of `name` for this account. Null when the list cannot be reached. */
export async function freeVariant(accountId: string, name: string, config: RegistryConfig = defaultConfig(), fetchImpl: typeof fetch = fetch): Promise<string | null> {
  for (const candidate of usernameVariants(name)) {
    const outcome = await claimUsername(accountId, candidate, config, fetchImpl)
    if (outcome === 'ok') return candidate
    if (outcome === 'offline') return null
  }
  return null
}
