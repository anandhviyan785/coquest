import { Eye, EyeOff, Lock, Mail } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { ChangeEvent, FocusEvent, FormEvent, InputHTMLAttributes, ReactNode } from 'react'
import { AuthScene } from '../components/auth/AuthScene'
import type { AuthMood } from '../components/auth/AuthScene'
import { Button, cx } from '../components/ui'
import { googleConfigured } from '../lib/googleSignIn'
import { haptic } from '../lib/haptics'
import { useSeo } from '../lib/useSeo'
import { MIN_PASSWORD, isEmail, legacyProfile } from '../lib/localAuth'
import { rememberVisit, wasHereBefore } from '../lib/remember'
import { useApp } from '../state/AppContext'

type Mode = 'signup' | 'login'
interface Errors { email?: string; login?: string; password?: string }

const LAST_LOGIN_KEY = 'pyquest:v1:last-login'
const LOGIN_MAX = 254
/** Longer passwords only slow down hashing; nobody types more than this. */
const PASSWORD_MAX = 200

/** The email this browser last logged in with (never a password). Older versions may have saved a username, which is skipped. */
const lastLogin = (): string => {
  try {
    const saved = (localStorage.getItem(LAST_LOGIN_KEY) ?? '').slice(0, LOGIN_MAX)
    return isEmail(saved) ? saved : ''
  } catch {
    return ''
  }
}

const rememberLogin = (login: string): void => {
  try {
    localStorage.setItem(LAST_LOGIN_KEY, login.slice(0, LOGIN_MAX))
  } catch (err) {
    console.error('Could not remember the login name', err)
  }
}

/** Password strength for the sign-up meter: how many of four simple habits it has. */
const strength = (password: string): { filled: number; label: string; color: string } => {
  if (password.length < MIN_PASSWORD) return { filled: 1, label: 'Too short', color: 'var(--color-bad)' }
  const habits = [/[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password) || password.length >= 14].filter(Boolean).length
  return [
    { filled: 1, label: 'Weak', color: 'var(--color-bad)' },
    { filled: 2, label: 'Okay', color: 'var(--color-flame)' },
    { filled: 3, label: 'Good', color: 'var(--color-gold)' },
    { filled: 4, label: 'Strong', color: 'var(--color-green)' },
  ][habits]
}

// ── Pieces ────────────────────────────────────────────────────────────────
interface FieldProps extends InputHTMLAttributes<HTMLInputElement> { label: string; icon: LucideIcon; error?: string; trailing?: ReactNode }

function Field({ label, icon: Icon, error, trailing, ...input }: FieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className={cx('flex h-12 items-center gap-3 rounded-xl border-2 px-4 transition-colors focus-within:border-blue-line focus-within:bg-card', error ? 'border-bad bg-bad-soft/40' : 'border-line bg-surface')}>
        <Icon size={19} strokeWidth={2.4} className="shrink-0 text-faint" aria-hidden="true" />
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className="bare-focus h-full min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-faint" {...input} />
        {trailing}
      </div>
      {error && <p id={`${id}-error`} className="mt-1 text-[12px] font-bold leading-tight text-bad-dark" role="alert">{error}</p>}
    </div>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.2C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}

interface MoodInput { mode: Mode; focus: 'password' | 'text' | null; shown: boolean; failed: boolean; busy: boolean; done: boolean }

/** How QUEST feels about the form right now. */
const moodFor = ({ mode, focus, shown, failed, busy, done }: MoodInput): AuthMood => {
  if (busy) return 'busy'
  if (done) return 'done'
  if (failed) return 'oops'
  if (focus === 'password') return shown ? 'peek' : 'secret'
  return focus === 'text' ? 'typing' : mode
}

// ── The page ──────────────────────────────────────────────────────────────
export function Auth() {
  const { cloud, signIn, signUp, signInWithGoogle, syncError } = useApp()
  const { search, pathname } = useLocation()
  useSeo({ title: 'Log in to CoQuest', description: 'Log in or create a free CoQuest account.', path: pathname, noindex: true })
  const legacy = useMemo(() => (cloud ? null : legacyProfile()), [cloud])
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(search).has('signup') || !wasHereBefore() ? 'signup' : 'login'))
  const [email, setEmail] = useState('')
  // Players who signed out find their email already filled in.
  const [login, setLogin] = useState(lastLogin)
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [focus, setFocus] = useState<'password' | 'text' | null>(null)

  const signingUp = mode === 'signup'

  /** Updates a field and clears its error straight away, so a fixed mistake stops being flagged. */
  const edit = (key: keyof Errors, set: (value: string) => void) => (event: ChangeEvent<HTMLInputElement>) => {
    set(event.target.value)
    setFormError(null)
    if (key !== 'password') setFocus(event.target.value ? 'text' : null)
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }
  const failed = Boolean(formError ?? syncError) || Object.values(errors).some(Boolean)
  const mood = moodFor({ mode, focus, shown, failed, busy, done: notice !== null })
  const trackFocus = (event: FocusEvent<HTMLFormElement>) => {
    const field = event.target as HTMLElement
    // The show-password button sits in the password row, so it leaves QUEST as it was.
    if (field instanceof HTMLInputElement) setFocus(field.autocomplete.includes('password') ? 'password' : field.value ? 'text' : null)
  }
  const meter = signingUp && password ? strength(password) : null

  const go = (next: Mode) => {
    setMode(next)
    setPassword('')
    setShown(false)
    setErrors({})
    setFormError(null)
    setNotice(null)
    setFocus(null)
  }

  const validate = (): Errors => {
    const found: Errors = {}
    if (signingUp) {
      if (!isEmail(email)) found.email = 'Enter a valid email address.'
      if (password.length < MIN_PASSWORD) found.password = `Use at least ${MIN_PASSWORD} characters.`
    } else {
      if (!login.trim()) found.login = 'Enter your email.'
      else if (cloud && !isEmail(login)) found.login = 'Enter the email you signed up with.'
      if (!password) found.password = 'Enter your password.'
    }
    return found
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setNotice(null)
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0) {
      haptic('bad')
      return
    }
    setBusy(true)
    try {
      rememberVisit()
      if (signingUp) {
        const outcome = await signUp(email.trim(), password)
        rememberLogin(email.trim())
        if (outcome === 'confirm') setNotice('Almost there. Check your email for a confirmation link, then log in.')
      } else {
        await signIn(login.trim(), password)
        rememberLogin(login.trim())
      }
    } catch (err) {
      haptic('bad')
      setFormError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    setFormError(null)
    if (!cloud && !googleConfigured) {
      setFormError('Google sign-in is not switched on for this copy of CoQuest yet. Use your email for now.')
      return
    }
    setBusy(true)
    try {
      rememberVisit()
      await signInWithGoogle()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not reach Google. Try again.')
      setBusy(false)
    }
  }

  const passwordToggle = (
    <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-blue hover:bg-blue-soft">
      {shown ? <EyeOff size={19} strokeWidth={2.4} /> : <Eye size={19} strokeWidth={2.4} />}
    </button>
  )

  return (
    // One screen, no scrolling: on phones the form takes the height it needs and the scene above shrinks to fit the rest.
    <div className="flex h-dvh flex-col overflow-y-auto bg-card lg:grid lg:overflow-hidden lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(480px,580px)]">
      <AuthScene mood={mood} />

      <main className="flex shrink-0 flex-col px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-1 sm:px-10 lg:overflow-y-auto lg:py-4">
        <div className="mx-auto w-full max-w-[420px] lg:my-auto">
          <h2 className="text-center text-[24px] font-extrabold leading-tight tracking-tight text-ink lg:text-left lg:text-[34px]">{signingUp ? 'Create your account' : 'Welcome back'}</h2>
          <p className="mb-5 mt-1 hidden text-[16px] text-mute lg:block">{signingUp ? 'It is free, and takes under a minute.' : 'Log in to keep your streak going.'}</p>

          <div role="tablist" aria-label="Sign up or log in" className="relative mb-3 mt-2.5 grid grid-cols-2 lg:mb-5 lg:mt-0 rounded-2xl bg-surface p-1">
            <span className={cx('absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-xl bg-card ring-2 ring-line transition-transform duration-300 ease-[cubic-bezier(0.3,1.4,0.5,1)]', !signingUp && 'translate-x-full')} aria-hidden="true" />
            {(['signup', 'login'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => go(m)} className={cx('relative h-9 rounded-xl text-[15px] lg:h-11 font-bold transition-colors', mode === m ? 'text-blue' : 'text-mute hover:text-body')}>
                {m === 'signup' ? 'Sign up' : 'Log in'}
              </button>
            ))}
          </div>

          <Button size="lg" variant="secondary" className="w-full !text-body" onClick={() => void google()} disabled={busy}><GoogleMark />Continue with Google</Button>
          <div className="my-2.5 flex items-center gap-3 text-[11px] lg:my-5 lg:text-[12px] font-bold uppercase tracking-wider text-faint"><span className="h-0.5 flex-1 rounded-full bg-line" />or use email<span className="h-0.5 flex-1 rounded-full bg-line" /></div>

          <form onSubmit={submit} onFocus={trackFocus} className="flex flex-col gap-2.5 lg:gap-3.5" noValidate>
            {signingUp ? (
              <Field label="Email" icon={Mail} type="email" value={email} onChange={edit('email', setEmail)} placeholder="Email" autoComplete="email" inputMode="email" maxLength={LOGIN_MAX} error={errors.email} autoFocus />
            ) : (
              <Field label="Email" icon={Mail} value={login} onChange={edit('login', setLogin)} placeholder="Email" autoComplete="username" inputMode="email" autoCapitalize="off" maxLength={LOGIN_MAX} error={errors.login} autoFocus />
            )}

            <div>
              <Field label="Password" icon={Lock} type={shown ? 'text' : 'password'} value={password} onChange={edit('password', setPassword)} placeholder={signingUp ? `Password (${MIN_PASSWORD}+ characters)` : 'Password'} autoComplete={signingUp ? 'new-password' : 'current-password'} maxLength={PASSWORD_MAX} error={errors.password} trailing={passwordToggle} />
              {meter && (
                <div className="mt-1.5 flex items-center gap-3" aria-live="polite">
                  <div className="flex flex-1 gap-1.5" aria-hidden="true">
                    {[1, 2, 3, 4].map((n) => <span key={n} className="h-1.5 flex-1 rounded-full transition-colors" style={{ background: n <= meter.filled ? meter.color : 'var(--color-line)' }} />)}
                  </div>
                  <span className="w-16 text-right text-[12px] font-bold" style={{ color: meter.color }}>{meter.label}</span>
                </div>
              )}
            </div>

            {formError ?? syncError ? <p className="rounded-xl bg-bad-soft px-4 py-2 text-[14px] font-bold text-bad-dark" role="alert">{formError ?? syncError}</p> : null}
            {notice && <p className="rounded-xl bg-green-soft px-4 py-2 text-[14px] font-bold text-ok" role="status">{notice}</p>}

            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'One moment…' : signingUp ? 'Create account' : 'Log in'}</Button>
          </form>

          <p className="mt-5 hidden text-center text-[15px] text-mute lg:block">
            {signingUp ? 'Already have an account? ' : 'New to CoQuest? '}
            <button type="button" onClick={() => go(signingUp ? 'login' : 'signup')} className="font-bold text-blue hover:underline">{signingUp ? 'Log in' : 'Create an account'}</button>
          </p>
          <p className="mt-2 text-center text-[12px] leading-snug text-faint lg:mt-3 lg:text-[13px]">
            {cloud
              ? signingUp ? 'Your progress follows you to any device.' : 'Your progress is saved to your account.'
              : 'Your account and progress are saved on this device only.'}
            {signingUp && legacy && <> Signing up keeps the progress already saved here.</>}
          </p>
        </div>
      </main>
    </div>
  )
}
