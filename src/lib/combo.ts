/**
 * The combo: right answers on the first try, in a row. It carries on from one lesson to the next until a
 * miss or until the tab is closed, because a single lesson only has a few questions.
 */
const KEY = 'pyquest:v1:combo'
/** The counter over the progress bar appears from here. */
const SHOW_FROM = 2
/** Every fifth answer in a row gets the full-screen lightning moment. */
const BIG_EVERY = 5

export const showsCombo = (run: number): boolean => run >= SHOW_FROM
export const isBigCombo = (run: number): boolean => run > 0 && run % BIG_EVERY === 0
/** The bar turns gold once the first big combo is reached. */
export const isOnFire = (run: number): boolean => run >= BIG_EVERY

export const readCombo = (): number => {
  try {
    const saved = Number(sessionStorage.getItem(KEY))
    return Number.isInteger(saved) && saved > 0 ? saved : 0
  } catch {
    return 0
  }
}

export const saveCombo = (run: number): void => {
  try {
    sessionStorage.setItem(KEY, String(run))
  } catch (err) {
    console.error('Could not save the combo', err)
  }
}
