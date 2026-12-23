import { Award, BarChart3, CalendarCheck, CreditCard, LogOut, Settings as SettingsIcon, Skull, Store, Swords, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { dayKey } from '../lib/dates'
import { POLAR } from '../lib/plans'
import { canClaimDaily } from '../lib/rewards'
import { isWinterSeason } from '../lib/season'
import { useApp } from '../state/AppContext'
import { Avatar } from './Avatar'
import { LeagueIcon, LearnIcon, MoreIcon, PlansIcon, PracticeIcon, RewardsIcon, TutorIcon } from './icons'
import { cx } from './ui'
import { SnowDrift } from './Winter'
import { Wordmark } from './Wordmark'

interface NavItem { to: string; label: string; icon: (props: { size?: number }) => ReactNode; match: string[] }

/** The main sections, in the same order on the phone tab bar and the desktop sidebar (More follows). */
const NAV: NavItem[] = [
  { to: '/', label: 'Learn', icon: LearnIcon, match: ['/', '/learn'] },
  { to: '/leaderboard', label: 'Leaderboard', icon: LeagueIcon, match: ['/leaderboard'] },
  { to: '/practice', label: 'Practice', icon: PracticeIcon, match: ['/practice', '/puzzle', '/playground', '/daily', '/duels', '/bosses'] },
  { to: '/rewards', label: 'Rewards', icon: RewardsIcon, match: ['/rewards', '/shop', '/quests'] },
  { to: '/tutor', label: 'Tutor', icon: TutorIcon, match: ['/tutor'] },
  { to: '/plans', label: 'Plans', icon: PlansIcon, match: ['/plans'] },
]

const PROFILE_MATCH = ['/profile']

/** Pages that light up the More button; the rest of its list belongs to Practice or Rewards. */
const MORE_MATCH = ['/certificates', '/stats', '/settings']

const MORE: Array<{ to: string; label: string; icon: LucideIcon }> = [
  { to: '/quests', label: 'Quests and badges', icon: Target },
  { to: '/shop', label: 'Shop', icon: Store },
  { to: '/duels', label: 'Duels', icon: Swords },
  { to: '/daily', label: 'Daily challenge', icon: CalendarCheck },
  { to: '/bosses', label: 'Boss battles', icon: Skull },
  { to: '/certificates', label: 'Certificates', icon: Award },
  { to: '/stats', label: 'Statistics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

const isActive = (match: string[], path: string): boolean =>
  match.some((m) => (m === '/' ? path === '/' : path === m || path.startsWith(`${m}/`)))

/** Where the current page sits in the bar (Profile comes after the main sections), or -1. */
const sectionIndex = (path: string): number =>
  isActive(PROFILE_MATCH, path) ? NAV.length : NAV.findIndex((item) => isActive(item.match, path))

/** Which section a page belongs to, and its place in the bar, so page changes can slide the right way. */
export const pageSection = (path: string): { key: string; order: number } => {
  const order = sectionIndex(path)
  return { key: isActive(['/', '/learn'], path) && !path.endsWith('/glossary') ? 'learn' : path, order: order < 0 ? NAV.length + 1 : order }
}

/** Sidebar rows are 56px high with 8px between them. */
const ROW_STEP_PX = 64
const slidePill = 'pointer-events-none absolute rounded-2xl border-2 border-blue-line bg-blue-soft transition-[transform,opacity] duration-400 ease-[cubic-bezier(0.3,1.35,0.5,1)]'

/** `filled` is for buttons the sliding highlight does not reach, such as More. */
const navClass = (active: boolean, filled = false) =>
  cx(
    'label press relative flex h-[56px] shrink-0 items-center gap-5 rounded-2xl border-2 px-3 text-[16px] transition-colors',
    filled && active ? 'border-blue-line bg-blue-soft text-blue' : 'border-transparent',
    active ? 'text-blue' : 'text-mute hover:bg-surface',
  )

const tabClass = (active: boolean) =>
  cx('press relative flex h-12 w-full max-w-14 items-center justify-center rounded-xl border-2 transition-colors', active ? 'border-transparent' : 'border-transparent hover:bg-surface')

/** Open/closed state for the More menu. It closes on a tap outside, Escape, or when the page changes. */
function useMoreMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const toggle = useCallback(() => setOpen((v) => !v), [])
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, toggle, ref, active: isActive(MORE_MATCH, pathname) }
}

/** The less-used pages plus account actions, shown by the More button. */
function MoreList({ className }: { className: string }) {
  const { signOut, notify } = useApp()
  const row = 'label flex w-full items-center gap-3 px-5 py-3 text-[13px]'
  const leave = () => signOut().catch((err: unknown) => notify({ kind: 'error', title: 'Could not sign out', body: err instanceof Error ? err.message : undefined }))
  return (
    <div role="menu" aria-label="More" className={cx('animate-pop absolute z-50 w-60 overflow-y-auto rounded-2xl border-2 border-line bg-card py-2 shadow-xl', className)}>
      {MORE.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} role="menuitem" className={({ isActive: on }) => cx(row, on ? 'bg-blue-soft text-blue' : 'text-mute hover:bg-surface')}>
          <Icon size={18} strokeWidth={2.4} />{label}
        </NavLink>
      ))}
      <a role="menuitem" href={POLAR.portal} target="_blank" rel="noopener noreferrer" className={cx(row, 'border-t-2 border-line text-mute hover:bg-surface')}>
        <CreditCard size={18} strokeWidth={2.4} />Cancel subscription
      </a>
      <button role="menuitem" onClick={() => void leave()} className={cx(row, 'border-t-2 border-line text-mute hover:bg-surface')}>
        <LogOut size={18} strokeWidth={2.4} />Sign out
      </button>
    </div>
  )
}

/** A small dot that marks a section with something waiting, such as an unclaimed chest. */
function Dot({ className }: { className?: string }) {
  return <span className={cx('absolute h-3 w-3 rounded-full border-2 border-card bg-bad', className)} aria-hidden="true" />
}

/** True when today's chest is unclaimed or a bonus chest is waiting to be opened. */
function useRewardWaiting(): boolean {
  const { state } = useApp()
  return canClaimDaily(state, dayKey()) || state.chests.length > 0
}

/** Desktop: the full navigation with labels. */
export function Sidebar() {
  const { state } = useApp()
  const { pathname } = useLocation()
  const waiting = useRewardWaiting()
  const more = useMoreMenu()
  const profileOn = isActive(PROFILE_MATCH, pathname)
  const at = sectionIndex(pathname)
  return (
    <aside className="sticky top-0 z-40 hidden h-screen w-72 shrink-0 flex-col border-r-2 border-line px-4 lg:flex 2xl:w-80 2xl:px-5">
      <Link to="/" className="px-4 pb-6 pt-8" aria-label="CoQuest home"><Wordmark /></Link>
      <nav className="relative flex flex-1 flex-col gap-2" aria-label="Main">
        <span className={cx(slidePill, 'glow-blue inset-x-0 top-0 h-[56px]', at < 0 && 'opacity-0')} style={{ transform: `translateY(${Math.max(0, at) * ROW_STEP_PX}px)` }} aria-hidden="true" />
        {NAV.map(({ to, label, icon: Icon, match }) => {
          const on = isActive(match, pathname)
          return (
            <Link key={to} to={to} aria-current={on ? 'page' : undefined} className={navClass(on)}>
              <span className="relative">
                <Icon size={32} />
                {to === '/rewards' && waiting && <Dot className="-right-1 -top-1" />}
              </span>
              {label}
            </Link>
          )
        })}
        <Link to="/profile" aria-current={profileOn ? 'page' : undefined} className={navClass(profileOn)}>
          <Avatar avatar={state.avatar} size={32} />Profile
        </Link>
        <div ref={more.ref} className="relative mt-auto pb-6">
          <button onClick={more.toggle} aria-expanded={more.open} aria-haspopup="menu" className={cx(navClass(more.active || more.open, true), 'w-full')}>
            <MoreIcon size={32} />More
          </button>
          {more.open && <MoreList className="bottom-0 left-full ml-3 max-h-[90vh]" />}
        </div>
      </nav>
    </aside>
  )
}

/**
 * Phones and tablets: a plain bar fixed along the bottom edge, seven equal cells with the icon
 * alone. The current section's icon sits in an outlined, tinted box. Profile is at the top left.
 */
export function TabBar() {
  const { pathname } = useLocation()
  const waiting = useRewardWaiting()
  const more = useMoreMenu()
  const section = NAV.findIndex((item) => isActive(item.match, pathname))
  // More is the last cell; Profile has no cell here, so the highlight fades out.
  const at = more.open || more.active ? NAV.length : section
  return (
    <nav className="bottom-tabs fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
      {isWinterSeason() && <SnowDrift />}
      <ul className="relative mx-auto flex h-16 max-w-xl items-center justify-around px-1.5">
        <li className={cx('pointer-events-none absolute inset-y-2 left-1.5 w-[calc((100%-12px)/7)] transition-[transform,opacity] duration-400 ease-[cubic-bezier(0.3,1.35,0.5,1)]', at < 0 && 'opacity-0')} style={{ transform: `translateX(${Math.max(0, at) * 100}%)` }} aria-hidden="true">
          <span className="mx-auto block h-12 w-full max-w-14 rounded-xl border-2 border-blue-line bg-blue-soft" />
        </li>
        {NAV.map(({ to, label, icon: Icon, match }) => {
          const on = isActive(match, pathname)
          return (
            <li key={to} className="flex min-w-0 flex-1 justify-center">
              <Link to={to} aria-label={label} title={label} aria-current={on ? 'page' : undefined} className={tabClass(on)}>
                <span key={String(on)} className={on ? 'tab-hop' : undefined}><Icon size={30} /></span>
                {to === '/rewards' && waiting && <Dot className="right-1 top-1" />}
              </Link>
            </li>
          )
        })}
        <li className="min-w-0 flex-1">
          <div ref={more.ref} className="relative flex justify-center">
            <button onClick={more.toggle} aria-label="More" title="More" aria-expanded={more.open} aria-haspopup="menu" className={tabClass(more.active || more.open)}>
              <MoreIcon size={30} />
            </button>
            {more.open && <MoreList className="bottom-full right-0 mb-4 max-h-[70dvh]" />}
          </div>
        </li>
      </ul>
    </nav>
  )
}
