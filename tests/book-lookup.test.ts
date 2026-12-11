/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "../supabase/functions/_shared/auth";
import * as books from "../supabase/functions/api/handlers/books";
import { libraryMatches, lookup, topicsInUse, type LibraryRow } from "../supabase/functions/api/handlers/bookLookup";
import { sameTitle, searchCandidates, serverInit, toCandidate } from "../supabase/functions/_shared/openlibrary";

const owner = "11111111-1111-1111-1111-111111111111";
const row = (over: Partial<LibraryRow>): LibraryRow => ({
  id: "22222222-2222-2222-2222-222222222222", title: "Untitled", authors: [], isbn: null, library_status: "want_to_read", topics: [], archived_at: null, ...over,
});
const library = [
  row({ id: "a", title: "Sapiens: A Brief History of Humankind", authors: ["Yuval Noah Harari"], topics: ["History", "Anthropology"], library_status: "finished" }),
  row({ id: "b", title: "The Psychology of Money", authors: ["Morgan Housel"], isbn: "9780857197689", topics: ["Investing", "History"] }),
  row({ id: "c", title: "On", authors: ["Someone"], topics: ["Investing"], archived_at: "2026-01-01T00:00:00Z" }),
];

// Every table read answers with `rows`; inserts answer with the inserted row. Enough for the
// handlers here, which are checked on what they send and return rather than on SQL.
function context(rows: unknown[]) {
  const inserts: Record<string, unknown>[] = [];
  const updates: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      let inserted: Record<string, unknown> | null = null;
      const result = () => ({ data: inserted ? { id: "33333333-3333-3333-3333-333333333333", version: 1, ...inserted } : table === "books" ? rows : [], error: null });
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq", "is", "ilike", "order", "limit"]) chain[m] = () => chain;
      chain.insert = (payload: Record<string, unknown>) => { inserted = payload; inserts.push({ table, ...payload }); return chain; };
      chain.update = (payload: Record<string, unknown>) => { updates.push({ table, ...payload }); return chain; };
      chain.single = async () => result();
      chain.maybeSingle = async () => ({ data: inserted ? { id: "33333333-3333-3333-3333-333333333333", version: 1, ...inserted } : { id: "33333333-3333-3333-3333-333333333333", version: 1, title: "Dune" }, error: null });
      chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result()).then(resolve);
      return chain;
    },
  };
  const ctx = { ownerId: owner, principal: "token", source: "openclaw", requestId: "test", scopes: new Set(["read", "library:write"]), db } as unknown as Ctx;
  return { ctx, inserts, updates };
}

const docs = [{ key: "/works/OL1W", title: "Dune", author_name: ["Frank Herbert"], isbn: ["0441172717", "9780441172719"], cover_i: 42, first_publish_year: 1965, number_of_pages_median: 604, subject: ["Science fiction"] }];
const openLibrary = (answer: unknown, ok = true) => vi.fn(async (_url: string, _init?: RequestInit) => ({ ok, json: async () => answer }) as Response);

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("library matching for a lookup", () => {
  it("finds the owner's copy by title, by ISBN, or by a title named in free text", () => {
    expect(libraryMatches(library, { title: "Sapiens" }).map((r) => r.id)).toEqual(["a"]);
    expect(libraryMatches(library, { title: "sapiens", author: "Yuval Harrari" }).map((r) => r.id)).toEqual(["a"]);
    expect(libraryMatches(library, { isbn: "978-0-85719-768-9" }).map((r) => r.id)).toEqual(["b"]);
    expect(libraryMatches(library, { text: "psychology of money housel" }).map((r) => r.id)).toEqual(["b"]);
  });

  it("does not call a different book the owner's: another subtitle, another author, a short title in free text, or the same author's other books", () => {
    expect(libraryMatches(library, { title: "Sapiens: A Graphic History" })).toEqual([]);
    expect(libraryMatches(library, { title: "Sapiens", author: "Jane Smith" })).toEqual([]);
    expect(libraryMatches(library, { text: "on the origin of species" })).toEqual([]);
    expect(libraryMatches(library, { text: "Harari Nexus" })).toEqual([]);
    expect(libraryMatches(library, { title: "Dune" })).toEqual([]);
    expect(sameTitle("The Psychology of Money", "Psychology of Money: Timeless Lessons")).toBe(true);
  });

  it("lists topics most used first", () => {
    expect(topicsInUse(library)).toEqual([{ topic: "History", books: 2 }, { topic: "Investing", books: 2 }, { topic: "Anthropology", books: 1 }]);
  });
});

describe("Open Library candidates", () => {
  it("turns a search result into the fields a new book needs", () => {
    expect(toCandidate(docs[0])).toEqual({
      title: "Dune", subtitle: null, authors: ["Frank Herbert"], first_publish_year: 1965, isbn: "9780441172719",
      cover_url: "https://covers.openlibrary.org/b/id/42-M.jpg", pages: 604, subjects: ["Science fiction"], open_library_url: "https://openlibrary.org/works/OL1W",
    });
    expect(toCandidate({ title: "No key" })).toBeNull();
  });

  it("searches by ISBN first and keeps the ISBN that was asked for", async () => {
    const fetcher = openLibrary({ docs });
    vi.stubGlobal("fetch", fetcher);
    const found = await searchCandidates({ isbn: "0-441-17271-7", title: "Dune" });
    expect(String(fetcher.mock.calls[0][0])).toContain("isbn=0441172717");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(found[0].isbn).toBe("0441172717");
  });

  it("falls back from title and author to the title alone and then free text, and reports an outage instead of an empty list", async () => {
    const fetcher = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ docs: String(url).includes("?q=") ? docs : [] }) }) as Response);
    vi.stubGlobal("fetch", fetcher);
    expect((await searchCandidates({ title: "Dune", author: "Frank Herbrt" })).length).toBe(1);
    expect(fetcher.mock.calls.map(([url]) => String(url).split("?")[1].split("&fields")[0])).toEqual(["title=Dune&author=Frank%20Herbrt", "title=Dune", "q=Dune"]);
    vi.stubGlobal("fetch", openLibrary({}, false));
    await expect(searchCandidates({ q: "dune" })).rejects.toThrow();
  });

  it("treats one slow search as a miss, not an outage, and stops calling once the time budget is spent", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => { if (++calls === 1) throw new Error("timed out"); return { ok: true, json: async () => ({ docs: [] }) } as Response; }));
    expect(await searchCandidates({ title: "Dune", author: "Frank Herbert" })).toEqual([]);
    const init = serverInit(4000, 0);
    expect(init().signal).toBeInstanceOf(AbortSignal);
    expect((init().headers as Record<string, string>)["user-agent"]).toContain("reading-app");
  });
});

describe("GET /book-lookup", () => {
  const call = (ctx: Ctx, query: string) => {
    const url = new URL(`https://app.example/v1/book-lookup${query}`);
    return lookup(ctx, {}, {}, url, new Request(url));
  };

  it("returns candidates, the owner's matching books and the topics in use", async () => {
    vi.stubGlobal("fetch", openLibrary({ docs: [
      { ...docs[0], title: "Sapiens", author_name: ["Yuval Noah Harari"], key: "/works/OL2W" },
      { ...docs[0], title: "Nexus", author_name: ["Yuval Noah Harari"], key: "/works/OL3W" },
    ] }));
    const { body } = await call(context(library).ctx, "?title=Sapiens&author=Harari") as { body: Record<string, any> };
    expect(body.lookup).toBe("ok");
    expect(body.candidates[0].cover_url).toBe("https://covers.openlibrary.org/b/id/42-M.jpg");
    expect(body.candidates.map((c: { in_library: { id: string } | null }) => c.in_library?.id ?? null)).toEqual(["a", null]);
    expect(body.in_library).toEqual([expect.objectContaining({ id: "a", library_status: "finished", archived: false })]);
    expect(body.topics_in_use[0]).toEqual({ topic: "History", books: 2 });
  });

  it("does not report the owner's other books by the same author as matches", async () => {
    vi.stubGlobal("fetch", openLibrary({ docs: [
      { ...docs[0], title: "Nexus", author_name: ["Yuval Noah Harari"], key: "/works/OL3W" },
      { ...docs[0], title: "Sapiens", author_name: ["Yuval Noah Harari"], key: "/works/OL2W" },
    ] }));
    const { body } = await call(context(library).ctx, "?q=Harari%20Nexus") as { body: Record<string, any> };
    expect(body.in_library).toEqual([]);
    expect(body.candidates.map((c: { in_library: unknown }) => c.in_library !== null)).toEqual([false, true]);
  });

  it("still answers from the library when Open Library is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    const { body } = await call(context(library).ctx, "?q=the%20psychology%20of%20money") as { body: Record<string, any> };
    expect(body).toMatchObject({ lookup: "unavailable", candidates: [], in_library: [{ id: "b" }] });
  });

  it("needs something to search for", async () => {
    await expect(call(context(library).ctx, "?author=Harari")).rejects.toMatchObject({ status: 422 });
  });
});

describe("POST /books with enrich", () => {
  const create = (ctx: Ctx, body: Record<string, unknown>) => {
    const url = new URL("https://app.example/v1/books");
    return books.create(ctx, {}, body, url, new Request(url));
  };

  it("fills a missing cover from Open Library", async () => {
    vi.stubGlobal("fetch", openLibrary({ docs }));
    const c = context([]);
    await create(c.ctx, { title: "Dune", authors: ["Frank Herbert"], enrich: true });
    expect(c.inserts[0]).toMatchObject({ table: "books", title: "Dune" });
    expect(c.updates).toEqual([{ table: "books", cover_url: "https://covers.openlibrary.org/b/id/42-M.jpg" }]);
  });

  it("keeps a supplied cover, skips the lookup without enrich, and adds the book when the lookup fails", async () => {
    const fetcher = vi.fn(async () => { throw new Error("network"); });
    vi.stubGlobal("fetch", fetcher);
    let c = context([]);
    await create(c.ctx, { title: "Dune", authors: ["Frank Herbert"], cover_url: "https://example.org/dune.jpg", enrich: true });
    expect(c.inserts[0].cover_url).toBe("https://example.org/dune.jpg");
    c = context([]);
    await create(c.ctx, { title: "Dune", authors: ["Frank Herbert"] });
    expect(fetcher).not.toHaveBeenCalled();
    c = context([]);
    expect((await create(c.ctx, { title: "Dune", authors: ["Frank Herbert"], enrich: true })).status).toBe(201);
    expect(fetcher).toHaveBeenCalled();
    expect(c.inserts[0]).toMatchObject({ title: "Dune" });
    expect(c.updates).toEqual([]);
  });
});
