/**
 * Runs the real Supabase SQL (schema, rewards, hardening, xp, xp_catalog) in an in-memory Postgres (PGlite)
 * with a stand-in for Supabase's auth schema, and checks that XP is decided by the server.
 *   node scripts/test-xp.ts
 */
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { LEAGUES, STREAK_REWARDS, XP } from '../src/lib/gamification.ts'
import { MAX_SAVERS, RARITY } from '../src/lib/rewards.ts'

let failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` (${JSON.stringify(detail)})`}`)
  if (!ok) failed += 1
}

const sql = (file: string) => readFileSync(`supabase/${file}`, 'utf8')
const db = new PGlite()

// Supabase stand-ins: roles, the auth schema and auth.uid() read from the request's JWT claim.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`)
await db.exec(sql('schema.sql'))
await db.exec(sql('rewards.sql'))
await db.exec(sql('hardening.sql'))

const LEGACY = '00000000-0000-4000-8000-000000000001'
const ALICE = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'
await db.exec(`insert into auth.users (id) values ('${LEGACY}'), ('${ALICE}'), ('${BOB}')`)

// A player from before server XP: 500 XP, a 9-day streak, one Daily Rewards claim and the 7-day streak reward collected.
await db.exec(`
  insert into public.profiles (id, username, xp, weekly_xp, week_start, streak) values ('${LEGACY}', 'legacy_ada', 500, 40, current_date - (extract(isodow from current_date)::integer - 1), 9);
  insert into public.progress (user_id, state) values ('${LEGACY}', '{"streakRewards":[7]}');
  insert into public.reward_claims (user_id, day, cycle_day, rarity, xp, gems, savers) values ('${LEGACY}', current_date - 3, 1, 'rare', 15, 5, 0);
`)

await db.exec(sql('xp.sql'))
await db.exec(sql('xp_catalog.sql'))

const one = async <T>(query: string, params: unknown[] = []): Promise<T> => (await db.query<T>(query, params)).rows[0]
const profile = (id: string) => one<{ xp: number; weekly_xp: number; streak: number; league: string }>('select xp, weekly_xp, streak, league from public.profiles where id = $1', [id])

const legacy = await profile(LEGACY)
check('existing players keep their XP', legacy.xp === 500, legacy)
check('existing players keep their streak', legacy.streak === 9, legacy)
check('existing players keep their league', legacy.league === 'silver', legacy)
check("existing players keep this week's XP", legacy.weekly_xp === 40 + (await one<{ w: number }>(`select coalesce(sum(xp), 0)::int as w from public.reward_claims where day >= current_date - (extract(isodow from current_date)::integer - 1)`)).w, legacy)

// Everything below runs as a signed-in player, like a browser request.
const as = async (user: string) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`)
}
const award = async (kind: string, ref: string, opts: { day?: string; perfect?: boolean; xp?: number } = {}) =>
  one<{ awarded: number; xp: number; weekly_xp: number; league: string }>(
    `select * from public.award_xp($1, $2, coalesce($3::date, current_date), $4, $5)`,
    [kind, ref, opts.day ?? null, opts.perfect ?? false, opts.xp ?? null],
  )
const fails = async (query: string, params: unknown[] = []): Promise<string> => {
  try {
    await db.query(query, params)
    return ''
  } catch (err) {
    return (err as Error).message
  }
}

await as(ALICE)
check('awards need a profile first', (await fails(`select * from public.award_xp('lesson', 'py-1-1', current_date)`)).includes('profile_required'))
await db.exec(`insert into public.profiles (id, username, xp, weekly_xp, streak, league) values ('${ALICE}', 'alice', 99999, 99999, 365, 'master')`)
let alice = await profile(ALICE)
check('a new profile cannot claim XP, streak or league', alice.xp === 0 && alice.weekly_xp === 0 && alice.streak === 0 && alice.league === 'bronze', alice)

const firstLesson = await award('lesson', 'py-1-1', { perfect: true })
check('first clear of a lesson pays lesson + perfect bonus', firstLesson.awarded === XP.lesson + XP.perfectBonus, firstLesson)
const replay = await award('lesson', 'py-1-1', { perfect: true })
check('replaying a lesson pays the replay amount only', replay.awarded === XP.lessonReplay, replay)
check('unknown lessons are refused', (await fails(`select * from public.award_xp('lesson', 'made-up-lesson', current_date)`)).includes('invalid_input'))

const boss = await one<{ ref: string; xp: number }>(`select ref, xp from public.xp_catalog where kind = 'boss' limit 1`).catch(async () => {
  await db.exec('reset role')
  return one<{ ref: string; xp: number }>(`select ref, xp from public.xp_catalog where kind = 'boss' limit 1`)
})
await as(ALICE)
const bossWin = await award('boss', boss.ref)
check('first boss win pays the catalog amount', bossWin.awarded === boss.xp, { bossWin, boss })
check('a boss rematch pays the rematch amount', (await award('boss', boss.ref)).awarded === XP.bossRematch)

check('the Daily Challenge pays by difficulty', (await award('daily', 'Hard')).awarded === XP.daily.Hard)
check('the Daily Challenge pays once a day', (await award('daily', 'Hard')).awarded === 0)
check('made-up difficulties are refused', (await fails(`select * from public.award_xp('daily', 'Impossible', current_date)`)).includes('invalid_input'))

let duelXp = 0
for (let i = 0; i < 25; i += 1) duelXp += (await award('duel', 'win')).awarded
check('duel XP is capped per day', duelXp === 20 * XP.duelWin, duelXp)

const chest = await award('chest', 'legendary:chest-1', { xp: 100000 })
check('chest XP is held to its rarity range', chest.awarded === RARITY.legendary.xp[1], chest)
check('a chest pays once', (await award('chest', 'legendary:chest-1', { xp: 70 })).awarded === 0)
check('unknown chest rarities are refused', (await fails(`select * from public.award_xp('chest', 'mythic:x', current_date, false, 50)`)).includes('invalid_input'))
check('days far from today are refused', (await fails(`select * from public.award_xp('lesson', 'py-1-2', current_date - 5)`)).includes('invalid_day'))

alice = await profile(ALICE)
const expected = XP.lesson + XP.perfectBonus + XP.lessonReplay + boss.xp + XP.bossRematch + XP.daily.Hard + 20 * XP.duelWin + RARITY.legendary.xp[1]
check('profile XP is the sum of server awards', alice.xp === expected && alice.weekly_xp === expected, { alice, expected })

await db.exec(`update public.profiles set xp = 1000000, weekly_xp = 1000000, league = 'master', streak = 400 where id = '${ALICE}'`)
alice = await profile(ALICE)
check('writing XP or league from the browser changes nothing', alice.xp === expected && alice.league !== 'master', alice)
check('the streak cannot exceed recorded activity', alice.streak === 1, alice)

check('players cannot write XP events directly', (await fails(`insert into public.xp_events (user_id, kind, ref, day, xp) values ('${ALICE}', 'lesson', 'x', current_date, 5000)`)).includes('permission denied'))
check('the catalog cannot be changed from the browser', (await fails(`update public.xp_catalog set xp = 1000`)).includes('permission denied'))
await as(BOB)
check("players cannot read others' XP events", (await one<{ n: number }>(`select count(*)::int as n from public.xp_events`)).n === 0)

// Daily Rewards XP (decided in rewards.sql) also counts.
await as(ALICE)
const before = (await profile(ALICE)).xp
const claim = await one<{ xp: number }>(`select * from public.claim_daily_reward(current_date)`)
check('Daily Rewards XP is added by the server', (await profile(ALICE)).xp === before + claim.xp)

// Streak milestones: seven days of recorded activity pays the 7-day reward once.
await db.exec('reset role')
for (let d = 1; d <= 6; d += 1) await db.exec(`insert into public.xp_events (user_id, kind, ref, day, xp) values ('${ALICE}', 'duel', 'win', current_date - ${d}, 0)`)
await as(ALICE)
await award('lesson', 'py-1-2')
await db.exec(`update public.profiles set streak = 7 where id = '${ALICE}'`)
const streakPaid = await one<{ n: number; xp: number }>(`select count(*)::int as n, coalesce(sum(xp), 0)::int as xp from public.xp_events where kind = 'streak' and ref = '7'`)
check('the 7-day streak reward is paid once by the server', streakPaid.n === 1 && streakPaid.xp === STREAK_REWARDS[0].xp, streakPaid)
check('an honest streak is kept', (await profile(ALICE)).streak === 7)

await as(LEGACY)
await award('lesson', 'py-1-3')
await db.exec('reset role')
const legacyStreak = await one<{ n: number; xp: number }>(`select count(*)::int as n, coalesce(sum(xp), 0)::int as xp from public.xp_events where user_id = '${LEGACY}' and kind = 'streak' and ref = '7'`)
check('a streak reward collected before the switch is not paid twice', legacyStreak.n === 1 && legacyStreak.xp === 0, legacyStreak)
check('existing players keep their streak after playing', (await profile(LEGACY)).streak === 9)

// Constants match the browser's.
await db.exec('reset role')
for (const league of LEAGUES) {
  const got = (await one<{ l: string }>('select public.xp_league($1) as l', [league.minXp])).l
  check(`league at ${league.minXp} XP is ${league.id}`, got === league.id, got)
}
const sqlText = sql('xp.sql')
check('the streak gap allowance matches MAX_SAVERS', sqlText.includes(`c_max_gap constant integer := ${MAX_SAVERS};`))
check('streak rewards match STREAK_REWARDS', sqlText.includes(STREAK_REWARDS.map((r) => `(${r.days}, ${r.xp})`).join(', ')))
check('chest ranges match RARITY', sqlText.includes((['rare', 'epic', 'legendary'] as const).map((r) => `('${r}', ${RARITY[r].xp[0]}, ${RARITY[r].xp[1]})`).join(', ')))

// Running the files again must not double anyone's XP.
const totalsBefore = await one<{ s: number }>('select sum(xp)::int as s from public.profiles')
await db.exec(sql('xp.sql'))
await db.exec(sql('xp_catalog.sql'))
const totalsAfter = await one<{ s: number }>('select sum(xp)::int as s from public.profiles')
check('running xp.sql again changes no totals', totalsBefore.s === totalsAfter.s, { totalsBefore, totalsAfter })

await db.close()
if (failed) {
  console.error(`${failed} check(s) failed`)
  process.exit(1)
}
console.log('all XP checks passed')
