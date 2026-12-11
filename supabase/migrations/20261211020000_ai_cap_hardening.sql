-- Hardening the daily AI cap after review:
-- 1. A reservation that never settled is released at its reserved (worst-case) cost, not $0,
--    and is marked so a late settle can still record the real cost.
-- 2. The cap is clamped to $5 in the database as a backstop.
-- 3. Visitors' questions may use at most 60% of the day's cap, so the owner's own Ask and
--    article finds always have room.

create or replace function public.ai_reserve(p_owner uuid, p_day date, p_surface text, p_estimate numeric, p_cap numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_cap numeric := least(greatest(coalesce(p_cap, 0), 0), 5);
  v_public numeric;
begin
  perform pg_advisory_xact_lock(hashtext('ai_cap:' || p_owner::text));
  update public.ai_usage set status = 'failed', usd = reserved_usd, model = coalesce(model, 'stale'), settled_at = now()
   where owner_id = p_owner and status = 'reserved'
     and created_at < now() - case when surface = 'discovery' then interval '2 hours' else interval '10 minutes' end;
  if public.ai_spent(p_owner, p_day) + p_estimate > v_cap then
    return null;
  end if;
  if p_surface = 'public' then
    select coalesce(sum(case when status = 'reserved' then reserved_usd else usd end), 0) into v_public
      from public.ai_usage where owner_id = p_owner and day = p_day and surface = 'public';
    if v_public + p_estimate > v_cap * 0.6 then
      return null;
    end if;
  end if;
  insert into public.ai_usage (owner_id, day, surface, reserved_usd)
    values (p_owner, p_day, p_surface, p_estimate)
    returning id into v_id;
  return v_id;
end $$;

-- A late settle of a swept reservation still records the real cost.
create or replace function public.ai_settle(p_id uuid, p_usd numeric, p_model text, p_input int, p_output int, p_ok boolean)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage
     set status = case when p_ok then 'settled' else 'failed' end,
         usd = greatest(coalesce(p_usd, 0), 0), model = p_model,
         input_tokens = p_input, output_tokens = p_output, settled_at = now()
   where id = p_id and (status = 'reserved' or (status = 'failed' and model = 'stale'));
$$;

revoke all on function public.ai_reserve(uuid, date, text, numeric, numeric) from public, anon, authenticated;
revoke all on function public.ai_settle(uuid, numeric, text, int, int, boolean) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, date, text, numeric, numeric) to service_role;
grant execute on function public.ai_settle(uuid, numeric, text, int, int, boolean) to service_role;
