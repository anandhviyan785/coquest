import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { dayKey } from './dates'
import { PERKS, applyAccountPlan } from './plans'
import { PLAN_ERROR_MESSAGE, fetchAccountPlan, requestCheckout } from './planApi'
import type { PlanIdentity, PlanLookup } from './planApi'
import { emailOf } from './localAuth'
import { openEmbeddedCheckout } from './embedCheckout'
import { supabase } from './supabase'
import type { PlanTier } from './types'

/**
 * Who is asking, so the server knows whose plan to look up: the local account's id and email, or the
 * Supabase session (verified by the server) when accounts live on a server.
 */
export const identityOf = async (userId: string | null): Promise<PlanIdentity> => {
  if (!supabase) return { accountId: userId, email: userId ? emailOf(userId) ?? null : null, token: null }
  const { data, error } = await supabase.auth.getSession()
  if (error) console.warn('Could not read the CoQuest session', error)
  const session = data.session
  return { accountId: session?.user.id ?? null, email: session?.user.email ?? null, token: session?.access_token ?? null }
}

/** Asks the server which plan this account pays for and applies it, with a message when it changes. */
export function useRefreshPlan(): () => Promise<PlanLookup> {
  const { state, userId, update, notify } = useApp()
  const latest = useRef(state)
  useEffect(() => { latest.current = state }, [state])

  return useCallback(async () => {
    const result = await fetchAccountPlan(await identityOf(userId))
    if (!result.ok) return result
    const before = latest.current.plan?.tier ?? null
    const firstGems = result.tier !== null && !latest.current.planGems.includes(result.tier)
    update((s) => applyAccountPlan(s, result.tier, dayKey()))
    if (result.tier && result.tier !== before) {
      const perks = PERKS[result.tier]
      notify({ kind: 'achievement', title: `Welcome to CoQuest ${perks.name}`, body: firstGems ? `${perks.welcomeGems.toLocaleString()} gems added. Your perks are on.` : 'Your perks are on.' })
    } else if (!result.tier && before) {
      notify({ kind: 'info', title: 'Your CoQuest plan has ended', body: 'Subscribe again any time from the Plans page.' })
    }
    return result
  }, [userId, update, notify])
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Time for a last save (see `beforeLeave`) to reach browser storage before the page is left for Polar. */
const SAVE_BEFORE_LEAVING_MS = 300

/** Leaves CoQuest for Polar's own checkout page, after a last save (`beforeLeave`) has reached storage. */
const leaveForPolar = async (url: string, beforeLeave?: () => void) => {
  if (beforeLeave) {
    beforeLeave()
    await wait(SAVE_BEFORE_LEAVING_MS)
  }
  window.location.assign(url)
}

/**
 * Opens Polar checkout for this account as a pop-up over CoQuest; if the pop-up cannot load, opens Polar's
 * page instead. `busy` is the plan being bought, if any. `beforeLeave` runs once the buyer has paid (or just
 * before the page is left), so a flow in progress (the welcome flow) is saved and not repeated.
 * After paying, the buyer lands on /plans?checkout_id=…, where useCheckoutReturn switches the plan on.
 */
export function useStartCheckout(): { start: (tier: PlanTier, beforeLeave?: () => void) => Promise<void>; busy: PlanTier | null } {
  const { userId, notify } = useApp()
  const navigate = useNavigate()
  const refresh = useRefreshPlan()
  const [busy, setBusy] = useState<PlanTier | null>(null)
  const start = useCallback(async (tier: PlanTier, beforeLeave?: () => void) => {
    setBusy(tier)
    const result = await requestCheckout(tier, await identityOf(userId))
    if (!result.ok) {
      setBusy(null)
      notify({ kind: 'error', title: 'Could not open checkout', body: PLAN_ERROR_MESSAGE[result.reason] })
      // The account already subscribes: bring its plan up to date so the page stops offering a purchase.
      if (result.reason === 'subscribed') void refresh()
      return
    }
    const outcome = await openEmbeddedCheckout(result.url)
    if (outcome.kind === 'unavailable') return leaveForPolar(result.url, beforeLeave)
    setBusy(null)
    if (outcome.kind === 'paid') {
      beforeLeave?.()
      navigate(outcome.returnPath)
    }
  }, [userId, notify, navigate, refresh])
  return { start, busy }
}

export type ClaimStatus = { kind: 'idle' } | { kind: 'working' } | { kind: 'done' } | { kind: 'failed'; message: string }

const RETRY_MS = 3000
const MAX_TRIES = 15
const STILL_PENDING = 'Polar is still confirming your payment. Your plan will switch on by itself in a few minutes.'

/**
 * When Polar sends a buyer back to /plans?checkout_id=…, asks the server for the account's plan until the
 * new subscription shows up (Polar can take a few seconds), then removes the checkout id from the address.
 */
export function useCheckoutReturn(): ClaimStatus {
  const { search, pathname } = useLocation()
  const navigate = useNavigate()
  const refresh = useRefreshPlan()
  const checkoutId = new URLSearchParams(search).get('checkout_id')
  const [status, setStatus] = useState<ClaimStatus>({ kind: 'idle' })
  const started = useRef<string | null>(null)

  useEffect(() => {
    if (!checkoutId || started.current === checkoutId) return
    started.current = checkoutId
    setStatus({ kind: 'working' })
    void (async () => {
      let message = STILL_PENDING
      for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
        const result = await refresh()
        if (result.ok && result.tier) {
          message = ''
          break
        }
        if (!result.ok && result.reason !== 'network') {
          message = PLAN_ERROR_MESSAGE[result.reason]
          break
        }
        await wait(RETRY_MS)
      }
      setStatus(message ? { kind: 'failed', message } : { kind: 'done' })
      navigate(pathname, { replace: true })
    })()
  }, [checkoutId, refresh, navigate, pathname])

  return status
}
