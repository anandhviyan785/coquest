import { KeyRound, Loader2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { PlanComparison } from '../components/PlanComparison'
import { PlanBadge } from '../components/PlayerBadge'
import { Button, PageHeader, Panel } from '../components/ui'
import { dayKey } from '../lib/dates'
import { POLAR, activeTier, bossRetriesLeft, endPlan } from '../lib/plans'
import { useActivatePlan, useCheckoutClaim } from '../lib/useActivatePlan'
import type { PlanTier } from '../lib/types'
import { useApp } from '../state/AppContext'

function ActivateKey() {
  const activate = useActivatePlan()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const failure = await activate(key)
    setBusy(false)
    if (failure) {
      setError(failure)
      return
    }
    setKey('')
  }

  return (
    <Panel className="p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><KeyRound size={20} />Already subscribed?</h2>
      <p className="mt-1 text-[15px] text-mute">Paste the licence key from your Polar receipt e-mail to switch your plan on in this account.</p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Licence key" aria-label="Licence key" autoComplete="off" spellCheck={false} maxLength={100}
          className="min-w-0 flex-1 rounded-xl border-2 border-line bg-surface px-4 py-3 font-mono text-[15px] text-ink outline-none focus:border-blue" />
        <Button type="submit" disabled={busy || !key.trim()}>{busy ? 'Checking…' : 'Activate'}</Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-bad">{error}</p>}
    </Panel>
  )
}

function CurrentPlan({ tier }: { tier: PlanTier }) {
  const { state, update } = useApp()
  const retries = bossRetriesLeft(state, dayKey())
  return (
    <Panel className="flex flex-wrap items-center gap-4 p-6">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-lg font-bold text-ink">You're on <PlanBadge tier={tier} /></p>
        <p className="mt-1 text-[15px] text-mute">{retries} boss {retries === 1 ? 'retry' : 'retries'} left this week · free streak freezes arrive every Monday.</p>
      </div>
      {POLAR.portal && <a href={POLAR.portal} target="_blank" rel="noopener noreferrer" className="press rounded-xl border-2 border-line px-4 py-2.5 font-bold text-body">Manage subscription</a>}
      <Button variant="secondary" onClick={() => update(endPlan)}>Remove from this account</Button>
    </Panel>
  )
}

/** Shown while a buyer returning from Polar checkout gets their plan switched on. */
function CheckoutClaim() {
  const status = useCheckoutClaim()
  if (status.kind === 'idle' || status.kind === 'done') return null
  if (status.kind === 'working') {
    return <Panel className="flex items-center gap-3 p-5 font-bold text-ink"><Loader2 size={20} className="animate-spin text-blue" />Thanks for subscribing! Switching your plan on…</Panel>
  }
  return <Panel className="p-5 text-[15px] font-semibold text-body" >{status.message}</Panel>
}

/** CoQuest Pro and Max: what each includes, where to buy it and where to enter the licence key. */
export function Plans() {
  const { state } = useApp()
  const tier = activeTier(state)
  return (
    <div className="space-y-5">
      <PageHeader title="Plans" subtitle="Every lesson is free. Pro and Max add rewards, perks and tools for serious learners." />
      <CheckoutClaim />
      {tier && <CurrentPlan tier={tier} />}
      <PlanComparison current={tier} />
      <ActivateKey />
      <p className="text-center text-[13px] text-faint">Monthly subscriptions, cancel any time. Payments are handled by Polar, which also handles tax for your country.</p>
    </div>
  )
}
