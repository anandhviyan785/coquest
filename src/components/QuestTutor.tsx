import { LoaderCircle, MessageCircleQuestion, SendHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { activeTier } from '../lib/plans'
import { TUTOR_ERROR_MESSAGE, askQuest } from '../lib/tutorApi'
import type { TutorContext, TutorError, TutorTurn } from '../lib/tutorApi'
import { identityOf } from '../lib/useAccountPlan'
import { useApp } from '../state/AppContext'
import { MascotAvatar } from './Mascot'
import { Button, Code, LinkButton, Prose } from './ui'

const QUESTION_MAX = 1000
const SOLUTION_ASK = 'Show me the full solution, please.'
const FENCE = /```[^\n]*\n([\s\S]*?)```/g

/** QUEST's answer: code fences as code blocks, the rest as paragraphs. React escapes all of it. */
function Answer({ text }: { text: string }) {
  const parts: { code: boolean; text: string }[] = []
  let last = 0
  for (const match of text.matchAll(FENCE)) {
    parts.push({ code: false, text: text.slice(last, match.index) })
    parts.push({ code: true, text: match[1].replace(/\n$/, '') })
    last = (match.index ?? 0) + match[0].length
  }
  parts.push({ code: false, text: text.slice(last) })
  return (
    <div className="space-y-2">
      {parts.flatMap((part, i) => part.code
        ? [<Code key={i} code={part.text} className="text-[12px]" />]
        : part.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p, j) => <Prose key={`${i}-${j}`} text={p} className="whitespace-pre-line text-[15px]" />))}
    </div>
  )
}

function Bubble({ turn }: { turn: TutorTurn }) {
  if (turn.role === 'learner') {
    return <p className="ml-auto max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-blue px-3 py-2 text-[15px] text-white">{turn.text}</p>
  }
  return (
    <div className="flex items-start gap-2">
      <MascotAvatar expression="happy" size={32} />
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border-2 border-line bg-surface px-3 py-2"><Answer text={turn.text} /></div>
    </div>
  )
}

function Upsell() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <MascotAvatar expression="curious" size={72} />
      <p className="text-lg font-bold text-ink">{TUTOR_ERROR_MESSAGE.plan_required}</p>
      <p className="text-[15px] text-mute">Ask QUEST about any lesson or your code, and get hints that help you solve it yourself.</p>
      <LinkButton to="/plans" size="lg">See Max</LinkButton>
    </div>
  )
}

function useTutorChat(context: TutorContext) {
  const { userId } = useApp()
  const [turns, setTurns] = useState<TutorTurn[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TutorError | null>(null)

  const ask = async (question: string, wantSolution: boolean) => {
    const text = question.trim()
    if (!text || busy) return
    const history = turns
    setTurns([...history, { role: 'learner', text }])
    setBusy(true)
    setError(null)
    const reply = await askQuest({ question: text, context, history, wantSolution }, await identityOf(userId))
    setBusy(false)
    if (reply.ok) setTurns((t) => [...t, { role: 'quest', text: reply.answer }])
    else {
      setError(reply.reason)
      setTurns(history)
    }
  }
  return { turns, busy, error, ask }
}

/** The QUEST AI tutor panel (a CoQuest Max perk). Free and Pro learners see what Max adds instead. */
export function QuestTutor({ context, onClose }: { context: TutorContext; onClose: () => void }) {
  const { state } = useApp()
  const { turns, busy, error, ask } = useTutorChat(context)
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const isMax = activeTier(state) === 'max' && error !== 'plan_required'

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [turns, busy])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void ask(draft, false)
    setDraft('')
  }
  const answered = turns.some((t) => t.role === 'quest')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch" role="dialog" aria-modal="true" aria-label="Ask QUEST">
      <button aria-label="Close QUEST" className="absolute inset-0 cursor-default bg-black/40" onClick={onClose} />
      <section className="animate-rise relative flex h-[85vh] w-full flex-col rounded-t-2xl bg-card sm:h-full sm:max-w-[420px] sm:rounded-none sm:border-l-2 sm:border-line">
        <header className="flex items-center gap-3 border-b-2 border-line px-4 py-3">
          <MascotAvatar expression="happy" size={36} />
          <div className="flex-1">
            <h2 className="text-[17px] font-extrabold text-ink">Ask QUEST</h2>
            <p className="text-[12px] text-mute">{context.lesson || 'Your coding tutor'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close QUEST" className="text-faint hover:text-mute"><X size={24} strokeWidth={3} /></button>
        </header>
        {!isMax ? <Upsell /> : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {turns.length === 0 && <Prose text="Stuck? Ask me about this step or your code. I will give you a hint first, so you can crack it yourself." className="text-[15px] text-mute" />}
              {turns.map((turn, i) => <Bubble key={i} turn={turn} />)}
              {busy && <p className="flex items-center gap-2 text-[14px] text-mute"><LoaderCircle size={16} className="animate-spin" />QUEST is thinking…</p>}
              {error && <p role="alert" className="rounded-xl bg-bad/10 px-3 py-2 text-[14px] text-bad">{TUTOR_ERROR_MESSAGE[error]}</p>}
              <div ref={end} />
            </div>
            <form onSubmit={submit} className="space-y-2 border-t-2 border-line px-4 py-3">
              {answered && !busy && (
                <button type="button" onClick={() => void ask(SOLUTION_ASK, true)} className="text-[13px] font-bold text-blue hover:underline">Still stuck? Show me the answer</button>
              )}
              <div className="flex items-end gap-2">
                <label className="sr-only" htmlFor="quest-question">Your question</label>
                <textarea id="quest-question" value={draft} maxLength={QUESTION_MAX} rows={2} placeholder="Why does my code print nothing?"
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e) }}
                  className="min-h-[48px] flex-1 resize-none rounded-xl border-2 border-line bg-surface px-3 py-2 text-[15px] text-ink outline-none focus:border-blue" />
                <Button type="submit" aria-label="Send question" disabled={busy || !draft.trim()} className="h-12 px-3"><SendHorizontal size={20} /></Button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  )
}

/** The button that opens QUEST. */
export function AskQuestButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-line px-3 py-1.5 text-[14px] font-bold text-blue hover:border-blue">
      <MessageCircleQuestion size={18} />Ask QUEST
    </button>
  )
}
