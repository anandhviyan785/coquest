/**
 * POST /api/checkout  { tier: 'pro' | 'max', accountId, email }  (plus a Supabase token when accounts are on a server)
 * Creates a Polar checkout tied to the account: { success: true, data: { url } }.
 * An account that already subscribes gets 409 { error: 'subscribed', data: { tier } } instead: one
 * subscription per account, until it is cancelled.
 */
import { allowRequest, clientIp, fail, json, ok, readJson, reasonOf, upstreamError } from './_http.ts'
import { checkoutFor, isConfigured, isTier, readServerConfig, resolveAccount } from './_plans.ts'

const hits = new Map<string, number[]>()

const subscribed = (tier: string): Response => json(409, { success: false, data: { tier }, error: 'subscribed' })

export async function POST(request: Request): Promise<Response> {
  if (!allowRequest(hits, clientIp(request), Date.now())) return fail('rate_limited')
  const config = readServerConfig()
  if (!isConfigured(config)) return fail('not_configured')
  const body = await readJson(request)
  const tier = (body as { tier?: unknown } | null)?.tier
  if (!isTier(tier)) return fail('invalid')
  try {
    const account = await resolveAccount(request.headers.get('authorization'), body, config)
    if (!account) return fail('unauthorized')
    const decision = await checkoutFor(account, tier, new URL(request.url).origin, config)
    if (decision.kind === 'subscribed') return subscribed(decision.tier)
    return ok({ url: decision.url })
  } catch (err) {
    console.error('Checkout failed', { tier, err })
    return fail(upstreamError(err), reasonOf(err))
  }
}
