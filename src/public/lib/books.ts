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

export function hasReview(book: Pick<PublicBook, "review" | "review_headline">): boolean {
  return Boolean(book.review?.trim() || book.review_headline?.trim());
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
}

export const NO_FILTER: ShelfFilter = { topic: null, minRating: null, reviewedOnly: false };

export function filterBooks(books: readonly PublicBook[], f: ShelfFilter): PublicBook[] {
  return books.filter((b) => {
    if (f.topic && !b.topics.includes(f.topic)) return false;
    if (f.minRating !== null && (b.rating === null || b.rating < f.minRating)) return false;
    if (f.reviewedOnly && !hasReview(b)) return false;
    return true;
  });
}

export function isFiltered(f: ShelfFilter): boolean {
  return Boolean(f.topic) || f.minRating !== null || f.reviewedOnly;
}

/** Reads shelf filters from the query string, ignoring anything unexpected. */
export function parseShelfFilter(params: URLSearchParams): ShelfFilter {
  const rating = Number(params.get("rating"));
  return {
    topic: params.get("topic")?.trim() || null,
    minRating: params.has("rating") && Number.isFinite(rating) && rating > 0 && rating <= 10 ? rating : null,
    reviewedOnly: params.get("reviewed") === "1",
  };
}

export function shelfFilterQuery(f: ShelfFilter): string {
  const p = new URLSearchParams();
  if (f.topic) p.set("topic", f.topic);
  if (f.minRating !== null) p.set("rating", String(f.minRating));
  if (f.reviewedOnly) p.set("reviewed", "1");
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
  const reviewed = site.finished.find(hasReview);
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
      out.push({ book, href: `/books/${book.slug}` });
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
