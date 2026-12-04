-- CoQuest special badges and owner gifts. Run after xp.sql (safe to run again).
--
-- Badges are given only by the owner (from the SQL editor); players can read everyone's badges
-- but cannot give themselves one. Gift XP lands in xp_events like every other award, so the
-- profiles trigger in xp.sql keeps XP, weekly XP and league consistent.

create table if not exists public.player_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge text not null check (badge in ('first_user')),
  given_at timestamptz not null default now(),
  primary key (user_id, badge)
);

alter table public.player_badges enable row level security;
revoke all on public.player_badges from anon, authenticated;
grant select on public.player_badges to authenticated;
drop policy if exists "badges are readable by signed-in players" on public.player_badges;
create policy "badges are readable by signed-in players" on public.player_badges for select to authenticated using (true);

-- Owner gifts of XP: one extra xp_events kind, paid once per gift reference.
alter table public.xp_events drop constraint if exists xp_events_kind_check;
alter table public.xp_events add constraint xp_events_kind_check
  check (kind in ('opening', 'lesson', 'lesson_replay', 'boss', 'boss_rematch', 'daily', 'duel', 'chest', 'streak', 'reward', 'puzzle', 'gift'));
create unique index if not exists xp_events_gift_once on public.xp_events (user_id, ref) where kind = 'gift';
