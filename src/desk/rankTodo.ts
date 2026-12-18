// The "To rank" tasks: finished books that have no place in "Rank my books" yet. Nothing is
// stored for them: a task is a finished, not archived book missing from the saved ranking, so
// it disappears by itself once the book is placed, archived or no longer finished. Read from
// GET /v1/book-ranking/waiting (cheap: no ranking history), shared by the Today card and the
// nav badge through one cache key.
import { api, ApiClientError, type RankTodoResponse } from "../lib/api";
import { getCached, revalidate, setCached, useQuery } from "../lib/cache";
import { queries } from "../lib/queries";
import type { Book, Paged } from "../lib/types";
import { focusBook, parseRankState, rankTodo, todoCount, type RankState, type RankTodo, type WaitingBook } from "./ranking";

export { todoCount };
export type { RankTodo, WaitingBook };

/** Starts with "books:" so every change to the book list (invalidate("books")) refreshes it too. */
export const RANK_TODO_KEY = "books:to-rank";

/** Finished, not archived: the books being ranked. */
export function rankPool(books: Book[]): string[] {
  return books.filter((b) => b.library_status === "finished" && !b.archived_at).map((b) => b.id);
}

const waitingOf = (b: Book): WaitingBook => ({
  id: b.id, title: b.title, authors: b.authors ?? [], cover_url: b.cover_url, finished_on: b.finished_on ?? null, finished_precision: b.finished_precision ?? null,
});

/** The to-do list from the full ranking and the book list (for a server without /book-ranking/waiting). */
export function todoFromRanking(row: { state: unknown; pool?: string[] }, books: Book[]): RankTodo {
  const state = row.state ? parseRankState(row.state) : null;
  const ranked = state ? state.ranked : row.state ? [] : null;
  return rankTodo(ranked, row.pool ?? rankPool(books), new Map(books.map((b) => [b.id, waitingOf(b)])));
}

export async function fetchRankTodo(): Promise<RankTodoResponse> {
  try {
    return await api.ranking.waiting();
  } catch (e) {
    // The desk can go live a few minutes before the API that serves the list: work it out here.
    if (!(e instanceof ApiClientError && e.status === 404)) throw e;
    const [row, books] = await Promise.all([api.ranking.get(), revalidate<Paged<Book>>(queries.books.key, queries.books.fetch)]);
    return todoFromRanking(row, books.items);
  }
}

export function useRankTodo() {
  return useQuery<RankTodoResponse>(RANK_TODO_KEY, fetchRankTodo);
}

/**
 * Books that just got their place on this device leave the cached list at once, so the badge
 * and the Today card don't wait for the server. Returns true when the list changed.
 */
export function markRanked(ranked: string[]): boolean {
  const t = getCached<RankTodoResponse>(RANK_TODO_KEY);
  if (!t?.started) return false;
  const placed = new Set(ranked);
  const waiting = t.waiting.filter((b) => !placed.has(b.id));
  if (waiting.length === t.waiting.length) return false;
  setCached<RankTodoResponse>(RANK_TODO_KEY, { ...t, waiting, ranked: t.ranked + t.waiting.length - waiting.length });
  return true;
}

/** "Rank it" link for one book. */
export const rankItPath = (id: string) => `/desk/rank?book=${encodeURIComponent(id)}`;

export type FocusResult =
  /** Not ready to decide: the ranking or the pool is still loading, or the book is about to join. */
  | { kind: "wait" }
  /** Save this state: the book is now the one being placed. */
  | { kind: "focus"; state: RankState }
  /** The book is already the one being placed. */
  | { kind: "current" }
  /** The book already has its place (1-based rank). */
  | { kind: "ranked"; rank: number; of: number }
  /** Not a finished, current book (not finished yet, archived or deleted): nothing to rank. */
  | { kind: "not_rankable" }
  /** The ranking has not been started; the page shows how to start it. */
  | { kind: "not_started" };

/**
 * What "Rank it" (/desk/rank?book=<id>) should do with the saved ranking. Run it only after
 * the page has brought the ranking in line with the pool: a newly finished book joins the
 * line first, then moves to the front.
 */
export function focusFor(state: RankState | null, pool: string[] | null, id: string, now: string): FocusResult {
  if (!pool) return { kind: "wait" };
  if (!state) return { kind: "not_started" };
  if (!pool.includes(id)) return { kind: "not_rankable" };
  const at = state.ranked.indexOf(id);
  if (at >= 0) return { kind: "ranked", rank: at + 1, of: state.ranked.length };
  if (state.current?.id === id) return { kind: "current" };
  if (!state.pending.includes(id)) return { kind: "wait" };
  return { kind: "focus", state: focusBook(state, id, now) };
}
