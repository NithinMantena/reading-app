-- The public site is now called "Nithin's Nightstand" (owner's choice, 12 Dec 2026).
-- Rename the stored profile only where it still has the old default name, and move the default.
update public.user_settings
   set public_profile = jsonb_set(public_profile, '{name}', '"Nithin''s Nightstand"'::jsonb)
 where public_profile->>'name' = 'Nithin''s Notes';

alter table public.user_settings
  alter column public_profile set default
    '{"name":"Nithin''s Nightstand","tagline":"Books I''ve read, what I thought of them, and what I''m reading next.","ai_daily_cap_usd":5,"ai_public_enabled":true}'::jsonb;
