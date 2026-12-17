import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PlanComparison } from '../components/PlanComparison'
import { PlanBadge } from '../components/PlayerBadge'
import { Button, PageHeader, Panel } from '../components/ui'
import { dayKey } from '../lib/dates'
import { POLAR, activeTier, bossRetriesLeft } from '../lib/plans'
import { PLAN_ERROR_MESSAGE } from '../lib/planApi'
import { useCheckoutReturn, useRefreshPlan } from '../lib/useAccountPlan'
import type { PlanTier } from '../lib/types'
import { useApp } from '../state/AppContext'

function CurrentPlan({ tier }: { tier: PlanTier }) {
  const { state } = useApp()
  const retries = bossRetriesLeft(state, dayKey())
  return (
    <Panel className="flex flex-wrap items-center gap-4 p-6">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-lg font-bold text-ink">You're on <PlanBadge tier={tier} /></p>
        <p className="mt-1 text-[15px] text-mute">{retries} boss {retries === 1 ? 'retry' : 'retries'} left this week · free streak freezes arrive every Monday.</p>
      </div>
      {POLAR.portal && <a href={POLAR.portal} target="_blank" rel="noopener noreferrer" className="press rounded-xl border-2 border-line px-4 py-2.5 font-bold text-body">Manage subscription</a>}
    </Panel>
  )
}

/** Shown while a buyer returning from Polar checkout gets their plan switched on. */
function CheckoutReturn() {
  const status = useCheckoutReturn()
  if (status.kind === 'idle' || status.kind === 'done') return null
  if (status.kind === 'working') {
    return <Panel className="flex items-center gap-3 p-5 font-bold text-ink"><Loader2 size={20} className="animate-spin text-blue" />Thanks for subscribing! Switching your plan on…</Panel>
  }
  return <Panel className="p-5 text-[15px] font-semibold text-body">{status.message}</Panel>
}

type Check = { kind: 'idle' | 'checking' } | { kind: 'failed'; message: string }

/** On the free plan, asks the server whether this account already subscribes, and says why if it cannot tell. */
function useAccountCheck(tier: PlanTier | null): { check: Check; run: () => void } {
  const { cloud, userId } = useApp()
  const refresh = useRefreshPlan()
  const [check, setCheck] = useState<Check>({ kind: 'idle' })
  const run = useCallback(() => {
    setCheck({ kind: 'checking' })
    void refresh().then((result) => {
      const silent = result.ok || result.reason === 'signed_out'
      setCheck(silent ? { kind: 'idle' } : { kind: 'failed', message: PLAN_ERROR_MESSAGE[result.reason] })
    })
  }, [refresh])
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current || tier || !cloud || !userId) return
    asked.current = true
    run()
  }, [tier, cloud, userId, run])
  return { check, run }
}

function CheckFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Panel className="flex flex-wrap items-center gap-4 p-5">
      <p role="alert" className="min-w-0 flex-1 text-[15px] font-semibold text-body">Could not check your subscription. {message}</p>
      <Button variant="secondary" onClick={onRetry}>Check again</Button>
    </Panel>
  )
}

/** CoQuest Pro and Max: what each includes and where to buy it. The plan belongs to the account. */
export function Plans() {
  const { state } = useApp()
  const tier = activeTier(state)
  const { check, run } = useAccountCheck(tier)
  return (
    <div className="space-y-5">
      <PageHeader title="Plans" subtitle="Every lesson is free. Pro and Max add rewards, perks and tools for serious learners." />
      <CheckoutReturn />
      {!tier && check.kind === 'failed' && <CheckFailed message={check.message} onRetry={run} />}
      {tier && <CurrentPlan tier={tier} />}
      <PlanComparison current={tier} />
      <p className="text-center text-[13px] text-faint">Monthly subscriptions, cancel any time. Your plan belongs to your CoQuest account, so it works on every device you sign in on. Payments are handled by Polar, which also handles tax for your country.</p>
    </div>
  )
}
