import { ArrowDown, ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'

export const CURRENT_STEP_ID = 'current-step'

/** A floating button that appears while the learner's next step is off screen, and scrolls back to it. */
export function JumpToStep({ step }: { step: string | null }) {
  const [side, setSide] = useState<'up' | 'down' | null>(null)
  useEffect(() => {
    const target = document.getElementById(CURRENT_STEP_ID)
    if (!step || !target) {
      setSide(null)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setSide(entry.isIntersecting ? null : entry.boundingClientRect.top < 0 ? 'up' : 'down'))
    observer.observe(target)
    return () => observer.disconnect()
  }, [step])

  const jump = () => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(CURRENT_STEP_ID)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
  }
  const Icon = side === 'up' ? ArrowUp : ArrowDown
  return (
    <div className="pointer-events-none sticky bottom-24 z-20 flex h-0 items-end justify-end lg:bottom-8">
      {side && (
        <button onClick={jump} aria-label="Jump to your next step" title="Jump to your next step" className="animate-spring pointer-events-auto flex h-13 w-13 items-center justify-center rounded-2xl border-2 border-b-4 border-line bg-card text-blue active:translate-y-0.5 active:border-b-2">
          <Icon size={26} strokeWidth={3.2} />
        </button>
      )}
    </div>
  )
}
