import { Download, Share2 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { downloadCard, drawStreakCard, shareCard } from '../lib/streakImage'
import { flameLook } from '../lib/flameLook'
import { nextMilestone, streakCheer, streakWeek } from '../lib/streakShare'
import { Confetti } from './Confetti'
import { withName } from '../lib/greeting'
import { Mascot } from './Mascot'
import { StreakFlame } from './StreakFlame'
import { Button, cx } from './ui'

/** How long the old streak number shows before it ticks up. */
const TICK_DELAY_MS = 650
/** Stagger between the week-strip days popping in. */
const DAY_STAGGER_MS = 90
/** The share card is drawn shortly after the screen opens, so Share can open the share sheet at once. */
const CARD_DELAY_MS = 900
/** Sparks thrown out when the flame is tapped, and how far they fly. */
const SPARK_COUNT = 10
const SPARK_REACH_PX = 110
const SPARK_COLORS = ['#FFFFFF', '#FFE14D', '#8FD3FF', '#FFB300']
const VIBRATE_MS = 18
/** Taps that get QUEST excited, and how far the flame leans towards the finger. */
const TAPS_FOR_FIRE = 5
const MAX_TILT_DEG = 8

interface Spark { id: string; dx: number; dy: number; color: string }

const sparksFor = (tap: number): Spark[] =>
  Array.from({ length: SPARK_COUNT }, (_, i) => {
    const angle = (i / SPARK_COUNT) * Math.PI * 2 + tap
    const reach = SPARK_REACH_PX * (0.6 + ((i * 7 + tap) % 5) / 10)
    return { id: `${tap}-${i}`, dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach, color: SPARK_COLORS[i % SPARK_COLORS.length] }
  })

type Busy = 'share' | 'download' | null

interface Props { streak: number; username: string; onContinue: () => void }

/** Full-screen streak celebration shown after the lesson that extends the streak, with share and download. */
export function StreakCelebration({ streak, username, onContinue }: Props) {
  const [shown, setShown] = useState(Math.max(0, streak - 1))
  const [busy, setBusy] = useState<Busy>(null)
  const [note, setNote] = useState('')
  const quest = useRef<HTMLDivElement>(null)
  const [card, setCard] = useState<Blob | null>(null)
  const [taps, setTaps] = useState(0)
  const [tilt, setTilt] = useState(0)
  const week = streakWeek(streak)
  const milestone = nextMilestone(streak)
  const cheer = streakCheer(streak)
  const look = flameLook(streak)
  // Always a blue sky, deepening with the streak, with a glow behind the flame in the flame's colour.
  const sky = `linear-gradient(180deg, ${look.sky[0]} 0%, ${look.sky[1]} 50%, ${look.sky[2]} 100%)`
  const wash = 'radial-gradient(circle at 50% 26%, rgb(255 255 255 / 0.32) 0%, transparent 48%)'
  const bubble = withName(taps >= TAPS_FOR_FIRE ? 'Whoa! You are literally on fire!' : cheer, username)

  // Draw the share card ahead of time: phones only open the share sheet straight from a tap.
  useEffect(() => {
    let live = true
    const timer = setTimeout(() => {
      drawStreakCard({ streak, cheer, week, username, mascot: quest.current?.querySelector('svg') })
        .then((blob) => { if (live) setCard(blob) })
        .catch((error) => console.error('Streak card could not be prepared', error))
    }, CARD_DELAY_MS)
    return () => { live = false; clearTimeout(timer) }
    // The card depends only on the streak and the name; the cheer and week follow from the streak.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak, username])

  const poke = () => {
    setTaps((t) => t + 1)
    navigator.vibrate?.(VIBRATE_MS)
  }

  /** The flame leans gently towards the finger or mouse. */
  const lean = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width - 0.5
    setTilt(Math.round(x * 2 * MAX_TILT_DEG))
  }

  useEffect(() => {
    const timer = setTimeout(() => setShown(streak), TICK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [streak])

  const run = async (kind: Exclude<Busy, null>) => {
    setBusy(kind)
    setNote('')
    try {
      const blob = card ?? await drawStreakCard({ streak, cheer, week, username, mascot: quest.current?.querySelector('svg') })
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
    <div className="relative flex h-full flex-col overflow-hidden" style={{ background: sky }}>
      <div className="pointer-events-none absolute inset-0 opacity-50" aria-hidden="true"><div className="chest-rays absolute left-1/2 top-[30%] h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2" style={{ '--ray': '#FFFFFF' } as CSSProperties} /></div>
      <div className="pointer-events-none absolute inset-0" style={{ background: wash }} aria-hidden="true" />
      {taps > 0 && <div key={`flash-${taps}`} className="sky-flash pointer-events-none absolute inset-0 bg-white" aria-hidden="true" />}
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 text-center" onPointerMove={lean} onPointerLeave={() => setTilt(0)}>
        <div className="relative">
          <Confetti loop />
          <button
            type="button"
            onClick={poke}
            aria-label="Tap the flame"
            className="streak-flame-in relative mx-auto flex cursor-pointer justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white/60"
          >
            <span className="flame-tilt inline-flex" style={{ transform: `rotate(${tilt}deg)` }}>
              <span key={taps} className={cx('inline-flex', taps > 0 && 'flame-flare')}><StreakFlame streak={streak} size={150} grow /></span>
            </span>
            {taps > 0 && sparksFor(taps).map((spark) => (
              <span
                key={spark.id}
                className="flame-spark pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full"
                style={{ background: spark.color, boxShadow: `0 0 8px ${spark.color}`, '--dx': `${spark.dx}px`, '--dy': `${spark.dy}px` } as CSSProperties}
                aria-hidden="true"
              />
            ))}
          </button>
          <p key={shown} className={cx('tnum -mt-3 text-[88px] font-black leading-none text-white', shown === streak && 'streak-bump')} style={{ textShadow: `0 5px 0 rgb(0 0 0 / 0.18), 0 0 28px ${look.outer}` }} aria-live="polite">{shown}</p>
          <p className="label text-[22px] font-black tracking-wide text-white">day streak!</p>
          <p className="label mt-1 text-[12px] font-black text-white/80">{taps === 0 ? 'Tap the flame!' : look.evolved ? look.stage : `${taps} ${taps === 1 ? 'spark' : 'sparks'}`}</p>
        </div>

        <div className="animate-rise mt-4 flex items-end gap-2" ref={quest}>
          <Mascot expression="excited" size={92} motion={taps > 0 ? 'dance' : 'jump'} className="shrink-0" />
          <p key={bubble} className="animate-pop mb-6 max-w-[230px] rounded-2xl border-2 border-line bg-card px-4 py-2.5 text-left text-[15px] font-bold text-body">{bubble}</p>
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
            <div className="flex justify-between text-[13px] font-bold text-white/90">
              <span>{milestone.left} more {milestone.left === 1 ? 'day' : 'days'} to a Legendary chest</span>
              <span>{milestone.days} days</span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white transition-[width] duration-1000" style={{ width: `${(streak / milestone.days) * 100}%` }} />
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
