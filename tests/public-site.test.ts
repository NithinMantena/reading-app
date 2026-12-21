/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { describe, expect, it, vi } from "vitest";
import { profileSettings, PUBLIC_BOOK_COLUMNS, shapePublicSite, slugify, splitTitle, UP_NEXT_LIMIT, type BookRow, type JournalRow } from "../supabase/functions/_shared/publicSite";
import { estimateUsd, localDay, parseAnswer, parseAsk, publicLibraryText, runAsk, systemPrompt } from "../supabase/functions/_shared/ask";
import { throttle } from "../supabase/functions/api/handlers/public";

const SECRET = "SECRET-DO-NOT-LEAK";
let n = 0;
function book(over: Partial<BookRow> = {}): BookRow {
  n++;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    owner_id: `owner-${SECRET}`,
    title: `Book ${n}`,
    authors: [`Author ${n}`],
    isbn: null,
    topics: [],
    cover_url: `https://covers.openlibrary.org/b/id/${n}-M.jpg`,
    description: null,
    library_status: "finished",
    archived_at: null,
    public_hidden: false,
    review_headline: null,
    review: null,
    key_ideas: [],
    review_published_at: null,
    favorite: false,
    queue_rank: null,
    created_at: `2026-01-${String((n % 28) + 1).padStart(2, "0")}T00:00:00Z`,
    started_on: null,
    finished_on: "2026-03-01",
    rating: null,
    // Private columns that arrive on the row and must never be copied.
    recommended_by: `rec ${SECRET}`,
    why_read: `why ${SECRET}`,
    notes: `notes ${SECRET}`,
    session_notes: `session ${SECRET}`,
    import_source: { secret: SECRET },
    ...over,
  };
}

const shape = (books: BookRow[], journal: JournalRow[] = [], extra: { profile?: unknown; ai?: boolean } = {}) =>
  shapePublicSite({ books, journal, profile: extra.profile ?? null, aiAvailable: extra.ai ?? true, now: new Date("2026-12-11T17:00:00Z") });

describe("public site privacy", () => {
  it("never copies private columns", () => {
    const site = shape([
      book({ review: "Draft text " + SECRET, review_headline: "Draft " + SECRET }),
      book({ library_status: "reading", started_on: "2026-12-01" }),
      book({ library_status: "want_to_read", queue_rank: 1 }),
    ]);
    const text = JSON.stringify(site);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain("owner");
    expect(text).not.toContain("00000000-0000-4000");
  });

  it("allows only the contract's keys on each book", () => {
    const site = shape([book({ rating: 8, review: "Mine", review_published_at: "2026-03-02T00:00:00Z" })]);
    expect(Object.keys(site.finished[0]).sort()).toEqual([
      "authors", "cover_url", "description", "favorite", "finished_on", "finished_year", "isbn", "key_ideas", "news_at", "rating",
      "review", "review_headline", "review_placeholder", "review_published_at", "slug", "started_on", "status", "subtitle", "times_read", "title", "topics",
    ]);
  });

  it("hides archived and hidden books and stopped ones", () => {
    const site = shape([
      book({ title: "Visible" }),
      book({ title: "Archived", archived_at: "2026-01-01T00:00:00Z" }),
      book({ title: "Hidden", public_hidden: true }),
      book({ title: "Stopped", library_status: "stopped" }),
      book({ title: "Hidden reading", library_status: "reading", public_hidden: true }),
      book({ title: "Hidden wish", library_status: "want_to_read", public_hidden: true }),
    ]);
    const titles = JSON.stringify(site);
    expect(site.finished.map((b) => b.title)).toEqual(["Visible"]);
    for (const t of ["Archived", "Hidden", "Stopped"]) expect(titles).not.toContain(`"${t}`);
  });

  it("sends a review only once it is published", () => {
    const site = shape([
      book({ title: "Draft", review: "draft words", review_headline: "draft head", key_ideas: ["draft idea"] }),
      book({ title: "Live", review: "live words", review_headline: "live head", key_ideas: ["idea"], review_published_at: "2026-03-05T00:00:00Z" }),
    ]);
    const draft = site.finished.find((b) => b.title === "Draft")!;
    const live = site.finished.find((b) => b.title === "Live")!;
    expect(draft).toMatchObject({ review: null, review_headline: null, key_ideas: [], review_published_at: null });
    expect(live).toMatchObject({ review: "live words", review_headline: "live head", key_ideas: ["idea"] });
    for (const t of ["draft words", "draft head", "draft idea"]) expect(JSON.stringify(site)).not.toContain(t);
    expect(site.stats.reviews_count).toBe(1);
  });

  it("sends only the top ten of the wishlist, in his order", () => {
    const wishes = Array.from({ length: 25 }, (_, i) => book({ title: `Wish ${i + 1}`, library_status: "want_to_read", queue_rank: 25 - i }));
    const site = shape(wishes);
    expect(site.up_next).toHaveLength(UP_NEXT_LIMIT);
    expect(site.up_next[0]).toMatchObject({ title: "Wish 25", rank: 1 });
    expect(JSON.stringify(site)).not.toContain('"Wish 1"');
  });

  it("never sends a rating for a book still being read, nor a draft review", () => {
    const site = shape([
      book({ title: "Draft read", library_status: "reading", rating: 9, review: "draft " + SECRET, started_on: "2026-12-01" }),
    ]);
    expect(site.reading_now[0]).toMatchObject({ rating: null, review: null, status: "reading" });
    expect(JSON.stringify(site)).not.toContain(SECRET);
  });

  it("sends Review coming for any finished book or current read, with no review text at all", () => {
    const site = shape([
      book({ title: "Chip War", library_status: "reading", rating: 9, review: "Placeholder words", review_headline: "Head", review_placeholder: true, review_published_at: "2026-12-11T20:00:00Z", started_on: "2026-12-01" }),
      book({ title: "Focus", rating: 8.5, review_placeholder: true }),
    ]);
    expect(site.reading_now[0]).toMatchObject({ rating: null, review: null, review_headline: null, key_ideas: [], review_published_at: null, review_placeholder: true, status: "reading" });
    expect(site.finished[0]).toMatchObject({ slug: "focus", review: null, review_headline: null, review_placeholder: true });
  });

  it("never publishes review text for a book with Review coming on, even a draft or a published stand-in", () => {
    const site = shape([
      book({ title: "Dune", library_status: "reading", review: "Not his words", review_headline: "Not his", review_placeholder: true, review_published_at: "2026-12-11T20:00:00Z", started_on: "2026-12-01" }),
      book({ title: "Shoe Dog", rating: 8, review: "Not his either", key_ideas: ["Not his idea"], review_placeholder: true }),
    ]);
    expect(site.reading_now[0]).toMatchObject({ review: null, review_headline: null, review_placeholder: true, review_published_at: null });
    expect(site.finished[0]).toMatchObject({ review: null, review_headline: null, key_ideas: [], review_placeholder: true });
    expect(JSON.stringify(site)).not.toContain("Not his");
    expect(site.stats.reviews_count).toBe(0);
  });

  it("marks a real review as not a placeholder", () => {
    const site = shape([book({ rating: 8, review: "Mine", review_published_at: "2026-03-02T00:00:00Z" })]);
    expect(site.finished[0].review_placeholder).toBe(false);
  });

  it("sends only published, unarchived journal entries", () => {
    const site = shape([], [
      { id: "j1", title: "Draft entry", body: SECRET, book_id: null, published_at: null, archived_at: null, created_at: "2026-01-01" },
      { id: "j2", title: "Gone", body: SECRET, book_id: null, published_at: "2026-01-01T00:00:00Z", archived_at: "2026-02-01T00:00:00Z", created_at: "2026-01-01" },
      { id: "j3", title: "Live entry", body: "Hello\n\nWorld", book_id: null, published_at: "2026-02-01T00:00:00Z", archived_at: null, created_at: "2026-01-01" },
    ]);
    expect(site.journal.map((j) => j.title)).toEqual(["Live entry"]);
    expect(site.journal[0]).toMatchObject({ excerpt: "Hello", book_slug: null });
    expect(JSON.stringify(site)).not.toContain(SECRET);
  });

  it("drops unsafe cover links", () => {
    const site = shape([book({ cover_url: "javascript:alert(1)" })]);
    expect(site.finished[0].cover_url).toBeNull();
  });
});

describe("public site shaping", () => {
  it("shows a duplicated book once, keeping the rated copy and counting reads", () => {
    const site = shape([
      book({ title: "Thinking, Fast and Slow", authors: ["Daniel Kahneman"], isbn: "9780374275631", rating: null, finished_sessions: 1 }),
      book({ title: "Thinking, Fast and Slow", authors: ["Daniel Kahneman"], isbn: "9780374275631", rating: 10, finished_sessions: 1 }),
    ]);
    expect(site.finished).toHaveLength(1);
    expect(site.finished[0]).toMatchObject({ rating: 10, times_read: 2 });
  });

  it("makes unique slugs and splits subtitles", () => {
    expect(slugify("Zero to One: Notes on Startups")).toBe("zero-to-one");
    expect(slugify("Poor Charlie’s Almanack")).toBe("poor-charlies-almanack");
    expect(splitTitle("The Snowball: Warren Buffett and the Business of Life")).toEqual({ title: "The Snowball", subtitle: "Warren Buffett and the Business of Life" });
    const site = shape([book({ title: "Same" }), book({ title: "Same", authors: ["Other"] })]);
    expect(site.finished.map((b) => b.slug).sort()).toEqual(["same", "same-2"]);
  });

  it("shows only the year for a year-only finish, after that year's dated books", () => {
    const site = shape([
      book({ title: "Year only", finished_on: "2025-01-01", finished_precision: "year", rating: 9 }),
      book({ title: "Dated 2025", finished_on: "2025-03-04" }),
      book({ title: "Dated 2024", finished_on: "2024-12-30" }),
    ]);
    expect(site.finished.map((b) => b.title)).toEqual(["Dated 2025", "Year only", "Dated 2024"]);
    const y = site.finished[1];
    expect(y.finished_on).toBeNull();
    expect(y.finished_year).toBe(2025);
    expect(y.news_at).toBeNull();
    expect(JSON.stringify(site)).not.toContain("2025-01-01");
  });

  it("shows ratings of 8 and above only, everywhere in the public payload", () => {
    const site = shape([
      book({ title: "Low", finished_on: "2026-01-01", rating: 7.5 }),
      book({ title: "Edge", finished_on: "2026-02-01", rating: 8 }),
      book({ title: "High", finished_on: "2026-03-01", rating: 9.5 }),
    ]);
    const by = Object.fromEntries(site.finished.map((b) => [b.title, b.rating]));
    expect(by).toEqual({ Low: null, Edge: 8, High: 9.5 });
    expect(site.finished.map((b) => b.title)).toContain("Low");
    expect(site.stats.average_rating).toBeNull();
    expect(JSON.stringify(site)).not.toContain("7.5");
    expect(publicLibraryText(site)).not.toContain("7.5");
  });

  it("orders finished books newest first and computes stats", () => {
    const site = shape([
      book({ title: "Old", finished_on: "2024-05-01", rating: 7 }),
      book({ title: "New", finished_on: "2026-11-01", rating: 9 }),
      book({ title: "Undated", finished_on: null }),
    ]);
    expect(site.finished.map((b) => b.title)).toEqual(["New", "Old", "Undated"]);
    expect(site.stats).toMatchObject({ finished_count: 3, finished_this_year: 1, average_rating: null, first_year: 2024 });
  });

  it("turns off public AI when he disables it or no key is saved", () => {
    expect(shape([], [], { ai: false }).ai_enabled).toBe(false);
    expect(shape([], [], { profile: { ai_public_enabled: false } }).ai_enabled).toBe(false);
    expect(shape([]).ai_enabled).toBe(true);
  });

  it("never lets the stored cap exceed $5", () => {
    expect(profileSettings({ ai_daily_cap_usd: 50 }).ai_daily_cap_usd).toBe(5);
    expect(profileSettings({ ai_daily_cap_usd: 2 }).ai_daily_cap_usd).toBe(2);
    expect(profileSettings(null).ai_daily_cap_usd).toBe(5);
  });
});

describe("ask my library", () => {
  it("validates questions and trims history", () => {
    expect(() => parseAsk({})).toThrow();
    expect(() => parseAsk({ question: "x".repeat(501) })).toThrow();
    const r = parseAsk({ question: " hi ", history: Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `t${i}` })).concat([{ role: "system", content: "evil" } as never]) });
    expect(r.question).toBe("hi");
    expect(r.history).toHaveLength(6);
    expect(r.history.some((t) => t.content === "evil")).toBe(false);
  });

  it("builds the public prompt from the public payload only", () => {
    const site = shape([book({ title: "Reviewed", rating: 9, review: "My words", review_published_at: "2026-03-01T00:00:00Z" }), book({ title: "Drafted", review: "draft " + SECRET })]);
    const text = systemPrompt("public", publicLibraryText(site));
    expect(text).toContain("My words");
    expect(text).not.toContain(SECRET);
    expect(text).toMatch(/never write, draft or suggest a review/);
  });

  it("parses model JSON and drops unknown slugs", () => {
    expect(parseAnswer('```json\n{"answer":"Yes.","books":["a","zzz"]}\n```', new Set(["a"]))).toEqual({ answer: "Yes.", books: ["a"] });
    expect(parseAnswer("plain words", new Set())).toEqual({ answer: "plain words", books: [] });
  });

  it("uses the owner's local day for the cap", () => {
    expect(localDay("America/Chicago", new Date("2026-12-12T03:00:00Z"))).toBe("2026-12-11");
    expect(estimateUsd("claude-haiku-4-5", "x".repeat(3000), "q")).toBeGreaterThan(0);
  });

  function fakeDb(reservation: string | null) {
    const calls: { fn: string; args: Record<string, unknown> }[] = [];
    return { calls, db: { rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => { calls.push({ fn, args }); return { data: fn === "ai_reserve" ? reservation : null, error: null }; }) } };
  }
  const input = { question: "What should I read?", history: [] };
  const model = (text: string, usd = 0.002) => ({
    provider: "anthropic" as const, model: "claude-haiku-4-5",
    complete: vi.fn(async (_r: unknown, ledger: { calls: unknown[]; actualUsd: number }) => {
      ledger.calls.push({ input: 100, output: 50, usd }); ledger.actualUsd += usd;
      return { text, usage: { input: 100, output: 50, cacheRead: 0, cacheWrite: 0 }, usd };
    }),
  });

  it("refuses with 429 when today's cap is reached, without calling the model", async () => {
    const { db } = fakeDb(null);
    const m = model("{}");
    await expect(runAsk({ db: db as never, ownerId: "o", timeZone: "America/Chicago", capUsd: 5, surface: "public", library: "", knownSlugs: new Set(), input, model: m as never }))
      .rejects.toMatchObject({ status: 429, code: "ai_daily_cap_reached" });
    expect(m.complete).not.toHaveBeenCalled();
  });

  it("reserves against the cap, then settles the real cost", async () => {
    const { db, calls } = fakeDb("res-1");
    const out = await runAsk({ db: db as never, ownerId: "o", timeZone: "America/Chicago", capUsd: 5, surface: "public", library: "", knownSlugs: new Set(["a"]), input, model: model('{"answer":"Try a.","books":["a"]}') as never });
    expect(out).toEqual({ answer: "Try a.", books: ["a"] });
    expect(calls[0]).toMatchObject({ fn: "ai_reserve", args: { p_cap: 5, p_surface: "public" } });
    expect(calls[1]).toMatchObject({ fn: "ai_settle", args: { p_id: "res-1", p_usd: 0.002, p_ok: true } });
  });

  it("settles a failed call too", async () => {
    const { db, calls } = fakeDb("res-2");
    const bad = { provider: "anthropic" as const, model: "claude-haiku-4-5", complete: vi.fn(async () => { throw new Error("boom"); }) };
    await expect(runAsk({ db: db as never, ownerId: "o", timeZone: "UTC", capUsd: 5, surface: "desk", library: "", knownSlugs: new Set(), input, model: bad as never }))
      .rejects.toMatchObject({ status: 502 });
    expect(calls[1]).toMatchObject({ fn: "ai_settle", args: { p_id: "res-2", p_ok: false } });
  });

  it("throttles bursts from one visitor", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 12; i++) expect(throttle("1.2.3.4", t0 + i)).toBe(true);
    expect(throttle("1.2.3.4", t0 + 20)).toBe(false);
    expect(throttle("5.6.7.8", t0 + 20)).toBe(true);
    expect(throttle("1.2.3.4", t0 + 11 * 60_000)).toBe(true);
  });
});

describe("duplicate merge", () => {
  it("fills a missing cover from the other copy", () => {
    const site = shapePublicSite({
      books: [
        book({ title: "Dup", authors: ["X"], isbn: "9781111111111", rating: 9, cover_url: null }),
        book({ title: "Dup", authors: ["X"], isbn: "9781111111111", cover_url: "https://covers.openlibrary.org/b/id/5-M.jpg", description: "About it" }),
      ],
      journal: [], profile: null, aiAvailable: false, now: new Date("2026-12-11T00:00:00Z"),
    });
    expect(site.finished[0]).toMatchObject({ rating: 9, cover_url: "https://covers.openlibrary.org/b/id/5-M.jpg", description: "About it", times_read: 2 });
  });
});

describe("visitor Ask model", () => {
  it("uses Haiku 5.5 for visitors on Anthropic and the saved helper elsewhere", async () => {
    const { askModelName } = await import("../supabase/functions/_shared/ask");
    expect(askModelName("public", "anthropic", "claude-haiku-4-5")).toBe("claude-haiku-5-5");
    expect(askModelName("desk", "anthropic", "claude-haiku-4-5")).toBe("claude-haiku-4-5");
    expect(askModelName("public", "google", "gemini-3.8-flash")).toBe("gemini-3.8-flash");
  });
  it("sends effort and turns thinking off for Haiku 5.5, not for Haiku 4.5", async () => {
    const { anthropicSupportsEffort, anthropicThinkingOff } = await import("../supabase/functions/_shared/pipeline/llm");
    expect(anthropicSupportsEffort("claude-haiku-5-5")).toBe(true);
    expect(anthropicSupportsEffort("claude-haiku-4-5")).toBe(false);
    expect(anthropicThinkingOff("claude-haiku-5-5", "low")).toBe(true);
    expect(anthropicThinkingOff("claude-opus-5", "low")).toBe(false);
  });
  it("prices Haiku 5.5 well under Haiku 4.5", async () => {
    const { estimateUsd } = await import("../supabase/functions/_shared/ask");
    expect(estimateUsd("claude-haiku-5-5", "x".repeat(3000), "q")).toBeLessThan(estimateUsd("claude-haiku-4-5", "x".repeat(3000), "q"));
  });
});

describe("public book columns", () => {
  it("selects the placeholder flag and never a private field", () => {
    const cols: readonly string[] = PUBLIC_BOOK_COLUMNS;
    expect(cols).toContain("review_placeholder");
    for (const priv of ["why_read", "recommended_by", "notes", "owner_id"]) expect(cols).not.toContain(priv);
  });
});

describe("the desk's Review coming switch", () => {
  it("is set and cleared by review_placeholder or review_coming, and publishing a review turns it off", async () => {
    const { publicFields } = await import("../supabase/functions/api/handlers/books.ts");
    expect(publicFields({ review_placeholder: true })).toEqual({ review_placeholder: true });
    expect(publicFields({ review_coming: false })).toEqual({ review_placeholder: false });
    // Saving a draft leaves it as it is.
    expect(publicFields({ review: "Draft words" })).toEqual({ review: "Draft words" });
    const published = publicFields({ review_published: true });
    expect(published.review_placeholder).toBe(false);
    expect(typeof published.review_published_at).toBe("string");
    // Unpublishing leaves it alone.
    expect(publicFields({ review_published: false })).toEqual({ review_published_at: null });
  });
});
