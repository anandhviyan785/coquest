import type { CSSProperties } from 'react'

const FLAKE_COUNT = 26

interface Flake { left: number; size: number; delay: number; duration: number; sway: number; star: boolean }

/** A fixed set of flakes with uneven spacing, so the snow looks natural without random values in render. */
const FLAKES: Flake[] = Array.from({ length: FLAKE_COUNT }, (_, i) => ({
  left: (i * 37 + (i % 5) * 7) % 100,
  size: i % 4 === 0 ? 14 : 5 + (i % 3) * 2,
  delay: -((i * 1.7) % 14),
  duration: 10 + (i % 6) * 1.6,
  sway: (i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 8),
  star: i % 4 === 0,
}))

/** Snow drifting down behind the page. */
export function Snowfall({ className = 'fixed' }: { className?: 'fixed' | 'absolute' }) {
  return (
    <div className={`snowfall pointer-events-none ${className} inset-0 -z-10 overflow-hidden`} aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span key={i} className="snowflake" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDelay: `${f.delay}s`, animationDuration: `${f.duration}s`, '--sway': `${f.sway}px` } as CSSProperties}>
          {f.star
            ? <svg viewBox="0 0 12 12"><path d="M6 1v10M1.700 3.500l8.600 5M10.300 3.500l-8.600 5" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" /></svg>
            : <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="currentColor" /></svg>}
        </span>
      ))}
    </div>
  )
}

/** Snow settled along the top of a card. The parent must be positioned. */
export function SnowCap() {
  return (
    <svg className="snow pointer-events-none absolute -left-1.5 -top-2.5 h-9 w-[calc(100%+12px)]" viewBox="0 0 400 36" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 26C0 10 10 5 26 5 90 2 150 8 220 5S350 0 376 4c16 2 24 9 24 22 0 7-9 8-11 1-2-8-8-12-17-12-10 0-11 11-22 11s-12-10-24-11c-60-3-110 1-170 0-14 0-15 7-25 7s-12-7-26-7c-24 0-46-1-68 0-12 1-16 5-18 12-3 8-19 8-19-1z" fill="currentColor" />
    </svg>
  )
}

/** A bank of snow lying on top of the phone tab bar. */
export function SnowDrift() {
  return (
    <svg className="snow pointer-events-none absolute bottom-full left-0 h-5 w-full" viewBox="0 0 400 20" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 6c40-6 70 8 110 7s70-9 120-4 60 7 100 1 50-8 70-5v16H0z" fill="currentColor" />
    </svg>
  )
}
