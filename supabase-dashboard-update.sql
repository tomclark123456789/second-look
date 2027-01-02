-- Second LookFx owner dashboard: month and year picker update. Run once in Supabase → SQL Editor → New query → Run.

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

select 'Dashboard updated' as result;
