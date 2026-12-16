/**
 * Checks a CoQuest Pro or Max licence key with Polar. Uses Polar's customer-portal endpoint, which
 * needs no secret, so it is safe to call from the browser. The plan comes from which licence-key
 * benefit the key belongs to (POLAR.benefits in src/lib/plans.ts).
 */
import { POLAR } from './plans.ts'
import type { PlanTier } from './types.ts'

const VALIDATE_URL = 'https://api.polar.sh/v1/customer-portal/license-keys/validate'
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/

export type LicenceCheck =
  | { ok: true; tier: PlanTier }
  | { ok: false; reason: 'not_configured' | 'invalid' | 'ended' | 'unknown_plan' | 'network' }

interface PolarConfig { organizationId: string; benefits: Record<PlanTier, string> }

export const cleanKey = (input: string): string => input.trim()

const tierFor = (benefitId: unknown, config: PolarConfig): PlanTier | null =>
  (Object.entries(config.benefits) as [PlanTier, string][]).find(([, id]) => id && id === benefitId)?.[0] ?? null

/** Turns Polar's answer into a plan. Exported for the tests. */
export const readValidation = (status: number, body: unknown, config: PolarConfig, now: Date = new Date()): LicenceCheck => {
  if (status === 404 || status === 422) return { ok: false, reason: 'invalid' }
  if (status < 200 || status >= 300 || !body || typeof body !== 'object') return { ok: false, reason: 'network' }
  const key = body as { status?: unknown; benefit_id?: unknown; expires_at?: unknown }
  const expired = typeof key.expires_at === 'string' && Date.parse(key.expires_at) < now.getTime()
  if (key.status !== 'granted' || expired) return { ok: false, reason: 'ended' }
  const tier = tierFor(key.benefit_id, config)
  return tier ? { ok: true, tier } : { ok: false, reason: 'unknown_plan' }
}

export const checkLicence = async (input: string, config: PolarConfig = POLAR, fetchImpl: typeof fetch = fetch): Promise<LicenceCheck> => {
  if (!config.organizationId) return { ok: false, reason: 'not_configured' }
  const key = cleanKey(input)
  if (!KEY_PATTERN.test(key)) return { ok: false, reason: 'invalid' }
  try {
    const res = await fetchImpl(VALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, organization_id: config.organizationId }),
    })
    const body: unknown = await res.json().catch(() => null)
    return readValidation(res.status, body, config)
  } catch (err) {
    console.warn('Could not reach Polar to check the licence key', err)
    return { ok: false, reason: 'network' }
  }
}

export const LICENCE_MESSAGE: Record<Exclude<LicenceCheck, { ok: true }>['reason'], string> = {
  not_configured: 'Plans are not on sale yet. Check back soon.',
  invalid: 'That key was not found. Copy it exactly from your Polar receipt e-mail.',
  ended: 'This subscription has ended. Subscribe again to switch your plan back on.',
  unknown_plan: 'That key is not for CoQuest Pro or Max.',
  network: 'Could not reach Polar. Check your connection and try again.',
}
