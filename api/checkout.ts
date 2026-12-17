/**
 * POST /api/checkout  { tier: 'pro' | 'max' }  (Authorization: Bearer <Supabase access token>)
 * Creates a Polar checkout tied to the signed-in account: { success: true, data: { url } }.
 */
import { allowRequest, clientIp, fail, ok, upstreamError } from './_http.ts'
import { createCheckout, isConfigured, isTier, readServerConfig, verifyAccount } from './_plans.ts'

const hits = new Map<string, number[]>()

const readTier = async (request: Request): Promise<unknown> => {
  try {
    return ((await request.json()) as { tier?: unknown }).tier
  } catch {
    return null
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!allowRequest(hits, clientIp(request), Date.now())) return fail('rate_limited')
  const config = readServerConfig()
  if (!isConfigured(config)) return fail('not_configured')
  const tier = await readTier(request)
  if (!isTier(tier)) return fail('invalid')
  try {
    const account = await verifyAccount(request.headers.get('authorization'), config)
    if (!account) return fail('unauthorized')
    return ok({ url: await createCheckout(account, tier, new URL(request.url).origin, config) })
  } catch (err) {
    console.error('Checkout failed', { tier, err })
    return fail(upstreamError(err))
  }
}
