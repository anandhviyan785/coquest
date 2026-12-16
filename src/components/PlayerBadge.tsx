import { BadgeCheck, Crown, Rocket } from 'lucide-react'
import { BADGES, type BadgeId } from '../lib/badges'
import { PERKS } from '../lib/plans'
import type { PlanTier } from '../lib/types'
import { cx } from './ui'

/** A row of special-badge pills, such as the gold "First player" crown. */
export function PlayerBadges({ badges, className }: { badges?: readonly BadgeId[]; className?: string }) {
  if (!badges?.length) return null
  return (
    <span className={cx('inline-flex shrink-0 gap-1.5', className)}>
      {badges.map((id) => (
        <span key={id} title={BADGES[id].title} className="badge-gold label inline-flex items-center gap-1 rounded-full border-b-2 px-2.5 py-0.5 text-[11px] font-black text-white">
          <Crown size={13} strokeWidth={3} aria-hidden="true" />{BADGES[id].label}
        </span>
      ))}
    </span>
  )
}

/** The Pro or Max pill shown next to a subscriber's name. */
export function PlanBadge({ tier, className }: { tier: PlanTier | null; className?: string }) {
  if (!tier) return null
  const Icon = tier === 'max' ? Rocket : BadgeCheck
  const tone = tier === 'max' ? 'bg-[#7C3AED] border-[#5B21B6]' : 'bg-[#2470E8] border-[#1D5FD1]'
  return (
    <span title={`CoQuest ${PERKS[tier].name} member`} className={cx('label inline-flex shrink-0 items-center gap-1 rounded-full border-b-2 px-2.5 py-0.5 text-[11px] font-black text-white', tone, className)}>
      <Icon size={13} strokeWidth={3} aria-hidden="true" />{PERKS[tier].name}
    </span>
  )
}
