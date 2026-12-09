import { BookOpen, CircleHelp, Code, Eye, Play } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { FlowStep } from '../../lib/lessonFlow'
import { withName } from '../../lib/greeting'
import { Mascot } from '../Mascot'

interface Stop { icon: LucideIcon; label: string; color: string }

/** The lesson's route, built from its flow, so the learner knows what is coming. */
const stopsFor = (flow: FlowStep[]): Stop[] => {
  const has = (kind: FlowStep['kind']) => flow.some((s) => s.kind === kind)
  return [
    { icon: BookOpen, label: 'Learn', color: 'var(--color-blue)' },
    ...(has('question') ? [{ icon: CircleHelp, label: 'Check', color: 'var(--color-purple-dark)' }] : []),
    ...(has('predict') ? [{ icon: Eye, label: 'Predict', color: 'var(--color-gold-dark)' }] : []),
    ...(has('play') ? [{ icon: Play, label: 'Play', color: 'var(--color-green)' }] : []),
    { icon: Code, label: 'Build', color: 'var(--color-bad)' },
  ]
}

/** The lesson's opening card: QUEST greets the learner, then a one-line map of the lesson. Fits a phone screen without scrolling. */
export function LessonIntro({ eyebrow, title, summary, flow, name }: { eyebrow: string; title: string; summary: string; flow: FlowStep[]; name?: string }) {
  const stops = stopsFor(flow)
  return (
    <div className="mx-auto flex h-full w-full max-w-[560px] flex-col items-center justify-center gap-5 px-4 py-4 text-center">
      <div className="animate-pop relative rounded-3xl border-2 border-line bg-card px-5 py-3 text-[17px] font-bold text-ink">
        <span className="block text-[15px] text-blue">{withName('Ready?', name)}</span>
        {summary}
        <span className="absolute -bottom-[9px] left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-line bg-card" aria-hidden="true" />
      </div>
      <Mascot expression="excited" size={150} float enter motion="wave" />
      <div>
        <p className="label text-[13px] text-blue">{eyebrow}</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight text-ink">{title}</h1>
      </div>
      <ol className="relative flex w-full max-w-[420px] items-start justify-between" aria-label="In this lesson">
        <span className="absolute left-6 right-6 top-5 h-[3px] rounded-full bg-line" aria-hidden="true" />
        {stops.map((stop, i) => (
          <li key={stop.label} className="animate-rise relative flex w-14 flex-col items-center gap-1.5" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="grid h-10 w-10 place-items-center rounded-full border-2 bg-card" style={{ borderColor: stop.color, color: stop.color }}>
              <stop.icon size={19} strokeWidth={2.6} />
            </span>
            <span className="label text-[11px] text-mute">{stop.label}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
