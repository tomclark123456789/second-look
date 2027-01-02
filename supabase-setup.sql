-- Second Look: run this once in Supabase → SQL Editor → New query → Run.
-- One table holds each user's journal, checklists and Learn progress.
create table if not exists public.user_docs (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  path       text not null,
  doc_id     text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, path, doc_id)
);

-- Row-level security: every user can only ever see and change their own rows.
alter table public.user_docs enable row level security;

drop policy if exists "Users manage their own docs" on public.user_docs;
create policy "Users manage their own docs" on public.user_docs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ===== Stage 4: monthly AI review counter =====
-- Users can read their own count, but only this function can change it, and it can only go up.
create table if not exists public.review_usage (
  user_id uuid not null references auth.users on delete cascade,
  month   text not null,
  count   integer not null default 0,
  primary key (user_id, month)
);
alter table public.review_usage enable row level security;
drop policy if exists "Users read their own usage" on public.review_usage;
create policy "Users read their own usage" on public.review_usage
  for select using (auth.uid() = user_id);

create or replace function public.review_usage(p_month text, p_add integer default 0)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_add > 0 then
    insert into public.review_usage(user_id, month, count) values (auth.uid(), p_month, 1)
    on conflict (user_id, month) do update set count = public.review_usage.count + 1
    returning count into n;
  else
    select count into n from public.review_usage where user_id = auth.uid() and month = p_month;
  end if;
  return coalesce(n, 0);
end $$;
revoke all on function public.review_usage(text, integer) from public;
grant execute on function public.review_usage(text, integer) to authenticated;

-- ===== Delete my account =====
-- Lets a signed-in user delete their own login. Their docs and usage rows go with it (on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
-- ===== Owner dashboard =====
-- See supabase-dashboard.sql (run it once, with your own email filled in at the bottom).
