/**
 * Notification wording. QUEST is a confident, upbeat coach: it cheers, believes in the learner and
 * makes coming back feel like a win. It never guilt-trips. scripts/test-reminder-copy.ts checks the tone.
 */

export interface Reminder { title: string; body: string }

interface Context { left: number; streak: number }

type Template = (c: Context) => Reminder

/** Morning nudges, before the daily goal is met. */
const MORNING: Template[] = [
  ({ left }) => ({ title: 'Good morning, coder!', body: `Today's goal is ${left} XP. One quick lesson gets you rolling.` }),
  ({ left }) => ({ title: 'New day, new code', body: `Your brain is fresh. Grab ${left} XP before the day gets busy.` }),
  () => ({ title: 'Rise and code', body: 'A five-minute lesson is the best way to start the day. Ready?' }),
  ({ left }) => ({ title: 'Today is a great day to learn', body: `${left} XP and today's goal is done. QUEST is ready when you are.` }),
  () => ({ title: 'Your next skill is waiting', body: 'One small lesson today, one big step forward. Let\'s go!' }),
]

const STREAK_MORNING: Template[] = [
  ({ streak }) => ({ title: `Good morning! ${streak} days and counting`, body: `Let's make it ${streak + 1} today. One lesson does it.` }),
  ({ streak }) => ({ title: `Your ${streak}-day streak says hi 🔥`, body: 'Keep the fire going with a quick lesson this morning.' }),
  ({ streak, left }) => ({ title: `${streak} days of coding. Keep rolling!`, body: `${left} XP today and the streak grows again.` }),
  ({ streak }) => ({ title: `Rise and code, ${streak}-day champion`, body: 'You have built a real habit. Today adds another day.' }),
]

/** Evening nudges when the daily goal is still open. */
const NUDGES: Template[] = [
  ({ left }) => ({ title: 'Ready for a quick win?', body: `${left} XP and today's goal is yours. You've got this!` }),
  ({ left }) => ({ title: 'Your next skill is one tap away', body: `${left} XP to go. Five focused minutes, real progress.` }),
  ({ left }) => ({ title: 'QUEST saved you a seat', body: `A fresh lesson is ready. ${left} XP and you're done for today.` }),
  ({ left }) => ({ title: 'Coders practise. You are a coder.', body: `${left} XP today keeps your skills sharp. Let's go!` }),
  ({ left }) => ({ title: 'Small steps, big skills', body: `Just ${left} XP to today's goal. Every line of code counts.` }),
  ({ left }) => ({ title: 'Start a streak today', body: `Finish ${left} XP today and tomorrow is day 2 of something great.` }),
]

/** Evening nudges for a learner with a running streak. */
const STREAK_NUDGES: Template[] = [
  ({ streak, left }) => ({ title: `${streak} days strong 🔥`, body: `Keep the fire going: ${left} XP and today counts too.` }),
  ({ streak }) => ({ title: `You're on a ${streak}-day roll`, body: `One quick lesson makes it ${streak + 1}. You've got this!` }),
  ({ streak, left }) => ({ title: `${streak}-day streak, still climbing`, body: `${left} XP today and the streak keeps growing.` }),
  ({ streak }) => ({ title: `Champions show up. ${streak} days and counting.`, body: 'A short lesson today adds another day. Let\'s do it!' }),
  ({ streak, left }) => ({ title: 'QUEST believes in you', body: `${streak} days in a row proves it. ${left} XP to make it ${streak + 1}.` }),
]

/** Late reminder for a learner with a streak and the goal still open. Urgent, but upbeat. */
const LAST_CHANCE: Template[] = [
  ({ streak }) => ({ title: `Your ${streak}-day streak needs you tonight`, body: 'One quick lesson keeps it going. There is still time!' }),
  ({ streak }) => ({ title: `${streak} days strong. Finish strong!`, body: 'A three-minute lesson before midnight keeps the streak alive.' }),
  ({ streak }) => ({ title: 'Still time for a quick lesson!', body: `Keep your ${streak}-day streak going. QUEST is ready when you are.` }),
]

const pick = (list: Template[], c: Context, seed: number): Reminder => list[Math.abs(seed) % list.length](c)

/** Each picker depends on the day, so the wording changes daily but stays stable within a day. */
export const morningReminder = (c: Context, seed: number): Reminder =>
  c.streak > 0 ? pick(STREAK_MORNING, c, seed) : pick(MORNING, c, seed)

export const eveningReminder = (c: Context, seed: number): Reminder =>
  c.streak > 0 ? pick(STREAK_NUDGES, c, seed) : pick(NUDGES, c, seed)

export const lastChanceReminder = (c: Context, seed: number): Reminder => pick(LAST_CHANCE, c, seed)

const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365]
/** After a year, every hundredth day is a milestone too, for as long as the streak lasts. */
const LATE_MILESTONE_EVERY = 100

const isMilestone = (streak: number): boolean =>
  MILESTONES.includes(streak) || (streak > MILESTONES[MILESTONES.length - 1] && streak % LATE_MILESTONE_EVERY === 0)

/** A celebration for reaching a streak milestone, or null when today is not one. */
export const streakMilestone = (streak: number): Reminder | null => {
  if (!isMilestone(streak)) return null
  if (streak >= 365) return { title: `${streak}-day streak! 🏆`, body: 'You are a coding legend. QUEST is so proud of you!' }
  if (streak >= 30) return { title: `${streak}-day streak! 🔥`, body: 'Coding is part of who you are now. Unstoppable!' }
  return { title: `${streak}-day streak! 🔥`, body: 'You are on fire. QUEST is so proud of you!' }
}

const GOAL_STREAK: Template[] = [
  ({ streak }) => ({ title: `Goal crushed! ${streak} days in a row`, body: 'You showed up and did the work. See you tomorrow, champion!' }),
  ({ streak }) => ({ title: `${streak}-day streak secured 🔥`, body: 'Today counts. Rest up, you earned it.' }),
  ({ streak }) => ({ title: `That's ${streak} days straight!`, body: 'Real coders are built like this, one day at a time.' }),
]

const GOAL_FIRST: Template[] = [
  () => ({ title: 'Daily goal complete!', body: 'Great work today. Come back tomorrow to start a streak!' }),
  () => ({ title: 'You did it!', body: 'Goal done. Come back tomorrow and it becomes a 2-day streak.' }),
]

/** Cheer shown when the learner reaches their daily goal. */
export const goalReached = (streak: number, seed = 0): Reminder =>
  streak > 1 ? pick(GOAL_STREAK, { left: 0, streak }, seed) : pick(GOAL_FIRST, { left: 0, streak }, seed)

/** A number that changes each day, so the wording rotates daily but stays the same within a day. */
export const daySeed = (day: string): number => Number(day.replace(/\D/g, '')) || 0

/** The reminder times a push can be sent at, in the learner's own time zone. */
export type PushKind = 'morning' | 'evening' | 'last-chance'

export interface PushMessage extends Reminder { url: string }

/** Where tapping a reminder takes the learner. */
const PUSH_URL = '/learn'

/** The push sent at a reminder time. Without a streak, the late reminder is a friendly evening nudge instead. */
export const pushReminder = (kind: PushKind, c: Context, day: string): PushMessage => {
  const seed = daySeed(day)
  const message = kind === 'morning'
    ? morningReminder(c, seed)
    : kind === 'last-chance' && c.streak > 0
      ? lastChanceReminder(c, seed)
      : eveningReminder(c, seed)
  return { ...message, url: PUSH_URL }
}
