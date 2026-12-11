// The full wishlist in reading order. The first ten books that are not hidden are the
// "next ten" on the public site. Reorder with the buttons or by dragging; the order saves itself.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { Book } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { useToast } from "../components/Toast";
import { Badge, Empty } from "../components/ui";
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
  const { data, refresh } = useQuery(queries.books.key, queries.books.fetch);
  const { view: pub } = usePublicView();
  const serverOrder = useMemo(() => ordered(data?.items ?? []), [data]);
  const [order, setOrder] = useState<Book[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const list = order ?? serverOrder;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const save = (next: Book[]) => {
    setOrder(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      setSaving(true);
      try {
        await api.books.queueOrder(next.map((b) => b.id));
        invalidate("books:");
        await refresh();
        setOrder(null);
      } catch (e) {
        toast.fail(e);
        setOrder(null);
      } finally {
        setSaving(false);
      }
    }, 700);
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = list.slice();
    const [b] = next.splice(from, 1);
    next.splice(to, 0, b);
    save(next);
  };

  const toggleHidden = async (b: Book) => {
    try {
      await api.books.patch(b.id, { public_hidden: !b.public_hidden, version: b.version });
      invalidate("books:");
      await refresh();
    } catch (e) {
      toast.fail(e);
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

      {!data ? <p className="muted">Loading…</p> : list.length === 0 ? (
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
                draggable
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
                  <button className="btn ghost sm" onClick={() => move(i, 0)} disabled={i === 0} aria-label={`Move ${b.title} to the top`}>Top</button>
                  <button className="btn ghost sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${b.title} up`}>↑</button>
                  <button className="btn ghost sm" onClick={() => move(i, i + 1)} disabled={i === list.length - 1} aria-label={`Move ${b.title} down`}>↓</button>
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
