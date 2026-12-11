import { describe, expect, it } from "vitest";
import { publicView, resolveBookSlug, resolveJournalSlug, reviewQueue, reviewState, stripSuffix } from "../src/desk/publicView";
import type { Book, JournalEntry } from "../src/lib/types";

let n = 0;
function book(over: Partial<Book>): Book {
  n++;
  return {
    id: `b${n}`, title: `Book ${n}`, authors: ["A. Writer"], author_unknown: false, isbn: null, edition: null, topics: [],
    cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, library_status: "finished",
    archived_at: null, version: 1, created_at: `2026-01-${String(n % 28 + 1).padStart(2, "0")}T00:00:00Z`, updated_at: "2026-06-01T00:00:00Z",
    public_hidden: false, favorite: false, review: null, review_headline: null, key_ideas: [], review_published_at: null, queue_rank: null,
    started_on: null, finished_on: null, rating: null,
    ...over,
  };
}
function entry(over: Partial<JournalEntry>): JournalEntry {
  n++;
  return { id: `j${n}`, title: `Entry ${n}`, body: "Text", book_id: null, published_at: null, archived_at: null, version: 1, created_at: "2026-01-01", updated_at: "2026-01-01", ...over };
}

describe("publicView", () => {
  it("maps every visible book to the slug the public site gives it, and leaves hidden or archived ones out", () => {
    const chip = book({ title: "Chip War: The Fight for the World's Most Critical Technology", finished_on: "2026-11-01" });
    const reading = book({ title: "Poor Charlie's Almanack", library_status: "reading", started_on: "2026-10-01" });
    const hidden = book({ title: "Secret", public_hidden: true });
    const archived = book({ title: "Gone", archived_at: "2026-02-01" });
    const wish = Array.from({ length: 12 }, (_, i) => book({ title: `Wish ${i + 1}`, library_status: "want_to_read", queue_rank: i + 1 }));
    const v = publicView([chip, reading, hidden, archived, ...wish]);
    expect(v.books.get(chip.id)).toEqual({ section: "books", slug: "chip-war", status: "finished" });
    expect(v.books.get(reading.id)).toEqual({ section: "books", slug: "poor-charlies-almanack", status: "reading" });
    expect(v.books.has(hidden.id)).toBe(false);
    expect(v.books.has(archived.id)).toBe(false);
    expect(v.books.get(wish[0].id)).toMatchObject({ section: "up-next", slug: "wish-1", rank: 1 });
    expect(v.books.get(wish[9].id)).toMatchObject({ rank: 10 });
    expect(v.books.has(wish[10].id)).toBe(false);
    expect(v.site.up_next).toHaveLength(10);
  });

  it("gives duplicate titles the server's -2 suffix and merges two copies of one book onto one page", () => {
    const newer = book({ title: "Shoe Dog", authors: ["Phil Knight"], finished_on: "2026-05-01", rating: 9 });
    const copy = book({ title: "Shoe Dog: A Memoir", authors: ["Phil Knight"], finished_on: "2020-05-01" });
    const other = book({ title: "Shoe Dog", authors: ["Someone Else"], finished_on: "2019-01-01" });
    const v = publicView([newer, copy, other]);
    expect(v.site.finished).toHaveLength(2);
    expect(v.books.get(newer.id)?.slug).toBe("shoe-dog");
    expect(v.books.get(copy.id)?.slug).toBe("shoe-dog");
    expect(v.books.get(other.id)?.slug).toBe("shoe-dog-2");
  });

  it("maps published journal entries to their slugs, newest first, with -2 for repeated titles", () => {
    const a = entry({ title: "On Chip War", published_at: "2026-11-02T00:00:00Z" });
    const b = entry({ title: "On Chip War", published_at: "2026-11-01T00:00:00Z" });
    const draft = entry({ title: "Draft" });
    const v = publicView([], [a, b, draft]);
    expect(v.journal.get(a.id)).toBe("on-chip-war");
    expect(v.journal.get(b.id)).toBe("on-chip-war-2");
    expect(v.journal.has(draft.id)).toBe(false);
  });
});

describe("resolveBookSlug", () => {
  const chip = book({ title: "Chip War: The Fight", finished_on: "2026-11-01" });
  const dup = book({ title: "Chip War", authors: ["Other"], finished_on: "2020-01-01" });
  const next = book({ title: "The Outsiders", library_status: "want_to_read", queue_rank: 1 });
  const catch22 = book({ title: "Catch-22", finished_on: "2025-01-01" });
  const hidden = book({ title: "Hidden Gem", public_hidden: true });
  const all = [chip, dup, next, catch22, hidden];

  it("finds books by their exact public slug", () => {
    expect(resolveBookSlug(all, "chip-war", "books")).toBe(chip.id);
    expect(resolveBookSlug(all, "chip-war-2", "books")).toBe(dup.id);
    expect(resolveBookSlug(all, "the-outsiders", "up-next")).toBe(next.id);
    expect(resolveBookSlug(all, "catch-22", "books")).toBe(catch22.id);
  });

  it("falls back to the title rule, also accepting a trailing -N, for books no longer on the site", () => {
    expect(resolveBookSlug(all, "hidden-gem", "books")).toBe(hidden.id);
    expect(resolveBookSlug(all, "hidden-gem-3", "books")).toBe(hidden.id);
    expect(resolveBookSlug(all, "The-Outsiders/", "books")).toBe(next.id);
  });

  it("returns null when nothing matches", () => {
    expect(resolveBookSlug(all, "no-such-book", "books")).toBeNull();
    expect(resolveBookSlug(all, "", "books")).toBeNull();
  });
});

describe("resolveJournalSlug", () => {
  const a = entry({ title: "Reading ten books at once", published_at: "2026-11-02T00:00:00Z" });
  const b = entry({ title: "Reading ten books at once", published_at: "2026-10-01T00:00:00Z" });
  const draft = entry({ title: "Notes on Chip War" });
  it("resolves exact, suffixed and draft slugs", () => {
    expect(resolveJournalSlug([a, b, draft], "reading-ten-books-at-once")).toBe(a.id);
    expect(resolveJournalSlug([a, b, draft], "reading-ten-books-at-once-2")).toBe(b.id);
    expect(resolveJournalSlug([a, b, draft], "notes-on-chip-war")).toBe(draft.id);
    expect(resolveJournalSlug([a, b, draft], "nothing")).toBeNull();
  });
});

describe("review helpers", () => {
  it("orders drafts, then unreviewed by finish date, then published", () => {
    const pub = book({ review: "Mine", review_published_at: "2026-09-01T00:00:00Z", finished_on: "2026-08-01" });
    const draft = book({ review_headline: "Half done", finished_on: "2025-01-01" });
    const recent = book({ finished_on: "2026-11-30" });
    const old = book({ finished_on: "2024-01-01" });
    const wish = book({ library_status: "want_to_read" });
    expect(reviewQueue([pub, old, wish, recent, draft]).map((b) => b.id)).toEqual([draft.id, recent.id, old.id, pub.id]);
    expect([reviewState(pub), reviewState(draft), reviewState(old)]).toEqual(["published", "draft", "none"]);
    expect(stripSuffix("chip-war-12")).toBe("chip-war");
  });
});
