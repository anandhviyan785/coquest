/**
 * Tests the push reminder pieces that run outside a browser: the message picked for each reminder
 * time, the public VAPID key check, and the key decoding the browser needs to subscribe.
 *   node scripts/test-push.ts
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { daySeed, pushReminder } from '../supabase/functions/_shared/reminderCopy.ts'
import { parsePublicConfig } from '../src/lib/publicConfig.ts'
import { vapidKeyBytes } from '../src/lib/pushKey.ts'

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

// A real-shaped VAPID public key: 65 bytes (0x04 then two 32-byte coordinates), base64url without padding.
const KEY_BYTES = new Uint8Array(65).map((_, i) => (i === 0 ? 4 : i))
const KEY = Buffer.from(KEY_BYTES).toString('base64url')

test('the day seed changes with the day and stays the same within it', () => {
  assert.equal(daySeed('2026-12-08'), daySeed('2026-12-08'))
  assert.notEqual(daySeed('2026-12-08'), daySeed('2026-12-09'))
})

test('each reminder time gets its own kind of message', () => {
  const morning = pushReminder('morning', { left: 20, streak: 4 }, '2026-12-08')
  const evening = pushReminder('evening', { left: 20, streak: 4 }, '2026-12-08')
  const late = pushReminder('last-chance', { left: 20, streak: 4 }, '2026-12-08')
  for (const p of [morning, evening, late]) {
    assert.match(`${p.title} ${p.body}`, /\b4\b/, 'names the streak')
    assert.equal(p.url, '/learn')
  }
  assert.notDeepEqual(morning, late)
})

test('a push message stays tiny, well under the 4 KB push limit', () => {
  const p = pushReminder('evening', { left: 999, streak: 999 }, '2026-12-08')
  assert.ok(Buffer.byteLength(JSON.stringify(p)) < 400)
})

test('a learner without a streak never gets the late streak warning', () => {
  const p = pushReminder('last-chance', { left: 20, streak: 0 }, '2026-12-08')
  assert.doesNotMatch(`${p.title} ${p.body}`, /streak needs you|0-day/)
})

test('the public VAPID key is accepted when well formed', () => {
  const config = parsePublicConfig({ VITE_VAPID_PUBLIC_KEY: KEY })
  assert.equal(config.vapidPublicKey, KEY)
  assert.deepEqual(config.problems, [])
})

test('a malformed VAPID key is reported and switched off', () => {
  const config = parsePublicConfig({ VITE_VAPID_PUBLIC_KEY: 'not a key' })
  assert.equal(config.vapidPublicKey, '')
  assert.equal(config.problems.length, 1)
})

test('the VAPID key decodes to the 65 bytes the browser expects', () => {
  assert.deepEqual(Array.from(vapidKeyBytes(KEY)), Array.from(KEY_BYTES))
})

test('push_candidates never casts player-written progress JSON without a guard', () => {
  // A player can store any value in progress.state; one bad value must not abort the hourly query for everyone.
  const sql = readFileSync(new URL('../supabase/push.sql', import.meta.url), 'utf8')
  const cast = String.raw`->>'[^']+'\)::(?:int|integer|numeric|boolean)`
  const casts = sql.match(new RegExp(cast, 'g')) ?? []
  // Allowed only as the result of a guarded `case when <shape check> then (...)::type end`.
  const guarded = sql.match(new RegExp(String.raw`then \((?:[^()]|\([^()]*\))*` + cast, 'g')) ?? []
  assert.equal(casts.length, guarded.length, 'every cast of progress JSON sits behind a shape check')
})

console.log(`push: ${passed} tests passed`)
