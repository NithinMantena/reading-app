-- Security lockdown (Dec 14, 2026 audit).
-- The browser never queries tables directly: every read and write goes through the API,
-- which uses the service role. So the public (anon) key gets no table or function access at
-- all, and signed-in users get only what Realtime needs. Row-level security stays on as a
-- second layer.

-- 1. Pin the owner to one auth user; drop the GitHub-username fallback; make the pin permanent.
update public.app_owner o set user_id = i.user_id
  from auth.identities i
 where o.id = 1 and o.user_id is null and i.provider = 'github'
   and lower(coalesce(i.identity_data->>'user_name', i.identity_data->>'preferred_username')) = lower(o.github_login);

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.uid() = (select user_id from public.app_owner where id = 1), false);
$$;

create or replace function public.app_owner_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'app_owner cannot be deleted'; end if;
  if old.user_id is not null and new.user_id is distinct from old.user_id then
    raise exception 'app_owner.user_id is pinned';
  end if;
  if new.github_login is distinct from old.github_login and old.user_id is not null then
    raise exception 'app_owner.github_login is pinned';
  end if;
  return new;
end $$;
drop trigger if exists app_owner_guard on public.app_owner;
create trigger app_owner_guard before update or delete on public.app_owner
  for each row execute function public.app_owner_guard();

-- 2. The owner record is no longer readable by anyone with the public key.
drop policy if exists app_owner_read on public.app_owner;

-- 3. Least privilege: anon gets nothing; signed-in users may only SELECT the Realtime tables
--    (and row-level security still limits that to the owner).
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.is_owner() to authenticated, service_role;
grant select on public.books, public.reading_sessions, public.reading_items,
  public.recommendation_batches, public.feedback_events, public.generation_jobs to authenticated;

-- 4. Anything created later starts closed too.
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- 5. Remove the unused direct-write policies: all writes go through the API's checks.
do $$ declare t text; begin
  foreach t in array array['user_settings','books','reading_sessions','reading_items','feedback_events','journal_entries','book_rankings'] loop
    execute format('drop policy if exists %I on public.%I', t || '_owner_write', t);
  end loop;
end $$;
drop policy if exists rating_snapshots_owner_insert on public.rating_snapshots;

-- 6. Views always respect row-level security; the private schema stays private.
alter view if exists public.books_with_latest_session      set (security_invoker = true);
alter view if exists public.integration_credentials_public set (security_invoker = true);
revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
alter table private.app_config enable row level security;

-- 7. Visitor Ask throttle shared by every function instance: 12 questions per visitor per
--    10 minutes, 120 visitor questions per hour in all. Visitors are stored as a hash only.
create table if not exists public.public_ask_hits (
  id bigint generated always as identity primary key,
  visitor text not null,
  at timestamptz not null default now()
);
create index if not exists public_ask_hits_at on public.public_ask_hits (at);
create index if not exists public_ask_hits_visitor_at on public.public_ask_hits (visitor, at);
alter table public.public_ask_hits enable row level security;
revoke all on public.public_ask_hits from public, anon, authenticated;

create or replace function public.public_ask_allow(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
declare mine int; total int;
begin
  perform pg_advisory_xact_lock(hashtext('public_ask_allow'));
  delete from public.public_ask_hits where at < now() - interval '1 day';
  select count(*) into mine from public.public_ask_hits where visitor = p_key and at > now() - interval '10 minutes';
  if mine >= 12 then return false; end if;
  select count(*) into total from public.public_ask_hits where at > now() - interval '1 hour';
  if total >= 120 then return false; end if;
  insert into public.public_ask_hits (visitor) values (left(p_key, 64));
  return true;
end $$;
revoke all on function public.public_ask_allow(text) from public, anon, authenticated;
grant execute on function public.public_ask_allow(text) to service_role;
