-- Review pages: a published review can carry a placeholder flag, and the first review page
-- (Chip War) goes up with clearly labeled placeholder text at the owner's request (Dec 11).
--
-- review_placeholder = true means the review text is not his yet. The public page shows it
-- with the label "Placeholder text. Nithin's review is coming." Saving new review text from
-- the desk clears the flag (handlers/books.ts publicFields).

alter table public.books add column if not exists review_placeholder boolean not null default false;

-- The view expands b.* when it is created, so recreate it to pick up the new column.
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

-- Chip War's placeholder review, published as a test of the first review page. Only when the
-- row has no review of his yet, so a re-run never overwrites words he has written.
update public.books
set review_headline = 'A review page in progress',
    review = 'This is placeholder text so the review page can be tested. Nithin is reading Chip War now and will write his own review here when he finishes.',
    key_ideas = '{}',
    review_placeholder = true,
    review_published_at = now()
where id = 'f5c98bad-baba-40c0-868c-4260a0b26bb8'
  and review is null
  and review_headline is null;
