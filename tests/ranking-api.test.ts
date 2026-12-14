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

describe("ranking handlers", () => {
  it("returns an empty ranking before one is started, scoped to the owner", async () => {
    const f = fakeDb([{ data: null }]);
    const res = await call(ranking.get, ctxWith(f.db));
    expect(res.body).toEqual({ state: null, version: null });
    expect(f.calls[0]).toMatchObject({ table: "book_rankings", filters: [["owner_id", owner]] });
  });

  it("saves with the version it was given", async () => {
    const row = { state, version: 4, started_at: state.started_at, completed_at: null, updated_at: "now" };
    const f = fakeDb([{ data: [{ id: A }, { id: B }, { id: C }] }, { data: row }]);
    const res = await call(ranking.put, ctxWith(f.db), { state, version: 3 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(row);
    expect(f.calls[0]).toMatchObject({ table: "books", filters: [["owner_id", owner], ["id", [A, B, C]]] });
    expect(f.calls[1]).toMatchObject({ table: "book_rankings", op: "update", filters: [["owner_id", owner], ["version", 3]] });
  });

  it("creates the row when saved without a version", async () => {
    const f = fakeDb([{ data: [{ id: A }, { id: B }, { id: C }] }, { data: { state, version: 1 } }]);
    await call(ranking.put, ctxWith(f.db), { state });
    expect(f.calls[1]).toMatchObject({ table: "book_rankings", op: "upsert" });
    expect((f.calls[1].payload as { owner_id: string }).owner_id).toBe(owner);
  });

  it("answers 409 with the current row when another device saved first", async () => {
    const current = { state, version: 9 };
    const f = fakeDb([{ data: [{ id: A }, { id: B }, { id: C }] }, { data: null }, { data: current }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).rejects.toMatchObject({ status: 409, code: "version_conflict", details: { current } });
  });

  it("refuses ids that aren't the owner's books", async () => {
    const f = fakeDb([{ data: [{ id: A }] }]);
    await expect(call(ranking.put, ctxWith(f.db), { state, version: 3 })).rejects.toMatchObject({ status: 422 });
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
