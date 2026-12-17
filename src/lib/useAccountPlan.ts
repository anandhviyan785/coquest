import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { dayKey } from './dates'
import { PERKS, applyAccountPlan } from './plans'
import { PLAN_ERROR_MESSAGE, fetchAccountPlan, requestCheckout } from './planApi'
import type { PlanLookup } from './planApi'
import { supabase } from './supabase'
import type { PlanTier } from './types'

/** The signed-in account's session token, sent so the server knows whose plan to look up. */
const sessionToken = async (): Promise<string | null> => {
  if (!supabase) return null
  const { data, error } = await supabase.auth.getSession()
  if (error) console.warn('Could not read the CoQuest session', error)
  return data.session?.access_token ?? null
}

/** Asks the server which plan this account pays for and applies it, with a message when it changes. */
export function useRefreshPlan(): () => Promise<PlanLookup> {
  const { state, update, notify } = useApp()
  const latest = useRef(state)
  useEffect(() => { latest.current = state }, [state])

  return useCallback(async () => {
    const result = await fetchAccountPlan(await sessionToken())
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
  }, [update, notify])
}

/** Opens Polar checkout for this account. `busy` is the plan being opened, if any. */
export function useStartCheckout(): { start: (tier: PlanTier) => Promise<void>; busy: PlanTier | null } {
  const { notify } = useApp()
  const [busy, setBusy] = useState<PlanTier | null>(null)
  const start = useCallback(async (tier: PlanTier) => {
    setBusy(tier)
    const result = await requestCheckout(tier, await sessionToken())
    if (result.ok) {
      window.location.assign(result.url)
      return
    }
    setBusy(null)
    notify({ kind: 'error', title: 'Could not open checkout', body: PLAN_ERROR_MESSAGE[result.reason] })
  }, [notify])
  return { start, busy }
}

export type ClaimStatus = { kind: 'idle' } | { kind: 'working' } | { kind: 'done' } | { kind: 'failed'; message: string }

const RETRY_MS = 3000
const MAX_TRIES = 15
const STILL_PENDING = 'Polar is still confirming your payment. Your plan will switch on by itself in a few minutes.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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
