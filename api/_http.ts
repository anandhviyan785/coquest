/** Small helpers shared by the API functions. The leading underscore keeps Vercel from serving this file. */

/** polar_access: Polar refused CoQuest's access token (a missing permission), so it must be replaced. */
/** plan_required: the feature belongs to a paid plan this account does not have. */
export type ApiError = 'unauthorized' | 'invalid' | 'not_configured' | 'upstream' | 'rate_limited' | 'polar_access' | 'plan_required'

export const STATUS: Record<ApiError, number> = { unauthorized: 401, invalid: 400, not_configured: 503, upstream: 502, rate_limited: 429, polar_access: 502, plan_required: 403 }

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export const ok = (data: unknown): Response => json(200, { success: true, data, error: null })

/** `reason` is Polar's own explanation, passed on so a refusal can be diagnosed from the browser. */
export const fail = (error: ApiError, reason?: string): Response =>
  json(STATUS[error], { success: false, data: null, error, ...(reason ? { reason } : {}) })

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 30

/** A few requests a minute per key (an address, or an account), kept per server instance. */
export const allowRequest = (hits: Map<string, number[]>, key: string, now: number, max = MAX_PER_WINDOW, windowMs = WINDOW_MS): boolean => {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  hits.set(key, [...recent, now])
  return recent.length < max
}

export const clientIp = (request: Request): string =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'

/** The error to report for a failure while talking to Polar or Supabase. Details go to the server log only. */
export const upstreamError = (err: unknown): ApiError =>
  err && typeof err === 'object' && (err as { isAccess?: unknown }).isAccess === true ? 'polar_access' : 'upstream'

const MAX_BODY_CHARS = 2_000

/** The request's JSON body, or null when it is missing, too large or not JSON. */
export const readJson = async (request: Request, maxChars = MAX_BODY_CHARS): Promise<unknown> => {
  try {
    const text = await request.text()
    return text.length > maxChars ? null : JSON.parse(text)
  } catch {
    return null
  }
}

/** Polar's explanation of a failure, when it gave one. */
export const reasonOf = (err: unknown): string | undefined => {
  const reason = err && typeof err === 'object' ? (err as { reason?: unknown }).reason : undefined
  return typeof reason === 'string' && reason ? reason : undefined
}
