/// <reference path="../supabase/functions/_shared/deno.d.ts" />
// Regressions from the December 2026 clean-up of the data and server code.
import { execFile } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "../supabase/functions/_shared/auth";
import type { Handler } from "../supabase/functions/api/index";
import * as books from "../supabase/functions/api/handlers/books";
import * as journal from "../supabase/functions/api/handlers/journal";
import * as readings from "../supabase/functions/api/handlers/readings";
import { exportJson, exportBooksCsv } from "../supabase/functions/api/handlers/transfer";
import { likeText } from "../supabase/functions/_shared/db";
import { decodeEntities } from "../supabase/functions/_shared/extract";
import { monthlySpend } from "../supabase/functions/_shared/pipeline/budget";
import { loadContext } from "../supabase/functions/_shared/pipeline/context";
import { optString } from "../supabase/functions/_shared/validate";
import { readAnswer } from "../src/lib/api";
import { backLabel } from "../src/public/lib/trail";

vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", supabase: {} }));

const owner = "11111111-1111-1111-1111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
type Row = Record<string, unknown>;

/** A database that, like the real one, never returns more than 1,000 rows at once. */
function cappedDb(tables: Record<string, Row[] | "broken">) {
  const written: Row[] = [];
  const filters: string[] = [];
  const db = {
    from(table: string) {
      const rows = tables[table] ?? [];
      let range = [0, 999];
      const error = rows === "broken" ? { code: "XX000", message: "down" } : null;
      const all = rows === "broken" ? [] : rows;
      const one = async () => ({ data: error ? null : all[0] ?? null, error });
      const chain: Record<string, unknown> = {
        or: (f: string) => { filters.push(f); return chain; },
        insert: (r: Row) => { written.push(r); return { select: () => ({ single: async () => ({ data: { id, ...r }, error: null }) }) }; },
        range: (a: number, b: number) => { range = [a, b]; return chain; },
        maybeSingle: one, single: one,
        then: (res: (v: unknown) => unknown) => Promise.resolve({ data: error ? null : all.slice(range[0], Math.min(range[1] + 1, range[0] + 1000)), error, count: all.length }).then(res),
      };
      for (const k of ["select", "eq", "neq", "is", "in", "not", "gte", "order", "limit", "returns", "contains"]) chain[k] = () => chain;
      return chain;
    },
  };
  const ctx = { ownerId: owner, principal: "owner", source: "website", requestId: "t", scopes: new Set(), db } as unknown as Ctx;
  return { db: db as unknown as Ctx["db"], ctx, written, filters };
}
const invoke = (h: Handler, ctx: Ctx, body: Row = {}, params: Record<string, string> = {}, query = "") => {
  const url = new URL(`https://app.example/v1/x${query}`);
  return h(ctx, params, body, url, new Request(url));
};
const many = (n: number, make: (i: number) => Row = (i) => ({ id: `r${i}`, title: `T${i}` })) => Array.from({ length: n }, (_, i) => make(i));

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

describe("backups", () => {
  it("hold every row, past the database's 1,000-row limit", async () => {
    const { ctx } = cappedDb({ user_settings: [{ owner_id: owner }], reading_items: many(2300), recommendation_entries: many(1000) });
    const body = (await invoke(exportJson, ctx)).body as Record<string, Row[]>;
    expect(body.readings).toHaveLength(2300);
    expect(new Set(body.readings.map((r) => r.id)).size).toBe(2300);
    expect(body.recommendation_entries).toHaveLength(1000);
  });
  it("hold every book in the spreadsheet", async () => {
    const { ctx } = cappedDb({ books_with_latest_session: many(1200) });
    const text = await ((await invoke(exportBooksCsv, ctx)).body as Response).text();
    expect(text.split("\r\n")).toHaveLength(1201);
  });
});

describe("discovery", () => {
  const surfaced = many(1500, (i) => ({ batch: { horizon: "daily", period_key: "p" }, reading: { canonical_url: `https://a.example/${i}` } }));
  const settings = [{ time_zone: "UTC" }];
  it("remembers every article already shown", async () => {
    const { db } = cappedDb({ user_settings: settings, recommendation_entries: surfaced });
    expect((await loadContext(db, owner, "daily", "p2", "scheduled")).surfacedSameHorizon).toHaveLength(1500);
  });
  it("stops, to be retried, when that history can't be read", async () => {
    const { db } = cappedDb({ user_settings: settings, recommendation_entries: "broken" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(loadContext(db, owner, "daily", "p2", "scheduled")).rejects.toThrow(/temporary/);
  });
  it("never treats a failed spending lookup as nothing spent", async () => {
    await expect(monthlySpend(cappedDb({ generation_jobs: "broken" }).db, owner)).rejects.toThrow(/temporary/);
    expect(await monthlySpend(cappedDb({ generation_jobs: [{ cost: { actualUsd: 1.5 } }] }).db, owner)).toBe(1.5);
  });
});

describe("searching and saving", () => {
  it("finds titles with a comma or brackets", async () => {
    expect(likeText("Thinking, Fast (2011)")).toBe("Thinking_ Fast _2011_");
    const { ctx, filters } = cappedDb({ books_with_latest_session: [] });
    await invoke(books.list, ctx, {}, {}, "?q=Thinking%2C%20Fast");
    expect(filters[0]).toBe("title.ilike.%Thinking_ Fast%,authors_text.ilike.%Thinking_ Fast%");
  });
  it("refuses to blank a title, with a clear message", async () => {
    const { ctx } = cappedDb({ books: [{ id, version: 1 }], journal_entries: [{ id, version: 1 }] });
    for (const title of [null, "", "   "]) {
      await expect(invoke(books.patch, ctx, { title }, { id })).rejects.toMatchObject({ status: 422 });
      await expect(invoke(journal.patch, ctx, { title }, { id })).rejects.toMatchObject({ status: 422 });
    }
  });
  it("names a link saved without a title after its site", async () => {
    const { ctx, written } = cappedDb({});
    await invoke(readings.create, ctx, { url: "https://example.com/a", title: null }).catch(() => {});
    expect(written[0]).toMatchObject({ title: "example.com" });
  });
  it("saves blank text as empty", () => expect(optString("  ", "notes")).toBeNull());
});

describe("reading web text", () => {
  it("decodes entities once and survives impossible ones", () => {
    expect(decodeEntities("A &amp; B &#39;c&#39; &#x2019; &nbsp;d")).toBe("A & B 'c' ’  d");
    expect(decodeEntities("&amp;lt;b&amp;gt;")).toBe("&lt;b&gt;");
    expect(decodeEntities("x &#99999999; y")).toBe("x &#99999999; y");
  });
  it("labels the back arrow even for a malformed address", () => {
    expect(backLabel("/books/%E0%A4%A", () => null)).toBe("Back");
  });
});

describe("the desk's answers from the server", () => {
  const res = (status: number, statusText = "") => ({ ok: status < 400, status, statusText });
  it("reads good answers and the server's own errors", () => {
    expect(readAnswer(res(200), '{"a":1}')).toEqual({ a: 1 });
    expect(readAnswer(res(204), "")).toBeNull();
    expect(() => readAnswer(res(422), '{"error":{"code":"x","message":"Title is required"}}')).toThrow("Title is required");
  });
  it("explains an answer that isn't JSON", () => {
    expect(() => readAnswer(res(502, "Bad Gateway"), "<html>")).toThrow("Bad Gateway");
    expect(() => readAnswer(res(200), "<html>")).toThrow(/unexpected answer/);
  });
});

describe("the command line", () => {
  const run = (...args: string[]) => new Promise<string>((done) => {
    execFile(process.execPath, ["bot/reading.mjs", ...args], { env: { PATH: process.env.PATH, READING_APP_URL: "http://127.0.0.1:9", READING_APP_TOKEN: "t" } }, (_e, out) => done(out));
  });
  it("refuses a rating it can't read instead of wiping the saved one", async () => {
    expect(await run("books", "session", id, "--rating", "great")).toContain("--rating needs a number");
    expect(await run("books", "session", id, "--rating")).toContain("--rating needs a number");
    expect(await run("books", "session", id, "--rating", "none")).toContain("fetch failed");
  });
});
