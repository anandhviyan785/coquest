import { useState } from 'react'
import { haptic } from '../../lib/haptics'
import { guessMatches } from '../../lib/lessonFlow'
import { Confetti } from '../Confetti'
import { Mascot } from '../Mascot'
import { Button, Code, ScreenFooter, cx } from '../ui'
import { useContinueKey } from './TeachStep'

type Reveal = null | 'match' | 'shown'

function Revealed({ code }: { code: string }) {
  return (
    <>
      <p className="label mb-2 mt-5 text-[13px] text-faint">It prints</p>
      <Code code={code} className="animate-pop !border-green-soft !bg-green-soft/40 !text-ok" />
    </>
  )
}

/** Shows the worked example and asks the learner to guess its output first. A wrong guess costs nothing. */
export function PredictStep({ code, output, onNext }: { code: string; output: string; onNext: () => void }) {
  const [guess, setGuess] = useState('')
  const [reveal, setReveal] = useState<Reveal>(null)
  const check = () => {
    const match = guessMatches(guess, output)
    if (match) haptic('good')
    setReveal(match ? 'match' : 'shown')
  }

  return (
    <>
      <div className="step-in flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full w-full max-w-[600px] flex-col justify-center px-4 py-8">
          <div className="relative flex items-end gap-3">
            {reveal === 'match' && <Confetti />}
            <Mascot key={reveal ?? 'guess'} expression={reveal === 'match' ? 'excited' : reveal ? 'happy' : 'thinking'} motion={reveal === 'match' ? 'dance' : reveal ? 'nod' : 'look'} size={96} className="shrink-0" />
            <h1 className="mb-3 rounded-2xl border-2 border-line px-4 py-3 text-[19px] font-bold leading-snug text-ink">
              {reveal === 'match' ? 'You predicted it exactly! Real coder brain.' : reveal ? 'Here is what it prints. Compare it with your guess, line by line.' : 'Be the computer! What will this code print?'}
            </h1>
          </div>
          <Code code={code} className="mt-6 text-[15px]" />
          {reveal === null ? (
            <>
              <label className="label mb-2 mt-5 block text-[13px] text-faint" htmlFor="guess">Your guess</label>
              <textarea
                id="guess"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                rows={Math.max(2, output.split('\n').length)}
                spellCheck={false}
                autoFocus
                placeholder="Type what you think appears on the screen"
                className="w-full resize-none rounded-xl border-2 border-blue-line bg-card px-4 py-3 font-mono text-[15px] text-ink outline-none placeholder:font-sans placeholder:text-faint"
              />
            </>
          ) : (
            <>
              {guess.trim() && reveal === 'shown' && (
                <>
                  <p className="label mb-2 mt-5 text-[13px] text-faint">You guessed</p>
                  <Code code={guess} />
                </>
              )}
              <Revealed code={output} />
            </>
          )}
        </div>
      </div>
      {reveal === null ? (
        <ScreenFooter>
          <Button variant="ghost" size="lg" className="w-full sm:w-auto" onClick={() => setReveal('shown')}>Just show me</Button>
          <Button size="lg" className="w-full sm:w-[170px]" onClick={check} disabled={!guess.trim()}>Check guess</Button>
        </ScreenFooter>
      ) : (
        <RevealFooter good={reveal === 'match'} onNext={onNext} />
      )}
    </>
  )
}

function RevealFooter({ good, onNext }: { good: boolean; onNext: () => void }) {
  useContinueKey(onNext)
  return (
    <ScreenFooter tone={good ? 'good' : 'neutral'}>
      <p className={cx('animate-rise text-[17px] font-bold', good ? 'text-ok' : 'text-mute')} role="status">{good ? 'Spot on!' : 'Every line of code runs from top to bottom.'}</p>
      <Button size="lg" className="w-full sm:w-[150px]" onClick={onNext}>Continue</Button>
    </ScreenFooter>
  )
}

/** For examples whose output cannot be guessed from the code: read it (and its output), then continue. */
export function ExampleStep({ code, output, onNext }: { code: string; output?: string; onNext: () => void }) {
  useContinueKey(onNext)
  return (
    <>
      <div className="step-in flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full w-full max-w-[600px] flex-col justify-center px-4 py-8">
          <div className="flex items-end gap-3">
            <Mascot expression="curious" motion="talk" size={96} className="shrink-0" />
            <h1 className="mb-3 rounded-2xl border-2 border-line px-4 py-3 text-[19px] font-bold leading-snug text-ink">Here it is all together. Read it one line at a time.</h1>
          </div>
          <Code code={code} className="mt-6 text-[15px]" />
          {output && <Revealed code={output} />}
        </div>
      </div>
      <ScreenFooter>
        <span />
        <Button size="lg" className="w-full sm:w-[150px]" onClick={onNext}>Got it</Button>
      </ScreenFooter>
    </>
  )
}
