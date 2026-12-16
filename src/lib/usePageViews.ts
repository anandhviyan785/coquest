import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { isBot, trackablePath, visitorId } from './analytics'
import { analyticsDb } from './analyticsClient'

/**
 * Counts a page view in CoQuest's own analytics (supabase/analytics.sql) every time the address changes.
 * Does nothing when analytics is not configured, for crawlers and automated browsers, or when local storage is blocked.
 * A failed count is logged and never shown to the learner.
 */
export function usePageViews(): void {
  const { pathname } = useLocation()
  const last = useRef<string | null>(null)

  useEffect(() => {
    const path = trackablePath(pathname)
    if (!analyticsDb || last.current === path) return
    last.current = path
    if (isBot(navigator.userAgent, navigator.webdriver === true)) return
    const visitor = visitorId()
    if (!visitor) return
    analyticsDb.rpc('track_page_view', { p_visitor: visitor, p_path: path }).then(({ error }) => {
      if (error) console.warn('Page view was not counted', error.message)
    })
  }, [pathname])
}
