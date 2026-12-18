import { describe, expect, it, vi } from "vitest";
import type { Book, Paged } from "../src/lib/types";

const calls: Record<string, unknown>[] = [];
const library: Partial<Book>[] = Array.from({ length: 1203 }, (_, i) => ({
  id: `id-${String(i).padStart(4, "0")}`,
  title: `Book ${i}`,
  // Added in order; updated in reverse, so the newest change is the oldest book.
  created_at: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}Z`,
  updated_at: new Date(Date.UTC(2026, 5, 1) - i * 60_000).toISOString(),
  library_status: i % 3 === 0 ? "finished" : "want_to_read",
}));

vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", supabase: { auth: { getSession: async () => ({ data: {} }) } } }));
vi.mock("../src/lib/api", () => ({
  api: {
    books: {
      list: async (params: Record<string, unknown>): Promise<Paged<Partial<Book>>> => {
        calls.push(params);
        const offset = Number(params.offset ?? 0), limit = Number(params.limit ?? 100);
        return { items: library.slice(offset, offset + limit), total: library.length, limit, offset };
      },
    },
    readings: { list: async () => ({ items: [], total: 0, limit: 500, offset: 0 }) },
    journal: { listAll: async () => ({ items: [], total: 0, limit: 500, offset: 0 }) },
  },
}));

import { queries } from "../src/lib/queries";

describe("the desk's book list", () => {
  it("holds every book, however large the library, newest change first", async () => {
    const res = await queries.books.fetch();
    expect(res.items).toHaveLength(1203);
    expect(new Set(res.items.map((b) => b.id)).size).toBe(1203);
    expect(res.items[0].id).toBe("id-0000");
    expect(res.items[1202].id).toBe("id-1202");
    // Pages are read in a stable order (when added, then id), so none can shift between pages.
    expect(calls.every((c) => c.sort === "created" && c.order === "asc" && c.limit === 500)).toBe(true);
    expect(calls.map((c) => c.offset)).toEqual([0, 500, 1000]);
  });
});
