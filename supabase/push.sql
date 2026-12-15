-- Push reminders: phone and desktop notifications that arrive even when CoQuest is closed.
-- Run after schema.sql (and after cron.sql if you use reminder emails). Fill in <PROJECT_REF> at the bottom.
-- Needs the pg_cron and pg_net extensions and the 'coquest_cron_secret' Vault secret (see cron.sql).

-- One row per browser that allowed notifications. Only the server reads it; players reach it through
-- the two functions below, never directly.
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 80 and 120),
  auth text not null check (char_length(auth) between 16 and 40),
  tz text not null default 'UTC' check (char_length(tz) <= 64),
  last_push_kind text,
  last_push_day date,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Saves this browser's subscription for the signed-in player. A shared computer moves to whoever signed in last.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_tz text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz text := coalesce(nullif(p_tz, ''), 'UTC');
begin
  if auth.uid() is null then raise exception 'Sign in to turn on push reminders'; end if;
  -- Unknown time zones fall back to UTC rather than failing the reminder run later.
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'UTC'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, tz)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, v_tz)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz;
end;
$$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke all on function public.remove_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- Who gets a push this hour: it is 9:00 (morning), 18:00 (evening) or 21:00 (late, streak holders only) where
-- they live, today's goal is not met yet, and that reminder has not gone out today.
create or replace function public.push_candidates(p_limit integer)
returns table (endpoint text, p256dh text, auth text, kind text, local_day date, streak integer, xp_left integer)
language sql
security definer
set search_path = public
as $$
  with local as (
    select s.*, (now() at time zone s.tz) as local_now
    from public.push_subscriptions s
  ), due as (
    select l.*, l.local_now::date as day,
      case extract(hour from l.local_now)::int when 9 then 'morning' when 18 then 'evening' when 21 then 'last-chance' end as kind
    from local l
  ), scored as (
    select d.endpoint, d.p256dh, d.auth, d.kind, d.day,
      case when (pr.state->>'lastActive') >= to_char(d.day - 1, 'YYYY-MM-DD') then coalesce(p.streak, 0) else 0 end as streak,
      -- progress.state is written by the player, so cast only values of the expected shape: one bad value
      -- must not abort this query for every learner.
      greatest(
        coalesce(case when pr.state->>'dailyGoal' ~ '^[0-9]{1,6}$' then (pr.state->>'dailyGoal')::int end, 20)
        - coalesce(case when pr.state->'days'->to_char(d.day, 'YYYY-MM-DD')->>'xp' ~ '^[0-9]{1,6}$'
            then (pr.state->'days'->to_char(d.day, 'YYYY-MM-DD')->>'xp')::int end, 0),
        0) as xp_left,
      d.last_push_kind, d.last_push_day,
      coalesce(case when jsonb_typeof(pr.state->'profile'->'reminders') = 'boolean'
        then (pr.state->'profile'->'reminders')::boolean end, true) as wants
    from due d
    left join public.profiles p on p.id = d.user_id
    left join public.progress pr on pr.user_id = d.user_id
    where d.kind is not null
  )
  select endpoint, p256dh, auth, kind, day, streak, xp_left
  from scored
  where wants
    and xp_left > 0
    and (kind <> 'last-chance' or streak > 0)
    and not (last_push_kind is not distinct from kind and last_push_day is not distinct from day)
  limit p_limit;
$$;

revoke all on function public.push_candidates(integer) from public, anon, authenticated;
grant execute on function public.push_candidates(integer) to service_role;

-- Every hour, on the hour, so each learner gets their reminder at their own local time.
select cron.schedule(
  'coquest-push',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'coquest_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
