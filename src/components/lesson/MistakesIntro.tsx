import { Mascot } from '../Mascot'
import { Button, ScreenFooter } from '../ui'
import { useContinueKey } from './TeachStep'

/** A short breather before the questions that were missed come back. */
export function MistakesIntro({ count, onNext }: { count: number; onNext: () => void }) {
  useContinueKey(onNext)
  return (
    <>
      <div className="step-in flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
        <p className="animate-pop relative max-w-[320px] rounded-3xl border-2 border-line px-5 py-4 text-[19px] font-bold text-ink">
          {count === 1 ? "Let's fix one mistake." : `Let's fix ${count} mistakes.`} You know more now than you did then!
          <span className="absolute -bottom-[9px] left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-line bg-card" aria-hidden="true" />
        </p>
        <Mascot expression="determined" motion="pump" enter size={170} />
      </div>
      <ScreenFooter>
        <span />
        <Button size="lg" className="w-full sm:w-[150px]" onClick={onNext}>Let's go</Button>
      </ScreenFooter>
    </>
  )
}
