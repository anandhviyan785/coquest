/**
 * Tests how QUEST uses the learner's username: the name check, weaving the name into a line,
 * the welcome-back greeting, and the "ask my name after this log-in" flag.
 *   node scripts/test-greeting.ts
 */
import assert from 'node:assert/strict'
import { addressed, clearLoginGreeting, loginGreetingPending, markLoginGreeting, usernameProblem, welcomeBack, withName } from '../src/lib/greeting.ts'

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

/** A tiny in-memory stand-in for sessionStorage. */
const memoryStore = (): Storage => {
  const items = new Map<string, string>()
  return {
    get length() { return items.size },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => { items.delete(k) },
    setItem: (k, v) => { items.set(k, String(v)) },
  }
}

test('usernames follow the sign-up rule', () => {
  assert.equal(usernameProblem('ada_99'), null)
  assert.equal(usernameProblem('  ada  '), null)
  assert.match(usernameProblem('ab') ?? '', /3–20/)
  assert.match(usernameProblem('has space') ?? '', /letters, numbers or underscores/)
  assert.match(usernameProblem('x'.repeat(21)) ?? '', /3–20/)
  assert.match(usernameProblem('') ?? '', /name/i)
})

test('the name goes before the closing punctuation', () => {
  assert.equal(withName('Nice!', 'ada'), 'Nice, ada!')
  assert.equal(withName('What coding language do you want to learn?', 'ada'), 'What coding language do you want to learn, ada?')
  assert.equal(withName('Lesson complete', 'ada'), 'Lesson complete, ada')
  assert.equal(withName('Whoa!!', 'ada'), 'Whoa, ada!!')
})

test('no name leaves the line as it was', () => {
  assert.equal(withName('Nice!', ''), 'Nice!')
  assert.equal(withName('Nice!', '   '), 'Nice!')
  assert.equal(withName('Nice!', undefined), 'Nice!')
})

test('notifications open with the learner name', () => {
  const message = { title: 'Small steps, big skills', body: 'Just 20 XP to go today.' }
  assert.deepEqual(addressed(message, 'ada'), { title: 'Small steps, big skills', body: 'ada, just 20 XP to go today.' })
  assert.equal(addressed({ title: 't', body: 'QUEST saved you a seat.' }, 'ada').body, 'ada, QUEST saved you a seat.')
  assert.equal(addressed({ title: 't', body: '20 XP to go.' }, 'ada').body, 'ada, 20 XP to go.')
  assert.deepEqual(addressed(message, ''), message)
})

test('welcome back greets by name and mentions a running streak', () => {
  const plain = welcomeBack('ada', 0, 0)
  assert.match(plain, /ada/)
  assert.doesNotMatch(plain, /streak/)
  const streaky = welcomeBack('ada', 12, 3)
  assert.match(streaky, /ada/)
  assert.match(streaky, /12-day streak/)
  // Different days give different openings.
  assert.notEqual(welcomeBack('ada', 0, 0), welcomeBack('ada', 0, 1))
})

test('a log-in marks the name question as pending until it is answered', () => {
  const store = memoryStore()
  assert.equal(loginGreetingPending(store), false)
  markLoginGreeting(store)
  assert.equal(loginGreetingPending(store), true)
  clearLoginGreeting(store)
  assert.equal(loginGreetingPending(store), false)
})

test('the flag helpers do not throw when storage is missing', () => {
  assert.equal(loginGreetingPending(undefined), false)
  markLoginGreeting(undefined)
  clearLoginGreeting(undefined)
})

console.log(`greeting: ${passed} passed`)
