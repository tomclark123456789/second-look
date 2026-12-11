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
