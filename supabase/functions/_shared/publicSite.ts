// Shapes the public site's payload from database rows. This is the privacy boundary: every
// field is copied explicitly from an allowlist, so private columns (notes, who recommended a
// book, why it was added, owner ids, import details, archived or hidden rows, draft reviews)
// can never reach the public API by accident. Pure functions, unit tested.
import { HOME_SECTION_IDS, publicRating, type HomeSectionId, type PublicBook, type PublicHome, type PublicJournalEntry, type PublicProfile, type PublicSite, type PublicUpNext } from "./publicTypes.ts";

export const UP_NEXT_LIMIT = 10;

/** A row of books_with_latest_session plus the number of finished sessions. */
export interface BookRow {
  id: string;
  title: string;
  authors: string[] | null;
  isbn: string | null;
  topics: string[] | null;
  cover_url: string | null;
  description: string | null;
  library_status: string;
  archived_at: string | null;
  public_hidden: boolean | null;
  review_headline: string | null;
  review: string | null;
  key_ideas: string[] | null;
  review_published_at: string | null;
  review_placeholder?: boolean | null;
  favorite: boolean | null;
  queue_rank: number | null;
  created_at: string;
  updated_at?: string;
  started_on: string | null;
  finished_on: string | null;
  /** 'year' when only the finish year is known; the stored day is then a stand-in and never shown. */
  finished_precision?: string | null;
  rating: number | string | null;
  finished_sessions?: number;
  // Present on the row but never copied: recommended_by, why_read, notes, session_notes, owner_id, import_source.
  [private_: string]: unknown;
}

export interface JournalRow {
  id: string;
  title: string;
  body: string;
  book_id: string | null;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
}

export interface ProfileSettings {
  name?: string;
  tagline?: string;
  ai_daily_cap_usd?: number;
  ai_public_enabled?: boolean;
  /** The book he chose for the top of the home page; null means automatic (best of the year). */
  home_lead_book_id?: string | null;
  /** The review he chose for the home page's review spotlight; null means automatic (the latest). */
  home_review_book_id?: string | null;
  /** The home page sections below the lead: every section once, in his order, each shown or hidden. */
  home_sections?: HomeSectionSetting[];
}

export interface HomeSectionSetting {
  id: HomeSectionId;
  shown: boolean;
}

export const DEFAULT_HOME_SECTIONS: HomeSectionSetting[] = HOME_SECTION_IDS.map((id) => ({ id, shown: true }));

/**
 * A stored section list made whole: known ids only, each once, in the stored order, with any
 * section missing from it (one added later, say) added at the end, shown.
 */
export function homeSections(raw: unknown): HomeSectionSetting[] {
  const known = new Set<string>(HOME_SECTION_IDS);
  const seen = new Set<string>();
  const out: HomeSectionSetting[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const id = item && typeof item === "object" ? (item as { id?: unknown }).id : undefined;
    if (typeof id !== "string" || !known.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id: id as HomeSectionId, shown: (item as { shown?: unknown }).shown !== false });
  }
  for (const id of HOME_SECTION_IDS) if (!seen.has(id)) out.push({ id, shown: true });
  return out;
}

export const DEFAULT_PROFILE: Required<ProfileSettings> = {
  name: "Nithin's Nightstand",
  tagline: "Books I've read, what I thought of them, and what I'm reading next.",
  ai_daily_cap_usd: 5,
  ai_public_enabled: true,
  home_lead_book_id: null,
  home_review_book_id: null,
  home_sections: DEFAULT_HOME_SECTIONS,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bookIdOrNull = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null);

export function profileSettings(raw: unknown): Required<ProfileSettings> {
  const p = (raw && typeof raw === "object" ? raw : {}) as ProfileSettings;
  const cap = Number(p.ai_daily_cap_usd);
  return {
    name: typeof p.name === "string" && p.name.trim() ? p.name.trim().slice(0, 80) : DEFAULT_PROFILE.name,
    tagline: typeof p.tagline === "string" && p.tagline.trim() ? p.tagline.trim().slice(0, 240) : DEFAULT_PROFILE.tagline,
    // Hard ceiling of $5/day whatever is stored; lower values are honoured.
    ai_daily_cap_usd: Number.isFinite(cap) && cap >= 0 ? Math.min(cap, 5) : DEFAULT_PROFILE.ai_daily_cap_usd,
    ai_public_enabled: p.ai_public_enabled !== false,
    home_lead_book_id: bookIdOrNull(p.home_lead_book_id),
    home_review_book_id: bookIdOrNull(p.home_review_book_id),
    home_sections: homeSections(p.home_sections),
  };
}

export function slugify(s: string): string {
  const base = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(":")[0]
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return base || "untitled";
}

export function splitTitle(title: string): { title: string; subtitle: string | null } {
  const i = title.indexOf(": ");
  if (i <= 0) return { title: title.trim(), subtitle: null };
  return { title: title.slice(0, i).trim(), subtitle: title.slice(i + 2).trim() || null };
}

function normKey(b: BookRow): string {
  const t = (b.title ?? "").toLowerCase().split(":")[0].replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const a = (b.authors ?? [])[0]?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() ?? "";
  return `${t}|${a}`;
}

function cleanList(v: string[] | null | undefined, max = 12): string[] {
  return (v ?? []).map((s) => String(s).trim()).filter(Boolean).slice(0, max);
}

function num(v: number | string | null): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

function day(v: string | null): string | null {
  return v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
}

function isVisible(b: BookRow): boolean {
  return !b.archived_at && !b.public_hidden;
}

/**
 * The review fields a visitor may see.
 *
 * review_placeholder is the "Review coming" switch in his desk (Dec 21: moved from Chip War to
 * Focus, any book can have it). A book with it on shows only that his review is on its way: no
 * review text is ever sent for it, whatever the row holds, so a draft or stand-in text can never
 * leak. Otherwise a review is published when he flipped Publish and there is text. Drafts are
 * never sent.
 */
function publishedReview(b: BookRow) {
  if (b.review_placeholder) {
    return { review_headline: null, review: null, key_ideas: [] as string[], review_published_at: null, review_placeholder: true };
  }
  const live = Boolean(b.review_published_at) && Boolean((b.review ?? "").trim() || (b.review_headline ?? "").trim());
  return live
    ? {
        review_headline: (b.review_headline ?? "").trim() || null,
        review: (b.review ?? "").replace(/\r\n/g, "\n").trim() || null,
        key_ideas: cleanList(b.key_ideas, 12),
        review_published_at: b.review_published_at,
        review_placeholder: false,
      }
    : { review_headline: null, review: null, key_ideas: [] as string[], review_published_at: null, review_placeholder: false };
}

/** Score used to choose which duplicate copy of a book to show. */
function richness(b: BookRow): number {
  return (b.review_published_at ? 4 : 0) + (num(b.rating) !== null ? 2 : 0) + (b.cover_url ? 1 : 0);
}

function dedupe(rows: BookRow[]): BookRow[] {
  const byKey = new Map<string, BookRow & { _times: number }>();
  for (const b of rows) {
    const keys = [b.isbn ? `isbn:${b.isbn}` : null, `t:${normKey(b)}`].filter(Boolean) as string[];
    const existing = keys.map((k) => byKey.get(k)).find(Boolean);
    const times = Math.max(1, b.finished_sessions ?? 1);
    if (!existing) {
      const entry = { ...b, _times: times };
      keys.forEach((k) => byKey.set(k, entry));
      continue;
    }
    const [main, other] = richness(b) > richness(existing) ? [b, existing] : [existing, b];
    // Fill gaps in the copy we show from the other copy (a cover, a description, topics).
    const keep = {
      ...main,
      cover_url: main.cover_url || other.cover_url,
      description: main.description || other.description,
      topics: main.topics?.length ? main.topics : other.topics,
      _times: existing._times + times,
    };
    for (const [k, v] of byKey) if (v === existing) byKey.set(k, keep);
    keys.forEach((k) => byKey.set(k, keep));
  }
  return [...new Set(byKey.values())].map((b) => ({ ...b, finished_sessions: b._times }));
}

function uniqueSlugger() {
  const used = new Set<string>();
  return (title: string) => {
    const base = slugify(title);
    let s = base;
    for (let i = 2; used.has(s); i++) s = `${base}-${i}`;
    used.add(s);
    return s;
  };
}

/** Newest first; a year-only finish sorts after the dated finishes of that year. */
function finishSortKey(b: BookRow): string {
  const d = day(b.finished_on);
  if (!d) return "";
  return b.finished_precision === "year" ? `${d.slice(0, 4)}-00` : d;
}

function toPublicBook(b: BookRow, slug: string, status: "finished" | "reading"): PublicBook {
  const { title, subtitle } = splitTitle(b.title);
  const finishedDay = status === "finished" ? day(b.finished_on) : null;
  const yearOnly = finishedDay !== null && b.finished_precision === "year";
  const finished = yearOnly ? null : finishedDay;
  const review = publishedReview(b);
  const news = [review.review_published_at, finished ? `${finished}T12:00:00.000Z` : null, status === "reading" && day(b.started_on) ? `${day(b.started_on)}T12:00:00.000Z` : null]
    .filter(Boolean)
    .sort()
    .pop() ?? null;
  return {
    slug,
    title,
    subtitle,
    authors: cleanList(b.authors, 8),
    cover_url: b.cover_url && /^https:\/\//.test(b.cover_url) ? b.cover_url : null,
    isbn: b.isbn ?? null,
    topics: cleanList(b.topics, 6),
    description: (b.description ?? "").trim().slice(0, 1200) || null,
    status,
    started_on: day(b.started_on),
    finished_on: finished,
    finished_year: finishedDay ? Number(finishedDay.slice(0, 4)) : null,
    times_read: status === "finished" ? Math.max(1, b.finished_sessions ?? 1) : 0,
    rating: status === "finished" ? publicRating(num(b.rating)) : null,
    ...review,
    favorite: Boolean(b.favorite),
    news_at: news,
  };
}

export interface ShapeInput {
  books: BookRow[];
  journal: JournalRow[];
  profile: unknown;
  aiAvailable: boolean;
  now?: Date;
}

export function shapePublicSite({ books, journal, profile, aiAvailable, now = new Date() }: ShapeInput): PublicSite {
  const settings = profileSettings(profile);
  const visible = books.filter(isVisible);
  const slug = uniqueSlugger();

  const finishedRows = dedupe(visible.filter((b) => b.library_status === "finished")).sort((a, b) => {
    const fa = finishSortKey(a);
    const fb = finishSortKey(b);
    return fb.localeCompare(fa) || b.created_at.localeCompare(a.created_at);
  });
  const finished = finishedRows.map((b) => toPublicBook(b, slug(b.title), "finished"));
  const finishedById = new Map(finishedRows.map((b, i) => [b.id, finished[i]]));

  const readingRows = visible
    .filter((b) => b.library_status === "reading")
    .sort((a, b) => (day(b.started_on) ?? "").localeCompare(day(a.started_on) ?? "") || b.created_at.localeCompare(a.created_at));
  const reading_now = readingRows.map((b) => toPublicBook(b, slug(b.title), "reading"));
  const readingById = new Map(readingRows.map((b, i) => [b.id, reading_now[i]]));

  const up_next: PublicUpNext[] = visible
    .filter((b) => b.library_status === "want_to_read")
    .sort((a, b) => (a.queue_rank ?? Number.MAX_SAFE_INTEGER) - (b.queue_rank ?? Number.MAX_SAFE_INTEGER) || a.created_at.localeCompare(b.created_at))
    .slice(0, UP_NEXT_LIMIT)
    .map((b, i) => {
      const { title, subtitle } = splitTitle(b.title);
      return {
        slug: slug(b.title),
        rank: i + 1,
        title,
        subtitle,
        authors: cleanList(b.authors, 8),
        cover_url: b.cover_url && /^https:\/\//.test(b.cover_url) ? b.cover_url : null,
        topics: cleanList(b.topics, 6),
        description: (b.description ?? "").trim().slice(0, 1200) || null,
        added_at: b.created_at,
      };
    });

  const jSlug = uniqueSlugger();
  const journalOut: PublicJournalEntry[] = journal
    .filter((j) => j.published_at && !j.archived_at)
    .sort((a, b) => b.published_at!.localeCompare(a.published_at!))
    .map((j) => {
      const body = (j.body ?? "").replace(/\r\n/g, "\n").trim();
      const firstPara = body.split(/\n\s*\n/)[0] ?? "";
      const excerpt = firstPara.length > 280 ? `${firstPara.slice(0, 277).replace(/\s+\S*$/, "")}…` : firstPara;
      const linked = j.book_id ? finishedById.get(j.book_id) ?? readingById.get(j.book_id) : undefined;
      return { slug: jSlug(j.title), title: j.title.trim(), body, excerpt, book_slug: linked?.slug ?? null, published_at: j.published_at! };
    });

  const year = now.getUTCFullYear();
  const years = finished.map((b) => b.finished_year).filter((y): y is number => y !== null);
  const topics = [...new Set([...finished, ...reading_now].flatMap((b) => b.topics))].sort((a, b) => a.localeCompare(b));
  const profileOut: PublicProfile = { name: settings.name, tagline: settings.tagline };

  // His choices for the top of the home page, as public slugs. A choice that isn't on the public
  // site (hidden, archived, unfinished, a duplicate copy) or a review that isn't written and
  // published simply falls back to the automatic pick, so nothing private can leak through here.
  const chosen = (id: string | null) => (id ? finishedById.get(id) ?? readingById.get(id) ?? null : null);
  const leadBook = chosen(settings.home_lead_book_id);
  const reviewBook = chosen(settings.home_review_book_id);
  const home: PublicHome = {
    lead_slug: leadBook?.slug ?? null,
    review_slug: reviewBook && (reviewBook.review || reviewBook.review_headline) && !reviewBook.review_placeholder ? reviewBook.slug : null,
    sections: settings.home_sections.filter((x) => x.shown).map((x) => x.id),
  };

  return {
    profile: profileOut,
    reading_now,
    finished,
    up_next,
    journal: journalOut,
    topics,
    stats: {
      finished_count: finished.length,
      finished_this_year: finished.filter((b) => b.finished_year === year).length,
      // Ratings under 8 are not public, so an average would either leak them or mislead.
      average_rating: null,
      reviews_count: finished.filter((b) => (b.review || b.review_headline) && !b.review_placeholder).length,
      first_year: years.length ? Math.min(...years) : null,
    },
    home,
    ai_enabled: aiAvailable && settings.ai_public_enabled,
    generated_at: now.toISOString(),
  };
}

/** The only book columns the public payload reads. Private fields (why_read, recommended_by, notes) are never selected. */
export const PUBLIC_BOOK_COLUMNS = [
  "id", "title", "authors", "isbn", "topics", "cover_url", "description", "library_status", "archived_at",
  "public_hidden", "review_headline", "review", "key_ideas", "review_published_at", "review_placeholder", "favorite", "queue_rank",
  "created_at", "updated_at", "started_on", "finished_on", "finished_precision", "rating",
] as const;
