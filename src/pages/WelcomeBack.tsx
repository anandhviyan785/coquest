import { useState } from 'react'
import type { ReactNode } from 'react'
import { Confetti } from '../components/Confetti'
import { Mascot } from '../components/Mascot'
import { NameQuestion } from '../components/NameQuestion'
import { Button, ScreenFooter } from '../components/ui'
import { daySeed } from '../content/reminders'
import { dayKey } from '../lib/dates'
import { liveStreak } from '../lib/gamification'
import { welcomeBack, withName } from '../lib/greeting'
import { useNameAnswer } from '../lib/useNameAnswer'
import { useApp } from '../state/AppContext'

const STEPS = ['hello', 'name', 'ready'] as const
type Step = (typeof STEPS)[number]

/** QUEST's speech bubble, pointing down at it. */
function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="animate-pop relative mb-6 max-w-[460px] rounded-2xl border-2 border-line bg-card px-5 py-3.5 text-[19px] font-bold leading-snug text-ink">
      {children}
      <span aria-hidden="true" className="absolute -bottom-[9px] left-1/2 -ml-2 h-4 w-4 rotate-45 border-b-2 border-r-2 border-line bg-card" />
    </div>
  )
}

/**
 * Shown after every log-in by a returning learner: QUEST says hello, asks what to call them,
 * then sends them off by name.
 */
export function WelcomeBack() {
  const { state, finishGreeting } = useApp()
  const nameAnswer = useNameAnswer()
  const [index, setIndex] = useState(0)
  const step: Step = STEPS[index]
  const streak = liveStreak(state)

  const advance = async () => {
    if (step === 'name' && !(await nameAnswer.save())) return
    if (step === 'ready') {
      finishGreeting()
      return
    }
    setIndex((i) => i + 1)
  }

  const content = (() => {
    switch (step) {
      case 'hello':
        return (
          <div className="flex flex-col items-center py-4 text-center">
            <Bubble>{welcomeBack('', streak, daySeed(dayKey()))}</Bubble>
            <Mascot expression="happy" motion="wave" enter size={190} />
          </div>
        )
      case 'name':
        return <NameQuestion value={nameAnswer.name} error={nameAnswer.error} onChange={nameAnswer.change} onSubmit={advance} />
      case 'ready':
        return (
          <div className="flex flex-col items-center py-4 text-center">
            <Bubble>
              <span className="block text-[26px]">{withName('Nice to see you!', state.username)}</span>
              <span className="mt-1 block text-[17px] font-semibold text-body">{streak > 0 ? 'Let’s keep that streak burning.' : 'Let’s start a new streak today.'}</span>
            </Bubble>
            <div className="relative">
              <Mascot expression="excited" motion="dance" size={190} />
              <Confetti />
            </div>
          </div>
        )
    }
  })()

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex flex-1 items-center overflow-y-auto">
        <div key={step} className="animate-rise mx-auto w-full max-w-[600px] px-4 py-6">{content}</div>
      </div>
      <ScreenFooter>
        <span />
        <Button size="lg" className="w-full sm:w-[240px]" onClick={advance}>{step === 'ready' ? 'Let’s go!' : 'Continue'}</Button>
      </ScreenFooter>
    </div>
  )
}
