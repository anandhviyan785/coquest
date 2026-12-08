import { useEffect } from 'react'
import { useApp } from '../state/AppContext'
import { disablePush, enablePush, pushAvailable } from './push'

/**
 * Keeps push reminders in step with the learner's "Practice reminders" setting: subscribes this browser
 * when reminders are on and notifications are allowed (also refreshing the time zone), and unsubscribes
 * when they are turned off. Does nothing in local mode or without push support.
 */
export function usePushSync(): void {
  const { status, state, userId } = useApp()
  const wanted = state.profile.reminders

  useEffect(() => {
    if (status !== 'ready' || !userId || !pushAvailable()) return
    const sync = wanted ? enablePush() : disablePush()
    sync.catch((err: unknown) => console.error('Push reminders could not be updated', err))
  }, [status, userId, wanted])
}
