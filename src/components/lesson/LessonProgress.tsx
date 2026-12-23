import type { CSSProperties } from 'react'
import { isOnFire, showsCombo } from '../../lib/combo'
import { cx } from '../ui'

const MIN_WIDTH_PCT = 4
/** From here on the bar says the end is near. */
const ALMOST_THERE = 0.8
const SPARKS = 7

const sparkStyle = (i: number): CSSProperties => {
  const angle = (i / SPARKS) * Math.PI * 2
  return { '--dx': `${Math.cos(angle) * 20}px`, '--dy': `${Math.sin(angle) * 16}px` } as CSSProperties
}

/** The lesson's progress bar: sparks fly from its tip on each right answer, and it counts the combo. */
export function LessonProgress({ step, total, combo, hits }: { step: number; total: number; combo: number; /** Right answers so far; a change plays the sparks. */ hits: number }) {
  const ratio = total > 0 ? step / total : 0
  const width = `${Math.max(MIN_WIDTH_PCT, ratio * 100)}%`
  const fire = isOnFire(combo)
  const note = showsCombo(combo) ? `Combo x${combo}` : ratio >= ALMOST_THERE ? 'Almost there!' : null
  return (
    <div className="relative flex-1">
      {note && <p key={note} className={cx('label animate-pop absolute -top-[18px] left-0 right-0 text-center text-[11px]', fire ? 'text-gold-dark' : 'text-blue')} role="status">{note}</p>}
      <div className="h-4 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Lesson progress" aria-valuenow={step} aria-valuemin={0} aria-valuemax={total}>
        <div className={cx('lesson-fill relative h-full overflow-hidden rounded-full', fire ? 'bar-fire' : 'bg-gold')} style={{ width }}>
          <span className="absolute inset-x-2 top-[22%] h-[22%] rounded-full bg-white/30" />
        </div>
      </div>
      {hits > 0 && (
        <span key={hits} className="pointer-events-none absolute top-1/2" style={{ left: width }} aria-hidden="true">
          {Array.from({ length: SPARKS }, (_, i) => <span key={i} className={cx('tip-spark', fire && 'bg-gold!')} style={sparkStyle(i)} />)}
        </span>
      )}
    </div>
  )
}
