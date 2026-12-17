import { BadgeCheck, Check, Clock, Heart, Minus, Rocket } from 'lucide-react'
import type { ReactNode } from 'react'
import { PERKS, POLAR } from '../lib/plans'
import { useStartCheckout } from '../lib/useAccountPlan'
import type { PlanTier } from '../lib/types'
import { cx } from './ui'

/** Monthly prices in cents, used to show the price per day. */
const MONTHLY_CENTS: Record<PlanTier, number> = { pro: 699, max: 999 }
const DAYS_PER_MONTH = 30
const MAX_PURPLE = '#7C3AED'

const perDay = (tier: PlanTier): string => `$${(MONTHLY_CENTS[tier] / DAYS_PER_MONTH / 100).toFixed(2)} a day`

type Cell = boolean | 'soon' | string
interface Row { label: string; free: Cell; pro: Cell; max: Cell }

const ROWS: Row[] = [
  { label: 'Every lesson, course and boss', free: true, pro: true, max: true },
  { label: 'Practice and daily challenges', free: true, pro: true, max: true },
  { label: 'Gems when you subscribe', free: false, pro: PERKS.pro.welcomeGems.toLocaleString(), max: PERKS.max.welcomeGems.toLocaleString() },
  { label: 'Free streak freezes', free: false, pro: `${PERKS.pro.freezesPerWeek} a week`, max: `${PERKS.max.freezesPerWeek} a week` },
  { label: 'Boss retries', free: false, pro: `${PERKS.pro.bossRetriesPerWeek} a week`, max: `${PERKS.max.bossRetriesPerWeek} a week` },
  { label: 'Special badge', free: false, pro: true, max: true },
  { label: 'LinkedIn certificates', free: false, pro: false, max: true },
  { label: 'Detailed stats', free: false, pro: false, max: true },
  { label: 'Early access to new courses', free: false, pro: false, max: true },
  { label: 'QUEST AI tutor', free: false, pro: false, max: 'soon' },
]

function Value({ cell }: { cell: Cell }) {
  if (cell === true) return <Check size={20} strokeWidth={3} className="mx-auto text-ok" aria-label="Included" />
  if (cell === false) return <Minus size={18} className="mx-auto text-faint" aria-label="Not included" />
  if (cell === 'soon') return <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-faint"><Clock size={14} />Soon</span>
  return <span className="text-[13px] font-bold text-ink sm:text-[14px]">{cell}</span>
}

function Head({ title, icon, price, note, accent }: { title: string; icon?: ReactNode; price: string; note: string; accent?: string }) {
  return (
    <th scope="col" className="px-1 pb-3 pt-4 align-top font-normal sm:px-3">
      <span className="flex items-center justify-center gap-1 text-[15px] font-extrabold text-ink sm:text-[17px]" style={accent ? { color: accent } : undefined}>{icon}{title}</span>
      <span className="tnum mt-1 block text-[16px] font-extrabold text-ink sm:text-lg">{price}</span>
      <span className="block min-h-[2lh] text-[11px] leading-tight text-mute sm:text-[12px]">{note}</span>
    </th>
  )
}

/** Every button in the last row has the same size, so Free, Pro and Max line up. */
const CELL = 'flex min-h-[48px] w-full items-center justify-center rounded-xl border-2 px-1 text-center text-[12px] font-bold leading-tight sm:text-[14px]'

/** Checkout is created for the signed-in account, so the plan registers on it by itself. */
function Buy({ tier, current, checkout, onCheckout }: { tier: PlanTier; current: PlanTier | null; checkout: ReturnType<typeof useStartCheckout>; onCheckout?: () => void }) {
  if (current === tier) return <p className={cx(CELL, 'border-transparent bg-ok/10 text-ok')}>Your plan</p>
  if (!POLAR.live) return <p className={cx(CELL, 'border-line text-faint')}>Coming soon</p>
  // Polar allows one subscription per buyer: a subscriber changes plan in the portal, not a new checkout.
  if (current === 'max') return <p className={cx(CELL, 'border-line text-faint')}>Included in Max</p>
  if (current) {
    return (
      <a href={POLAR.portal} target="_blank" rel="noopener noreferrer" className={cx(CELL, 'press border-transparent text-white')} style={{ background: MAX_PURPLE }}>
        Upgrade in Manage subscription
      </a>
    )
  }
  const opening = checkout.busy === tier
  return (
    <button type="button" onClick={() => void checkout.start(tier, onCheckout)} disabled={checkout.busy !== null}
      className={cx(CELL, 'press border-transparent text-white disabled:opacity-70', tier === 'pro' && 'bg-blue')}
      style={tier === 'max' ? { background: MAX_PURPLE } : undefined}>{opening ? 'Opening…' : `Purchase ${PERKS[tier].name}`}</button>
  )
}

function FreeCell({ current, onFree }: { current: PlanTier | null; onFree?: () => void }) {
  if (onFree) return <button type="button" onClick={onFree} className={cx(CELL, 'press border-line bg-surface text-body hover:border-blue')}>{current ? 'Continue' : 'Continue with Free'}</button>
  return <p className={cx(CELL, current ? 'border-line text-faint' : 'border-transparent bg-ok/10 text-ok')}>{current ? 'Free' : 'Your plan'}</p>
}

/**
 * Free, Pro and Max side by side, with the price per day. Purchase opens a checkout for this account;
 * `onCheckout` runs just before the page is left for Polar.
 */
export function PlanComparison({ current = null, onFree, onCheckout }: { current?: PlanTier | null; onFree?: () => void; onCheckout?: () => void }) {
  const checkout = useStartCheckout()
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-line bg-card">
      <table className="w-full table-fixed border-collapse text-center">
        <caption className="sr-only">Free, Pro and Max compared</caption>
        <colgroup><col className="w-[34%] sm:w-[40%]" /><col /><col className="bg-[#1D5FD1]/[0.10]" /><col className="bg-[#7C3AED]/[0.07]" /></colgroup>
        <thead>
          <tr className="border-b-2 border-line">
            <td />
            <Head title="Free" icon={<Heart size={17} />} price="$0" note="forever" />
            <Head title="Pro" icon={<BadgeCheck size={17} />} price="$6.99" note={`a month, ${perDay('pro')}`} accent="var(--color-blue)" />
            <Head title="Max" icon={<Rocket size={17} />} price="$9.99" note={`a month, ${perDay('max')}`} accent={MAX_PURPLE} />
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label} className="border-b border-line">
              <th scope="row" className="px-3 py-3 text-left text-[13px] font-semibold text-body sm:px-4 sm:text-[15px]">{row.label}</th>
              <td className="px-1 py-3"><Value cell={row.free} /></td>
              <td className="px-1 py-3"><Value cell={row.pro} /></td>
              <td className="px-1 py-3"><Value cell={row.max} /></td>
            </tr>
          ))}
          <tr>
            <td className="px-3 py-4 text-left text-[12px] text-faint sm:px-4">Cancel any time</td>
            <td className="px-1 py-4"><FreeCell current={current} onFree={onFree} /></td>
            <td className="px-1 py-4"><Buy tier="pro" current={current} checkout={checkout} onCheckout={onCheckout} /></td>
            <td className="px-1 py-4"><Buy tier="max" current={current} checkout={checkout} onCheckout={onCheckout} /></td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
