/**
 * Tests the notification wording: upbeat and confident, never guilt-tripping, always names the streak,
 * and changes from day to day.
 *   node scripts/test-reminder-copy.ts
 */
import assert from 'node:assert/strict'
import { eveningReminder, goalReached, lastChanceReminder, morningReminder, streakMilestone } from '../src/content/reminders.ts'
import type { Reminder } from '../src/content/reminders.ts'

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

const SEEDS = Array.from({ length: 30 }, (_, i) => i)
const STREAKS = [0, 1, 2, 9, 120]
const all: Reminder[] = []
for (const seed of SEEDS) {
  for (const streak of STREAKS) {
    all.push(eveningReminder({ left: 20, streak }, seed), morningReminder({ left: 30, streak }, seed), goalReached(streak, seed))
    if (streak > 0) all.push(lastChanceReminder({ left: 10, streak }, seed))
  }
}
for (const streak of [3, 7, 30, 100, 365, 500, 1000]) {
  const m = streakMilestone(streak)
  if (m) all.push(m)
}

const GUILT = /\b(begging|beg|worried|misses you|miss you|guilt|disappoint|sad|lose|losing|lost|don't let|do not let)\b/i

test('no message guilt-trips the learner', () => {
  for (const m of all) assert.doesNotMatch(`${m.title} ${m.body}`, GUILT, `${m.title} / ${m.body}`)
})

test('every message has a short title and a body', () => {
  for (const m of all) {
    assert.ok(m.title.length > 0 && m.title.length <= 60, m.title)
    assert.ok(m.body.length > 0 && m.body.length <= 140, m.body)
  }
})

test('streak reminders always name the streak length', () => {
  for (const seed of SEEDS) {
    for (const streak of [2, 9, 120]) {
      const msgs = [eveningReminder({ left: 20, streak }, seed), morningReminder({ left: 30, streak }, seed), lastChanceReminder({ left: 10, streak }, seed), goalReached(streak, seed)]
      for (const m of msgs) assert.match(`${m.title} ${m.body}`, new RegExp(`\\b${streak}\\b`), `${m.title} / ${m.body}`)
    }
  }
})

test('the wording changes from day to day', () => {
  const titles = new Set(SEEDS.map((seed) => eveningReminder({ left: 20, streak: 4 }, seed).title))
  assert.ok(titles.size >= 4, `only ${titles.size} different titles`)
  const mornings = new Set(SEEDS.map((seed) => morningReminder({ left: 20, streak: 0 }, seed).title))
  assert.ok(mornings.size >= 4, `only ${mornings.size} different morning titles`)
})

test('milestones keep coming however long the streak gets', () => {
  for (const streak of [3, 7, 30, 100, 365, 500, 1000]) assert.notEqual(streakMilestone(streak), null, `${streak}`)
  assert.equal(streakMilestone(4), null)
})

console.log(`reminder copy: ${passed} tests passed`)
