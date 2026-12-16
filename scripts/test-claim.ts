/**
 * Tests /api/claim: turning a paid Polar checkout into the buyer's licence key, with a fake Polar.
 *   node scripts/test-claim.ts
 */
import assert from 'node:assert/strict'
import { GET, allowRequest, claimLicence } from '../api/claim.ts'
import type { ClaimConfig } from '../api/claim.ts'
import { POLAR } from '../src/lib/plans.ts'

const ORG = POLAR.organizationId
const CONFIG: ClaimConfig = { token: 'test-token', organizationId: ORG, benefits: POLAR.benefits, api: 'https://polar.test' }
const CHECKOUT = '11111111-2222-4333-8444-555555555555'

type Routes = Record<string, { status: number; body?: unknown }>
const fakePolar = (routes: Routes, seen: string[] = []) => (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input)
  seen.push(url)
  assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer test-token')
  const path = url.replace('https://polar.test', '')
  const hit = Object.entries(routes).find(([prefix]) => path.startsWith(prefix))
  const { status, body } = hit ? hit[1] : { status: 404, body: {} }
  return new Response(JSON.stringify(body ?? {}), { status })
}) as typeof fetch

const checkout = (status: string, extra: Record<string, unknown> = {}) => ({ [`/v1/checkouts/${CHECKOUT}`]: { status: 200, body: { status, organization_id: ORG, customer_id: 'cust_1', ...extra } } })
const keys = (benefit: string, items: unknown[]) => ({ [`/v1/license-keys/?organization_id=${ORG}&benefit_id=${benefit}`]: { status: 200, body: { items } } })

let passed = 0
const test = async (name: string, fn: () => Promise<void> | void) => {
  try { await fn(); passed++ } catch (err) { console.error(`FAIL ${name}`); throw err }
}

await test('the server knows the same Polar IDs as the app', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../api/claim.ts', import.meta.url), 'utf8'))
  assert.ok(src.includes(POLAR.organizationId))
  assert.ok(src.includes(POLAR.benefits.pro) && src.includes(POLAR.benefits.max))
})

await test('no token means not configured, without calling Polar', async () => {
  const seen: string[] = []
  assert.deepEqual(await claimLicence(CHECKOUT, { ...CONFIG, token: '' }, fakePolar({}, seen)), { ok: false, error: 'not_configured' })
  assert.equal(seen.length, 0)
})

await test('a malformed checkout id is refused without calling Polar', async () => {
  const seen: string[] = []
  for (const id of ['', 'abc', '../v1/orders', `${CHECKOUT}/x`]) {
    assert.deepEqual(await claimLicence(id, CONFIG, fakePolar({}, seen)), { ok: false, error: 'invalid' })
  }
  assert.equal(seen.length, 0)
})

await test('an unknown checkout is not found', async () => {
  assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar({})), { ok: false, error: 'not_found' })
})

await test("another organization's checkout is not found", async () => {
  assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar(checkout('succeeded', { organization_id: 'other' }))), { ok: false, error: 'not_found' })
})

await test('open or confirmed checkouts are pending; expired or failed are unpaid', async () => {
  for (const s of ['open', 'confirmed']) assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar(checkout(s))), { ok: false, error: 'pending' })
  for (const s of ['expired', 'failed']) assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar(checkout(s))), { ok: false, error: 'unpaid' })
})

await test('a paid Max checkout returns the Max key', async () => {
  const routes = { ...checkout('succeeded'), ...keys(POLAR.benefits.max, [{ customer_id: 'cust_1', key: 'CQMAX-1', status: 'granted' }]), ...keys(POLAR.benefits.pro, []) }
  assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar(routes)), { ok: true, tier: 'max', key: 'CQMAX-1' })
})

await test('a paid Pro checkout returns the Pro key, ignoring other customers and revoked keys', async () => {
  const routes = {
    ...checkout('succeeded'),
    ...keys(POLAR.benefits.max, [{ customer_id: 'cust_2', key: 'CQMAX-OTHER', status: 'granted' }]),
    ...keys(POLAR.benefits.pro, [
      { customer_id: 'cust_1', key: 'CQPRO-OLD', status: 'revoked', created_at: '2026-12-01' },
      { customer_id: 'cust_1', key: 'CQPRO-NEW', status: 'granted', created_at: '2026-12-16' },
    ]),
  }
  assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar(routes)), { ok: true, tier: 'pro', key: 'CQPRO-NEW' })
})

await test('paid but no key yet is pending, so the page asks again', async () => {
  const routes = { ...checkout('succeeded'), ...keys(POLAR.benefits.max, []), ...keys(POLAR.benefits.pro, []) }
  assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar(routes)), { ok: false, error: 'pending' })
})

await test('Polar errors become upstream, and are logged', async () => {
  const log = console.error
  console.error = () => {}
  try {
    assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, fakePolar({ [`/v1/checkouts/${CHECKOUT}`]: { status: 500 } })), { ok: false, error: 'upstream' })
    const offline = (async () => { throw new Error('offline') }) as typeof fetch
    assert.deepEqual(await claimLicence(CHECKOUT, CONFIG, offline), { ok: false, error: 'upstream' })
  } finally { console.error = log }
})

await test('the rate limit allows 30 a minute per address', () => {
  const now = 1_000_000
  for (let i = 0; i < 30; i++) assert.equal(allowRequest('9.9.9.9', now), true)
  assert.equal(allowRequest('9.9.9.9', now), false)
  assert.equal(allowRequest('8.8.8.8', now), true)
  assert.equal(allowRequest('9.9.9.9', now + 61_000), true)
})

await test('the endpoint answers with the API envelope and no caching', async () => {
  delete process.env.POLAR_ACCESS_TOKEN
  const res = await GET(new Request(`https://x.test/api/claim?checkout_id=${CHECKOUT}`, { headers: { 'x-forwarded-for': '7.7.7.7' } }))
  assert.equal(res.status, 503)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await res.json(), { success: false, data: null, error: 'not_configured' })
})

console.log(`claim: ${passed} tests passed`)
