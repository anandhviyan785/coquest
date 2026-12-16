/**
 * Runs supabase/analytics.sql in an in-memory Postgres (PGlite) and checks CoQuest's own visitor counter:
 * the starting totals (94 visitors, 245 page views), counting, the abuse limits and the owner key.
 * Also checks the browser-side helpers in src/lib/analytics.ts.
 *   node scripts/test-analytics.ts
 */
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { isBot, trackablePath } from '../src/lib/analytics.ts'
import { parsePublicConfig } from '../src/lib/publicConfig.ts'

let failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` (${JSON.stringify(detail)})`}`)
  if (!ok) failed += 1
}

const db = new PGlite()
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`)
const analyticsSql = readFileSync('supabase/analytics.sql', 'utf8')
await db.exec(analyticsSql)
await db.exec(analyticsSql) // safe to run twice

const OWNER_KEY = 'test-owner-key-0123456789abcdef'
await db.exec(`update public.site_stats_base set owner_key_hash = encode(sha256(convert_to('${OWNER_KEY}', 'UTF8')), 'hex')`)

const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'

const asAnon = (ip = '203.0.113.7') => db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.headers', '{"x-forwarded-for":"${ip}, 10.0.0.1"}', false); set role anon;`)
const asOwner = () => db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`)
const track = (visitor: string, path: string) => db.query('select public.track_page_view($1, $2)', [visitor, path])

interface Stats { visitors: number; pageViews: number; today: { visitors: number; pageViews: number }; daily: { day: string; visitors: number; pageViews: number }[]; topPages: { path: string; pageViews: number }[] }
const stats = async (key = OWNER_KEY): Promise<Stats> => (await db.query<{ s: Stats }>('select public.get_site_stats($1, 30) as s', [key])).rows[0].s
const fails = async (fn: () => Promise<unknown>): Promise<boolean> => fn().then(() => false, () => true)

await asOwner()
const start = await stats()
check('starts from the Vercel totals: 94 visitors and 245 page views', start.visitors === 94 && start.pageViews === 245, start)

await asAnon()
await track(V1, '/')
await track(V1, '/learn')
await track(V2, '/')
await asOwner()
const after = await stats()
check('each new visitor and page view is added on top', after.visitors === 96 && after.pageViews === 248, after)
check("today's numbers count only today", after.today.visitors === 2 && after.today.pageViews === 3, after.today)
check('the daily series covers 30 days and ends with today', after.daily.length === 30 && after.daily[29].pageViews === 3, after.daily.at(-1))
check('top pages are ordered by views', after.topPages[0]?.path === '/' && after.topPages[0]?.pageViews === 2, after.topPages)

await asAnon()
check('a bad path is refused', await fails(() => track(V1, 'https://evil.example/')))
check('a very long path is refused', await fails(() => track(V1, `/${'a'.repeat(300)}`)))
check('the browser cannot read raw page views', await fails(() => db.query('select * from public.page_views')))
check('the browser cannot write the starting totals', await fails(() => db.query('update public.site_stats_base set visitors = 1')))
check('visitors without the owner key cannot read the totals', await fails(() => stats('wrong-key-0123456789abcdef')))
check('an empty or short key is refused', await fails(() => stats('')) && await fails(() => stats('short')))
check('visitors cannot read or change the owner key', await fails(() => db.query('select owner_key_hash from public.site_stats_base')) && await fails(() => db.query("update public.site_stats_base set owner_key_hash = 'x'")))

// One visitor reloading in a loop stops counting after the hourly cap.
await asAnon('198.51.100.9')
for (let i = 0; i < 150; i += 1) await track(V1, '/learn')
await asOwner()
const capped = await stats()
check('one visitor counts at most 120 page views an hour', capped.pageViews - after.pageViews === 120 - 2, capped.pageViews - after.pageViews)

// One address inventing new visitor ids stops adding visitors after the daily cap.
await asAnon('192.0.2.50')
for (let i = 0; i < 40; i += 1) await track(`33333333-3333-4333-8333-${String(i).padStart(12, '0')}`, '/')
await asOwner()
const flooded = await stats()
check('one address adds at most 25 new visitors a day', flooded.visitors - capped.visitors === 25, flooded.visitors - capped.visitors)

// Browser helpers
check('query strings and hashes are dropped from the path', trackablePath('/learn/python?x=1#top') === '/learn/python')
check('lesson ids stay in the path', trackablePath('/lesson/py-1') === '/lesson/py-1')
check('crawlers and test browsers are not counted', isBot('Mozilla/5.0 (compatible; Googlebot/2.1)', false) && isBot('Mozilla/5.0 Chrome/120', true) && isBot('HeadlessChrome/120', false))
check('normal browsers are counted', !isBot('Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36', false))

// Analytics settings
const on = parsePublicConfig({ VITE_ANALYTICS_URL: 'https://abc.supabase.co/', VITE_ANALYTICS_KEY: 'sb_publishable_abc123' })
check('analytics settings turn the counter on without cloud accounts', on.analyticsUrl === 'https://abc.supabase.co' && on.analyticsKey === 'sb_publishable_abc123' && on.supabaseUrl === undefined && on.problems.length === 0, on)
const bad = parsePublicConfig({ VITE_ANALYTICS_URL: 'http://evil.example', VITE_ANALYTICS_KEY: 'service_role' })
check('insecure analytics settings are switched off', bad.analyticsUrl === undefined && bad.problems.length === 2, bad)

if (failed) {
  console.error(`${failed} check(s) failed`)
  process.exit(1)
}
console.log('analytics: all checks passed')
