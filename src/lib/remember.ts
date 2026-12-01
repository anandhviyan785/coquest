/**
 * Remembering returning players between visits.
 *
 * Sign-ins are already kept in local storage (pyquest:v1:session, or Supabase's own key in cloud
 * mode). This module adds two things: a flag that this browser has signed in before, so a signed-out
 * returning player is sent to the log-in form instead of the sign-up pitch, and a request that the
 * browser keeps this site's storage instead of clearing it when space runs low.
 */

// Keeps the app's original storage prefix so existing browsers stay recognised.
const RETURNING_KEY = 'pyquest:v1:returning'

export const wasHereBefore = (): boolean => {
  try {
    return localStorage.getItem(RETURNING_KEY) === '1'
  } catch {
    return false
  }
}

export const rememberVisit = (): void => {
  try {
    localStorage.setItem(RETURNING_KEY, '1')
  } catch (err) {
    console.error('Could not remember this visit', err)
  }
}

/** The part of the browser's StorageManager this needs. */
export interface PersistApi { persisted: () => Promise<boolean>; persist: () => Promise<boolean> }

/**
 * Asks the browser to keep this site's storage (accounts and progress) instead of evicting it under
 * storage pressure. Resolves to true when storage is persistent. Browsers may decide silently.
 */
export const keepStorage = async (api: PersistApi | undefined = globalThis.navigator?.storage): Promise<boolean> => {
  if (!api?.persist || !api.persisted) return false
  try {
    return (await api.persisted()) || (await api.persist())
  } catch (err) {
    console.error('Could not ask the browser to keep saved progress', err)
    return false
  }
}
