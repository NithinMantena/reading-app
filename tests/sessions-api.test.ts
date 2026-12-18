/// <reference path="../supabase/functions/_shared/deno.d.ts" />
// Reading dates: a read can't finish before it started. The desk blocks it, and the API
// refuses it before writing anything, whichever route the dates come in by.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "../supabase/functions/_shared/auth";
import type { Handler } from "../supabase/functions/api/index";
import * as books from "../supabase/functions/api/handlers/books";

const owner = "11111111-1111-1111-1111-111111111111";
const bookId = "22222222-2222-4222-8222-222222222222";
const sessionId = "33333333-3333-4333-8333-333333333333";

interface Query { table: string; operation: string; payload?: unknown; filters: [string, unknown][]; orders: [string, unknown][] }
interface Step { table: string; data?: unknown; error?: { code: string; message: string } }

function context(steps: Step[]) {
  const pending = [...steps];
  const calls: Query[] = [];
  const db = {
    from(table: string) {
      const query: Query = { table, operation: "select", filters: [], orders: [] };
      const finish = () => {
        calls.push(query);
        const step = pending.shift();
        expect(step, `Unexpected ${query.operation} on ${table}`).toBeDefined();
        expect(table).toBe(step!.table);
        return { data: step!.data ?? null, error: step!.error ?? null, count: Array.isArray(step!.data) ? step!.data.length : null };
      };
      const chain = {
        select: () => chain,
        update: (payload: unknown) => { query.operation = "update"; query.payload = payload; return chain; },
        insert: (payload: unknown) => { query.operation = "insert"; query.payload = payload; return chain; },
        eq: (k: string, v: unknown) => { query.filters.push([k, v]); return chain; },
        in: (k: string, v: unknown) => { query.filters.push([k, v]); return chain; },
        is: (k: string, v: unknown) => { query.filters.push([k, v]); return chain; },
        not: () => chain,
        or: () => chain,
        contains: () => chain,
        gte: () => chain,
        order: (k: string, o?: unknown) => { query.orders.push([k, o]); return chain; },
        limit: () => chain,
        range: () => chain,
        single: async () => finish(),
        maybeSingle: async () => finish(),
        then: (resolve: (v: ReturnType<typeof finish>) => unknown) => Promise.resolve(finish()).then(resolve),
      };
      return chain;
    },
  };
  const ctx: Ctx = { ownerId: owner, principal: "session", source: "website", requestId: "t", scopes: new Set(["read", "library:write"]), db: db as unknown as Ctx["db"] };
  return { ctx, calls, done: () => expect(pending).toHaveLength(0) };
}

const invoke = (h: Handler, ctx: Ctx, body: Record<string, unknown> = {}, params: Record<string, string> = {}, query = "") => {
  const url = new URL(`https://app.example/v1/test${query}`);
  return h(ctx, params, body, url, new Request(url));
};

const book = { id: bookId, owner_id: owner, title: "Chip War", library_status: "reading", version: 4, review_published_at: null };
const reading = { id: sessionId, book_id: bookId, status: "reading", started_on: "2026-11-20", finished_on: null, version: 2 };

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("PATCH /v1/reading-sessions/:id (the session editor)", () => {
  it("refuses a finish date before the stored start date, with a clear message, and writes nothing", async () => {
    const c = context([{ table: "reading_sessions", data: reading }]);
    await expect(invoke(books.patchSession, c.ctx, { finished_on: "2026-11-01", version: 2 }, { id: sessionId })).rejects.toMatchObject({
      status: 422, code: "validation_failed", details: { field: "finished_on" },
      message: expect.stringContaining("the finish date (2026-11-01) is before the start date (2026-11-20)"),
    });
    c.done();
    expect(c.calls.every((q) => q.operation === "select")).toBe(true);
  });

  it("refuses both dates sent the wrong way round", async () => {
    const c = context([{ table: "reading_sessions", data: reading }]);
    await expect(invoke(books.patchSession, c.ctx, { started_on: "2026-12-01", finished_on: "2026-11-30" }, { id: sessionId })).rejects.toMatchObject({ status: 422 });
    c.done();
  });

  it("saves a finish on or after the start", async () => {
    const c = context([
      { table: "reading_sessions", data: reading },
      { table: "reading_sessions", data: { ...reading, finished_on: "2026-11-20" } },
      { table: "reading_sessions", data: { id: sessionId } },
      { table: "books", data: book },
      { table: "reading_sessions", data: [] },
    ]);
    await expect(invoke(books.patchSession, c.ctx, { finished_on: "2026-11-20", version: 2 }, { id: sessionId })).resolves.toMatchObject({ status: 200 });
    c.done();
  });
});

describe("PATCH /v1/books/:id (Mark finished, the MCP's finish_book)", () => {
  it("refuses a finish before the read's start before marking the book finished", async () => {
    // Before: the book was updated to "finished", then the session update hit the database's
    // check constraint, leaving a finished book whose read was still "reading".
    const c = context([
      { table: "books", data: book },
      { table: "reading_sessions", data: [reading] },
    ]);
    await expect(invoke(books.patch, c.ctx, { library_status: "finished", finished_on: "2026-11-01", version: 4 }, { id: bookId })).rejects.toMatchObject({
      status: 422, details: { field: "finished_on" },
    });
    c.done();
    expect(c.calls.some((q) => q.operation !== "select")).toBe(false);
  });

  it("refuses a start date after the read's recorded finish", async () => {
    const finished = { ...reading, status: "finished", started_on: "2026-01-02", finished_on: "2026-02-01" };
    const c = context([
      { table: "books", data: { ...book, library_status: "finished" } },
      { table: "reading_sessions", data: [finished] },
    ]);
    await expect(invoke(books.patch, c.ctx, { started_on: "2026-03-01", version: 4 }, { id: bookId })).rejects.toMatchObject({ status: 422 });
    c.done();
  });

  it("marks the book finished when the date is fine", async () => {
    const c = context([
      { table: "books", data: book },
      { table: "reading_sessions", data: [reading] },
      { table: "books", data: { id: bookId } },
      { table: "reading_sessions", data: reading },
      { table: "reading_sessions", data: { ...reading, status: "finished" } },
      { table: "books", data: { ...book, library_status: "finished" } },
      { table: "reading_sessions", data: [] },
    ]);
    await expect(invoke(books.patch, c.ctx, { library_status: "finished", finished_on: "2026-12-01", version: 4 }, { id: bookId })).resolves.toMatchObject({ status: 200 });
    c.done();
    expect(c.calls[4]).toMatchObject({ operation: "update", payload: { status: "finished", finished_on: "2026-12-01" } });
  });

  it("doesn't hold a reread's start date against the earlier, finished read", async () => {
    const earlier = { ...reading, status: "finished", started_on: "2025-01-01", finished_on: "2025-02-01" };
    const c = context([
      { table: "books", data: { ...book, library_status: "finished" } },
      { table: "reading_sessions", data: [earlier] },
      { table: "books", data: { id: bookId } },
      { table: "reading_sessions", data: earlier },
      { table: "reading_sessions", data: { id: "new" } },
      { table: "books", data: book },
      { table: "reading_sessions", data: [] },
    ]);
    await expect(invoke(books.patch, c.ctx, { library_status: "reading", started_on: "2026-12-18", version: 4 }, { id: bookId })).resolves.toMatchObject({ status: 200 });
    c.done();
    expect(c.calls[4]).toMatchObject({ operation: "insert" });
  });
});

describe("POST /v1/books/:id/sessions", () => {
  it("refuses a logged read that finished before it started", async () => {
    const c = context([
      { table: "books", data: book },
      { table: "reading_sessions", data: [] },
    ]);
    await expect(invoke(books.createSession, c.ctx, { started_on: "2026-05-02", finished_on: "2026-05-01" }, { id: bookId })).rejects.toMatchObject({ status: 422 });
    c.done();
  });
});

describe("sessionTarget mirrors which read a status change writes to", () => {
  const latest = { id: "s", status: "finished", started_on: "2025-01-01", finished_on: "2025-02-01" };
  it.each([
    ["finished -> reading starts a new read", latest, "reading", { started_on: "2026-01-01" }, null],
    ["finished -> finished corrects the latest read", latest, "finished", { finished_on: "2025-03-01" }, latest],
    ["reading -> finished closes the latest read", { ...latest, status: "reading" }, "finished", {}, { ...latest, status: "reading" }],
    ["want to read with no dates touches nothing", latest, "want_to_read", {}, null],
    ["no read yet starts one", null, "finished", {}, null],
  ] as const)("%s", (_name, l, status, patch, want) => {
    expect(books.sessionTarget(l, status, patch as Record<string, unknown>)).toEqual(want);
  });
});

describe("GET /v1/books", () => {
  it("breaks ties by id, so paging with offset never skips or repeats a book", async () => {
    const c = context([{ table: "books_with_latest_session", data: [] }]);
    await invoke(books.list, c.ctx, {}, {}, "?sort=created&order=asc&limit=500&offset=500");
    expect(c.calls[0].orders).toEqual([["created_at", { ascending: true, nullsFirst: false }], ["id", { ascending: true }]]);
  });
});

describe("PUT /v1/books/queue-order", () => {
  const id = (n: number) => `${String(n).padStart(8, "0")}-bbbb-4bbb-8bbb-bbbbbbbbbbbb`;
  it("writes only the books whose place changed, and checks ids in URL-sized batches", async () => {
    // 250 books in order; book 3 moves to the top, so only books 0-3 change place.
    const order = [id(3), id(0), id(1), id(2), ...Array.from({ length: 246 }, (_, i) => id(i + 4))];
    const current = (ids: string[]) => ids.map((x) => ({ id: x, queue_rank: Number(x.slice(0, 8)) + 1 }));
    const c = context([
      { table: "books", data: current(order.slice(0, 200)) },
      { table: "books", data: current(order.slice(200)) },
      { table: "books" }, { table: "books" }, { table: "books" }, { table: "books" },
      { table: "books", data: [] }, // the rest of the wishlist: none left over
    ]);
    const res = await invoke(books.queueOrder, c.ctx, { ids: order });
    expect(res.body).toEqual({ ok: true, count: 250 });
    c.done();
    const updates = c.calls.filter((q) => q.operation === "update");
    expect(updates.map((q) => [q.filters.find(([k]) => k === "id")![1], (q.payload as { queue_rank: number }).queue_rank]))
      .toEqual([[id(3), 1], [id(0), 2], [id(1), 3], [id(2), 4]]);
    expect((c.calls[0].filters.find(([k]) => k === "id")![1] as string[]).length).toBe(200);
  });

  it("refuses ids that aren't the owner's books", async () => {
    const c = context([{ table: "books", data: [{ id: id(1), queue_rank: 1 }] }]);
    await expect(invoke(books.queueOrder, c.ctx, { ids: [id(1), id(2)] })).rejects.toMatchObject({ status: 404 });
  });
});
