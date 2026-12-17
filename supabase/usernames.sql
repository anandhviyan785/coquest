-- CoQuest username list: makes every username unique across all players, while accounts themselves
-- stay in each player's browser. Lives in the coquest-analytics project (no accounts there).
-- Nobody can read or change the table directly (RLS on, no policies); the only way in is
-- claim_username(), which gives a name to an account if no other account holds it.

create table if not exists public.usernames (
  name_key   text primary key,                 -- lower-case username, the thing that must be unique
  account_id text not null unique,             -- the CoQuest account id (one name per account)
  name       text not null,                    -- the name as the player typed it
  updated_at timestamptz not null default now()
);

alter table public.usernames enable row level security;
revoke all on table public.usernames from anon, authenticated;

-- 'ok' when the account now holds the name (its old name is freed), 'taken' when another account
-- holds it, 'invalid' for a malformed account id or name (3-20 letters, numbers or underscores).
create or replace function public.claim_username(p_account text, p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name  text := btrim(coalesce(p_name, ''));
  v_key   text := lower(v_name);
  v_owner text;
begin
  if coalesce(p_account, '') !~ '^[A-Za-z0-9_-]{8,64}$' or v_name !~ '^[A-Za-z0-9_]{3,20}$' then
    return 'invalid';
  end if;
  select account_id into v_owner from public.usernames where name_key = v_key;
  if v_owner is not null and v_owner <> p_account then
    return 'taken';
  end if;
  insert into public.usernames (name_key, account_id, name)
  values (v_key, p_account, v_name)
  on conflict (account_id) do update
    set name_key = excluded.name_key, name = excluded.name, updated_at = now();
  return 'ok';
exception
  when unique_violation then
    return 'taken';
end;
$$;

revoke all on function public.claim_username(text, text) from public;
grant execute on function public.claim_username(text, text) to anon, authenticated;
