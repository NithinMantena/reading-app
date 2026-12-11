-- Scores from "Rank my books" (Dec 11, 2026): his forced ranking becomes his rating, on a
-- 5 to 10 scale centred on 7.5. Nothing changes a rating until he presses Apply in the desk.
--
-- book_rankings.scoring: what he applied (when, how many books at each score, the shares that
-- carry over to new books, and the books already scored). Null until he applies.
--
-- rating_snapshots: every rating the scores replace, before it is replaced, so his original
-- ratings are never lost. Private: owner only, nothing granted to anon, never read by the
-- public site, the public API or the visitor Ask.

alter table public.book_rankings add column if not exists scoring jsonb;

create table if not exists public.rating_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  session_id uuid references public.reading_sessions (id) on delete set null,
  old_rating numeric(3, 1) check (old_rating is null or (old_rating >= 0 and old_rating <= 10)),
  new_rating numeric(3, 1) check (new_rating is null or (new_rating >= 0 and new_rating <= 10)),
  reason text not null check (reason in ('rank_scores', 'rank_new_book')),
  batch_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists rating_snapshots_owner_book on public.rating_snapshots (owner_id, book_id, created_at);

alter table public.rating_snapshots enable row level security;
drop policy if exists rating_snapshots_owner_select on public.rating_snapshots;
create policy rating_snapshots_owner_select on public.rating_snapshots for select
  using (owner_id = auth.uid() and public.is_owner());
drop policy if exists rating_snapshots_owner_insert on public.rating_snapshots;
create policy rating_snapshots_owner_insert on public.rating_snapshots for insert
  with check (owner_id = auth.uid() and public.is_owner());

revoke all on table public.rating_snapshots from anon;
