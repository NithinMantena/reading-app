import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import type { LibraryStatus } from "../lib/types";
import { authorsText, fmtDate, fmtRating, LIBRARY_STATUS_LABEL } from "../lib/format";
import { useRealtime } from "../lib/useRealtime";
import { useAuth } from "../auth/AuthProvider";
import { useToast } from "../components/Toast";
import { invalidate, useQuery } from "../lib/cache";
import { filterBooks, queries } from "../lib/queries";
import { Empty, LoadError, Modal, StatusBadge } from "../components/ui";
import { BookForm, bookFormProblem, fromBook, toPayload, type BookFormValues } from "../components/BookForm";
import { fillMissingCovers } from "../lib/covers";
import { BookPublicLink, usePublicView } from "../desk/usePublicView";

type Tab = "all" | LibraryStatus | "archived";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "want_to_read", label: "Want to read" },
  { id: "reading", label: "Reading" },
  { id: "finished", label: "Finished" },
  { id: "stopped", label: "Stopped" },
  { id: "unknown", label: "Unknown" },
  { id: "archived", label: "Archived" },
];

export function Library() {
  const { settings } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem("lib.tab") as Tab) || "all");
  const [view, setView] = useState<"table" | "covers">(() => (localStorage.getItem("lib.view") as "table" | "covers") || "table");
  const [sort, setSort] = useState("updated");
  const [q, setQ] = useState("");
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(() => params.get("add") === "1");
  // "+ Book" elsewhere links here with ?add=1; drop it once the form is open.
  useEffect(() => { if (params.get("add")) setParams({}, { replace: true }); }, [params, setParams]);
  const [form, setForm] = useState<BookFormValues>(fromBook());
  const [saving, setSaving] = useState(false);
  const [coverRun, setCoverRun] = useState<{ done: number; total: number; found: number } | null>(null);

  useEffect(() => localStorage.setItem("lib.tab", tab), [tab]);
  useEffect(() => localStorage.setItem("lib.view", view), [view]);

  // One list per archive state; tabs, search, and sort are applied locally so they are instant.
  const source = tab === "archived" ? queries.booksArchived : queries.books;
  const { data, error, refresh } = useQuery(source.key, source.fetch);
  // Which books visitors can see (always from the current, not-archived list).
  const { view: pub } = usePublicView();
  useEffect(() => { if (error) toast.fail(error); }, [error, toast]);
  const tables = useMemo(() => ["books", "reading_sessions"], []);
  useRealtime(tables, refresh);

  const books = useMemo(
    () => (data ? filterBooks(data.items, { q, status: tab !== "all" && tab !== "archived" ? tab : undefined, sort, asc: sort === "title" }) : null),
    [data, q, tab, sort],
  );
  const total = books?.length ?? 0;
  const truncated = data ? data.total > data.items.length : false;

  const missingCovers = useMemo(() => (data?.items ?? []).filter((b) => !b.cover_url), [data]);

  const findMissingCovers = async () => {
    const r = await fillMissingCovers(missingCovers, setCoverRun);
    setCoverRun(null);
    invalidate("books");
    toast.notify(`Found covers for ${r.found} of ${r.total} books${r.found < r.total ? ". The rest can be set by hand under Edit → Cover image URL." : "."}`);
  };

  // Enter in a field submits the form even while the button is disabled, so guard here too:
  // a second submit while the first is on its way would add the book twice.
  const submitting = useRef(false);
  const submit = async () => {
    if (submitting.current) return;
    const problem = bookFormProblem(form);
    if (problem) return toast.fail(new Error(problem));
    submitting.current = true;
    setSaving(true);
    try {
      const res = await api.books.create(toPayload(form, "create", settings?.time_zone));
      if (res.existing) toast.notify("That book is already in your library; opening it.");
      else toast.notify("Book added");
      setAdding(false);
      setForm(fromBook());
      invalidate("books");
      navigate(`/desk/library/${res.id}`);
    } catch (e) {
      toast.fail(e);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Library</h1>
          <p>{total} {total === 1 ? "book" : "books"}{tab !== "all" ? ` · ${TABS.find((t) => t.id === tab)?.label}` : ""}{truncated ? ` · only ${data!.items.length} of ${data!.total} loaded, try again in a moment` : ""}</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>+ Add book</button>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      <div className="spread" style={{ marginBottom: "1rem" }}>
        <input type="search" placeholder="Search title or author" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 340 }} aria-label="Search books" />
        <div className="row">
          <label className="small muted" htmlFor="sort">Sort</label>
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: "auto" }}>
            <option value="updated">Recently updated</option>
            <option value="created">Recently added</option>
            <option value="finished">Finish date</option>
            <option value="started">Start date</option>
            <option value="rating">Rating</option>
            <option value="title">Title</option>
          </select>
          <div className="btn-group" role="group" aria-label="View">
            <button className={`btn sm ${view === "table" ? "on" : ""}`} onClick={() => setView("table")}>Table</button>
            <button className={`btn sm ${view === "covers" ? "on" : ""}`} onClick={() => setView("covers")}>Covers</button>
          </div>
          {tab !== "archived" && (missingCovers.length > 0 || coverRun) && (
            <button className="btn sm ghost" disabled={coverRun !== null} onClick={() => void findMissingCovers()}>
              {coverRun ? `Finding covers… ${coverRun.done}/${coverRun.total}` : `Find missing covers (${missingCovers.length})`}
            </button>
          )}
        </div>
      </div>

      {books === null ? (
        error ? <LoadError what="your library" error={error} onRetry={refresh} /> : <p className="muted">Loading…</p>
      ) : books.length === 0 ? (
        <Empty title={q ? "No matches" : tab === "want_to_read" ? "Your wishlist is empty" : "Nothing here yet"}>
          {!q && <button className="btn" style={{ marginTop: "0.75rem" }} onClick={() => setAdding(true)}>Add a book</button>}
        </Empty>
      ) : view === "table" ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th><th>Author</th><th>Status</th><th>Started</th><th>Finished</th><th className="num">Rating</th>
              </tr>
            </thead>
            <tbody>
              {books.map((b) => (
                <tr key={b.id}>
                  <td>
                    <div className="row" style={{ flexWrap: "nowrap", alignItems: "center" }}>
                      {b.cover_url ? <img className="cover-sm" style={{ width: 30, height: 44 }} src={b.cover_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <span className="cover-sm" style={{ width: 30, height: 44 }} aria-hidden="true" />}
                      <div>
                        <Link to={`/desk/library/${b.id}`} style={{ fontWeight: 600, color: "var(--ink)" }}>{b.title}</Link>
                        {b.topics.length > 0 && <div className="small muted">{b.topics.join(" · ")}</div>}
                        <BookPublicLink place={pub?.books.get(b.id)} />
                      </div>
                    </div>
                  </td>
                  <td>{authorsText(b.authors, b.author_unknown)}</td>
                  <td><StatusBadge status={b.library_status} /></td>
                  <td className="small">{fmtDate(b.started_on)}</td>
                  <td className="small">{fmtDate(b.finished_on, b.finished_precision ?? "day")}</td>
                  <td className="num">{fmtRating(b.rating)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid-covers">
          {books.map((b) => (
            <div key={b.id} className="cover-cell">
            <Link to={`/desk/library/${b.id}`} className="cover-tile">
              <div className="cover">
                {b.cover_url ? <img src={b.cover_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <span className="placeholder">{b.title}</span>}
              </div>
              <span className="t">{b.title}</span>
              <span className="a">{authorsText(b.authors, b.author_unknown)}</span>
              <span className="row small"><StatusBadge status={b.library_status} />{b.rating !== null && b.rating !== undefined && <span className="muted">{fmtRating(b.rating)}</span>}</span>
            </Link>
            <BookPublicLink place={pub?.books.get(b.id)} />
            </div>
          ))}
        </div>
      )}

      <Modal open={adding} title="Add a book" onClose={() => setAdding(false)}
        footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn primary" disabled={saving} onClick={() => void submit()}>{saving ? "Saving…" : "Add book"}</button></>}>
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <BookForm values={form} onChange={setForm} mode="create" timeZone={settings?.time_zone} />
          <button type="submit" className="sr-only">Save</button>
        </form>
      </Modal>
    </>
  );
}

export { LIBRARY_STATUS_LABEL };
