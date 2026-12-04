import { supabase } from './supabase'

/** Special badges the owner gives by hand (see supabase/badges.sql). */
export type BadgeId = 'first_user'

export const BADGES: Record<BadgeId, { label: string; title: string }> = {
  first_user: { label: 'First player', title: 'The very first person to play CoQuest' },
}

const isBadgeId = (value: string): value is BadgeId => value in BADGES

export type BadgeMap = Readonly<Record<string, readonly BadgeId[]>>

/** Badges for these players, keyed by user id. Badges are a nice extra, so a failure shows none instead of breaking the page. */
export const fetchBadges = async (ids: readonly string[]): Promise<BadgeMap> => {
  if (!supabase || ids.length === 0) return {}
  const { data, error } = await supabase.from('player_badges').select('user_id, badge').in('user_id', [...ids])
  if (error) {
    console.warn('Could not load badges:', error.message)
    return {}
  }
  return (data ?? []).reduce<Record<string, BadgeId[]>>(
    (acc, row: { user_id: string; badge: string }) => (isBadgeId(row.badge) ? { ...acc, [row.user_id]: [...(acc[row.user_id] ?? []), row.badge] } : acc),
    {},
  )
}
