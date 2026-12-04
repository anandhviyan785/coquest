import type { CSSProperties } from 'react'
import { BOLT_EDGE, BOLT_FILL, BOLT_PATH, FLAME_INNER_PATH, FLAME_OUTER_PATH, boltAngle, flameLook } from '../lib/flameLook'
import { FlameIcon } from './icons'
import { cx } from './ui'

/** How far from the flame's centre the bolts sit, as a share of the flame size. */
const BOLT_REACH = 0.62
const SMALL_BOLT_REACH = 0.42
const BOLT_SHARE = 0.3
const MIN_BOLT_PX = 8
const BOLT_STAGGER_S = 0.37

interface Props {
  streak: number
  size: number
  /** Let the flame grow with the streak and show every bolt (big displays). Small displays keep their size and show one bolt. */
  grow?: boolean
  /** Hide the bolts, e.g. in the week strip. */
  plain?: boolean
  className?: string
}

/**
 * The streak flame, evolving with the streak: normal orange fire up to 13 days, then bigger, cooler
 * (pink, violet, blue) and charged with lightning bolts, reaching the bluest flame at 365 days.
 */
export function StreakFlame({ streak, size, grow = false, plain = false, className }: Props) {
  if (streak <= 0) return <FlameIcon size={size} muted className={className} />
  const look = flameLook(streak)
  const px = Math.round(size * (grow ? look.scale : 1))
  const bolts = plain ? 0 : grow ? look.bolts : Math.min(look.bolts, 1)
  const bolt = Math.max(MIN_BOLT_PX, Math.round(px * BOLT_SHARE))

  return (
    <span className={cx('relative inline-flex shrink-0', className)} style={{ width: px, height: px }} role="img" aria-label={`${look.stage}: ${streak}-day streak`}>
      {grow && look.evolved && (
        <span className="flame-aura pointer-events-none absolute -inset-[20%] rounded-full" style={{ background: `radial-gradient(circle, ${look.outer}66 0%, transparent 62%)` }} aria-hidden="true" />
      )}
      <svg viewBox="0 0 32 32" width={px} height={px} className="streak-flicker relative" aria-hidden="true">
        <path d={FLAME_OUTER_PATH} fill={look.outer} />
        <path d={FLAME_INNER_PATH} fill={look.inner} />
      </svg>
      {Array.from({ length: bolts }, (_, i) => {
        const angle = grow ? boltAngle(i, bolts) : Math.PI / 4
        const reach = grow ? BOLT_REACH : SMALL_BOLT_REACH
        const style: CSSProperties = {
          width: bolt,
          height: bolt,
          left: `calc(50% + ${Math.cos(angle) * px * reach}px - ${bolt / 2}px)`,
          top: `calc(50% + ${Math.sin(angle) * px * reach}px - ${bolt / 2}px)`,
          animationDelay: `${i * BOLT_STAGGER_S}s`,
        }
        return (
          <svg key={i} viewBox="0 0 32 32" className="bolt-zap absolute" style={style} aria-hidden="true">
            <path d={BOLT_PATH} fill={BOLT_FILL} stroke={BOLT_EDGE} strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        )
      })}
    </span>
  )
}
