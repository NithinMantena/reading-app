// Pure helpers for the public site: no DOM, no React. Covered by tests/public-books.test.ts.
import type { PublicAskTurn, PublicBook, PublicSite, PublicUpNext } from "../types";

export type CoverSize = "S" | "M" | "L";

const OL_SIZE = /-(?:S|M|L)(\.(?:jpe?g|png|webp))(\?.*)?$/i;

/** Rewrites an Open Library cover URL to another size; other URLs pass through untouched. */
export function coverAt(url: string | null | undefined, size: CoverSize): string | null {
  if (!url) return null;
  if (!/covers\.openlibrary\.org/i.test(url)) return url;
  return url.replace(OL_SIZE, (_m, ext: string, query: string | undefined) => `-${size}${ext}${query ?? ""}`);
}

/** Plain text to paragraphs: blank lines separate; single line breaks are kept inside a paragraph. */
export function paragraphs(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** "A", "A and B", "A, B and C". Empty string when there are no authors. */
export function byline(authors: readonly string[]): string {
  const names = authors.map((a) => a.trim()).filter(Boolean);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Year, month (1–12) and day for a date-only or timestamp string, without time-zone drift for date-only values. */
function dateParts(iso: string): { y: number; m: number; d: number } | null {
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (plain) return { y: Number(plain[1]), m: Number(plain[2]), d: Number(plain[3]) };
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
}

export type DateStyle = "long" | "short" | "month";

/** "8 December 2026" (long), "8 Dec 2026" (short) or "December 2026" (month). Null for missing or bad input. */
export function formatDate(iso: string | null | undefined, style: DateStyle = "long"): string | null {
  if (!iso) return null;
  const p = dateParts(iso);
  if (!p || p.m < 1 || p.m > 12) return null;
  const month = MONTHS[p.m - 1];
  if (style === "month") return `${month} ${p.y}`;
  if (style === "short") return `${p.d} ${month.slice(0, 3)} ${p.y}`;
  return `${p.d} ${month} ${p.y}`;
}

/** Ratings are 0–10 with one decimal; whole numbers read better without ".0". */
/**
 * The rating a visitor may see. The server already withholds anything under 8; this keeps the
 * rule even if a lower number ever reached the page.
 */
export function shownRating(book: { rating: number | null }): number | null {
  return book.rating !== null && book.rating >= 8 ? book.rating : null;
}

export function formatRating(rating: number): string {
  const r = Math.round(rating * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function timesReadLabel(times: number): string | null {
  if (!Number.isFinite(times) || times < 2) return null;
  if (times === 2) return "Read twice";
  const words = ["three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return `Read ${words[times - 3] ?? String(times)} times`;
}

/**
 * The book has a review page: a published review, or his "Review coming" switch is on (that page
 * says the review is on its way). True for finished books and for books still being read.
 */
export function hasReview(book: Pick<PublicBook, "review" | "review_headline"> & { review_placeholder?: boolean }): boolean {
  return book.review_placeholder === true || Boolean(book.review?.trim() || book.review_headline?.trim());
}

/** Where a book's review lives: its own page, apart from the book's facts. */
export function reviewPath(slug: string): string {
  return `/books/${slug}/review`;
}

/**
 * Where pressing a book leads: its review page when it has one (written, or marked as coming),
 * otherwise the page about the book. The review page links on to the page about the book.
 */
export function bookPath(book: Pick<PublicBook, "slug" | "review" | "review_headline"> & { review_placeholder?: boolean }): string {
  return hasReview(book) ? reviewPath(book.slug) : `/books/${book.slug}`;
}

/** The visible label for a book whose "Review coming" switch is on in his desk. */
export const PLACEHOLDER_LABEL = "Nithin's review is coming.";

export function isPlaceholderReview(book: Pick<PublicBook, "review_placeholder">): boolean {
  return book.review_placeholder === true;
}

/**
 * A review in his own words: published and not a labelled stand-in. Only these are presented as
 * reviews (spotlight, cards, "Read the review", the "Reviewed only" filter). A placeholder still
 * has its review page, reached from the book's own page.
 */
export function hasWrittenReview(book: Pick<PublicBook, "review" | "review_headline" | "review_placeholder">): boolean {
  return hasReview(book) && !isPlaceholderReview(book);
}

const DAY = 86_400_000;

/**
 * Is this worth announcing to this visitor? Newer than their last visit, or, on a first visit,
 * within the last `windowDays` days.
 */
export function isNew(newsAt: string | null | undefined, since: string | null, now: number, windowDays = 14): boolean {
  if (!newsAt) return false;
  const at = Date.parse(newsAt);
  if (Number.isNaN(at) || at > now + DAY) return false;
  if (since) {
    const s = Date.parse(since);
    if (!Number.isNaN(s)) return at > s;
  }
  return now - at <= windowDays * DAY;
}

export interface YearGroup<T> {
  year: number | null;
  books: T[];
}

/** Groups by finish year, newest year first; books without a year go last. Order inside a group is kept. */
export function groupByYear<T extends { finished_year: number | null }>(books: readonly T[]): YearGroup<T>[] {
  const map = new Map<number | null, T[]>();
  for (const b of books) {
    const list = map.get(b.finished_year);
    if (list) list.push(b);
    else map.set(b.finished_year, [b]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : b - a))
    .map(([year, list]) => ({ year, books: list }));
}

export interface ShelfFilter {
  topic: string | null;
  minRating: number | null;
  reviewedOnly: boolean;
  /** A finish year, or "earlier" for books with no recorded finish date. */
  year: number | "earlier" | null;
  /** Free text matched against title, subtitle, authors and topics. */
  q: string;
}

export const NO_FILTER: ShelfFilter = { topic: null, minRating: null, reviewedOnly: false, year: null, q: "" };

/** Lower-case, accent-free text for forgiving search. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Every word of the query appears somewhere in the book's title, subtitle, authors or topics. */
export function matchesQuery(book: Pick<PublicBook, "title" | "subtitle" | "authors" | "topics">, q: string): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([book.title, book.subtitle ?? "", ...book.authors, ...book.topics].join(" "));
  return words.every((w) => hay.includes(w));
}

export function filterBooks(books: readonly PublicBook[], f: ShelfFilter): PublicBook[] {
  return books.filter((b) => {
    if (f.topic && !b.topics.includes(f.topic)) return false;
    if (f.minRating !== null && (b.rating === null || b.rating < f.minRating)) return false;
    if (f.reviewedOnly && !hasWrittenReview(b)) return false;
    if (f.year === "earlier" && b.finished_year !== null) return false;
    if (typeof f.year === "number" && b.finished_year !== f.year) return false;
    if (f.q && !matchesQuery(b, f.q)) return false;
    return true;
  });
}

export function isFiltered(f: ShelfFilter): boolean {
  return Boolean(f.topic) || f.minRating !== null || f.reviewedOnly || f.year !== null || f.q.trim() !== "";
}

/** Reads shelf filters from the query string, ignoring anything unexpected. */
export function parseShelfFilter(params: URLSearchParams): ShelfFilter {
  const rating = Number(params.get("rating"));
  const rawYear = params.get("year");
  const year = rawYear === "earlier" ? "earlier" : rawYear && /^\d{4}$/.test(rawYear) ? Number(rawYear) : null;
  return {
    topic: params.get("topic")?.trim() || null,
    minRating: params.has("rating") && Number.isFinite(rating) && rating > 0 && rating <= 10 ? rating : null,
    reviewedOnly: params.get("reviewed") === "1",
    year,
    q: (params.get("q") ?? "").trim().slice(0, 80),
  };
}

export function shelfFilterQuery(f: ShelfFilter): string {
  const p = new URLSearchParams();
  if (f.topic) p.set("topic", f.topic);
  if (f.minRating !== null) p.set("rating", String(f.minRating));
  if (f.reviewedOnly) p.set("reviewed", "1");
  if (f.year !== null) p.set("year", String(f.year));
  if (f.q.trim()) p.set("q", f.q.trim());
  const s = p.toString();
  return s ? `?${s}` : "";
}

export interface TopicCount {
  topic: string;
  count: number;
}

/** Topics that actually appear on the given books, most used first, then A to Z. */
export function topicsInUse(books: readonly { topics: readonly string[] }[]): TopicCount[] {
  const counts = new Map<string, number>();
  for (const b of books) for (const t of new Set(b.topics)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/** A finished or currently-reading book by slug. */
export function findBook(site: Pick<PublicSite, "finished" | "reading_now">, slug: string | undefined | null): PublicBook | undefined {
  if (!slug) return undefined;
  return site.finished.find((b) => b.slug === slug) ?? site.reading_now.find((b) => b.slug === slug);
}

export function findUpNext(site: Pick<PublicSite, "up_next">, slug: string | undefined | null): PublicUpNext | undefined {
  if (!slug) return undefined;
  return site.up_next.find((b) => b.slug === slug);
}

/** The items either side of `slug` in a list (list order: `prev` comes before it, `next` after). */
export function neighbours<T extends { slug: string }>(list: readonly T[], slug: string): { prev: T | null; next: T | null } {
  const i = list.findIndex((b) => b.slug === slug);
  if (i < 0) return { prev: null, next: null };
  return { prev: list[i - 1] ?? null, next: list[i + 1] ?? null };
}

/* ---------- Editorial emphasis ---------- */

export const FEATURE_RATING = 9;

export type FeatureTier = "reviewed" | "favorite" | "top" | null;

type TierFields = "review" | "review_headline" | "review_placeholder" | "favorite" | "rating";

/**
 * Why a book earns emphasis: a written review first, then a favourite, then a rating of nine or
 * more. A placeholder review earns nothing: the book is judged as if it had no review yet.
 */
export function featureTier(book: Pick<PublicBook, TierFields>): FeatureTier {
  if (hasWrittenReview(book)) return "reviewed";
  if (book.favorite) return "favorite";
  if (book.rating !== null && book.rating >= FEATURE_RATING) return "top";
  return null;
}

export function isFeatured(book: Pick<PublicBook, TierFields>): boolean {
  return featureTier(book) !== null;
}

const TIER_ORDER: Record<Exclude<FeatureTier, null>, number> = { reviewed: 0, favorite: 1, top: 2 };

function time(iso: string | null | undefined): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

/** Emphasised books in editorial order: reviewed (newest review first), favourites, then top-rated; ties keep shelf order. */
export function featuredBooks(books: readonly PublicBook[]): PublicBook[] {
  return books
    .map((book, i) => ({ book, i, tier: featureTier(book) }))
    .filter((x): x is { book: PublicBook; i: number; tier: Exclude<FeatureTier, null> } => x.tier !== null)
    .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || (a.tier === "reviewed" ? time(b.book.review_published_at) - time(a.book.review_published_at) : 0) || a.i - b.i)
    .map((x) => x.book);
}

/** Splits a list into the books that get emphasis and the quiet rest, each in its original order. */
export function splitFeatured<T extends Pick<PublicBook, TierFields>>(books: readonly T[]): { featured: T[]; quiet: T[] } {
  const featured: T[] = [];
  const quiet: T[] = [];
  for (const b of books) (isFeatured(b) ? featured : quiet).push(b);
  return { featured, quiet };
}

export const ARRIVAL_DAYS = 60;

/** A new arrival: finished, reviewed or added to the list within the last `windowDays` days. */
export function isArrival(iso: string | null | undefined, now: number, windowDays = ARRIVAL_DAYS): boolean {
  if (!iso) return false;
  const at = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(at) || at > now + DAY) return false;
  return now - at <= windowDays * DAY;
}

/** A finished book that is a new arrival: its finish date, review date or news stamp is recent. */
export function isBookArrival(book: Pick<PublicBook, "status" | "finished_on" | "review_published_at" | "news_at">, now: number): boolean {
  if (book.status !== "finished") return false;
  return isArrival(book.finished_on, now) || isArrival(book.review_published_at, now) || isArrival(book.news_at, now);
}

export type LeadReason = "chosen" | "best" | "reviewed" | "favorite" | "top" | "finished" | "reading";

export interface LeadPick {
  book: PublicBook;
  reason: LeadReason;
  /** For "best": the year it is the best-rated book of. */
  year?: number;
}

/**
 * The home page's lead story, which should rarely change (his rule, Dec 11): the best-rated
 * book finished this year. Before anything is rated this year, last rated year's best keeps
 * the spot. Ties go to a favourite, then a written review, then whichever finished first, so a
 * later book only takes over by rating higher. With no ratings at all: the latest written
 * review, then a placeholder review page, then a favourite or top-rated finish, then the latest
 * finish, then whatever is being read.
 */
export function pickLead(site: Pick<PublicSite, "finished" | "reading_now" | "home">, now: number = Date.now()): LeadPick | null {
  // The book he chose in the desk wins; if it is the one the rule would pick anyway, it keeps
  // the rule's label ("My best book of ..."), otherwise it is simply featured.
  const auto = automaticLead(site, now);
  const slug = site.home?.lead_slug;
  if (slug) {
    const book = site.finished.find((b) => b.slug === slug) ?? site.reading_now.find((b) => b.slug === slug);
    if (book) return auto && auto.book.slug === book.slug ? auto : { book, reason: "chosen" };
  }
  return auto;
}

/** The lead the rule picks when he hasn't chosen one (see `pickLead`). */
export function automaticLead(site: Pick<PublicSite, "finished" | "reading_now">, now: number = Date.now()): LeadPick | null {
  const rated = site.finished.filter((b) => b.rating !== null && b.finished_year !== null);
  if (rated.length) {
    const thisYear = new Date(now).getFullYear();
    const years = [...new Set(rated.map((b) => b.finished_year as number))].filter((y) => y <= thisYear).sort((a, b) => b - a);
    const year = years[0];
    if (year !== undefined) {
      const best = rated
        .filter((b) => b.finished_year === year)
        .sort(
          (a, b) =>
            (b.rating as number) - (a.rating as number) ||
            Number(b.favorite) - Number(a.favorite) ||
            Number(hasReview(b) && !isPlaceholderReview(b)) - Number(hasReview(a) && !isPlaceholderReview(a)) ||
            (a.finished_on ?? "9999").localeCompare(b.finished_on ?? "9999") ||
            a.slug.localeCompare(b.slug),
        )[0];
      if (best) return { book: best, reason: "best", year };
    }
  }
  const reviewed = [...site.finished, ...site.reading_now]
    .map((book, i) => ({ book, i }))
    .filter((x) => hasReview(x.book))
    // A written review always leads a placeholder; within each, the newest first.
    .sort((a, b) => Number(isPlaceholderReview(a.book)) - Number(isPlaceholderReview(b.book)) || time(b.book.review_published_at) - time(a.book.review_published_at) || a.i - b.i)[0];
  if (reviewed) return { book: reviewed.book, reason: "reviewed" };
  const standout = site.finished.find((b) => b.favorite || (b.rating !== null && b.rating >= FEATURE_RATING));
  if (standout) return { book: standout, reason: standout.favorite ? "favorite" : "top" };
  if (site.finished[0]) return { book: site.finished[0], reason: "finished" };
  if (site.reading_now[0]) return { book: site.reading_now[0], reason: "reading" };
  return null;
}

/** The first `max` characters of a text, cut at a sentence or word end. */
export function clip(text: string | null | undefined, max = 220): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (stop > max * 0.55) return cut.slice(0, stop + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).trimEnd()}…`;
}

/** Rough reading time for a review, in whole minutes (never less than one). */
export function readingMinutes(text: string | null | undefined): number {
  const words = (text ?? "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}

export type HeroReason = "new" | "reviewed" | "finished" | "reading";

export interface HeroPick {
  book: PublicBook;
  reason: HeroReason;
}

/**
 * The home page's centrepiece: the newest arrival for this visitor, else the latest reviewed
 * book, else the latest finished one, else whatever is being read.
 */
export function pickHero(site: Pick<PublicSite, "finished" | "reading_now">, since: string | null, now: number): HeroPick | null {
  const fresh = site.finished
    .filter((b) => isNew(b.news_at, since, now))
    .sort((a, b) => Date.parse(b.news_at ?? "") - Date.parse(a.news_at ?? ""));
  if (fresh[0]) return { book: fresh[0], reason: "new" };
  const reviewed = site.finished.find(hasReview);
  if (reviewed) return { book: reviewed, reason: "reviewed" };
  if (site.finished[0]) return { book: site.finished[0], reason: "finished" };
  if (site.reading_now[0]) return { book: site.reading_now[0], reason: "reading" };
  return null;
}

/** Starter questions for "Ask my library", built only from what the payload contains. */
export function starterQuestions(site: Pick<PublicSite, "finished" | "reading_now" | "up_next">, max = 5): string[] {
  const out: string[] = [];
  const rated = site.finished.filter((b) => b.rating !== null);
  if (site.finished.some((b) => b.favorite)) out.push("Which books are the all-time favourites here?");
  else if (rated.length > 1) out.push("Which books are rated highest?");
  const reviewed = site.finished.find((b) => hasReview(b) && !isPlaceholderReview(b));
  if (reviewed) out.push(`What does the review of ${reviewed.title} say?`);
  const topic = topicsInUse(site.finished)[0];
  if (topic && topic.count > 1) out.push(`What's on the shelf about ${topic.topic.toLowerCase()}?`);
  if (site.reading_now.length) out.push("What is being read right now?");
  if (site.up_next.length) out.push("What's coming up next on the reading list?");
  if (site.finished.length > 3) out.push("Where should I start with this shelf?");
  return out.slice(0, max);
}

/** The conversation tail sent with a question: at most `n` turns, each trimmed to a sane length. */
export function lastTurns(turns: readonly PublicAskTurn[], n = 6, maxChars = 1200): PublicAskTurn[] {
  return turns.slice(-n).map((t) => ({ role: t.role, content: t.content.length > maxChars ? `${t.content.slice(0, maxChars - 1)}…` : t.content }));
}

/** Books mentioned by slug in an answer, in order, without repeats; unknown slugs are dropped. */
export function resolveSlugs(site: Pick<PublicSite, "finished" | "reading_now" | "up_next">, slugs: readonly string[] | undefined): Array<{ book: PublicBook | PublicUpNext; href: string }> {
  const seen = new Set<string>();
  const out: Array<{ book: PublicBook | PublicUpNext; href: string }> = [];
  for (const slug of slugs ?? []) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    const book = findBook(site, slug);
    if (book) {
      out.push({ book, href: bookPath(book) });
      continue;
    }
    const next = findUpNext(site, slug);
    if (next) out.push({ book: next, href: `/up-next/${next.slug}` });
  }
  return out;
}

export function pluralise(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Every published review, finished books and current reads alike: written reviews first,
 * then labeled placeholders, newest first within each.
 */
export function reviewedBooks(site: Pick<PublicSite, "finished" | "reading_now">): PublicBook[] {
  return [...site.finished, ...site.reading_now]
    .map((book, i) => ({ book, i }))
    .filter((x) => hasReview(x.book))
    .sort((a, b) => Number(isPlaceholderReview(a.book)) - Number(isPlaceholderReview(b.book)) || time(b.book.review_published_at) - time(a.book.review_published_at) || a.i - b.i)
    .map((x) => x.book);
}

/**
 * The reviews he has written, newest first: what the home page spotlights and the Reviews page
 * leads with. Labelled placeholders are left out (see `reviewsInProgress`).
 */
export function writtenReviews(site: Pick<PublicSite, "finished" | "reading_now">): PublicBook[] {
  return reviewedBooks(site).filter((b) => !isPlaceholderReview(b));
}

/**
 * The reviews for the home page's review band: the one he chose in the desk first (when it is a
 * written review on the site), then the rest newest first. `chosen` says whether his pick leads.
 */
export function homeReviews(site: Pick<PublicSite, "finished" | "reading_now" | "home">): { books: PublicBook[]; chosen: boolean } {
  const all = writtenReviews(site);
  const slug = site.home?.review_slug;
  const i = slug ? all.findIndex((b) => b.slug === slug) : -1;
  if (i <= 0) return { books: all, chosen: i === 0 };
  return { books: [all[i], ...all.slice(0, i), ...all.slice(i + 1)], chosen: true };
}

/** Review pages whose text is still a labelled placeholder, newest first. */
export function reviewsInProgress(site: Pick<PublicSite, "finished" | "reading_now">): PublicBook[] {
  return reviewedBooks(site).filter(isPlaceholderReview);
}

export interface ShelfStat {
  value: string;
  label: string;
}

/**
 * The home page's row of numbers, from the payload only. Four when there is enough to say, so the
 * row stays balanced: books finished, finished this year, then (as available) the average rating
 * the server chooses to publish, reviews written, books in progress and the most-read topic.
 * No average is worked out here: ratings under 8 are not public, so one would mislead.
 */
export function shelfStats(site: Pick<PublicSite, "stats" | "finished" | "reading_now">, max = 4): ShelfStat[] {
  const { stats } = site;
  const out: ShelfStat[] = [];
  if (stats.finished_count > 0) out.push({ value: String(stats.finished_count), label: stats.first_year ? `books finished since ${stats.first_year}` : "books finished" });
  if (stats.finished_this_year > 0) out.push({ value: String(stats.finished_this_year), label: "finished this year" });
  if (stats.average_rating !== null) out.push({ value: formatRating(stats.average_rating), label: "average rating, out of 10" });
  if (stats.reviews_count > 0) out.push({ value: String(stats.reviews_count), label: stats.reviews_count === 1 ? "review written" : "reviews written" });
  if (site.reading_now.length > 0) out.push({ value: String(site.reading_now.length), label: site.reading_now.length === 1 ? "book in progress" : "books in progress" });
  const top = topicsInUse(site.finished)[0];
  if (top && top.count > 1) out.push({ value: String(top.count), label: `books on ${top.topic.toLowerCase()}, the most-read topic` });
  return out.slice(0, max);
}

function byRatingThenFavourite(a: PublicBook, b: PublicBook): number {
  return (b.rating ?? 0) - (a.rating ?? 0) || Number(b.favorite) - Number(a.favorite);
}

/** The best-rated books finished in one year (8 and up), highest first, leaving out any already shown. */
export function favouritesOfYear(books: readonly PublicBook[], year: number, exclude: ReadonlySet<string> = new Set(), max = 4): PublicBook[] {
  return books
    .filter((b) => b.finished_year === year && (b.rating ?? 0) >= 8 && !exclude.has(b.slug))
    .sort(byRatingThenFavourite)
    .slice(0, max);
}

/**
 * "Pick one for me": a finished book worth suggesting (reviewed, a favourite, or rated 8 and up),
 * at random, never the same one twice running. Null when there is nothing to suggest.
 */
export function pickOne(books: readonly PublicBook[], last: string | null = null, random: () => number = Math.random): PublicBook | null {
  const good = books.filter((b) => b.status === "finished" && (isFeatured(b) || shownRating(b) !== null));
  const fresh = good.length > 1 ? good.filter((b) => b.slug !== last) : good;
  return fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))] ?? null;
}

/**
 * Where to borrow a book: WorldCat, the libraries' shared catalogue. Not a store, and nothing is
 * earned from it. By ISBN when there is a real one, otherwise by title and first author.
 */
export function libraryUrl(book: { title: string; authors: readonly string[]; isbn?: string | null }): string {
  const isbn = (book.isbn ?? "").replace(/[\s-]/g, "");
  const q = /^(?:\d{13}|\d{9}[\dXx])$/.test(isbn) ? `bn:${isbn}` : [book.title, book.authors[0]].filter(Boolean).join(" ");
  return `https://search.worldcat.org/search?q=${encodeURIComponent(q)}`;
}

/** All-time favourites: books marked as favourites or rated 9 and up, highest first. */
export function allTimeFavourites(books: readonly PublicBook[], exclude: ReadonlySet<string> = new Set(), max = 5): PublicBook[] {
  return books
    .filter((b) => (b.favorite || (b.rating ?? 0) >= 9) && !exclude.has(b.slug))
    .sort(byRatingThenFavourite)
    .slice(0, max);
}
