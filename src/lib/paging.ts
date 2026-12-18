// Read a whole list from a paged /v1 endpoint. The API returns at most 500 rows per request,
// so a single call silently stops short once a list grows past that. Pure (no Supabase
// import) so it can be unit tested.
import type { Paged } from "./types";

export const PAGE_SIZE = 500;

/**
 * Fetch the first page, then the rest in parallel, and merge them (deduplicated by id). The
 * server breaks ties by id, so pages don't overlap; if the list changed between requests (a
 * book added or deleted meanwhile) and the count no longer adds up, read it again. After the
 * retries, whatever was read is returned with the server's total, so callers can tell the
 * list is incomplete (items.length < total) and avoid acting on it as if it were whole.
 */
export async function fetchAllPages<T extends { id: string }>(
  page: (offset: number, limit: number) => Promise<Paged<T>>,
  opts: { size?: number; retries?: number } = {},
): Promise<Paged<T>> {
  const size = opts.size ?? PAGE_SIZE;
  const retries = opts.retries ?? 2;
  let last: Paged<T> | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const first = await page(0, size);
    const offsets: number[] = [];
    for (let at = first.items.length; first.items.length > 0 && at < first.total; at += size) offsets.push(at);
    const rest = await Promise.all(offsets.map((o) => page(o, size)));
    const seen = new Set<string>();
    const items: T[] = [];
    for (const p of [first, ...rest]) {
      for (const it of p.items) {
        if (seen.has(it.id)) continue;
        seen.add(it.id);
        items.push(it);
      }
    }
    const total = Math.max(first.total, ...rest.map((p) => p.total));
    last = { items, total, limit: items.length, offset: 0 };
    if (items.length >= total && rest.every((p) => p.total === first.total)) return last;
  }
  return last!;
}

/** True when a merged list holds every row the server counted. */
export function isComplete<T>(list: Paged<T> | undefined | null): boolean {
  return !!list && list.items.length >= list.total;
}
