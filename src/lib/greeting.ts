/**
 * How QUEST talks to the learner by name: the username rule, putting the name into a line,
 * the welcome-back greeting, and a per-tab flag that says "ask my name after this log-in".
 */

/** The same rule as sign-up and the cloud profile: 3–20 letters, numbers or underscores. */
export const USERNAME_RULE = /^[A-Za-z0-9_]{3,20}$/
const USERNAME_LENGTH = /^.{3,20}$/

/** Why a username cannot be used, or null when it is fine. */
export const usernameProblem = (input: string): string | null => {
  const name = input.trim()
  if (name === '') return 'Please type a name for QUEST to call you.'
  if (!USERNAME_LENGTH.test(name)) return 'Use 3–20 letters, numbers or underscores.'
  if (!USERNAME_RULE.test(name)) return 'Use only letters, numbers or underscores.'
  return null
}

/** Puts the name just before a line's closing punctuation: "Nice!" becomes "Nice, ada!". */
export const withName = (line: string, name: string | null | undefined): string => {
  const who = name?.trim() ?? ''
  if (who === '') return line
  const match = /^(.*?)([!?.]+)$/.exec(line)
  return match ? `${match[1]}, ${who}${match[2]}` : `${line}, ${who}`
}

/** Starts a notification's message with the learner's name: "ada, just 20 XP to go today." */
export const addressed = <M extends { title: string; body: string }>(message: M, name: string | null | undefined): M => {
  const who = name?.trim() ?? ''
  if (who === '') return message
  const [first = '', second = ''] = message.body
  // Lower the first letter only for ordinary words, never for names in capitals such as QUEST.
  const lower = first !== first.toLowerCase() && second === second.toLowerCase() ? first.toLowerCase() : first
  return { ...message, body: `${who}, ${lower}${message.body.slice(1)}` }
}

const OPENINGS =['Welcome back', 'Hey there', 'Great to see you', 'You are back']

/** QUEST's hello after a log-in; a running streak gets a mention. `seed` varies the opening by day. */
export const welcomeBack = (name: string, streak: number, seed: number): string => {
  const hello = withName(`${OPENINGS[Math.abs(seed) % OPENINGS.length]}!`, name)
  return streak > 0 ? `${hello} Your ${streak}-day streak is waiting for you.` : `${hello} Ready to learn something new?`
}

const KEY = 'pyquest:v1:greet-login'

const sessionStore = (): Storage | undefined => {
  try {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage
  } catch {
    return undefined // Storage can be blocked by browser privacy settings.
  }
}

/** True when this tab has just logged in and QUEST has not asked for a name yet. */
export const loginGreetingPending = (store: Storage | undefined = sessionStore()): boolean => {
  try {
    return store?.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** Called on every log-in, so the name question appears once the greetings are done. */
export const markLoginGreeting = (store: Storage | undefined = sessionStore()): void => {
  try {
    store?.setItem(KEY, '1')
  } catch {
    // Without storage the question simply is not asked again after a reload.
  }
}

export const clearLoginGreeting = (store: Storage | undefined = sessionStore()): void => {
  try {
    store?.removeItem(KEY)
  } catch {
    // Nothing to clear when storage is blocked.
  }
}
