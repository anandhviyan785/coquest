/**
 * Runs the real Supabase SQL plus supabase/badges.sql in an in-memory Postgres (PGlite) and checks that
 * badges are owner-only and gift XP lands on the profile.
 *   node scripts/test-badges.ts [path/to/one-off-gift.sql]
 * With a gift file, it also runs that file against a player called 1stuserever and checks the result.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const sql = (file: string) => readFileSync(`supabase/${file}`, 'utf8')
const db = new PGlite()
const FIRST = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`)
for (const file of ['schema.sql', 'rewards.sql', 'hardening.sql', 'xp.sql', 'xp_catalog.sql', 'badges.sql', 'badges.sql']) await db.exec(sql(file))
await db.exec(`
  insert into auth.users (id) values ('${FIRST}'), ('${OTHER}');
  insert into public.profiles (id, username) values ('${FIRST}', '1stuserever'), ('${OTHER}', 'someone');
  insert into public.progress (user_id, state) values ('${FIRST}', '{"gems": 25, "gemLog": [{"at": "2026-12-01T00:00:00Z", "amount": 5, "reason": "old"}]}');
`)

let passed = 0
const test = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn()
    passed += 1
  } catch (err) {
    console.error(`FAIL ${name}`)
    throw err
  }
}

const asPlayer = async <T>(id: string, fn: () => Promise<T>): Promise<T> => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${id}', false);`)
  try {
    return await fn()
  } finally {
    await db.exec('reset role;')
  }
}

await test('a player cannot give themselves a badge', async () => {
  await assert.rejects(asPlayer(OTHER, () => db.exec(`insert into public.player_badges (user_id, badge) values ('${OTHER}', 'first_user')`)))
})

await test('only known badges exist', async () => {
  await assert.rejects(db.exec(`insert into public.player_badges (user_id, badge) values ('${OTHER}', 'made_up')`))
})

await test('gift XP is counted once and lands on the profile', async () => {
  const gift = `insert into public.xp_events (user_id, kind, ref, day, xp) values ('${OTHER}', 'gift', 'test', current_date - 30, 500) on conflict do nothing; select public.xp_touch_profile('${OTHER}');`
  await db.exec(gift)
  await db.exec(gift)
  const { rows } = await db.query<{ xp: number; weekly_xp: number }>(`select xp, weekly_xp from public.profiles where id = '${OTHER}'`)
  assert.equal(rows[0].xp, 500)
  assert.equal(rows[0].weekly_xp, 0)
})

const giftFile = process.argv[2]
if (giftFile) {
  await test('the one-off gift gives gems, XP and the badge exactly once', async () => {
    const script = readFileSync(giftFile, 'utf8')
    await db.exec(script)
    await db.exec(script)
    const { rows } = await db.query<{ xp: number; league: string; gems: number; badge: string; log: string }>(`
      select p.xp, p.league, (g.state->>'gems')::integer as gems, b.badge, g.state->'gemLog'->0->>'reason' as log
        from public.profiles p join public.progress g on g.user_id = p.id left join public.player_badges b on b.user_id = p.id
       where p.id = '${FIRST}'`)
    assert.deepEqual({ ...rows[0] }, { xp: 10_000_000, league: 'master', gems: 1_000_025, badge: 'first_user', log: 'Gift: first ever player' })
    await asPlayer(OTHER, async () => {
      const seen = await db.query(`select badge from public.player_badges where user_id = '${FIRST}'`)
      assert.equal(seen.rows.length, 1, 'other players can see the badge')
    })
  })
}

console.log(`badges: ${passed} tests passed`)
