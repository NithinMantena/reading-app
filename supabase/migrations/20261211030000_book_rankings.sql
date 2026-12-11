-- "Rank my books": the owner's private head-to-head ranking of finished books.
--
-- One row per owner. `state` holds the ordered list of ranked book ids, the book being
-- placed right now (with its search range), the books still waiting, and the undo
-- history; the desk keeps its shape (src/desk/ranking.ts) and the API checks it before
-- saving (supabase/functions/api/handlers/ranking.ts).
--
-- Private: the public site, the public API and the visitor Ask never read this table, and
-- nothing here is granted to the anon role. Only the owner can read or write it.

create table if not exists public.book_rankings (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$ begin
  alter table public.book_rankings add constraint book_rankings_state_size check (pg_column_size(state) <= 1000000);
exception when duplicate_object then null; end $$;

drop trigger if exists book_rankings_touch on public.book_rankings;
create trigger book_rankings_touch before update on public.book_rankings
  for each row execute function public.touch_updated_at();

alter table public.book_rankings enable row level security;
drop policy if exists book_rankings_owner_select on public.book_rankings;
create policy book_rankings_owner_select on public.book_rankings for select
  using (owner_id = auth.uid() and public.is_owner());
drop policy if exists book_rankings_owner_write on public.book_rankings;
create policy book_rankings_owner_write on public.book_rankings for all
  using (owner_id = auth.uid() and public.is_owner())
  with check (owner_id = auth.uid() and public.is_owner());

revoke all on table public.book_rankings from anon;
