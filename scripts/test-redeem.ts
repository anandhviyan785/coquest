/**
 * Tests redeem codes: the right code gives its reward once per account, wrong codes give nothing,
 * and the code itself never appears in the app's source (only its hash does).
 *   node scripts/test-redeem.ts
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { newUserState } from '../src/lib/gamification.ts'
import { redeemCode } from '../src/lib/redeem.ts'

let passed = 0
const test = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn()
    passed += 1
  } catch (err) {
    console.error(`FAIL ${name}`)
    throw err
  }
}

const CODE = ['viyanand', 'adihisthebest'].join('')
const NOW = '2026-12-08T12:00:00.000Z'

await test('the code gives 10 million gems, 100 million XP and 10 chests', async () => {
  const start = newUserState('ada')
  const { state, outcome } = await redeemCode(start, CODE, NOW)
  assert.equal(outcome, 'redeemed')
  assert.equal(state.gems, start.gems + 10_000_000)
  assert.equal(state.xp, start.xp + 100_000_000)
  assert.equal(state.chests.length, start.chests.length + 10)
})

await test('capitals and spaces around the code do not matter', async () => {
  const { outcome } = await redeemCode(newUserState('ada'), `  ${CODE.toUpperCase()} `, NOW)
  assert.equal(outcome, 'redeemed')
})

await test('a code works once per account', async () => {
  const first = await redeemCode(newUserState('ada'), CODE, NOW)
  const again = await redeemCode(first.state, CODE, NOW)
  assert.equal(again.outcome, 'used')
  assert.equal(again.state, first.state)
})

await test('a wrong code gives nothing', async () => {
  const start = newUserState('ada')
  const { state, outcome } = await redeemCode(start, 'freegems', NOW)
  assert.equal(outcome, 'invalid')
  assert.equal(state, start)
})

await test('the code itself is not in the app source, only its hash', async () => {
  const source = readFileSync(new URL('../src/lib/redeem.ts', import.meta.url), 'utf8')
  assert.ok(!source.toLowerCase().includes(CODE))
})

console.log(`redeem: ${passed} tests passed`)
