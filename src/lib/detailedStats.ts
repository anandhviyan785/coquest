/**
 * Detailed stats for CoQuest Max: accuracy and progress for every unit the learner has started,
 * the weakest units to review next, and a breakdown of how they earned their XP.
 * Pure functions only, so scripts/test-plans.ts can run them in Node.
 */
import { COURSES } from '../content/index.ts'
import type { HistoryKind, LangId, UserState } from './types.ts'

export interface UnitStat {
  courseId: LangId
  course: string
  unit: string
  done: number
  total: number
  /** Average best accuracy of the finished lessons, or null when none are finished. */
  accuracy: number | null
  perfect: number
}

const FOCUS_LIMIT = 3
/** Below this average accuracy a unit is worth reviewing. */
export const FOCUS_BELOW = 85

export const unitStats = (s: UserState): UnitStat[] =>
  COURSES.flatMap((course) =>
    course.units.map((unit) => {
      const steps = [...unit.lessons.map((l) => l.id), ...(unit.boss ? [unit.boss.id] : [])]
      const results = steps.map((id) => s.lessons[id]).filter((r) => r !== undefined)
      const accuracy = results.length ? Math.round(results.reduce((n, r) => n + r.accuracy, 0) / results.length) : null
      return { courseId: course.id, course: course.name, unit: unit.title, done: results.length, total: steps.length, accuracy, perfect: results.filter((r) => r.perfect).length }
    }),
  ).filter((u) => u.done > 0)

/** The started units with the lowest accuracy, weakest first. */
export const focusUnits = (stats: readonly UnitStat[]): UnitStat[] =>
  stats.filter((u) => u.accuracy !== null && u.accuracy < FOCUS_BELOW).sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0)).slice(0, FOCUS_LIMIT)

/** XP earned per kind of activity, from the recent history the app keeps. */
export const xpBySource = (s: UserState): { kind: HistoryKind; xp: number; count: number }[] => {
  const acc = s.history.reduce<Partial<Record<HistoryKind, { xp: number; count: number }>>>((m, h) => {
    const prev = m[h.kind] ?? { xp: 0, count: 0 }
    return { ...m, [h.kind]: { xp: prev.xp + h.xp, count: prev.count + 1 } }
  }, {})
  return (Object.entries(acc) as [HistoryKind, { xp: number; count: number }][])
    .map(([kind, v]) => ({ kind, ...v }))
    .filter((r) => r.xp > 0)
    .sort((a, b) => b.xp - a.xp)
}

/** The learner's best day so far by XP. */
export const bestDay = (s: UserState): { day: string; xp: number } | null =>
  Object.entries(s.days).reduce<{ day: string; xp: number } | null>((best, [day, d]) => (d.xp > (best?.xp ?? 0) ? { day, xp: d.xp } : best), null)
