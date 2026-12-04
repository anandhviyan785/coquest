import { Crown } from 'lucide-react'
import { BADGES, type BadgeId } from '../lib/badges'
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
