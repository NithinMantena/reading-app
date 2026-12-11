-- Finish years for reads whose day isn't known (Dec 11). Nithin's reading spreadsheet gives the
-- year a book was finished but often no date. finished_precision = 'year' means only the year is
-- known: the stored finished_on is a stand-in (Jan 1 of that year, or the start date if later)
-- and the public site shows just the year. Setting a real date later resets it to 'day'.

alter table public.reading_sessions
  add column if not exists finished_precision public.date_precision not null default 'day';

-- A finish date that changes without a new precision is a real day he entered.
create or replace function public.reading_sessions_finish_precision() returns trigger
language plpgsql as $$
begin
  if new.finished_on is distinct from old.finished_on and new.finished_precision = old.finished_precision then
    new.finished_precision := 'day';
  end if;
  return new;
end $$;
drop trigger if exists reading_sessions_finish_precision on public.reading_sessions;
create trigger reading_sessions_finish_precision before update on public.reading_sessions
  for each row execute function public.reading_sessions_finish_precision();

drop view if exists public.books_with_latest_session;
create view public.books_with_latest_session with (security_invoker = true) as
select b.*,
  array_to_string(b.authors, ', ') as authors_text,
  s.id as session_id,
  s.started_on,
  s.finished_on,
  s.finished_precision,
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

-- One row per finished read with no date: (session id, finish year). Only rows still undated
-- are touched, so a date he has entered since is never overwritten.
with years(session_id, yr) as (values
  ('06737336-0e1e-5e9a-81c7-ab39b38e292b'::uuid, 2026), -- Sapiens
  ('548a7719-50a1-4ec2-b802-8af0e3d01689'::uuid, 2026), -- The Constitution of the United States
  ('6ec79b7a-0688-4ebf-84e1-8ccf6aeb817a'::uuid, 2026), -- Hired
  ('7d55f44d-2ed2-4226-b52f-c6c641d6626c'::uuid, 2026), -- The Warren Buffett CEO
  ('9e5bba72-73e9-45ff-86fb-0e4a2a39634b'::uuid, 2026), -- Inside the Investments of Warren Buffett
  ('61d0795a-ce22-5985-b125-71748ffe1429'::uuid, 2025), -- Thinking, Fast and Slow
  ('1f5eb786-994b-5357-891f-c8817b07874d'::uuid, 2025), -- A City on Mars
  ('b18f836d-4033-5fe8-ab99-6929d4a731f5'::uuid, 2025), -- Buffett and Munger Unscripted
  ('8d93e0d0-bde5-5e87-b000-daeff14e534b'::uuid, 2025), -- First Discourse
  ('61302dfb-0759-5c14-a0cf-6ab07340cb55'::uuid, 2025), -- Freakonomics
  ('ffe559f5-5689-505b-baa8-2405c02cf623'::uuid, 2025), -- Harry Potter and the Chamber of Secrets
  ('61804378-b64d-52f1-86e1-7c065985f442'::uuid, 2025), -- How to Win Friends and Influence People
  ('060133be-6871-58b0-9f14-79ed2c16cd72'::uuid, 2025), -- Memos from Howard Marks
  ('b33b564e-e0ce-53d4-8aba-adf0a8ae2a68'::uuid, 2025), -- Principles of Bitcoin
  ('2bc3edcd-74b5-51ee-8be8-4ffcd8c67843'::uuid, 2025), -- Principles: Life and Work
  ('023e6e84-5796-5c61-8e13-a8b91a913554'::uuid, 2025), -- The Nurture Assumption
  ('8064b5e1-ad72-5d67-85fa-5336c5c80537'::uuid, 2025), -- The Selfish Gene
  ('fdb07d4b-0eca-5575-8217-b16bfff336db'::uuid, 2025), -- The Hobbit (listed 2024 and 2025)
  ('aaf81deb-389c-541d-a480-4e85ade3ce5a'::uuid, 2025), -- Gilgamesh (listed 2024 and 2025)
  ('d168a572-23bc-5fec-abc4-d645a27fe8c4'::uuid, 2025), -- Speed Reading (listed 2024 and 2025)
  ('2426400a-b899-522c-a1a0-32b72a3115cf'::uuid, 2024), -- Competition Demystified
  ('f6bc0a41-a590-5a26-a341-3c875058b554'::uuid, 2024), -- Damn Right!
  ('8976142b-0192-508e-a46d-f8bc5747ce2c'::uuid, 2024), -- Poor Richard's Almanack
  ('626f69b2-9796-5643-9f1e-edd87df9859a'::uuid, 2024), -- Range
  ('2b26f7bb-f295-53e7-b171-a87e9163b174'::uuid, 2024), -- Sam Walton: Made in America
  ('c542a4c4-c43e-5abd-95e3-a50d6b460601'::uuid, 2024), -- The Most Important Thing
  ('8edc03bb-0bf7-53a0-ba43-24ffedff5769'::uuid, 2024), -- The Devil in the White City
  ('bf42d9e6-3148-58ef-83f3-38b8fd536672'::uuid, 2024), -- Going Infinite (listed 2023 and 2024)
  ('09a15725-2b40-5894-ba2a-445bef347c11'::uuid, 2024), -- Influence (listed 2023 and 2024)
  ('f30d43db-e54d-5c81-8c8a-65be09ee5210'::uuid, 2024), -- Common Stocks and Uncommon Profits (listed 2023 and 2024)
  ('4c68df8f-1d85-53d1-9ab2-44bd6d50fdaa'::uuid, 2023)  -- The Psychology of Human Misjudgment
)
update public.reading_sessions rs
set finished_on = greatest(make_date(y.yr, 1, 1), coalesce(rs.started_on, make_date(y.yr, 1, 1))),
    finished_precision = 'year'
from years y
where rs.id = y.session_id
  and rs.finished_on is null
  and rs.status = 'finished';
