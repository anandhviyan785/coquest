/**
 * Checks the lesson flow: explanations are cut into short bites, questions are interleaved with the
 * teaching, missed questions come back once, and every lesson in every course still teaches all its text.
 *   node scripts/test-lesson-flow.ts
 */
import assert from 'node:assert/strict'
import { COURSES } from '../src/content/index.ts'
import { buildFlow, codeChanged, comboMessage, guessMatches, splitIntoBites, withReview } from '../src/lib/lessonFlow.ts'
import type { Lesson } from '../src/lib/types.ts'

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

const q = (prompt: string) => ({ type: 'choice' as const, prompt, options: ['a', 'b'], answer: 0, explain: 'x' })
const lesson = (explain: string[], questions = [q('Q1'), q('Q2')], output: string | undefined = '1'): Lesson => ({
  id: 't-1', title: 'T', summary: 's', explain,
  example: { code: 'print(1)', output },
  questions,
  exercise: { prompt: 'p', starter: '', solution: '', tests: [], hints: [] },
})

test('a short paragraph stays one bite', () => {
  assert.deepEqual(splitIntoBites('Python is friendly.'), ['Python is friendly.'])
})

test('a long paragraph is cut at sentence ends into short bites', () => {
  const text = 'A variable is a named box that holds a value. You create one with `=`. The name goes on the left and the value on the right. Assigning again replaces what was stored.'
  const bites = splitIntoBites(text)
  assert.ok(bites.length >= 2)
  assert.equal(bites.join(' '), text)
  assert.ok(bites.every((b) => /[.!?]$/.test(b)))
})

test('full stops inside code and numbers never split a bite', () => {
  const text = 'Run `print("Hi. There. You.")` to see it, and note that 3.14 is a float with a decimal point in the middle of it. That is all for now, explorer, so take a breath.'
  const bites = splitIntoBites(text)
  assert.ok(bites.some((b) => b.includes('`print("Hi. There. You.")`')))
  assert.ok(bites.some((b) => b.includes('3.14')))
})

test('teaching and questions alternate, with the example before the last question', () => {
  const kinds = buildFlow(lesson(['First idea.', 'Second idea.'])).map((s) => s.kind === 'question' ? `q:${s.question.prompt}` : s.kind)
  assert.deepEqual(kinds, ['teach', 'q:Q1', 'teach', 'predict', 'q:Q2', 'exercise'])
})

test('an example without output is shown, not predicted', () => {
  const flow = buildFlow(lesson(['Idea.'], [q('Q1')], ''))
  assert.deepEqual(flow.map((s) => s.kind), ['teach', 'example', 'question', 'exercise'])
})

test('an example that reads input is shown with its output, not predicted', () => {
  const l = { ...lesson(['Idea.'], [q('Q1')]), example: { code: 'name = input()\nprint(name)', output: 'Ada' } }
  assert.deepEqual(buildFlow(l).map((s) => s.kind), ['teach', 'example', 'question', 'exercise'])
})

test('when the language can run here, a play step follows the example', () => {
  const kinds = buildFlow(lesson(['First idea.', 'Second idea.']), { playable: true }).map((s) => s.kind)
  assert.deepEqual(kinds, ['teach', 'question', 'teach', 'predict', 'play', 'question', 'exercise'])
})

test('a play-time change is spotted, ignoring spacing', () => {
  assert.equal(codeChanged('print(1)\n', 'print(1)'), false)
  assert.equal(codeChanged('print(2)', 'print(1)'), true)
})

test('extra questions come after the example, and nothing is dropped', () => {
  const flow = buildFlow(lesson(['One.'], [q('Q1'), q('Q2'), q('Q3')]))
  assert.deepEqual(flow.map((s) => s.kind), ['teach', 'predict', 'question', 'question', 'question', 'exercise'])
})

test('the first bite of each paragraph is marked as a new idea', () => {
  const flow = buildFlow(lesson(['A variable is a named box that holds a value for later. You make one with the equals sign and a name on the left side. Later you can swap what is inside the box for something new.', 'Second.']))
  const teach = flow.filter((s) => s.kind === 'teach')
  assert.equal(teach[0].kind === 'teach' && teach[0].fresh, true)
  assert.ok(teach.length >= 3)
  assert.equal(teach[1].kind === 'teach' && teach[1].fresh, false)
})

test('a missed question comes back once, before the exercise', () => {
  const flow = buildFlow(lesson(['One.', 'Two.']))
  const at = flow.findIndex((s) => s.kind === 'question')
  const once = withReview(flow, at)
  assert.equal(once.length, flow.length + 1)
  const review = once[once.length - 2]
  assert.equal(review.kind, 'question')
  assert.equal(review.kind === 'question' && review.review, true)
  assert.equal(once[once.length - 1].kind, 'exercise')
  // Missing the review copy does not add another one.
  assert.equal(withReview(once, once.length - 2).length, once.length)
  // Missing the same original question again does not queue a second copy.
  assert.equal(withReview(once, at).length, once.length)
})

test('combo messages appear only on milestones', () => {
  assert.equal(comboMessage(1), null)
  assert.equal(comboMessage(2), null)
  assert.match(comboMessage(3) ?? '', /3 in a row/)
  assert.match(comboMessage(5) ?? '', /5/)
  assert.equal(comboMessage(4), null)
})

test('a guess matches when only spacing and blank lines differ', () => {
  assert.equal(guessMatches('3.5\n3', '3.5\n3'), true)
  assert.equal(guessMatches('  3.5 \n\n3  ', '3.5\n3'), true)
  assert.equal(guessMatches('3.5', '3.5\n3'), false)
  assert.equal(guessMatches('', '1'), false)
})

test('every real lesson keeps all its text, questions and its exercise', () => {
  for (const course of COURSES) {
    for (const unit of course.units) {
      for (const l of unit.lessons) {
        const flow = buildFlow(l)
        const taught = flow.flatMap((s) => (s.kind === 'teach' ? [s.text] : [])).join(' ')
        assert.equal(taught, l.explain.join(' '), `${l.id} text`)
        assert.equal(flow.filter((s) => s.kind === 'question').length, l.questions.length, `${l.id} questions`)
        assert.equal(flow[flow.length - 1].kind, 'exercise', `${l.id} ends with the exercise`)
      }
    }
  }
})

console.log(`lesson flow: ${passed} tests passed`)
