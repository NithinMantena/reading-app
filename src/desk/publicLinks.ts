// Links from the desk to the public site. Full page loads, so the desk's styles never leak
// into the public pages. The slug mirrors the server's; if two books share a title the public
// page for the second one gets "-2", so this is a best guess for the rare duplicate.
import { slugify, splitTitle } from "@shared/publicSite";
import { publicRating } from "@shared/publicTypes";
import { excerptOf, writePreview } from "../public/preview";
import type { PublicBook } from "../public/types";
import type { Book } from "../lib/types";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export const publicHome = `${BASE}/`;
export const publicBookUrl = (title: string, upNext = false) =>
  `${BASE}/${upNext ? "up-next" : "books"}/${slugify(splitTitle(title).title)}`;
export const publicJournalUrl = `${BASE}/journal`;

/** A public page by its exact slug, as worked out by publicView (preferred over the title guess). */
export const publicPlaceUrl = (place: { section: "books" | "up-next"; slug: string }) => `${BASE}/${place.section}/${place.slug}`;
/** A published journal entry's public page by its exact slug. */
export const publicJournalSlugUrl = (slug: string) => `${BASE}/journal/${slug}`;

/** A published journal entry's public page (same slug rule as the public payload). */
export function publicJournalEntryUrl(title: string): string {
  return `${BASE}/journal/${slugify(title)}`;
}

// ---- Draft previews: write the draft to this browser and open the public page over it. ----

export interface ReviewDraft {
  review_headline: string | null;
  review: string | null;
  key_ideas: string[];
}

/** Opens the book's public page in a new tab with this unsaved review laid over it. */
export function openBookPreview(book: Book, draft: ReviewDraft): void {
  const { title, subtitle } = splitTitle(book.title);
  const slug = slugify(title);
  // The detail view carries sessions; the list view carries the latest one flattened.
  const done = (book.sessions ?? []).filter((x) => x.status === "finished").sort((a, b) => (b.finished_on ?? "").localeCompare(a.finished_on ?? ""));
  const latest = done[0];
  const finished = book.finished_on ?? latest?.finished_on ?? null;
  const pb: PublicBook = {
    slug,
    title,
    subtitle,
    authors: book.authors ?? [],
    cover_url: book.cover_url,
    isbn: book.isbn,
    topics: book.topics ?? [],
    description: book.description,
    status: book.library_status === "reading" ? "reading" : "finished",
    started_on: book.started_on ?? latest?.started_on ?? null,
    finished_on: finished,
    finished_year: finished ? Number(finished.slice(0, 4)) : null,
    times_read: Math.max(1, done.length),
    rating: publicRating(book.rating ?? latest?.rating ?? null),
    review_headline: draft.review_headline,
    review: draft.review,
    key_ideas: draft.key_ideas,
    review_published_at: book.review_published_at ?? new Date().toISOString(),
    review_placeholder: false,
    favorite: Boolean(book.favorite),
    news_at: null,
  };
  writePreview({ kind: "book", book: pb, written_at: new Date().toISOString() });
  window.open(`${BASE}/preview/books/${slug}`, "_blank", "noopener");
}

/** Opens the journal entry's public page in a new tab with this unsaved text. */
export function openJournalPreview(entry: { title: string; body: string; published_at: string | null }, book: Book | null): void {
  const slug = slugify(entry.title) || "draft";
  writePreview({
    kind: "journal",
    entry: {
      slug,
      title: entry.title.trim() || "Untitled",
      body: entry.body,
      excerpt: excerptOf(entry.body),
      book_slug: book && !book.public_hidden ? slugify(splitTitle(book.title).title) : null,
      published_at: entry.published_at ?? new Date().toISOString(),
    },
    written_at: new Date().toISOString(),
  });
  window.open(`${BASE}/preview/journal/${slug}`, "_blank", "noopener");
}
