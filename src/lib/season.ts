const DECEMBER = 11
const JANUARY = 0
/** The decorations come down after Twelfth Night. */
const LAST_JANUARY_DAY = 6

/** True from 1 December to 6 January, when the path gets its snow. */
export const isWinterSeason = (date: Date = new Date()): boolean =>
  date.getMonth() === DECEMBER || (date.getMonth() === JANUARY && date.getDate() <= LAST_JANUARY_DAY)
