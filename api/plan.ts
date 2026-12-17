/**
 * POST /api/plan  { accountId, email }  (plus Authorization: Bearer <Supabase token> when accounts are on a server)
 * Which paid plan the account has: { success: true, data: { tier: 'pro' | 'max' | null } }.
 * A POST so the email never appears in a URL or a log of URLs.
 */
import { allowRequest, clientIp, fail, ok, readJson, reasonOf, upstreamError } from './_http.ts'
import { isConfigured, planFor, readServerConfig, resolveAccount } from './_plans.ts'

const hits = new Map<string, number[]>()

export async function POST(request: Request): Promise<Response> {
  if (!allowRequest(hits, clientIp(request), Date.now())) return fail('rate_limited')
  const config = readServerConfig()
  if (!isConfigured(config)) return fail('not_configured')
  try {
    const account = await resolveAccount(request.headers.get('authorization'), await readJson(request), config)
    if (!account) return fail('unauthorized')
    return ok({ tier: await planFor(account, config) })
  } catch (err) {
    console.error('Plan lookup failed', err)
    return fail(upstreamError(err), reasonOf(err))
  }
}
