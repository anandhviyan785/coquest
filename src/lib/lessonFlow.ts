import type { Lesson, Question } from './types.ts'

/**
 * A lesson is played as a series of small steps so a new idea never arrives as a wall of text:
 * a bite of teaching, a quick check on it, the next bite, and so on.
 */
export type FlowStep =
  | { kind: 'teach'; text: string; /** First bite of a new paragraph, i.e. a new idea. */ fresh: boolean }
  | { kind: 'predict' }
  | { kind: 'example' }
  | { kind: 'play' }
  | { kind: 'question'; question: Question; /** Index into lesson.questions. */ index: number; review: boolean }
  | { kind: 'exercise' }

/** Bites stay around two short sentences, so each screen holds one thought. */
const BITE_CHARS = 140

/** Sentence ends outside `code`: punctuation followed by a space and a capital letter, quote or code. */
const sentences = (text: string): string[] => {
  const out: string[] = []
  let start = 0
  let inCode = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '`') inCode = !inCode
    const ends = !inCode && '.!?'.includes(ch) && text[i + 1] === ' ' && /[A-Z`"'(]/.test(text[i + 2] ?? '')
    if (ends) {
      out.push(text.slice(start, i + 1))
      start = i + 2
    }
  }
  out.push(text.slice(start))
  return out.filter((s) => s.length > 0)
}

/** Cuts a paragraph into short bites at sentence ends, never inside code. Joining with a space gives back the text. */
export const splitIntoBites = (paragraph: string): string[] =>
  sentences(paragraph).reduce<string[]>((bites, sentence) => {
    const last = bites[bites.length - 1]
    if (last !== undefined && last.length + sentence.length + 1 <= BITE_CHARS) return [...bites.slice(0, -1), `${last} ${sentence}`]
    return [...bites, sentence]
  }, [])

const teachSteps = (paragraph: string): FlowStep[] =>
  splitIntoBites(paragraph).map((text, i) => ({ kind: 'teach', text, fresh: i === 0 }))

/** Output that depends on what the user types cannot be predicted from the code alone. */
const readsInput = (code: string): boolean => /\binput\s*\(|\bcin\s*>>|\bScanner\b|\bprompt\s*\(/.test(code)

const questionStep = (lesson: Lesson, index: number): FlowStep => ({ kind: 'question', question: lesson.questions[index], index, review: false })

/**
 * Teach, check, teach, check: paragraph 1, question 1, paragraph 2, question 2... The worked example
 * comes after the last paragraph (as "predict the output" when the output is known), then any
 * questions left over, then the coding exercise. With `playable`, the learner then gets to edit and
 * run the example themselves before moving on.
 */
export const buildFlow = (lesson: Lesson, { playable = false }: { playable?: boolean } = {}): FlowStep[] => {
  const paras = lesson.explain
  const interleaved = paras.flatMap((p, i) => {
    const check = i < paras.length - 1 && i < lesson.questions.length ? [questionStep(lesson, i)] : []
    return [...teachSteps(p), ...check]
  })
  const asked = Math.min(Math.max(paras.length - 1, 0), lesson.questions.length)
  const example: FlowStep = { kind: lesson.example.output && !readsInput(lesson.example.code) ? 'predict' : 'example' }
  const rest = lesson.questions.slice(asked).map((_, i) => questionStep(lesson, asked + i))
  const play: FlowStep[] = playable ? [{ kind: 'play' }] : []
  return [...interleaved, example, ...play, ...rest, { kind: 'exercise' }]
}

/**
 * After a missed question, queue one review copy just before the exercise, so the learner sees it
 * again once the idea has settled. Review copies are never queued twice.
 */
export const withReview = (flow: FlowStep[], at: number): FlowStep[] => {
  const step = flow[at]
  if (step?.kind !== 'question' || step.review) return flow
  if (flow.some((s) => s.kind === 'question' && s.review && s.index === step.index)) return flow
  const exerciseAt = flow.findIndex((s) => s.kind === 'exercise')
  const end = exerciseAt < 0 ? flow.length : exerciseAt
  return [...flow.slice(0, end), { ...step, review: true }, ...flow.slice(end)]
}

const COMBOS: Record<number, string> = {
  3: '3 in a row! You are on fire.',
  5: '5 in a row! Unstoppable.',
  8: '8 in a row! Are you secretly a robot?',
  12: '12 in a row! Legendary focus.',
}

/** A cheer for answer streaks, shown only on milestone counts. */
export const comboMessage = (streak: number): string | null => COMBOS[streak] ?? null

const PRAISE = ['Nice!', 'Spot on!', 'You got it!', 'Great thinking!', 'Exactly right!', 'Nailed it!']
const NUDGES = ['Not quite. Have another go!', 'Close! Try once more.', 'Hmm, not that one. Think again!']

/** Varied feedback so the same words do not repeat on every question. */
export const praiseFor = (n: number): string => PRAISE[n % PRAISE.length]
export const nudgeFor = (n: number): string => NUDGES[n % NUDGES.length]

const normalise = (text: string): string =>
  text.split('\n').map((line) => line.trim()).filter((line) => line !== '').join('\n')

/** True when a "predict the output" guess matches, ignoring spacing and blank lines. */
export const guessMatches = (guess: string, output: string): boolean => {
  const g = normalise(guess)
  return g !== '' && g === normalise(output)
}

const squash = (code: string): string => code.replace(/\s+/g, '')

/** True when the learner really edited the code, not just its spacing. */
export const codeChanged = (code: string, original: string): boolean => squash(code) !== squash(original)
