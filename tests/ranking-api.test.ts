/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "../supabase/functions/_shared/auth";
import * as ranking from "../supabase/functions/api/handlers/ranking";
import { loadPublicSite } from "../supabase/functions/api/handlers/public";

const owner = "11111111-1111-1111-1111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const state = { v: 1, ranked: [A, B], pending: [], current: { id: C, lo: 0, hi: 2, skipped: [] }, history: [], choices: 1, started_at: "2026-12-11T20:00:00.000Z", updated_at: "2026-12-11T20:01:00.000Z", completed_at: null };

interface Call { table: string; op: string; payload?: unknown; filters: [string, unknown][] }

/** A tiny scripted supabase-js stand-in: each finished query takes the next response. */
function fakeDb(responses: { data?: unknown; error?: unknown }[]) {
  const calls: Call[] = [];
  const queue = [...responses];
  return {
    calls,
    db: {
      from(table: string) {
        const call: Call = { table, op: "select", filters: [] };
        const done = async () => {
          calls.push(call);
          const r = queue.shift() ?? {};
          return { data: r.data ?? null, error: r.error ?? null };
        };
        const chain: Record<string, unknown> = {
          select: () => chain,
          update: (p: unknown) => { call.op = "update"; call.payload = p; return chain; },
          upsert: (p: unknown) => { call.op = "upsert"; call.payload = p; return chain; },
          eq: (k: string, v: unknown) => { call.filters.push([k, v]); return chain; },
          in: (k: string, v: unknown) => { call.filters.push([k, v]); return chain; },
          is: (k: string, v: unknown) => { call.filters.push([k, v]); return chain; },
          not: () => chain,
          limit: () => chain,
          order: () => chain,
          range: () => chain,
          maybeSingle: done,
          single: done,
          then: (res: (v: unknown) => unknown) => done().then(res),
        };
        return chain;
      },
      rpc: async () => ({ data: false, error: null }),
    },
  };
}

function ctxWith(db: unknown): Ctx {
  return { ownerId: owner, principal: "session", source: "website", requestId: "t", scopes: new Set(["read", "library:write"]), db: db as Ctx["db"] };
}
const call = (h: typeof ranking.put, ctx: Ctx, body: Record<string, unknown> = {}) => {
  const url = new URL("https://app.example/v1/book-ranking");
  return h(ctx, {}, body, url, new Request(url));
};

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("ranking state checks", () => {
  it("accepts a well-formed state and returns its book ids", () => {
    expect(ranking.checkRankingState(state).ids.sort()).toEqual([A, B, C]);
  });

  it.each([
    ["not an object", []],
    ["wrong version", { ...state, v: 2 }],
    ["non-id entries", { ...state, ranked: ["x"] }],
    ["a book twice", { ...state, pending: [A] }],
    ["a range past the list", { ...state, current: { id: C, lo: 0, hi: 5, skipped: [] } }],
  ])("rejects %s", (_name, bad) => {
    expect(() => ranking.checkRankingState(bad)).toThrow();
  });
});

const lib = (id: string, library_status = "finished", archived_at: string | null = null) => ({ id, library_status, archived_at });
/** The saved row as PUT reads it: version, scoring and the book ids of the saved state. */
const prevRow = (version: number, ids: { ranked?: string[]; pending?: string[]; current?: string | null } = {}, scoring: unknown = null) =>
  ({ version, scoring, prev_ranked: ids.ranked ?? [A, B], prev_pending: ids.pending ?? [], prev_current: ids.current === undefined ? C : ids.current });

describe("ranking handlers", () => {
  it("returns an empty ranking before one is started, with the pool, scoped to the owner", async () => {
    const f = fakeDb([{ data: null }, { data: [lib(A), lib(B, "reading"), lib(C, "finished", "2026-01-01")] }]);
    const res = await call(ranking.get, ctxWith(f.db));
    expect(res.body).toEqual({ state: null, version: null, pool: [A] });
    expect(f.calls[0]).toMatchObject({ table: "book_rankings", filters: [["owner_id", owner]] });
    expect(f.calls[1]).toMatchObject({ table: "books", filters: [["owner_id", owner]] });
  });

  it("returns the saved ranking with every finished, not archived book as the pool", async () => {
    const row = { state, version: 4, started_at: state.started_at, completed_at: null, updated_at: "now" };
    const f = fakeDb([{ data: row }, { data: [lib(A), lib(B), lib(C), lib(D)] }]);
    const res = await call(ranking.get, ctxWith(f.db));
    expect(res.body).toEqual({ ...row, pool: [A, B, C, D] });
  });

  it("saves with the version it was given", async () => {
    const row = { state, version: 4, started_at: state.started_at, completed_at: null, updated_at: "now" };
    const f = fakeDb([{ data: prevRow(3) }, { data: [lib(A), lib(B), lib(C)] }, { data: row }]);
    const res = await call(ranking.put, ctxWith(f.db), { state, version: 3 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(row);
    expect(f.calls[0]).toMatchObject({ table: "book_rankings", op: "select", filters: [["owner_id", owner]] });
    expect(f.calls[1]).toMatchObject({ table: "books", filters: [["owner_id", owner]] });
    expect(f.calls[2]).toMatchObject({ table: "book_rankings", op: "update", filters: [["owner_id", owner], ["version", 3]] });
  });

  it("creates the row when saved without a version", async () => {
    const f = fakeDb([{ data: null }, { data: [lib(A), lib(B), lib(C)] }, { data: { state, version: 1 } }]);
    await call(ranking.put, ctxWith(f.db), { state });
    expect(f.calls[2]).toMatchObject({ table: "book_rankings", op: "upsert" });
    expect((f.calls[2].payload as { owner_id: string }).owner_id).toBe(owner);
  });

  it("answers 409 with the current row when another device saved first", async () => {
    const current = { state, version: 9 };
    const f = fakeDb([{ data: prevRow(3) }, { data: [lib(A), lib(B), lib(C)] }, { data: null }, { data: current }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).rejects.toMatchObject({ status: 409, code: "version_conflict", details: { current } });
  });

  it("answers 409 straight away for a save from an older version, before checking its books", async () => {
    const current = { state, version: 9 };
    const f = fakeDb([{ data: prevRow(9) }, { data: current }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).rejects.toMatchObject({ status: 409, code: "version_conflict", details: { current } });
    expect(f.calls.map((c) => c.table)).toEqual(["book_rankings", "book_rankings"]);
  });

  it("refuses ids that aren't the owner's books", async () => {
    const f = fakeDb([{ data: prevRow(3) }, { data: [lib(A)] }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).rejects.toMatchObject({ status: 422, code: "validation_failed" });
  });

  it("refuses a save that would drop a finished book (a partial book list), and writes nothing", async () => {
    // Saved: A, B ranked, C being placed, D waiting. The device only knew A, B and C (D was past
    // the first page of its book list), so its sync dropped D, which is still finished.
    const f = fakeDb([{ data: prevRow(3, { pending: [D] }) }, { data: [lib(A), lib(B), lib(C), lib(D)] }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).rejects.toMatchObject({
      status: 422, code: "ranking_drops_books", details: { books: [D] },
    });
    expect(f.calls.some((c) => c.op === "update" || c.op === "upsert")).toBe(false);
  });

  it("refuses a Start over that leaves out a finished book", async () => {
    const f = fakeDb([{ data: prevRow(3, { ranked: [A, B, D], current: C }) }, { data: [lib(A), lib(B), lib(C), lib(D)] }]);
    await expect(call(ranking.put, ctxWith(f.db), { state })).rejects.toMatchObject({ status: 422, code: "ranking_drops_books" });
  });

  it.each([
    ["no longer finished", lib(D, "reading")],
    ["archived", lib(D, "finished", "2026-12-01T00:00:00Z")],
  ])("lets a book leave the ranking once it is %s", async (_why, row) => {
    const saved = { state, version: 4 };
    const f = fakeDb([{ data: prevRow(3, { pending: [D] }) }, { data: [lib(A), lib(B), lib(C), row] }, { data: saved }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).resolves.toMatchObject({ status: 200 });
  });

  it("lets a deleted book leave the ranking", async () => {
    const f = fakeDb([{ data: prevRow(3, { pending: [D] }) }, { data: [lib(A), lib(B), lib(C)] }, { data: { state, version: 4 } }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).resolves.toMatchObject({ status: 200 });
  });

  it("reads the whole library, page after page, before judging what was dropped", async () => {
    const pages: [number, number][] = [];
    const all = Array.from({ length: 2500 }, (_, i) => lib(`${String(i).padStart(8, "0")}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`));
    const db = {
      from: (table: string) => {
        const chain: Record<string, unknown> = {};
        let range: [number, number] = [0, 0];
        Object.assign(chain, {
          select: () => chain, eq: () => chain, order: () => chain,
          range: (a: number, b: number) => { range = [a, b]; pages.push(range); return chain; },
          maybeSingle: async () => ({ data: table === "book_rankings" ? prevRow(3, { ranked: [all[2400].id], pending: [], current: null }) : null, error: null }),
          then: (res: (v: unknown) => unknown) =>
            Promise.resolve({ data: all.slice(range[0], Math.min(range[1] + 1, range[0] + 1000)), error: null, count: all.length }).then(res),
        });
        return chain;
      },
    };
    // A state that leaves out the book on the third page: refused, because the server saw it.
    const without = { ...state, ranked: [all[0].id], pending: [], current: null };
    await expect(call(ranking.put, ctxWith(db), { state: without, version: 3 })).rejects.toMatchObject({ code: "ranking_drops_books" });
    expect(pages).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
});

describe("dropped books", () => {
  it("only counts books that are still finished and not archived", () => {
    const library = new Map([lib(A), lib(B, "reading"), lib(C, "finished", "2026-01-01")].map((b) => [b.id, b]));
    expect(ranking.droppedFinished([A, B, C, D], [], library)).toEqual([A]);
    expect(ranking.droppedFinished([A, B], [A], library)).toEqual([]);
  });
});

describe("ranking privacy", () => {
  it("is never read by the public site, the public API or the visitor Ask", async () => {
    const f = fakeDb([{ data: [] }, { data: [] }, { data: [] }, { data: [] }]);
    await loadPublicSite(f.db as unknown as Ctx["db"], { ownerId: owner, timeZone: "UTC", profile: null });
    expect(f.calls.map((c) => c.table)).not.toContain("book_rankings");
    for (const file of [
      "supabase/functions/_shared/publicSite.ts",
      "supabase/functions/_shared/ask.ts",
      "supabase/functions/api/handlers/public.ts",
      "supabase/functions/api/mcp.ts",
    ]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/book_rankings|book-ranking/);
    }
  });
});
