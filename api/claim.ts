/**
 * GET /api/claim?checkout_id=…
 *
 * After a Polar checkout, Polar sends the buyer back to /plans?checkout_id=…. The Plans page calls
 * this function, which asks Polar (with the secret POLAR_ACCESS_TOKEN) whether that checkout is paid
 * and returns the buyer's licence key, so the plan switches on without pasting anything.
 *
 * Responses: { success: true, data: { tier, key } } or { success: false, error } where error is
 * 'invalid' | 'pending' | 'unpaid' | 'not_found' | 'not_configured' | 'rate_limited' | 'upstream'.
 */

export type Tier = 'pro' | 'max'
export type ClaimError = 'invalid' | 'pending' | 'unpaid' | 'not_found' | 'not_configured' | 'upstream'
export type ClaimResult = { ok: true; tier: Tier; key: string } | { ok: false; error: ClaimError }

export interface ClaimConfig {
  token: string
  organizationId: string
  /** Licence-key benefit ID for each plan, checked Max first. */
  benefits: Record<Tier, string>
  api?: string
}

type Fetch = typeof fetch

/** Must match POLAR in src/lib/plans.ts. */
const ORGANIZATION_ID = '85c899b2-29c8-4bb8-873b-0dcd65a3afc2'
const BENEFITS: Record<Tier, string> = {
  pro: '030ad7d6-7901-47ee-9278-2364d9273d9d',
  max: '07b69cbc-4e25-41ae-b769-6c7129835932',
}
const POLAR_API = 'https://api.polar.sh'
const CHECKOUT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PAGE_SIZE = 100
const MAX_PAGES = 20
const TIERS: Tier[] = ['max', 'pro']

interface Checkout { status?: string; organization_id?: string; customer_id?: string | null }
interface LicenceKey { customer_id?: string; key?: string; status?: string; created_at?: string }

const polarGet = async <T>(fetchImpl: Fetch, config: ClaimConfig, path: string): Promise<{ status: number; body: T | null }> => {
  const res = await fetchImpl(`${config.api ?? POLAR_API}${path}`, { headers: { Authorization: `Bearer ${config.token}`, Accept: 'application/json' } })
  const body = res.ok ? ((await res.json()) as T) : null
  return { status: res.status, body }
}

/** The newest granted licence key this customer holds for one benefit, if any. */
async function findKey(fetchImpl: Fetch, config: ClaimConfig, benefitId: string, customerId: string): Promise<string | null> {
  for (let page = 1; page <= MAX_PAGES; page++) {
    const query = new URLSearchParams({ organization_id: config.organizationId, benefit_id: benefitId, page: String(page), limit: String(PAGE_SIZE) })
    const { status, body } = await polarGet<{ items?: LicenceKey[] }>(fetchImpl, config, `/v1/license-keys/?${query}`)
    if (status !== 200 || !body) throw new Error(`Polar licence-key list returned ${status}`)
    const items = body.items ?? []
    const mine = items.filter((k) => k.customer_id === customerId && k.status === 'granted' && typeof k.key === 'string')
    if (mine.length) return [...mine].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0].key as string
    if (items.length < PAGE_SIZE) return null
  }
  return null
}

/** Looks up a paid checkout and returns the plan and licence key it gave the buyer. */
export async function claimLicence(checkoutId: string, config: ClaimConfig, fetchImpl: Fetch = fetch): Promise<ClaimResult> {
  if (!config.token) return { ok: false, error: 'not_configured' }
  if (!CHECKOUT_ID.test(checkoutId)) return { ok: false, error: 'invalid' }
  try {
    const { status, body: checkout } = await polarGet<Checkout>(fetchImpl, config, `/v1/checkouts/${checkoutId}`)
    if (status === 404) return { ok: false, error: 'not_found' }
    if (status !== 200 || !checkout) throw new Error(`Polar checkout returned ${status}`)
    if (checkout.organization_id !== config.organizationId) return { ok: false, error: 'not_found' }
    if (checkout.status === 'expired' || checkout.status === 'failed') return { ok: false, error: 'unpaid' }
    if (checkout.status !== 'succeeded' || !checkout.customer_id) return { ok: false, error: 'pending' }
    for (const tier of TIERS) {
      const key = await findKey(fetchImpl, config, config.benefits[tier], checkout.customer_id)
      if (key) return { ok: true, tier, key }
    }
    // Polar grants the key a few seconds after payment; the page asks again.
    return { ok: false, error: 'pending' }
  } catch (err) {
    console.error('claimLicence failed', { checkoutId, err })
    return { ok: false, error: 'upstream' }
  }
}

// ── Rate limit: a few attempts a minute per address, kept per server instance ──
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 30
const hits = new Map<string, number[]>()

export const allowRequest = (ip: string, now: number): boolean => {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  hits.set(ip, [...recent, now])
  return recent.length < MAX_PER_WINDOW
}

const STATUS: Record<ClaimError | 'rate_limited', number> = {
  invalid: 400, pending: 202, unpaid: 402, not_found: 404, not_configured: 503, upstream: 502, rate_limited: 429,
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function GET(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!allowRequest(ip, Date.now())) return json(STATUS.rate_limited, { success: false, data: null, error: 'rate_limited' })
  const checkoutId = new URL(request.url).searchParams.get('checkout_id') ?? ''
  const config: ClaimConfig = { token: process.env.POLAR_ACCESS_TOKEN ?? '', organizationId: ORGANIZATION_ID, benefits: BENEFITS }
  const result = await claimLicence(checkoutId, config)
  if (!result.ok) return json(STATUS[result.error], { success: false, data: null, error: result.error })
  return json(200, { success: true, data: { tier: result.tier, key: result.key }, error: null })
}
