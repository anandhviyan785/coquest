/**
 * Tests the account-linked plan API (/api/checkout and /api/plan) with a fake Supabase and a fake Polar.
 *   node scripts/test-plan-api.ts
 */
import assert from 'node:assert/strict'
import { CHECKOUT_LINKS, PRODUCTS, PolarError, checkoutFor, linkCheckout, createCheckout, isConfigured, planFor, readLocalAccount, readServerConfig, resolveAccount, successUrl, tierOf, verifyAccount } from '../api/_plans.ts'
import type { Account, ServerConfig } from '../api/_plans.ts'
import { allowRequest, upstreamError } from '../api/_http.ts'
import { POST as planPOST } from '../api/plan.ts'
import { POST as checkoutPOST } from '../api/checkout.ts'

const CONFIG: ServerConfig = { polarToken: 'polar-token', supabaseUrl: 'https://sb.test', supabaseKey: 'anon-key', polarApi: 'https://polar.test' }
const USER = '11111111-2222-4333-8444-555555555555'
const JWT = 'aaa.bbb.ccc'
const ACCOUNT: Account = { id: USER, email: 'ada@example.com' }

interface Call { url: string; init?: RequestInit }
type Route = { status: number; body?: unknown }
const fake = (routes: Record<string, Route>, calls: Call[] = []) => (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input)
  calls.push({ url, init })
  const hit = Object.entries(routes).find(([prefix]) => url.startsWith(prefix))
  const { status, body } = hit ? hit[1] : { status: 404, body: { error: 'ResourceNotFound' } }
  return new Response(JSON.stringify(body ?? {}), { status })
}) as typeof fetch

const header = (init: RequestInit | undefined, name: string) => ((init?.headers ?? {}) as Record<string, string>)[name]
const sub = (product: string, status = 'active') => ({ product_id: product, status })

let passed = 0
const test = async (name: string, fn: () => void | Promise<void>) => {
  try { await fn(); passed++ } catch (err) { console.error(`FAIL ${name}`); throw err }
}

// ── Who is asking ───────────────────────────────────────────────────────
await test('a valid Supabase session gives the account id and confirmed email', async () => {
  const calls: Call[] = []
  const f = fake({ 'https://sb.test/auth/v1/user': { status: 200, body: { id: USER, email: 'ada@example.com', email_confirmed_at: '2026-12-01T00:00:00Z' } } }, calls)
  assert.deepEqual(await verifyAccount(`Bearer ${JWT}`, CONFIG, f), ACCOUNT)
  assert.equal(header(calls[0].init, 'Authorization'), `Bearer ${JWT}`)
  assert.equal(header(calls[0].init, 'apikey'), 'anon-key')
})
await test('an unconfirmed email is not used to find old purchases', async () => {
  const f = fake({ 'https://sb.test/auth/v1/user': { status: 200, body: { id: USER, email: 'ada@example.com', email_confirmed_at: null } } })
  assert.deepEqual(await verifyAccount(`Bearer ${JWT}`, CONFIG, f), { id: USER, email: null })
})
await test('missing, malformed or rejected sessions are refused without trusting the browser', async () => {
  const calls: Call[] = []
  const f = fake({ 'https://sb.test/auth/v1/user': { status: 401, body: {} } }, calls)
  assert.equal(await verifyAccount(null, CONFIG, f), null)
  assert.equal(await verifyAccount('Bearer <script>', CONFIG, f), null)
  assert.equal(calls.length, 0, 'odd headers never reach Supabase')
  assert.equal(await verifyAccount(`Bearer ${JWT}`, CONFIG, f), null)
})

// ── Which plan the account has ──────────────────────────────────────────
await test('active and trialing subscriptions count, Max wins over Pro, other products do not', () => {
  assert.equal(tierOf({ active_subscriptions: [sub(PRODUCTS.pro)] }), 'pro')
  assert.equal(tierOf({ active_subscriptions: [sub(PRODUCTS.pro), sub(PRODUCTS.max, 'trialing')] }), 'max')
  assert.equal(tierOf({ active_subscriptions: [sub('some-other-product')] }), null)
  assert.equal(tierOf({ active_subscriptions: [sub(PRODUCTS.max, 'canceled')] }), null)
  assert.equal(tierOf(null), null)
})
await test('the plan is found by the account id', async () => {
  const f = fake({ [`https://polar.test/v1/customers/external/${USER}/state`]: { status: 200, body: { active_subscriptions: [sub(PRODUCTS.max)] } } })
  assert.equal(await planFor(ACCOUNT, CONFIG, f), 'max')
})
await test('a purchase made with the same confirmed email (without the account id) is found too', async () => {
  const calls: Call[] = []
  const f = fake({
    [`https://polar.test/v1/customers/external/${USER}/state`]: { status: 404 },
    'https://polar.test/v1/customers/?': { status: 200, body: { items: [{ id: 'cust-other', external_id: 'someone-else' }, { id: 'cust-1', external_id: null }] } },
    'https://polar.test/v1/customers/cust-1/state': { status: 200, body: { active_subscriptions: [sub(PRODUCTS.pro)] } },
    'https://polar.test/v1/customers/cust-other/state': { status: 200, body: { active_subscriptions: [sub(PRODUCTS.max)] } },
  }, calls)
  assert.equal(await planFor(ACCOUNT, CONFIG, f), 'pro', 'a customer tied to another account is skipped')
  const list = new URL(calls[1].url)
  assert.equal(list.searchParams.get('email'), 'ada@example.com')
  assert.equal(list.searchParams.has('organization_id'), false, 'an organization token is already tied to CoQuest')
})
await test('no customer and no confirmed email means the free plan', async () => {
  const calls: Call[] = []
  const f = fake({}, calls)
  assert.equal(await planFor({ id: USER, email: null }, CONFIG, f), null)
  assert.equal(calls.length, 1)
})
await test('Polar errors are reported, never read as "no plan"', async () => {
  const f = fake({ [`https://polar.test/v1/customers/external/${USER}/state`]: { status: 500 } })
  await assert.rejects(planFor(ACCOUNT, CONFIG, f), (err: PolarError) => err.status === 500 && !err.isAccess)
})
await test('a token without permission is told apart from other failures', async () => {
  const f = fake({ [`https://polar.test/v1/customers/external/${USER}/state`]: { status: 403, body: { error: 'insufficient_scope' } } })
  await assert.rejects(planFor(ACCOUNT, CONFIG, f), (err: PolarError) => err.isAccess && /insufficient_scope/.test(err.message))
  assert.equal(new PolarError('checkout', 403, JSON.stringify({ error: 'NotPermitted', detail: 'Organization is under review' })).reason, 'checkout 403: NotPermitted: Organization is under review')
  assert.equal(new PolarError('checkout', 422, JSON.stringify({ detail: [{ msg: 'bad email' }] })).reason, 'checkout 422: bad email')
  assert.equal(upstreamError(new PolarError('x', 401)), 'polar_access')
  assert.equal(upstreamError(new PolarError('x', 500)), 'upstream')
  assert.equal(upstreamError(new Error('offline')), 'upstream')
})

// ── Checkout ────────────────────────────────────────────────────────────
await test('checkout is created for the right product and tied to the account', async () => {
  const calls: Call[] = []
  const f = fake({ 'https://polar.test/v1/checkouts/': { status: 201, body: { url: 'https://polar.sh/checkout/polar_c_x' } } }, calls)
  const url = await createCheckout(ACCOUNT, 'max', 'https://www.coquest.website', CONFIG, f)
  assert.equal(url, 'https://polar.sh/checkout/polar_c_x')
  assert.equal(calls[0].init?.method, 'POST')
  assert.equal(header(calls[0].init, 'Authorization'), 'Bearer polar-token')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    products: [PRODUCTS.max],
    external_customer_id: USER,
    customer_email: 'ada@example.com',
    success_url: 'https://www.coquest.website/plans?checkout_id={CHECKOUT_ID}',
  })
})
await test('a failed checkout is an error, not a broken link', async () => {
  const f = fake({ 'https://polar.test/v1/checkouts/': { status: 403, body: { error: 'insufficient_scope' } } })
  await assert.rejects(createCheckout(ACCOUNT, 'pro', 'https://www.coquest.website', CONFIG, f))
})
await test('buyers only ever return to CoQuest', () => {
  assert.equal(successUrl('https://www.coquest.website'), 'https://www.coquest.website/plans?checkout_id={CHECKOUT_ID}')
  assert.equal(successUrl('http://localhost:5173'), 'http://localhost:5173/plans?checkout_id={CHECKOUT_ID}')
  assert.equal(successUrl('https://evil.example'), 'https://www.coquest.website/plans?checkout_id={CHECKOUT_ID}')
})

await test('only the Polar token has to be set on the server', () => {
  assert.equal(isConfigured(readServerConfig({})), false)
  assert.equal(isConfigured(readServerConfig({ POLAR_ACCESS_TOKEN: 'x' })), true)
})

// ── Local accounts (no account server) ──────────────────────────────────
const LOCAL = { polarToken: 'polar-token', supabaseUrl: '', supabaseKey: '', polarApi: 'https://polar.test' }
await test('a local account is identified by its id and email, cleaned up', () => {
  assert.deepEqual(readLocalAccount({ accountId: USER, email: ' Ada@Example.com ' }), ACCOUNT)
  assert.deepEqual(readLocalAccount({ accountId: USER }), { id: USER, email: null })
  assert.deepEqual(readLocalAccount({ accountId: USER, email: 'not-an-email' }), { id: USER, email: null })
})
await test('malformed account ids are refused', () => {
  assert.equal(readLocalAccount({ accountId: '<script>' }), null)
  assert.equal(readLocalAccount({ accountId: 'x'.repeat(65) }), null)
  assert.equal(readLocalAccount(null), null)
})
await test('without an account server the local account is used; with one, only a verified session counts', async () => {
  const calls: Call[] = []
  const f = fake({ 'https://sb.test/auth/v1/user': { status: 401 } }, calls)
  assert.deepEqual(await resolveAccount(null, { accountId: USER, email: 'ada@example.com' }, LOCAL, f), ACCOUNT)
  assert.equal(calls.length, 0)
  assert.equal(await resolveAccount(`Bearer ${JWT}`, { accountId: USER, email: 'ada@example.com' }, CONFIG, f), null, 'a body cannot stand in for a rejected session')
})

await test('the checkout link fallback fills in the account email', () => {
  const url = new URL(linkCheckout(ACCOUNT, 'pro'))
  assert.equal(`${url.origin}${url.pathname}`, CHECKOUT_LINKS.pro)
  assert.equal(url.searchParams.get('customer_email'), 'ada@example.com')
  assert.equal(new URL(linkCheckout({ id: USER, email: null }, 'max')).search, '')
})

await test('an account that already subscribes gets no second checkout', async () => {
  const calls: Call[] = []
  const f = fake({
    [`https://polar.test/v1/customers/external/${USER}/state`]: { status: 200, body: { active_subscriptions: [sub(PRODUCTS.pro)] } },
    'https://polar.test/v1/checkouts/': { status: 201, body: { url: 'https://polar.sh/checkout/polar_c_x' } },
  }, calls)
  assert.deepEqual(await checkoutFor(ACCOUNT, 'max', 'https://www.coquest.website', CONFIG, f), { kind: 'subscribed', tier: 'pro' })
  assert.ok(!calls.some((c) => c.url.startsWith('https://polar.test/v1/checkouts/')), 'no checkout is created')
})
await test('a subscription found by email also blocks a second checkout', async () => {
  const f = fake({
    'https://polar.test/v1/customers/?': { status: 200, body: { items: [{ id: 'cus_1', email: 'ada@example.com', external_id: null }] } },
    'https://polar.test/v1/customers/cus_1/state': { status: 200, body: { active_subscriptions: [sub(PRODUCTS.max, 'trialing')] } },
  })
  assert.deepEqual(await checkoutFor(ACCOUNT, 'pro', 'https://www.coquest.website', CONFIG, f), { kind: 'subscribed', tier: 'max' })
})
await test('an account without a subscription gets a checkout, or the link when Polar refuses', async () => {
  const none = { 'https://polar.test/v1/customers/?': { status: 200, body: { items: [] } } }
  const open = fake({ ...none, 'https://polar.test/v1/checkouts/': { status: 201, body: { url: 'https://polar.sh/checkout/polar_c_x' } } })
  assert.deepEqual(await checkoutFor(ACCOUNT, 'pro', 'https://www.coquest.website', CONFIG, open), { kind: 'url', url: 'https://polar.sh/checkout/polar_c_x' })
  const refused = fake({ ...none, 'https://polar.test/v1/checkouts/': { status: 403, body: { error: 'insufficient_scope' } } })
  assert.deepEqual(await checkoutFor(ACCOUNT, 'pro', 'https://www.coquest.website', CONFIG, refused), { kind: 'url', url: linkCheckout(ACCOUNT, 'pro') })
})
await test('if subscriptions cannot be checked, no checkout is opened', async () => {
  const down = fake({ 'https://polar.test/v1/customers/external/': { status: 500, body: {} } })
  await assert.rejects(checkoutFor(ACCOUNT, 'pro', 'https://www.coquest.website', CONFIG, down))
})

// ── HTTP handlers ───────────────────────────────────────────────────────
await test('without a Polar token the endpoints say so instead of failing', async () => {
  const saved = process.env.POLAR_ACCESS_TOKEN
  delete process.env.POLAR_ACCESS_TOKEN
  const res = await planPOST(new Request('https://www.coquest.website/api/plan', { method: 'POST', body: JSON.stringify({ accountId: USER }), headers: { 'x-forwarded-for': '10.0.0.1' } }))
  assert.equal(res.status, 503)
  assert.deepEqual(await res.json(), { success: false, data: null, error: 'not_configured' })
  if (saved !== undefined) process.env.POLAR_ACCESS_TOKEN = saved
})
await test('checkout refuses an unknown plan before calling anyone', async () => {
  process.env.POLAR_ACCESS_TOKEN = 'x'
  process.env.VITE_SUPABASE_URL = 'https://sb.test'
  process.env.VITE_SUPABASE_ANON_KEY = 'anon'
  const res = await checkoutPOST(new Request('https://www.coquest.website/api/checkout', { method: 'POST', body: JSON.stringify({ tier: 'ultra' }), headers: { Authorization: `Bearer ${JWT}`, 'x-forwarded-for': '10.0.0.2' } }))
  assert.equal(res.status, 400)
  delete process.env.POLAR_ACCESS_TOKEN
})
await test('each address gets a limited number of requests a minute', () => {
  const hits = new Map<string, number[]>()
  for (let i = 0; i < 30; i++) assert.equal(allowRequest(hits, 'ip', 1000 + i), true)
  assert.equal(allowRequest(hits, 'ip', 2000), false)
  assert.equal(allowRequest(hits, 'ip', 70_000), true, 'the window moves on')
})

console.log(`plan api: ${passed} tests passed`)
