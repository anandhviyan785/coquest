import { BookOpen, CircleHelp, Code, Eye, Play } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { FlowStep } from '../../lib/lessonFlow'
import { Mascot } from '../Mascot'

interface Stop { icon: LucideIcon; title: string; detail: string; color: string }

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

/** The lesson's route, built from its flow, so the learner knows what is coming. */
const stopsFor = (flow: FlowStep[]): Stop[] => {
  const ideas = flow.filter((s) => s.kind === 'teach' && s.fresh).length
  const checks = flow.filter((s) => s.kind === 'question').length
  const has = (kind: FlowStep['kind']) => flow.some((s) => s.kind === kind)
  return [
    { icon: BookOpen, title: `Learn ${plural(ideas, 'new idea')}`, detail: 'One small bite at a time', color: 'var(--color-blue)' },
    ...(checks > 0 ? [{ icon: CircleHelp, title: plural(checks, 'quick check'), detail: 'Miss one? You get another go', color: 'var(--color-purple-dark)' }] : []),
    ...(has('predict') ? [{ icon: Eye, title: 'Predict the output', detail: 'Think like the computer', color: 'var(--color-gold-dark)' }] : []),
    ...(has('play') ? [{ icon: Play, title: 'Play with real code', detail: 'Change it and run it', color: 'var(--color-green)' }] : []),
    { icon: Code, title: 'Build it yourself', detail: 'Write your own program', color: 'var(--color-bad)' },
  ]
}

/** The lesson's opening card: QUEST, the title and a map of what the learner is about to do. */
export function LessonIntro({ eyebrow, title, summary, flow }: { eyebrow: string; title: string; summary: string; flow: FlowStep[] }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[600px] flex-col justify-center px-4 py-6">
      <div className="flex flex-col items-center text-center">
        <Mascot expression="excited" size={130} float />
        <p className="label mt-2 text-[13px] text-blue">{eyebrow}</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight text-ink">{title}</h1>
        <p className="mt-2 text-[17px] text-mute">{summary}</p>
      </div>
      <h2 className="label mb-3 mt-7 text-[13px] text-faint">In this lesson</h2>
      <ol className="space-y-2.5">
        {stopsFor(flow).map((stop, i) => (
          <li key={stop.title} className="animate-rise flex items-center gap-4 rounded-2xl border-2 border-line bg-card px-4 py-3" style={{ animationDelay: `${i * 70}ms` }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${stop.color} 16%, transparent)`, color: stop.color }}>
              <stop.icon size={22} strokeWidth={2.6} />
            </span>
            <span className="min-w-0">
              <span className="block text-[16px] font-bold text-ink">{stop.title}</span>
              <span className="block text-[14px] text-mute">{stop.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
