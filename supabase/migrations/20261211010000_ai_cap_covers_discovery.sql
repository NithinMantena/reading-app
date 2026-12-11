-- The $5 daily AI cap covers the whole app: article finds (discovery runs) reserve against the
-- same daily ledger as Ask. A discovery run can span several worker ticks, so its reservation is
-- only released as stale after two hours (Ask reservations still after ten minutes).

alter table public.ai_usage drop constraint if exists ai_usage_surface_check;
alter table public.ai_usage add constraint ai_usage_surface_check check (surface in ('public', 'desk', 'discovery'));

create or replace function public.ai_reserve(p_owner uuid, p_day date, p_surface text, p_estimate numeric, p_cap numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('ai_cap:' || p_owner::text));
  -- Reservations that never settled (crashed isolate): release them.
  update public.ai_usage set status = 'failed', settled_at = now()
   where owner_id = p_owner and status = 'reserved'
     and created_at < now() - case when surface = 'discovery' then interval '2 hours' else interval '10 minutes' end;
  if public.ai_spent(p_owner, p_day) + p_estimate > p_cap then
    return null;
  end if;
  insert into public.ai_usage (owner_id, day, surface, reserved_usd)
    values (p_owner, p_day, p_surface, p_estimate)
    returning id into v_id;
  return v_id;
end $$;

revoke all on function public.ai_reserve(uuid, date, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, date, text, numeric, numeric) to service_role;
