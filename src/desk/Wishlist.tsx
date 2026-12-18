// The full wishlist in reading order. The first ten books that are not hidden are the
// "next ten" on the public site. Reorder with the buttons or by dragging; the order saves itself.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, isConflict } from "../lib/api";
import type { Book } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { isComplete } from "../lib/paging";
import { useToast } from "../components/Toast";
import { Badge, Empty, LoadError } from "../components/ui";
import { authorsText } from "../lib/format";
import { publicBookUrl, publicHome, publicPlaceUrl } from "./publicLinks";
import { PublicLink, usePublicView } from "./usePublicView";

const PUBLIC_COUNT = 10;

function ordered(books: Book[]): Book[] {
  return books
    .filter((b) => b.library_status === "want_to_read" && !b.archived_at)
    .sort((a, b) => (a.queue_rank ?? 1e9) - (b.queue_rank ?? 1e9) || a.created_at.localeCompare(b.created_at));
}

export function Wishlist() {
  const toast = useToast();
  const { data, error, refresh } = useQuery(queries.books.key, queries.books.fetch);
  const { view: pub } = usePublicView();
  const serverOrder = useMemo(() => ordered(data?.items ?? []), [data]);
  // Reordering sends the whole wishlist, so only allow it when every book came back.
  const complete = isComplete(data);
  const [order, setOrder] = useState<Book[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // The order waiting to be sent, and a count of changes so an older save finishing can't
  // throw away a newer change that is still waiting.
  const pending = useRef<Book[] | null>(null);
  const changes = useRef(0);
  const list = order ?? serverOrder;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // Saves go one at a time, each sending the newest order: two overlapping requests could
  // reach the server out of order and leave the older order (or a mix of both) saved.
  const sending = useRef<Promise<void>>(Promise.resolve());
  const send = useRef(async () => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    const mine = changes.current;
    setSaving(true);
    try {
      await api.books.queueOrder(next.map((b) => b.id));
      invalidate("books");
      await refreshRef.current();
      if (changes.current === mine) setOrder(null);
    } catch (e) {
      toastRef.current.fail(e);
      if (changes.current === mine) setOrder(null);
    } finally {
      setSaving(false);
    }
  }).current;
  const flush = useRef(() => {
    window.clearTimeout(timer.current);
    sending.current = sending.current.then(send);
    return sending.current;
  }).current;

  // Leaving the page within the debounce must still save the new order, not drop it.
  useEffect(() => () => { if (pending.current) void flush(); }, [flush]);

  const save = (next: Book[]) => {
    changes.current += 1;
    pending.current = next;
    setOrder(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 700);
  };

  const move = (from: number, to: number) => {
    if (!complete || to < 0 || to >= list.length || from === to) return;
    const next = list.slice();
    const [b] = next.splice(from, 1);
    next.splice(to, 0, b);
    save(next);
  };

  const toggleHidden = async (b: Book) => {
    try {
      await api.books.patch(b.id, { public_hidden: !b.public_hidden, version: b.version });
      invalidate("books");
      await refresh();
    } catch (e) {
      toast.fail(e);
      if (isConflict(e)) invalidate("books");
    }
  };

  let shown = 0;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Wishlist</h1>
          <p>Your reading order. The first {PUBLIC_COUNT} books that aren't hidden appear as “The next ten” on <a href={publicHome} target="_blank" rel="noreferrer">your public site ↗</a>. See everything visitors see under <Link to="/desk/public/shows">Public site → What shows</Link>.</p>
        </div>
        <div className="row">
          <span className="small muted" aria-live="polite">{saving ? "Saving order…" : order ? "Order changed" : ""}</span>
          <Link className="btn" to="/desk/library?add=1">Add a book</Link>
        </div>
      </div>

      {data && !complete && (
        <p className="notice error">Only part of your library loaded, so reordering is off until it loads in full. <button type="button" className="btn ghost sm" onClick={() => void refresh()}>Try again</button></p>
      )}
      {!data ? (error ? <LoadError what="your wishlist" error={error} onRetry={refresh} /> : <p className="muted">Loading…</p>) : list.length === 0 ? (
        <Empty title="Your wishlist is empty">Add books from the Library with the status “Want to read”.</Empty>
      ) : (
        <ol className="wishlist" aria-label="Wishlist in reading order">
          {list.map((b, i) => {
            const isPublic = !b.public_hidden && shown < PUBLIC_COUNT;
            if (isPublic) shown++;
            const lastPublic = isPublic && shown === PUBLIC_COUNT;
            return (
              <li
                key={b.id}
                className={`wish ${dragId === b.id ? "dragging" : ""} ${lastPublic ? "last-public" : ""}`}
                draggable={complete}
                onDragStart={(e) => { setDragId(b.id); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = list.findIndex((x) => x.id === dragId);
                  setDragId(null);
                  if (from >= 0) move(from, i);
                }}
              >
                <span className="wish-rank" aria-hidden>{i + 1}</span>
                <span className="wish-grip" aria-hidden title="Drag to reorder">⋮⋮</span>
                <span className="wish-cover">{b.cover_url ? <img src={b.cover_url} alt="" loading="lazy" /> : null}</span>
                <span className="wish-main">
                  <Link to={`/desk/library/${b.id}`} className="wish-title">{b.title}</Link>
                  <span className="small muted">{authorsText(b.authors, b.author_unknown)}</span>
                  {isPublic && (() => {
                    const place = pub?.books.get(b.id);
                    return <PublicLink compact href={place ? publicPlaceUrl(place) : publicBookUrl(b.title, true)} />;
                  })()}
                </span>
                <span className="wish-tags">
                  {b.public_hidden ? <Badge tone="amber">Hidden</Badge> : isPublic ? <Badge tone="green">Public</Badge> : null}
                </span>
                <span className="wish-actions">
                  <button className="btn ghost sm" onClick={() => move(i, 0)} disabled={!complete || i === 0} aria-label={`Move ${b.title} to the top`}>Top</button>
                  <button className="btn ghost sm" onClick={() => move(i, i - 1)} disabled={!complete || i === 0} aria-label={`Move ${b.title} up`}>↑</button>
                  <button className="btn ghost sm" onClick={() => move(i, i + 1)} disabled={!complete || i === list.length - 1} aria-label={`Move ${b.title} down`}>↓</button>
                  <button className="btn ghost sm" onClick={() => void toggleHidden(b)}>{b.public_hidden ? "Show" : "Hide"}</button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
