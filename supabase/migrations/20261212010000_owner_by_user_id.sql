-- Security: the owner check no longer trusts user_metadata, which any signed-in user can
-- rewrite for themselves. The owner is the auth user pinned in app_owner.user_id; until that
-- is set, it is the user whose GitHub identity (written by Supabase at sign-in) matches.
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    case
      when (select user_id from public.app_owner where id = 1) is not null
        then auth.uid() = (select user_id from public.app_owner where id = 1)
      else exists (
        select 1
          from auth.identities i
         where i.user_id = auth.uid()
           and i.provider = 'github'
           and lower(coalesce(i.identity_data ->> 'user_name', i.identity_data ->> 'preferred_username'))
               = lower((select github_login from public.app_owner where id = 1))
      )
    end,
    false
  );
$$;
