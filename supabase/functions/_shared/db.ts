// Small helpers around supabase-js results so handlers stay readable.
import type { PostgrestError } from "@supabase/supabase-js";
import { ApiError } from "./http.ts";

export function must<T>(res: { data: T; error: PostgrestError | null }, what = "record"): NonNullable<T> {
  if (res.error) throw fromPgError(res.error);
  if (res.data === null || res.data === undefined) throw new ApiError(404, "not_found", `${what} not found`);
  return res.data as NonNullable<T>;
}

export function fromPgError(e: PostgrestError): ApiError {
  switch (e.code) {
    case "23505":
      return new ApiError(409, "conflict", "A record with the same unique key already exists");
    case "23514":
      return new ApiError(422, "validation_failed", e.message.replace(/^new row .* violates check constraint /, "Constraint: "));
    case "22P02":
      return new ApiError(400, "invalid_value", "A value has the wrong format");
    case "PGRST116":
      return new ApiError(404, "not_found", "Record not found");
    default:
      console.error("db error", e);
      return new ApiError(500, "database_error", "Database error");
  }
}

type PageResult<T> = { data: T[] | null; error: PostgrestError | null; count?: number | null };

/**
 * Every row of a query, however many there are. PostgREST caps one response at its max_rows
 * (1000 by default), so a single select can silently stop short; this asks for the next range
 * until the reported count is reached (or, without a count, until a short page). Build the
 * query with a stable order (e.g. by id) so rows can't shift between pages.
 */
export async function selectAll<T>(page: (from: number, to: number) => PromiseLike<PageResult<T>>, size = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let guard = 0; guard < 1000; guard++) {
    const res = await page(out.length, out.length + size - 1);
    if (res.error) throw fromPgError(res.error);
    const rows = res.data ?? [];
    out.push(...rows);
    if (!rows.length) break;
    if (typeof res.count === "number" ? out.length >= res.count : rows.length < size) break;
  }
  return out;
}

export function pageParams(url: URL, defaultLimit = 100, maxLimit = 500): { limit: number; offset: number } {
  const limit = Math.min(maxLimit, Math.max(1, Number(url.searchParams.get("limit") ?? defaultLimit) || defaultLimit));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  return { limit, offset };
}

/**
 * Search text made safe for a PostgREST `or(…ilike…)` filter. Characters that mean something to
 * the filter become `_`, which matches any one character, so "Thinking, Fast" still finds its book.
 */
export function likeText(q: string): string {
  return q.replace(/[%,()\\]/g, "_");
}

export function appLink(path: string): string {
  const base = (Deno.env.get("APP_URL") ?? "https://nithins-nightstand.pages.dev").replace(/\/$/, "");
  return `${base}${path}`;
}
