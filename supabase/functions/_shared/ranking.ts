// Shared by the desk (src/desk/ranking.ts re-exports it) and the API, which places a newly
// finished book by replaying the owner's answers (handlers/rankPlace.ts).
// "Rank my books": a resumable head-to-head ranking built by binary insertion.
//
// Books are placed one at a time into an ordered list (best first). Placing a book is a
// binary search: it is compared with the book in the middle of the part of the list it
// could still belong to, and each answer halves that part, so a book joining a list of k
// books takes about log2(k + 1) choices and the whole ranking about n·log2(n) − 1.4n.
//
// Pure functions over a plain JSON state, so the desk can save it after every choice and
// resume it anywhere. Every change records one history step, and undo reverses the steps
// last-in-first-out, which keeps the stored indices valid.

export interface Placing {
  /** The book being placed. */
  id: string;
  /** It belongs somewhere in ranked[lo..hi): before ranked[lo] at the earliest, before ranked[hi] at the latest. */
  lo: number;
  hi: number;
  /** Opponents skipped while placing this book; another book in range is offered instead. */
  skipped: string[];
}

export type RankStep =
  | { kind: "pick"; before: Placing; winner: string; loser: string; placedAt?: number; at: string }
  | { kind: "skip"; before: Placing; placedAt?: number; at: string }
  | { kind: "move"; from: number; to: number; at: string };

export interface RankState {
  v: 1;
  /** Book ids, best first. */
  ranked: string[];
  /** Books still waiting to be placed, in the order they will come up. */
  pending: string[];
  /** The book being placed right now. */
  current: Placing | null;
  /** Undo history, oldest first (capped). */
  history: RankStep[];
  /** Head-to-head choices made (skips not counted). */
  choices: number;
  started_at: string;
  updated_at: string;
  completed_at: string | null;
}

export const HISTORY_CAP = 2000;

export type Rng = () => number;

function shuffled<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function clone(s: RankState): RankState {
  return {
    ...s,
    ranked: [...s.ranked],
    pending: [...s.pending],
    current: s.current ? { ...s.current, skipped: [...s.current.skipped] } : null,
    history: [...s.history],
  };
}

function pushStep(s: RankState, step: RankStep) {
  s.history.push(step);
  if (s.history.length > HISTORY_CAP) s.history.splice(0, s.history.length - HISTORY_CAP);
}

/** Take the next waiting book. The very first book has nothing to beat, so it is placed free. */
function advance(s: RankState, now: string) {
  while (!s.current && s.pending.length) {
    const id = s.pending.shift()!;
    if (s.ranked.length === 0) s.ranked.push(id);
    else s.current = { id, lo: 0, hi: s.ranked.length, skipped: [] };
  }
  if (!s.current && !s.pending.length) s.completed_at = s.completed_at ?? now;
  else s.completed_at = null;
}

/** A fresh ranking of these books, in a random order so the order of entry cannot bias it. */
export function newRanking(ids: string[], now: string, rng: Rng = Math.random): RankState {
  const s: RankState = {
    v: 1, ranked: [], pending: shuffled([...new Set(ids)], rng), current: null, history: [], choices: 0,
    started_at: now, updated_at: now, completed_at: null,
  };
  advance(s, now);
  return s;
}

export function isComplete(s: RankState): boolean {
  return !s.current && s.pending.length === 0;
}

/** Index in `ranked` of the book to compare against: the middle of the range, skipping skipped books. */
export function opponentIndex(s: RankState): number {
  const p = s.current;
  if (!p || p.hi <= p.lo) return -1;
  const mid = Math.floor((p.lo + p.hi) / 2);
  const skipped = new Set(p.skipped);
  for (let d = 0; d <= p.hi - p.lo; d++) {
    for (const i of d === 0 ? [mid] : [mid - d, mid + d]) {
      if (i >= p.lo && i < p.hi && !skipped.has(s.ranked[i])) return i;
    }
  }
  return -1;
}

export interface Pair {
  /** The book being placed. */
  book: string;
  /** The ranked book it is compared with. */
  opponent: string;
  /** Which book shows on the left (randomised but stable for this pair). */
  left: string;
  right: string;
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function currentPair(s: RankState): Pair | null {
  const i = opponentIndex(s);
  if (!s.current || i < 0) return null;
  const book = s.current.id;
  const opponent = s.ranked[i];
  // Alternate sides by a hash of the pair so neither the new book nor the ranked one sits
  // on the same side every time, and a reload shows the same layout.
  const bookLeft = hash(`${book}|${opponent}|${s.choices}`) % 2 === 0;
  return { book, opponent, left: bookLeft ? book : opponent, right: bookLeft ? opponent : book };
}

function place(s: RankState, at: number, now: string): number {
  const id = s.current!.id;
  s.ranked.splice(at, 0, id);
  s.current = null;
  advance(s, now);
  return at;
}

/**
 * Place the current book once its spot is known: the range has closed, or every book left in
 * it was skipped (too close to call), in which case it goes in the middle of that range.
 */
function settle(s: RankState, step: { placedAt?: number }, now: string) {
  const p = s.current!;
  if (p.lo >= p.hi) step.placedAt = place(s, p.lo, now);
  else if (opponentIndex(s) < 0) step.placedAt = place(s, Math.ceil((p.lo + p.hi) / 2), now);
}

/** Record that `winner` (one of the current pair) was the better book. */
export function choose(state: RankState, winner: string, now: string): RankState {
  const pair = currentPair(state);
  if (!pair || (winner !== pair.book && winner !== pair.opponent)) return state;
  const s = clone(state);
  const p = s.current!;
  const before: Placing = { ...p, skipped: [...p.skipped] };
  const i = opponentIndex(s);
  if (winner === pair.book) p.hi = i;
  else p.lo = i + 1;
  const step: RankStep = { kind: "pick", before, winner, loser: winner === pair.book ? pair.opponent : pair.book, at: now };
  settle(s, step, now);
  s.choices += 1;
  s.updated_at = now;
  pushStep(s, step);
  return s;
}

/**
 * "Skip this pair": offer a different book from the same range instead. When every book in
 * the range has been skipped, the two are too close to call, so the book is placed in the
 * middle of that range, next to the books it couldn't be separated from.
 */
export function skip(state: RankState, now: string): RankState {
  const pair = currentPair(state);
  if (!pair) return state;
  const s = clone(state);
  const p = s.current!;
  const before: Placing = { ...p, skipped: [...p.skipped] };
  p.skipped.push(pair.opponent);
  const step: RankStep = { kind: "skip", before, at: now };
  settle(s, step, now);
  s.updated_at = now;
  pushStep(s, step);
  return s;
}

export function canUndo(s: RankState): boolean {
  return s.history.length > 0;
}

/** Reverse the last step (a choice, a skip or a move). */
export function undo(state: RankState, now: string): RankState {
  if (!state.history.length) return state;
  const s = clone(state);
  const step = s.history.pop()!;
  if (step.kind === "move") {
    const [id] = s.ranked.splice(step.to, 1);
    s.ranked.splice(step.from, 0, id);
  } else {
    if (step.placedAt !== undefined) {
      s.ranked.splice(step.placedAt, 1);
      // Placing the book moved the next waiting book into `current`; put it back in line.
      if (s.current) s.pending.unshift(s.current.id);
    }
    s.current = { ...step.before, skipped: [...step.before.skipped] };
    if (step.kind === "pick") s.choices = Math.max(0, s.choices - 1);
    s.completed_at = null;
  }
  s.updated_at = now;
  return s;
}

/** Fine-tuning after the ranking is complete: move the book at `from` to position `to`. */
export function move(state: RankState, from: number, to: number, now: string): RankState {
  if (!isComplete(state)) return state;
  const n = state.ranked.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return state;
  const s = clone(state);
  const [id] = s.ranked.splice(from, 1);
  s.ranked.splice(to, 0, id);
  s.updated_at = now;
  pushStep(s, { kind: "move", from, to, at: now });
  return s;
}

/**
 * Bring the ranking in line with the books that are finished now. Newly finished books join
 * the queue (only they get compared); books no longer finished, archived or deleted leave.
 * Removing a ranked book shifts positions, so in that case the undo history is cleared and
 * the book being placed starts its search again. Returns the same object when nothing changed.
 */
export function syncPool(state: RankState, pool: string[], now: string, rng: Rng = Math.random): RankState {
  const want = new Set(pool);
  const have = new Set([...state.ranked, ...state.pending, ...(state.current ? [state.current.id] : [])]);
  const added = pool.filter((id) => !have.has(id));
  const gone = [...have].filter((id) => !want.has(id));
  if (!added.length && !gone.length) return state;
  const s = clone(state);
  if (gone.length) {
    const g = new Set(gone);
    const rankedBefore = s.ranked.length;
    s.ranked = s.ranked.filter((id) => !g.has(id));
    s.pending = s.pending.filter((id) => !g.has(id));
    if (s.current && g.has(s.current.id)) s.current = null;
    if (s.ranked.length !== rankedBefore) {
      s.history = [];
      if (s.current) s.current = { id: s.current.id, lo: 0, hi: s.ranked.length, skipped: [] };
    } else if (s.current) {
      s.current.skipped = s.current.skipped.filter((id) => !g.has(id));
    }
  }
  if (added.length) {
    // A finished ranking may hold fine-tuning moves; undoing one while a new book is being
    // placed would shift its search range, so a new round starts with a clean history.
    if (isComplete(state)) s.history = [];
    s.pending.push(...shuffled([...new Set(added)], rng));
  }
  advance(s, now);
  s.updated_at = now;
  return s;
}

/** Books whose place is settled (the ranked list). */
export function placedCount(s: RankState): number {
  return s.ranked.length;
}

export function totalBooks(s: RankState): number {
  return s.ranked.length + s.pending.length + (s.current ? 1 : 0);
}

const log2ceil = (k: number) => (k <= 1 ? 0 : Math.ceil(Math.log2(k)));

/** Estimated choices still to make: the rest of this book's search plus a full search for each waiting book. */
export function estimateLeft(s: RankState): number {
  let left = 0;
  let size = s.ranked.length;
  if (s.current) {
    left += log2ceil(s.current.hi - s.current.lo + 1);
    size += 1;
  }
  for (let i = 0; i < s.pending.length; i++) {
    left += size === 0 ? 0 : log2ceil(size + 1);
    size += 1;
  }
  return left;
}

/** Estimated total for ranking n books from scratch. */
export function estimateTotal(n: number): number {
  let t = 0;
  for (let size = 1; size < n; size++) t += log2ceil(size + 1);
  return t;
}

/** Fraction done, 0..1, from choices made and the estimate still to go. */
export function progress(s: RankState): number {
  if (isComplete(s)) return 1;
  const left = estimateLeft(s);
  return s.choices + left === 0 ? 0 : s.choices / (s.choices + left);
}

const isStr = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 100;
const isIdx = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;

function parsePlacing(raw: unknown): Placing | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (!isStr(p.id) || !isIdx(p.lo) || !isIdx(p.hi) || p.lo > p.hi) return null;
  const skipped = Array.isArray(p.skipped) ? p.skipped.filter(isStr) : [];
  return { id: p.id, lo: p.lo, hi: p.hi, skipped };
}

/** Read a stored state, or null when it is missing or not one this version understands. */
export function parseRankState(raw: unknown): RankState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !Array.isArray(r.ranked) || !Array.isArray(r.pending)) return null;
  const ranked = r.ranked.filter(isStr);
  const pending = r.pending.filter(isStr);
  const current = r.current == null ? null : parsePlacing(r.current);
  if (r.current != null && !current) return null;
  if (current && current.hi > ranked.length) return null;
  const all = [...ranked, ...pending, ...(current ? [current.id] : [])];
  if (new Set(all).size !== all.length) return null;
  const history: RankStep[] = [];
  for (const h of Array.isArray(r.history) ? r.history : []) {
    const step = h as Record<string, unknown>;
    const at = typeof step.at === "string" ? step.at : "";
    if (step.kind === "move" && isIdx(step.from) && isIdx(step.to)) history.push({ kind: "move", from: step.from, to: step.to, at });
    else if (step.kind === "pick" || step.kind === "skip") {
      const before = parsePlacing(step.before);
      if (!before) continue;
      const placedAt = isIdx(step.placedAt) ? step.placedAt : undefined;
      if (step.kind === "pick" && isStr(step.winner) && isStr(step.loser)) history.push({ kind: "pick", before, winner: step.winner, loser: step.loser, placedAt, at });
      else if (step.kind === "skip") history.push({ kind: "skip", before, placedAt, at });
    }
  }
  const str = (x: unknown, d: string) => (typeof x === "string" ? x : d);
  return {
    v: 1, ranked, pending, current, history: history.slice(-HISTORY_CAP),
    choices: isIdx(r.choices) ? r.choices : 0,
    started_at: str(r.started_at, ""), updated_at: str(r.updated_at, ""),
    completed_at: typeof r.completed_at === "string" ? r.completed_at : null,
  };
}

/**
 * "Rank it" from the desk's to-do list: make `id` the book being placed now. A book waiting in
 * line moves to the front. The book that was being placed goes back to the head of the line
 * and starts its search again; its half-done steps leave the undo history, since undoing them
 * would put it back in place of this one. Returns the same object when there is nothing to do
 * (the book is already being placed, already ranked, or not in the ranking at all).
 */
export function focusBook(state: RankState, id: string, now: string): RankState {
  if (state.current?.id === id) return state;
  const at = state.pending.indexOf(id);
  if (at < 0) return state;
  const s = clone(state);
  s.pending.splice(at, 1);
  if (s.current) {
    const prev = s.current.id;
    while (s.history.length) {
      const h = s.history[s.history.length - 1];
      if (h.kind === "move" || h.before.id !== prev || h.placedAt !== undefined) break;
      s.history.pop();
      if (h.kind === "pick") s.choices = Math.max(0, s.choices - 1);
    }
    s.pending.unshift(prev);
    s.current = null;
  }
  s.pending.unshift(id);
  advance(s, now);
  s.updated_at = now;
  return s;
}

// ---- Books waiting to be ranked: the desk's "To do" list and the nav badge. ----

export interface WaitingBook {
  id: string;
  title: string;
  authors: string[];
  cover_url: string | null;
  finished_on: string | null;
  finished_precision?: string | null;
}

/** GET /v1/book-ranking/waiting. */
export interface RankTodo {
  /** A ranking has been saved (the owner has started "Rank my books"). */
  started: boolean;
  /** Books with a place in the saved ranking. */
  ranked: number;
  /** Finished, not archived books: the ones the ranking should hold. */
  finished: number;
  /** Finished books with no place yet, newest finish first. Empty until the ranking is started. */
  waiting: WaitingBook[];
}

/**
 * Finished books still to be placed: in the pool but not in the saved ranking's ranked list
 * (queued, being placed, or newly finished). Newest finish first, undated last, then by title.
 * Before the ranking is started nothing is listed one by one: the task is to start it.
 */
export function rankTodo(ranked: string[] | null, pool: string[], books: Map<string, WaitingBook>): RankTodo {
  const placed = new Set(ranked ?? []);
  const waiting = ranked === null ? [] : pool.filter((id) => !placed.has(id)).map((id) => books.get(id) ?? {
    id, title: "Untitled book", authors: [], cover_url: null, finished_on: null,
  });
  waiting.sort((a, b) => (b.finished_on ?? "").localeCompare(a.finished_on ?? "") || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return { started: ranked !== null, ranked: pool.filter((id) => placed.has(id)).length, finished: pool.length, waiting };
}

/** Tasks on the to-do list: one per waiting book, or one "start ranking" task before the ranking is started. */
export function todoCount(t: RankTodo | null | undefined): number {
  if (!t) return 0;
  if (!t.started) return t.finished >= 2 ? 1 : 0;
  return t.waiting.length;
}
