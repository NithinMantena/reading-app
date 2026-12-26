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
  hasWrittenReview,
  isNew,
  clip,
  featuredBooks,
  featureTier,
  isArrival,
  isBookArrival,
  lastTurns,
  libraryUrl,
  matchesQuery,
  pickLead,
  pickOne,
  readingMinutes,
  splitFeatured,
  neighbours,
  NO_FILTER,
  paragraphs,
  parseShelfFilter,
  pickHero,
  resolveSlugs,
  reviewedBooks,
  reviewsInProgress,
  shelfFilterQuery,
  shelfStats,
  starterQuestions,
  timesReadLabel,
  topicsInUse,
  writtenReviews,
  type ShelfFilter,
} from "../src/public/lib/books";
import { deskHref, hasDeskSession } from "../src/public/lib/owner";
import { FIXTURE } from "../src/public/fixture";
import type { PublicBook, PublicSite } from "../src/public/types";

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
    const f: ShelfFilter = { topic: "Science & Nature", minRating: 8, reviewedOnly: true, year: 2025, q: "chip war" };
    expect(parseShelfFilter(new URLSearchParams(shelfFilterQuery(f)))).toEqual(f);
    expect(shelfFilterQuery(NO_FILTER)).toBe("");
    expect(parseShelfFilter(new URLSearchParams("rating=abc&reviewed=yes&year=20x5"))).toEqual(NO_FILTER);
    expect(parseShelfFilter(new URLSearchParams("year=earlier")).year).toBe("earlier");
  });
  it("filters by year and by search words", () => {
    const shelf = [
      book({ slug: "a", title: "Chip War", authors: ["Chris Miller"], topics: ["Technology"], finished_year: 2026 }),
      book({ slug: "b", title: "Poor Charlie's Almanack", authors: ["Charles T. Munger"], topics: ["Investing"], finished_year: 2025 }),
      book({ slug: "c", title: "Undated", finished_year: null }),
    ];
    expect(filterBooks(shelf, { ...NO_FILTER, year: 2025 }).map((b) => b.slug)).toEqual(["b"]);
    expect(filterBooks(shelf, { ...NO_FILTER, year: "earlier" }).map((b) => b.slug)).toEqual(["c"]);
    expect(filterBooks(shelf, { ...NO_FILTER, q: "munger" }).map((b) => b.slug)).toEqual(["b"]);
    expect(filterBooks(shelf, { ...NO_FILTER, q: "TECHNOLOGY chip" }).map((b) => b.slug)).toEqual(["a"]);
    expect(matchesQuery(shelf[0], "  ")).toBe(true);
    expect(filterBooks(shelf, { ...NO_FILTER, q: "nothing like it" })).toEqual([]);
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
    expect(out.map((o) => o.href)).toEqual(["/books/thinking-fast-and-slow/review", "/up-next/steve-jobs"]);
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

describe("editorial emphasis", () => {
  const reviewedOld = book({ slug: "rev-old", review: "Words", review_published_at: "2026-01-06T12:00:00Z" });
  const reviewedNew = book({ slug: "rev-new", review: "Words", review_published_at: "2026-12-10T15:00:00Z" });
  const fav = book({ slug: "fav", favorite: true, rating: 8 });
  const top = book({ slug: "top", rating: 9 });
  const quiet = book({ slug: "quiet", rating: 8.5 });

  it("ranks a review above a favourite above a high rating, and leaves the rest quiet", () => {
    expect(featureTier(reviewedOld)).toBe("reviewed");
    expect(featureTier(fav)).toBe("favorite");
    expect(featureTier(top)).toBe("top");
    expect(featureTier(quiet)).toBeNull();
    expect(featuredBooks([quiet, top, fav, reviewedOld, reviewedNew]).map((b) => b.slug)).toEqual(["rev-new", "rev-old", "fav", "top"]);
    const split = splitFeatured([quiet, top, fav]);
    expect(split.featured.map((b) => b.slug)).toEqual(["top", "fav"]);
    expect(split.quiet.map((b) => b.slug)).toEqual(["quiet"]);
  });

  it("leads with the newest review, then a recent standout, then the latest finish, then what is being read", () => {
    expect(pickLead({ finished: [quiet, reviewedOld, reviewedNew], reading_now: [] })).toMatchObject({ reason: "reviewed", book: { slug: "rev-new" } });
    expect(pickLead({ finished: [quiet, top, fav], reading_now: [] })).toMatchObject({ reason: "top", book: { slug: "top" } });
    expect(pickLead({ finished: [quiet, fav, top], reading_now: [] })).toMatchObject({ reason: "favorite", book: { slug: "fav" } });
    expect(pickLead({ finished: [quiet], reading_now: [] })).toMatchObject({ reason: "finished", book: { slug: "quiet" } });
    expect(pickLead({ finished: [], reading_now: [book({ slug: "r", status: "reading" })] })?.reason).toBe("reading");
    expect(pickLead({ finished: [], reading_now: [] })).toBeNull();
    expect(pickLead(FIXTURE, Date.parse("2026-12-11T12:00:00Z"))?.book.slug).toBe("thinking-fast-and-slow");
  });

  it("leads with the best-rated book of the year, keeps it on ties, and uses last year's until this year has one", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    const early = book({ slug: "early", rating: 9.5, finished_on: "2026-02-01", finished_year: 2026 });
    const tie = book({ slug: "tie", rating: 9.5, finished_on: "2026-11-01", finished_year: 2026 });
    const higher = book({ slug: "higher", rating: 10, finished_on: "2026-12-01", finished_year: 2026 });
    const lastYear = book({ slug: "last-year", rating: 10, finished_on: "2025-06-15", finished_year: 2025 });
    const undated = book({ slug: "undated", rating: 10, finished_on: null, finished_year: null });
    expect(pickLead({ finished: [tie, early, lastYear, undated], reading_now: [] }, now)).toMatchObject({ reason: "best", year: 2026, book: { slug: "early" } });
    expect(pickLead({ finished: [tie, early, higher], reading_now: [] }, now)?.book.slug).toBe("higher");
    expect(pickLead({ finished: [lastYear, book({ slug: "unrated-2026", finished_year: 2026, finished_on: "2026-03-01" })], reading_now: [] }, now)).toMatchObject({ reason: "best", year: 2025, book: { slug: "last-year" } });
    const chip = book({ slug: "chip-war", status: "reading", review: "Placeholder", review_placeholder: true, review_published_at: "2026-12-11T20:00:00Z" });
    expect(pickLead({ finished: [early], reading_now: [chip] }, now)?.book.slug).toBe("early");
  });

  it("treats the last sixty days as a new arrival", () => {
    const now = Date.parse("2026-12-11T17:00:00Z");
    expect(isArrival("2026-12-08", now)).toBe(true);
    expect(isArrival("2026-10-13", now)).toBe(true);
    expect(isArrival("2026-10-01", now)).toBe(false);
    expect(isArrival(null, now)).toBe(false);
    expect(isArrival("2027-03-01", now)).toBe(false);
    expect(isBookArrival(book({ finished_on: "2026-12-01" }), now)).toBe(true);
    expect(isBookArrival(book({ finished_on: "2025-01-01", review_published_at: "2026-12-01T10:00:00Z" }), now)).toBe(true);
    expect(isBookArrival(book({ finished_on: "2025-01-01" }), now)).toBe(false);
    expect(isBookArrival(book({ status: "reading", news_at: "2026-12-09T12:00:00Z" }), now)).toBe(false);
  });

  it("clips summaries at a sentence or a word and estimates reading time", () => {
    expect(clip("Short.", 50)).toBe("Short.");
    expect(clip("First sentence here. Second sentence that runs on and on.", 30)).toBe("First sentence here.");
    expect(clip("One long run of words without any stop at all in it", 24).endsWith("…")).toBe(true);
    expect(clip(null)).toBe("");
    expect(readingMinutes("word ".repeat(700))).toBe(3);
    expect(readingMinutes("")).toBe(1);
  });
});

describe("owner links", () => {
  const storage = (keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null });
  it("needs a desk session key in this browser", () => {
    expect(hasDeskSession(storage([]))).toBe(false);
    expect(hasDeskSession(storage(["nn.lastVisit", "sb--auth-token", "auth-token"]))).toBe(false);
    expect(hasDeskSession(storage(["theme", "sb-abcdefgh-auth-token"]))).toBe(true);
    expect(hasDeskSession(null)).toBe(false);
    // No localStorage at all (server render, tests) reads as "not the owner".
    expect(hasDeskSession()).toBe(false);
  });
  it("never throws when storage is blocked", () => {
    const blocked = {
      get length(): number {
        throw new Error("SecurityError");
      },
      key: () => null,
    };
    expect(hasDeskSession(blocked)).toBe(false);
  });
  it("builds desk addresses under the site base", () => {
    expect(deskHref({ kind: "books", slug: "chip-war" }, "/reading-app/")).toBe("/reading-app/desk/find/books/chip-war");
    expect(deskHref({ kind: "up-next", slug: "steve-jobs" }, "/reading-app/")).toBe("/reading-app/desk/find/up-next/steve-jobs");
    expect(deskHref({ kind: "journal", slug: "a-note" }, "/")).toBe("/desk/find/journal/a-note");
    expect(deskHref({ kind: "public" }, "/reading-app/")).toBe("/reading-app/desk/public");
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

describe("written reviews and placeholders", () => {
  const written = book({ slug: "written", review: "His words", review_published_at: "2026-06-01T00:00:00Z", rating: 8 });
  const placeholder = book({ slug: "placeholder", review: "Placeholder", review_headline: "A review page in progress", review_placeholder: true, review_published_at: "2026-12-11T00:00:00Z", rating: 8.5 });
  const site = { finished: [placeholder, written], reading_now: [] };

  it("tells his review from a labelled placeholder", () => {
    expect(hasReview(placeholder)).toBe(true);
    expect(hasWrittenReview(placeholder)).toBe(false);
    expect(hasWrittenReview(written)).toBe(true);
    expect(hasWrittenReview(book({}))).toBe(false);
  });

  it("puts only written reviews in the spotlight list, placeholders in their own", () => {
    expect(reviewedBooks(site).map((b) => b.slug)).toEqual(["written", "placeholder"]);
    expect(writtenReviews(site).map((b) => b.slug)).toEqual(["written"]);
    expect(reviewsInProgress(site).map((b) => b.slug)).toEqual(["placeholder"]);
    expect(writtenReviews({ finished: [placeholder], reading_now: [] })).toEqual([]);
  });

  it("gives a placeholder no review emphasis and keeps it out of the Reviewed only filter", () => {
    expect(featureTier(placeholder)).toBeNull();
    expect(featureTier({ ...placeholder, rating: 9 })).toBe("top");
    expect(featureTier({ ...placeholder, favorite: true })).toBe("favorite");
    expect(filterBooks([placeholder, written], { ...NO_FILTER, reviewedOnly: true }).map((b) => b.slug)).toEqual(["written"]);
  });
});

describe("the home page's numbers", () => {
  const stats = { finished_count: 65, finished_this_year: 12, average_rating: null, reviews_count: 0, first_year: 2023 };
  const finished = [
    book({ slug: "a", topics: ["Business", "History"] }),
    book({ slug: "b", topics: ["Business"] }),
    book({ slug: "c", topics: ["History"], rating: 9 }),
    book({ slug: "d", topics: ["Business"], rating: 8 }),
  ];
  const reading = [book({ slug: "r1", status: "reading" }), book({ slug: "r2", status: "reading" })];
  const site = (over: Partial<PublicSite> = {}) => ({ stats, finished, reading_now: reading, ...over }) as Pick<PublicSite, "stats" | "finished" | "reading_now">;

  it("fills a balanced row of four from the payload", () => {
    expect(shelfStats(site())).toEqual([
      { value: "65", label: "books finished since 2023" },
      { value: "12", label: "finished this year" },
      { value: "2", label: "books in progress" },
      { value: "3", label: "books on business, the most-read topic" },
    ]);
  });

  it("never works out an average itself, but shows one the server publishes", () => {
    expect(shelfStats(site()).some((s) => /average/.test(s.label))).toBe(false);
    const withAvg = shelfStats(site({ stats: { ...stats, average_rating: 8.75, reviews_count: 2 } }));
    expect(withAvg.map((s) => s.label)).toEqual(["books finished since 2023", "finished this year", "average rating, out of 10", "reviews written"]);
    expect(withAvg[2].value).toBe("8.8");
  });

  it("skips what is empty and says one book plainly", () => {
    const quiet = shelfStats(site({ stats: { ...stats, finished_this_year: 0, first_year: null }, reading_now: [reading[0]], finished: [finished[0]] }));
    expect(quiet).toEqual([
      { value: "65", label: "books finished" },
      { value: "1", label: "book in progress" },
    ]);
    expect(shelfStats(site({ stats: { ...stats, finished_count: 0, finished_this_year: 0 }, finished: [], reading_now: [] }))).toEqual([]);
  });
});

describe("pick one for me", () => {
  const good = [book({ slug: "a", rating: 9 }), book({ slug: "b", rating: 8 }), book({ slug: "c", rating: null, favorite: true })];
  it("suggests only finished books he rates, reviewed or marked, and not the same one twice running", () => {
    const shelf = [...good, book({ slug: "unrated", rating: null, favorite: false, review: null, review_headline: null }), book({ slug: "reading", status: "reading", rating: 10 })];
    const got = new Set(Array.from({ length: 50 }, (_, i) => pickOne(shelf, null, () => i / 50)!.slug));
    expect([...got].sort()).toEqual(["a", "b", "c"]);
    for (let i = 0; i < 10; i++) expect(pickOne(shelf, "a", () => i / 10)!.slug).not.toBe("a");
    expect(pickOne([good[0]], "a", () => 0.99)!.slug).toBe("a");
    expect(pickOne([], null)).toBeNull();
  });
});

describe("find it in a library", () => {
  it("looks up a real ISBN, or the title and first author", () => {
    expect(libraryUrl({ title: "Noise", authors: ["Daniel Kahneman"], isbn: "978-0-316-45140-6" })).toBe("https://search.worldcat.org/search?q=bn%3A9780316451406");
    expect(libraryUrl({ title: "Q&A", authors: ["A B", "C D"], isbn: "none" })).toBe("https://search.worldcat.org/search?q=Q%26A%20A%20B");
    expect(libraryUrl({ title: "Lying", authors: [] })).toBe("https://search.worldcat.org/search?q=Lying");
  });
});
