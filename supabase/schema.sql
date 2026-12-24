-- One saved village per player. Run once in the Supabase SQL editor.
create table public.saves (
  user_id uuid primary key references auth.users on delete cascade,
  rev text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  constraint save_size check (pg_column_size(data) < 500000)
);

-- Without this, anyone holding the public key could read every save.
alter table public.saves enable row level security;

create policy "players use only their own save" on public.saves
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.saves to authenticated;
