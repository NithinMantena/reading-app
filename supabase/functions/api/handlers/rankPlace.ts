// Placing a newly finished book in "Rank my books" by questions ("Did you get more out of X
// than Y?") for API clients. The MCP server no longer offers it: the owner ranks finished books
// in the desk, where they wait on the To-do list (GET /v1/book-ranking/waiting).
//
// POST /v1/book-ranking/place { book_id, answers?: [{ than, answer }] }
//
// Stateless: every call replays the owner's answers so far from the saved ranking, using the
// same binary insertion as the desk. While the book's place is still open it returns the next
// question; once it is settled it saves the ranking (through ranking.put, so the version check
// and the score-from-position step apply) and returns the rank and the score. Nothing is saved
// until the place is known, and a question that no longer matches the saved ranking is refused.
// Private like the ranking: never read by the public site, the public API or the visitor Ask.
import type { Handler } from "../index.ts";
import { ApiError } from "../../_shared/http.ts";
import { fromPgError } from "../../_shared/db.ts";
import { bad, isUuid } from "../../_shared/validate.ts";
import { choose, currentPair, parseRankState, skip, type RankState } from "../../_shared/ranking.ts";
import { put } from "./ranking.ts";

export type Answer = "better" | "worse" | "too_close";
const ANSWERS: Answer[] = ["better", "worse", "too_close"];
const MAX_ANSWERS = 40;

interface BookRow { id: string; title: string; authors: string[] | null; library_status: string; archived_at: string | null }

function parseAnswers(raw: unknown): { than: string; answer: Answer }[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_ANSWERS) bad("answers", `must be a list of at most ${MAX_ANSWERS} answers`);
  return raw.map((a, i) => {
    const r = (a ?? {}) as Record<string, unknown>;
    if (typeof r.than !== "string" || !isUuid(r.than)) bad(`answers[${i}].than`, "must be the id of the book it was compared with");
    if (!ANSWERS.includes(r.answer as Answer)) bad(`answers[${i}].answer`, `must be one of ${ANSWERS.join(", ")}`);
    return { than: r.than as string, answer: r.answer as Answer };
  });
}

const log2ceil = (k: number) => (k <= 1 ? 0 : Math.ceil(Math.log2(k)));

/**
 * Put `book` up for placing in a saved ranking. Returns the state to replay from, or an error
 * code when the ranking cannot take it now. Pure, for tests.
 */
export function startPlacing(s: RankState, book: string): { state: RankState } | { already: number } | { waiting: number } {
  const at = s.ranked.indexOf(book);
  if (at >= 0) return { already: at };
  const others = s.pending.filter((id) => id !== book).length + (s.current && s.current.id !== book ? 1 : 0);
  if (others) return { waiting: others };
  const queued = s.pending.includes(book) || s.current?.id === book;
  // A book joining a finished ranking starts a fresh round (as the desk does): fine-tuning
  // moves in the history would shift its search range if undone mid-placement. A book the
  // desk had already queued keeps the history, less any half-done steps for that book.
  const history = queued ? s.history.filter((h) => h.kind === "move" || h.before.id !== book || h.placedAt !== undefined) : [];
  if (!s.ranked.length) return { state: { ...s, ranked: [book], pending: [], current: null, history, completed_at: s.completed_at ?? s.updated_at } };
  return { state: { ...s, pending: [], current: { id: book, lo: 0, hi: s.ranked.length, skipped: [] }, history, completed_at: null } };
}

async function titles(ctx: Parameters<Handler>[0], ids: string[]): Promise<Map<string, BookRow>> {
  const out = new Map<string, BookRow>();
  if (!ids.length) return out;
  const { data, error } = await ctx.db.from("books").select("id, title, authors, library_status, archived_at").eq("owner_id", ctx.ownerId).in("id", ids);
  if (error) throw fromPgError(error);
  for (const b of (data ?? []) as BookRow[]) out.set(b.id, b);
  return out;
}

const brief = (b: BookRow | undefined) => (b ? { id: b.id, title: b.title, authors: b.authors ?? [] } : null);

export const place: Handler = async (ctx, _p, body, url, req) => {
  const bookId = body.book_id;
  if (typeof bookId !== "string" || !isUuid(bookId)) bad("book_id", "must be a book id");
  const answers = parseAnswers(body.answers);

  const row = await ctx.db.from("book_rankings").select("state, version").eq("owner_id", ctx.ownerId).maybeSingle();
  if (row.error) throw fromPgError(row.error);
  const saved = row.data ? parseRankState(row.data.state) : null;
  if (!saved) throw new ApiError(422, "ranking_not_started", "Rank your finished books in the desk first (Rank my books); then new books can be placed by questions.");

  const book = (await titles(ctx, [bookId])).get(bookId);
  if (!book) throw new ApiError(404, "not_found", "Book not found");
  if (book.library_status !== "finished" || book.archived_at) throw new ApiError(422, "not_finished", "Only a finished book can be ranked. Mark it finished first (reading_finish_book).");

  const start = startPlacing(saved, bookId);
  if ("already" in start) {
    return { status: 200, body: { status: "already_ranked", book: brief(book), rank: start.already + 1, of: saved.ranked.length, note: "This book already has a place in the ranking. The owner can move it in Rank my books in the desk." } };
  }
  if ("waiting" in start) {
    throw new ApiError(422, "ranking_incomplete", `${start.waiting} other book(s) are still waiting to be placed in Rank my books in the desk. Finish those there first.`, { waiting: start.waiting });
  }

  let s = start.state;
  const now = new Date().toISOString();
  for (const [i, a] of answers.entries()) {
    const pair = currentPair(s);
    if (!pair || pair.opponent !== a.than) {
      throw new ApiError(409, "ranking_changed", `Answer ${i + 1} no longer matches the ranking (it was changed, or the answers are out of order). Call again with no answers to start the questions over.`);
    }
    s = a.answer === "too_close" ? skip(s, now) : choose(s, a.answer === "better" ? pair.book : pair.opponent, now);
  }

  if (s.current) {
    const pair = currentPair(s)!;
    const than = (await titles(ctx, [pair.opponent])).get(pair.opponent);
    return {
      status: 200,
      body: {
        status: "question",
        book: brief(book),
        than: brief(than) ?? { id: pair.opponent, title: "another book", authors: [] },
        question: `Did you get more out of "${book.title}" than "${than?.title ?? "another book"}"?`,
        answers: { better: `"${book.title}" was better`, worse: `"${than?.title ?? "the other book"}" was better`, too_close: "Too close to call" },
        asked: answers.length,
        left: Math.max(1, log2ceil(s.current.hi - s.current.lo + 1)),
      },
    };
  }

  // Placed: save through the normal ranking save (version check, then score from position).
  const saveRes = await put(ctx, {}, { state: s, version: row.data!.version }, url, req);
  const savedBody = saveRes.body as { scored?: { id: string; score: number }[]; version?: number };
  const rank = s.ranked.indexOf(bookId);
  const near = await titles(ctx, [s.ranked[rank - 1], s.ranked[rank + 1]].filter(Boolean) as string[]);
  const score = savedBody.scored?.find((x) => x.id === bookId)?.score ?? null;
  return {
    status: 200,
    body: {
      status: "placed",
      book: brief(book),
      rank: rank + 1,
      of: s.ranked.length,
      score,
      above: brief(near.get(s.ranked[rank - 1])),
      below: brief(near.get(s.ranked[rank + 1])),
      version: savedBody.version ?? null,
      note: score === null ? "Placed in the ranking. Scores from the ranking have not been applied yet, so the rating was not changed." : `Placed, and rated ${score} out of 10 from where it landed.`,
    },
  };
};
