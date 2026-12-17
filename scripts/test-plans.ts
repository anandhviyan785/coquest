/**
 * Tests CoQuest Pro and Max: the account plan API answers, welcome gems (once per plan),
 * weekly streak freezes and boss retries, the offline grace period, certificates and detailed stats.
 *   node scripts/test-plans.ts
 */
import assert from 'node:assert/strict'
import { COURSES, courseSteps } from '../src/content/index.ts'
import { certificateUrl, earnedCertificates, linkedInUrl, readCertificate } from '../src/lib/certificates.ts'
import { focusUnits, unitStats } from '../src/lib/detailedStats.ts'
import { returnPathOf } from '../src/lib/embedCheckout.ts'
import { newUserState } from '../src/lib/gamification.ts'
import { fetchAccountPlan, readPlanResponse, requestCheckout } from '../src/lib/planApi.ts'
import { GRACE_MS, activatePlan, activeTier, applyWeeklyPerks, bossRetriesLeft, applyAccountPlan, endPlan, needsRecheck, readPlan, spendBossRetry } from '../src/lib/plans.ts'
import { MAX_SAVERS } from '../src/lib/rewards.ts'
import type { UserState } from '../src/lib/types.ts'

let passed = 0
const test = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn()
    passed += 1
  } catch (err) {
    console.error(`FAIL ${name}`)
    throw err
  }
}

const MON = '2026-12-14'
const NEXT_MON = '2026-12-21'
const NOW = new Date('2026-12-16T10:00:00Z')
const LATER = (ms: number) => new Date(NOW.getTime() + ms)
const fresh = (): UserState => ({ ...newUserState('ada'), freezes: 0 })

// ── Plan API answers ────────────────────────────────────────────────────
await test("the server's answer becomes a plan, and odd answers are not trusted", () => {
  assert.deepEqual(readPlanResponse(200, { success: true, data: { tier: 'max' } }), { ok: true, tier: 'max' })
  assert.deepEqual(readPlanResponse(200, { success: true, data: { tier: null } }), { ok: true, tier: null })
  assert.deepEqual(readPlanResponse(200, { success: true, data: { tier: 'ultra' } }), { ok: false, reason: 'unavailable' })
  assert.deepEqual(readPlanResponse(401, { success: false, error: 'unauthorized' }), { ok: false, reason: 'signed_out' })
  assert.deepEqual(readPlanResponse(503, { success: false, error: 'not_configured' }), { ok: false, reason: 'not_configured' })
  assert.deepEqual(readPlanResponse(502, null), { ok: false, reason: 'unavailable' })
  assert.deepEqual(readPlanResponse(502, { success: false, error: 'polar_access' }), { ok: false, reason: 'polar_access' })
})
const LOCAL_WHO = { accountId: 'acc-12345678', email: 'ada@example.com', token: null }
await test('the plan is asked for by account (in the body, never the URL), and a network failure is reported', async () => {
  let seen: { url: string; init: RequestInit } | null = null
  const fake = (async (url: string, init: RequestInit) => {
    seen = { url, init }
    return new Response(JSON.stringify({ success: true, data: { tier: 'pro' } }), { status: 200 })
  }) as typeof fetch
  assert.deepEqual(await fetchAccountPlan(LOCAL_WHO, fake), { ok: true, tier: 'pro' })
  assert.equal(seen!.url, '/api/plan')
  assert.equal(seen!.init.method, 'POST')
  assert.deepEqual(JSON.parse(String(seen!.init.body)), { accountId: 'acc-12345678', email: 'ada@example.com' })
  assert.equal((seen!.init.headers as Record<string, string>).Authorization, undefined)
  await fetchAccountPlan({ ...LOCAL_WHO, token: 'tok' }, fake)
  assert.equal((seen!.init.headers as Record<string, string>).Authorization, 'Bearer tok')
  assert.deepEqual(await fetchAccountPlan({ accountId: null, email: null, token: null }, fake), { ok: false, reason: 'signed_out' })
  const broken = (async () => { throw new Error('offline') }) as typeof fetch
  assert.deepEqual(await fetchAccountPlan(LOCAL_WHO, broken), { ok: false, reason: 'network' })
})
await test('checkout sends the plan and account and opens only a Polar page', async () => {
  let sent: unknown = null
  const fake = (url: string) => (async (_u: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body))
    return new Response(JSON.stringify({ success: true, data: { url } }), { status: 200 })
  }) as typeof fetch
  assert.deepEqual(await requestCheckout('max', LOCAL_WHO, fake('https://polar.sh/checkout/polar_c_1')), { ok: true, url: 'https://polar.sh/checkout/polar_c_1' })
  assert.deepEqual(sent, { tier: 'max', accountId: 'acc-12345678', email: 'ada@example.com' })
  assert.deepEqual(await requestCheckout('max', LOCAL_WHO, fake('https://evil.example/pay')), { ok: false, reason: 'unavailable' })
})
await test("the account's plan switches perks on, and no plan ends them", () => {
  const on = applyAccountPlan(fresh(), 'pro', MON, NOW)
  assert.equal(activeTier(on, NOW), 'pro')
  assert.equal(applyAccountPlan(on, null, MON, NOW).plan, null)
  assert.equal(applyAccountPlan(fresh(), null, MON, NOW).plan, null)
})

// ── Perks ───────────────────────────────────────────────────────────────
await test('Pro gives 10,000 gems and 1 freeze; Max gives 50,000 gems and 3 freezes', () => {
  const pro = activatePlan(fresh(), 'pro', MON, NOW)
  assert.equal(pro.gems, 10_000)
  assert.equal(pro.freezes, 1)
  const max = activatePlan(fresh(), 'max', MON, NOW)
  assert.equal(max.gems, 50_000)
  assert.equal(max.freezes, 3)
})
await test('welcome gems come once per plan, even after cancelling and subscribing again', () => {
  const once = activatePlan(fresh(), 'pro', MON, NOW)
  const again = activatePlan(endPlan(once), 'pro', MON, NOW)
  assert.equal(again.gems, 10_000)
  const upgraded = activatePlan(again, 'max', MON, NOW)
  assert.equal(upgraded.gems, 60_000)
})
await test('free freezes come once a week and never above the usual cap', () => {
  const s = activatePlan(fresh(), 'max', MON, NOW)
  assert.equal(applyWeeklyPerks(s, '2026-12-18', NOW).freezes, 3, 'same week: nothing new')
  const next = applyWeeklyPerks(s, NEXT_MON, LATER(5 * 24 * 3600 * 1000))
  assert.equal(next.freezes, MAX_SAVERS)
})
await test('re-checking the account does not give gems or freezes twice', () => {
  const s = activatePlan(fresh(), 'pro', MON, NOW)
  const checked = applyAccountPlan(s, 'pro', MON, LATER(3600 * 1000))
  assert.equal(checked.gems, s.gems)
  assert.equal(checked.freezes, s.freezes)
})
await test('Pro has 3 boss retries a week and Max has 5, refilled each week', () => {
  let s = activatePlan(fresh(), 'pro', MON, NOW)
  assert.equal(bossRetriesLeft(s, MON, NOW), 3)
  for (let i = 0; i < 4; i += 1) s = spendBossRetry(s, MON, NOW)
  assert.equal(bossRetriesLeft(s, MON, NOW), 0)
  assert.equal(bossRetriesLeft(s, NEXT_MON, NOW), 3)
  assert.equal(bossRetriesLeft(activatePlan(fresh(), 'max', MON, NOW), MON, NOW), 5)
})
await test('the free plan has no boss retries', () => {
  assert.equal(bossRetriesLeft(fresh(), MON, NOW), 0)
  assert.equal(spendBossRetry(fresh(), MON, NOW).plan, null)
})
await test('perks keep working offline for a week, then stop until the account is checked again', () => {
  const s = activatePlan(fresh(), 'max', MON, NOW)
  assert.equal(needsRecheck(s, LATER(3600 * 1000)), false)
  assert.equal(needsRecheck(s, LATER(25 * 3600 * 1000)), true)
  assert.equal(activeTier(s, LATER(GRACE_MS - 1000)), 'max')
  assert.equal(activeTier(s, LATER(GRACE_MS + 1000)), null)
})
await test('saved plans are read back, and tampered ones are dropped', () => {
  const s = activatePlan(fresh(), 'pro', MON, NOW)
  assert.deepEqual(readPlan(JSON.parse(JSON.stringify(s.plan))), s.plan)
  assert.equal(readPlan({ tier: 'ultra', checkedAt: NOW.toISOString() }), null)
  assert.equal(readPlan('pro'), null)
})

// ── Certificates ────────────────────────────────────────────────────────
const finished = (courseIndex: number): UserState => {
  const s = fresh()
  const steps = courseSteps(COURSES[courseIndex])
  const lessons = Object.fromEntries(steps.map((id, i) => [id, { at: `2026-11-${String(10 + (i % 15)).padStart(2, '0')}T09:00:00Z`, accuracy: 90, xp: 20, perfect: false }]))
  return { ...s, lessons }
}

await test('a certificate is earned only by finishing every lesson and boss of a course', () => {
  assert.equal(earnedCertificates(fresh()).length, 0)
  const s = finished(0)
  const [cert] = earnedCertificates(s)
  assert.equal(cert.courseId, COURSES[0].id)
  const firstStep = courseSteps(COURSES[0])[0]
  const { [firstStep]: _dropped, ...almost } = s.lessons
  assert.equal(earnedCertificates({ ...s, lessons: almost }).length, 0)
})
await test('the share link opens the same certificate, and altered links do not', () => {
  const [cert] = earnedCertificates(finished(0))
  const url = new URL(certificateUrl(cert))
  assert.deepEqual(readCertificate(url.search), cert)
  assert.equal(readCertificate('?c=cobol&n=ada&d=2026-11-24'), null)
  assert.equal(readCertificate('?c=python&n=&d=2026-11-24'), null)
  assert.equal(readCertificate('?c=python&n=ada&d=yesterday'), null)
})
await test('the LinkedIn link fills in the certification form', () => {
  const [cert] = earnedCertificates(finished(0))
  const url = new URL(linkedInUrl(cert))
  assert.equal(url.hostname, 'www.linkedin.com')
  assert.equal(url.searchParams.get('organizationName'), 'CoQuest')
  assert.equal(url.searchParams.get('certId'), cert.id)
  assert.match(url.searchParams.get('certUrl') ?? '', /^https:\/\/www\.coquest\.website\/certificate\?/)
})

// ── Detailed stats ──────────────────────────────────────────────────────
await test('unit stats cover started units, and weak ones are suggested first', () => {
  const unit = COURSES[0].units[0]
  const [a, b] = unit.lessons
  const s: UserState = { ...fresh(), lessons: { [a.id]: { at: NOW.toISOString(), accuracy: 50, xp: 20, perfect: false }, [b.id]: { at: NOW.toISOString(), accuracy: 70, xp: 20, perfect: false } } }
  const stats = unitStats(s)
  assert.equal(stats.length, 1)
  assert.equal(stats[0].accuracy, 60)
  assert.equal(stats[0].done, 2)
  assert.equal(focusUnits(stats)[0].unit, unit.title)
})

await test('the pop-up checkout returns to CoQuest only for its own success URL', () => {
  const origin = 'https://www.coquest.website'
  assert.equal(returnPathOf(`${origin}/plans?checkout_id=abc`, origin), '/plans?checkout_id=abc')
  assert.equal(returnPathOf('https://evil.example/plans?checkout_id=abc', origin), null)
  assert.equal(returnPathOf('not a url', origin), null)
})

await test('the server refusing a second subscription reads as "subscribed"', () => {
  assert.deepEqual(readPlanResponse(409, { success: false, data: { tier: 'pro' }, error: 'subscribed' }), { ok: false, reason: 'subscribed' })
})

console.log(`plans: ${passed} tests passed`)
