import { Download, Share2 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { downloadCard, drawStreakCard, shareCard } from '../lib/streakImage'
import { flameLook } from '../lib/flameLook'
import { nextMilestone, streakCheer, streakWeek } from '../lib/streakShare'
import { Confetti } from './Confetti'
import { Mascot } from './Mascot'
import { StreakFlame } from './StreakFlame'
import { Button, cx } from './ui'

/** How long the old streak number shows before it ticks up. */
const TICK_DELAY_MS = 650
/** Stagger between the week-strip days popping in. */
const DAY_STAGGER_MS = 90

type Busy = 'share' | 'download' | null

interface Props { streak: number; username: string; onContinue: () => void }

/** Full-screen streak celebration shown after the lesson that extends the streak, with share and download. */
export function StreakCelebration({ streak, username, onContinue }: Props) {
  const [shown, setShown] = useState(Math.max(0, streak - 1))
  const [busy, setBusy] = useState<Busy>(null)
  const [note, setNote] = useState('')
  const quest = useRef<HTMLDivElement>(null)
  const week = streakWeek(streak)
  const milestone = nextMilestone(streak)
  const cheer = streakCheer(streak)
  const look = flameLook(streak)
  // The background cools with the flame: no tint for normal fire, up to a strong blue wash at 365 days.
  const wash = `radial-gradient(circle at 50% 28%, ${look.outer}38 0%, transparent 52%), linear-gradient(180deg, ${look.sky[1]}${look.evolved ? '33' : '00'} 0%, ${look.sky[2]}${look.evolved ? '4D' : '00'} 100%)`

  useEffect(() => {
    const timer = setTimeout(() => setShown(streak), TICK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [streak])

  const run = async (kind: Exclude<Busy, null>) => {
    setBusy(kind)
    setNote('')
    try {
      const blob = await drawStreakCard({ streak, cheer, week, username, mascot: quest.current?.querySelector('svg') })
      if (kind === 'download') {
        downloadCard(blob, streak)
        setNote('Saved! Find it in your downloads.')
      } else {
        const outcome = await shareCard(blob, streak)
        setNote(outcome === 'downloaded' ? 'Sharing is not available here, so we saved the image instead.' : outcome === 'shared' ? 'Shared! Your friends will be impressed.' : '')
      }
    } catch (error) {
      console.error('Streak card failed', error)
      setNote('Something went wrong making your card. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-card">
      <div className="pointer-events-none absolute inset-0 opacity-50" aria-hidden="true"><div className="chest-rays absolute left-1/2 top-[30%] h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2" style={{ '--ray': look.outer } as CSSProperties} /></div>
      <div className="pointer-events-none absolute inset-0" style={{ background: wash }} aria-hidden="true" />
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 text-center">
        <div className="relative">
          <Confetti loop />
          <div className="streak-flame-in flex justify-center"><StreakFlame streak={streak} size={150} grow /></div>
          <p key={shown} className={cx('tnum -mt-3 text-[88px] font-black leading-none', shown === streak && 'streak-bump')} style={{ color: look.outer }} aria-live="polite">{shown}</p>
          <p className="label text-[22px] font-black tracking-wide" style={{ color: look.outer }}>day streak!</p>
          {look.evolved && <p className="label mt-1 text-[13px] font-black text-mute">{look.stage}</p>}
        </div>

        <div className="animate-rise mt-4 flex items-end gap-2" ref={quest}>
          <Mascot expression="excited" size={92} motion="jump" className="shrink-0" />
          <p className="mb-6 max-w-[230px] rounded-2xl border-2 border-line bg-card px-4 py-2.5 text-left text-[15px] font-bold text-body">{cheer}</p>
        </div>

        <ol className="mt-5 flex gap-2 rounded-2xl border-2 border-line bg-card px-3 py-3" aria-label="Your last seven days">
          {week.map((day, i) => (
            <li key={day.key} className="streak-day flex w-10 flex-col items-center gap-1" style={{ animationDelay: `${TICK_DELAY_MS + i * DAY_STAGGER_MS}ms` }}>
              <span className={cx('label text-[11px]', !day.today && 'text-faint')} style={day.today ? { color: look.outer } : undefined}>{day.label}</span>
              <span className={cx('flex h-9 w-9 items-center justify-center rounded-full', day.lit ? '' : 'bg-surface', day.today && 'streak-today')} style={day.lit ? { background: `${look.outer}26`, ...(day.today ? { '--pulse': look.outer, outline: `2px solid ${look.outer}` } : {}) } as CSSProperties : undefined}>
                <StreakFlame streak={day.lit ? streak : 0} size={22} plain />
              </span>
            </li>
          ))}
        </ol>

        {milestone && (
          <div className="mt-4 w-full max-w-[340px]">
            <div className="flex justify-between text-[13px] font-bold text-mute">
              <span>{milestone.left} more {milestone.left === 1 ? 'day' : 'days'} to a Legendary chest</span>
              <span style={{ color: look.outer }}>{milestone.days} days</span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full transition-[width] duration-1000" style={{ background: look.outer, width: `${(streak / milestone.days) * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      <footer className="relative border-t-2 border-line bg-card px-4 py-4">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-2.5">
          {note && <p className="text-center text-[14px] font-bold text-mute" role="status">{note}</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" size="lg" onClick={() => run('download')} disabled={busy !== null}><Download size={18} strokeWidth={3} />{busy === 'download' ? 'Saving…' : 'Download'}</Button>
            <button type="button" onClick={() => run('share')} disabled={busy !== null} className="story-btn flex h-[50px] items-center justify-center gap-2 label rounded-2xl border-b-4 text-[15px] font-bold text-white active:translate-y-1 active:border-b-0">
              <Share2 size={18} strokeWidth={3} />{busy === 'share' ? 'Making card…' : 'Share to story'}
            </button>
          </div>
          <Button size="lg" onClick={onContinue}>Continue</Button>
        </div>
      </footer>
    </div>
  )
}
