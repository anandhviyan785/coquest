/**
 * CoQuest's own page-view counter (see supabase/analytics.sql). Each browser gets a random visitor id,
 * kept in local storage, so a returning visitor is counted once. No name, account or IP is sent.
 * These helpers have no React or Supabase imports so scripts/test-analytics.ts can run them in Node.
 */

// Keeps the app's original storage prefix, like every other CoQuest key.
const VISITOR_KEY = 'pyquest:v1:visitor'
const MAX_PATH = 200
const BOT_AGENT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|vercel-screenshot/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** Crawlers, link previews and automated browsers are left out of the counts. */
export const isBot = (userAgent: string, webdriver: boolean): boolean => webdriver || BOT_AGENT.test(userAgent)

/** The path as the server stores it: no query string or hash, and never longer than the server accepts. */
export const trackablePath = (path: string): string => (path.split(/[?#]/)[0] || '/').slice(0, MAX_PATH)

/** This browser's visitor id, made on the first visit. Null when storage is blocked (then nothing is counted). */
export const visitorId = (): string | null => {
  try {
    const saved = localStorage.getItem(VISITOR_KEY)
    if (saved && UUID.test(saved)) return saved
    const fresh = crypto.randomUUID()
    localStorage.setItem(VISITOR_KEY, fresh)
    return fresh
  } catch (err) {
    console.warn('Visitor counting is off: this browser blocks local storage', err)
    return null
  }
}
