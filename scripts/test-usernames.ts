/**
 * Tests the shared username list (supabase/usernames.sql) client with a fake Supabase.
 *   node scripts/test-usernames.ts
 */
import assert from 'node:assert/strict'
import { claimUsername, freeVariant, starterUsername, usernameVariants } from '../src/lib/usernames.ts'

const CONFIG = { url: 'https://sb.test', key: 'sb_publishable_test' }
const ACCOUNT = 'acc-11111111'

let passed = 0
const test = async (name: string, fn: () => void | Promise<void>) => {
  try { await fn(); passed++ } catch (err) { console.error(`FAIL ${name}`); throw err }
}

const answering = (answer: unknown, status = 200, seen: { url: string; init: RequestInit }[] = []) =>
  (async (url: string, init: RequestInit) => {
    seen.push({ url, init })
    return new Response(JSON.stringify(answer), { status })
  }) as typeof fetch

await test('a name is claimed through the claim_username function with the public key', async () => {
  const seen: { url: string; init: RequestInit }[] = []
  assert.equal(await claimUsername(ACCOUNT, ' Ada_L ', CONFIG, answering('ok', 200, seen)), 'ok')
  assert.equal(seen[0].url, 'https://sb.test/rest/v1/rpc/claim_username')
  assert.equal(seen[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(String(seen[0].init.body)), { p_account: ACCOUNT, p_name: 'Ada_L' })
  assert.equal((seen[0].init.headers as Record<string, string>).apikey, CONFIG.key)
})
await test('taken and invalid answers come through; anything else counts as offline', async () => {
  assert.equal(await claimUsername(ACCOUNT, 'ada', CONFIG, answering('taken')), 'taken')
  assert.equal(await claimUsername(ACCOUNT, 'ada', CONFIG, answering('invalid')), 'invalid')
  assert.equal(await claimUsername(ACCOUNT, 'ada', CONFIG, answering('surprise')), 'offline')
  assert.equal(await claimUsername(ACCOUNT, 'ada', CONFIG, answering({ message: 'boom' }, 500)), 'offline')
  const broken = (async () => { throw new Error('offline') }) as typeof fetch
  assert.equal(await claimUsername(ACCOUNT, 'ada', CONFIG, broken), 'offline')
})
await test('without the list configured nothing is sent and nothing is blocked', async () => {
  const seen: { url: string; init: RequestInit }[] = []
  assert.equal(await claimUsername(ACCOUNT, 'ada', {}, answering('taken', 200, seen)), 'offline')
  assert.equal(seen.length, 0)
})
await test('variants add a number and stay within 20 characters', () => {
  const variants = usernameVariants('ada')
  assert.deepEqual(variants.slice(0, 3), ['ada2', 'ada3', 'ada4'])
  for (const v of usernameVariants('a_very_long_username')) assert.ok(v.length <= 20, v)
  assert.equal(usernameVariants('a_very_long_username')[0], 'a_very_long_usernam2')
})
await test('the first free variant is claimed, or null when none can be checked', async () => {
  const taken = new Set(['ada2', 'ada3'])
  const fake = (async (_url: string, init: RequestInit) => {
    const { p_name } = JSON.parse(String(init.body)) as { p_name: string }
    return new Response(JSON.stringify(taken.has(p_name) ? 'taken' : 'ok'), { status: 200 })
  }) as typeof fetch
  assert.equal(await freeVariant(ACCOUNT, 'ada', CONFIG, fake), 'ada4')
  assert.equal(await freeVariant(ACCOUNT, 'ada', {}, fake), null)
})

await test('a new account starts with a valid, neutral name', async () => {
  for (let i = 0; i < 50; i += 1) assert.match(starterUsername(), /^explorer_\d{6}$/)
})

console.log(`usernames: ${passed} tests passed`)
