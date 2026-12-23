import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { achievementById } from '../lib/achievements'
import { dayKey } from '../lib/dates'
import { flameLook } from '../lib/flameLook'
import { leagueFromXp, liveStreak, nextLeague } from '../lib/gamification'
import { questStatus } from '../lib/quests'
import { isWinterSeason } from '../lib/season'
import { useApp } from '../state/AppContext'
import type { Toast } from '../state/AppContext'
import { Avatar } from './Avatar'
import { CountUp } from './CountUp'
import { BoltIcon, ChestIcon, GemIcon, LeagueIcon, QuestsIcon } from './icons'
import { Sidebar, TabBar, pageSection } from './Navigation'
import { StreakFlame } from './StreakFlame'
import { Bar, Ring, cx } from './ui'
import { Snowfall } from './Winter'

/** Phones and tablets: the account button at the top left. On desktop, Profile is in the sidebar. */
function AccountButton() {
  const { state } = useApp()
  const on = useLocation().pathname === '/profile'
  return (
    <Link to="/profile" aria-label="Profile" title="Profile" aria-current={on ? 'page' : undefined}
      className={cx('press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 lg:hidden', on ? 'border-blue' : 'border-transparent')}>
      <Avatar avatar={state.avatar} size={36} />
    </Link>
  )
}

/** The account button (phones) and the streak / gems / XP counters, top-right on the web layout and top on phones. */
function StatBar({ className }: { className?: string }) {
  const { state } = useApp()
  const streak = liveStreak(state)
  return (
    <div className={cx('flex items-center justify-between gap-1 sm:gap-4', className)}>
      <AccountButton />
      <Link to="/rewards" className="tnum flex items-center gap-2 rounded-xl px-2 py-1.5 text-[15px] font-bold hover:bg-surface" title={`${streak}-day streak`}>
        <StreakFlame streak={streak} size={26} className={streak > 0 ? 'animate-bob' : undefined} />
        <span style={streak > 0 ? { color: flameLook(streak).outer } : undefined}><CountUp value={streak} showDelta={false} className={streak > 0 ? undefined : 'text-faint'} /></span>
      </Link>
      <Link to="/rewards#gems" className="tnum flex items-center gap-2 rounded-xl px-2 py-1.5 text-[15px] font-bold text-blue hover:bg-surface" title="Gems">
        <GemIcon size={26} /><CountUp value={state.gems} />
      </Link>
      <Link to="/profile" className="tnum flex items-center gap-2 rounded-xl px-2 py-1.5 text-[15px] font-bold text-gold-dark hover:bg-surface" title="Total XP">
        <BoltIcon size={26} /><CountUp value={state.xp} />
      </Link>
    </div>
  )
}

function RailCard({ title, link, children }: { title: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section className="soft-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        {link && <Link to={link.to} className="label text-[13px] text-blue hover:brightness-90">{link.label}</Link>}
      </div>
      {children}
    </section>
  )
}

/** Today's XP toward the daily goal, as a ring. */
export function DailyGoalCard({ className }: { className?: string }) {
  const { state } = useApp()
  const xp = state.days[dayKey()]?.xp ?? 0
  const met = xp >= state.dailyGoal
  return (
    <section className={cx('soft-card flex items-center gap-5 p-5', className)}>
      <Ring value={xp} max={state.dailyGoal} size={72} stroke={9} color={met ? 'var(--color-gold)' : 'var(--color-blue)'}>
        <BoltIcon size={26} />
      </Ring>
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-ink">Daily goal</h2>
        <p className="text-[15px] text-mute"><CountUp value={xp} showDelta={false} className="font-bold text-body" /> / {state.dailyGoal} XP{met ? ' · done!' : ''}</p>
      </div>
    </section>
  )
}

function Rail() {
  const { state, cloud } = useApp()
  const league = leagueFromXp(state.xp)
  const upcoming = nextLeague(state.xp)
  const quests = questStatus(state)
  return (
    <aside className="sticky top-0 hidden h-screen w-[384px] shrink-0 2xl:w-[480px] flex-col gap-6 overflow-y-auto pb-8 pt-6 xl:flex">
      <StatBar className="px-2" />

      <DailyGoalCard />

      <RailCard title={`${league.name} League`} link={{ to: '/leaderboard', label: 'View league' }}>
        <div className="flex items-center gap-4">
          <LeagueIcon size={52} color={league.color} />
          <p className="text-[15px] leading-snug text-mute">
            {upcoming ? <>Earn <span className="tnum font-bold text-body">{(upcoming.minXp - state.xp).toLocaleString()} XP</span> more to reach the {upcoming.name} League.</> : 'You have reached the top league.'}
          </p>
        </div>
      </RailCard>

      <RailCard title="Daily Quests" link={{ to: '/quests', label: 'View all' }}>
        <ul className="space-y-4">
          {quests.map(({ quest, current, done }) => (
            <li key={quest.id} className="flex items-center gap-4">
              <BoltIcon size={34} />
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 text-[15px] font-bold text-body">{quest.title}</p>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Bar value={current} max={quest.target} className="h-5" />
                    <span className="tnum absolute inset-0 flex items-center justify-center text-[12px] font-bold text-body">{current} / {quest.target}</span>
                  </div>
                  <ChestIcon size={30} open={done} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </RailCard>

      {!cloud && (
        <RailCard title="Saved on this device">
          <p className="text-[15px] leading-relaxed text-mute">You stay signed in on this browser and your progress is kept here between visits. Once CoQuest's cloud database is connected, it syncs to your account on every device.</p>
        </RailCard>
      )}
    </aside>
  )
}

function ToastCard({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  // Keep the latest callback in a ref so re-renders do not restart the timer.
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const timer = setTimeout(() => done.current(), 5500)
    return () => clearTimeout(timer)
  }, [toast.id])
  const tone = toast.kind === 'error' ? 'border-bad' : toast.kind === 'achievement' ? 'border-gold glow-gold' : 'border-blue-line glow-blue'
  return (
    <div className={cx('animate-spring flex w-80 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl border-2 bg-card p-4', tone)} role="status">
      {toast.kind === 'achievement' && <QuestsIcon size={30} />}
      {toast.kind === 'level' && <BoltIcon size={28} />}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-ink">{toast.title}</p>
        {toast.body && <p className="mt-0.5 text-[13px] text-mute">{toast.body}</p>}
      </div>
      <button onClick={onDone} className="text-faint hover:text-mute" aria-label="Dismiss"><X size={18} strokeWidth={3} /></button>
    </div>
  )
}

export function Toasts() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-[60] flex flex-col gap-2 lg:bottom-4">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto"><ToastCard toast={t} onDone={() => dismissToast(t.id)} /></div>
      ))}
    </div>
  )
}

/** Turns an EarnResult into toasts. Shared by every flow that awards XP. */
export function useRewardToasts() {
  const { notify } = useApp()
  return (result: { achievements: string[]; leveledUp: number | null }) => {
    if (result.leveledUp) notify({ kind: 'level', title: `Level ${result.leveledUp} reached`, body: 'A Rare chest is waiting in Rewards.' })
    result.achievements.forEach((id) => {
      const a = achievementById(id)
      if (a) notify({ kind: 'achievement', title: `Achievement unlocked: ${a.name}`, body: `${a.description} An Epic chest is waiting in Rewards.` })
    })
  }
}

/** The content column next to the rail: 592px, growing to 720px and 820px on wide screens. */
const RAIL_CONTENT_WIDTH = 'max-w-[592px] xl:max-w-[720px] 2xl:max-w-[820px]'

/**
 * The web shell: navigation on the left, a content column and, when `rail` is set, a column of
 * cards pinned to the right edge (384px, 480px on very wide screens), with the content centred
 * in the space between. Below `lg` it becomes the phone layout with a stat bar on top
 * and a tab bar at the bottom. Other pages use the full content width instead.
 */
const SLIDE_PX = 28

/** The page itself. Changing section slides the new page in from the side its button is on. */
function PageSlide() {
  const { pathname } = useLocation()
  const { key, order } = pageSection(pathname)
  const [shown, setShown] = useState({ key, order, from: 0 })
  // Adjusting state during render: the direction must be known on the new page's first frame.
  if (shown.key !== key) setShown({ key, order, from: order >= shown.order ? SLIDE_PX : -SLIDE_PX })
  return <div key={shown.key} className="page-in" style={{ '--from': `${shown.from}px` } as CSSProperties}><Outlet /></div>
}

export function Layout({ rail = false }: { rail?: boolean }) {
  const { syncError } = useApp()
  return (
    <div className="flex min-h-full overflow-x-clip">
      {isWinterSeason() && <Snowfall />}
      <Sidebar />
      <div className={cx('flex min-w-0 flex-1 justify-center gap-12 px-4 lg:px-6', rail && 'xl:pl-12')}>
        {/* With the rail, this column takes all the space left of it and centres its content there,
            so the rail sits at the right edge and the content grows on wider screens. The left padding
            matches the gap before the rail, so the content is centred between the two. */}
        <div className={cx('flex min-w-0 justify-center', rail ? 'flex-1' : 'w-full max-w-[1008px]')}>
        <div className={cx('w-full min-w-0 pb-24 lg:pb-12', rail && RAIL_CONTENT_WIDTH)}>
          <StatBar className={cx('sticky top-0 z-30 -mx-4 border-b-2 border-line bg-card/90 px-4 py-2 backdrop-blur-md', rail ? 'xl:hidden' : '', 'lg:static lg:mx-0 lg:justify-end lg:gap-6 lg:border-b-0 lg:bg-transparent lg:px-0 lg:pt-6 lg:backdrop-blur-none')} />
          {syncError && <p className="mt-4 rounded-xl border-2 border-bad bg-bad-soft px-4 py-2.5 text-sm font-bold text-bad-dark" role="alert">Not saved — {syncError}</p>}
          <main className="pt-6">
            <PageSlide />
          </main>
        </div>
        </div>
        {rail && <Rail />}
      </div>
      <TabBar />
      <Toasts />
    </div>
  )
}
