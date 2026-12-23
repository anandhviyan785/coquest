import { useEffect } from 'react'
import type { Expression } from '../../lib/types'
import { Mascot } from '../Mascot'
import { Button, Prose, ScreenFooter } from '../ui'

const FACES: Expression[] = ['curious', 'happy', 'excited', 'determined']

/** Continue with Enter or Space as well as the button, so reading feels like flipping cards. */
export function useContinueKey(onNext: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Skip keys something else already handled (such as Enter in an answer box) and held-down
      // repeats, and leave focused controls to their own Enter / Space, so one press is one step.
      if (e.defaultPrevented || e.repeat) return
      const handledByTarget = e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'BUTTON', 'A', 'SELECT'].includes(e.target.tagName)
      if (!handledByTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onNext() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext])
}

/** One bite of teaching: QUEST says a sentence or two, the learner taps to go on. */
export function TeachStep({ text, fresh, count, onNext }: { text: string; fresh: boolean; count: number; onNext: () => void }) {
  useContinueKey(onNext)
  return (
    <>
      <div className="step-in flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[600px] flex-col justify-center px-4 py-8">
          {/* Phones: QUEST large on top, the speech bubble below, so the screen is filled. Wider: side by side. */}
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-end sm:gap-3">
            {/* Keyed by the text so QUEST "says" each new bite: mouth moves and head bobs, then settles. */}
            <Mascot key={text} expression={FACES[count % FACES.length]} size={150} float motion="talk" className="shrink-0" />
            <div key={`say-${text}`} className="animate-pop relative w-full rounded-3xl border-2 border-line bg-card px-6 py-5 shadow-sm sm:mb-4 sm:rounded-bl-sm">
              {fresh && <p className="label mb-2 inline-block rounded-lg bg-blue-soft px-2.5 py-1 text-[12px] text-blue">New idea</p>}
              <Prose text={text} className="text-[20px] leading-relaxed sm:text-[18px]" />
            </div>
          </div>
        </div>
      </div>
      <ScreenFooter>
        <span className="hidden text-[13px] text-faint sm:block">Press Enter to continue</span>
        <Button size="lg" className="w-full sm:w-[150px]" onClick={onNext}>Got it</Button>
      </ScreenFooter>
    </>
  )
}
