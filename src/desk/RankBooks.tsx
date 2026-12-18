// "Rank my books": put every finished book in order by choosing between two at a time, then
// see where the 0–10 ratings disagree with that order. Private to the desk: saved per owner
// in book_rankings and never sent to the public site. Ratings stay hidden while comparing so
// they can't sway the choices, and a rating only changes when the owner presses a button.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiClientError } from "../lib/api";
import type { Book, BookRankingRow } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { isComplete as listIsComplete } from "../lib/paging";
import { useToast } from "../components/Toast";
import { Empty, LoadError } from "../components/ui";
import { authorsText, fmtDate } from "../lib/format";
import type { DatePrecision } from "../lib/types";
import {
  canUndo, choose, currentPair, estimateLeft, estimateTotal, isComplete, move, newRanking, parseRankState, progress,
  skip, syncPool, totalBooks, undo, type RankState,
} from "./ranking";
import { fmt } from "./rankConsistency";
import { RankScoreBoard } from "./RankScores";
import { focusFor, markRanked, rankPool, RANK_TODO_KEY } from "./rankTodo";

export { rankPool };

const nowIso = () => new Date().toISOString();

type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Load the saved ranking and save every change, one request at a time, latest state wins. */
function useRankingStore(onScored: (scored: { id: string; score: number }[]) => void, onSaved?: (state: RankState) => void) {
  const toast = useToast();
  const scoredRef = useRef(onScored);
  scoredRef.current = onScored;
  const savedRef = useRef(onSaved);
  savedRef.current = onSaved;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [state, setState] = useState<RankState | null>(null);
  // The books that belong in the ranking, worked out by the server from the whole library
  // (null from an older server that doesn't send it).
  const [pool, setPool] = useState<string[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const version = useRef<number | null>(null);
  const latest = useRef<RankState | null>(null);
  const running = useRef(false);
  // Reloads in a row after the server refused a save that would drop books; stops a loop.
  const dropReloads = useRef(0);

  const load = useCallback(async () => {
    try {
      const row = await api.ranking.get();
      version.current = row.version;
      setState(row.state ? parseRankState(row.state) : null);
      setPool(Array.isArray(row.pool) ? row.pool : null);
      setLoadError(null);
      setLoaded(true);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load your ranking");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      while (latest.current) {
        const s = latest.current;
        latest.current = null;
        setSaveStatus("saving");
        try {
          const row = await api.ranking.put({ state: s, version: version.current });
          version.current = row.version;
          dropReloads.current = 0;
          if (row.scored?.length) scoredRef.current(row.scored);
          savedRef.current?.(s);
          if (!latest.current) setSaveStatus("saved");
        } catch (e) {
          if (e instanceof ApiClientError && e.code === "ranking_drops_books" && dropReloads.current < 2) {
            // The server keeps every finished book in the ranking. This device's list was out
            // of date, so load the saved ranking and the server's list of books again.
            dropReloads.current += 1;
            latest.current = null;
            setSaveStatus("idle");
            toastRef.current.notify("Your library changed since this page loaded, so your ranking was reloaded from its last save with the current list of finished books.");
            await load();
          } else if (e instanceof ApiClientError && e.status === 409) {
            const cur = (e.details as { current?: BookRankingRow | null } | undefined)?.current ?? null;
            version.current = cur?.version ?? null;
            latest.current = null;
            setState(cur ? parseRankState(cur.state) : null);
            setSaveStatus("saved");
            toastRef.current.notify("Your ranking was changed on another device, so the latest saved version is now showing.");
          } else {
            latest.current = latest.current ?? s;
            setSaveStatus("error");
          }
          break;
        }
      }
    } finally {
      running.current = false;
    }
  }, [load]);

  const commit = useCallback((next: RankState) => {
    setState(next);
    latest.current = next;
    void pump();
  }, [pump]);

  return { state, pool, loaded, loadError, saveStatus, commit, retry: () => void pump(), reload: load };
}

function Cover({ book }: { book: Book | undefined }) {
  if (book?.cover_url) return <img className="rank-cover" src={book.cover_url} alt="" />;
  return <span className="rank-cover rank-nocover">{book?.title ?? "Unknown book"}</span>;
}

export interface RankPairProps {
  leftBook: Book | undefined;
  rightBook: Book | undefined;
  placed: number;
  total: number;
  choicesLeft: number;
  done: number;
  fraction: number;
  canUndo: boolean;
  onPick: (side: "left" | "right") => void;
  onSkip: () => void;
  onUndo: () => void;
}

/** The head-to-head card. Shows covers, titles and authors only; never a rating. */
export function RankPair(p: RankPairProps) {
  const pct = Math.round(p.fraction * 100);
  const side = (book: Book | undefined, which: "left" | "right") => (
    <button type="button" className="rank-choice" onClick={() => p.onPick(which)} aria-keyshortcuts={which === "left" ? "ArrowLeft" : "ArrowRight"}>
      <Cover book={book} />
      <span className="rank-choice-text">
        <span className="rank-choice-title">{book?.title ?? "Unknown book"}</span>
        <span className="small muted">{book ? authorsText(book.authors, book.author_unknown) : ""}</span>
      </span>
      <span className="rank-choice-cta">{which === "left" ? "← This one" : "This one →"}</span>
    </button>
  );
  return (
    <section className="card rank-card" aria-labelledby="rank-q">
      <div className="rank-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Ranking progress">
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="small muted rank-counts">
        {p.done} {p.done === 1 ? "choice" : "choices"} made · about {p.choicesLeft} left · {p.placed} of {p.total} books placed
      </p>
      <h2 id="rank-q" className="rank-question">Which did you get more out of?</h2>
      <div className="rank-pair">
        {side(p.leftBook, "left")}
        <span className="rank-or" aria-hidden>or</span>
        {side(p.rightBook, "right")}
      </div>
      <div className="row rank-actions">
        <button type="button" className="btn ghost sm" onClick={p.onSkip} title="Can't choose between these two: compare with a different book instead">Skip this pair</button>
        <button type="button" className="btn ghost sm" onClick={p.onUndo} disabled={!p.canUndo} aria-keyshortcuts="U">Undo</button>
        <span className="small muted rank-keys">Keys: ← and → to pick, U to undo</span>
      </div>
    </section>
  );
}

const SAVE_TEXT: Record<SaveStatus, string> = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved yet" };

export function RankBooks() {
  const toast = useToast();
  const booksQuery = useQuery(queries.books.key, queries.books.fetch);
  const books = useMemo(() => booksQuery.data?.items ?? [], [booksQuery.data]);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const listPool = useMemo(() => rankPool(books), [books]);
  const bookTitles = useRef(byId);
  bookTitles.current = byId;
  // Books in the ranking at its last save, to notice when one gets its place.
  const savedRanked = useRef<number | null>(null);
  const store = useRankingStore((scored) => {
    const names = scored.map((x) => `${bookTitles.current.get(x.id)?.title ?? "A new book"} is now ${fmt(x.score)}`);
    toast.notify(`Scored from your ranking: ${names.join("; ")}`);
    invalidate("books");
    void booksQuery.refresh();
  }, (saved) => {
    // A book got its place (or the ranking was started): the to-do list and badge change.
    if (saved.ranked.length !== savedRanked.current) {
      savedRanked.current = saved.ranked.length;
      invalidate(RANK_TODO_KEY);
    }
  });
  const { state, commit } = store;
  const [fresh, setFresh] = useState(false);
  const [joined, setJoined] = useState(0);
  // "Rank it" from the to-do list: /desk/rank?book=<id> puts that book up for placing now.
  const [params, setParams] = useSearchParams();
  const wanted = params.get("book");
  const [notice, setNotice] = useState<string | null>(null);
  // The book that was being placed, to say where it landed once it is placed.
  const [placed, setPlaced] = useState<string | null>(null);
  const placing = useRef<string | null>(null);

  // Which books belong in the ranking: the server's list, read from the whole library with
  // the ranking itself. Only against an older server that doesn't send one, fall back to the
  // desk's book list, and then only once it is fresh and complete, so a stale or partial list
  // can never drop a book from the ranking (the server refuses such a save as well).
  const refreshBooks = booksQuery.refresh;
  useEffect(() => { void refreshBooks().then(() => setFresh(true)); }, [refreshBooks]);
  const pool = store.pool ?? (fresh && listIsComplete(booksQuery.data) ? listPool : null);
  useEffect(() => {
    if (!store.loaded || !state || !pool) return;
    const next = syncPool(state, pool, nowIso());
    if (next !== state) {
      const before = new Set([...state.ranked, ...state.pending, ...(state.current ? [state.current.id] : [])]);
      setJoined(pool.filter((id) => !before.has(id)).length);
      commit(next);
    }
  }, [store.loaded, state, pool, commit]);

  useEffect(() => {
    if (!wanted || !store.loaded) return;
    const result = focusFor(state, pool, wanted, nowIso());
    if (result.kind === "wait") return;
    const title = byId.get(wanted)?.title ?? "That book";
    if (result.kind === "focus") commit(result.state);
    if (result.kind === "ranked") setNotice(`“${title}” already has its place: #${result.rank} of ${result.of}. Drag it in the list below to move it.`);
    else if (result.kind === "not_rankable") setNotice(`“${title}” isn’t a finished book in your library any more, so there is nothing to rank.`);
    else setNotice(null);
    setParams((p) => { p.delete("book"); return p; }, { replace: true });
  }, [wanted, store.loaded, state, pool, commit, byId, setParams]);

  useEffect(() => {
    if (store.loaded && savedRanked.current === null) savedRanked.current = state?.ranked.length ?? -1;
  }, [store.loaded, state]);

  // Keep the to-do list in step on this device, and notice when the book being placed lands.
  useEffect(() => {
    if (!state) return;
    markRanked(state.ranked);
    const was = placing.current;
    if (was && state.ranked.includes(was)) setPlaced(was);
    else if (placed && !state.ranked.includes(placed)) setPlaced(null);
    placing.current = state.current?.id ?? null;
  }, [state, placed]);

  const pair = state ? currentPair(state) : null;
  const stateRef = useRef(state);
  stateRef.current = state;

  const pick = useCallback((side: "left" | "right") => {
    const s = stateRef.current;
    const p = s && currentPair(s);
    if (!s || !p) return;
    commit(choose(s, side === "left" ? p.left : p.right, nowIso()));
  }, [commit]);
  const doSkip = useCallback(() => { const s = stateRef.current; if (s) commit(skip(s, nowIso())); }, [commit]);
  const doUndo = useCallback(() => { const s = stateRef.current; if (s && canUndo(s)) commit(undo(s, nowIso())); }, [commit]);
  const doMove = useCallback((from: number, to: number) => { const s = stateRef.current; if (s) commit(move(s, from, to, nowIso())); }, [commit]);

  useEffect(() => {
    if (!pair) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); pick("left"); }
      else if (e.key === "ArrowRight") { e.preventDefault(); pick("right"); }
      else if (e.key === "u" || e.key === "U") { e.preventDefault(); doUndo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pair, pick, doUndo]);

  const start = () => { if (pool) commit(newRanking(pool, nowIso())); };
  const startOver = () => {
    if (!pool) return;
    if (!window.confirm("Start the ranking again from the beginning? Your current order and choices will be replaced.")) return;
    setJoined(0);
    commit(newRanking(pool, nowIso()));
  };

  const complete = state ? isComplete(state) : false;
  const placedAt = placed && state ? state.ranked.indexOf(placed) : -1;
  const left = state ? state.pending.length + (state.current ? 1 : 0) : 0;
  const placedNote = state && placed && placedAt >= 0 ? (
    <div className="rank-placed" role="status">
      <span><span aria-hidden="true">✓ </span><b>{byId.get(placed)?.title ?? "The book"}</b> is placed: #{placedAt + 1} of {state.ranked.length}.</span>
      <span>{left > 0 ? `${left} more ${left === 1 ? "book is" : "books are"} waiting to be ranked.` : "Every finished book has its place."}</span>
      <Link to="/desk">Back to Today</Link>
    </div>
  ) : null;
  // Once most books have their place, say which one is being placed now (the to-do list's book).
  const currentBook = state?.current ? byId.get(state.current.id) : undefined;
  const placingNote = state && currentBook && state.ranked.length > state.pending.length + 1 ? (
    <p className="small rank-placing">
      Placing <b>{currentBook.title}</b>
      {currentBook.finished_on ? ` · finished ${fmtDate(currentBook.finished_on, (currentBook.finished_precision as DatePrecision | null | undefined) ?? "day")}` : ""}
      {state.pending.length > 0 ? ` · ${state.pending.length} more waiting after it` : ""}
    </p>
  ) : null;

  const saveNote = store.saveStatus === "error" ? (
    <span className="small rank-save error">Not saved yet. <button type="button" className="btn ghost sm" onClick={store.retry}>Try again</button></span>
  ) : store.saveStatus !== "idle" ? <span className="small muted rank-save">{SAVE_TEXT[store.saveStatus]}</span> : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rank my books</h1>
          <p>Put every book you’ve finished in order by picking between two at a time. Your ratings stay hidden until the end, then each book gets a score from its place.</p>
        </div>
        <div className="row">
          {saveNote}
          {state && <button type="button" className="btn ghost sm" onClick={startOver}>Start over</button>}
        </div>
      </div>

      {notice && <p className="small rank-note" role="status">{notice}</p>}
      {placedNote}
      {store.loadError ? (
        <div className="card">
          <p>Couldn’t load your ranking: {store.loadError}</p>
          <button type="button" className="btn sm" onClick={() => void store.reload()}>Try again</button>
        </div>
      ) : booksQuery.error && !booksQuery.data ? (
        <LoadError what="your books" error={booksQuery.error} onRetry={booksQuery.refresh} />
      ) : store.loaded && !pool && fresh && booksQuery.data && !listIsComplete(booksQuery.data) ? (
        <LoadError what="every finished book (only part of your library came back)" error={null} onRetry={booksQuery.refresh} />
      ) : !store.loaded || !booksQuery.data || !pool ? <p className="muted">Loading…</p> : !state ? (
        pool.length < 2 ? (
          <Empty title="Not enough finished books yet">Ranking needs at least two finished books.</Empty>
        ) : (
          <section className="card rank-intro">
            <h2>Rank your {pool.length} finished books</h2>
            <p>You’ll see two books at a time and pick the one you got more out of. Each answer narrows down where a book belongs, so it takes about {estimateTotal(pool.length)} choices in all.</p>
            <ul className="small">
              <li>Your ratings are hidden while you choose, so they can’t sway you.</li>
              <li>Progress is saved after every choice. Stop any time and carry on from your phone or computer.</li>
              <li>Can’t decide? “Skip this pair” offers a different book to compare with.</li>
            </ul>
            <button type="button" className="btn primary" onClick={start}>Start ranking</button>
          </section>
        )
      ) : pair ? (
        <>
          {joined > 0 && !placedNote && <p className="small rank-note">{joined} newly finished {joined === 1 ? "book is" : "books are"} being placed into your ranking. Only {joined === 1 ? "it gets" : "they get"} compared.</p>}
          {placingNote}
          <RankPair
            leftBook={byId.get(pair.left)} rightBook={byId.get(pair.right)}
            placed={state.ranked.length} total={totalBooks(state)} choicesLeft={estimateLeft(state)} done={state.choices}
            fraction={progress(state)} canUndo={canUndo(state)} onPick={pick} onSkip={doSkip} onUndo={doUndo}
          />
        </>
      ) : complete ? (
        <RankScoreBoard order={state.ranked} byId={byId} saving={store.saveStatus === "saving" || store.saveStatus === "error"} canUndo={canUndo(state)}
          onMove={doMove} onUndo={doUndo} onApplied={() => { invalidate("books"); void refreshBooks(); }} />
      ) : (
        <div className="card">
          <p>The saved ranking couldn’t be read. Start over to rank again.</p>
          <button type="button" className="btn sm" onClick={startOver}>Start over</button>
        </div>
      )}
    </>
  );
}
