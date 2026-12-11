// Scores from "Rank my books": turn the owner's forced ranking into ratings on his 5 to 10
// scale (see _shared/rankScores.ts). Private, like the ranking itself: never read by the
// public site, the public API or the visitor Ask.
//
// GET  /v1/book-ranking/scores        the proposal: score per ranked book, his current and
//                                      original rating, and the biggest disagreements.
// POST /v1/book-ranking/scores/apply  (admin) write the scores as his ratings, after saving
//                                      each rating it replaces in rating_snapshots.
import type { Ctx } from "../../_shared/auth.ts";
import type { Handler } from "../index.ts";
import { ApiError } from "../../_shared/http.ts";
import { fromPgError } from "../../_shared/db.ts";
import { bad, optVersion } from "../../_shared/validate.ts";
import { consistencyReport } from "../../_shared/rankConsistency.ts";
import {
  checkCounts, countsFromShares, DEFAULT_SHARES, meanScore, SCORE_TIERS, scoreForNewBook, scoresFromCounts, sharesFromCounts, TIER_MEANING,
} from "../../_shared/rankScores.ts";

export interface Scoring {
  applied_at: string;
  counts: number[];
  shares: number[];
  /** Books that already have a score from the ranking; any other book placed later gets one. */
  known: string[];
}

interface BookRow {
  id: string;
  title: string;
  library_status: string;
  session_id: string | null;
  rating: number | null;
}

export function parseScoring(v: unknown): Scoring | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (typeof s.applied_at !== "string" || !Array.isArray(s.counts) || !Array.isArray(s.shares)) return null;
  return { applied_at: s.applied_at, counts: s.counts as number[], shares: s.shares as number[], known: Array.isArray(s.known) ? (s.known as string[]) : [] };
}

export function rankedOf(state: unknown): { ranked: string[]; complete: boolean } {
  const s = (state ?? {}) as Record<string, unknown>;
  const ranked = Array.isArray(s.ranked) ? (s.ranked as string[]) : [];
  const pending = Array.isArray(s.pending) ? s.pending : [];
  return { ranked, complete: pending.length === 0 && (s.current === null || s.current === undefined) };
}

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

async function loadBooks(ctx: Ctx, ids: string[]): Promise<Map<string, BookRow>> {
  const out = new Map<string, BookRow>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await ctx.db.from("books_with_latest_session")
      .select("id, title, library_status, session_id, rating").eq("owner_id", ctx.ownerId).in("id", ids.slice(i, i + 200));
    if (error) throw fromPgError(error);
    for (const b of data ?? []) out.set(b.id, { ...b, rating: num(b.rating) });
  }
  return out;
}

/** His rating before the ranking first changed it, per book (only books that were changed). */
async function originalRatings(ctx: Ctx): Promise<Map<string, number | null>> {
  const { data, error } = await ctx.db.from("rating_snapshots").select("book_id, old_rating, created_at")
    .eq("owner_id", ctx.ownerId).order("created_at", { ascending: true }).limit(5000);
  if (error) throw fromPgError(error);
  const out = new Map<string, number | null>();
  for (const r of data ?? []) if (!out.has(r.book_id)) out.set(r.book_id, num(r.old_rating));
  return out;
}

async function loadRanking(ctx: Ctx) {
  const res = await ctx.db.from("book_rankings").select("state, version, scoring").eq("owner_id", ctx.ownerId).maybeSingle();
  if (res.error) throw fromPgError(res.error);
  return res.data as { state: unknown; version: number; scoring: unknown } | null;
}

export interface ProposalBook {
  id: string; title: string; rank: number; rating: number | null; original_rating: number | null; proposed: number; change: number | null;
}

/** Build the proposal from a ranking, its books and counts. Pure, so it is unit tested. */
export function buildProposal(ranked: string[], books: Map<string, BookRow>, originals: Map<string, number | null>, counts: number[]) {
  const scores = scoresFromCounts(ranked, counts);
  // Compare against the rating he gave before the ranking touched it, where there is one.
  const before = (id: string) => (originals.has(id) ? originals.get(id)! : books.get(id)?.rating ?? null);
  const list: ProposalBook[] = ranked.map((id, i) => {
    const rating = books.get(id)?.rating ?? null;
    const proposed = scores.get(id)!;
    return { id, title: books.get(id)?.title ?? "Unknown book", rank: i + 1, rating, original_rating: before(id), proposed, change: rating === null ? null : proposed - rating };
  });
  const report = consistencyReport(ranked, new Map(ranked.map((id) => [id, before(id)])));
  const byId = new Map(list.map((b) => [b.id, b]));
  const discrepancies = report.outOfLine.slice(0, 10).map((c) => ({
    id: c.id, title: byId.get(c.id)!.title, rank: c.rank, original_rating: c.rating, proposed: byId.get(c.id)!.proposed, reason: c.reason,
  }));
  return {
    n: ranked.length,
    tiers: SCORE_TIERS.map((score, k) => ({ score, count: counts[k], meaning: TIER_MEANING[score] ?? null })),
    mean: meanScore(counts),
    agreement: report.agreement,
    rho: report.rho,
    books: list,
    discrepancies,
    changes: list.filter((b) => b.rating !== b.proposed).length,
  };
}

/** GET /v1/book-ranking/scores */
export const get: Handler = async (ctx) => {
  const row = await loadRanking(ctx);
  if (!row) return { status: 200, body: { ranking_version: null, complete: false, scoring: null, proposal: null } };
  const { ranked, complete } = rankedOf(row.state);
  const scoring = parseScoring(row.scoring);
  const counts = scoring && !checkCounts(scoring.counts, ranked.length) ? scoring.counts : countsFromShares(ranked.length, scoring?.shares ?? DEFAULT_SHARES);
  const [books, originals] = await Promise.all([loadBooks(ctx, ranked), originalRatings(ctx)]);
  return {
    status: 200,
    body: {
      ranking_version: row.version, complete,
      scoring: scoring ? { applied_at: scoring.applied_at, counts: scoring.counts, shares: scoring.shares } : null,
      default_shares: DEFAULT_SHARES,
      proposal: buildProposal(ranked, books, originals, counts),
    },
  };
};

/** Write one book's new rating, saving the old one first. */
async function writeScore(ctx: Ctx, book: BookRow, score: number, reason: "rank_scores" | "rank_new_book", batchId: string) {
  const snap = await ctx.db.from("rating_snapshots").insert({
    owner_id: ctx.ownerId, book_id: book.id, session_id: book.session_id, old_rating: book.rating, new_rating: score, reason, batch_id: batchId,
  });
  if (snap.error) throw fromPgError(snap.error);
  if (book.session_id) {
    const r = await ctx.db.from("reading_sessions").update({ rating: score }).eq("owner_id", ctx.ownerId).eq("id", book.session_id);
    if (r.error) throw fromPgError(r.error);
  } else {
    const r = await ctx.db.from("reading_sessions").insert({ owner_id: ctx.ownerId, book_id: book.id, status: "finished", rating: score });
    if (r.error) throw fromPgError(r.error);
  }
}

/** POST /v1/book-ranking/scores/apply { counts, ranking_version } */
export const apply: Handler = async (ctx, _p, body) => {
  const version = optVersion(body.ranking_version);
  if (version === undefined) bad("ranking_version", "is required");
  const row = await loadRanking(ctx);
  if (!row) throw new ApiError(422, "no_ranking", "Rank your books before applying scores");
  if (row.version !== version) throw new ApiError(409, "version_conflict", "Your ranking changed since this preview; reload and check the scores again", { current: row.version });
  const { ranked, complete } = rankedOf(row.state);
  if (!complete) throw new ApiError(422, "ranking_incomplete", "Finish placing every book before applying scores");
  const problem = checkCounts(body.counts, ranked.length);
  if (problem) bad("counts", problem);
  const counts = body.counts as number[];
  const scores = scoresFromCounts(ranked, counts);
  const books = await loadBooks(ctx, ranked);
  const batchId = crypto.randomUUID();
  let changed = 0;
  for (const id of ranked) {
    const book = books.get(id);
    const score = scores.get(id)!;
    if (!book || book.rating === score) continue;
    await writeScore(ctx, book, score, "rank_scores", batchId);
    changed++;
  }
  const scoring: Scoring = { applied_at: new Date().toISOString(), counts, shares: sharesFromCounts(counts), known: ranked };
  const res = await ctx.db.from("book_rankings").update({ scoring }).eq("owner_id", ctx.ownerId);
  if (res.error) throw fromPgError(res.error);
  return { status: 200, body: { changed, applied_at: scoring.applied_at, batch_id: batchId } };
};

/**
 * After a ranking save, once scores are applied: give each newly placed book the score of
 * where it landed (kept between its neighbours), saving its old rating first. Only runs when
 * every book is placed. Returns the books it scored.
 */
export async function scoreNewlyPlaced(ctx: Ctx, ranked: string[], scoring: Scoring): Promise<{ id: string; score: number }[]> {
  const known = new Set(scoring.known);
  const fresh = ranked.filter((id) => !known.has(id));
  if (!fresh.length) return [];
  const books = await loadBooks(ctx, ranked);
  const ratings = new Map<string, number | null>(ranked.map((id) => [id, books.get(id)?.rating ?? null]));
  for (const id of fresh) ratings.set(id, null); // ignore whatever rating the new book came with
  const batchId = crypto.randomUUID();
  const out: { id: string; score: number }[] = [];
  for (const id of ranked) {
    if (known.has(id)) continue;
    const score = scoreForNewBook(ranked, ranked.indexOf(id), ratings, scoring.shares);
    ratings.set(id, score);
    const book = books.get(id);
    if (book && book.rating !== score) await writeScore(ctx, book, score, "rank_new_book", batchId);
    out.push({ id, score });
  }
  return out;
}
