import { useEffect, useRef } from 'react'

const SHOW_MS = 1500

/** Every fifth right answer in a row: lightning strikes and the combo slams onto the screen. It never blocks taps. */
export function ComboBurst({ combo, onDone }: { combo: number; onDone: () => void }) {
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])
  useEffect(() => {
    const timer = setTimeout(() => done.current(), SHOW_MS)
    return () => clearTimeout(timer)
  }, [combo])
  return (
    <div className="combo-burst pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden" aria-hidden="true">
      <span className="combo-flash absolute inset-0" />
      <svg className="combo-bolt absolute inset-y-0 left-1/2 h-full w-40 -translate-x-1/2" viewBox="0 0 100 400" preserveAspectRatio="none">
        <path d="M62 0 40 120l24 6L36 250l22 4L30 400l44-164-22-5 26-108-24-6L80 0z" fill="#FFE14D" />
      </svg>
      <p className="combo-text sticker relative text-[52px] sm:text-[72px]">Combo x{combo}</p>
    </div>
  )
}
