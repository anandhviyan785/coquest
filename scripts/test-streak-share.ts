/**
 * Tests the streak celebration rules: when it shows, the week strip, the next milestone and the cheer line.
 *   node scripts/test-streak-share.ts
 */
import assert from 'node:assert/strict'
import { EVOLVE_FROM, MAX_FLAME_DAYS, flameLook, mixStops } from '../src/lib/flameLook.ts'
import { extendsStreakToday, nextMilestone, shareFileName, streakCheer, streakWeek } from '../src/lib/streakShare.ts'

let passed = 0
const test = (name: string, fn: () => void) => {
  try {
    fn()
    passed += 1
  } catch (err) {
    console.error(`FAIL ${name}`)
    throw err
  }
}

const TODAY = '2026-12-04' // a Friday

test('the first activity of the day extends the streak', () => {
  assert.equal(extendsStreakToday('2026-12-03', TODAY), true)
  assert.equal(extendsStreakToday(null, TODAY), true)
})

test('a second activity on the same day does not', () => {
  assert.equal(extendsStreakToday(TODAY, TODAY), false)
})

test('the week strip is the last seven days ending today', () => {
  const week = streakWeek(14, TODAY)
  assert.equal(week.length, 7)
  assert.equal(week[0].key, '2026-11-28')
  assert.equal(week[6].key, TODAY)
  assert.deepEqual(week.map((d) => d.label), ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'])
  assert.equal(week.filter((d) => d.today).length, 1)
  assert.ok(week[6].today)
})

test('only days inside the streak are lit', () => {
  const week = streakWeek(3, TODAY)
  assert.deepEqual(week.map((d) => d.lit), [false, false, false, false, true, true, true])
  assert.ok(streakWeek(30, TODAY).every((d) => d.lit))
})

test('the next milestone is the first reward ahead', () => {
  assert.deepEqual(nextMilestone(1), { days: 7, left: 6 })
  assert.deepEqual(nextMilestone(7), { days: 30, left: 23 })
  assert.deepEqual(nextMilestone(14), { days: 30, left: 16 })
  assert.deepEqual(nextMilestone(99), { days: 100, left: 1 })
  assert.equal(nextMilestone(100), null)
})

test('milestone days get their own cheer', () => {
  assert.match(streakCheer(1), /Day one/)
  assert.match(streakCheer(7), /week/)
  assert.match(streakCheer(14), /2 weeks/)
  assert.match(streakCheer(30), /month/)
  assert.match(streakCheer(100), /100 days/)
  assert.ok(streakCheer(15).length > 0)
})

test('the shared file is named after the streak', () => {
  assert.equal(shareFileName(14), 'coquest-14-day-streak.png')
})

// ── Flame evolution ───────────────────────────────────────────────────────
test('up to 13 days the flame is the normal orange fire', () => {
  for (const days of [0, 1, 7, 13]) {
    const look = flameLook(days)
    assert.equal(look.outer, '#FF9600')
    assert.equal(look.inner, '#FFC800')
    assert.equal(look.scale, 1)
    assert.equal(look.bolts, 0)
  }
})

test('at 14 days the flame starts to change and gets a few bolts', () => {
  const look = flameLook(EVOLVE_FROM)
  assert.notEqual(look.outer, '#FF9600')
  assert.equal(look.bolts, 2)
})

test('the flame keeps growing and gaining bolts', () => {
  const days = [14, 30, 100, 180, 365]
  const looks = days.map(flameLook)
  for (let i = 1; i < looks.length; i++) {
    assert.ok(looks[i].scale > looks[i - 1].scale, `bigger at ${days[i]}`)
    assert.ok(looks[i].bolts > looks[i - 1].bolts, `more bolts at ${days[i]}`)
  }
})

test('it gets bluer as the streak grows, bluest at 365', () => {
  const blue = (hex: string) => parseInt(hex.slice(5, 7), 16) - parseInt(hex.slice(1, 3), 16)
  const looks = [14, 60, 150, 250, 365].map(flameLook)
  for (let i = 1; i < looks.length; i++) assert.ok(blue(looks[i].outer) > blue(looks[i - 1].outer))
  assert.equal(flameLook(MAX_FLAME_DAYS).outer, '#1E4FFF')
  assert.deepEqual(flameLook(1000), flameLook(MAX_FLAME_DAYS))
})

test('the background gets bluer with the flame', () => {
  const blue = (hex: string) => parseInt(hex.slice(5, 7), 16) - parseInt(hex.slice(1, 3), 16)
  assert.deepEqual(flameLook(7).sky, ['#FFB300', '#FF7A00', '#FF3D5A'])
  const skies = [7, 14, 100, 250, 365].map((d) => flameLook(d).sky[1])
  for (let i = 1; i < skies.length; i++) assert.ok(blue(skies[i]) > blue(skies[i - 1]))
})

test('stage names follow the colour', () => {
  assert.equal(flameLook(13).stage, 'Flame')
  assert.equal(flameLook(14).stage, 'Charged flame')
  assert.ok(flameLook(14).evolved && !flameLook(13).evolved)
  assert.equal(flameLook(150).stage, 'Violet flame')
  assert.equal(flameLook(300).stage, 'Blue flame')
  assert.equal(flameLook(365).stage, 'Blue legend flame')
})

test('colours mix evenly between stops', () => {
  assert.equal(mixStops(['#000000', '#FFFFFF'], 0), '#000000')
  assert.equal(mixStops(['#000000', '#FFFFFF'], 1), '#FFFFFF')
  assert.equal(mixStops(['#000000', '#FFFFFF'], 0.5), '#808080')
})

console.log(`streak share: ${passed} tests passed`)
