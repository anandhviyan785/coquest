/**
 * GET /api/plan  (Authorization: Bearer <Supabase access token>)
 * Which paid plan the signed-in account has: { success: true, data: { tier: 'pro' | 'max' | null } }.
 */
import { allowRequest, clientIp, fail, ok, upstreamError } from './_http.ts'
import { isConfigured, planFor, readServerConfig, verifyAccount } from './_plans.ts'

const hits = new Map<string, number[]>()

export async function GET(request: Request): Promise<Response> {
  if (!allowRequest(hits, clientIp(request), Date.now())) return fail('rate_limited')
  const config = readServerConfig()
  if (!isConfigured(config)) return fail('not_configured')
  try {
    const account = await verifyAccount(request.headers.get('authorization'), config)
    if (!account) return fail('unauthorized')
    return ok({ tier: await planFor(account, config) })
  } catch (err) {
    console.error('Plan lookup failed', err)
    return fail(upstreamError(err))
  }
}
