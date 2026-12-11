// "Rank my books": the owner's private head-to-head ranking (desk only). One row per owner in
// book_rankings. The desk builds the state (src/desk/ranking.ts); the API checks its shape,
// that every id is one of the owner's books, and the version, then stores it. Never read by
// the public site, the public API or the visitor Ask.
import type { Handler } from "../index.ts";
import { ApiError } from "../../_shared/http.ts";
import { fromPgError } from "../../_shared/db.ts";
import { bad, isUuid, optVersion } from "../../_shared/validate.ts";
import { parseScoring, rankedOf, scoreNewlyPlaced, type Scoring } from "./rankScores.ts";

export const MAX_STATE_BYTES = 900_000;
const MAX_BOOKS = 3000;

export interface RankingRow {
  state: Record<string, unknown>;
  version: number;
  started_at: string;
  completed_at: string | null;
  updated_at: string;
}

/** Check a ranking state before saving. Returns the book ids it names. */
export function checkRankingState(state: unknown): { ids: string[]; startedAt: string | null; completedAt: string | null } {
  if (!state || typeof state !== "object" || Array.isArray(state)) bad("state", "must be an object");
  const s = state as Record<string, unknown>;
  if (JSON.stringify(s).length > MAX_STATE_BYTES) bad("state", "is too large");
  if (s.v !== 1) bad("state.v", "must be 1");
  const list = (v: unknown, field: string): string[] => {
    if (!Array.isArray(v) || v.length > MAX_BOOKS || v.some((x) => typeof x !== "string" || !isUuid(x))) bad(field, "must be a list of book ids");
    return v as string[];
  };
  const ranked = list(s.ranked, "state.ranked");
  const pending = list(s.pending, "state.pending");
  let current: string[] = [];
  if (s.current !== null && s.current !== undefined) {
    const c = s.current as Record<string, unknown>;
    if (typeof c !== "object" || typeof c.id !== "string" || !isUuid(c.id)) bad("state.current", "must name a book");
    const lo = c.lo, hi = c.hi;
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || (lo as number) < 0 || (lo as number) > (hi as number) || (hi as number) > ranked.length) {
      bad("state.current", "has an invalid range");
    }
    list(c.skipped ?? [], "state.current.skipped");
    current = [c.id as string];
  }
  if (s.history !== undefined && !Array.isArray(s.history)) bad("state.history", "must be a list");
  if (s.choices !== undefined && (!Number.isInteger(s.choices) || (s.choices as number) < 0)) bad("state.choices", "must be a whole number");
  const ids = [...ranked, ...pending, ...current];
  if (new Set(ids).size !== ids.length) bad("state", "names a book twice");
  const date = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
  return { ids, startedAt: date(s.started_at), completedAt: date(s.completed_at) };
}

const COLUMNS = "state, version, started_at, completed_at, updated_at";

/** GET /v1/book-ranking: the saved ranking, or { state: null } before one is started. */
export const get: Handler = async (ctx) => {
  const res = await ctx.db.from("book_rankings").select(COLUMNS).eq("owner_id", ctx.ownerId).maybeSingle();
  if (res.error) throw fromPgError(res.error);
  if (!res.data) return { status: 200, body: { state: null, version: null } };
  return { status: 200, body: res.data };
};

/**
 * PUT /v1/book-ranking { state, version? }: save the ranking. With a version, the save only
 * applies if nobody saved since (409 otherwise, with the current row so the desk can reload).
 * Without a version it creates the row (or overwrites it, for "Start over").
 */
export const put: Handler = async (ctx, _p, body) => {
  const { ids, startedAt, completedAt } = checkRankingState(body.state);
  const version = optVersion(body.version);
  if (ids.length) {
    const { data, error } = await ctx.db.from("books").select("id").eq("owner_id", ctx.ownerId).in("id", ids);
    if (error) throw fromPgError(error);
    if ((data ?? []).length !== ids.length) throw new ApiError(422, "validation_failed", "The ranking names books that are not in your library");
  }
  const fields: Record<string, unknown> = { state: body.state, started_at: startedAt ?? new Date().toISOString(), completed_at: completedAt };

  // Once scores are applied, a book that newly lands in a complete ranking gets its score from
  // where it landed. Mark it as known in the same save, then write its score after.
  let scoring: Scoring | null = null;
  const { ranked, complete } = rankedOf(body.state);
  if (complete) {
    const prev = await ctx.db.from("book_rankings").select("scoring").eq("owner_id", ctx.ownerId).maybeSingle();
    if (prev.error) throw fromPgError(prev.error);
    scoring = parseScoring(prev.data?.scoring);
    if (scoring && ranked.some((id) => !scoring!.known.includes(id))) {
      fields.scoring = { ...scoring, known: ranked };
    } else scoring = null;
  }
  const finish = async (data: unknown) => {
    const scored = scoring ? await scoreNewlyPlaced(ctx, ranked, scoring) : [];
    return { status: 200, body: scored.length ? { ...(data as object), scored } : data };
  };

  if (version === undefined) {
    const res = await ctx.db.from("book_rankings").upsert({ owner_id: ctx.ownerId, ...fields }, { onConflict: "owner_id" }).select(COLUMNS).single();
    if (res.error) throw fromPgError(res.error);
    return finish(res.data);
  }
  const res = await ctx.db.from("book_rankings").update(fields).eq("owner_id", ctx.ownerId).eq("version", version).select(COLUMNS).maybeSingle();
  if (res.error) throw fromPgError(res.error);
  if (!res.data) {
    const current = await ctx.db.from("book_rankings").select(COLUMNS).eq("owner_id", ctx.ownerId).maybeSingle();
    throw new ApiError(409, "version_conflict", "Your ranking was changed on another device", { current: current.data ?? null });
  }
  return finish(res.data);
};
