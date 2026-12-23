import { Check, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { dayKey } from '../../lib/dates'
import { gemsForXp } from '../../lib/gamification'
import { withName } from '../../lib/greeting'
import { questStatus } from '../../lib/quests'
import { useApp } from '../../state/AppContext'
import { Confetti } from '../Confetti'
import { CountUp } from '../CountUp'
import { BoltIcon, GemIcon } from '../icons'
import { Mascot } from '../Mascot'
import { Bar, Ring, cx } from '../ui'

export interface LessonSummary { xp: number; accuracy: number; perfect: boolean; first: boolean; seconds: number; lastCelebrated: string | null }

/** Cards land one after another, and each number starts counting as its card lands. */
const FIRST_CARD_MS = 350
const CARD_GAP_MS = 220
const FILL_DELAY_MS = 450
const SPEEDY_SECONDS = 4 * 60

/** False at first, true after `ms`, for things that should start a moment after the screen opens. */
function useAfter(ms: number): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return ready
}

function CountIn({ value, delay }: { value: number; delay: number }) {
  return <CountUp value={useAfter(delay) ? value : 0} showDelta={false} />
}

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** Lesson complete: QUEST celebrates while the result cards land. */
export function ResultsScreen({ summary, title }: { summary: LessonSummary; title: string }) {
  const { state } = useApp()
  const delay = (i: number) => FIRST_CARD_MS + i * CARD_GAP_MS
  const cards: Array<{ label: string; color: string; value: ReactNode }> = [
    { label: 'Total XP', color: '#E5A400', value: <><BoltIcon size={22} /><CountIn value={summary.xp} delay={delay(0)} /></> },
    { label: 'Gems', color: '#1899D6', value: <><GemIcon size={22} /><CountIn value={gemsForXp(summary.xp)} delay={delay(1)} /></> },
    { label: summary.perfect ? 'Perfect' : 'Accuracy', color: '#58A700', value: <span><CountIn value={summary.accuracy} delay={delay(2)} />%</span> },
    { label: summary.seconds <= SPEEDY_SECONDS ? 'Speedy' : 'Time', color: '#A568CC', value: <><Clock size={20} strokeWidth={3} />{clock(summary.seconds)}</> },
  ]
  return (
    <div className="step-in flex flex-1 items-center justify-center overflow-y-auto px-4 py-8">
      <div className="relative w-full max-w-[420px] text-center">
        <span className="absolute inset-x-0 top-0 h-[190px]"><Confetti /></span>
        <Mascot expression={summary.perfect ? 'excited' : 'happy'} motion={summary.perfect ? 'spin' : 'dance'} enter size={180} float className="mx-auto" />
        <h1 className="animate-spring mt-4 text-[28px] font-extrabold text-gold-dark">{withName(summary.first ? 'Lesson complete!' : 'Practice complete!', state.username)}</h1>
        <p className="mt-1 text-[17px] text-mute">{title}</p>
        <dl className="mt-6 grid grid-cols-2 gap-3">
          {cards.map((card, i) => (
            <div key={card.label} className="card-land rounded-2xl border-2 p-0.5" style={{ borderColor: card.color, background: card.color, animationDelay: `${delay(i)}ms` }}>
              <dt className="label py-1 text-[12px] text-white">{card.label}</dt>
              <dd className="tnum flex h-14 items-center justify-center gap-1.5 rounded-[13px] bg-card text-[22px] font-extrabold" style={{ color: card.color }}>{card.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

/** Today's goal: the ring fills from where the day stood before this lesson, then the daily quests. */
export function GoalScreen({ earned }: { earned: number }) {
  const { state } = useApp()
  const filled = useAfter(FILL_DELAY_MS)
  const xp = state.days[dayKey()]?.xp ?? 0
  const shown = filled ? xp : Math.max(0, xp - earned)
  const left = state.dailyGoal - xp
  const met = left <= 0
  return (
    <div className="step-in flex flex-1 items-center justify-center overflow-y-auto px-4 py-8">
      <div className="w-full max-w-[420px] text-center">
        <Mascot expression={met ? 'victorious' : 'determined'} motion={met ? 'jump' : 'nod'} enter size={110} className="mx-auto" />
        <h1 className="mt-2 text-[28px] font-extrabold text-ink">Today's goal</h1>
        <div className="relative mt-4 inline-block">
          {met && filled && <Confetti />}
          <Ring value={shown} max={state.dailyGoal} size={164} stroke={18} color={met ? 'var(--color-gold)' : 'var(--color-blue)'}>
            <span className="text-[34px] font-extrabold leading-none text-ink"><CountUp value={shown} showDelta={false} /><span className="text-[20px] text-faint">/{state.dailyGoal}</span></span>
            <span className="label mt-1 text-[12px] text-faint">XP</span>
          </Ring>
        </div>
        <p className={cx('animate-rise mx-auto mt-4 w-fit rounded-2xl px-4 py-2 text-[15px] font-bold', met ? 'bg-green-soft text-ok' : 'bg-blue-soft text-blue')}>{met ? 'Goal reached. Great work today!' : `${left} more XP to hit your daily goal`}</p>
        <ul className="mt-5 space-y-3 rounded-2xl border-2 border-line p-4 text-left" aria-label="Daily quests">
          {questStatus(state).map(({ quest, current, done }) => (
            <li key={quest.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="mb-1 flex justify-between gap-2 text-[14px] font-bold text-body"><span>{quest.title}</span><span className="tnum text-faint">{current}/{quest.target}</span></p>
                <Bar value={filled ? current : 0} max={quest.target} className="h-3" />
              </div>
              <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', done && filled ? 'animate-spring bg-gold text-white' : 'bg-line text-faint')}><Check size={16} strokeWidth={4} aria-label={done ? 'Done' : 'Not done yet'} /></span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
