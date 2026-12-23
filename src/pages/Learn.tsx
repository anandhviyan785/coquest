import { Check, Lock, Skull, Star } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CompactShortcuts, FeatureTiles, SaverNotice } from '../components/HomeShortcuts'
import { CURRENT_STEP_ID, JumpToStep } from '../components/JumpToStep'
import { LanguagePicker } from '../components/LanguagePicker'
import { Mascot } from '../components/Mascot'
import { QuestCheer } from '../components/QuestCheer'
import { SnowCap, Snowfall } from '../components/Winter'
import { LinkButton, cx } from '../components/ui'
import { COURSES, courseById, courseFor, findBoss, findLesson, isUnlocked, nextStep, stepPath } from '../content'
import { perksOf } from '../lib/plans'
import { XP } from '../lib/gamification'
import { COMPILER_HELP, compilerConfigured, needsCompiler } from '../lib/runner'
import type { Course, LangId, Unit } from '../lib/types'
import { isWinterSeason } from '../lib/season'
import { useApp } from '../state/AppContext'

const NODE_GAP = 92
const NODE_W = 70
const NODE_H = 58
const OFFSETS = [0, -44, -70, -44, 0, 44, 70, 44]
const LAST_COURSE_KEY = 'pyquest:v1:course'

/** Banner and node colours, one per unit, cycling through the blue theme. */
const UNIT_COLORS = [
  { fill: '#2470E8', edge: '#1D5FD1', to: '#3BA0FF' },
  { fill: '#1E6AE0', edge: '#154FB0', to: '#4C8DFA' },
  { fill: '#0EA5E9', edge: '#0284C7', to: '#38BDF8' },
  { fill: '#3B5BDB', edge: '#2C46B0', to: '#5C7CFA' },
  { fill: '#2563EB', edge: '#1D4ED8', to: '#60A5FA' },
  { fill: '#0B84D8', edge: '#0868AE', to: '#36A9F2' },
]

type NodeState = 'done' | 'current' | 'open' | 'locked'
interface PathNode { id: string; title: string; boss: boolean; state: NodeState; dx: number; position: number; count: number }

const buildNodes = (course: Course, unit: Unit, done: Record<string, unknown>, current: string | null): PathNode[] => {
  const steps = [...unit.lessons.map((l) => ({ id: l.id, title: l.title, boss: false })), ...(unit.boss ? [{ id: unit.boss.id, title: unit.boss.title, boss: true }] : [])]
  return steps.map((step, i) => ({
    ...step,
    state: done[step.id] ? 'done' : step.id === current ? 'current' : isUnlocked(course, step.id, done) ? 'open' : 'locked',
    dx: OFFSETS[i % OFFSETS.length],
    position: i + 1,
    count: steps.length,
  }))
}

function NodePopover({ node, color, onClose }: { node: PathNode; color: { fill: string; edge: string; to: string }; onClose: () => void }) {
  const { state } = useApp()
  const ref = useRef<HTMLDivElement>(null)
  const boss = node.boss ? findBoss(node.id) : undefined
  const lesson = node.boss ? undefined : findLesson(node.id)
  const result = state.lessons[node.id]
  const locked = node.state === 'locked'
  const reward = boss ? boss.boss.stages.length * XP.bossStage + XP.bossClear : XP.lesson

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    // Registered on the next tick so the click that opened the popover does not close it.
    const timer = setTimeout(() => document.addEventListener('pointerdown', onPointer))
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div ref={ref} role="dialog" aria-label={node.title} className="animate-pop absolute left-1/2 top-full z-20 mt-4 w-[296px] -translate-x-1/2 rounded-2xl p-4 text-left" style={{ background: locked ? 'var(--color-surface)' : color.fill, border: locked ? '2px solid var(--color-line)' : undefined }}>
      <span className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 rounded-[3px]" style={{ background: locked ? 'var(--color-surface)' : color.fill, borderLeft: locked ? '2px solid var(--color-line)' : undefined, borderTop: locked ? '2px solid var(--color-line)' : undefined }} />
      <p className={cx('text-[17px] font-bold', locked ? 'text-faint' : 'text-white')}>{node.title}</p>
      <p className={cx('mt-1 text-[15px]', locked ? 'text-faint' : 'text-white/90')}>
        {locked ? 'Complete all the steps above to unlock this.' : boss ? `${boss.boss.monster} · ${boss.boss.stages.length} stages` : lesson?.lesson.summary}
      </p>
      {!locked && result && <p className="mt-1 text-[13px] font-bold text-white/90">Best accuracy {result.accuracy}%{result.perfect ? ' · Perfect' : ''}</p>}
      {locked ? (
        <span className="label mt-4 flex h-11 items-center justify-center rounded-xl bg-line text-[13px] text-faint">Locked</span>
      ) : (
        <LinkButton to={stepPath(node.id)} variant="secondary" className="mt-4 w-full !border-0 !border-b-4 !border-black/15" >
          <span style={{ color: color.edge }}>{result ? 'Practise again +5 XP' : `${boss ? 'Fight' : 'Start'} +${reward} XP`}</span>
        </LinkButton>
      )}
    </div>
  )
}

/** The ring round the next step, filled by how much of the unit is done. */
function StepRing({ done, total, color }: { done: number; total: number; color: string }) {
  const oval = { cx: 50, cy: 47, rx: 46, ry: 43, fill: 'none', strokeWidth: 7, pathLength: 100 }
  return (
    <svg className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" width="100" height="94" viewBox="0 0 100 94" aria-hidden="true">
      <ellipse {...oval} stroke="var(--color-line)" />
      <ellipse {...oval} stroke={color} strokeLinecap="round" strokeDasharray={`${Math.max(6, (done / total) * 100)} 100`} transform="rotate(-90 50 47)" />
    </svg>
  )
}

function UnitSection({ course, unit, index, nodes, selected, onSelect }: { course: Course; unit: Unit; index: number; nodes: PathNode[]; selected: string | null; onSelect: (id: string | null) => void }) {
  const color = UNIT_COLORS[index % UNIT_COLORS.length]
  const done = nodes.filter((n) => n.state === 'done').length
  // QUEST stands beside the third step, on the side the path bends away from.
  const mascotAt = Math.min(2, nodes.length - 1)
  const unitDone = done === nodes.length

  return (
    <section aria-label={unit.title} className="mb-10">
      <div className="relative">
      <header className="glow-blue overflow-hidden rounded-[22px] border-b-4 px-5 py-4 text-white" style={{ background: `linear-gradient(135deg, ${color.fill}, ${color.to})`, borderColor: color.edge }}>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="label text-[13px] text-white/80">{course.name} · Unit {index + 1}</p>
            <h2 className="mt-0.5 truncate text-xl font-bold">{unit.title}</h2>
          </div>
          <span className="label tnum shrink-0 rounded-xl border-2 border-b-4 border-black/15 bg-white/10 px-3 py-2 text-[13px]">{done} / {nodes.length}</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/20" role="progressbar" aria-label={`${unit.title} progress`} aria-valuenow={done} aria-valuemin={0} aria-valuemax={nodes.length}>
          <div className="h-full rounded-full bg-white transition-[width] duration-700 ease-out" style={{ width: `${nodes.length ? (done / nodes.length) * 100 : 0}%` }} />
        </div>
      </header>
      {isWinterSeason() && <SnowCap />}
      </div>

      <div className="relative mx-auto mt-14" style={{ height: nodes.length * NODE_GAP + 16 }}>
        {nodes.map((node, i) => {
          const isOpen = selected === node.id
          const coloured = node.state !== 'locked'
          return (
            <div key={node.id} id={node.state === 'current' ? CURRENT_STEP_ID : undefined} className="absolute left-1/2" style={{ top: i * NODE_GAP, transform: `translateX(calc(-50% + ${node.dx}px))`, zIndex: isOpen ? 20 : 1 }}>
              {node.state === 'current' && (
                <span className="label animate-bob pointer-events-none absolute -top-11 left-1/2 z-10 -translate-x-1/2 rounded-xl border-2 border-line bg-card px-3 py-2 text-[13px]" style={{ color: color.fill }}>
                  Start
                  <span className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-line bg-card" />
                </span>
              )}
              {node.state === 'current' && <StepRing done={done} total={nodes.length} color={color.fill} />}
              <button
                onClick={() => onSelect(isOpen ? null : node.id)}
                aria-label={`${node.title}${node.state === 'locked' ? ' (locked)' : node.state === 'done' ? ' (completed)' : ''}`}
                aria-expanded={isOpen}
                className={cx('relative flex items-center justify-center rounded-[50%] transition-transform hover:scale-105 active:translate-y-2')}
                style={{ width: NODE_W, height: NODE_H, background: coloured ? `linear-gradient(160deg, ${color.to}, ${color.fill})` : 'var(--color-line)', boxShadow: coloured ? `0 8px 0 ${color.edge}, 0 14px 24px -10px ${color.fill}` : '0 8px 0 #c3cfe3', color: coloured ? '#fff' : '#A3B1C9' }}
              >
                {node.state === 'locked' ? (node.boss ? <Skull size={30} strokeWidth={2.4} /> : <Lock size={26} strokeWidth={3} />) : node.boss ? <Skull size={32} strokeWidth={2.4} /> : node.state === 'done' ? <Check size={32} strokeWidth={4} /> : <Star size={30} fill="currentColor" />}
              </button>
              {i === mascotAt && (
                <Mascot expression={unitDone ? 'happy' : nodes.some((n) => n.state === 'current') ? 'curious' : 'sleeping'} size={104} float={!unitDone} className={cx('pointer-events-none absolute top-1/2 hidden -translate-y-1/2 sm:block', node.dx <= 0 ? 'left-[150px]' : 'right-[150px]', !nodes.some((n) => n.state !== 'locked') && 'opacity-40 grayscale')} />
              )}
              {isOpen && <NodePopover node={node} color={color} onClose={() => onSelect(null)} />}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function Learn() {
  const { courseId } = useParams()
  const navigate = useNavigate()
  const { state } = useApp()

  const { patch } = useApp()
  // The language is saved on the account (profile.language). Older versions kept it in this
  // browser only, so that is read as a fallback for players who have not picked one since.
  const remembered = (() => {
    try {
      return localStorage.getItem(LAST_COURSE_KEY) ?? ''
    } catch {
      return ''
    }
  })()
  const fullCourse = courseById(courseId ?? '') ?? courseById(state.profile.language ?? '') ?? courseById(remembered) ?? COURSES[0]
  const course = courseFor(fullCourse, perksOf(state)?.earlyAccess ?? false)
  const current = nextStep(course, state.lessons)
  const [selected, setSelected] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    setSelected(null)
    if (state.profile.language !== course.id) patch({ profile: { ...state.profile, language: course.id } })
  }, [course.id, state.profile, patch])

  const pickLanguage = (id: LangId) => {
    setPicking(false)
    navigate(`/learn/${id}`)
  }

  const units = useMemo(() => course.units.map((unit) => ({ unit, nodes: buildNodes(course, unit, state.lessons, current) })), [course, state.lessons, current])

  return (
    <div>
      {isWinterSeason() && <Snowfall />}
      <CompactShortcuts course={course} onOpenLanguages={() => setPicking(true)} />
      <FeatureTiles course={course} />
      <SaverNotice />

      <QuestCheer />

      {needsCompiler(course.id) && !compilerConfigured && (
        <p className="mb-6 rounded-2xl border-2 border-gold bg-notice px-5 py-4 text-[15px] font-bold leading-relaxed text-body" role="note">{COMPILER_HELP} Until then you can read these lessons and answer the questions, but the coding exercises cannot be checked.</p>
      )}

      {units.map(({ unit, nodes }, i) => (
        <UnitSection key={unit.id} course={course} unit={unit} index={i} nodes={nodes} selected={selected} onSelect={setSelected} />
      ))}

      <JumpToStep step={current} />

      <LanguagePicker open={picking} current={course.id} onPick={pickLanguage} onClose={() => setPicking(false)} />

      {!current && (
        <div className="flex flex-col items-center rounded-2xl border-2 border-line p-8 text-center">
          <Mascot expression="victorious" size={130} />
          <p className="mt-3 text-xl font-bold text-ink">{course.name} complete!</p>
          <p className="mt-1 text-[15px] text-mute">Every lesson and boss in this course is done. Pick another language from the language box above.</p>
        </div>
      )}
    </div>
  )
}
