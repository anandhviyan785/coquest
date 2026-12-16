import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { dayKey } from './dates'
import { PERKS, activatePlan } from './plans'
import { LICENCE_MESSAGE, checkLicence, cleanKey } from './polar'

/** Checks a licence key with Polar and, if it is good, switches the plan on. Returns an error message or null. */
export function useActivatePlan(): (key: string) => Promise<string | null> {
  const { state, update, notify } = useApp()
  const owned = state.planGems
  return useCallback(async (key: string) => {
    const result = await checkLicence(key)
    if (!result.ok) return LICENCE_MESSAGE[result.reason]
    const firstGems = !owned.includes(result.tier)
    update((s) => activatePlan(s, result.tier, cleanKey(key), dayKey()))
    const perks = PERKS[result.tier]
    notify({ kind: 'achievement', title: `Welcome to CoQuest ${perks.name}`, body: firstGems ? `${perks.welcomeGems.toLocaleString()} gems added. Your perks are on.` : 'Your perks are on.' })
    return null
  }, [owned, update, notify])
}

export type ClaimStatus = { kind: 'idle' } | { kind: 'working' } | { kind: 'done' } | { kind: 'failed'; message: string }

const RETRY_MS = 3000
const MAX_TRIES = 15

const CLAIM_MESSAGE: Record<string, string> = {
  pending: 'Polar is still confirming your payment. Your licence key will also arrive by e-mail; paste it below.',
  unpaid: 'That checkout was not paid, so no plan was switched on.',
  not_found: 'We could not find that checkout. Paste the licence key from your Polar e-mail below.',
  not_configured: 'Automatic activation is not set up yet. Paste the licence key from your Polar e-mail below.',
  invalid: 'That checkout link is incomplete. Paste the licence key from your Polar e-mail below.',
}
const FALLBACK = 'Could not reach Polar. Paste the licence key from your Polar e-mail below.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Asks /api/claim for the key, retrying while Polar finishes the payment. */
async function fetchClaimedKey(checkoutId: string): Promise<{ key: string } | { error: string }> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    try {
      const res = await fetch(`/api/claim?checkout_id=${encodeURIComponent(checkoutId)}`)
      const body = (await res.json()) as { success: boolean; data: { key: string } | null; error: string | null }
      if (body.success && body.data) return { key: body.data.key }
      if (body.error !== 'pending') return { error: body.error ?? 'upstream' }
    } catch (err) {
      console.error('Could not claim the CoQuest plan', err)
      return { error: 'upstream' }
    }
    await wait(RETRY_MS)
  }
  return { error: 'pending' }
}

/**
 * When Polar sends a buyer back to /plans?checkout_id=…, finds their licence key and switches the
 * plan on by itself. The checkout id is then removed from the address.
 */
export function useCheckoutClaim(): ClaimStatus {
  const { search, pathname } = useLocation()
  const navigate = useNavigate()
  const activate = useActivatePlan()
  const checkoutId = new URLSearchParams(search).get('checkout_id')
  const [status, setStatus] = useState<ClaimStatus>({ kind: 'idle' })
  const started = useRef<string | null>(null)

  useEffect(() => {
    if (!checkoutId || started.current === checkoutId) return
    started.current = checkoutId
    setStatus({ kind: 'working' })
    void (async () => {
      const claimed = await fetchClaimedKey(checkoutId)
      const error = 'key' in claimed ? await activate(claimed.key) : CLAIM_MESSAGE[claimed.error] ?? FALLBACK
      setStatus(error ? { kind: 'failed', message: error } : { kind: 'done' })
      navigate(pathname, { replace: true })
    })()
  }, [checkoutId, activate, navigate, pathname])

  return status
}
