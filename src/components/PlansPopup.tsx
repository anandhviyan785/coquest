import { X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { activeTier } from '../lib/plans'
import { useApp } from '../state/AppContext'
import { Mascot } from './Mascot'
import { PlanComparison } from './PlanComparison'

/** Full-screen flows where a pop-up would get in the way. */
const FOCUSED = /^\/(lesson|boss)\//

/**
 * Shown once to players who joined before Pro and Max existed: the same comparison new players
 * see at the end of the welcome flow. Closing it, or picking any option, marks it as seen.
 */
export function PlansPopup() {
  const { state, patch } = useApp()
  const { pathname } = useLocation()
  if (state.plansSeen || activeTier(state) || FOCUSED.test(pathname)) return null

  const close = () => patch({ plansSeen: true })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="plans-popup-title">
      <button aria-label="Close" className="absolute inset-0 cursor-default bg-black/60" onClick={close} />
      <div className="animate-pop relative max-h-full w-full max-w-[640px] overflow-y-auto rounded-2xl bg-card p-4 sm:p-6">
        <button onClick={close} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-1.5 text-faint hover:text-mute"><X size={22} /></button>
        <div className="mb-5 flex items-center gap-3 pr-8">
          <Mascot expression="happy" size={64} />
          <div>
            <h2 id="plans-popup-title" className="text-xl font-extrabold text-ink">New: CoQuest Pro and Max</h2>
            <p className="text-[15px] text-mute">Learning stays free forever. Want extra perks too?</p>
          </div>
        </div>
        <PlanComparison onFree={close} />
        <p className="mt-3 text-center text-[13px] text-faint">You can see these plans any time from More, then Pro and Max.</p>
      </div>
    </div>
  )
}
