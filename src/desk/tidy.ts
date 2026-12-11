// Helpers for the desk's "Tidy details" page: which books are missing a cover or topics,
// and which Open Library subjects are worth offering as topics.
import type { Book } from "../lib/types";

export type TidyFilter = "cover" | "topics" | "all";

const LIVE = new Set(["finished", "reading", "want_to_read"]);

export function tidyCandidates(books: Book[], filter: TidyFilter): Book[] {
  const live = books.filter((b) => !b.archived_at && LIVE.has(b.library_status));
  const pick = live.filter((b) =>
    filter === "cover" ? !b.cover_url : filter === "topics" ? !(b.topics?.length) : true,
  );
  // Finished books first (they are the public shelf), then reading, then the wishlist.
  const order: Record<string, number> = { finished: 0, reading: 1, want_to_read: 2 };
  return pick.sort((a, b) => (order[a.library_status] ?? 3) - (order[b.library_status] ?? 3) || a.title.localeCompare(b.title));
}

export function tidyCounts(books: Book[]): { cover: number; topics: number; all: number } {
  return {
    cover: tidyCandidates(books, "cover").length,
    topics: tidyCandidates(books, "topics").length,
    all: tidyCandidates(books, "all").length,
  };
}

// Library-catalogue subjects that say nothing about what a book is about.
const NOISE = /(accessible book|protected daisy|in library|lending library|large type|reading level|open_syllabus|nyt:|new york times|fiction, general|nonfiction, general|internet archive|translations into|juvenile|textbooks|^general$|^\d|--|\(|\)|:)/i;

function tidyWord(s: string): string {
  const t = s.replace(/\s+/g, " ").trim().replace(/\.$/, "");
  // "biography" -> "Biography"; leave mixed-case subjects ("United States") as they are.
  return t === t.toLowerCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/**
 * Topic chips to offer for a book: the owner's topics already in use that match one of the
 * book's subjects, then short, clean subjects. Nothing is applied until the owner picks it.
 */
export function suggestTopics(subjects: string[], inUse: string[], current: string[], max = 8): string[] {
  const have = new Set(current.map((t) => t.toLowerCase()));
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (t: string) => {
    const k = t.toLowerCase();
    if (have.has(k) || seen.has(k) || out.length >= max) return;
    seen.add(k);
    out.push(t);
  };
  const subj = subjects.map(tidyWord).filter((s) => s.length >= 3 && s.length <= 28 && !NOISE.test(s));
  const subjLower = subj.map((s) => s.toLowerCase());
  for (const t of inUse) {
    const k = t.toLowerCase();
    if (subjLower.some((s) => s === k || s.includes(k) || k.includes(s))) add(t);
  }
  for (const s of subj) {
    const existing = inUse.find((t) => t.toLowerCase() === s.toLowerCase());
    add(existing ?? s);
  }
  return out;
}

/** A cover served by Open Library for this ISBN; `default=false` makes a missing one fail instead of a blank. */
export function isbnCover(isbn: string | null): string | null {
  const clean = isbn?.replace(/[^0-9Xx]/g, "");
  return clean && (clean.length === 10 || clean.length === 13) ? `https://covers.openlibrary.org/b/isbn/${clean}-M.jpg?default=false` : null;
}
