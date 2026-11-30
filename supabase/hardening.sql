-- CoQuest security hardening. Run after schema.sql and rewards.sql (safe to run again).
-- Run it in the Supabase SQL editor before turning cloud mode on (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).

-- ── Profiles: players may only write the columns the app writes ─────────────
-- RLS already limits each player to their own row. Column grants also stop a player from writing
-- server-managed columns such as last_reminder_at (which would let them skip or spam reminders).
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, username, avatar, xp, weekly_xp, week_start, streak, league, updated_at, email_reminders)
  on public.profiles to authenticated;
grant update (username, avatar, xp, weekly_xp, week_start, streak, league, updated_at, email_reminders)
  on public.profiles to authenticated;

-- ── Progress: cap the size of the saved state ──────────────────────────────
-- Stops one account from filling the database with a huge JSON blob. Normal progress is a few KB.
-- NOT VALID: existing rows are not re-checked, only new writes.
alter table public.progress drop constraint if exists progress_state_size;
alter table public.progress add constraint progress_state_size check (pg_column_size(state) <= 1048576) not valid;

-- ── Daily results: the leaderboard name always comes from the player's profile ──
-- Without this, a player could post their time under someone else's username.
create or replace function public.daily_result_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  select p.username into v_name from public.profiles p where p.id = new.user_id;
  if v_name is null then raise exception 'profile_required'; end if;
  new.username := v_name;
  return new;
end;
$$;

revoke all on function public.daily_result_username() from public, anon, authenticated;

drop trigger if exists daily_result_username on public.daily_results;
create trigger daily_result_username
  before insert on public.daily_results
  for each row execute function public.daily_result_username();

-- ── Helper functions: not callable from the browser ───────────────────────
revoke all on function public.check_player_day(date) from public, anon;
grant execute on function public.check_player_day(date) to authenticated;

-- Known limit: XP, streak and league are still computed in the browser and saved to profiles, so a
-- determined player can edit their own leaderboard numbers. Fixing that means moving XP awards into
-- security-definer functions (as rewards.sql does for gems).
