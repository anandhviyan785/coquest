/**
 * CoQuest's paid plans, Pro and Max, sold as monthly subscriptions on Polar (polar.sh).
 * A purchase comes with a licence key; the learner pastes it into the Plans page, the app checks it
 * with Polar (src/lib/polar.ts) and the perks below switch on. Lessons stay free on every plan.
 * Pure functions only, so scripts/test-plans.ts can run them in Node.
 */
import { weekStartOf } from './dates.ts'
import { addGems } from './gamification.ts'
import { MAX_SAVERS } from './rewards.ts'
import type { PlanState, PlanTier, UserState } from './types.ts'

export interface Perks {
  name: string
  price: string
  welcomeGems: number
  freezesPerWeek: number
  bossRetriesPerWeek: number
  certificates: boolean
  detailedStats: boolean
  earlyAccess: boolean
}

export const PERKS: Readonly<Record<PlanTier, Perks>> = {
  pro: { name: 'Pro', price: '$6.99/month', welcomeGems: 10_000, freezesPerWeek: 1, bossRetriesPerWeek: 3, certificates: false, detailedStats: false, earlyAccess: false },
  max: { name: 'Max', price: '$9.99/month', welcomeGems: 50_000, freezesPerWeek: 3, bossRetriesPerWeek: 5, certificates: true, detailedStats: true, earlyAccess: true },
}

/** What each plan's card lists (each line fits Polar's 42-character benefit limit). */
export const PLAN_FEATURES: Readonly<Record<PlanTier, readonly { text: string; soon?: boolean }[]>> = {
  pro: [
    { text: '10,000 gems the moment you subscribe' },
    { text: '1 free streak freeze every week' },
    { text: 'Special Pro badge on profile and board' },
    { text: 'Unlimited practice, anytime' },
    { text: '3 boss retries every week' },
  ],
  max: [
    { text: '50,000 gems the moment you subscribe' },
    { text: '3 free streak freezes every week' },
    { text: '5 boss retries every week' },
    { text: 'Unlimited practice, anytime' },
    { text: 'Certificates you can share on LinkedIn' },
    { text: 'Detailed stats on your progress' },
    { text: 'Early access to new courses and features' },
    { text: 'QUEST AI tutor', soon: true },
  ],
}

/**
 * Polar settings. All public: they appear on Polar's own checkout pages. Empty values keep the
 * matching button in a "coming soon" state, so nothing breaks before the products exist.
 *   organizationId: Polar → Settings → Organization ID
 *   benefits: the ID of each product's licence-key benefit (Polar → Benefits)
 *   checkout: each product's checkout link (Polar → Products → Share)
 */
export const POLAR = {
  /** Turn on once Polar approves the organization; until then checkout shows "Coming soon". */
  live: true,
  organizationId: '85c899b2-29c8-4bb8-873b-0dcd65a3afc2',
  benefits: { pro: '030ad7d6-7901-47ee-9278-2364d9273d9d', max: '07b69cbc-4e25-41ae-b769-6c7129835932' } as Record<PlanTier, string>,
  checkout: {
    pro: 'https://buy.polar.sh/polar_cl_TfJKslyWVWGIQdhecw9CDav0y9VkrK3QNL7Po2Zk9KX',
    max: 'https://buy.polar.sh/polar_cl_5ZVcv7GSgCZOlBTt0U1YvTCUyBfMSpD1I2oEy4BG1Ir',
  } as Record<PlanTier, string>,
  portal: 'https://polar.sh/coquest/portal',
}

const HOUR_MS = 60 * 60 * 1000
/** Ask Polar again at most once a day. */
export const RECHECK_MS = 24 * HOUR_MS
/** Keep perks for a week without a successful check (offline, or Polar unreachable). */
export const GRACE_MS = 7 * 24 * HOUR_MS

const TIERS: readonly PlanTier[] = ['pro', 'max']
export const isTier = (value: unknown): value is PlanTier => TIERS.includes(value as PlanTier)

/** The plan whose perks apply now, or null on the free plan (or when the last good check is too old). */
export const activeTier = (s: UserState, now: Date = new Date()): PlanTier | null => {
  if (!s.plan) return null
  const age = now.getTime() - Date.parse(s.plan.checkedAt)
  return Number.isFinite(age) && age <= GRACE_MS ? s.plan.tier : null
}

export const perksOf = (s: UserState, now: Date = new Date()): Perks | null => {
  const tier = activeTier(s, now)
  return tier ? PERKS[tier] : null
}

export const needsRecheck = (s: UserState, now: Date = new Date()): boolean =>
  s.plan !== null && now.getTime() - Date.parse(s.plan.checkedAt) >= RECHECK_MS

/** Gives this week's free streak freezes, once per week, never above the usual cap. */
export const applyWeeklyPerks = (s: UserState, today: string, now: Date = new Date()): UserState => {
  const perks = perksOf(s, now)
  const week = weekStartOf(today)
  if (!perks || !s.plan || s.plan.perksWeek === week) return s
  const freezes = Math.max(s.freezes, Math.min(MAX_SAVERS, s.freezes + perks.freezesPerWeek))
  return { ...s, freezes, plan: { ...s.plan, perksWeek: week, retriesUsed: 0 } }
}

/** Switches a plan on after Polar confirmed the key. Welcome gems come once per plan per account. */
export const activatePlan = (s: UserState, tier: PlanTier, key: string, today: string, now: Date = new Date()): UserState => {
  const at = now.toISOString()
  const sameKey = s.plan?.key === key
  const plan: PlanState = {
    tier,
    key,
    activatedAt: sameKey && s.plan ? s.plan.activatedAt : at,
    checkedAt: at,
    perksWeek: s.plan?.tier === tier ? s.plan.perksWeek : '',
    retriesUsed: s.plan?.tier === tier ? s.plan.retriesUsed : 0,
  }
  const firstTime = !s.planGems.includes(tier)
  const withGems = firstTime ? addGems(s, PERKS[tier].welcomeGems, `CoQuest ${PERKS[tier].name} welcome gems`) : s
  return applyWeeklyPerks({ ...withGems, plan, planGems: firstTime ? [...s.planGems, tier] : s.planGems }, today, now)
}

/** Records a successful re-check with Polar (the tier can change after an upgrade or downgrade). */
export const confirmPlan = (s: UserState, tier: PlanTier, today: string, now: Date = new Date()): UserState =>
  s.plan ? activatePlan(s, tier, s.plan.key, today, now) : s

/** Ends the plan (cancelled, refunded or removed by the learner). Gems already given stay. */
export const endPlan = (s: UserState): UserState => ({ ...s, plan: null })

export const bossRetriesLeft = (s: UserState, today: string, now: Date = new Date()): number => {
  const perks = perksOf(s, now)
  if (!perks || !s.plan) return 0
  const used = s.plan.perksWeek === weekStartOf(today) ? s.plan.retriesUsed : 0
  return Math.max(0, perks.bossRetriesPerWeek - used)
}

/** Uses one of this week's boss retries. Unchanged when none are left. */
export const spendBossRetry = (s: UserState, today: string, now: Date = new Date()): UserState => {
  if (bossRetriesLeft(s, today, now) <= 0 || !s.plan) return s
  const week = weekStartOf(today)
  const used = s.plan.perksWeek === week ? s.plan.retriesUsed : 0
  return { ...s, plan: { ...s.plan, perksWeek: week, retriesUsed: used + 1 } }
}

// ── Reading saved state ───────────────────────────────────────────────────
const text = (value: unknown): string => (typeof value === 'string' ? value : '')

export const readPlan = (raw: unknown): PlanState | null => {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Partial<PlanState>
  if (!isTier(p.tier) || !text(p.key) || Number.isNaN(Date.parse(text(p.checkedAt)))) return null
  return {
    tier: p.tier,
    key: text(p.key),
    activatedAt: text(p.activatedAt) || text(p.checkedAt),
    checkedAt: text(p.checkedAt),
    perksWeek: text(p.perksWeek),
    retriesUsed: typeof p.retriesUsed === 'number' && p.retriesUsed >= 0 ? Math.floor(p.retriesUsed) : 0,
  }
}

export const readPlanGems = (raw: unknown): PlanTier[] => (Array.isArray(raw) ? [...new Set(raw.filter(isTier))] : [])
