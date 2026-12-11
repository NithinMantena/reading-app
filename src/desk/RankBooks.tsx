// "Rank my books": put every finished book in order by choosing between two at a time, then
// see where the 0–10 ratings disagree with that order. Private to the desk: saved per owner
// in book_rankings and never sent to the public site. Ratings stay hidden while comparing so
// they can't sway the choices, and a rating only changes when the owner presses a button.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiClientError } from "../lib/api";
import type { Book, BookRankingRow } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { useToast } from "../components/Toast";
import { Empty } from "../components/ui";
import { authorsText } from "../lib/format";
import {
  canUndo, choose, currentPair, estimateLeft, estimateTotal, isComplete, move, newRanking, parseRankState, progress,
  skip, syncPool, totalBooks, undo, type RankState,
} from "./ranking";
import { consistencyReport, fmt, type BookCheck, type ConsistencyReport } from "./rankConsistency";
import { RankScores } from "./RankScores";

const nowIso = () => new Date().toISOString();

/** Finished, not archived: the books being ranked. */
export function rankPool(books: Book[]): string[] {
  return books.filter((b) => b.library_status === "finished" && !b.archived_at).map((b) => b.id);
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Load the saved ranking and save every change, one request at a time, latest state wins. */
function useRankingStore(onScored: (scored: { id: string; score: number }[]) => void) {
  const toast = useToast();
  const scoredRef = useRef(onScored);
  scoredRef.current = onScored;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [state, setState] = useState<RankState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const version = useRef<number | null>(null);
  const latest = useRef<RankState | null>(null);
  const running = useRef(false);

  const load = useCallback(async () => {
    try {
      const row = await api.ranking.get();
      version.current = row.version;
      setState(row.state ? parseRankState(row.state) : null);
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
          if (row.scored?.length) scoredRef.current(row.scored);
          if (!latest.current) setSaveStatus("saved");
        } catch (e) {
          if (e instanceof ApiClientError && e.status === 409) {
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
  }, []);

  const commit = useCallback((next: RankState) => {
    setState(next);
    latest.current = next;
    void pump();
  }, [pump]);

  return { state, loaded, loadError, saveStatus, commit, retry: () => void pump(), reload: load };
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

function titleOf(byId: Map<string, Book>, id: string): string {
  return byId.get(id)?.title ?? "Unknown book";
}

function namesWithRatings(byId: Map<string, Book>, ids: string[], max = 3): string {
  const shown = ids.slice(0, max).map((id) => {
    const r = byId.get(id)?.rating;
    return `${titleOf(byId, id)}${r === null || r === undefined ? "" : ` (${fmt(r)})`}`;
  });
  const more = ids.length - shown.length;
  return shown.join(", ") + (more > 0 ? ` and ${more} more` : "");
}

export interface RankResultsProps {
  order: string[];
  byId: Map<string, Book>;
  report: ConsistencyReport;
  busyId: string | null;
  canUndo: boolean;
  onMove: (from: number, to: number) => void;
  onUseSuggested: (bookId: string, rating: number) => void;
  onUndo: () => void;
}

function SuggestButton({ check, busyId, onUse }: { check: BookCheck; busyId: string | null; onUse: (id: string, r: number) => void }) {
  if (check.suggested === null || check.suggested === check.rating) return null;
  return (
    <button type="button" className="btn sm" disabled={busyId !== null} onClick={() => onUse(check.id, check.suggested!)}>
      {busyId === check.id ? "Saving…" : `Use suggested rating (${fmt(check.suggested)})`}
    </button>
  );
}

/** The finished ranking (with fine-tuning) and the consistency report. */
export function RankResults({ order, byId, report, busyId, canUndo: undoable, onMove, onUseSuggested, onUndo }: RankResultsProps) {
  const checks = new Map(report.books.map((b) => [b.id, b]));
  const pairsText = report.comparablePairs
    ? `In ${report.invertedPairs} of ${report.comparablePairs} pairs of rated books, the one you ranked higher has the lower rating.`
    : "";
  return (
    <div className="rank-results">
      <section className="card" aria-labelledby="rank-report">
        <h2 id="rank-report">Consistency report</h2>
        <p className="rank-agreement">{report.agreement}</p>
        <p className="small muted">
          {report.rho !== null ? `Rank correlation (Spearman) ${report.rho.toFixed(2)} across ${report.ratedCount} rated books: 1 means your ratings put the books in exactly the same order, 0 means no relation. ` : ""}
          {pairsText}
          {report.medianRating !== null ? ` Your median rating is ${fmt(report.medianRating)}.` : ""}
        </p>
        <p className="small muted">
          A suggested rating hands out your own ratings in your ranking’s order: your top book gets your highest rating, your last book your lowest. Nothing changes unless you press “Use suggested rating”.
        </p>

        <h3>Out of line with your ranking ({report.outOfLine.length})</h3>
        {report.outOfLine.length === 0 ? <p className="small muted">Every rated book sits where its rating says it should.</p> : (
          <ul className="rank-flags">
            {report.outOfLine.map((c) => (
              <li key={c.id} className="rank-flag">
                <div className="spread">
                  <span><span className="rank-num">#{c.rank}</span> <Link to={`/desk/library/${c.id}`}>{titleOf(byId, c.id)}</Link></span>
                  <span className="small">Rated <strong>{fmt(c.rating!)}</strong> · rank suggests <strong>{c.suggested === null ? "–" : fmt(c.suggested)}</strong></span>
                </div>
                {c.reason && <p className="small" style={{ margin: "0.2rem 0" }}>{c.reason}.</p>}
                {c.belowButRatedHigher.length > 0 && (
                  <p className="small muted" style={{ margin: "0.2rem 0" }}>You ranked it above {namesWithRatings(byId, c.belowButRatedHigher)}, which you rated higher.</p>
                )}
                {c.aboveButRatedLower.length > 0 && (
                  <p className="small muted" style={{ margin: "0.2rem 0" }}>You ranked it below {namesWithRatings(byId, c.aboveButRatedLower)}, which you rated lower.</p>
                )}
                <SuggestButton check={c} busyId={busyId} onUse={onUseSuggested} />
              </li>
            ))}
          </ul>
        )}

        {report.unrated.length > 0 && (
          <>
            <h3>Not rated yet ({report.unrated.length})</h3>
            <ul className="rank-flags">
              {report.unrated.map((c) => (
                <li key={c.id} className="rank-flag">
                  <div className="spread">
                    <span><span className="rank-num">#{c.rank}</span> <Link to={`/desk/library/${c.id}`}>{titleOf(byId, c.id)}</Link></span>
                    <span className="small">Rank suggests <strong>{c.suggested === null ? "–" : fmt(c.suggested)}</strong></span>
                  </div>
                  <SuggestButton check={c} busyId={busyId} onUse={onUseSuggested} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="rank-list">
        <div className="spread">
          <h2 id="rank-list" style={{ margin: 0 }}>Your ranking</h2>
          <button type="button" className="btn ghost sm" onClick={onUndo} disabled={!undoable}>Undo last change</button>
        </div>
        <p className="small muted">Move a book up or down to fine-tune; each change is saved.</p>
        <ol className="rank-list">
          {order.map((id, i) => {
            const b = byId.get(id);
            const c = checks.get(id);
            return (
              <li key={id} className="rank-row">
                <span className="rank-num">{i + 1}</span>
                {b?.cover_url ? <img className="cover-sm" src={b.cover_url} alt="" loading="lazy" /> : <span className="cover-sm" aria-hidden />}
                <span className="rank-row-main">
                  <Link to={`/desk/library/${id}`} className="rank-row-title">{titleOf(byId, id)}</Link>
                  <span className="small muted">{b ? authorsText(b.authors, b.author_unknown) : ""}</span>
                </span>
                <span className="small rank-row-rating">
                  {c?.rating === null || c?.rating === undefined ? "Unrated" : `Rated ${fmt(c.rating)}`}
                  {c?.suggested !== null && c?.suggested !== undefined ? <span className="muted"> · suggests {fmt(c.suggested)}</span> : null}
                </span>
                <span className="rank-move">
                  <button type="button" className="btn ghost sm" onClick={() => onMove(i, i - 1)} disabled={i === 0} aria-label={`Move ${titleOf(byId, id)} up`}>↑</button>
                  <button type="button" className="btn ghost sm" onClick={() => onMove(i, i + 1)} disabled={i === order.length - 1} aria-label={`Move ${titleOf(byId, id)} down`}>↓</button>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

const SAVE_TEXT: Record<SaveStatus, string> = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved yet" };

export function RankBooks() {
  const toast = useToast();
  const booksQuery = useQuery(queries.books.key, queries.books.fetch);
  const books = useMemo(() => booksQuery.data?.items ?? [], [booksQuery.data]);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const pool = useMemo(() => rankPool(books), [books]);
  const bookTitles = useRef(byId);
  bookTitles.current = byId;
  const store = useRankingStore((scored) => {
    const names = scored.map((x) => `${bookTitles.current.get(x.id)?.title ?? "A new book"} is now ${fmt(x.score)}`);
    toast.notify(`Scored from your ranking: ${names.join("; ")}`);
    invalidate("books");
    void booksQuery.refresh();
  });
  const { state, commit } = store;
  const [fresh, setFresh] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [joined, setJoined] = useState(0);

  // Only bring the ranking in line with the library once the book list is fresh from the
  // server, so a stale cached list can't drop a book from the ranking.
  const refreshBooks = booksQuery.refresh;
  useEffect(() => { void refreshBooks().then(() => setFresh(true)); }, [refreshBooks]);
  useEffect(() => {
    if (!fresh || !store.loaded || !state || !booksQuery.data) return;
    const next = syncPool(state, pool, nowIso());
    if (next !== state) {
      const before = new Set([...state.ranked, ...state.pending, ...(state.current ? [state.current.id] : [])]);
      setJoined(pool.filter((id) => !before.has(id)).length);
      commit(next);
    }
  }, [fresh, store.loaded, state, pool, booksQuery.data, commit]);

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

  const start = () => commit(newRanking(pool, nowIso()));
  const startOver = () => {
    if (!window.confirm("Start the ranking again from the beginning? Your current order and choices will be replaced.")) return;
    setJoined(0);
    commit(newRanking(pool, nowIso()));
  };

  const ratings = useMemo(() => new Map(books.map((b) => [b.id, b.rating ?? null])), [books]);
  const complete = state ? isComplete(state) : false;
  const report = useMemo(() => (state && complete ? consistencyReport(state.ranked, ratings) : null), [state, complete, ratings]);

  const applySuggested = async (bookId: string, rating: number) => {
    const book = byId.get(bookId);
    if (!book) return;
    setBusyId(bookId);
    try {
      if (book.session_id) await api.books.patchSession(book.session_id, { rating, version: book.session_version ?? undefined });
      else await api.books.patch(book.id, { rating, version: book.version });
      invalidate("books");
      await refreshBooks();
      toast.notify(`${book.title}: rating set to ${fmt(rating)}`);
    } catch (e) {
      toast.fail(e);
    } finally {
      setBusyId(null);
    }
  };

  const saveNote = store.saveStatus === "error" ? (
    <span className="small rank-save error">Not saved yet. <button type="button" className="btn ghost sm" onClick={store.retry}>Try again</button></span>
  ) : store.saveStatus !== "idle" ? <span className="small muted rank-save">{SAVE_TEXT[store.saveStatus]}</span> : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rank my books</h1>
          <p>Put every book you’ve finished in order by picking between two at a time. Your ratings stay hidden until the end, then you’ll see where they disagree with your ranking.</p>
        </div>
        <div className="row">
          {saveNote}
          {state && <button type="button" className="btn ghost sm" onClick={startOver}>Start over</button>}
        </div>
      </div>

      {store.loadError ? (
        <div className="card">
          <p>Couldn’t load your ranking: {store.loadError}</p>
          <button type="button" className="btn sm" onClick={() => void store.reload()}>Try again</button>
        </div>
      ) : !store.loaded || !booksQuery.data ? <p className="muted">Loading…</p> : !state ? (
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
          {joined > 0 && <p className="small rank-note">{joined} newly finished {joined === 1 ? "book is" : "books are"} being placed into your ranking. Only {joined === 1 ? "it gets" : "they get"} compared.</p>}
          <RankPair
            leftBook={byId.get(pair.left)} rightBook={byId.get(pair.right)}
            placed={state.ranked.length} total={totalBooks(state)} choicesLeft={estimateLeft(state)} done={state.choices}
            fraction={progress(state)} canUndo={canUndo(state)} onPick={pick} onSkip={doSkip} onUndo={doUndo}
          />
        </>
      ) : report ? (
        <>
          <RankScores order={state.ranked} saving={store.saveStatus === "saving"}
            onApplied={() => { invalidate("books"); void refreshBooks(); }} />
          <RankResults order={state.ranked} byId={byId} report={report} busyId={busyId} canUndo={canUndo(state)}
            onMove={doMove} onUseSuggested={(id, r) => void applySuggested(id, r)} onUndo={doUndo} />
        </>
      ) : (
        <div className="card">
          <p>The saved ranking couldn’t be read. Start over to rank again.</p>
          <button type="button" className="btn sm" onClick={startOver}>Start over</button>
        </div>
      )}
    </>
  );
}
