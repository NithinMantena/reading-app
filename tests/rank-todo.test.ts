/// <reference path="../supabase/functions/_shared/deno.d.ts" />
// "To rank" tasks: finished books with no place in "Rank my books" yet, the "Rank it" focus
// (/desk/rank?book=<id>), GET /v1/book-ranking/waiting, and the Today card and nav badge.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { Ctx } from "../supabase/functions/_shared/auth";
import {
  canUndo, choose, currentPair, focusBook, isComplete, rankTodo, syncPool, todoCount, undo, type RankState, type WaitingBook,
} from "../supabase/functions/_shared/ranking";
import type { Book } from "../src/lib/types";

vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", supabase: { auth: { getSession: async () => ({ data: {} }) } } }));

import { focusFor, markRanked, RANK_TODO_KEY, rankItPath, todoFromRanking } from "../src/desk/rankTodo";
import { getCached, setCached } from "../src/lib/cache";
import { RankTodoCard } from "../src/desk/RankTodoCard";
import * as ranking from "../supabase/functions/api/handlers/ranking";

const T = "2026-12-18T10:00:00.000Z";
/** A fixed "random" sequence, so shuffles are repeatable. */
const seq = (step: number) => { let i = 0; return () => ((i++ * 0.37 * step) % 1); };
const ranked = (ids: string[]): RankState => ({ v: 1, ranked: ids, pending: [], current: null, history: [], choices: 9, started_at: T, updated_at: T, completed_at: T });
const ids = (s: RankState) => [...s.ranked, ...s.pending, ...(s.current ? [s.current.id] : [])].sort();

/** Answer every question by a fixed true order (lower index = better) until `id` is placed. */
function placeBy(state: RankState, order: string[], until: (s: RankState) => boolean): RankState {
  let s = state;
  for (let guard = 0; guard < 200 && !until(s); guard++) {
    const p = currentPair(s)!;
    s = choose(s, order.indexOf(p.book) < order.indexOf(p.opponent) ? p.book : p.opponent, T);
  }
  return s;
}

describe("focusBook: Rank it puts a waiting book up for placing now", () => {
  const base = syncPool(ranked(["a", "b", "c", "d", "e", "f", "g"]), ["a", "b", "c", "d", "e", "f", "g", "x", "y"], T, seq(1));

  it("moves a queued book to the front and keeps every book", () => {
    const queued = base.pending[0];
    const s = focusBook(base, queued, T);
    expect(s.current?.id).toBe(queued);
    expect(s.current).toMatchObject({ lo: 0, hi: 7, skipped: [] });
    expect(s.pending).toEqual([base.current!.id]);
    expect(ids(s)).toEqual(ids(base));
  });

  it("drops the half-done steps of the book it replaces, so undo can't bring that book back over it", () => {
    const other = base.current!.id;
    const queued = base.pending[0];
    let s = choose(base, currentPair(base)!.book, T);
    s = choose(s, currentPair(s)!.opponent, T);
    expect(s.current?.id).toBe(other);
    expect(s.history).toHaveLength(2);
    const f = focusBook(s, queued, T);
    expect(f.history).toHaveLength(0);
    expect(f.choices).toBe(s.choices - 2);
    expect(f.pending[0]).toBe(other);
    // The book it replaced starts its search again once this one is placed.
    const order = ["a", "b", "x", "c", "d", "y", "e", "f", "g"];
    const placed = placeBy(f, order, (st) => st.ranked.includes(queued));
    expect(placed.current).toMatchObject({ id: other, lo: 0, hi: 8 });
    // Undo walks back through this book's choices only, then stops.
    let u = placed;
    while (canUndo(u)) u = undo(u, T);
    expect(u.current?.id).toBe(queued);
    expect(ids(u)).toEqual(ids(base));
  });

  it("does nothing for the book already being placed, a ranked book or an unknown one", () => {
    expect(focusBook(base, base.current!.id, T)).toBe(base);
    expect(focusBook(base, "a", T)).toBe(base);
    expect(focusBook(base, "zzz", T)).toBe(base);
  });

  it("places the focused book where the answers put it, and the ranking completes", () => {
    const order = ["x", "a", "b", "c", "d", "e", "f", "g", "y"];
    let s = focusBook(base, "y", T);
    expect(s.current?.id).toBe("y");
    s = placeBy(s, order, isComplete);
    expect(s.ranked).toEqual(order);
  });
});

describe("focusFor: what /desk/rank?book=<id> does", () => {
  const pool = ["a", "b", "c", "n"];
  const state = ranked(["a", "b", "c"]);

  it("waits for the pool, and for a newly finished book to join the line", () => {
    expect(focusFor(state, null, "n", T)).toEqual({ kind: "wait" });
    expect(focusFor(state, pool, "n", T)).toEqual({ kind: "wait" });
  });

  it("after the page syncs the pool, the new book is up now", () => {
    const synced = syncPool(state, pool, T);
    expect(focusFor(synced, pool, "n", T)).toEqual({ kind: "current" });
    const two = syncPool(state, [...pool, "m"], T, seq(2));
    const other = two.current!.id === "n" ? "m" : "n";
    const r = focusFor(two, [...pool, "m"], other, T);
    expect(r.kind).toBe("focus");
    expect(r.kind === "focus" && r.state.current?.id).toBe(other);
  });

  it("says when the book is already ranked, isn't rankable, or the ranking isn't started", () => {
    expect(focusFor(state, pool, "b", T)).toEqual({ kind: "ranked", rank: 2, of: 3 });
    expect(focusFor(state, pool, "archived", T)).toEqual({ kind: "not_rankable" });
    expect(focusFor(null, pool, "n", T)).toEqual({ kind: "not_started" });
  });

  it("builds the Rank it link", () => {
    expect(rankItPath("abc")).toBe("/desk/rank?book=abc");
  });
});

const wb = (id: string, finished_on: string | null, title = `Book ${id}`): WaitingBook => ({ id, title, authors: ["Author"], cover_url: null, finished_on });

describe("rankTodo: the to-do list is derived from the pool and the saved ranking", () => {
  const books = new Map([wb("a", "2026-01-01"), wb("n1", "2026-12-01"), wb("n2", "2026-12-12"), wb("n3", null)].map((b) => [b.id, b]));

  it("lists finished books with no place, newest finish first, undated last", () => {
    const t = rankTodo(["a"], ["a", "n1", "n2", "n3"], books);
    expect(t.waiting.map((b) => b.id)).toEqual(["n2", "n1", "n3"]);
    expect(t).toMatchObject({ started: true, ranked: 1, finished: 4 });
    expect(todoCount(t)).toBe(3);
  });

  it("a book archived or no longer finished leaves the pool, so its task disappears", () => {
    expect(rankTodo(["a"], ["a", "n2"], books).waiting.map((b) => b.id)).toEqual(["n2"]);
    expect(todoCount(rankTodo(["a", "n2"], ["a", "n2"], books))).toBe(0);
  });

  it("before the ranking is started there is one task: start it (with at least two finished books)", () => {
    const t = rankTodo(null, ["a", "n1", "n2"], books);
    expect(t).toMatchObject({ started: false, finished: 3, waiting: [] });
    expect(todoCount(t)).toBe(1);
    expect(todoCount(rankTodo(null, ["a"], books))).toBe(0);
    expect(todoCount(undefined)).toBe(0);
  });

  it("works the list out from the full ranking against an older API", () => {
    const book = (id: string, extra: Partial<Book> = {}) => ({ id, title: id, authors: [], author_unknown: false, library_status: "finished", archived_at: null, cover_url: null, finished_on: "2026-12-01", ...extra }) as Book;
    const list = [book("a"), book("n"), book("w", { library_status: "want_to_read" }), book("z", { archived_at: T })];
    expect(todoFromRanking({ state: ranked(["a"]) }, list).waiting.map((b) => b.id)).toEqual(["n"]);
    expect(todoFromRanking({ state: ranked(["a"]), pool: ["a", "n", "q"] }, list).waiting.map((b) => b.id)).toEqual(["n", "q"]);
    expect(todoFromRanking({ state: null }, list)).toMatchObject({ started: false, finished: 2 });
  });

  it("a book placed on this device leaves the cached list at once", () => {
    setCached(RANK_TODO_KEY, rankTodo(["a"], ["a", "n1", "n2"], books));
    expect(markRanked(["a", "n2"])).toBe(true);
    expect(getCached<{ waiting: WaitingBook[]; ranked: number }>(RANK_TODO_KEY)).toMatchObject({ ranked: 2, waiting: [{ id: "n1" }] });
    expect(markRanked(["a", "n2"])).toBe(false);
  });
});

const render = (el: ReturnType<typeof createElement>) => renderToString(createElement(MemoryRouter, null, el)).replace(/<!-- -->/g, "");

describe("Today's To do card", () => {
  it("shows each waiting book with its cover, finish date and a Rank it button, and a count", () => {
    const todo = { started: true, ranked: 65, finished: 67, waiting: [{ ...wb("n2", "2026-12-12", "Poor Charlie's Almanack"), cover_url: "https://covers.example/1.jpg" }, wb("n1", null, "Dune")] };
    const html = render(createElement(RankTodoCard, { todo }));
    expect(html).toContain("To do");
    expect(html).toContain("2 finished books to rank");
    expect(html).toContain("Poor Charlie&#x27;s Almanack");
    expect(html).toContain("https://covers.example/1.jpg");
    expect(html).toMatch(/Finished Dec 12, 2026/);
    expect(html).toContain("Finished, date unknown");
    expect(html).toContain('href="/desk/rank?book=n2"');
    expect(html.match(/>Rank it</g)).toHaveLength(2);
  });

  it("lists four books and links to the rest", () => {
    const todo = { started: true, ranked: 1, finished: 7, waiting: ["1", "2", "3", "4", "5", "6"].map((id) => wb(id, "2026-12-01")) };
    const html = render(createElement(RankTodoCard, { todo }));
    expect(html.match(/>Rank it</g)).toHaveLength(4);
    expect(html).toContain("2 more waiting");
  });

  it("asks to start the ranking instead of listing every book before it is started", () => {
    const html = render(createElement(RankTodoCard, { todo: { started: false, ranked: 0, finished: 65, waiting: [] } }));
    expect(html).toContain("Start ranking your 65 finished books");
    expect(html).not.toContain("Rank it");
  });

  it("shows nothing when every finished book has its place", () => {
    expect(render(createElement(RankTodoCard, { todo: { started: true, ranked: 65, finished: 65, waiting: [] } }))).toBe("");
    expect(render(createElement(RankTodoCard, { todo: undefined }))).toBe("");
  });
});

// ---- GET /v1/book-ranking/waiting ----

const owner = "11111111-1111-1111-1111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function fakeDb(tables: Record<string, unknown>) {
  const calls: { table: string; select?: string }[] = [];
  return {
    calls,
    db: {
      from(table: string) {
        const call: { table: string; select?: string } = { table };
        calls.push(call);
        const data = tables[table];
        const chain: Record<string, unknown> = {
          select: (cols: string) => { call.select = cols; return chain; },
          eq: () => chain, in: () => chain, order: () => chain, range: () => chain,
          maybeSingle: async () => ({ data, error: null }),
          then: (res: (v: unknown) => unknown) => Promise.resolve({ data, error: null, count: Array.isArray(data) ? data.length : null }).then(res),
        };
        return chain;
      },
    },
  };
}
const ctxWith = (db: unknown): Ctx => ({ ownerId: owner, principal: "session", source: "website", requestId: "t", scopes: new Set(["read"]), db: db as Ctx["db"] });
const callWaiting = (ctx: Ctx) => {
  const url = new URL("https://app.example/v1/book-ranking/waiting");
  return ranking.waiting(ctx, {}, {}, url, new Request(url));
};

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("GET /v1/book-ranking/waiting", () => {
  const library = [
    { id: A, library_status: "finished", archived_at: null },
    { id: B, library_status: "finished", archived_at: null },
    { id: C, library_status: "finished", archived_at: "2026-12-01T00:00:00Z" },
    { id: D, library_status: "reading", archived_at: null },
  ];

  it("lists finished, current books missing from the ranked list, with a Rank it link, reading no ranking history", async () => {
    const { db, calls } = fakeDb({
      book_rankings: { ranked: [A] },
      books: library,
      books_with_latest_session: [{ id: B, title: "New Book", authors: null, cover_url: null, finished_on: "2026-12-12", finished_precision: "day" }],
    });
    const res = await callWaiting(ctxWith(db));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      started: true, ranked: 1, finished: 2,
      waiting: [{ id: B, title: "New Book", authors: [], cover_url: null, finished_on: "2026-12-12", finished_precision: "day", rank_link: `https://nithinmantena.github.io/reading-app/desk/rank?book=${B}` }],
    });
    expect(calls.find((c) => c.table === "book_rankings")?.select).toBe("ranked:state->ranked");
  });

  it("before a ranking is saved, reports how many finished books there are and lists none", async () => {
    const { db, calls } = fakeDb({ book_rankings: null, books: library });
    const res = await callWaiting(ctxWith(db));
    expect(res.body).toEqual({ started: false, ranked: 0, finished: 2, waiting: [] });
    expect(calls.some((c) => c.table === "books_with_latest_session")).toBe(false);
  });
});
