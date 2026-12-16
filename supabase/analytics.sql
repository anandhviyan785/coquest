-- CoQuest's own web analytics: all-time visitors and page views, without Vercel Pro.
-- The totals start from what Vercel counted before this existed (94 visitors, 245 page views) and every
-- new visitor and page view is added on top. Safe to run again: it never resets the counts.
--
-- It runs in its own Supabase project (VITE_ANALYTICS_URL / VITE_ANALYTICS_KEY), separate from accounts.
-- Setup (once, in that project's SQL editor):
--   1. Run this whole file.
--   2. Choose the owner key that opens the dashboard at /analytics (only its hash is stored):
--        update public.site_stats_base set owner_key_hash = encode(sha256(convert_to('YOUR-LONG-RANDOM-KEY', 'UTF8')), 'hex');
--
-- What is stored: a random visitor id made by the browser (no name, no account), the page path and the time.
-- IP addresses are never stored; a salted hash of one is kept for two days only, to stop one address
-- inventing thousands of visitors.

-- ── Tables ──────────────────────────────────────────────────────────────────
create table if not exists public.site_stats_base (
  id boolean primary key default true check (id),
  visitors integer not null check (visitors >= 0),
  page_views integer not null check (page_views >= 0),
  salt text not null default gen_random_uuid()::text,
  owner_key_hash text
);
alter table public.site_stats_base add column if not exists owner_key_hash text;
insert into public.site_stats_base (id, visitors, page_views) values (true, 94, 245) on conflict (id) do nothing;

create table if not exists public.site_visitors (
  visitor_id uuid primary key,
  first_seen timestamptz not null default now()
);

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  visitor_id uuid not null references public.site_visitors (visitor_id) on delete cascade,
  path text not null check (length(path) <= 200 and path ~ '^/[A-Za-z0-9/_.~%-]*$'),
  viewed_at timestamptz not null default now()
);
create index if not exists page_views_viewed_at on public.page_views (viewed_at);
create index if not exists page_views_visitor_time on public.page_views (visitor_id, viewed_at);

create table if not exists public.visitor_ip_days (
  ip_hash text not null,
  day date not null,
  new_visitors integer not null default 0,
  primary key (ip_hash, day)
);

-- Nothing here is readable or writable from the browser; only the two functions below touch it.
alter table public.site_stats_base enable row level security;
alter table public.site_visitors enable row level security;
alter table public.page_views enable row level security;
alter table public.visitor_ip_days enable row level security;
revoke all on public.site_stats_base, public.site_visitors, public.page_views, public.visitor_ip_days
  from anon, authenticated;

-- ── Counting a page view (called by every visitor's browser) ───────────────
create or replace function public.track_page_view(p_visitor uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c_max_views_per_hour constant integer := 120;
  c_max_new_visitors_per_ip_day constant integer := 25;
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_ip text;
  v_new integer;
begin
  if p_visitor is null or p_path is null or length(p_path) > 200 or p_path !~ '^/[A-Za-z0-9/_.~%-]*$' then
    raise exception 'invalid_page_view' using errcode = '22023';
  end if;

  if not exists (select 1 from site_visitors where visitor_id = p_visitor) then
    v_ip := nullif(trim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), '');
    if v_ip is not null then
      delete from visitor_ip_days where day < v_day - 1;
      insert into visitor_ip_days (ip_hash, day, new_visitors)
      values (encode(sha256(convert_to((select salt from site_stats_base where id) || v_ip, 'UTF8')), 'hex'), v_day, 1)
      on conflict (ip_hash, day) do update set new_visitors = visitor_ip_days.new_visitors + 1
      returning new_visitors into v_new;
      if v_new > c_max_new_visitors_per_ip_day then return; end if;
    end if;
    insert into site_visitors (visitor_id) values (p_visitor) on conflict do nothing;
  elsif (select count(*) from page_views where visitor_id = p_visitor and viewed_at > now() - interval '1 hour') >= c_max_views_per_hour then
    return;
  end if;

  insert into page_views (visitor_id, path) values (p_visitor, p_path);
end;
$$;

revoke all on function public.track_page_view(uuid, text) from public;
grant execute on function public.track_page_view(uuid, text) to anon, authenticated;

-- ── Reading the numbers (owner key only) ───────────────────────────────────
drop function if exists public.get_site_stats(integer);
create or replace function public.get_site_stats(p_key text, p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from date;
  v_from_ts timestamptz;
  v_today_ts timestamptz;
  v_base site_stats_base;
begin
  select * into v_base from site_stats_base where id;
  if p_key is null or length(p_key) < 16 or v_base.owner_key_hash is null
     or encode(sha256(convert_to(p_key, 'UTF8')), 'hex') <> v_base.owner_key_hash then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_from := v_today - (v_days - 1);
  v_from_ts := v_from::timestamp at time zone 'Asia/Kolkata';
  v_today_ts := v_today::timestamp at time zone 'Asia/Kolkata';

  return jsonb_build_object(
    'visitors', v_base.visitors + (select count(*) from site_visitors),
    'pageViews', v_base.page_views + (select count(*) from page_views),
    'today', (
      select jsonb_build_object('visitors', count(distinct visitor_id), 'pageViews', count(*))
      from page_views where viewed_at >= v_today_ts
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'visitors', coalesce(s.visitors, 0), 'pageViews', coalesce(s.views, 0)) order by d.day), '[]'::jsonb)
      from (select g::date as day from generate_series(v_from::timestamp, v_today::timestamp, interval '1 day') g) d
      left join (
        select (viewed_at at time zone 'Asia/Kolkata')::date as day, count(distinct visitor_id) as visitors, count(*) as views
        from page_views where viewed_at >= v_from_ts group by 1
      ) s on s.day = d.day
    ),
    'topPages', (
      select coalesce(jsonb_agg(jsonb_build_object('path', t.path, 'pageViews', t.n) order by t.n desc, t.path), '[]'::jsonb)
      from (select path, count(*) as n from page_views where viewed_at >= v_from_ts group by path order by n desc, path limit 10) t
    )
  );
end;
$$;

revoke all on function public.get_site_stats(text, integer) from public;
grant execute on function public.get_site_stats(text, integer) to anon, authenticated;
