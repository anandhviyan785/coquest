import { notificationPermission } from './notify'
import { publicConfig } from './publicConfig'
import { vapidKeyBytes } from './pushKey'
import { supabase } from './supabase'

/**
 * Push reminders reach learners even when CoQuest is closed. They need cloud mode (a Supabase project
 * with supabase/push.sql and the push function), the public VAPID key, and a browser with push support.
 */
export const pushAvailable = (): boolean =>
  supabase !== null &&
  publicConfig.vapidPublicKey !== '' &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window

const workerRegistration = async (): Promise<ServiceWorkerRegistration> => {
  const existing = await navigator.serviceWorker.getRegistration()
  if (!existing) await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

const localTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/**
 * Subscribes this browser to push reminders for the signed-in learner (or refreshes the saved
 * subscription, e.g. after moving time zone). Returns false when push is not possible here.
 */
export const enablePush = async (): Promise<boolean> => {
  if (!pushAvailable() || !supabase || notificationPermission() !== 'granted') return false
  const registration = await workerRegistration()
  const subscription = (await registration.pushManager.getSubscription())
    ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKeyBytes(publicConfig.vapidPublicKey) }))
  const keys = subscription.toJSON().keys
  if (!keys?.p256dh || !keys.auth) throw new Error('The browser did not return push keys.')
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: subscription.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_tz: localTimeZone() })
  if (error) throw new Error(`Could not save push reminders: ${error.message}`)
  return true
}

/** Stops push reminders on this browser and forgets the subscription on the server. */
export const disablePush = async (): Promise<void> => {
  if (!pushAvailable() || !supabase) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  const { error } = await supabase.rpc('remove_push_subscription', { p_endpoint: subscription.endpoint })
  if (error) console.error('Could not remove the push subscription', error.message)
  await subscription.unsubscribe()
}
