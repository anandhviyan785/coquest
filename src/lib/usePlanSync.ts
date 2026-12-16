import { useEffect } from 'react'
import { useApp } from '../state/AppContext'
import { dayKey } from './dates'
import { applyWeeklyPerks, confirmPlan, endPlan, needsRecheck } from './plans'
import { checkLicence } from './polar'

/**
 * Keeps a Pro or Max plan current: gives the weekly perks when a new week starts, and asks Polar once a
 * day whether the subscription is still active. A cancelled or refunded subscription ends the plan; when
 * Polar cannot be reached the perks carry on for up to a week (see GRACE_MS).
 */
export function usePlanSync(): void {
  const { status, state, update, notify } = useApp()
  const key = state.plan?.key ?? null
  const today = dayKey()

  useEffect(() => {
    if (status !== 'ready' || !key) return
    update((s) => applyWeeklyPerks(s, today))
  }, [status, key, today, update])

  useEffect(() => {
    if (status !== 'ready' || !key || !needsRecheck(state)) return
    let live = true
    void checkLicence(key).then((result) => {
      if (!live) return
      if (result.ok) {
        update((s) => (s.plan?.key === key ? confirmPlan(s, result.tier, dayKey()) : s))
      } else if (result.reason === 'ended' || result.reason === 'invalid' || result.reason === 'unknown_plan') {
        update((s) => (s.plan?.key === key ? endPlan(s) : s))
        notify({ kind: 'info', title: 'Your CoQuest plan has ended', body: 'Subscribe again any time from the Plans page.' })
      }
    })
    return () => { live = false }
  }, [status, key]) // eslint-disable-line react-hooks/exhaustive-deps
}
