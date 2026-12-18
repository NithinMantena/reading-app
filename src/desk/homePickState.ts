// What the Featured page's front-page pickers offer and what shows now. Pure (no network, no
// React), so tests can load it without the desk's API client.
import type { PublicProfileSettings } from "../lib/types";
import { automaticLead, writtenReviews, type LeadPick } from "../public/lib/books";
import type { PublicBook } from "../public/types";

function byTitle(a: PublicBook, b: PublicBook) {
  return a.title.localeCompare(b.title);
}

export interface HomePickState {
  /** Book id -> public book, for books on the public site. */
  options: { reading: { id: string; book: PublicBook }[]; finished: { id: string; book: PublicBook }[]; reviews: { id: string; book: PublicBook }[] };
  autoLead: LeadPick | null;
  autoReview: PublicBook | null;
  /** The chosen ids as stored, and whether each actually shows (it may have left the site). */
  lead: { id: string | null; shows: boolean };
  review: { id: string | null; shows: boolean };
}

/** Works out the pickers' options and what shows now. Pure: exported for tests. */
export function homePickState(
  site: { finished: PublicBook[]; reading_now: PublicBook[]; home?: { lead_slug: string | null; review_slug: string | null } },
  idBySlug: Map<string, string>,
  profile: Pick<PublicProfileSettings, "home_lead_book_id" | "home_review_book_id"> | null,
  now = Date.now(),
): HomePickState {
  const withId = (book: PublicBook) => ({ id: idBySlug.get(book.slug) ?? "", book });
  const reading = site.reading_now.map(withId).filter((x) => x.id).sort((a, b) => byTitle(a.book, b.book));
  const finished = site.finished.map(withId).filter((x) => x.id).sort((a, b) => byTitle(a.book, b.book));
  const reviews = writtenReviews(site).map(withId).filter((x) => x.id);
  const leadId = profile?.home_lead_book_id ?? null;
  const reviewId = profile?.home_review_book_id ?? null;
  const slugOf = (id: string | null) => (id ? [...idBySlug].find(([, v]) => v === id)?.[0] ?? null : null);
  return {
    options: { reading, finished, reviews },
    autoLead: automaticLead(site, now),
    autoReview: reviews[0]?.book ?? null,
    lead: { id: leadId, shows: Boolean(leadId && site.home?.lead_slug && site.home.lead_slug === slugOf(leadId)) },
    review: { id: reviewId, shows: Boolean(reviewId && site.home?.review_slug && site.home.review_slug === slugOf(reviewId)) },
  };
}
