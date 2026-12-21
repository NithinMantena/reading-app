// The full wishlist in reading order. The first ten books that are not hidden are the
// "next ten" on the public site. Reorder by dragging the handle (mouse, touch or keyboard),
// with Top / ↑ / ↓, or "Move to…" a numbered place; the order saves itself, one save at a time.
// "Add a book" puts a new book straight at the top, a numbered place or the bottom.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { api, isConflict } from "../lib/api";
import type { Book } from "../lib/types";
import { useQuery, invalidate } from "../lib/cache";
import { queries } from "../lib/queries";
import { isComplete } from "../lib/paging";
import { useToast } from "../components/Toast";
import { Badge, Empty, LoadError } from "../components/ui";
import { AddBookDialog, type AddedBook } from "../components/AddBookDialog";
import { authorsText, LIBRARY_STATUS_LABEL } from "../lib/format";
import { insertAt, moveItem, parsePosition, placementIndex, placementText, type Placement } from "../lib/wishlistOrder";
import { publicBookUrl, publicHome, publicPlaceUrl } from "./publicLinks";
import { PublicLink, usePublicView } from "./usePublicView";
import type { PublicView } from "./publicView";

const PUBLIC_COUNT = 10;

function ordered(books: Book[]): Book[] {
  return books
    .filter((b) => b.library_status === "want_to_read" && !b.archived_at)
    .sort((a, b) => (a.queue_rank ?? 1e9) - (b.queue_rank ?? 1e9) || a.created_at.localeCompare(b.created_at));
}

interface RowProps {
  book: Book;
  index: number;
  count: number;
  isPublic: boolean;
  lastPublic: boolean;
  canMove: boolean;
  highlight: boolean;
  moving: boolean;
  pub: PublicView | null;
  onMove: (from: number, to: number) => void;
  onToggleHidden: (b: Book) => void;
  onMoving: (id: string | null) => void;
}

const WishRow = memo(function WishRow({ book: b, index: i, count, isPublic, lastPublic, canMove, highlight, moving, pub, onMove, onToggleHidden, onMoving }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: b.id, disabled: !canMove });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const [pos, setPos] = useState("");
  const moveRef = useRef<HTMLButtonElement>(null);
  // After Move or Cancel, focus goes back to this row's "Move…" button (wherever the row is now).
  const refocus = useRef(false);
  useEffect(() => {
    if (moving || !refocus.current) return;
    refocus.current = false;
    moveRef.current?.focus({ preventScroll: true });
  }, [moving]);
  const place = isPublic ? pub?.books.get(b.id) : undefined;
  const close = () => { refocus.current = true; onMoving(null); };
  const submitMove = () => {
    const to = parsePosition(pos, count);
    if (to === null) return;
    close();
    onMove(i, to);
  };
  return (
    <li ref={setNodeRef} style={style} id={`wish-${b.id}`}
      className={`wish${isDragging ? " dragging" : ""}${lastPublic ? " last-public" : ""}${highlight ? " just-moved" : ""}`}>
      <span className="wish-rank" aria-hidden>{i + 1}</span>
      <button type="button" ref={setActivatorNodeRef} className="wish-grip" disabled={!canMove}
        aria-label={`Drag ${b.title} (now #${i + 1})`} title="Drag to reorder" {...attributes} {...listeners}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 3h2v2H5zM9 3h2v2H9zM5 7h2v2H5zM9 7h2v2H9zM5 11h2v2H5zM9 11h2v2H9z" fill="currentColor" /></svg>
      </button>
      <span className="wish-cover">{b.cover_url ? <img src={b.cover_url} alt="" loading="lazy" decoding="async" /> : null}</span>
      <span className="wish-main">
        <Link to={`/desk/library/${b.id}`} className="wish-title">{b.title}</Link>
        <span className="small muted wish-author">{authorsText(b.authors, b.author_unknown)}</span>
        {isPublic && <PublicLink compact href={place ? publicPlaceUrl(place) : publicBookUrl(b.title, true)} />}
      </span>
      {/* Grid cells on a wide screen; one row under the book on a phone. */}
      <span className="wish-foot">
      <span className="wish-tags">
        {b.public_hidden ? <Badge tone="amber">Hidden</Badge> : isPublic ? <Badge tone="green">Public</Badge> : null}
      </span>
      {moving ? (
        <form className="wish-moveto" onSubmit={(e) => { e.preventDefault(); submitMove(); }}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}>
          <label htmlFor={`moveto-${b.id}`} className="small">Move to #</label>
          <input id={`moveto-${b.id}`} type="number" inputMode="numeric" min={1} max={count} value={pos} autoFocus
            onChange={(e) => setPos(e.target.value)} placeholder={`1–${count}`} aria-describedby={`moveto-hint-${b.id}`} />
          <span id={`moveto-hint-${b.id}`} className="sr-only">A number from 1 to {count}</span>
          <button type="submit" className="btn sm primary" disabled={parsePosition(pos, count) === null}>Move</button>
          <button type="button" className="btn sm ghost" onClick={close}>Cancel</button>
        </form>
      ) : (
        <span className="wish-actions">
          <button type="button" className="btn ghost sm" onClick={() => onMove(i, 0)} disabled={!canMove || i === 0} aria-label={`Move ${b.title} to the top`}>Top</button>
          <button type="button" className="btn ghost sm" onClick={() => onMove(i, i - 1)} disabled={!canMove || i === 0} aria-label={`Move ${b.title} up`}>↑</button>
          <button type="button" className="btn ghost sm" onClick={() => onMove(i, i + 1)} disabled={!canMove || i === count - 1} aria-label={`Move ${b.title} down`}>↓</button>
          <button type="button" ref={moveRef} className="btn ghost sm" onClick={() => { setPos(String(i + 1)); onMoving(b.id); }} disabled={!canMove || count < 2}
            aria-label={`Move ${b.title} to a position`}>Move…</button>
          <button type="button" className="btn ghost sm" onClick={() => onToggleHidden(b)}>{b.public_hidden ? "Show" : "Hide"}</button>
        </span>
      )}
      </span>
    </li>
  );
});

export function Wishlist() {
  const toast = useToast();
  const { data, error, refresh } = useQuery(queries.books.key, queries.books.fetch);
  const { view: pub } = usePublicView();
  const serverOrder = useMemo(() => ordered(data?.items ?? []), [data]);
  // Reordering sends the whole wishlist, so only allow it when every book came back.
  const complete = isComplete(data);
  const [order, setOrder] = useState<Book[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [placement, setPlacement] = useState<Placement>({ at: "bottom" });
  const timer = useRef<number | undefined>(undefined);
  // The order waiting to be sent, and a count of changes so an older save finishing can't
  // throw away a newer change that is still waiting.
  const pending = useRef<Book[] | null>(null);
  const changes = useRef(0);
  const list = order ?? serverOrder;
  const listRef = useRef(list);
  listRef.current = list;
  const completeRef = useRef(complete);
  completeRef.current = complete;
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

  const save = useCallback((next: Book[], now = false) => {
    changes.current += 1;
    pending.current = next;
    setOrder(next);
    window.clearTimeout(timer.current);
    if (now) void flush();
    else timer.current = window.setTimeout(() => void flush(), 700);
  }, [flush]);

  // Show where a book went: scroll it into view and flash it.
  const reveal = useCallback((id: string) => {
    setHighlight(id);
    window.setTimeout(() => setHighlight((h) => (h === id ? null : h)), 2600);
  }, []);
  useEffect(() => {
    if (!highlight) return;
    const el = document.getElementById(`wish-${highlight}`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlight, list]);

  const move = useCallback((from: number, to: number) => {
    const cur = listRef.current;
    if (!completeRef.current || to < 0 || to >= cur.length || from === to || from < 0) return;
    const book = cur[from];
    save(moveItem(cur, from, to));
    setAnnounce(`${book.title} moved to #${to + 1}.`);
    // A long jump (Top, Move to…) is easy to lose track of; a step of one is in plain sight.
    if (Math.abs(to - from) > 1) reveal(book.id);
  }, [save, reveal]);

  const toggleHidden = useCallback(async (b: Book) => {
    try {
      await api.books.patch(b.id, { public_hidden: !b.public_hidden, version: b.version });
      invalidate("books");
      await refreshRef.current();
    } catch (e) {
      toastRef.current.fail(e);
      if (isConflict(e)) invalidate("books");
    }
  }, []);

  // ?add=1 (from the quick-jump palette) opens the add dialog.
  useEffect(() => {
    if (!params.has("add")) return;
    setAdding(true);
    setParams((cur) => { const p = new URLSearchParams(cur); p.delete("add"); return p; }, { replace: true });
  }, [params, setParams]);

  const added = async (res: AddedBook) => {
    if (res.library_status !== "want_to_read" || res.archived_at) {
      const where = res.archived_at ? "archived" : LIBRARY_STATUS_LABEL[res.library_status].toLowerCase();
      toast.notify(`“${res.title}” is already in your library (${where}), so it wasn't added to the wishlist.`);
      invalidate("books");
      return;
    }
    // Without the whole list loaded the order can't be sent: a new book goes to the bottom and
    // one already on the list stays where it is.
    if (res.existing && !completeRef.current) {
      toast.notify(`“${res.title}” is already on your wishlist.`);
      reveal(res.id);
      return;
    }
    const others = listRef.current.filter((b) => b.id !== res.id);
    const index = completeRef.current ? placementIndex(placement, others.length) : others.length;
    const next = insertAt(others, res, index);
    const where = placementText(index, next.length);
    toast.notify(res.existing ? `“${res.title}” was already on your wishlist; moved it ${where.replace(/^at /, "to ")}.` : `Added “${res.title}” ${where}.`);
    setAnnounce(`${res.title} added ${where}.`);
    reveal(res.id);
    if (index === others.length && !res.existing) {
      // A new book already sorts last; just show it while the list reloads.
      setOrder(next);
      invalidate("books");
      await refreshRef.current();
      if (!pending.current) setOrder(null);
    } else {
      save(next, true);
    }
  };

  const sensors = useSensors(
    // A few pixels of movement before a drag starts, so a tap on the handle is still a tap.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = useMemo(() => list.map((b) => b.id), [list]);
  const [dragging, setDragging] = useState<string | null>(null);
  const onDragStart = (e: DragStartEvent) => { setDragging(String(e.active.id)); setMovingId(null); };
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    if (!e.over || e.active.id === e.over.id) return;
    move(ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
  };
  const titleOf = (id: string | number) => list.find((b) => b.id === String(id))?.title ?? "this book";
  const placeOf = (id: string | number) => ids.indexOf(String(id)) + 1;
  const announcements = {
    onDragStart: ({ active }: { active: { id: string | number } }) => `Picked up ${titleOf(active.id)}, now #${placeOf(active.id)}.`,
    onDragOver: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over ? `${titleOf(active.id)} would move to #${placeOf(over.id)}.` : `${titleOf(active.id)} is outside the list.`,
    onDragEnd: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over ? `${titleOf(active.id)} moved to #${placeOf(over.id)}.` : `${titleOf(active.id)} was dropped where it was.`,
    onDragCancel: ({ active }: { active: { id: string | number } }) => `Stopped moving ${titleOf(active.id)}; it stays at #${placeOf(active.id)}.`,
  };
  const screenReaderInstructions = { draggable: "To move a book, press Space, use the up and down arrows, then press Space again to drop it, or Escape to cancel." };

  const posInput = useRef<HTMLInputElement>(null);
  const openAdd = () => { setPlacement({ at: "bottom" }); setAdding(true); };
  const posMax = list.length + 1;

  let shown = 0;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Wishlist</h1>
          <p>Books you want to read, in reading order. The first {PUBLIC_COUNT} that aren't hidden appear as “The next ten” on <a href={publicHome} target="_blank" rel="noreferrer">your public site ↗</a>. You can also reorder the next ten, with a live preview, in <Link to="/desk/public">Public site → Edit site</Link>.</p>
        </div>
        <div className="row">
          <button type="button" className="btn primary" onClick={openAdd}>+ Add a book</button>
          <span className="small muted" aria-live="polite">{saving ? "Saving order…" : order ? "Order changed" : ""}</span>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{announce}</p>

      {data && !complete && (
        <p className="notice error">Only part of your library loaded, so reordering is off until it loads in full. <button type="button" className="btn ghost sm" onClick={() => void refresh()}>Try again</button></p>
      )}
      {!data ? (error ? <LoadError what="your wishlist" error={error} onRetry={refresh} /> : <p className="muted">Loading…</p>) : list.length === 0 ? (
        <Empty title="Your wishlist is empty">
          Books you want to read go here, in the order you'll read them.
          <div><button type="button" className="btn" style={{ marginTop: "0.75rem" }} onClick={openAdd}>Add a book</button></div>
        </Empty>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}
          accessibility={{ announcements, screenReaderInstructions }}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ol className={`wishlist${dragging ? " is-sorting" : ""}`} aria-label="Wishlist in reading order">
              {list.map((b, i) => {
                const isPublic = !b.public_hidden && shown < PUBLIC_COUNT;
                if (isPublic) shown++;
                const lastPublic = isPublic && shown === PUBLIC_COUNT;
                return (
                  <WishRow key={b.id} book={b} index={i} count={list.length} isPublic={isPublic} lastPublic={lastPublic}
                    canMove={complete} highlight={highlight === b.id} moving={movingId === b.id} pub={pub}
                    onMove={move} onToggleHidden={toggleHidden} onMoving={setMovingId} />
                );
              })}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      <AddBookDialog open={adding} onClose={() => setAdding(false)} onAdded={added} title="Add a book to your wishlist" wishlist>
        {list.length > 0 && <fieldset className="put-at">
          <legend>Put it at</legend>
          <label className="check"><input type="radio" name="put-at" checked={placement.at === "top"} disabled={!complete} onChange={() => setPlacement({ at: "top" })} /> The top (next up)</label>
          <label className="check">
            <input type="radio" name="put-at" checked={placement.at === "position"} disabled={!complete}
              onChange={() => { setPlacement({ at: "position", n: Number.NaN }); posInput.current?.focus(); }} /> Position
            <input ref={posInput} type="number" inputMode="numeric" min={1} max={posMax} aria-label="Position number" className="put-at-n" disabled={!complete}
              value={placement.at === "position" && Number.isFinite(placement.n) ? placement.n : ""} placeholder={`1–${posMax}`}
              onFocus={() => { if (placement.at !== "position") setPlacement({ at: "position", n: Number.NaN }); }}
              onChange={(e) => setPlacement({ at: "position", n: e.target.value === "" ? Number.NaN : Number(e.target.value) })} />
          </label>
          <label className="check"><input type="radio" name="put-at" checked={placement.at === "bottom"} onChange={() => setPlacement({ at: "bottom" })} /> The bottom</label>
          {!complete && <span className="hint">Only the bottom while part of your library is still loading.</span>}
          {complete && (placement.at === "position" && !Number.isFinite(placement.n)
            ? <span className="hint">Type a place from 1 to {posMax}. Left blank, the book goes at the bottom.</span>
            : <span className="hint">The first {PUBLIC_COUNT} books that aren't hidden show on your public site.</span>)}
        </fieldset>}
      </AddBookDialog>
    </>
  );
}
