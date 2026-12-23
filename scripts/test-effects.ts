/** Checks the combo rules and the winter season dates.  node scripts/test-effects.ts */
import assert from 'node:assert/strict'
import { isBigCombo, isOnFire, readCombo, saveCombo, showsCombo } from '../src/lib/combo.ts'
import { isWinterSeason } from '../src/lib/season.ts'

assert.deepEqual([0, 1, 2, 3].map(showsCombo), [false, false, true, true])
assert.deepEqual([0, 4, 5, 6, 10].map(isBigCombo), [false, false, true, false, true])
assert.deepEqual([4, 5, 9].map(isOnFire), [false, true, true])

const store = new Map<string, string>()
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } })
assert.equal(readCombo(), 0)
saveCombo(4)
assert.equal(readCombo(), 4)
store.set('pyquest:v1:combo', 'junk')
assert.equal(readCombo(), 0)

assert.equal(isWinterSeason(new Date(2026, 10, 30)), false)
assert.equal(isWinterSeason(new Date(2026, 11, 1)), true)
assert.equal(isWinterSeason(new Date(2026, 11, 25, 23, 59)), true)
assert.equal(isWinterSeason(new Date(2026, 11, 26)), false)
assert.equal(isWinterSeason(new Date(2027, 0, 1)), false)
console.log('effects: all checks passed')
