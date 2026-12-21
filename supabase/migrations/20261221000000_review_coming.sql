-- "Review coming" switch (his ask, Dec 21). books.review_placeholder is now the desk's per-book
-- "Review coming" switch: the public site gives the book a review page that says his review is on
-- its way, and never shows review text for it (see _shared/publicSite.ts publishedReview). The
-- Chip War-only exception from Dec 11 is gone; any finished or current book can have it.

comment on column public.books.review_placeholder is
  'Review coming: the public site says the owner''s review of this book is on its way and shows no review text for it. Publishing a review turns it off.';

-- Chip War: he will not review it (Dec 21), so it goes back to being a normal book. The labelled
-- stand-in text published on Dec 11 was never his words: take it down and clear it, but only if
-- the row still holds exactly that text, so nothing he wrote is touched.
update public.books
set review_placeholder = false,
    review_published_at = case when review = 'This is placeholder text so the review page can be tested. Nithin is reading Chip War now and will write his own review here when he finishes.' then null else review_published_at end,
    review_headline = case when review_headline = 'A review page in progress' then null else review_headline end,
    review = case when review = 'This is placeholder text so the review page can be tested. Nithin is reading Chip War now and will write his own review here when he finishes.' then null else review end
where id = 'f5c98bad-baba-40c0-868c-4260a0b26bb8';

-- Focus (Marc Hijink, about ASML) gets Review coming instead.
update public.books
set review_placeholder = true
where id = '18bae90a-5069-401e-a0b0-325ad9bb786d';
