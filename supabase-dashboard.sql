-- Second LookFx: owner dashboard. Run once in Supabase → SQL Editor → New query → Run.
-- 1) Before running, replace YOUR-EMAIL@EXAMPLE.COM at the very bottom with the email you sign in with.
-- Safe to run again: it only adds what is missing.

-- ===== Anonymous visit counter =====
-- One row per visit (a page load). No names, emails, IP addresses or cookies: just a random visit id that lives
-- only in the open page, the first section opened, where the visit came from, device type and whether the
-- installed app was used. Nobody can read this table directly: only the owner's stats function below.
create table if not exists public.site_sessions (
  sid        text primary key,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  path       text,
  source     text,
  device     text,
  installed  boolean not null default false,
  signed_in  boolean not null default false
);
alter table public.site_sessions enable row level security;
create index if not exists site_sessions_first_idx on public.site_sessions (first_seen);
create index if not exists site_sessions_last_idx on public.site_sessions (last_seen);

-- The site calls this when a page opens and about once a minute while it's on screen.
create or replace function public.slfx_ping(p_sid text, p_path text, p_source text, p_device text, p_installed boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_sid is null or length(p_sid) < 8 or length(p_sid) > 40 then return; end if;
  insert into public.site_sessions (sid, path, source, device, installed, signed_in)
  values (p_sid, left(p_path, 40), left(p_source, 40), left(p_device, 12), coalesce(p_installed, false), auth.uid() is not null)
  on conflict (sid) do update
    set last_seen = now(),
        signed_in = public.site_sessions.signed_in or excluded.signed_in
    where public.site_sessions.last_seen < now() - interval '20 seconds';
end $$;
revoke all on function public.slfx_ping(text, text, text, text, boolean) from public;
grant execute on function public.slfx_ping(text, text, text, text, boolean) to anon, authenticated;

-- ===== Who can see the dashboard =====
create table if not exists public.slfx_admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.slfx_admins enable row level security;

create or replace function public.slfx_is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$ select exists (select 1 from public.slfx_admins where user_id = auth.uid()) $$;
revoke all on function public.slfx_is_admin() from public;
grant execute on function public.slfx_is_admin() to authenticated;

-- ===== The numbers (owner only) =====
create or replace function public.slfx_admin_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  r jsonb;
begin
  if not exists (select 1 from public.slfx_admins where user_id = auth.uid()) then
    raise exception 'not allowed';
  end if;
  -- keep visit stats for 13 months
  delete from public.site_sessions where first_seen < now() - interval '13 months';
  select jsonb_build_object(
    'live',        (select count(*) from public.site_sessions where last_seen > now() - interval '2 minutes'),
    'visits_today',(select count(*) from public.site_sessions where (first_seen at time zone 'Europe/London')::date = today),
    'visits_7d',   (select count(*) from public.site_sessions where first_seen > now() - interval '7 days'),
    'visits_30d',  (select count(*) from public.site_sessions where first_seen > now() - interval '30 days'),
    'app_7d',      (select count(*) from public.site_sessions where first_seen > now() - interval '7 days' and installed),
    'users_total', (select count(*) from auth.users),
    'users_today', (select count(*) from auth.users where (created_at at time zone 'Europe/London')::date = today),
    'users_7d',    (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'users_30d',   (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'active_7d',   (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'reviews_month',   (select coalesce(sum(count), 0) from public.review_usage where month = to_char(now(), 'YYYY-MM')),
    'reviewers_month', (select count(*) from public.review_usage where month = to_char(now(), 'YYYY-MM') and count > 0),
    'daily', (select jsonb_agg(jsonb_build_object(
                 'd', to_char(d, 'YYYY-MM-DD'),
                 'v', (select count(*) from public.site_sessions s where (s.first_seen at time zone 'Europe/London')::date = d::date),
                 'u', (select count(*) from auth.users u where (u.created_at at time zone 'Europe/London')::date = d::date)
               ) order by d)
              from generate_series(today - 13, today, interval '1 day') d),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select coalesce(nullif(source, ''), 'Direct') k, count(*) n from public.site_sessions
                 where first_seen > now() - interval '7 days' group by 1 order by 2 desc limit 8) x),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select coalesce(device, 'unknown') k, count(*) n from public.site_sessions
                 where first_seen > now() - interval '7 days' group by 1) x),
    'pages',   (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select coalesce(nullif(path, ''), 'home') k, count(*) n from public.site_sessions
                 where first_seen > now() - interval '7 days' group by 1 order by 2 desc limit 8) x)
  ) into r;
  return r;
end $$;
revoke all on function public.slfx_admin_stats() from public;
grant execute on function public.slfx_admin_stats() to authenticated;

-- ===== Make your account the owner =====
-- Replace the email below with the one you sign in to Second LookFx with, then press Run.
insert into public.slfx_admins (user_id)
select id from auth.users where lower(email) = lower('YOUR-EMAIL@EXAMPLE.COM')
on conflict do nothing;

-- Check: this should show 1 row (your account).
select count(*) as owner_accounts from public.slfx_admins;
