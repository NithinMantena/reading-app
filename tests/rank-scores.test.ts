/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "../supabase/functions/_shared/auth";
import {
  checkCounts, countsFromShares, DEFAULT_SHARES, meanScore, nudgeCount, scoreAt, scoreForNewBook, scoresFromCounts, SCORE_TIERS, sharesFromCounts,
} from "../supabase/functions/_shared/rankScores";
import * as rankScores from "../supabase/functions/api/handlers/rankScores";
import * as ranking from "../supabase/functions/api/handlers/ranking";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe("rank to score mapping", () => {
  it("uses his scale: 10 down to 5 in half points, centred on 7.5", () => {
    expect(SCORE_TIERS[0]).toBe(10);
    expect(SCORE_TIERS[SCORE_TIERS.length - 1]).toBe(5);
    expect(sum([...DEFAULT_SHARES])).toBe(100);
    for (const n of [40, 60, 87, 120]) expect(Math.abs(meanScore(countsFromShares(n))! - 7.5)).toBeLessThan(0.15);
  });

  it("always adds up to the ranking's length and gives 10 and 5 at least one book", () => {
    for (let n = 2; n <= 150; n++) {
      const c = countsFromShares(n);
      expect(sum(c)).toBe(n);
      expect(c[0]).toBeGreaterThanOrEqual(1);
      expect(c[c.length - 1]).toBeGreaterThanOrEqual(1);
    }
    expect(countsFromShares(0)).toEqual(new Array(11).fill(0));
    expect(sum(countsFromShares(1))).toBe(1);
  });

  it("never gives a lower-ranked book a higher score", () => {
    for (const n of [5, 23, 64]) {
      const order = Array.from({ length: n }, (_, i) => `b${i}`);
      const scores = [...scoresFromCounts(order, countsFromShares(n)).values()];
      for (let i = 1; i < n; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
    }
  });

  it("gives the 60-book default cut points", () => {
    expect(countsFromShares(60)).toEqual([2, 3, 5, 7, 8, 10, 8, 7, 5, 3, 2]);
  });

  it("checks counts against the ranking", () => {
    expect(checkCounts([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 11)).toBeNull();
    expect(checkCounts([1, 1], 2)).toMatch(/11 numbers/);
    expect(checkCounts([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 12)).toMatch(/add up to 11/);
    expect(checkCounts([2, -1, 1, 1, 1, 1, 1, 1, 1, 1, 2], 11)).toMatch(/whole numbers/);
    expect(() => scoresFromCounts(["a"], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2])).toThrow();
  });

  it("moves one boundary at a time and keeps the total", () => {
    const c = countsFromShares(60);
    const more10 = nudgeCount(c, 0, 1);
    expect(more10[0]).toBe(c[0] + 1);
    expect(more10[1]).toBe(c[1] - 1);
    expect(sum(more10)).toBe(60);
    const less5 = nudgeCount(c, 10, -1);
    expect(less5[10]).toBe(c[10] - 1);
    expect(less5[9]).toBe(c[9] + 1);
    expect(nudgeCount([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], 3, -1)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]);
    expect(scoreAt(0, c)).toBe(10);
    expect(scoreAt(59, c)).toBe(5);
  });

  it("carries a tweak over as shares", () => {
    expect(sum(sharesFromCounts([2, 3, 5, 7, 8, 10, 8, 7, 5, 3, 2]))).toBeCloseTo(100, 0);
  });

  it("scores a newly placed book between its neighbours", () => {
    const order = ["a", "b", "new", "c", "d"];
    const ratings = new Map<string, number | null>([["a", 9], ["b", 8], ["new", null], ["c", 8], ["d", 6]]);
    expect(scoreForNewBook(order, 2, ratings, DEFAULT_SHARES)).toBe(8);
    const top = new Map<string, number | null>([["x", null], ["a", 9.5]]);
    expect(scoreForNewBook(["x", "a"], 0, top, DEFAULT_SHARES)).toBe(10);
  });
});

// --- server ----------------------------------------------------------------------------------

const owner = "11111111-1111-1111-1111-111111111111";
const ids = ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "cccccccc-cccc-4ccc-8ccc-cccccccccccc"];
const [A, B, C] = ids;
const complete = { v: 1, ranked: [A, B, C], pending: [], current: null, history: [], choices: 3, started_at: "2026-12-11T20:00:00.000Z" };

interface Call { table: string; op: string; payload?: unknown; filters: [string, unknown][] }
function fakeDb(responses: { data?: unknown; error?: unknown }[]) {
  const calls: Call[] = [];
  const queue = [...responses];
  return {
    calls,
    db: {
      from(table: string) {
        const call: Call = { table, op: "select", filters: [] };
        const done = async () => { calls.push(call); const r = queue.shift() ?? {}; return { data: r.data ?? null, error: r.error ?? null }; };
        const chain: Record<string, unknown> = {
          select: () => chain,
          insert: (p: unknown) => { call.op = "insert"; call.payload = p; return chain; },
          update: (p: unknown) => { call.op = "update"; call.payload = p; return chain; },
          eq: (k: string, v: unknown) => { call.filters.push([k, v]); return chain; },
          in: (k: string, v: unknown) => { call.filters.push([k, v]); return chain; },
          order: () => chain,
          limit: () => chain,
          range: () => chain,
          maybeSingle: done,
          single: done,
          then: (res: (v: unknown) => unknown) => done().then(res),
        };
        return chain;
      },
    },
  };
}
const ctxWith = (db: unknown): Ctx => ({ ownerId: owner, principal: "session", source: "website", requestId: "t", scopes: new Set(["read", "admin"]), db: db as Ctx["db"] });
const run = (h: typeof rankScores.apply, ctx: Ctx, body: Record<string, unknown> = {}) => {
  const url = new URL("https://app.example/v1/book-ranking/scores");
  return h(ctx, {}, body, url, new Request(url));
};
const bookRows = [
  { id: A, title: "Alpha", library_status: "finished", session_id: "s-a", rating: 8 },
  { id: B, title: "Beta", library_status: "finished", session_id: "s-b", rating: 9 },
  { id: C, title: "Gamma", library_status: "finished", session_id: "s-c", rating: 5 },
];

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("scores API", () => {
  it("proposes scores without writing anything", async () => {
    const f = fakeDb([{ data: { state: complete, version: 7, scoring: null } }, { data: bookRows }, { data: [] }]);
    const res = await run(rankScores.get, ctxWith(f.db));
    const body = res.body as { ranking_version: number; proposal: { books: { proposed: number }[]; n: number } };
    expect(body.ranking_version).toBe(7);
    expect(body.proposal.n).toBe(3);
    expect(body.proposal.books.map((b) => b.proposed)).toEqual([10, 7.5, 5]);
    expect(f.calls.every((c) => c.op === "select")).toBe(true);
  });

  it("compares against his original rating once the ranking has changed it", async () => {
    const changed = bookRows.map((b) => ({ ...b, rating: b.id === A ? 10 : b.rating }));
    const f = fakeDb([{ data: { state: complete, version: 7, scoring: null } }, { data: changed }, { data: [{ book_id: A, old_rating: 8, created_at: "x" }] }]);
    const body = (await run(rankScores.get, ctxWith(f.db))).body as { proposal: { books: { rating: number; original_rating: number }[] } };
    expect(body.proposal.books[0]).toMatchObject({ rating: 10, original_rating: 8 });
  });

  it("refuses to apply over a ranking that changed since the preview", async () => {
    const f = fakeDb([{ data: { state: complete, version: 8, scoring: null } }]);
    await expect(run(rankScores.apply, ctxWith(f.db), { ranking_version: 7, counts: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] })).rejects.toMatchObject({ status: 409 });
  });

  it("refuses counts that don't fit the ranking", async () => {
    const f = fakeDb([{ data: { state: complete, version: 7, scoring: null } }]);
    await expect(run(rankScores.apply, ctxWith(f.db), { ranking_version: 7, counts: [1, 1] })).rejects.toMatchObject({ status: 422 });
  });

  it("saves each old rating before replacing it, and skips books already at their score", async () => {
    const rows = bookRows.map((b) => ({ ...b, rating: b.id === C ? 5 : b.rating }));
    const f = fakeDb([{ data: { state: complete, version: 7, scoring: null } }, { data: rows }]);
    const res = await run(rankScores.apply, ctxWith(f.db), { ranking_version: 7, counts: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
    expect((res.body as { changed: number }).changed).toBe(2);
    const writes = f.calls.filter((c) => c.op !== "select").map((c) => [c.table, c.op]);
    expect(writes).toEqual([
      ["rating_snapshots", "insert"], ["reading_sessions", "update"],
      ["rating_snapshots", "insert"], ["reading_sessions", "update"],
      ["book_rankings", "update"],
    ]);
    expect(f.calls[2].payload).toMatchObject({ book_id: A, old_rating: 8, new_rating: 10, reason: "rank_scores" });
    expect(f.calls[3].payload).toEqual({ rating: 10 });
    expect((f.calls[6].payload as { scoring: { known: string[] } }).scoring.known).toEqual([A, B, C]);
  });

  it("is admin only, so an integration token can't apply scores", async () => {
    const src = await import("node:fs").then((fs) => fs.readFileSync("supabase/functions/api/index.ts", "utf8"));
    expect(src).toContain('route("POST", "/v1/book-ranking/scores/apply", "admin", rankScores.apply)');
  });
});

describe("new books after scores are applied", () => {
  it("scores a newly placed book from where it landed when the ranking is saved", async () => {
    const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const state = { ...complete, ranked: [A, D, B, C] };
    const scoring = { applied_at: "2026-12-11T22:00:00Z", counts: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], shares: [33.3, 0, 0, 0, 0, 33.3, 0, 0, 0, 0, 33.3], known: [A, B, C] };
    const rows = [
      { id: A, title: "Alpha", library_status: "finished", session_id: "s-a", rating: 10 },
      { id: D, title: "Delta", library_status: "finished", session_id: "s-d", rating: 9 },
      { id: B, title: "Beta", library_status: "finished", session_id: "s-b", rating: 7.5 },
      { id: C, title: "Gamma", library_status: "finished", session_id: "s-c", rating: 5 },
    ];
    const f = fakeDb([
      { data: { version: 8, scoring, prev_ranked: [A, B, C], prev_pending: [D], prev_current: null } }, // the saved row
      { data: [A, D, B, C].map((id) => ({ id, library_status: "finished", archived_at: null })) },       // the owner's library
      { data: { state, version: 9 } },                          // the save
      { data: rows },                                           // books
      {}, {},                                                   // snapshot, session update
    ]);
    const url = new URL("https://app.example/v1/book-ranking");
    const res = await ranking.put(ctxWith(f.db), {}, { state, version: 8 }, url, new Request(url));
    expect((res.body as { scored: { id: string; score: number }[] }).scored).toEqual([{ id: D, score: 7.5 }]);
    expect([...(f.calls[2].payload as { scoring: { known: string[] } }).scoring.known].sort()).toEqual([A, B, C, D].sort());
    expect(f.calls[4].payload).toMatchObject({ book_id: D, old_rating: 9, new_rating: 7.5, reason: "rank_new_book" });
  });

  it("scores a newly placed book straight away even while another new book still waits", async () => {
    const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const E = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const state = { ...complete, ranked: [A, D, B, C], pending: [E], completed_at: null };
    const scoring = { applied_at: "2026-12-11T22:00:00Z", counts: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], shares: [33.3, 0, 0, 0, 0, 33.3, 0, 0, 0, 0, 33.3], known: [A, B, C] };
    const rows = [
      { id: A, title: "Alpha", library_status: "finished", session_id: "s-a", rating: 10 },
      { id: D, title: "Delta", library_status: "finished", session_id: "s-d", rating: 9 },
      { id: B, title: "Beta", library_status: "finished", session_id: "s-b", rating: 7.5 },
      { id: C, title: "Gamma", library_status: "finished", session_id: "s-c", rating: 5 },
    ];
    const f = fakeDb([
      { data: { version: 8, scoring, prev_ranked: [A, B, C], prev_pending: [D, E], prev_current: null } },
      { data: [A, D, B, C, E].map((id) => ({ id, library_status: "finished", archived_at: null })) },
      { data: { state, version: 9 } },
      { data: rows },
      {}, {},
    ]);
    const url = new URL("https://app.example/v1/book-ranking");
    const res = await ranking.put(ctxWith(f.db), {}, { state, version: 8 }, url, new Request(url));
    expect((res.body as { scored: { id: string; score: number }[] }).scored).toEqual([{ id: D, score: 7.5 }]);
    const known = (f.calls[2].payload as { scoring: { known: string[] } }).scoring.known;
    expect(known).toContain(D);
    expect(known).not.toContain(E);
  });

  it("does nothing extra while a book is still being placed", async () => {
    const state = { ...complete, ranked: [A, B], current: { id: C, lo: 0, hi: 2, skipped: [] } };
    const f = fakeDb([
      { data: { version: 8, scoring: null, prev_ranked: [A, B], prev_pending: [C], prev_current: null } },
      { data: ids.map((id) => ({ id, library_status: "finished", archived_at: null })) },
      { data: { state, version: 9 } },
    ]);
    const url = new URL("https://app.example/v1/book-ranking");
    await ranking.put(ctxWith(f.db), {}, { state, version: 8 }, url, new Request(url));
    expect(f.calls.map((c) => c.table)).toEqual(["book_rankings", "books", "book_rankings"]);
  });
});
