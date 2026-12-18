// "Rank my books": the owner's private head-to-head ranking (desk only). One row per owner in
// book_rankings. The desk builds the state (src/desk/ranking.ts); the API checks its shape,
// that every id is one of the owner's books, that no finished book is dropped, and the
// version, then stores it. GET also returns the pool: every finished, not archived book, read
// in full on the server, so the desk never has to trust a possibly partial book list. Never
// read by the public site, the public API or the visitor Ask.
import type { Ctx } from "../../_shared/auth.ts";
import type { Handler } from "../index.ts";
import { ApiError } from "../../_shared/http.ts";
import { appLink, fromPgError, selectAll } from "../../_shared/db.ts";
import { bad, isUuid, optVersion } from "../../_shared/validate.ts";
import { rankTodo, type WaitingBook } from "../../_shared/ranking.ts";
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

interface LibraryRow { id: string; library_status: string; archived_at: string | null }

/** A book that belongs in the ranking: finished and not archived. */
export const inPool = (b: LibraryRow) => b.library_status === "finished" && !b.archived_at;

/** Every one of the owner's books (id and status only), however many there are. */
export async function loadLibrary(ctx: Ctx): Promise<Map<string, LibraryRow>> {
  const rows = await selectAll<LibraryRow>((from, to) =>
    ctx.db.from("books").select("id, library_status, archived_at", { count: "exact" }).eq("owner_id", ctx.ownerId).order("id").range(from, to));
  return new Map(rows.map((b) => [b.id, b]));
}

/** The books the ranking should hold now: every finished, not archived book. */
export function poolOf(library: Map<string, LibraryRow>): string[] {
  return [...library.values()].filter(inPool).map((b) => b.id);
}

/**
 * Books a save would drop that still belong in the ranking. Leaving the ranking is only right
 * for a book that is no longer finished, was archived or was deleted; anything else means the
 * saving device had an incomplete or stale book list.
 */
export function droppedFinished(before: string[], after: string[], library: Map<string, LibraryRow>): string[] {
  const keep = new Set(after);
  return before.filter((id) => !keep.has(id) && library.has(id) && inPool(library.get(id)!));
}

const idList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** GET /v1/book-ranking: the saved ranking (or { state: null } before one is started) and the pool. */
export const get: Handler = async (ctx) => {
  const [res, library] = await Promise.all([
    ctx.db.from("book_rankings").select(COLUMNS).eq("owner_id", ctx.ownerId).maybeSingle(),
    loadLibrary(ctx),
  ]);
  if (res.error) throw fromPgError(res.error);
  const pool = poolOf(library);
  if (!res.data) return { status: 200, body: { state: null, version: null, pool } };
  return { status: 200, body: { ...res.data, pool } };
};

/**
 * GET /v1/book-ranking/waiting: the desk's "To do" list. Finished books that have no place in
 * the ranking yet (newly finished, or queued in the desk), newest finish first, with what the
 * list shows. Reads only the ranked ids of the saved ranking, not its history, so it is cheap
 * enough for the nav badge on every desk page.
 */
export const waiting: Handler = async (ctx) => {
  const [res, library] = await Promise.all([
    ctx.db.from("book_rankings").select("ranked:state->ranked").eq("owner_id", ctx.ownerId).maybeSingle(),
    loadLibrary(ctx),
  ]);
  if (res.error) throw fromPgError(res.error);
  const pool = poolOf(library);
  const ranked = res.data ? idList(res.data.ranked) : null;
  const placed = new Set(ranked ?? []);
  const ids = ranked === null ? [] : pool.filter((id) => !placed.has(id));
  const books = new Map<string, WaitingBook>();
  // 200 ids at a time: the ids go in the request URL, which has a length limit.
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await ctx.db.from("books_with_latest_session")
      .select("id, title, authors, cover_url, finished_on, finished_precision").eq("owner_id", ctx.ownerId).in("id", ids.slice(i, i + 200));
    if (error) throw fromPgError(error);
    for (const b of (data ?? []) as WaitingBook[]) books.set(b.id, { ...b, authors: b.authors ?? [] });
  }
  const todo = rankTodo(ranked, pool, books);
  return { status: 200, body: { ...todo, waiting: todo.waiting.map((b) => ({ ...b, rank_link: appLink(`/desk/rank?book=${b.id}`) })) } };
};

/**
 * PUT /v1/book-ranking { state, version? }: save the ranking. With a version, the save only
 * applies if nobody saved since (409 otherwise, with the current row so the desk can reload).
 * Without a version it creates the row (or overwrites it, for "Start over").
 */
export const put: Handler = async (ctx, _p, body) => {
  const { ids, startedAt, completedAt } = checkRankingState(body.state);
  const version = optVersion(body.version);
  // The saved ranking's book ids (not its history, which can be large) and applied scores.
  const prev = await ctx.db.from("book_rankings")
    .select("version, scoring, prev_ranked:state->ranked, prev_pending:state->pending, prev_current:state->current->>id")
    .eq("owner_id", ctx.ownerId).maybeSingle();
  if (prev.error) throw fromPgError(prev.error);
  const conflict = async (): Promise<never> => {
    const current = await ctx.db.from("book_rankings").select(COLUMNS).eq("owner_id", ctx.ownerId).maybeSingle();
    throw new ApiError(409, "version_conflict", "Your ranking was changed on another device", { current: current.data ?? null });
  };
  // A save from an older version is a conflict, whatever it holds: the desk reloads on 409.
  if (version !== undefined && prev.data && prev.data.version !== version) await conflict();
  const library = await loadLibrary(ctx);
  if (ids.some((id) => !library.has(id))) throw new ApiError(422, "validation_failed", "The ranking names books that are not in your library");
  if (prev.data) {
    const before = [...idList(prev.data.prev_ranked), ...idList(prev.data.prev_pending), ...idList([prev.data.prev_current])];
    const dropped = droppedFinished(before, ids, library);
    if (dropped.length) {
      throw new ApiError(422, "ranking_drops_books",
        `Not saved: this would take ${dropped.length} finished ${dropped.length === 1 ? "book" : "books"} out of your ranking. Your book list on this device is out of date; reload and try again.`,
        { books: dropped });
    }
  }
  const fields: Record<string, unknown> = { state: body.state, started_at: startedAt ?? new Date().toISOString(), completed_at: completedAt };

  // Once scores are applied, a book that newly lands in the ranking gets its score from where it
  // landed, as soon as it is placed, even while other new books still wait their turn (they are
  // not in `ranked` yet, so they don't affect its neighbours). Mark it as known in the same save,
  // then write its score after.
  let scoring: Scoring | null = parseScoring(prev.data?.scoring);
  const { ranked } = rankedOf(body.state);
  if (scoring && ranked.some((id) => !scoring!.known.includes(id))) {
    fields.scoring = { ...scoring, known: [...new Set([...scoring.known, ...ranked])] };
  } else scoring = null;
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
  if (!res.data) await conflict();
  return finish(res.data);
};
