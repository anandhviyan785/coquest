import { useEffect } from 'react'
import { useApp } from '../state/AppContext'
import { dayKey } from './dates'
import { applyWeeklyPerks, needsRecheck } from './plans'
import { useRefreshPlan } from './useAccountPlan'

/**
 * Keeps a Pro or Max plan current: gives the weekly perks when a new week starts, and asks the server once
 * a day whether the account's subscription is still running. A cancelled or refunded subscription ends the
 * plan; when the check cannot be made the perks carry on for up to a week (see GRACE_MS).
 */
export function usePlanSync(): void {
  const { status, cloud, userId, state, update } = useApp()
  const refresh = useRefreshPlan()
  const tier = state.plan?.tier ?? null
  const today = dayKey()

  useEffect(() => {
    if (status !== 'ready' || !tier) return
    update((s) => applyWeeklyPerks(s, today))
  }, [status, tier, today, update])

  const due = tier !== null && needsRecheck(state)
  useEffect(() => {
    if (status !== 'ready' || !cloud || !userId || !due) return
    void refresh()
  }, [status, cloud, userId, due, refresh])
}
