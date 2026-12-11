// Public -> desk links. The public site links the signed-in owner to /desk/find/books/:slug,
// /desk/find/up-next/:slug and /desk/find/journal/:slug; this page finds the desk row behind
// that public slug and forwards to its desk page (book detail or journal editor).
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useQuery } from "../lib/cache";
import { queries } from "../lib/queries";
import { resolveBookSlug, resolveJournalSlug } from "./publicView";

export type FindKind = "books" | "up-next" | "journal";

export function DeskFind({ kind }: { kind: FindKind }) {
  const { slug = "" } = useParams();
  const isJournal = kind === "journal";
  const books = useQuery(isJournal ? null : queries.books.key, queries.books.fetch);
  const journal = useQuery(isJournal ? queries.journal.key : null, queries.journal.fetch);
  const q = isJournal ? journal : books;
  // The cached list may predate a change made a moment ago; only say "not found" after a fresh load.
  const [fresh, setFresh] = useState(false);
  const refresh = q.refresh;
  useEffect(() => {
    let live = true;
    void refresh().finally(() => { if (live) setFresh(true); });
    return () => { live = false; };
  }, [refresh]);

  const id = isJournal
    ? journal.data ? resolveJournalSlug(journal.data.items, slug) : null
    : books.data ? resolveBookSlug(books.data.items, slug, kind === "up-next" ? "up-next" : "books") : null;

  if (id) return <Navigate replace to={isJournal ? `/desk/journal/${id}` : `/desk/library/${id}`} />;
  if (!fresh && !q.error) return <p className="muted">Finding it on your desk…</p>;

  const what = isJournal ? "journal entry" : "book";
  return (
    <div className="empty find-missing">
      <h3>Couldn't find that {what} on your desk</h3>
      <div className="small">
        <p>Nothing on your desk matches the public page “{slug}”. It may have been renamed, archived or deleted since the page was built.</p>
        <p className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" to="/desk/public">Public site overview</Link>
          <Link className="btn ghost" to={isJournal ? "/desk/journal" : "/desk/library"}>{isJournal ? "Journal" : "Library"}</Link>
        </p>
      </div>
    </div>
  );
}
