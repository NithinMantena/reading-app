# Nithin's Nightstand: public site and owner desk

Plan written 11 Dec 2026. This is the design spec and data plan for turning the private
reading app into two faces of one app:

1. **The public site** (no sign-in): a warm, light, beautifully animated home for the books
   Nithin has finished, his own reviews and ratings, what he is reading now, the top ten
   books he plans to read next, and short journal notes. Visitors can ask an AI about his
   library, capped at $5 a day.
2. **The desk** (GitHub sign-in, owner only): the existing app, evolved into the back end of
   the public site. Wishlist and full queue, AI article discovery, finished books with private
   notes, the review editor, journal editor, publish controls and a preview of the public page.

The name on the site is **Nithin's Nightstand**. It is inspired by the feel of a personal reading
site such as gatesnotes.com (generous type, real book covers, calm motion) but shares no
assets, branding or text with it.

## Addresses

One Vite app, one GitHub Pages deploy, two route trees:

| Path | What |
| --- | --- |
| `/reading-app/` | Public home |
| `/reading-app/books` | Every published finished book (the shelf), filter by year, topic, rating |
| `/reading-app/books/:slug` | One book: cover, rating, review, key ideas, dates |
| `/reading-app/journal` and `/journal/:slug` | Journal notes |
| `/reading-app/ask` | Ask my library (AI chat) |
| `/reading-app/desk/...` | The owner desk (the former app). Old links such as `/library/:id`, `/queue`, `/discover`, `/preferences` redirect into `/desk/...` so bot and MCP links keep working |

The public tree must not load Supabase auth. The desk is code-split (`React.lazy`) so the
public bundle stays small and fast on a phone. GitHub sign-in still returns to the site root
with `?code=`; the root forwards that to `/desk` before rendering.

## What is public, and what never is

The public payload is shaped on the server by an explicit allowlist (`supabase/functions/_shared/publicSite.ts`),
never by passing rows through. Tests assert the allowlist.

Shown on the public site:

- **Finished books**, newest first: title, authors, cover, topics, the book's short description,
  finish date (and start date), how many times read, Nithin's rating, and his review *when he
  has published it*.
- **Reading now**: title, authors, cover, start date.
- **Up next**: the first ten wishlist books in his chosen order (title, authors, cover,
  description, topics). The rest of the wishlist is never sent.
- **Journal**: entries he has published.
- Simple stats (books finished, this year, average rating).

Never sent to the public API, whatever its state: who recommended a book, why he wants to read
it, private notes (book notes and session notes), the wishlist past ten, saved articles and
discovery shelves, feedback, preferences, tokens, archived books, hidden books, draft reviews,
draft journal entries, owner ids, the private "Rank my books" ranking (`book_rankings`).

Defaults (easy to change in the desk):

- Finished, reading and top-ten wishlist books show automatically; each book has a **Hide from
  public site** switch (`books.public_hidden`).
- A review is written by Nithin only and has its own **Publish review** switch; a draft review
  is never sent. The AI never writes, suggests or prefills review text.
- Journal entries start as drafts and appear only when published.
- Duplicate copies of the same book (same ISBN or same normalised title and author) are shown
  once on the public site, keeping the copy with a review or rating.

## Data changes (migration `20261211000000_public_site.sql`)

`books` gains:

| Column | Type | Meaning |
| --- | --- | --- |
| `public_hidden` | boolean, default false | Keep this book off the public site |
| `review_headline` | text | One-line headline for his review |
| `review` | text | His review (plain text, blank line between paragraphs) |
| `key_ideas` | text[] | Short lines he wants to share (optional) |
| `review_published_at` | timestamptz | Set when the review is published; null means draft |
| `favorite` | boolean, default false | Marks an all-time favourite (gets a special shelf) |
| `queue_rank` | int | Order of the wishlist; lowest first; nulls last by date added |

New tables (owner-scoped with RLS like the others):

- `journal_entries`: `id, owner_id, title, body, book_id (optional), published_at (null = draft),
  version, created_at, updated_at, archived_at`.
- `ai_usage`: one row per AI call, `day` (owner's local date), `surface` (`public` or `desk`),
  `usd`, tokens, status. A service-role function `ai_reserve(p_day, p_cap, p_estimate)` takes an
  advisory lock, checks today's spend plus the estimate against the cap and inserts a reserved
  row atomically; `ai_settle(id, usd, ...)` records the real cost. No browser role can call
  either.

`user_settings.public_profile` (jsonb) holds `{ name, tagline, ai_daily_cap_usd (default 5),
ai_public_enabled (default true) }`.

`books_with_latest_session` is recreated so it picks up the new columns.

Seed: `queue_rank` is filled from the order the wishlist was imported in, then by date added.

## API

New, no sign-in, CORS open, cacheable for 60 seconds:

- `GET /v1/public/site` → `PublicSite` (types in `src/public/types.ts`): profile, reading now,
  finished (all published, newest first), up next (10), journal, topics, stats, `ai_enabled`.
- `POST /v1/public/ask` `{ question, history? }` → `{ answer, books: slug[] }`. Question up to
  500 characters, history up to 6 short turns. Grounded only on the public payload. Refuses
  with `429 ai_daily_cap_reached` once the day's spend reaches the cap, and
  `503 ai_unavailable` if no model key is saved.
- The daily cap (at most $5) is app-wide: article-finding (discovery) runs reserve their
  estimate against the same `ai_usage` ledger before they start and settle at real cost, so
  a run is refused when today's budget has no room. Their monthly cap in Preferences still
  applies as well.
- Visitors' questions may use at most 60% of the day's cap, so the owner's desk Ask and
  article finds always keep room. The database clamps the cap to $5, and a reservation that
  never settles is counted at its worst-case estimate until a late settle records the real cost.
- Draft previews: the desk's Preview buttons write the draft to the owner's browser storage
  and open `/preview/books/:slug` or `/preview/journal/:slug`, which lay it over the live
  payload under a banner. Nothing is sent to the server.

New for the owner (existing auth and scopes):

- `PATCH /v1/books/:id` accepts the new book fields (`library:write`), version-checked as today.
  Setting `review_published` true/false stamps or clears `review_published_at`.
- `PUT /v1/books/queue-order` `{ ids: [...] }` sets `queue_rank` for the wishlist.
- `GET/POST /v1/journal`, `PATCH/DELETE /v1/journal/:id`.
- `POST /v1/ask` desk chat: same cap, also sees private notes and the full queue (owner only).
- `GET /v1/ai-usage` today's spend and cap.

Existing endpoints, the bot and the MCP tools keep working unchanged. `app_link` values move to
`/desk/...`; the old paths redirect.

## AI

- Uses the model key already saved on the Preferences page (Anthropic or Google), with the
  cheaper "helper" model. No new secret is needed when a key is saved; otherwise the endpoint
  reports `ai_unavailable` and the site hides the chat.
- Cap: $5 per day in America/Chicago, summed across public and desk use, enforced in the
  database before each call. Each call reserves a worst-case estimate (input size plus
  `max_tokens`) and settles to the real cost. Visitors see a friendly "the library is resting
  for today" message when the cap is reached.
- The system prompt contains only the public payload (public surface) or the owner's data
  (desk). Answers cite books by slug so the site can render cover chips.
- The AI never writes reviews.

## Design language

Light and warm. Not a dark site.

- **Paper**: warm off-white background (`#faf6ef`), white cards, soft ink text (`#26211d`),
  one confident accent (deep terracotta) plus a muted sage and a sky blue for tags.
- **Type**: a literary serif for headings and reviews (Fraunces or Newsreader from Google
  Fonts, variable, with a system serif fallback) and a clean sans for UI (Inter).
- **Covers are the art**: big real covers with a soft paper shadow, a thin spine highlight, and
  a colour wash sampled from the cover behind each hero.
- **Rhythm**: generous whitespace, a narrow reading column for reviews (~65ch), large numerals
  for ratings.

### Signature motion (CSS 3D, Web Animations and a small motion library; no 3D tools)

1. **New arrival**: a book finished or reviewed since the visitor's last visit (or in the last
   14 days) enters as a 3D book: the cover swings in from its spine, settles with a soft
   overshoot, and a hand-drawn "new" ribbon draws itself.
2. **Shelf reveal**: covers rise into place in a stagger as the shelf scrolls into view; on
   hover or touch a cover tilts toward the pointer and lifts.
3. **Open the book**: from any cover to its page, the cover morphs into the hero (shared-element
   transition with the View Transitions API where supported, a crossfade otherwise).
4. **Review reveal**: the rating fills in like ink, and paragraphs fade up line by line as they
   enter the viewport.
5. **Journal**: entries unfold like a page turning on first view.
6. **Reading now**: a slowly breathing bookmark ribbon and a progress-free "currently on my
   nightstand" card.

Every animation respects `prefers-reduced-motion` (instant, no movement) and never blocks
reading. Animations use transform and opacity only.

## Desk changes

- Book page gains a **Public page** panel: hide switch, review headline, review editor
  (plain textarea, word count, never AI), key ideas, favourite, Publish review, and a live
  **Preview** rendered with the public components.
- Library: wishlist reordering (move up/down, move to top) so the public top ten follows his
  order.
- Journal editor (`/desk/journal`): title, body, optional book link, publish switch.
- Desk AI chat (`/desk/ask`) that also sees private notes and the full queue; shows today's
  AI spend against the $5 cap.
- A link from the desk header to the public site and back.

## Order of work today

1. This spec, the public types and a fixture (done first so frontend and backend can proceed in
   parallel).
2. Migration, public payload shaper with privacy tests, public routes, desk routes.
3. Public site pages and signature animations (against the fixture, then the live API).
4. Desk publish panel, review editor, queue order, journal editor.
5. AI ask endpoints with the cap; public and desk chat UIs.
6. Accessibility, reduced motion, phone layout, performance pass; final deploy.
