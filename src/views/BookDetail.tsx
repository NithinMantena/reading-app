import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, isConflict } from "../lib/api";
import type { Book, Paged, ReadingSession, SessionStatus } from "../lib/types";
import { authorsText, fmtDate, fmtRating, todayLocal } from "../lib/format";
import { finishBeforeStart } from "../lib/dates";
import { useRealtime } from "../lib/useRealtime";
import { useAuth } from "../auth/AuthProvider";
import { useToast } from "../components/Toast";
import { getCached, invalidate, revalidate, useQuery } from "../lib/cache";
import { queries } from "../lib/queries";
import { Badge, Modal, RatingInput, StatusBadge } from "../components/ui";
import { BookForm, fromBook, toPayload, type BookFormValues } from "../components/BookForm";
import { PublicPanel } from "../desk/PublicPanel";
import { fetchRankTodo, rankItPath, RANK_TODO_KEY } from "../desk/rankTodo";
import type { RankTodoResponse } from "../lib/api";

export function BookDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { settings } = useAuth();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<BookFormValues>(fromBook());
  const [finishing, setFinishing] = useState(false);
  const [finishDate, setFinishDate] = useState<string | null>(null);
  const [finishNotes, setFinishNotes] = useState("");
  // After "Mark finished": offer to place the book in the ranking now, or leave it on the To-do list.
  const [rankPrompt, setRankPrompt] = useState<"place" | "start" | null>(null);
  const [sessionEdit, setSessionEdit] = useState<ReadingSession | null>(null);
  const [busy, setBusy] = useState(false);

  const detail = queries.book(id);
  const { data: fetched, error, refresh } = useQuery(detail.key, detail.fetch);
  const tables = useMemo(() => ["books", "reading_sessions"], []);
  useRealtime(tables, refresh);

  // While the full record (with sessions) loads, show the row we already have from the list.
  const listed = useMemo(() => {
    const find = (key: string) => getCached<Paged<Book>>(key)?.items.find((b) => b.id === id);
    return find(queries.books.key) ?? find(queries.booksArchived.key) ?? null;
  }, [id]);
  const book = fetched ?? listed;
  // A failed background refresh (wifi blip, laptop waking) must not throw away what is on
  // screen, such as a half-written review: only leave when there is nothing to show.
  const hasBook = Boolean(book);
  useEffect(() => {
    if (!error) return;
    toast.fail(error);
    if (!hasBook) navigate("/desk/library");
  }, [error, hasBook, navigate, toast]);

  // Links from the Public site pages (?review=1) open straight at the review editor.
  const [params, setParams] = useSearchParams();
  const wantsReview = params.get("review") === "1";
  useEffect(() => {
    if (!wantsReview || !book) return;
    const t = window.setTimeout(() => {
      const panel = document.querySelector(".public-panel");
      panel?.scrollIntoView({ behavior: "auto", block: "start" });
      (panel?.querySelector("#pp-review") as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
      setParams({}, { replace: true });
    }, 150);
    return () => window.clearTimeout(t);
  }, [wantsReview, book, setParams]);

  if (!book) return <p className="muted">Loading…</p>;
  const latest = book.sessions?.[0] ?? null;
  // "Mark finished" writes the finish date onto the latest read (as the API does), so it can't
  // be earlier than that read's start.
  const finishStart = latest?.started_on ?? null;
  const finishDateBad = finishBeforeStart(finishStart, finishDate);
  const sessionDatesBad = sessionEdit ? finishBeforeStart(sessionEdit.started_on, sessionEdit.finished_on) : false;

  // Resolves true on success. On failure the toast explains and the caller keeps its dialog
  // open, so nothing typed is lost.
  const run = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await fn();
      if (done) toast.notify(done);
      await refresh();
      invalidate("books:all", "books:archived");
      return true;
    } catch (e) {
      toast.fail(e);
      // Changed elsewhere (the bot, another tab): load the current version so the next try
      // can succeed. Dialogs keep what was typed; only the book behind them is refreshed.
      if (isConflict(e)) await refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (library_status: string, extra: Record<string, unknown> = {}) =>
    run(() => api.books.patch(book.id, { library_status, version: book.version, ...extra }));

  const openFinish = () => {
    setFinishDate(todayLocal(settings?.time_zone));
    setFinishNotes(latest?.notes ?? "");
    setFinishing(true);
  };

  // The public review is the next step after finishing (and ranking); bring its panel into view.
  const showReview = () =>
    window.setTimeout(() => document.querySelector(".public-panel")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }), 400);

  const confirmFinish = async () => {
    if (busy || finishDateBad) return;
    // No score here: a finished book's score comes from where it lands in "Rank my books".
    if (!(await setStatus("finished", { finished_on: finishDate, session_notes: finishNotes || null }))) return;
    setFinishing(false);
    // The book is now on the To-do list to be ranked (unless it kept a place from an earlier read).
    const todo = await revalidate<RankTodoResponse>(RANK_TODO_KEY, fetchRankTodo, { fresh: true }).catch(() => null);
    const prompt = !todo ? "place" : !todo.started ? (todo.finished >= 2 ? "start" : null) : todo.waiting.some((b) => b.id === book.id) ? "place" : null;
    if (prompt) setRankPrompt(prompt);
    else showReview();
  };

  const rankLater = () => {
    setRankPrompt(null);
    showReview();
  };

  const saveEdit = async () => {
    if (await run(() => api.books.patch(book.id, { ...toPayload(form, "edit"), version: book.version }), "Saved")) setEditing(false);
  };

  const saveSession = async () => {
    if (!sessionEdit || busy || sessionDatesBad) return;
    const ok = await run(() => api.books.patchSession(sessionEdit.id, {
      started_on: sessionEdit.started_on, finished_on: sessionEdit.finished_on, status: sessionEdit.status,
      rating: sessionEdit.rating, notes: sessionEdit.notes, version: sessionEdit.version,
    }), "Session updated");
    if (ok) setSessionEdit(null);
  };

  const permanentlyDelete = async () => {
    if (!window.confirm(`Permanently delete “${book.title}” and its reading history? Archive is reversible; this is not.`)) return;
    setBusy(true);
    try {
      await api.books.remove(book.id);
      toast.notify("Deleted");
      invalidate("books:all", "books:archived");
      navigate("/desk/library");
    } catch (e) {
      toast.fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="small"><Link to="/desk/library">← Library</Link>{book.library_status === "finished" && <> · <Link to="/desk/public/reviews">All reviews</Link></>}</p>
      <div className="two-col">
        <div>
          <div className="cover" style={{ maxWidth: 220 }}>
            {book.cover_url ? <img src={book.cover_url} alt="" /> : <span className="placeholder">{book.title}</span>}
          </div>
          {latest?.rating !== null && latest?.rating !== undefined && (
            <div style={{ marginTop: "1rem" }}>
              <div className="rating-big">{fmtRating(latest.rating)}<span className="muted" style={{ fontSize: "1rem" }}> / 10</span></div>
              <div className="small muted">Latest rating</div>
            </div>
          )}
        </div>
        <div className="stack" style={{ gap: "1.25rem" }}>
          <div>
            <div className="row" style={{ marginBottom: "0.4rem" }}>
              <StatusBadge status={book.library_status} />
              {book.archived_at && <Badge tone="amber">Archived</Badge>}
              {(book.sessions?.length ?? 0) > 1 && <Badge>Read {book.sessions!.length}×</Badge>}
            </div>
            <h1 style={{ marginBottom: "0.2rem" }}>{book.title}</h1>
            <p className="muted" style={{ fontSize: "1.05rem" }}>{authorsText(book.authors, book.author_unknown)}{book.edition ? ` · ${book.edition}` : ""}</p>
            {book.topics.length > 0 && <div className="chips">{book.topics.map((t) => <span className="chip" key={t}>{t}</span>)}</div>}
          </div>

          <div className="row">
            {(book.library_status === "want_to_read" || book.library_status === "unknown") && <button className="btn primary" disabled={busy} onClick={() => void setStatus("reading", { started_on: todayLocal(settings?.time_zone) })}>Start reading</button>}
            {book.library_status === "unknown" && <button className="btn" disabled={busy} onClick={openFinish}>Mark finished</button>}
            {book.library_status === "reading" && <button className="btn primary" disabled={busy} onClick={openFinish}>Mark finished</button>}
            {book.library_status === "reading" && <button className="btn" disabled={busy} onClick={() => void setStatus("stopped")}>Stop</button>}
            {book.library_status === "stopped" && <button className="btn" disabled={busy} onClick={() => void setStatus("reading")}>Resume</button>}
            {book.library_status === "finished" && (
              <button className="btn" disabled={busy} onClick={() => void run(() => api.books.createSession(book.id, { started_on: todayLocal(settings?.time_zone) }), "New reading session started")}>Read again</button>
            )}
            {book.library_status !== "want_to_read" && <button className="btn ghost" disabled={busy} onClick={() => void setStatus("want_to_read")}>Back to want to read</button>}
            <button className="btn" onClick={() => { setForm(fromBook(book)); setEditing(true); }}>Edit</button>
          </div>

          {!book.archived_at && (
            <PublicPanel book={book} onSaved={async () => { await refresh(); invalidate("books:all", "books:archived"); }} />
          )}

          {(book.why_read || book.recommended_by) && (
            <div className="card">
              {book.why_read && <><div className="label">Why I want to read this</div><p style={{ whiteSpace: "pre-wrap" }}>{book.why_read}</p></>}
              {book.recommended_by && <div className="small muted">Recommended by {book.recommended_by}</div>}
            </div>
          )}
          {book.description && <div><div className="label">Description</div><p style={{ whiteSpace: "pre-wrap" }}>{book.description}</p></div>}
          {book.notes && <div><div className="label">Notes</div><p style={{ whiteSpace: "pre-wrap" }}>{book.notes}</p></div>}

          <div>
            <div className="section-head"><h2>Reading history</h2></div>
            {book.sessions && book.sessions.length > 0 ? (
              <ul className="timeline">
                {book.sessions.map((s) => (
                  <li key={s.id}>
                    <div>
                      <div className="row">
                        <StatusBadge status={s.status} />
                        <span>{fmtDate(s.started_on)} → {s.status === "finished" ? fmtDate(s.finished_on, s.finished_precision ?? "day") : s.status === "stopped" ? "stopped" : "…"}</span>
                        <span className="muted">{fmtRating(s.rating)}</span>
                      </div>
                      {s.notes && <p className="small" style={{ margin: "0.3rem 0 0", whiteSpace: "pre-wrap" }}><b>What stayed with me:</b> {s.notes}</p>}
                    </div>
                    <button className="btn ghost sm" onClick={() => setSessionEdit({ ...s })}>Edit</button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No reading sessions yet. Historical dates can be left blank; nothing is ever guessed.</p>
            )}
            {(book as Book & { import_source?: Record<string, unknown> }).import_source && (
              <p className="small muted" style={{ marginTop: "0.5rem" }}>
                Imported from {String((book as Book & { import_source?: { worksheet?: string } }).import_source?.worksheet ?? "a spreadsheet")}
                {" "}(rows {((book as Book & { import_source?: { source_ids?: string[] } }).import_source?.source_ids ?? []).join(", ")}). Status “Unknown” means the sheet had no completion date.
              </p>
            )}
          </div>

          <hr className="divider" />
          <div className="row">
            {book.archived_at ? (
              <button className="btn" disabled={busy} onClick={() => void run(() => api.books.patch(book.id, { archived: false, version: book.version }), "Restored")}>Restore</button>
            ) : (
              <button className="btn" disabled={busy} onClick={() => void run(() => api.books.patch(book.id, { archived: true, version: book.version }), "Archived")}>Archive</button>
            )}
            <button className="btn danger" disabled={busy} onClick={() => void permanentlyDelete()}>Delete permanently</button>
            <span className="small muted">Archive is the default removal action and is reversible.</span>
          </div>
          <div className="small muted">Added {fmtDate(book.created_at)} · ISBN {book.isbn ?? "—"} · <span className="mono">{book.id}</span></div>
        </div>
      </div>

      <Modal open={editing} title="Edit book" onClose={() => setEditing(false)}
        footer={<><button className="btn" onClick={() => setEditing(false)}>Cancel</button><button className="btn primary" disabled={busy} onClick={() => void saveEdit()}>Save</button></>}>
        <BookForm values={form} onChange={setForm} mode="edit" />
      </Modal>

      <Modal open={finishing} title="Mark finished" onClose={() => setFinishing(false)}
        footer={<><button className="btn" onClick={() => setFinishing(false)}>Cancel</button><button className="btn primary" disabled={busy || finishDateBad} onClick={() => void confirmFinish()}>Finish</button></>}>
        <div className="stack">
          <div className="field">
            <label htmlFor="fin-date">Finish date</label>
            <input id="fin-date" type="date" value={finishDate ?? ""} onChange={(e) => setFinishDate(e.target.value || null)} />
            <span className="hint">Proposed: today. <button type="button" className="btn ghost sm" onClick={() => setFinishDate(null)}>Date unknown</button></span>
            {finishDateBad && <span className="notice error" role="alert">You started this read on {fmtDate(finishStart)}, so it can’t finish before that. Pick a later date, or fix the start date under Reading history.</span>}
          </div>
          <div className="field">
            <label htmlFor="fin-notes">What stayed with me</label>
            <textarea id="fin-notes" value={finishNotes} onChange={(e) => setFinishNotes(e.target.value)} />
          </div>
          <p className="small muted" style={{ margin: 0 }}>No score to give: it comes from where the book lands when you rank it.</p>
        </div>
      </Modal>

      <Modal open={rankPrompt !== null} title={rankPrompt === "start" ? "Rank your finished books?" : "Rank it now?"} onClose={rankLater}
        footer={<>
          <button className="btn" onClick={rankLater}>Later</button>
          <button className="btn primary" onClick={() => { setRankPrompt(null); navigate(rankPrompt === "start" ? "/desk/rank" : rankItPath(book.id)); }}>
            {rankPrompt === "start" ? "Start ranking" : "Rank it now"}
          </button>
        </>}>
        {rankPrompt === "start" ? (
          <p style={{ margin: 0 }}>“{book.title}” is finished. Its score will come from your ranking, which you haven’t started yet: pick between two books at a time and every finished book gets its place. “Later” keeps it on your To-do list.</p>
        ) : (
          <p style={{ margin: 0 }}>“{book.title}” is finished and waiting on your To-do list. Placing it takes a few quick choices between it and books you’ve ranked, and its score comes from where it lands. “Later” keeps it on the list.</p>
        )}
      </Modal>

      <Modal open={sessionEdit !== null} title="Edit reading session" onClose={() => setSessionEdit(null)}
        footer={<><button className="btn" onClick={() => setSessionEdit(null)}>Cancel</button><button className="btn primary" disabled={busy || sessionDatesBad} onClick={() => void saveSession()}>Save</button></>}>
        {sessionEdit && (
          <div className="form-grid">
            <div className="field">
              <label htmlFor="se-status">Status</label>
              <select id="se-status" value={sessionEdit.status} onChange={(e) => setSessionEdit({ ...sessionEdit, status: e.target.value as SessionStatus })}>
                <option value="reading">Reading</option><option value="finished">Finished</option><option value="stopped">Stopped</option><option value="unknown">Unknown</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="se-start">Started</label>
              <input id="se-start" type="date" value={sessionEdit.started_on ?? ""} onChange={(e) => setSessionEdit({ ...sessionEdit, started_on: e.target.value || null })} />
            </div>
            <div className="field">
              <label htmlFor="se-finish">Finished</label>
              <input id="se-finish" type="date" value={sessionEdit.finished_on ?? ""} onChange={(e) => setSessionEdit({ ...sessionEdit, finished_on: e.target.value || null })} />
            </div>
            <div className="field wide">
              <label htmlFor="se-rating">Rating</label>
              <RatingInput id="se-rating" value={sessionEdit.rating} onChange={(r) => setSessionEdit({ ...sessionEdit, rating: r })} />
            </div>
            <div className="field wide">
              <label htmlFor="se-notes">What stayed with me</label>
              <textarea id="se-notes" value={sessionEdit.notes ?? ""} onChange={(e) => setSessionEdit({ ...sessionEdit, notes: e.target.value || null })} />
            </div>
            {sessionDatesBad && (
              <div className="notice error wide" role="alert">The finish date is before the start date. Fix one of them to save.</div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
