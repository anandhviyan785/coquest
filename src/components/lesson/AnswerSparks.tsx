import type { CSSProperties } from 'react'

const COUNT = 14
const FLY_PX = 16

/** Dashes round the edge of the right answer, each flying straight outwards. */
const DASHES = Array.from({ length: COUNT }, (_, i) => {
  const angle = (i / COUNT) * Math.PI * 2
  const x = Math.cos(angle)
  const y = Math.sin(angle)
  return { left: `${50 + x * 52}%`, top: `${50 + y * 58}%`, '--dx': `${x * FLY_PX}px`, '--dy': `${y * FLY_PX}px`, '--rot': `${(angle * 180) / Math.PI}deg` } as CSSProperties
})

export function AnswerSparks() {
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden="true">
      <span className="shine absolute inset-0 rounded-[10px]" />
      {DASHES.map((style, i) => <span key={i} className="answer-spark" style={style} />)}
    </span>
  )
}
