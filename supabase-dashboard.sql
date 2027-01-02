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
-- p_period: '7d', 'm:2027-01' (a calendar month), 'y:2027' (a calendar year) or 'all'
drop function if exists public.slfx_admin_stats();
create or replace function public.slfx_admin_stats(p_period text default '7d')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tz constant text := 'Europe/London';
  today date := (now() at time zone tz)::date;
  since timestamptz;
  upto timestamptz := now() + interval '1 day';
  d0 date;
  bucket text := 'day';
  r jsonb;
begin
  if not exists (select 1 from public.slfx_admins where user_id = auth.uid()) then
    raise exception 'not allowed';
  end if;
  if p_period ~ '^m:[0-9]{4}-[0-9]{2}$' then
    d0 := to_date(substr(p_period, 3), 'YYYY-MM');
    since := d0::timestamp at time zone tz;
    upto := (d0 + interval '1 month')::timestamp at time zone tz;
  elsif p_period ~ '^y:[0-9]{4}$' then
    d0 := make_date(substr(p_period, 3)::int, 1, 1);
    since := d0::timestamp at time zone tz;
    upto := (d0 + interval '1 year')::timestamp at time zone tz;
    bucket := 'month';
  elsif p_period = 'all' then
    since := least(coalesce((select min(created_at) from auth.users), now()),
                   coalesce((select min(first_seen) from public.site_sessions), now()),
                   now() - interval '7 days');
    bucket := case when since > now() - interval '60 days' then 'day'
                   when since > now() - interval '13 months' then 'week' else 'month' end;
  else
    since := now() - interval '7 days';
  end if;
  select jsonb_build_object(
    'period', p_period,
    'bucket', bucket,
    'live',        (select count(*) from public.site_sessions where last_seen > now() - interval '2 minutes'),
    'visits_today',(select count(*) from public.site_sessions where (first_seen at time zone tz)::date = today),
    'users_today', (select count(*) from auth.users where (created_at at time zone tz)::date = today),
    'users_total', (select count(*) from auth.users),
    'visits',      (select count(*) from public.site_sessions where first_seen >= since and first_seen < upto),
    'app',         (select count(*) from public.site_sessions where first_seen >= since and first_seen < upto and installed),
    'users',       (select count(*) from auth.users where created_at >= since and created_at < upto),
    'active',      (select count(*) from auth.users where last_sign_in_at >= since and last_sign_in_at < upto),
    'reviews',     (select coalesce(sum(count), 0) from public.review_usage
                     where month >= to_char(since at time zone tz, 'YYYY-MM') and month <= to_char(least(upto - interval '1 second', now()) at time zone tz, 'YYYY-MM')),
    'reviewers',   (select count(distinct user_id) from public.review_usage
                     where month >= to_char(since at time zone tz, 'YYYY-MM') and month <= to_char(least(upto - interval '1 second', now()) at time zone tz, 'YYYY-MM') and count > 0),
    'series', (select coalesce(jsonb_agg(jsonb_build_object(
                 'd', to_char(d, 'YYYY-MM-DD'),
                 'v', (select count(*) from public.site_sessions s where s.first_seen >= since and s.first_seen < upto and date_trunc(bucket, s.first_seen at time zone tz)::date = d::date),
                 'u', (select count(*) from auth.users u where u.created_at >= since and u.created_at < upto and date_trunc(bucket, u.created_at at time zone tz)::date = d::date)
               ) order by d), '[]'::jsonb)
              from generate_series(date_trunc(bucket, since at time zone tz),
                                   date_trunc(bucket, least(upto - interval '1 second', now()) at time zone tz),
                                   ('1 ' || bucket)::interval) d),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select coalesce(nullif(source, ''), 'Direct') k, count(*) n from public.site_sessions
                 where first_seen >= since and first_seen < upto group by 1 order by 2 desc limit 8) x),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select coalesce(device, 'unknown') k, count(*) n from public.site_sessions
                 where first_seen >= since and first_seen < upto group by 1) x),
    'pages',   (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select coalesce(nullif(path, ''), 'home') k, count(*) n from public.site_sessions
                 where first_seen >= since and first_seen < upto group by 1 order by 2 desc limit 8) x)
  ) into r;
  return r;
end $$;
revoke all on function public.slfx_admin_stats(text) from public;
grant execute on function public.slfx_admin_stats(text) to authenticated;

-- ===== Make your account the owner =====
-- Replace the email below with the one you sign in to Second LookFx with, then press Run.
insert into public.slfx_admins (user_id)
select id from auth.users where lower(email) = lower('YOUR-EMAIL@EXAMPLE.COM')
on conflict do nothing;

-- Check: this should show 1 row (your account).
select count(*) as owner_accounts from public.slfx_admins;
