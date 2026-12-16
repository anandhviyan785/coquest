/**
 * The build-time settings CoQuest reads (all VITE_*, so all public by design: never put a secret here).
 * Each value is checked once. A malformed one is reported in the console and treated as not set,
 * so a typo switches that feature off instead of sending players' data somewhere unexpected.
 */

export interface PublicConfig {
  supabaseUrl?: string
  supabaseAnonKey?: string
  googleClientId: string
  pistonUrl: string
  /** Public VAPID key for push reminders (the private half is a server secret). Empty when push is off. */
  vapidPublicKey: string
  /** CoQuest's own visitor counter (supabase/analytics.sql). A separate project, so accounts can stay in local mode. */
  analyticsUrl?: string
  analyticsKey?: string
  problems: string[]
}

type RawEnv = Record<string, unknown>

const text = (env: RawEnv, name: string): string => (typeof env[name] === 'string' ? (env[name] as string).trim() : '')

const isLocalhost = (url: URL): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

/** Only https URLs (or http on localhost, for development). */
const safeUrl = (value: string): string | null => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || (url.protocol === 'http:' && isLocalhost(url)) ? value.replace(/\/+$/, '') : null
  } catch {
    return null
  }
}

const GOOGLE_CLIENT_ID = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/
const JWT_LIKE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const PUBLISHABLE_KEY = /^sb_publishable_[A-Za-z0-9_-]+$/
/** A P-256 public key: 65 bytes, which is 87 base64url characters without padding, starting with 'B' (0x04). */
const VAPID_PUBLIC_KEY = /^B[A-Za-z0-9_-]{86}$/

export const parsePublicConfig = (env: RawEnv): PublicConfig => {
  const problems: string[] = []
  const rawUrl = text(env, 'VITE_SUPABASE_URL')
  const rawKey = text(env, 'VITE_SUPABASE_ANON_KEY')
  let supabaseUrl: string | undefined
  let supabaseAnonKey: string | undefined
  if (rawUrl || rawKey) {
    const url = safeUrl(rawUrl)
    const keyOk = JWT_LIKE.test(rawKey) || PUBLISHABLE_KEY.test(rawKey)
    if (!url) problems.push('VITE_SUPABASE_URL must be an https URL')
    if (!keyOk) problems.push('VITE_SUPABASE_ANON_KEY must be the anon (public) key')
    if (url && keyOk) {
      supabaseUrl = url
      supabaseAnonKey = rawKey
    }
  }

  let googleClientId = text(env, 'VITE_GOOGLE_CLIENT_ID')
  if (googleClientId && !GOOGLE_CLIENT_ID.test(googleClientId)) {
    problems.push('VITE_GOOGLE_CLIENT_ID must look like 123-abc.apps.googleusercontent.com')
    googleClientId = ''
  }

  let pistonUrl = text(env, 'VITE_PISTON_URL')
  if (pistonUrl) {
    const safe = safeUrl(pistonUrl)
    if (!safe) problems.push('VITE_PISTON_URL must be an https URL')
    pistonUrl = safe ?? ''
  }

  let vapidPublicKey = text(env, 'VITE_VAPID_PUBLIC_KEY')
  if (vapidPublicKey && !VAPID_PUBLIC_KEY.test(vapidPublicKey)) {
    problems.push('VITE_VAPID_PUBLIC_KEY must be the public key from web-push generate-vapid-keys')
    vapidPublicKey = ''
  }

  let analyticsUrl: string | undefined
  let analyticsKey: string | undefined
  const rawAnalyticsUrl = text(env, 'VITE_ANALYTICS_URL')
  const rawAnalyticsKey = text(env, 'VITE_ANALYTICS_KEY')
  if (rawAnalyticsUrl || rawAnalyticsKey) {
    const url = safeUrl(rawAnalyticsUrl)
    const keyOk = JWT_LIKE.test(rawAnalyticsKey) || PUBLISHABLE_KEY.test(rawAnalyticsKey)
    if (!url) problems.push('VITE_ANALYTICS_URL must be an https URL')
    if (!keyOk) problems.push('VITE_ANALYTICS_KEY must be the anon (public) or publishable key')
    if (url && keyOk) {
      analyticsUrl = url
      analyticsKey = rawAnalyticsKey
    }
  }

  return { supabaseUrl, supabaseAnonKey, googleClientId, pistonUrl, vapidPublicKey, analyticsUrl, analyticsKey, problems }
}

const viteEnv = ((import.meta as ImportMeta & { env?: RawEnv }).env ?? {}) as RawEnv

export const publicConfig = parsePublicConfig(viteEnv)

for (const problem of publicConfig.problems) console.error(`CoQuest config: ${problem}. That feature is off until it is fixed.`)
