const DECEMBER = 11
/** The decorations come down on 26 December. */
const LAST_DAY = 25

/** True from 1 to 25 December, when the app gets its snow. */
export const isWinterSeason = (date: Date = new Date()): boolean =>
  date.getMonth() === DECEMBER && date.getDate() <= LAST_DAY
