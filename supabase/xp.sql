-- CoQuest server-side XP. Run after schema.sql, rewards.sql and hardening.sql, then xp_catalog.sql (safe to run again).
--
-- XP is decided here, not in the browser. Every award is a row in xp_events, written only by the functions
-- below, with fixed amounts, once-only rules and daily caps. A player's XP, weekly XP and league on
-- public.profiles are always recalculated from those rows, whatever the browser sends, and the streak shown
-- on leaderboards can never be longer than the player's recorded activity allows.
--
-- The amounts mirror src/lib/gamification.ts and src/lib/rewards.ts (scripts/test-xp.ts checks they match).

-- ── Tables ─────────────────────────────────────────────────────────────────
create table if not exists public.xp_catalog (
  kind text not null check (kind in ('lesson', 'boss')),
  ref text not null check (char_length(ref) <= 80),
  xp integer not null check (xp between 0 and 1000),
  primary key (kind, ref)
);

create table if not exists public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('opening', 'lesson', 'lesson_replay', 'boss', 'boss_rematch', 'daily', 'duel', 'chest', 'streak', 'reward', 'puzzle')),
  ref text not null default '' check (char_length(ref) <= 80),
  day date not null,
  xp integer not null check (xp >= 0),
  -- Only the one-off 'opening' row uses this: the streak a player already had when server XP was switched on.
  streak_credit integer not null default 0 check (streak_credit >= 0),
  created_at timestamptz not null default now()
);

-- Things that can only ever pay out once per player, and the Daily Challenge once per day.
create unique index if not exists xp_events_once on public.xp_events (user_id, kind, ref)
  where kind in ('opening', 'lesson', 'boss', 'chest', 'streak', 'reward', 'puzzle');
create unique index if not exists xp_events_daily_once on public.xp_events (user_id, day) where kind = 'daily';
create index if not exists xp_events_user_day_idx on public.xp_events (user_id, day);

alter table public.xp_catalog enable row level security;
alter table public.xp_events enable row level security;
revoke all on public.xp_catalog from anon, authenticated;
revoke all on public.xp_events from anon, authenticated;
grant select on public.xp_events to authenticated;
drop policy if exists "players read their own xp events" on public.xp_events;
create policy "players read their own xp events" on public.xp_events for select to authenticated using ((select auth.uid()) = user_id);

-- ── Rules ──────────────────────────────────────────────────────────────────
create or replace function public.xp_week_start(p_day date)
returns date
language sql
immutable
as $$
  select p_day - (extract(isodow from p_day)::integer - 1);
$$;

create or replace function public.xp_league(p_xp integer)
returns text
language sql
immutable
as $$
  select case
    when p_xp >= 10000 then 'master'
    when p_xp >= 6000 then 'diamond'
    when p_xp >= 3000 then 'platinum'
    when p_xp >= 1200 then 'gold'
    when p_xp >= 400 then 'silver'
    else 'bronze'
  end;
$$;

-- The longest streak the recorded activity supports on p_today: active days counted back from the latest,
-- allowing gaps of up to 5 missed days (the most streak savers a player can hold).
create or replace function public.xp_streak_bound(p_user uuid, p_today date)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c_max_gap constant integer := 5;
  v_prev date := null;
  v_count integer := 0;
  r record;
begin
  for r in
    select e.day, max(e.streak_credit) as credit
    from public.xp_events e
    where e.user_id = p_user
      and e.day <= p_today
      and e.kind in ('opening', 'lesson', 'lesson_replay', 'boss', 'boss_rematch', 'daily', 'duel', 'puzzle')
      and (e.kind <> 'opening' or e.streak_credit > 0)
    group by e.day
    order by e.day desc
  loop
    if (coalesce(v_prev, p_today) - r.day - 1) > c_max_gap then exit; end if;
    v_count := v_count + greatest(1, r.credit);
    v_prev := r.day;
  end loop;
  return v_count;
end;
$$;

-- Profiles: XP, weekly XP, week and league always come from xp_events; the streak is capped by the activity record.
create or replace function public.profiles_derive_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week date := public.xp_week_start(current_date);
begin
  select coalesce(sum(e.xp), 0), coalesce(sum(e.xp) filter (where e.day >= v_week), 0)
    into new.xp, new.weekly_xp
    from public.xp_events e
    where e.user_id = new.id;
  new.week_start := v_week;
  new.league := public.xp_league(new.xp);
  -- One day of slack: a player ahead of UTC may already be on tomorrow's date.
  new.streak := least(greatest(coalesce(new.streak, 0), 0), public.xp_streak_bound(new.id, current_date + 1));
  return new;
end;
$$;

-- Recalculates a player's profile after their XP changes.
create or replace function public.xp_touch_profile(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set updated_at = now() where id = p_user;
$$;

-- Daily Rewards and Daily Puzzle XP (already decided server-side in rewards.sql) also land in xp_events.
create or replace function public.xp_from_rewards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.xp_events (user_id, kind, ref, day, xp)
  values (new.user_id, case when tg_table_name = 'reward_claims' then 'reward' else 'puzzle' end, new.day::text, new.day, new.xp)
  on conflict do nothing;
  perform public.xp_touch_profile(new.user_id);
  return new;
end;
$$;

-- Streak milestone XP (7, 30 and 100 days), paid once each when the recorded activity reaches them.
create or replace function public.xp_streak_rewards(p_user uuid, p_day date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bound integer := public.xp_streak_bound(p_user, p_day);
  m record;
begin
  for m in select * from (values (7, 50), (30, 200), (100, 1000)) as t(days, xp) loop
    if v_bound >= m.days then
      insert into public.xp_events (user_id, kind, ref, day, xp) values (p_user, 'streak', m.days::text, p_day, m.xp) on conflict do nothing;
    end if;
  end loop;
end;
$$;

-- ── Awarding XP ────────────────────────────────────────────────────────────
-- Called by the browser after a lesson, boss battle, Daily Challenge, duel or bonus chest.
-- Returns what was actually awarded (0 when a cap or once-only rule applies) and the new totals.
create or replace function public.award_xp(p_kind text, p_ref text, p_day date, p_perfect boolean default false, p_xp integer default null)
returns table (awarded integer, xp integer, weekly_xp integer, league text)
language plpgsql
security definer
set search_path = public
as $$
declare
  c_first_clears_per_day constant integer := 50;
  c_replays_per_day constant integer := 30;
  c_duels_per_day constant integer := 20;
  c_chests_per_day constant integer := 8;
  v_user uuid := auth.uid();
  v_base integer;
  v_kind text;
  v_xp integer := 0;
  v_count integer;
  v_lo integer;
  v_hi integer;
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  perform public.check_player_day(p_day);
  if p_ref is null or char_length(p_ref) > 80 then raise exception 'invalid_input'; end if;
  if not exists (select 1 from public.profiles p where p.id = v_user) then raise exception 'profile_required'; end if;

  if p_kind in ('lesson', 'boss') then
    select c.xp into v_base from public.xp_catalog c where c.kind = p_kind and c.ref = p_ref;
    if v_base is null then raise exception 'invalid_input'; end if;
    if not exists (select 1 from public.xp_events e where e.user_id = v_user and e.kind = p_kind and e.ref = p_ref) then
      select count(*) into v_count from public.xp_events e where e.user_id = v_user and e.day = p_day and e.kind in ('lesson', 'boss');
      if v_count < c_first_clears_per_day then
        v_kind := p_kind;
        v_xp := v_base + case when p_kind = 'lesson' and coalesce(p_perfect, false) then 10 else 0 end;
      end if;
    else
      select count(*) into v_count from public.xp_events e where e.user_id = v_user and e.day = p_day and e.kind in ('lesson_replay', 'boss_rematch');
      if v_count < c_replays_per_day then
        v_kind := case when p_kind = 'lesson' then 'lesson_replay' else 'boss_rematch' end;
        v_xp := case when p_kind = 'lesson' then 5 else 10 end;
      end if;
    end if;
  elsif p_kind = 'daily' then
    v_xp := case p_ref when 'Easy' then 30 when 'Medium' then 45 when 'Hard' then 60 else null end;
    if v_xp is null then raise exception 'invalid_input'; end if;
    if exists (select 1 from public.xp_events e where e.user_id = v_user and e.day = p_day and e.kind = 'daily') then v_xp := 0; else v_kind := 'daily'; end if;
  elsif p_kind = 'duel' then
    v_xp := case p_ref when 'win' then 40 when 'play' then 10 else null end;
    if v_xp is null then raise exception 'invalid_input'; end if;
    select count(*) into v_count from public.xp_events e where e.user_id = v_user and e.day = p_day and e.kind = 'duel';
    if v_count < c_duels_per_day then v_kind := 'duel'; else v_xp := 0; end if;
  elsif p_kind = 'chest' then
    -- p_ref is "<rarity>:<chest id>"; the amount is held to that rarity's range.
    select lo, hi into v_lo, v_hi from (values ('rare', 10, 20), ('epic', 25, 40), ('legendary', 60, 90)) as r(rarity, lo, hi)
      where r.rarity = split_part(p_ref, ':', 1);
    if v_lo is null or p_xp is null then raise exception 'invalid_input'; end if;
    select count(*) into v_count from public.xp_events e where e.user_id = v_user and e.day = p_day and e.kind = 'chest';
    if v_count < c_chests_per_day and not exists (select 1 from public.xp_events e where e.user_id = v_user and e.kind = 'chest' and e.ref = p_ref) then
      v_kind := 'chest';
      v_xp := least(greatest(p_xp, v_lo), v_hi);
    end if;
  else
    raise exception 'invalid_input';
  end if;

  if v_kind is null then
    v_xp := 0;
  else
    begin
      insert into public.xp_events (user_id, kind, ref, day, xp) values (v_user, v_kind, p_ref, p_day, v_xp);
    exception when unique_violation then
      v_xp := 0; -- a double submit raced this one
    end;
    if v_kind <> 'chest' then perform public.xp_streak_rewards(v_user, p_day); end if;
  end if;

  perform public.xp_touch_profile(v_user);
  return query select v_xp, p.xp, p.weekly_xp, p.league from public.profiles p where p.id = v_user;
end;
$$;

revoke all on function public.award_xp(text, text, date, boolean, integer) from public, anon;
grant execute on function public.award_xp(text, text, date, boolean, integer) to authenticated;
revoke all on function public.xp_streak_bound(uuid, date) from public, anon, authenticated;
revoke all on function public.xp_touch_profile(uuid) from public, anon, authenticated;
revoke all on function public.xp_streak_rewards(uuid, date) from public, anon, authenticated;
revoke all on function public.xp_from_rewards() from public, anon, authenticated;
revoke all on function public.profiles_derive_stats() from public, anon, authenticated;

-- ── Carry over existing players (once) ──────────────────────────────────────
-- Players keep the XP, weekly XP and streak they had. Their earlier XP becomes two 'opening' rows (this
-- week's part, dated today and carrying the streak, and the rest, dated before this week), not counting the
-- Daily Rewards and Daily Puzzle XP added separately below. Streak milestones already collected are marked paid.
-- Runs only the first time (before the profile trigger below exists), so running this file again changes nothing.
do $migrate$
declare
  v_week date := public.xp_week_start(current_date);
begin
  if exists (select 1 from pg_trigger where tgname = 'profiles_derive_stats') then return; end if;

  with base as (
    select p.id, p.streak,
           greatest(0, p.xp
             - coalesce((select sum(r.xp) from public.reward_claims r where r.user_id = p.id), 0)
             - coalesce((select sum(z.xp) from public.puzzle_results z where z.user_id = p.id), 0)) as earlier,
           case when p.week_start = v_week then greatest(0, least(p.weekly_xp, p.xp)
             - coalesce((select sum(r.xp) from public.reward_claims r where r.user_id = p.id and r.day >= v_week), 0)
             - coalesce((select sum(z.xp) from public.puzzle_results z where z.user_id = p.id and z.day >= v_week), 0)) else 0 end as this_week
    from public.profiles p
    where not exists (select 1 from public.xp_events e where e.user_id = p.id and e.kind = 'opening')
  )
  insert into public.xp_events (user_id, kind, ref, day, xp, streak_credit)
  select id, 'opening', 'week', current_date, least(this_week, earlier), streak from base
  union all
  select id, 'opening', '', v_week - 1, earlier - least(this_week, earlier), 0 from base;

  insert into public.xp_events (user_id, kind, ref, day, xp)
  select r.user_id, 'reward', r.day::text, r.day, r.xp from public.reward_claims r
  where not exists (select 1 from public.xp_events e where e.user_id = r.user_id and e.kind = 'reward' and e.ref = r.day::text);

  insert into public.xp_events (user_id, kind, ref, day, xp)
  select z.user_id, 'puzzle', z.day::text, z.day, z.xp from public.puzzle_results z
  where not exists (select 1 from public.xp_events e where e.user_id = z.user_id and e.kind = 'puzzle' and e.ref = z.day::text);

  insert into public.xp_events (user_id, kind, ref, day, xp)
  select pr.user_id, 'streak', m.days::text, current_date, 0
  from public.progress pr
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(pr.state->'streakRewards') = 'array' then pr.state->'streakRewards' else '[]'::jsonb end) as m(days)
  where m.days in ('7', '30', '100')
    and not exists (select 1 from public.xp_events e where e.user_id = pr.user_id and e.kind = 'streak' and e.ref = m.days);
end
$migrate$;

-- ── Triggers ───────────────────────────────────────────────────────────────
drop trigger if exists profiles_derive_stats on public.profiles;
create trigger profiles_derive_stats before insert or update on public.profiles
  for each row execute function public.profiles_derive_stats();

drop trigger if exists reward_claims_xp on public.reward_claims;
create trigger reward_claims_xp after insert on public.reward_claims
  for each row execute function public.xp_from_rewards();

drop trigger if exists puzzle_results_xp on public.puzzle_results;
create trigger puzzle_results_xp after insert on public.puzzle_results
  for each row execute function public.xp_from_rewards();

-- Bring every profile in line with the ledger now.
update public.profiles set updated_at = updated_at;
