/**
 * Tests the streak celebration rules: when it shows, the week strip, the next milestone and the cheer line.
 *   node scripts/test-streak-share.ts
 */
import assert from 'node:assert/strict'
import { EVOLVE_FROM, MAX_FLAME_DAYS, flameLook, mixStops } from '../src/lib/flameLook.ts'
import { extendsStreakToday, nextMilestone, shareFileName, shouldCelebrateStreak, streakCheer, streakWeek } from '../src/lib/streakShare.ts'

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
test('up to 6 days the flame is the normal orange fire', () => {
  for (const days of [0, 1, 2, 6]) {
    const look = flameLook(days)
    assert.equal(look.outer, '#FF9600')
    assert.equal(look.inner, '#FFC800')
    assert.equal(look.scale, 1)
    assert.equal(look.bolts, 0)
    assert.equal(look.crackles, 0)
  }
})

test('from day 7 the flame starts to grow and crackle with a first bolt', () => {
  const look = flameLook(EVOLVE_FROM)
  assert.equal(EVOLVE_FROM, 7)
  assert.ok(look.evolved)
  assert.ok(look.scale > 1)
  assert.equal(look.bolts, 1)
  assert.ok(look.crackles >= 1)
})

test('the flame keeps growing, with more bolts and lightning, all the way to 365', () => {
  const days = [7, 14, 30, 100, 180, 250, 365]
  const looks = days.map(flameLook)
  for (let i = 1; i < looks.length; i++) {
    assert.ok(looks[i].scale > looks[i - 1].scale, `bigger at ${days[i]}`)
    assert.ok(looks[i].bolts > looks[i - 1].bolts, `more bolts at ${days[i]}`)
    assert.ok(looks[i].crackles >= looks[i - 1].crackles, `at least as much lightning at ${days[i]}`)
  }
  assert.ok(flameLook(365).crackles > flameLook(7).crackles)
  assert.ok(flameLook(10).scale > flameLook(8).scale, 'grows day by day, not in jumps')
})

test('it gets bluer as the streak grows, bluest at 365', () => {
  const blue = (hex: string) => parseInt(hex.slice(5, 7), 16) - parseInt(hex.slice(1, 3), 16)
  const looks = [7, 60, 150, 250, 365].map(flameLook)
  for (let i = 1; i < looks.length; i++) assert.ok(blue(looks[i].outer) > blue(looks[i - 1].outer))
  assert.equal(flameLook(MAX_FLAME_DAYS).outer, '#1E4FFF')
  assert.deepEqual(flameLook(1000), flameLook(MAX_FLAME_DAYS))
})

test('the streak background is always blue, getting deeper with the streak', () => {
  const blue = (hex: string) => parseInt(hex.slice(5, 7), 16) - parseInt(hex.slice(1, 3), 16)
  for (const days of [1, 2, 7, 100, 365]) for (const c of flameLook(days).sky) assert.ok(blue(c) > 0, `${c} at ${days}`)
  const lum = (hex: string) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0)
  assert.ok(lum(flameLook(365).sky[2]) < lum(flameLook(1).sky[2]))
})

test('stage names follow the flame', () => {
  assert.equal(flameLook(6).stage, 'Flame')
  assert.equal(flameLook(7).stage, 'Charged flame')
  assert.ok(flameLook(7).evolved && !flameLook(6).evolved)
  assert.equal(flameLook(150).stage, 'Violet flame')
  assert.equal(flameLook(300).stage, 'Blue flame')
  assert.equal(flameLook(365).stage, 'Blue legend flame')
})

test('colours mix evenly between stops', () => {
  assert.equal(mixStops(['#000000', '#FFFFFF'], 0), '#000000')
  assert.equal(mixStops(['#000000', '#FFFFFF'], 1), '#FFFFFF')
  assert.equal(mixStops(['#000000', '#FFFFFF'], 0.5), '#808080')
})

test('no streak screen on day 1, the streak has not started yet', () => {
  assert.equal(shouldCelebrateStreak(1, null, TODAY), false)
  assert.equal(shouldCelebrateStreak(0, null, TODAY), false)
})

test('from day 2 the streak screen shows after the first lesson of each day', () => {
  assert.equal(shouldCelebrateStreak(2, null, TODAY), true)
  assert.equal(shouldCelebrateStreak(3, '2026-12-03', TODAY), true)
})

test('the streak screen shows once a day, even if a puzzle already moved the streak on', () => {
  assert.equal(shouldCelebrateStreak(5, TODAY, TODAY), false)
})

test('the streak screen keeps showing however long the streak gets', () => {
  assert.equal(shouldCelebrateStreak(400, '2026-12-03', TODAY), true)
  assert.equal(shouldCelebrateStreak(2000, '2026-12-03', TODAY), true)
})

console.log(`streak share: ${passed} tests passed`)
