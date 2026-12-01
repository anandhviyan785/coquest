/** Checks that returning players are recognised and their storage is kept. Run: node scripts/test-remember.ts */
import { keepStorage, rememberVisit, wasHereBefore } from '../src/lib/remember.ts'

let failed = 0
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) failed += 1
}

const store = new Map<string, string>()
const globals = globalThis as Record<string, unknown>
globals.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
}

check('a first visit is not a returning one', !wasHereBefore())
rememberVisit()
check('after a sign-in the visitor is remembered', wasHereBefore())
check('the key keeps the pyquest:v1: prefix', store.get('pyquest:v1:returning') === '1')

globals.localStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
check('blocked storage reads as a first visit', !wasHereBefore())
const realError = console.error
console.error = () => {}
let threw = false
try { rememberVisit() } catch { threw = true }
console.error = realError
check('blocked storage does not crash sign-in', !threw)

// keepStorage asks the browser once to keep this site's storage, and copes with browsers without the API.
let asked = 0
check('no Storage API resolves to false', (await keepStorage(undefined)) === false)
check('already persistent does not ask again', (await keepStorage({ persisted: async () => true, persist: async () => { asked += 1; return true } })) && asked === 0)
check('not yet persistent asks the browser', (await keepStorage({ persisted: async () => false, persist: async () => { asked += 1; return true } })) && asked === 1)
console.error = () => {}
check('a refusing browser resolves to false', (await keepStorage({ persisted: async () => { throw new Error('no') }, persist: async () => true })) === false)
console.error = realError

console.log(failed === 0 ? 'all passed' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
