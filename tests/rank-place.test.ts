/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "../supabase/functions/_shared/auth";
import { place, startPlacing } from "../supabase/functions/api/handlers/rankPlace";
import type { RankState } from "../supabase/functions/_shared/ranking";

const owner = "11111111-1111-1111-1111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const E = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const at = "2026-12-11T20:00:00.000Z";
const complete: RankState = {
  v: 1, ranked: [A, B, C], pending: [], current: null, history: [{ kind: "move", from: 0, to: 1, at }], choices: 3,
  started_at: at, updated_at: at, completed_at: at,
};
const row = (id: string, title: string, status = "finished") => ({ id, title, authors: ["Someone"], library_status: status, archived_at: null });

interface Call { table: string; op: string; payload?: unknown; filters: [string, unknown][] }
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
          order: () => chain,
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
const ctxWith = (db: unknown): Ctx =>
  ({ ownerId: owner, principal: "token", source: "openclaw", requestId: "t", scopes: new Set(["read", "library:write"]), db: db as Ctx["db"] });
const call = (db: unknown, body: Record<string, unknown>) => {
  const url = new URL("https://app.example/v1/book-ranking/place");
  return place(ctxWith(db), {}, body, url, new Request(url));
};

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("startPlacing", () => {
  it("reports a book that already has a place", () => {
    expect(startPlacing(complete, B)).toEqual({ already: 1 });
  });
  it("waits while other books are still queued in the desk", () => {
    expect(startPlacing({ ...complete, pending: [E, D], completed_at: null }, D)).toEqual({ waiting: 1 });
  });
  it("starts a fresh round for a new book joining a finished ranking", () => {
    const r = startPlacing(complete, D);
    expect(r).toMatchObject({ state: { current: { id: D, lo: 0, hi: 3, skipped: [] }, pending: [], history: [], completed_at: null } });
  });
  it("takes over a book the desk had queued, keeping the earlier history", () => {
    const queued: RankState = { ...complete, current: { id: D, lo: 1, hi: 3, skipped: [] }, completed_at: null,
      history: [...complete.history, { kind: "pick", before: { id: D, lo: 0, hi: 3, skipped: [] }, winner: A, loser: D, at }] };
    const r = startPlacing(queued, D) as { state: RankState };
    expect(r.state.current).toEqual({ id: D, lo: 0, hi: 3, skipped: [] });
    expect(r.state.history).toEqual(complete.history);
  });
});

describe("POST /v1/book-ranking/place", () => {
  it("asks the first question without saving anything", async () => {
    const f = fakeDb([{ data: { state: complete, version: 5 } }, { data: [row(D, "New Book")] }, { data: [row(B, "Middle Book")] }]);
    const res = await call(f.db, { book_id: D });
    expect(res.body).toMatchObject({ status: "question", than: { id: B, title: "Middle Book" }, question: 'Did you get more out of "New Book" than "Middle Book"?', asked: 0, left: 2 });
    expect(f.calls.every((c) => c.op === "select")).toBe(true);
    expect(f.calls.every((c) => c.filters.some(([k, v]) => k === "owner_id" && v === owner))).toBe(true);
  });

  it("replays the answers and asks the next question", async () => {
    const f = fakeDb([{ data: { state: complete, version: 5 } }, { data: [row(D, "New Book")] }, { data: [row(A, "Top Book")] }]);
    const res = await call(f.db, { book_id: D, answers: [{ than: B, answer: "better" }] });
    expect(res.body).toMatchObject({ status: "question", than: { id: A }, asked: 1 });
  });

  it("saves the ranking once the place is known, with the version check", async () => {
    const f = fakeDb([
      { data: { state: complete, version: 5 } }, { data: [row(D, "New Book")] },
      { data: { version: 5, scoring: null, prev_ranked: [A, B, C], prev_pending: [], prev_current: null } }, // put: the saved row (scores not applied yet)
      { data: [row(A, "a"), row(B, "b"), row(C, "c"), row(D, "d")] }, // put: the owner's library
      { data: { state: {}, version: 6 } }, // put: update
      { data: [row(A, "Top Book"), row(B, "Middle Book")] },
    ]);
    const res = await call(f.db, { book_id: D, answers: [{ than: B, answer: "better" }, { than: A, answer: "worse" }] });
    expect(res.body).toMatchObject({ status: "placed", rank: 2, of: 4, score: null, above: { id: A }, below: { id: B }, version: 6 });
    const update = f.calls.find((c) => c.op === "update")!;
    expect(update.filters).toContainEqual(["version", 5]);
    expect((update.payload as { state: RankState }).state.ranked).toEqual([A, D, B, C]);
    expect((update.payload as { state: RankState }).state.completed_at).not.toBeNull();
  });

  it("refuses answers that no longer match the ranking", async () => {
    const f = fakeDb([{ data: { state: complete, version: 5 } }, { data: [row(D, "New Book")] }]);
    await expect(call(f.db, { book_id: D, answers: [{ than: A, answer: "better" }] })).rejects.toMatchObject({ status: 409, code: "ranking_changed" });
  });

  it("only ranks a finished book, and checks the answers", async () => {
    const f = fakeDb([{ data: { state: complete, version: 5 } }, { data: [row(D, "New Book", "reading")] }]);
    await expect(call(f.db, { book_id: D })).rejects.toMatchObject({ status: 422, code: "not_finished" });
    await expect(call(fakeDb([]).db, { book_id: D, answers: [{ than: B, answer: "yes" }] })).rejects.toMatchObject({ status: 422 });
    await expect(call(fakeDb([]).db, { book_id: "nope" })).rejects.toMatchObject({ status: 422 });
  });

  it("asks the owner to rank in the desk first when there is no ranking", async () => {
    await expect(call(fakeDb([{ data: null }]).db, { book_id: D })).rejects.toMatchObject({ status: 422, code: "ranking_not_started" });
  });
});
