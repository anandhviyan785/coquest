import { useEffect, useRef, useState } from 'react'
import type { Question } from '../../lib/types'
import { Confetti } from '../Confetti'
import { AnswerSparks } from './AnswerSparks'
import { Mascot } from '../Mascot'
import type { Motion } from '../Mascot'
import { Button, Code, ScreenFooter, cx } from '../ui'
import { useContinueKey } from './TeachStep'

/** right: correct. retry: first miss, the learner gets another go. wrong: missed twice, the answer is shown. */
export type Verdict = 'right' | 'retry' | 'wrong'

interface Props {
  question: Question
  review: boolean
  praise: string
  nudge: string
  combo: string | null
  onAnswered: (verdict: Verdict) => void
  onNext: () => void
}

function ChoiceOptions({ question, picked, ruledOut, verdict, onPick }: { question: Extract<Question, { type: 'choice' }>; picked: number | null; ruledOut: number[]; verdict: Verdict | null; onPick: (i: number) => void }) {
  const done = verdict === 'right' || verdict === 'wrong'
  return (
    <div className="mt-6 grid gap-3" role="radiogroup">
      {question.options.map((option, i) => {
        const isAnswer = done && i === question.answer
        const out = ruledOut.includes(i)
        const selected = picked === i
        return (
          <button
            key={option}
            role="radio"
            aria-checked={selected}
            disabled={done || out}
            onClick={() => onPick(i)}
            className={cx(
              isAnswer && verdict === 'right' && 'answer-right z-10',
              selected && (verdict === 'retry' || verdict === 'wrong') && 'answer-wrong',
              'relative flex min-h-[60px] items-center gap-4 rounded-xl border-2 border-b-4 px-4 py-3 text-left transition-colors enabled:active:translate-y-0.5 enabled:active:border-b-2',
              isAnswer ? 'border-green bg-green-soft text-ok' : out ? 'border-bad/40 bg-bad-soft/40 text-faint line-through' : selected ? 'border-blue-line bg-blue-soft text-blue' : 'border-line bg-card text-body enabled:hover:bg-surface',
            )}
          >
            <span className={cx('tnum flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-[15px] font-bold', isAnswer ? 'border-green' : selected ? 'border-blue-line' : 'border-line text-faint')}>{i + 1}</span>
            <span className="whitespace-pre-wrap font-mono text-[15px] font-semibold">{option}</span>
            {isAnswer && verdict === 'right' && <AnswerSparks />}
          </button>
        )
      })}
    </div>
  )
}

function Result({ verdict, praise, nudge, combo, answer, explain, onNext, onRetry }: { verdict: Verdict; praise: string; nudge: string; combo: string | null; answer: string; explain: string; onNext: () => void; onRetry: () => void }) {
  useContinueKey(verdict === 'retry' ? onRetry : onNext)
  if (verdict === 'retry') {
    return (
      <ScreenFooter tone="bad">
        <div className="animate-rise min-w-0" role="status">
          <p className="text-2xl font-bold text-bad-dark">{nudge}</p>
          <p className="mt-1 text-[15px] text-bad-dark">Think back to what QUEST just showed you.</p>
        </div>
        <Button size="lg" variant="danger" className="w-full sm:w-[150px]" onClick={onRetry}>Try again</Button>
      </ScreenFooter>
    )
  }
  const good = verdict === 'right'
  return (
    <ScreenFooter tone={good ? 'good' : 'bad'}>
      <div className="animate-rise relative min-w-0" role="status">
        {good && combo && <Confetti />}
        {good && combo && <p className="label animate-pop mb-1 inline-block rounded-lg bg-gold px-2 py-0.5 text-[12px] text-white">{combo}</p>}
        <p className={cx('text-2xl font-bold', good ? 'text-ok' : 'text-bad-dark')}>{good ? praise : 'The answer is:'}</p>
        {!good && <p className="mt-1 font-mono text-[15px] font-semibold text-bad-dark">{answer}</p>}
        <p className={cx('mt-1 text-[15px]', good ? 'text-ok' : 'text-bad-dark')}>{explain}</p>
        {!good && <p className="mt-1 text-[13px] font-bold text-bad-dark">No worries, it will come back once more before the end.</p>}
      </div>
      <Button size="lg" variant={good ? 'primary' : 'danger'} className="w-full sm:w-[150px]" onClick={onNext}>Continue</Button>
    </ScreenFooter>
  )
}

/** A quick check on what was just taught. A first miss earns a second try instead of the answer. */
export function QuestionStep({ question, review, praise, nudge, combo, onAnswered, onNext }: Props) {
  const [picked, setPicked] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [ruledOut, setRuledOut] = useState<number[]>([])
  const [misses, setMisses] = useState(0)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // The answer box is disabled while feedback shows, so focus it again whenever it reopens (first view and after a retry).
  useEffect(() => { if (verdict === null) inputRef.current?.focus() }, [verdict])

  const ready = question.type === 'choice' ? picked !== null : typed.trim() !== ''
  const locked = verdict !== null

  const submit = () => {
    if (!ready || locked) return
    const correct = question.type === 'choice' ? picked === question.answer : question.answers.includes(typed.trim())
    const next: Verdict = correct ? 'right' : misses === 0 ? 'retry' : 'wrong'
    if (!correct && question.type === 'choice' && picked !== null) setRuledOut((r) => [...r, picked])
    setMisses((m) => m + (correct ? 0 : 1))
    setVerdict(next)
    onAnswered(next)
  }
  const retry = () => { setVerdict(null); setPicked(null); setTyped('') }

  const [before, ...rest] = question.type === 'fill' ? question.code.split('___') : ['', '']
  const after = rest.join(typed.trim() || '___')
  const answerText = question.type === 'choice' ? question.options[question.answer] : question.answers[0]
  const face = verdict === null ? 'thinking' : verdict === 'right' ? (combo ? 'victorious' : 'happy') : verdict === 'retry' ? 'determined' : 'disappointed'
  // Glances around while you think, dances when you get it (twirls on a combo), shakes its head when you miss.
  const motion: Motion = verdict === null ? 'look' : verdict === 'right' ? (combo ? 'spin' : 'dance') : 'shake'

  return (
    <>
      <div className="step-in flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full w-full max-w-[600px] flex-col justify-center px-4 py-8">
          {review && <p className="label animate-spring mb-3 self-start rounded-lg bg-purple/15 px-2.5 py-1 text-[12px] text-purple-dark">Previous mistake</p>}
          <div className="flex items-end gap-3">
            <Mascot key={verdict ?? 'ask'} expression={face} motion={motion} size={96} className="shrink-0" />
            <h1 className="relative mb-3 rounded-2xl border-2 border-line px-4 py-3 text-[19px] font-bold leading-snug text-ink">{question.prompt}</h1>
          </div>
          {question.type === 'choice' ? (
            <>
              {question.code && <Code code={question.code} className="mt-6" />}
              <ChoiceOptions question={question} picked={picked} ruledOut={ruledOut} verdict={verdict} onPick={setPicked} />
            </>
          ) : (
            <pre className="mt-6 overflow-x-auto rounded-xl border-2 border-line bg-surface px-4 py-4 font-mono text-[15px] leading-loose text-ink">
              {before}
              <input
                ref={inputRef}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit() } }}
                disabled={locked}
                aria-label="Your answer"
                spellCheck={false}
                autoCapitalize="off"
                size={Math.max(6, typed.length + 1)}
                className={cx(verdict === 'right' ? 'answer-right inline-block' : verdict && 'answer-wrong', 'mx-0.5 rounded-lg border-2 bg-card px-2 py-0.5 text-center font-mono font-bold outline-none', verdict === 'right' ? 'border-green text-ok' : verdict ? 'border-bad text-bad-dark' : 'border-blue-line text-blue')}
              />
              {after}
            </pre>
          )}
        </div>
      </div>
      {verdict === null ? (
        <ScreenFooter>
          <span />
          <Button size="lg" className="w-full sm:w-[150px]" onClick={submit} disabled={!ready}>Check</Button>
        </ScreenFooter>
      ) : (
        <Result verdict={verdict} praise={praise} nudge={nudge} combo={combo} answer={answerText} explain={question.explain} onNext={onNext} onRetry={retry} />
      )}
    </>
  )
}
