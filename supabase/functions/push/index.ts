// CoQuest push reminders — Supabase Edge Function, run every hour by pg_cron (see supabase/push.sql).
// Sends each learner their morning, evening or late reminder at their own local time, through the
// browser's push service, so it arrives even when CoQuest is closed.
//
//   npx web-push generate-vapid-keys        (once; the public key also goes in VITE_VAPID_PUBLIC_KEY)
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com CRON_SECRET=...
//   supabase functions deploy push --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { constantTimeEqual } from '../_shared/reminderEmail.ts'
import { pushReminder, type PushKind } from '../_shared/reminderCopy.ts'

/** Pushes per run; anyone left over is picked up by the next hourly run only if still in their hour, so keep it generous. */
const MAX_PER_RUN = 2000
/** How long the push service keeps trying to deliver a reminder to a phone that is offline. */
const TTL_SECONDS = 3 * 60 * 60
/** The push service says the subscription is gone: the learner blocked notifications or uninstalled. */
const GONE = new Set([404, 410])

const env = (name: string): string => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Missing secret ${name}`)
  return value
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

interface Candidate { endpoint: string; p256dh: string; auth: string; kind: PushKind; local_day: string; streak: number; xp_left: number }

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  let secret: string
  try {
    secret = env('CRON_SECRET')
    webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
  } catch (err) {
    console.error('push:', (err as Error).message)
    return json({ error: 'Not configured' }, 503)
  }
  // Only the scheduler, which holds CRON_SECRET, may trigger a send.
  if (!constantTimeEqual(req.headers.get('Authorization') ?? '', `Bearer ${secret}`)) return json({ error: 'Unauthorized' }, 401)

  try {
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
    const { data, error } = await admin.rpc('push_candidates', { p_limit: MAX_PER_RUN })
    if (error) throw new Error(`Could not list learners: ${error.message}`)
    const candidates = (data ?? []) as Candidate[]

    let sent = 0
    let removed = 0
    let failed = 0
    for (const c of candidates) {
      const message = pushReminder(c.kind, { left: c.xp_left, streak: c.streak }, c.local_day)
      try {
        await webpush.sendNotification({ endpoint: c.endpoint, keys: { p256dh: c.p256dh, auth: c.auth } }, JSON.stringify(message), { TTL: TTL_SECONDS })
        const { error: markError } = await admin.from('push_subscriptions').update({ last_push_kind: c.kind, last_push_day: c.local_day }).eq('endpoint', c.endpoint)
        if (markError) console.error('push: sent but not recorded', markError.message)
        sent += 1
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status && GONE.has(status)) {
          const { error: deleteError } = await admin.from('push_subscriptions').delete().eq('endpoint', c.endpoint)
          if (deleteError) console.error('push: could not remove an expired subscription', deleteError.message)
          removed += 1
        } else {
          // Never log the endpoint: it identifies the learner's browser.
          console.error('push: send failed', status ?? '', (err as Error).message)
          failed += 1
        }
      }
    }
    return json({ sent, removed, failed })
  } catch (err) {
    console.error('push:', (err as Error).message)
    return json({ error: 'Push run failed' }, 500)
  }
})
