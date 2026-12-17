/** Small helpers shared by the API functions. The leading underscore keeps Vercel from serving this file. */

export type ApiError = 'unauthorized' | 'invalid' | 'not_configured' | 'upstream' | 'rate_limited'

export const STATUS: Record<ApiError, number> = { unauthorized: 401, invalid: 400, not_configured: 503, upstream: 502, rate_limited: 429 }

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export const ok = (data: unknown): Response => json(200, { success: true, data, error: null })

export const fail = (error: ApiError): Response => json(STATUS[error], { success: false, data: null, error })

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 30

/** A few requests a minute per address, kept per server instance. */
export const allowRequest = (hits: Map<string, number[]>, ip: string, now: number): boolean => {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  hits.set(ip, [...recent, now])
  return recent.length < MAX_PER_WINDOW
}

export const clientIp = (request: Request): string =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
