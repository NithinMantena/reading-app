-- Public site ("Nithin's Notes"): review and publish fields on books, journal entries, the
-- AI spending ledger with a hard daily cap, and the public profile. The public API shapes its
-- payload from an explicit allowlist in the edge function (service role); nothing here is
-- readable by the anon role.

-- ---------------------------------------------------------------------------
-- Books: public review, publishing and wishlist order
-- ---------------------------------------------------------------------------
alter table public.books
  add column if not exists public_hidden boolean not null default false,
  add column if not exists review_headline text,
  add column if not exists review text,
  add column if not exists key_ideas text[] not null default '{}',
  add column if not exists review_published_at timestamptz,
  add column if not exists favorite boolean not null default false,
  add column if not exists queue_rank int;

do $$ begin
  alter table public.books add constraint books_review_headline_len check (review_headline is null or length(review_headline) <= 300);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.books add constraint books_review_len check (review is null or length(review) <= 20000);
exception when duplicate_object then null; end $$;

create index if not exists books_owner_queue_idx on public.books (owner_id, queue_rank) where library_status = 'want_to_read';

-- Seed the wishlist order from the import order, then by date added.
with ranked as (
  select id, row_number() over (
    partition by owner_id
    order by case when (import_source ->> 'want_order') ~ '^[0-9]{1,6}$' then (import_source ->> 'want_order')::int else 1000000 end, created_at, id
  ) as rn
  from public.books
  where library_status = 'want_to_read' and archived_at is null and queue_rank is null
)
update public.books b set queue_rank = ranked.rn from ranked where b.id = ranked.id;

-- The view expands b.* at creation time, so recreate it to pick up the new columns.
drop view if exists public.books_with_latest_session;
create view public.books_with_latest_session with (security_invoker = true) as
select b.*,
  array_to_string(b.authors, ', ') as authors_text,
  s.id as session_id,
  s.started_on,
  s.finished_on,
  s.status as session_status,
  s.rating,
  s.notes as session_notes,
  s.version as session_version
from public.books b
left join lateral (
  select * from public.reading_sessions rs
  where rs.book_id = b.id
  order by rs.created_at desc, rs.id desc
  limit 1
) s on true;

-- ---------------------------------------------------------------------------
-- Journal entries
-- ---------------------------------------------------------------------------
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(trim(title)) > 0 and length(title) <= 300),
  body text not null default '' check (length(body) <= 40000),
  book_id uuid references public.books (id) on delete set null,
  published_at timestamptz,
  archived_at timestamptz,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists journal_entries_owner_idx on public.journal_entries (owner_id, archived_at, published_at desc);
drop trigger if exists journal_entries_touch on public.journal_entries;
create trigger journal_entries_touch before update on public.journal_entries
  for each row execute function public.touch_updated_at();

alter table public.journal_entries enable row level security;
drop policy if exists journal_entries_owner_select on public.journal_entries;
create policy journal_entries_owner_select on public.journal_entries for select
  using (owner_id = auth.uid() and public.is_owner());
drop policy if exists journal_entries_owner_write on public.journal_entries;
create policy journal_entries_owner_write on public.journal_entries for all
  using (owner_id = auth.uid() and public.is_owner())
  with check (owner_id = auth.uid() and public.is_owner());

-- ---------------------------------------------------------------------------
-- Public profile and AI cap settings
-- ---------------------------------------------------------------------------
alter table public.user_settings
  add column if not exists public_profile jsonb not null default
    '{"name":"Nithin''s Notes","tagline":"Books I''ve read, what I thought of them, and what I''m reading next.","ai_daily_cap_usd":5,"ai_public_enabled":true}'::jsonb;

-- ---------------------------------------------------------------------------
-- AI usage ledger with an atomic daily cap
-- ---------------------------------------------------------------------------
create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  surface text not null check (surface in ('public', 'desk')),
  status text not null default 'reserved' check (status in ('reserved', 'settled', 'failed')),
  reserved_usd numeric(10, 5) not null default 0,
  usd numeric(10, 5) not null default 0,
  model text,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index if not exists ai_usage_owner_day_idx on public.ai_usage (owner_id, day);
alter table public.ai_usage enable row level security;
drop policy if exists ai_usage_owner_select on public.ai_usage;
create policy ai_usage_owner_select on public.ai_usage for select
  using (owner_id = auth.uid() and public.is_owner());

-- Spend counted against the cap: settled calls at their real cost, calls still in flight at
-- their reserved worst case. Failed calls count what they actually cost (usually 0).
create or replace function public.ai_spent(p_owner uuid, p_day date)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when status = 'reserved' then reserved_usd else usd end), 0)
  from public.ai_usage where owner_id = p_owner and day = p_day;
$$;

-- Reserve room for one call. Serialised per owner with an advisory lock so concurrent
-- requests cannot overshoot the cap. Returns the reservation id, or null when the call
-- would take today's spend past the cap.
create or replace function public.ai_reserve(p_owner uuid, p_day date, p_surface text, p_estimate numeric, p_cap numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('ai_cap:' || p_owner::text));
  -- Reservations older than 10 minutes never settled (crashed isolate): release them.
  update public.ai_usage set status = 'failed', settled_at = now()
   where owner_id = p_owner and status = 'reserved' and created_at < now() - interval '10 minutes';
  if public.ai_spent(p_owner, p_day) + p_estimate > p_cap then
    return null;
  end if;
  insert into public.ai_usage (owner_id, day, surface, reserved_usd)
    values (p_owner, p_day, p_surface, p_estimate)
    returning id into v_id;
  return v_id;
end $$;

create or replace function public.ai_settle(p_id uuid, p_usd numeric, p_model text, p_input int, p_output int, p_ok boolean)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage
     set status = case when p_ok then 'settled' else 'failed' end,
         usd = greatest(coalesce(p_usd, 0), 0), model = p_model,
         input_tokens = p_input, output_tokens = p_output, settled_at = now()
   where id = p_id and status = 'reserved';
$$;

revoke all on function public.ai_spent(uuid, date) from public, anon, authenticated;
revoke all on function public.ai_reserve(uuid, date, text, numeric, numeric) from public, anon, authenticated;
revoke all on function public.ai_settle(uuid, numeric, text, int, int, boolean) from public, anon, authenticated;
grant execute on function public.ai_spent(uuid, date) to service_role;
grant execute on function public.ai_reserve(uuid, date, text, numeric, numeric) to service_role;
grant execute on function public.ai_settle(uuid, numeric, text, int, int, boolean) to service_role;

-- Views run with the caller's rights so row-level security applies to them too.
alter view if exists public.integration_credentials_public set (security_invoker = true);
