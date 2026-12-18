/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as auth from "../supabase/functions/_shared/auth";

// The claude.ai connector path: the Edge Function serves the MCP tools itself and each tool
// call goes back through the same /v1 router in-process.
let dispatch: (req: Request) => Response | Promise<Response>;
const writes: { table: string; operation: string; payload: unknown }[] = [];
const book = { id: "22222222-2222-4222-8222-222222222222", title: "Sapiens", authors: ["Yuval Noah Harari"], isbn: null, library_status: "reading", topics: ["History"], archived_at: null, version: 3 };

function db() {
  return {
    from(table: string) {
      let op = "select";
      let payload: unknown;
      const answer = (single: boolean) => {
        if (op !== "select") writes.push({ table, operation: op, payload });
        if (table === "books" && op === "update" && (payload as { library_status?: string }).library_status) book.library_status = (payload as { library_status: string }).library_status;
        // A ranking with nothing placed yet: every finished book waits on the Desk's to-do list.
        if (table === "book_rankings") return { data: single ? { ranked: [] } : [], error: null };
        if (table === "books_with_latest_session") return { data: single ? book : [book], error: null };
        if (table === "user_settings") return { data: { owner_id: ctx.ownerId, time_zone: "America/Chicago", onboarding_complete: true }, error: null };
        if (table === "books") return { data: single ? book : [book], error: null };
        return { data: single ? null : [], error: null };
      };
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq", "is", "ilike", "order", "limit", "in", "range"]) chain[m] = () => chain;
      chain.update = (p: unknown) => { op = "update"; payload = p; return chain; };
      chain.insert = (p: unknown) => { op = "insert"; payload = p; return chain; };
      chain.single = async () => answer(true);
      chain.maybeSingle = async () => answer(true);
      chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(answer(false)).then(resolve);
      return chain;
    },
  };
}
const ctx: auth.Ctx = {
  ownerId: "11111111-1111-1111-1111-111111111111", principal: "token", source: "openclaw",
  requestId: "test", scopes: new Set(["read", "library:write"]), db: db() as unknown as auth.Ctx["db"],
};

async function rpc(method: string, params: Record<string, unknown>) {
  const res = await dispatch(new Request("https://app.example/functions/v1/api/k/rap_test/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  const text = await res.text();
  const json = text.startsWith("{") ? text : text.split("\n").find((l) => l.startsWith("data:"))!.slice(5);
  return JSON.parse(json) as { result?: any; error?: any };
}
const callTool = async (name: string, args: Record<string, unknown>) => {
  const { result } = await rpc("tools/call", { name: `reading_${name}`, arguments: args });
  return { isError: result.isError === true, data: JSON.parse(result.content[0].text) };
};

beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: () => undefined }, serve: (fn: typeof dispatch) => { dispatch = fn; } });
  vi.spyOn(auth, "authenticate").mockImplementation(async () => ctx);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ docs: [{ key: "/works/OL2W", title: "Sapiens", author_name: ["Yuval Noah Harari"], cover_i: 7, isbn: ["9780062316097"] }] }) }) as Response));
  await import("../supabase/functions/api/index");
});
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("remote MCP connector", () => {
  it("advertises the book flow in its instructions and tools", async () => {
    const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(init.result.instructions).toContain("reading_finish_book");
    const names = (await rpc("tools/list", {})).result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(expect.arrayContaining(["reading_lookup_book", "reading_add_book", "reading_finish_book", "reading_get_book_ranking"]));
    // The owner ranks books in the Desk only: no ranking questions in chat.
    expect(names).not.toContain("reading_rank_book");
    expect(init.result.instructions).not.toContain("reading_rank_book");
  });

  it("looks a book up through the API, including the owner's own copy", async () => {
    const found = await callTool("lookup_book", { title: "Sapiens" });
    expect(found.isError).toBe(false);
    expect(found.data).toMatchObject({ lookup: "ok", candidates: [{ title: "Sapiens", cover_url: "https://covers.openlibrary.org/b/id/7-M.jpg", isbn: "9780062316097", in_library: { id: book.id } }], in_library: [{ id: book.id }] });
    expect(found.data.next_step).toContain("may already have this book");
  });

  it("refuses to finish a book without the owner's answers, then saves them", async () => {
    writes.length = 0;
    const refused = await callTool("finish_book", { id: book.id, version: 3, finished_on: "today", rating: null, review: null });
    expect(refused.isError).toBe(true);
    expect(refused.data.error).toMatchObject({ code: "ask_owner", ask: [{ field: "review" }] });
    expect(writes).toEqual([]);

    const saved = await callTool("finish_book", { id: book.id, version: 3, finished_on: "today", rating: 9, review: "Big, bold and worth arguing with." });
    expect(saved.isError).toBe(false);
    // The finished book now waits on the Desk's to-do list; the reply says so with its link.
    expect(saved.data.rank_link).toBe(`https://nithinmantena.github.io/reading-app/desk/rank?book=${book.id}`);
    expect(saved.data.next_step).toContain('"Sapiens" is waiting on the To-do list in their Desk to be ranked');
    expect(writes).toContainEqual({ table: "books", operation: "update", payload: { library_status: "finished" } });
    const session = writes.find((w) => w.table === "reading_sessions")!;
    expect(session.payload).toMatchObject({ status: "finished", rating: 9, notes: "Big, bold and worth arguing with." });
    expect((session.payload as { finished_on: string }).finished_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
