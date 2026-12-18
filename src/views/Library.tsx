import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { authorsText, fmtDate, fmtRating, LIBRARY_STATUS_LABEL } from "../lib/format";
import { useRealtime } from "../lib/useRealtime";
import { useToast } from "../components/Toast";
import { invalidate, useQuery } from "../lib/cache";
import { filterBooks, queries } from "../lib/queries";
import { Empty, LoadError, StatusBadge } from "../components/ui";
import { AddBookDialog, type AddedBook } from "../components/AddBookDialog";
import { fillMissingCovers } from "../lib/covers";
import { BookPublicLink, usePublicView } from "../desk/usePublicView";
import { libraryParams, readLibraryState, type LibraryState, type LibraryTab } from "../lib/libraryState";

// "Want to read" books have their own page, the Wishlist, which keeps them in reading order.
const TABS: { id: LibraryTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "reading", label: "Reading" },
  { id: "finished", label: "Finished" },
  { id: "stopped", label: "Stopped" },
  { id: "unknown", label: "Unknown" },
  { id: "archived", label: "Archived" },
];

const remembered = () => {
  try {
    return { tab: localStorage.getItem("lib.tab"), view: localStorage.getItem("lib.view") };
  } catch {
    return {};
  }
};

export function Library() {
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // Tab, view, sort and search live in the address, so Back from a book returns to the same list.
  const state = useMemo(() => readLibraryState(params, remembered()), [params]);
  const { tab, view, sort, q } = state;
  const update = (patch: Partial<LibraryState>) => {
    const next = { ...state, ...patch };
    try {
      localStorage.setItem("lib.tab", next.tab);
      localStorage.setItem("lib.view", next.view);
    } catch { /* private mode */ }
    setParams((cur) => libraryParams(next, cur), { replace: true });
  };
  const [adding, setAdding] = useState(() => params.get("add") === "1");
  // "+ Book" elsewhere links here with ?add=1; drop it (and only it) once the form is open.
  useEffect(() => {
    if (!params.has("add")) return;
    setAdding(true);
    setParams((cur) => { const p = new URLSearchParams(cur); p.delete("add"); return p; }, { replace: true });
  }, [params, setParams]);
  const [coverRun, setCoverRun] = useState<{ done: number; total: number; found: number } | null>(null);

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

  const added = (res: AddedBook) => {
    toast.notify(res.existing ? "That book is already in your library; opening it." : "Book added");
    invalidate("books");
    navigate(`/desk/library/${res.id}`);
  };

  // The old "Want to read" tab: send him to the Wishlist, where the order is.
  if (state.wishlist) return <Navigate to="/desk/wishlist" replace />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Library</h1>
          <p>{total} {total === 1 ? "book" : "books"}{tab !== "all" ? ` · ${TABS.find((t) => t.id === tab)?.label}` : ""}{truncated ? ` · only ${data!.items.length} of ${data!.total} loaded, try again in a moment` : ""}</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>+ Add book</button>
      </div>

      <div className="tabs" role="group" aria-label="Show">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => update({ tab: t.id })}>{t.label}</button>
        ))}
        <Link to="/desk/wishlist" className="tab-link">Wishlist →</Link>
      </div>

      <div className="spread lib-tools">
        <input type="search" placeholder="Search title or author" value={q} onChange={(e) => update({ q: e.target.value })} aria-label="Search books" />
        <div className="row">
          <label className="small muted" htmlFor="sort">Sort</label>
          <select id="sort" value={sort} onChange={(e) => update({ sort: e.target.value as LibraryState["sort"] })} style={{ width: "auto" }}>
            <option value="updated">Recently updated</option>
            <option value="created">Recently added</option>
            <option value="finished">Finish date</option>
            <option value="started">Start date</option>
            <option value="rating">Rating</option>
            <option value="title">Title</option>
          </select>
          <div className="btn-group" role="group" aria-label="View">
            <button type="button" className={`btn sm ${view === "table" ? "on" : ""}`} aria-pressed={view === "table"} onClick={() => update({ view: "table" })}>Table</button>
            <button type="button" className={`btn sm ${view === "covers" ? "on" : ""}`} aria-pressed={view === "covers"} onClick={() => update({ view: "covers" })}>Covers</button>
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
        q ? (
          <Empty title={`No books match “${q}”`}>
            <button className="btn" style={{ marginTop: "0.75rem" }} onClick={() => update({ q: "" })}>Clear search</button>
          </Empty>
        ) : tab === "archived" ? (
          <Empty title="No archived books">Books you archive from their page appear here.</Empty>
        ) : (
          <Empty title={tab === "all" ? "Your library is empty" : `No books marked “${TABS.find((t) => t.id === tab)?.label}”`}>
            <button className="btn" style={{ marginTop: "0.75rem" }} onClick={() => setAdding(true)}>Add a book</button>
          </Empty>
        )
      ) : view === "table" ? (
        <div className="table-wrap">
          <table className="lib-table">
            <thead>
              <tr>
                <th>Title</th><th className="col-author">Author</th><th>Status</th><th className="col-date">Started</th><th className="col-date">Finished</th><th className="num">Rating</th>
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
                        <div className="small muted lib-author-inline">{authorsText(b.authors, b.author_unknown)}</div>
                        {b.topics.length > 0 && <div className="small muted lib-topics">{b.topics.join(" · ")}</div>}
                        <BookPublicLink place={pub?.books.get(b.id)} />
                      </div>
                    </div>
                  </td>
                  <td className="col-author">{authorsText(b.authors, b.author_unknown)}</td>
                  <td><StatusBadge status={b.library_status} /></td>
                  <td className="small col-date">{fmtDate(b.started_on)}</td>
                  <td className="small col-date">{fmtDate(b.finished_on, b.finished_precision ?? "day")}</td>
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

      <AddBookDialog open={adding} onClose={() => setAdding(false)} onAdded={added} />
    </>
  );
}

export { LIBRARY_STATUS_LABEL };
