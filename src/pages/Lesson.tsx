import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { BoltIcon, GemIcon } from '../components/icons'
import { Toasts, useRewardToasts } from '../components/Layout'
import { Mascot } from '../components/Mascot'
import { AskQuestButton, QuestTutor } from '../components/QuestTutor'
import { StreakCelebration } from '../components/StreakCelebration'
import { Button, LinkButton, ScreenFooter as LessonFooter } from '../components/ui'
import { ExampleStep, PredictStep } from '../components/lesson/PredictStep'
import { LessonIntro } from '../components/lesson/LessonIntro'
import { PlayStep } from '../components/lesson/PlayStep'
import { QuestionStep } from '../components/lesson/QuestionStep'
import type { Verdict } from '../components/lesson/QuestionStep'
import { TeachStep } from '../components/lesson/TeachStep'
import { Workbench } from '../components/Workbench'
import type { CheckSummary } from '../components/Workbench'
import { findLesson, isEarlyAccessStep, isUnlocked, nextStep, stepPath, stepTitle } from '../content'
import { perksOf } from '../lib/plans'
import { XP, gemsForXp, liveStreak } from '../lib/gamification'
import { lastStreakCelebration, markStreakCelebrated, shouldCelebrateStreak } from '../lib/streakShare'
import { withName } from '../lib/greeting'
import { buildFlow, comboMessage, nudgeFor, praiseFor, withReview } from '../lib/lessonFlow'
import type { FlowStep } from '../lib/lessonFlow'
import { canExecute, compilerConfigured, needsCompiler } from '../lib/runner'
import type { LangId, Lesson } from '../lib/types'
import type { TutorContext } from '../lib/tutorApi'
import { useApp } from '../state/AppContext'

const MAX_TRACKED_SECONDS = 30 * 60

/** The "play with it" sandbox needs code that runs here: not markup, and compiled languages only with a compile server. */
const playable = (lang: LangId): boolean =>
  lang !== 'html' && lang !== 'css' && canExecute(lang) && (!needsCompiler(lang) || compilerConfigured)

const flowFor = (ref: { course: { id: LangId }; lesson: Parameters<typeof buildFlow>[0] }): FlowStep[] =>
  buildFlow(ref.lesson, { playable: playable(ref.course.id) })

/** What QUEST is told about the step on screen: its text and the code the learner is looking at or writing. */
const tutorContextFor = (courseName: string, lesson: Lesson, current: FlowStep | undefined, exerciseCode: string): TutorContext => {
  const base = { course: courseName, lesson: lesson.title }
  if (current?.kind === 'teach') return { ...base, step: current.text, code: lesson.example.code }
  if (current?.kind === 'question') return { ...base, step: current.question.prompt, code: current.question.code ?? '' }
  if (current?.kind === 'exercise') return { ...base, step: lesson.exercise.prompt, code: exerciseCode }
  return { ...base, step: lesson.summary, code: lesson.example.code }
}

interface Tally { correct: number; attempts: number }

/** First-try answers in a row, for combo cheers; `count` numbers every answer so feedback varies. */
interface Streak { run: number; count: number }

export function LessonPage() {
  const { lessonId = '' } = useParams()
  const navigate = useNavigate()
  const { state, earn, logTime } = useApp()
  const reward = useRewardToasts()
  const ref = findLesson(lessonId)

  const [step, setStep] = useState(0)
  const [tally, setTally] = useState<Tally>({ correct: 0, attempts: 0 })
  const [flow, setFlow] = useState<FlowStep[]>(() => (ref ? flowFor(ref) : []))
  const [streak, setStreak] = useState<Streak>({ run: 0, count: 0 })
  const [solved, setSolved] = useState(false)
  const [summary, setSummary] = useState<{ xp: number; accuracy: number; perfect: boolean; first: boolean; lastCelebrated: string | null } | null>(null)
  const [celebrating, setCelebrating] = useState(false)
  const [tutorOpen, setTutorOpen] = useState(false)
  const [exerciseCode, setExerciseCode] = useState(() => ref?.lesson.exercise.starter ?? '')
  const startedAt = useRef(0)
  const credited = useRef(false)

  // Time spent on a lesson that is abandoned still counts as study time.
  useEffect(() => {
    startedAt.current = Date.now()
    credited.current = false
    setStep(0)
    setTally({ correct: 0, attempts: 0 })
    setFlow(ref ? flowFor(ref) : [])
    setStreak({ run: 0, count: 0 })
    setSolved(false)
    setSummary(null)
    setCelebrating(false)
    setTutorOpen(false)
    setExerciseCode(ref?.lesson.exercise.starter ?? '')
    const lang = ref?.course.id
    return () => {
      if (!credited.current) logTime(Math.min((Date.now() - startedAt.current) / 1000, MAX_TRACKED_SECONDS), lang)
    }
  }, [lessonId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ref) return <Navigate to="/" replace />
  const { course, lesson } = ref
  if (!isUnlocked(course, lesson.id, state.lessons)) return <Navigate to={`/learn/${course.id}`} replace />
  if (isEarlyAccessStep(lesson.id) && !perksOf(state)?.earlyAccess) return <Navigate to="/plans" replace />

  // Step 0 is the lesson's title card; steps 1..flow.length play the flow; the last is the summary.
  const totalSteps = flow.length + 1
  const current: FlowStep | undefined = flow[step - 1]
  const next = () => setStep((s) => s + 1)
  const record = (verdict: Verdict) => {
    const correct = verdict === 'right'
    setTally((t) => ({ correct: t.correct + (correct ? 1 : 0), attempts: t.attempts + 1 }))
    setStreak((s) => ({ run: correct ? s.run + 1 : 0, count: s.count + 1 }))
    if (verdict === 'wrong') setFlow((f) => withReview(f, step - 1))
  }

  const onCheck = (check: CheckSummary) => {
    const next = { correct: tally.correct + (check.passed ? 1 : 0), attempts: tally.attempts + 1 }
    setTally(next)
    if (!check.passed || solved) return
    setSolved(true)
    credited.current = true
    const first = !state.lessons[lesson.id]
    const perfect = next.correct === next.attempts && check.hintsUsed === 0
    const accuracy = Math.round((next.correct / next.attempts) * 100)
    const xp = first ? XP.lesson + (perfect ? XP.perfectBonus : 0) : XP.lessonReplay
    const seconds = Math.min((Date.now() - startedAt.current) / 1000, MAX_TRACKED_SECONDS)
    const previous = state.lessons[lesson.id]
    // Read before marking: the streak screen shows after the first lesson of each day, from day 2 on.
    const lastCelebrated = lastStreakCelebration()
    const result = earn(
      { xp, kind: 'lesson', award: { kind: 'lesson', ref: lesson.id, perfect: first && perfect }, title: lesson.title, lang: course.id, seconds, lessons: first ? 1 : 0, correct: next.correct, attempts: next.attempts },
      (s) => ({
        ...s,
        lessons: {
          ...s.lessons,
          [lesson.id]: { at: new Date().toISOString(), accuracy: Math.max(accuracy, previous?.accuracy ?? 0), xp: (previous?.xp ?? 0) + xp, perfect: perfect || Boolean(previous?.perfect) },
        },
      }),
    )
    reward(result)
    setSummary({ xp: result.xp, accuracy, perfect, first, lastCelebrated })
  }

  const upNext = nextStep(course, { ...state.lessons, [lesson.id]: true })
  const finished = step === totalSteps
  const goOn = () => navigate(upNext ? stepPath(upNext) : `/learn/${course.id}`)

  if (finished && summary && celebrating) {
    return (
      <div className="h-full">
        <StreakCelebration streak={liveStreak(state)} username={state.username} onContinue={goOn} />
        <Toasts />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-card">
      {!finished && (
        <header className="mx-auto flex w-full max-w-[1008px] shrink-0 items-center gap-4 px-4 pb-2 pt-6">
          <Link to={`/learn/${course.id}`} aria-label="Leave lesson" className="text-faint hover:text-mute"><X size={26} strokeWidth={3} /></Link>
          <div className="h-4 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={step} aria-valuemin={0} aria-valuemax={totalSteps}>
            <div className="relative h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${Math.max(4, (step / totalSteps) * 100)}%` }}>
              <span className="absolute inset-x-2 top-[22%] h-[22%] rounded-full bg-white/30" />
            </div>
          </div>
          <AskQuestButton onClick={() => setTutorOpen(true)} />
        </header>
      )}

      {step === 0 && (
        <>
          <div className="flex-1 overflow-y-auto">
            <LessonIntro eyebrow={`${course.name} · ${ref.unit.title}`} title={lesson.title} summary={lesson.summary} flow={flow} name={state.username} />
          </div>
          <LessonFooter>
            <span />
            <Button size="lg" className="w-full sm:w-[150px]" onClick={() => setStep(1)}>Let's go</Button>
          </LessonFooter>
        </>
      )}

      {current?.kind === 'teach' && <TeachStep key={step} text={current.text} fresh={current.fresh} count={step} onNext={next} />}
      {current?.kind === 'predict' && <PredictStep key={step} code={lesson.example.code} output={lesson.example.output ?? ''} onNext={next} />}
      {current?.kind === 'play' && <PlayStep key={step} lang={course.id} code={lesson.example.code} onNext={next} />}
      {current?.kind === 'example' && <ExampleStep key={step} code={lesson.example.code} output={lesson.example.output} onNext={next} />}
      {current?.kind === 'question' && (
        <QuestionStep
          key={step}
          question={current.question}
          review={current.review}
          praise={streak.count % 2 === 0 ? withName(praiseFor(streak.count), state.username) : praiseFor(streak.count)}
          nudge={nudgeFor(streak.count)}
          combo={comboMessage(streak.run)}
          onAnswered={record}
          onNext={next}
        />
      )}

      {current?.kind === 'exercise' && (
        <>
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[860px] px-4 py-8">
              <p className="label mb-3 text-[13px] text-purple-dark">Your turn · coding exercise</p>
              <Workbench lang={course.id} exercise={lesson.exercise} onCheck={onCheck} onCodeChange={setExerciseCode} />
            </div>
          </div>
          {solved && (
            <LessonFooter tone="good">
              <p className="animate-rise text-2xl font-bold text-ok" role="status">Excellent! Every test passed.</p>
              <Button size="lg" className="w-full sm:w-[150px]" onClick={() => setStep(totalSteps)}>Continue</Button>
            </LessonFooter>
          )}
        </>
      )}

      {finished && summary && (
        <>
          <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-10">
            <div className="animate-pop w-full max-w-[420px] text-center">
              <Mascot expression={summary.perfect ? 'excited' : 'happy'} motion={summary.perfect ? 'spin' : 'dance'} enter size={190} float className="mx-auto" />
              <h1 className="mt-4 text-[28px] font-bold text-gold-dark">{withName(summary.first ? 'Lesson complete!' : 'Practice complete!', state.username)}</h1>
              <p className="mt-1 text-[17px] text-mute">{lesson.title}</p>
              <dl className="mt-7 grid grid-cols-3 gap-3">
                {[
                  { label: 'Total XP', value: <><BoltIcon size={22} />{summary.xp}</>, color: '#FFC800' },
                  { label: 'Gems', value: <><GemIcon size={22} />{gemsForXp(summary.xp)}</>, color: '#1CB0F6' },
                  { label: summary.perfect ? 'Perfect' : 'Accuracy', value: `${summary.accuracy}%`, color: '#2B70C9' },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl border-2 p-0.5" style={{ borderColor: item.color, background: item.color }}>
                    <dt className="label py-1 text-[11px] text-white">{item.label}</dt>
                    <dd className="tnum flex h-14 items-center justify-center gap-1.5 rounded-[13px] bg-card text-xl font-bold" style={{ color: item.color }}>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <LessonFooter>
            <LinkButton to={`/learn/${course.id}`} variant="secondary" size="lg" className="w-full sm:w-auto">Back to the path</LinkButton>
            {shouldCelebrateStreak(liveStreak(state), summary.lastCelebrated)
              ? <Button size="lg" className="w-full sm:w-[150px]" onClick={() => { markStreakCelebrated(); setCelebrating(true) }}>Continue</Button>
              : upNext ? <Button size="lg" className="w-full sm:w-auto" onClick={() => navigate(stepPath(upNext))}>Next: {stepTitle(upNext)}</Button> : <span />}
          </LessonFooter>
        </>
      )}
      {tutorOpen && <QuestTutor context={tutorContextFor(course.name, lesson, current, exerciseCode)} onClose={() => setTutorOpen(false)} />}
      <Toasts />
    </div>
  )
}
