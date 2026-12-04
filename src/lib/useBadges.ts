import { useEffect, useState } from 'react'
import { fetchBadges, type BadgeMap } from './badges'

/** Loads the special badges for a list of players. */
export function useBadges(ids: readonly string[]): BadgeMap {
  const [badges, setBadges] = useState<BadgeMap>({})
  const key = ids.join(',')
  useEffect(() => {
    let cancelled = false
    void fetchBadges(key ? key.split(',') : []).then((found) => !cancelled && setBadges(found))
    return () => {
      cancelled = true
    }
  }, [key])
  return badges
}
