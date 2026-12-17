/**
 * Talks to CoQuest's own plan API (api/plan.ts and api/checkout.ts). The plan belongs to the signed-in
 * account, so every call carries the Supabase session token; the server checks it and asks Polar.
 * Pure apart from fetch, so scripts/test-plans.ts can run it in Node.
 */
import type { PlanTier } from './types.ts'

export type PlanApiError = 'signed_out' | 'not_configured' | 'network' | 'unavailable' | 'polar_access'
export type PlanLookup = { ok: true; tier: PlanTier | null } | { ok: false; reason: PlanApiError }
export type CheckoutStart = { ok: true; url: string } | { ok: false; reason: PlanApiError }

export const PLAN_ERROR_MESSAGE: Record<PlanApiError, string> = {
  signed_out: 'Sign in to your CoQuest account to subscribe.',
  not_configured: 'Subscriptions are not available yet. Please try again later.',
  network: 'Could not reach CoQuest. Check your connection and try again.',
  unavailable: 'Subscriptions are not available right now. Please try again in a moment.',
  polar_access: 'CoQuest cannot read subscriptions from Polar yet: its Polar access token is missing a permission (checkouts:write and customers:read are needed).',
}

interface Envelope { success?: unknown; data?: { tier?: unknown; url?: unknown } | null; error?: unknown }

const failure = (status: number, body: Envelope | null): PlanApiError => {
  if (status === 401 || body?.error === 'unauthorized') return 'signed_out'
  if (body?.error === 'not_configured') return 'not_configured'
  if (body?.error === 'polar_access') return 'polar_access'
  return 'unavailable'
}

/** Turns /api/plan's answer into a plan. Anything unexpected is treated as "could not check". */
export const readPlanResponse = (status: number, body: unknown): PlanLookup => {
  const env = (body && typeof body === 'object' ? body : null) as Envelope | null
  if (status !== 200 || env?.success !== true) return { ok: false, reason: failure(status, env) }
  const tier = env.data?.tier
  if (tier === null || tier === 'pro' || tier === 'max') return { ok: true, tier }
  return { ok: false, reason: 'unavailable' }
}

const call = async (fetchImpl: typeof fetch, path: string, token: string, init: RequestInit = {}) => {
  const res = await fetchImpl(path, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

/** Asks which plan the signed-in account pays for. */
export async function fetchAccountPlan(token: string | null, fetchImpl: typeof fetch = fetch): Promise<PlanLookup> {
  if (!token) return { ok: false, reason: 'signed_out' }
  try {
    const { status, body } = await call(fetchImpl, '/api/plan', token)
    return readPlanResponse(status, body)
  } catch (err) {
    console.warn('Could not check the CoQuest plan', err)
    return { ok: false, reason: 'network' }
  }
}

const POLAR_PAGE = /^https:\/\/([a-z0-9-]+\.)*polar\.sh\//

/** Creates a Polar checkout for this account. Only a polar.sh page is ever returned. */
export async function requestCheckout(tier: PlanTier, token: string | null, fetchImpl: typeof fetch = fetch): Promise<CheckoutStart> {
  if (!token) return { ok: false, reason: 'signed_out' }
  try {
    const { status, body } = await call(fetchImpl, '/api/checkout', token, { method: 'POST', body: JSON.stringify({ tier }) })
    const env = (body && typeof body === 'object' ? body : null) as Envelope | null
    const url = env?.data?.url
    if (status === 200 && env?.success === true && typeof url === 'string' && POLAR_PAGE.test(url)) return { ok: true, url }
    return { ok: false, reason: status === 200 ? 'unavailable' : failure(status, env) }
  } catch (err) {
    console.error('Could not start the CoQuest checkout', err)
    return { ok: false, reason: 'network' }
  }
}
