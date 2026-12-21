// The public site's data contract. Everything here may be shown to anyone on the internet.
// Shaped on the server by publicSite.ts from an explicit allowlist; never add a field that
// carries private notes, who recommended a book, why it was added, or owner ids.

export interface PublicProfile {
  name: string;
  tagline: string;
}

export interface PublicBook {
  /** Stable, URL-safe, unique within the payload. */
  slug: string;
  title: string;
  /** Text after the first colon of the title, split out for display. */
  subtitle: string | null;
  authors: string[];
  cover_url: string | null;
  isbn: string | null;
  topics: string[];
  /** The book's short description (what it is about), not his review. */
  description: string | null;
  status: "finished" | "reading";
  started_on: string | null;
  finished_on: string | null;
  /** Year finished, for grouping; null when the finish date is unknown. */
  finished_year: number | null;
  times_read: number;
  /** 0–10, one decimal. Null when unrated. */
  rating: number | null;
  /** His published review. Null when there is none or it is a draft. */
  review_headline: string | null;
  review: string | null;
  key_ideas: string[];
  review_published_at: string | null;
  /** True when he has switched on "Review coming" in his desk: the book has a review page that says his review is on its way. No review text comes with it. */
  review_placeholder?: boolean;
  favorite: boolean;
  /** When this book last changed in a way worth announcing (finished or review published). */
  news_at: string | null;
}

export interface PublicUpNext {
  slug: string;
  rank: number;
  title: string;
  subtitle: string | null;
  authors: string[];
  cover_url: string | null;
  topics: string[];
  description: string | null;
  added_at: string;
}

export interface PublicJournalEntry {
  slug: string;
  title: string;
  /** Plain text; blank line between paragraphs. */
  body: string;
  excerpt: string;
  /** Slug of a book in `finished` or `reading_now`, when the entry is about one. */
  book_slug: string | null;
  published_at: string;
}

export interface PublicStats {
  finished_count: number;
  finished_this_year: number;
  average_rating: number | null;
  reviews_count: number;
  first_year: number | null;
}

/**
 * The home page's parts below the lead, in the order he set them in the desk. The lead (masthead
 * and featured book) always comes first and isn't one of these.
 */
export const HOME_SECTION_IDS = ["reviews", "year", "alltime", "nightstand", "recent", "journal", "stats", "ask"] as const;
export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

/** His picks for the top of the home page; null (or absent, from older payloads) means automatic. */
export interface PublicHome {
  /** The featured book at the top of the page: a slug in `finished` or `reading_now`. */
  lead_slug: string | null;
  /** The review in the review spotlight: a slug of a book with a written, published review. */
  review_slug: string | null;
  /** The sections he shows, in his order. Absent (older payloads) means every section, in the default order. */
  sections?: HomeSectionId[];
}

export interface PublicSite {
  profile: PublicProfile;
  reading_now: PublicBook[];
  finished: PublicBook[];
  up_next: PublicUpNext[];
  journal: PublicJournalEntry[];
  topics: string[];
  stats: PublicStats;
  home?: PublicHome;
  ai_enabled: boolean;
  generated_at: string;
}

export interface PublicAskTurn {
  role: "user" | "assistant";
  content: string;
}

export interface PublicAskRequest {
  question: string;
  history?: PublicAskTurn[];
}

export interface PublicAskResponse {
  answer: string;
  /** Slugs of books the answer mentions, for cover chips. */
  books: string[];
}

/**
 * Ratings below this are never shown publicly (his words, Dec 12 2026: "any book below an 8
 * should not have rating showing on public site"). The book still shows; its score does not.
 * The owner desk keeps every rating.
 */
export const PUBLIC_MIN_RATING = 8;

/** The rating as the public may see it: the score at 8 or above, otherwise null. */
export function publicRating(rating: number | null | undefined): number | null {
  return typeof rating === "number" && Number.isFinite(rating) && rating >= PUBLIC_MIN_RATING ? rating : null;
}
