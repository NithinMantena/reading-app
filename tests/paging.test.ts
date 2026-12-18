import { describe, expect, it } from "vitest";
import { fetchAllPages, isComplete } from "../src/lib/paging";
import type { Paged } from "../src/lib/types";

type Row = { id: string };
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `b${String(i).padStart(4, "0")}` }));

/** A paged endpoint over `data` (read fresh on every call, so a test can change it between pages). */
function endpoint(data: () => Row[], calls: [number, number][] = []) {
  return async (offset: number, limit: number): Promise<Paged<Row>> => {
    calls.push([offset, limit]);
    const all = data();
    return { items: all.slice(offset, offset + limit), total: all.length, limit, offset };
  };
}

describe("fetchAllPages", () => {
  it("returns a short list from one request", async () => {
    const calls: [number, number][] = [];
    const res = await fetchAllPages(endpoint(() => rows(3), calls), { size: 500 });
    expect(res.items).toHaveLength(3);
    expect(res.total).toBe(3);
    expect(calls).toEqual([[0, 500]]);
  });

  it("reads every page past the API's 500 limit (the 1,234-book library)", async () => {
    const calls: [number, number][] = [];
    const res = await fetchAllPages(endpoint(() => rows(1234), calls));
    expect(res.items.map((r) => r.id)).toEqual(rows(1234).map((r) => r.id));
    expect(isComplete(res)).toBe(true);
    expect(calls).toEqual([[0, 500], [500, 500], [1000, 500]]);
  });

  it("reads the list again when a book is deleted between pages, so none is skipped", async () => {
    let data = rows(12);
    let n = 0;
    const page = async (offset: number, limit: number): Promise<Paged<Row>> => {
      n += 1;
      // Between the first and second request, the first book is deleted: everything shifts up
      // one place, so the second page would start one book late and skip "b0005".
      if (n === 2) data = data.slice(1);
      return { items: data.slice(offset, offset + limit), total: data.length, limit, offset };
    };
    const res = await fetchAllPages(page, { size: 5 });
    expect(res.items.map((r) => r.id)).toEqual(rows(12).slice(1).map((r) => r.id));
    expect(isComplete(res)).toBe(true);
  });

  it("drops a row repeated across pages", async () => {
    let n = 0;
    const page = async (offset: number, limit: number): Promise<Paged<Row>> => {
      n += 1;
      const data = rows(6);
      const items = data.slice(offset, offset + limit);
      // The second page repeats the last row of the first page once.
      return { items: n === 2 ? [data[offset - 1], ...items] : items, total: 6, limit, offset };
    };
    const res = await fetchAllPages(page, { size: 3 });
    expect(res.items.map((r) => r.id)).toEqual(rows(6).map((r) => r.id));
  });

  it("says when it could not read the whole list, rather than passing a part off as all", async () => {
    // The server keeps answering a total it never delivers (a page that comes back short).
    const page = async (offset: number, limit: number): Promise<Paged<Row>> =>
      ({ items: offset === 0 ? rows(5) : [], total: 9, limit, offset });
    const res = await fetchAllPages(page, { size: 5, retries: 1 });
    expect(res.items).toHaveLength(5);
    expect(res.total).toBe(9);
    expect(isComplete(res)).toBe(false);
  });

  it("isComplete is false with nothing loaded", () => {
    expect(isComplete(undefined)).toBe(false);
    expect(isComplete({ items: [], total: 0, limit: 0, offset: 0 })).toBe(true);
  });
});
