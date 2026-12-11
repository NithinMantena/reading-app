import { describe, expect, it } from "vitest";
import {
  byline,
  coverAt,
  filterBooks,
  findBook,
  formatDate,
  formatRating,
  groupByYear,
  hasReview,
  isNew,
  lastTurns,
  neighbours,
  NO_FILTER,
  paragraphs,
  parseShelfFilter,
  pickHero,
  resolveSlugs,
  shelfFilterQuery,
  starterQuestions,
  timesReadLabel,
  topicsInUse,
} from "../src/public/lib/books";
import { FIXTURE } from "../src/public/fixture";
import type { PublicBook } from "../src/public/types";

function book(over: Partial<PublicBook>): PublicBook {
  return {
    slug: "a-book",
    title: "A Book",
    subtitle: null,
    authors: ["An Author"],
    cover_url: null,
    isbn: null,
    topics: [],
    description: null,
    status: "finished",
    started_on: null,
    finished_on: null,
    finished_year: null,
    times_read: 1,
    rating: null,
    review_headline: null,
    review: null,
    key_ideas: [],
    review_published_at: null,
    favorite: false,
    news_at: null,
    ...over,
  };
}

const DAY = 86_400_000;

describe("coverAt", () => {
  it("rewrites the Open Library size suffix", () => {
    expect(coverAt("https://covers.openlibrary.org/b/id/9948058-L.jpg", "M")).toBe("https://covers.openlibrary.org/b/id/9948058-M.jpg");
    expect(coverAt("https://covers.openlibrary.org/b/isbn/9780143127741-M.jpg?default=false", "L")).toBe("https://covers.openlibrary.org/b/isbn/9780143127741-L.jpg?default=false");
    expect(coverAt("https://covers.openlibrary.org/b/id/1-S.jpg", "S")).toBe("https://covers.openlibrary.org/b/id/1-S.jpg");
  });
  it("leaves other hosts and missing covers alone", () => {
    expect(coverAt("https://example.com/cover-L.jpg", "M")).toBe("https://example.com/cover-L.jpg");
    expect(coverAt(null, "M")).toBeNull();
  });
});

describe("text helpers", () => {
  it("splits paragraphs on blank lines and drops empties", () => {
    expect(paragraphs("One.\n\nTwo\nstill two.\r\n\r\n\r\n  Three.  ")).toEqual(["One.", "Two\nstill two.", "Three."]);
    expect(paragraphs(null)).toEqual([]);
    expect(paragraphs("   ")).toEqual([]);
  });
  it("joins authors naturally", () => {
    expect(byline([])).toBe("");
    expect(byline(["A"])).toBe("A");
    expect(byline(["A", "B"])).toBe("A and B");
    expect(byline(["A", "B", "C"])).toBe("A, B and C");
  });
  it("formats date-only values without time-zone drift", () => {
    expect(formatDate("2026-12-08")).toBe("8 December 2026");
    expect(formatDate("2026-01-01", "short")).toBe("1 Jan 2026");
    expect(formatDate("2026-09-05", "month")).toBe("September 2026");
    expect(formatDate(null)).toBeNull();
    expect(formatDate("not a date")).toBeNull();
  });
  it("formats ratings and re-reads", () => {
    expect(formatRating(9)).toBe("9");
    expect(formatRating(8.5)).toBe("8.5");
    expect(formatRating(8.649)).toBe("8.6");
    expect(timesReadLabel(1)).toBeNull();
    expect(timesReadLabel(2)).toBe("Read twice");
    expect(timesReadLabel(3)).toBe("Read three times");
  });
});

describe("isNew", () => {
  const now = Date.parse("2026-12-11T17:00:00Z");
  it("uses the last visit when there is one", () => {
    expect(isNew("2026-12-10T15:00:00Z", "2026-12-09T00:00:00Z", now)).toBe(true);
    expect(isNew("2026-12-10T15:00:00Z", "2026-12-10T16:00:00Z", now)).toBe(false);
  });
  it("falls back to a 14 day window on a first visit", () => {
    expect(isNew(new Date(now - 13 * DAY).toISOString(), null, now)).toBe(true);
    expect(isNew(new Date(now - 15 * DAY).toISOString(), null, now)).toBe(false);
  });
  it("is false without a date or with nonsense", () => {
    expect(isNew(null, null, now)).toBe(false);
    expect(isNew("nope", null, now)).toBe(false);
    expect(isNew(new Date(now + 5 * DAY).toISOString(), null, now)).toBe(false);
  });
});

describe("shelf grouping and filters", () => {
  const books = [
    book({ slug: "a", finished_year: 2026, topics: ["Investing"], rating: 9, review: "Text" }),
    book({ slug: "b", finished_year: null }),
    book({ slug: "c", finished_year: 2025, topics: ["Science", "Investing"], rating: 7.5 }),
    book({ slug: "d", finished_year: 2026, topics: ["Science"], review_headline: "A headline" }),
  ];
  it("groups by year, newest first, undated last, keeping order", () => {
    const groups = groupByYear(books);
    expect(groups.map((g) => g.year)).toEqual([2026, 2025, null]);
    expect(groups[0].books.map((b) => b.slug)).toEqual(["a", "d"]);
  });
  it("filters by topic, rating and review", () => {
    expect(filterBooks(books, NO_FILTER)).toHaveLength(4);
    expect(filterBooks(books, { ...NO_FILTER, topic: "Investing" }).map((b) => b.slug)).toEqual(["a", "c"]);
    expect(filterBooks(books, { ...NO_FILTER, minRating: 8 }).map((b) => b.slug)).toEqual(["a"]);
    expect(filterBooks(books, { ...NO_FILTER, reviewedOnly: true }).map((b) => b.slug)).toEqual(["a", "d"]);
  });
  it("counts topics in use, most used first", () => {
    expect(topicsInUse(books)).toEqual([
      { topic: "Investing", count: 2 },
      { topic: "Science", count: 2 },
    ]);
  });
  it("round-trips filters through the query string", () => {
    const f = { topic: "Science & Nature", minRating: 8, reviewedOnly: true };
    expect(parseShelfFilter(new URLSearchParams(shelfFilterQuery(f)))).toEqual(f);
    expect(shelfFilterQuery(NO_FILTER)).toBe("");
    expect(parseShelfFilter(new URLSearchParams("rating=abc&reviewed=yes"))).toEqual(NO_FILTER);
  });
  it("knows a review from a rating", () => {
    expect(hasReview(book({ rating: 9 }))).toBe(false);
    expect(hasReview(book({ review: "  " }))).toBe(false);
    expect(hasReview(book({ review: "Words" }))).toBe(true);
  });
});

describe("lookups", () => {
  it("finds finished and currently-reading books by slug", () => {
    expect(findBook(FIXTURE, "the-snowball")?.title).toBe("The Snowball");
    expect(findBook(FIXTURE, "the-coming-wave")?.status).toBe("reading");
    expect(findBook(FIXTURE, "missing")).toBeUndefined();
    expect(findBook(FIXTURE, undefined)).toBeUndefined();
  });
  it("gives neighbours in list order", () => {
    const list = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
    expect(neighbours(list, "a")).toEqual({ prev: null, next: { slug: "b" } });
    expect(neighbours(list, "b")).toEqual({ prev: { slug: "a" }, next: { slug: "c" } });
    expect(neighbours(list, "zzz")).toEqual({ prev: null, next: null });
  });
  it("resolves answer slugs to links, dropping unknowns and repeats", () => {
    const out = resolveSlugs(FIXTURE, ["thinking-fast-and-slow", "nope", "steve-jobs", "thinking-fast-and-slow"]);
    expect(out.map((o) => o.href)).toEqual(["/books/thinking-fast-and-slow", "/up-next/steve-jobs"]);
    expect(resolveSlugs(FIXTURE, undefined)).toEqual([]);
  });
});

describe("pickHero", () => {
  const now = Date.parse("2026-12-11T17:00:00Z");
  it("leads with the newest arrival", () => {
    expect(pickHero(FIXTURE, null, now)).toMatchObject({ reason: "new", book: { slug: "the-farmer-from-merna" } });
  });
  it("falls back to the latest review, then the latest finish, then what is being read", () => {
    const later = Date.parse("2027-06-01T00:00:00Z");
    expect(pickHero(FIXTURE, null, later)?.reason).toBe("reviewed");
    const unreviewed = { finished: [book({ slug: "x" })], reading_now: [] };
    expect(pickHero(unreviewed, null, now)).toMatchObject({ reason: "finished", book: { slug: "x" } });
    expect(pickHero({ finished: [], reading_now: [book({ slug: "r", status: "reading" })] }, null, now)?.reason).toBe("reading");
    expect(pickHero({ finished: [], reading_now: [] }, null, now)).toBeNull();
  });
});

describe("ask helpers", () => {
  it("builds starter questions only from what exists", () => {
    const qs = starterQuestions(FIXTURE);
    expect(qs.length).toBeGreaterThan(2);
    expect(qs.length).toBeLessThanOrEqual(5);
    expect(qs.join(" ")).toContain("The Farmer from Merna");
    expect(starterQuestions({ finished: [], reading_now: [], up_next: [] })).toEqual([]);
  });
  it("keeps at most the last six turns and trims long ones", () => {
    const turns = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 ? ("assistant" as const) : ("user" as const), content: `turn ${i}` }));
    const tail = lastTurns(turns);
    expect(tail).toHaveLength(6);
    expect(tail[0].content).toBe("turn 3");
    expect(lastTurns([{ role: "user", content: "x".repeat(2000) }])[0].content.length).toBe(1200);
  });
});
