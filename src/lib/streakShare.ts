import { addDays, dayKey } from './dates.ts'
import { STREAK_REWARDS } from './gamification.ts'

/** How many days the week strip on the streak screen shows. */
export const WEEK_LENGTH = 7

const WEEKDAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const

export interface WeekDay { key: string; label: string; lit: boolean; today: boolean }

/** True when an activity now would be the first of the day, so it moves the streak on. */
export const extendsStreakToday = (lastActive: string | null, today: string = dayKey()): boolean => lastActive !== today

/** The streak screen starts on day 2: a 1-day "streak" is just the first day. */
export const MIN_CELEBRATED_STREAK = 2

/**
 * From day 2 on, the first lesson finished each day shows the streak screen, however long the streak.
 * Once a day only, so a puzzle or a second lesson does not show it again.
 */
export const shouldCelebrateStreak = (streak: number, lastCelebrated: string | null, today: string = dayKey()): boolean =>
  streak >= MIN_CELEBRATED_STREAK && lastCelebrated !== today

const CELEBRATED_KEY = 'pyquest:v1:streak-celebrated'

/** The day the streak screen last showed, or null. */
export const lastStreakCelebration = (): string | null => {
  try {
    return localStorage.getItem(CELEBRATED_KEY)
  } catch {
    return null
  }
}

export const markStreakCelebrated = (day: string = dayKey()): void => {
  try {
    localStorage.setItem(CELEBRATED_KEY, day)
  } catch (err) {
    console.error('Could not remember the streak celebration', err)
  }
}

/** The last seven days ending today, lit for each day inside the current streak. */
export const streakWeek = (streak: number, today: string = dayKey()): WeekDay[] =>
  Array.from({ length: WEEK_LENGTH }, (_, i) => {
    const back = WEEK_LENGTH - 1 - i
    const key = addDays(today, -back)
    const weekday = new Date(`${key}T12:00:00`).getDay()
    return { key, label: WEEKDAY[weekday], lit: back < streak, today: back === 0 }
  })

/** The next streak milestone with a reward, or null once every milestone is behind the player. */
export const nextMilestone = (streak: number): { days: number; left: number } | null => {
  const next = STREAK_REWARDS.find((r) => r.days > streak)
  return next ? { days: next.days, left: next.days - streak } : null
}

/** A short cheer for the streak screen. Milestone days get their own line. */
export const streakCheer = (streak: number): string => {
  if (streak <= 1) return 'Day one! Every legend starts somewhere.'
  if (streak === 7) return 'One whole week! You earned a chest.'
  if (streak === 30) return 'A full month! That is real dedication.'
  if (streak === 100) return '100 days! You are a coding legend.'
  if (streak % 7 === 0) return `${streak / 7} weeks in a row. Unstoppable!`
  if (streak < 7) return 'You are heating up. Keep it going!'
  return 'You are on fire! Come back tomorrow.'
}

/** The file name used when the streak card is downloaded or shared. */
export const shareFileName = (streak: number): string => `coquest-${streak}-day-streak.png`
