// What visitors see on the public site, worked out in the desk from the owner's own data.
// It runs the server's own shaping function (shapePublicSite) over the desk's book list, so the
// counts, order and slugs match the public site, then maps every public slug back to the desk
// row it came from. Pure functions: unit tested, no network, no React.
import { shapePublicSite, slugify, splitTitle, type BookRow, type JournalRow } from "@shared/publicSite";
import type { Book, JournalEntry } from "../lib/types";

export type PublicSite = ReturnType<typeof shapePublicSite>;
export type PublicSection = "books" | "up-next";

/** Where one desk book appears on the public site. */
export interface PublicPlace {
  section: PublicSection;
  slug: string;
  status: "finished" | "reading" | "up_next";
  /** 1-10 for the up-next list. */
  rank?: number;
}

export interface PublicView {
  site: PublicSite;
  /** Book id -> its public page. Books not on the public site are absent. */
  books: Map<string, PublicPlace>;
  /** Journal entry id -> its public slug (published entries only). */
  journal: Map<string, string>;
}

export interface ProfileLike {
  name?: string;
  tagline?: string;
  ai_daily_cap_usd?: number;
  ai_public_enabled?: boolean;
  home_lead_book_id?: string | null;
  home_review_book_id?: string | null;
}

const MAX = Number.MAX_SAFE_INTEGER;
const day = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const visible = (b: Book) => !b.archived_at && !b.public_hidden;

/** The duplicate key the server uses: main title and first author, letters and digits only. */
function dupKey(title: string, authors: string[] | null | undefined): string {
  const t = (title ?? "").toLowerCase().split(":")[0].replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const a = (authors ?? [])[0]?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() ?? "";
  return `${t}|${a}`;
}

/** How complete a copy is; the richer copy of a duplicate is the one to edit. */
export function richness(b: Book): number {
  return (b.review_published_at ? 4 : 0) + (b.rating !== null && b.rating !== undefined ? 2 : 0) + (b.cover_url ? 1 : 0);
}

const toRow = (b: Book): BookRow => ({ ...(b as unknown as BookRow), finished_sessions: (b as { finished_sessions?: number }).finished_sessions });

/** Published, not archived, newest first: the order the server gives journal slugs in. */
function publishedJournal(entries: JournalEntry[]): JournalEntry[] {
  return entries.filter((j) => j.published_at && !j.archived_at).sort((a, b) => b.published_at!.localeCompare(a.published_at!));
}

export function publicView(books: Book[], journal: JournalEntry[] = [], profile: ProfileLike | null = null, aiAvailable = true, now = new Date()): PublicView {
  const site = shapePublicSite({ books: books.map(toRow), journal: journal as unknown as JournalRow[], profile, aiAvailable, now });
  const places = new Map<string, PublicPlace>();
  const shown = books.filter(visible);

  // Reading now and up next are not deduplicated by the server, so the order lines up one to one.
  const reading = shown
    .filter((b) => b.library_status === "reading")
    .sort((a, b) => (day(b.started_on) ?? "").localeCompare(day(a.started_on) ?? "") || b.created_at.localeCompare(a.created_at));
  reading.forEach((b, i) => {
    const pb = site.reading_now[i];
    if (pb) places.set(b.id, { section: "books", slug: pb.slug, status: "reading" });
  });
  const upNext = shown
    .filter((b) => b.library_status === "want_to_read")
    .sort((a, b) => (a.queue_rank ?? MAX) - (b.queue_rank ?? MAX) || a.created_at.localeCompare(b.created_at));
  upNext.slice(0, site.up_next.length).forEach((b, i) => {
    places.set(b.id, { section: "up-next", slug: site.up_next[i].slug, status: "up_next", rank: site.up_next[i].rank });
  });

  // Finished books are merged when two copies are the same book, so match on the duplicate key.
  const finished = shown.filter((b) => b.library_status === "finished");
  const byKey = new Map<string, string>();
  for (const pb of site.finished) {
    const k = dupKey(pb.title, pb.authors);
    for (const b of finished) {
      if (places.has(b.id)) continue;
      if (dupKey(b.title, b.authors) === k || (pb.isbn && b.isbn === pb.isbn)) {
        places.set(b.id, { section: "books", slug: pb.slug, status: "finished" });
        byKey.set(dupKey(b.title, b.authors), pb.slug);
        if (b.isbn) byKey.set(`isbn:${b.isbn}`, pb.slug);
      }
    }
  }
  // A copy merged under a differently spelled title: it inherits the page it was merged into.
  for (const b of finished) {
    if (places.has(b.id)) continue;
    const slug = byKey.get(dupKey(b.title, b.authors)) ?? (b.isbn ? byKey.get(`isbn:${b.isbn}`) : undefined);
    if (slug) places.set(b.id, { section: "books", slug, status: "finished" });
  }

  const jMap = new Map<string, string>();
  publishedJournal(journal).forEach((j, i) => {
    const pj = site.journal[i];
    if (pj) jMap.set(j.id, pj.slug);
  });

  return { site, books: places, journal: jMap };
}

// ---- Public -> desk: resolve a public slug to the desk row it belongs to. ----

const clean = (s: string) => s.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
/** "chip-war-2" -> "chip-war"; a slug without a numeric suffix is returned unchanged. */
export const stripSuffix = (s: string) => s.replace(/-\d+$/, "");

/** The page slug a title gets before duplicate suffixes are added. */
export const bookSlug = (title: string) => slugify(splitTitle(title).title);

function best(books: Book[]): Book | undefined {
  return books.slice().sort((a, b) => richness(b) - richness(a) || (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))[0];
}

/**
 * The desk id of the book behind /books/:slug or /up-next/:slug on the public site, or null.
 * Uses the exact public slugs first, then falls back to the title rule (also accepting a
 * trailing "-N"), preferring books in the section the link came from.
 */
export function resolveBookSlug(books: Book[], rawSlug: string, section: PublicSection): string | null {
  const slug = clean(rawSlug);
  if (!slug) return null;
  const live = books.filter((b) => !b.archived_at);
  const { books: places } = publicView(live);

  const exact = live.filter((b) => places.get(b.id)?.slug === slug);
  const inSection = exact.filter((b) => places.get(b.id)?.section === section);
  const hit = best(inSection) ?? best(exact);
  if (hit) return hit.id;

  const preferred = (b: Book) =>
    section === "up-next" ? b.library_status === "want_to_read" : b.library_status === "finished" || b.library_status === "reading";
  const base = stripSuffix(slug);
  for (const target of base !== slug ? [slug, base] : [slug]) {
    const matches = live.filter((b) => bookSlug(b.title) === target);
    const pick = best(matches.filter(preferred)) ?? best(matches);
    if (pick) return pick.id;
  }
  return null;
}

/** The desk id of the journal entry behind /journal/:slug on the public site, or null. */
export function resolveJournalSlug(entries: JournalEntry[], rawSlug: string): string | null {
  const slug = clean(rawSlug);
  if (!slug) return null;
  const { journal } = publicView([], entries);
  for (const [id, s] of journal) if (s === slug) return id;
  const base = stripSuffix(slug);
  const ordered = [...publishedJournal(entries), ...entries.filter((j) => !j.published_at || j.archived_at)];
  for (const target of base !== slug ? [slug, base] : [slug]) {
    const pick = ordered.find((j) => slugify(j.title) === target);
    if (pick) return pick.id;
  }
  return null;
}

// ---- Review states for the Reviews page and the desk home. ----

export type ReviewState = "published" | "draft" | "none";

export function reviewState(b: Book): ReviewState {
  if (b.review_published_at) return "published";
  return (b.review ?? "").trim() || (b.review_headline ?? "").trim() ? "draft" : "none";
}

/** Finished books in the order the Reviews page lists them: drafts, then unreviewed by most recent finish, then published. */
export function reviewQueue(books: Book[]): Book[] {
  const order: Record<ReviewState, number> = { draft: 0, none: 1, published: 2 };
  return books
    .filter((b) => b.library_status === "finished" && !b.archived_at)
    .sort((a, b) => {
      const sa = reviewState(a);
      const sb = reviewState(b);
      if (sa !== sb) return order[sa] - order[sb];
      if (sa === "published") return (b.review_published_at ?? "").localeCompare(a.review_published_at ?? "");
      return (b.finished_on ?? "").localeCompare(a.finished_on ?? "") || b.updated_at.localeCompare(a.updated_at);
    });
}
