/**
 * Tests CoQuest Pro and Max: licence checks against Polar's answers, welcome gems (once per plan),
 * weekly streak freezes and boss retries, the offline grace period, certificates and detailed stats.
 *   node scripts/test-plans.ts
 */
import assert from 'node:assert/strict'
import { COURSES, courseSteps } from '../src/content/index.ts'
import { certificateUrl, earnedCertificates, linkedInUrl, readCertificate } from '../src/lib/certificates.ts'
import { focusUnits, unitStats } from '../src/lib/detailedStats.ts'
import { newUserState } from '../src/lib/gamification.ts'
import { checkLicence, readValidation } from '../src/lib/polar.ts'
import { GRACE_MS, activatePlan, activeTier, applyWeeklyPerks, bossRetriesLeft, confirmPlan, endPlan, needsRecheck, readPlan, spendBossRetry } from '../src/lib/plans.ts'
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
const CONFIG = { organizationId: 'org-1', benefits: { pro: 'benefit-pro', max: 'benefit-max' } }
const fresh = (): UserState => ({ ...newUserState('ada'), freezes: 0 })

// ── Licence checks ──────────────────────────────────────────────────────
await test('a granted Pro key unlocks Pro and a Max key unlocks Max', () => {
  assert.deepEqual(readValidation(200, { status: 'granted', benefit_id: 'benefit-pro' }, CONFIG, NOW), { ok: true, tier: 'pro' })
  assert.deepEqual(readValidation(200, { status: 'granted', benefit_id: 'benefit-max' }, CONFIG, NOW), { ok: true, tier: 'max' })
})
await test('cancelled, disabled or expired keys do not unlock anything', () => {
  assert.equal(readValidation(200, { status: 'revoked', benefit_id: 'benefit-pro' }, CONFIG, NOW).ok, false)
  assert.equal(readValidation(200, { status: 'disabled', benefit_id: 'benefit-max' }, CONFIG, NOW).ok, false)
  assert.equal(readValidation(200, { status: 'granted', benefit_id: 'benefit-max', expires_at: '2026-12-01T00:00:00Z' }, CONFIG, NOW).ok, false)
})
await test('unknown keys and keys for other products are refused', () => {
  assert.deepEqual(readValidation(404, { error: 'ResourceNotFound' }, CONFIG, NOW), { ok: false, reason: 'invalid' })
  assert.deepEqual(readValidation(200, { status: 'granted', benefit_id: 'something-else' }, CONFIG, NOW), { ok: false, reason: 'unknown_plan' })
})
await test('the key is sent to Polar with the organisation id, and odd input never is', async () => {
  let sent: unknown = null
  const fake = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body))
    return new Response(JSON.stringify({ status: 'granted', benefit_id: 'benefit-max' }), { status: 200 })
  }) as typeof fetch
  assert.deepEqual(await checkLicence('  ABCD-1234-EFGH  ', CONFIG, fake), { ok: true, tier: 'max' })
  assert.deepEqual(sent, { key: 'ABCD-1234-EFGH', organization_id: 'org-1' })
  sent = null
  assert.equal((await checkLicence('<script>', CONFIG, fake)).ok, false)
  assert.equal(sent, null)
})
await test('before Polar is set up, nothing is checked', async () => {
  assert.deepEqual(await checkLicence('ABCD-1234-EFGH', { organizationId: '', benefits: { pro: '', max: '' } }), { ok: false, reason: 'not_configured' })
})
await test('a network failure is reported as such', async () => {
  const broken = (async () => { throw new Error('offline') }) as typeof fetch
  assert.deepEqual(await checkLicence('ABCD-1234-EFGH', CONFIG, broken), { ok: false, reason: 'network' })
})

// ── Perks ───────────────────────────────────────────────────────────────
await test('Pro gives 10,000 gems and 1 freeze; Max gives 50,000 gems and 3 freezes', () => {
  const pro = activatePlan(fresh(), 'pro', 'KEY-PRO-1', MON, NOW)
  assert.equal(pro.gems, 10_000)
  assert.equal(pro.freezes, 1)
  const max = activatePlan(fresh(), 'max', 'KEY-MAX-1', MON, NOW)
  assert.equal(max.gems, 50_000)
  assert.equal(max.freezes, 3)
})
await test('welcome gems come once per plan, even after cancelling and subscribing again', () => {
  const once = activatePlan(fresh(), 'pro', 'KEY-PRO-1', MON, NOW)
  const again = activatePlan(endPlan(once), 'pro', 'KEY-PRO-2', MON, NOW)
  assert.equal(again.gems, 10_000)
  const upgraded = activatePlan(again, 'max', 'KEY-MAX-1', MON, NOW)
  assert.equal(upgraded.gems, 60_000)
})
await test('free freezes come once a week and never above the usual cap', () => {
  const s = activatePlan(fresh(), 'max', 'KEY-MAX-1', MON, NOW)
  assert.equal(applyWeeklyPerks(s, '2026-12-18', NOW).freezes, 3, 'same week: nothing new')
  const next = applyWeeklyPerks(s, NEXT_MON, LATER(5 * 24 * 3600 * 1000))
  assert.equal(next.freezes, MAX_SAVERS)
})
await test('re-checking the key does not give gems or freezes twice', () => {
  const s = activatePlan(fresh(), 'pro', 'KEY-PRO-1', MON, NOW)
  const checked = confirmPlan(s, 'pro', MON, LATER(3600 * 1000))
  assert.equal(checked.gems, s.gems)
  assert.equal(checked.freezes, s.freezes)
})
await test('Pro has 3 boss retries a week and Max has 5, refilled each week', () => {
  let s = activatePlan(fresh(), 'pro', 'KEY-PRO-1', MON, NOW)
  assert.equal(bossRetriesLeft(s, MON, NOW), 3)
  for (let i = 0; i < 4; i += 1) s = spendBossRetry(s, MON, NOW)
  assert.equal(bossRetriesLeft(s, MON, NOW), 0)
  assert.equal(bossRetriesLeft(s, NEXT_MON, NOW), 3)
  assert.equal(bossRetriesLeft(activatePlan(fresh(), 'max', 'KEY-MAX-1', MON, NOW), MON, NOW), 5)
})
await test('the free plan has no boss retries', () => {
  assert.equal(bossRetriesLeft(fresh(), MON, NOW), 0)
  assert.equal(spendBossRetry(fresh(), MON, NOW).plan, null)
})
await test('perks keep working offline for a week, then stop until Polar confirms the key', () => {
  const s = activatePlan(fresh(), 'max', 'KEY-MAX-1', MON, NOW)
  assert.equal(needsRecheck(s, LATER(3600 * 1000)), false)
  assert.equal(needsRecheck(s, LATER(25 * 3600 * 1000)), true)
  assert.equal(activeTier(s, LATER(GRACE_MS - 1000)), 'max')
  assert.equal(activeTier(s, LATER(GRACE_MS + 1000)), null)
})
await test('saved plans are read back, and tampered ones are dropped', () => {
  const s = activatePlan(fresh(), 'pro', 'KEY-PRO-1', MON, NOW)
  assert.deepEqual(readPlan(JSON.parse(JSON.stringify(s.plan))), s.plan)
  assert.equal(readPlan({ tier: 'ultra', key: 'x', checkedAt: NOW.toISOString() }), null)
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

console.log(`plans: ${passed} tests passed`)
