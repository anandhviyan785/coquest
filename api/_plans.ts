/**
 * CoQuest Pro and Max belong to the learner's account, not to a licence key.
 * Checkout is created here with the CoQuest account id as Polar's external customer id, and the plan is
 * read back from Polar's customer state. A purchase made with the account's email (for example through
 * an old checkout link) is found too. Accounts are local to the browser unless a Supabase project for
 * accounts is configured (SUPABASE_URL / SUPABASE_ANON_KEY), in which case the session token is verified. The leading underscore keeps Vercel from serving this file.
 */

export type Tier = 'pro' | 'max'
export interface Account { id: string; /** Only a confirmed email, so nobody can claim another person's purchase. */ email: string | null }
export interface ServerConfig { polarToken: string; supabaseUrl: string; supabaseKey: string; polarApi?: string }

type Fetch = typeof fetch

/** Public IDs from Polar (they appear on Polar's own checkout pages). */
export const ORGANIZATION_ID = '85c899b2-29c8-4bb8-873b-0dcd65a3afc2'
export const PRODUCTS: Readonly<Record<Tier, string>> = {
  pro: 'd0bd0e70-b928-4a47-9dae-f1268969d0ec',
  max: '8edbed96-50e1-4e9e-8218-8ac1e3856870',
}
/** Each product's public checkout link, used when the access token may not create checkouts itself. */
export const CHECKOUT_LINKS: Readonly<Record<Tier, string>> = {
  pro: 'https://buy.polar.sh/polar_cl_TfJKslyWVWGIQdhecw9CDav0y9VkrK3QNL7Po2Zk9KX',
  max: 'https://buy.polar.sh/polar_cl_5ZVcv7GSgCZOlBTt0U1YvTCUyBfMSpD1I2oEy4BG1Ir',
}
const POLAR_API = 'https://api.polar.sh'
const SITE = 'https://www.coquest.website'
const RETURN_HOSTS = /^(www\.)?coquest\.website$|\.vercel\.app$|^localhost$|^127\.0\.0\.1$/
const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/
const COUNTING = new Set(['active', 'trialing'])
const TIERS_BEST_FIRST: Tier[] = ['max', 'pro']
const MAX_EMAIL_MATCHES = 10

export const isTier = (value: unknown): value is Tier => value === 'pro' || value === 'max'

export const readServerConfig = (env: Record<string, string | undefined> = process.env): ServerConfig => ({
  polarToken: env.POLAR_ACCESS_TOKEN ?? '',
  supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseKey: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '',
})

export const isConfigured = (config: ServerConfig): boolean => Boolean(config.polarToken)

const hasAccountServer = (config: ServerConfig): boolean => Boolean(config.supabaseUrl && config.supabaseKey)

const ACCOUNT_ID = /^[A-Za-z0-9_-]{8,64}$/
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,}$/

/** A browser-local CoQuest account, as the app sends it: { accountId, email }. Null when malformed. */
export const readLocalAccount = (raw: unknown): Account | null => {
  const body = (raw && typeof raw === 'object' ? raw : {}) as { accountId?: unknown; email?: unknown }
  if (typeof body.accountId !== 'string' || !ACCOUNT_ID.test(body.accountId)) return null
  const email = typeof body.email === 'string' && EMAIL.test(body.email.trim()) ? body.email.trim().toLowerCase() : null
  return { id: body.accountId, email }
}

/** Who is asking: a verified Supabase account when accounts live on a server, otherwise the local account sent. */
export async function resolveAccount(authorization: string | null, body: unknown, config: ServerConfig, fetchImpl: Fetch = fetch): Promise<Account | null> {
  if (hasAccountServer(config)) return verifyAccount(authorization, config, fetchImpl)
  return readLocalAccount(body)
}

/** Asks Supabase who owns this session token. Null when the token is missing or not accepted. */
export async function verifyAccount(authorization: string | null, config: ServerConfig, fetchImpl: Fetch = fetch): Promise<Account | null> {
  const token = BEARER.exec(authorization ?? '')?.[1]
  if (!token) return null
  const res = await fetchImpl(`${config.supabaseUrl}/auth/v1/user`, { headers: { apikey: config.supabaseKey, Authorization: `Bearer ${token}` } })
  if (res.status === 401 || res.status === 403) return null
  if (!res.ok) throw new Error(`Supabase user lookup returned ${res.status}`)
  const user = (await res.json()) as { id?: unknown; email?: unknown; email_confirmed_at?: unknown }
  if (typeof user.id !== 'string' || !user.id) return null
  const email = typeof user.email === 'string' && user.email_confirmed_at ? user.email : null
  return { id: user.id, email }
}

const polar = (config: ServerConfig, fetchImpl: Fetch, path: string, init: RequestInit = {}) =>
  fetchImpl(`${config.polarApi ?? POLAR_API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${config.polarToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
  })

/** A refused or failed Polar request. 401 and 403 mean the access token lacks a permission. */
export class PolarError extends Error {
  readonly status: number
  /** Polar's own error name and message (for example "insufficient_scope"), safe to show: no secrets. */
  readonly reason: string
  constructor(what: string, status: number, detail = '') {
    super(`Polar ${what} returned ${status}${detail ? `: ${detail}` : ''}`)
    this.status = status
    this.reason = `${what} ${status}: ${polarReasonOf(detail)}`.slice(0, 200)
  }
  get isAccess(): boolean { return this.status === 401 || this.status === 403 }
}

/** Polar answers errors as { error, detail } (detail is a string or a list of { msg }). */
const polarReasonOf = (detail: string): string => {
  try {
    const body = JSON.parse(detail) as { error?: unknown; detail?: unknown }
    const msg = Array.isArray(body.detail) ? body.detail.map((d: { msg?: unknown }) => String(d?.msg ?? '')).join('; ') : String(body.detail ?? '')
    return [body.error, msg].filter(Boolean).join(': ')
  } catch {
    return detail.slice(0, 120)
  }
}

const detailOf = async (res: Response): Promise<string> => (await res.text().catch(() => '')).slice(0, 300)

interface CustomerState { active_subscriptions?: { product_id?: unknown; status?: unknown }[] }

/** The best plan among a customer's running subscriptions. */
export const tierOf = (state: CustomerState | null): Tier | null => {
  const products = new Set((state?.active_subscriptions ?? []).filter((s) => COUNTING.has(String(s.status))).map((s) => s.product_id))
  return TIERS_BEST_FIRST.find((tier) => products.has(PRODUCTS[tier])) ?? null
}

/** Customer state, or null when Polar has no such customer. Other failures throw. */
async function stateAt(config: ServerConfig, fetchImpl: Fetch, path: string): Promise<CustomerState | null> {
  const res = await polar(config, fetchImpl, path)
  if (res.status === 404) return null
  if (!res.ok) throw new PolarError('customer state', res.status, await detailOf(res))
  return (await res.json()) as CustomerState
}

async function tierByEmail(account: Account, config: ServerConfig, fetchImpl: Fetch): Promise<Tier | null> {
  if (!account.email) return null
  // An organization token only ever sees its own organization, so no organization_id is sent.
  const query = new URLSearchParams({ email: account.email, limit: String(MAX_EMAIL_MATCHES) })
  const res = await polar(config, fetchImpl, `/v1/customers/?${query}`)
  if (!res.ok) throw new PolarError('customer search', res.status, await detailOf(res))
  const { items = [] } = (await res.json()) as { items?: { id?: unknown; external_id?: unknown }[] }
  const mine = items.filter((c) => typeof c.id === 'string' && (!c.external_id || c.external_id === account.id))
  const tiers = await Promise.all(mine.map(async (c) => tierOf(await stateAt(config, fetchImpl, `/v1/customers/${encodeURIComponent(String(c.id))}/state`))))
  return TIERS_BEST_FIRST.find((tier) => tiers.includes(tier)) ?? null
}

/** The plan this account is paying for right now, or null for the free plan. */
export async function planFor(account: Account, config: ServerConfig, fetchImpl: Fetch = fetch): Promise<Tier | null> {
  const byAccount = tierOf(await stateAt(config, fetchImpl, `/v1/customers/external/${encodeURIComponent(account.id)}/state`))
  return byAccount ?? tierByEmail(account, config, fetchImpl)
}

/** Where Polar sends the buyer after paying: always back to CoQuest's Plans page. */
export const successUrl = (origin: string): string => {
  let base = SITE
  try {
    const url = new URL(origin)
    if (RETURN_HOSTS.test(url.hostname)) base = url.origin
  } catch {
    // An unreadable origin falls back to the main site.
  }
  return `${base}/plans?checkout_id={CHECKOUT_ID}`
}

/** Creates a Polar checkout for one plan, tied to this account. Returns the checkout page URL. */
export async function createCheckout(account: Account, tier: Tier, origin: string, config: ServerConfig, fetchImpl: Fetch = fetch): Promise<string> {
  const body = {
    products: [PRODUCTS[tier]],
    external_customer_id: account.id,
    ...(account.email ? { customer_email: account.email } : {}),
    success_url: successUrl(origin),
  }
  const res = await polar(config, fetchImpl, '/v1/checkouts/', { method: 'POST', body: JSON.stringify(body) })
  if (!res.ok) throw new PolarError('checkout', res.status, await detailOf(res))
  const { url } = (await res.json()) as { url?: unknown }
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Polar checkout had no URL')
  return url
}

/**
 * The product's checkout link with the account's email filled in. The plan is then found by that email.
 * Used when Polar refuses to create a checkout (the token lacks checkouts:write).
 */
export const linkCheckout = (account: Account, tier: Tier): string => {
  const url = new URL(CHECKOUT_LINKS[tier])
  if (account.email) url.searchParams.set('customer_email', account.email)
  return url.toString()
}

export type CheckoutDecision = { kind: 'url'; url: string } | { kind: 'subscribed'; tier: Tier }

/**
 * Where this account should go to buy `tier`. An account that already has an active subscription (found by
 * account id or email) gets none: it must cancel first, or change plan in the portal. If subscriptions cannot
 * be checked this throws, so no second subscription can slip through. When Polar refuses to create a checkout
 * for CoQuest's token, the plain checkout link (with the email filled in) is used instead.
 */
export async function checkoutFor(account: Account, tier: Tier, origin: string, config: ServerConfig, fetchImpl: Fetch = fetch): Promise<CheckoutDecision> {
  const current = await planFor(account, config, fetchImpl)
  if (current) return { kind: 'subscribed', tier: current }
  try {
    return { kind: 'url', url: await createCheckout(account, tier, origin, config, fetchImpl) }
  } catch (err) {
    if (!(err instanceof PolarError && err.isAccess)) throw err
    console.warn('Polar refused to create a checkout; using the checkout link instead', err.reason)
    return { kind: 'url', url: linkCheckout(account, tier) }
  }
}
