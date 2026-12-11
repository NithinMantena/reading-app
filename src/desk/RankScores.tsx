// "Rank my books", once every book is placed: one list of his books, best first, that he drags
// into order (mouse, touch or keyboard). Each row shows the old score and the new score that
// follows from where the book sits, updating live while he drags. Above it, how many books get
// each score. New scores become his ratings only when he presses Apply; the server recomputes
// from the saved ranking, saves every rating it replaces, and refuses if the ranking changed.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { api, ApiClientError } from "../lib/api";
import type { Book, RankScoresResponse } from "../lib/types";
import { useToast } from "../components/Toast";
import { checkCounts, countsFromShares, DEFAULT_SHARES, meanScore, nudgeCount, scoreAt, SCORE_TIERS, TIER_MEANING } from "@shared/rankScores";
import { fmt } from "./rankConsistency";

export interface RankScoreBoardProps {
  /** The ranked book ids, best first. */
  order: string[];
  byId: Map<string, Book>;
  /** True while a ranking change is still being saved. */
  saving: boolean;
  canUndo: boolean;
  onMove: (from: number, to: number) => void;
  onUndo: () => void;
  /** Called after scores are written, so the page can reload ratings. */
  onApplied: () => void;
  /** For tests: skip loading from the server. */
  initial?: RankScoresResponse | null;
}

/** How many books get each score: the applied split if it still fits, otherwise the shares. */
function splitFor(n: number, data: RankScoresResponse | null): number[] {
  if (data?.scoring && !checkCounts(data.scoring.counts, n)) return data.scoring.counts;
  return countsFromShares(n, data?.scoring?.shares ?? DEFAULT_SHARES);
}

interface RowProps {
  id: string;
  rank: number;
  title: string;
  old: number | null;
  next: number;
  dragging: boolean;
}

function Row({ id, rank, title, old, next, dragging }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const changed = old === null || old !== next;
  return (
    <li ref={setNodeRef} style={style} className={`score-row${isDragging ? " is-dragging" : ""}${dragging && !isDragging ? " is-other" : ""}`}>
      <button type="button" ref={setActivatorNodeRef} className="score-handle" aria-label={`Drag ${title} (now #${rank})`} {...attributes} {...listeners}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 3h2v2H5zM9 3h2v2H9zM5 7h2v2H5zM9 7h2v2H9zM5 11h2v2H5zM9 11h2v2H9z" fill="currentColor" /></svg>
      </button>
      <span className="score-rank">{rank}</span>
      <Link to={`/desk/library/${id}`} className="score-title">{title}</Link>
      <span className="score-old" title="Old score">{old === null ? "–" : fmt(old)}</span>
      <span className={`score-new${changed ? " is-changed" : ""}`} title="New score">{fmt(next)}</span>
    </li>
  );
}

export function RankScoreBoard({ order, byId, saving, canUndo, onMove, onUndo, onApplied, initial }: RankScoreBoardProps) {
  const toast = useToast();
  const [data, setData] = useState<RankScoresResponse | null>(initial ?? null);
  const [counts, setCounts] = useState<number[] | null>(() => splitFor(order.length, initial ?? null));
  const [busy, setBusy] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const n = order.length;
  const orderKey = order.join(",");

  const load = useCallback(async () => {
    try {
      setData(await api.ranking.scores());
    } catch (e) {
      toast.fail(e, "Could not load your scores");
    }
  }, [toast]);

  // Reload (old scores, saved version) once each change to the order has been saved.
  useEffect(() => {
    if (saving || initial !== undefined) return;
    const t = window.setTimeout(() => void load(), 300);
    return () => window.clearTimeout(t);
  }, [orderKey, saving, load, initial]);

  // Keep the split in step with the number of books and the applied scores.
  useEffect(() => {
    setCounts((prev) => (prev && !checkCounts(prev, n) && !data?.scoring ? prev : splitFor(n, data)));
  }, [n, data]);

  const oldScore = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const b of data?.proposal?.books ?? []) m.set(b.id, b.original_rating);
    return (id: string) => (m.has(id) ? m.get(id)! : byId.get(id)?.rating ?? null);
  }, [data, byId]);
  const currentRating = (id: string) => byId.get(id)?.rating ?? null;

  // While dragging, show every row's rank and score as if the book were dropped where it is now.
  const projected = useMemo(() => {
    if (!activeId || !overId || activeId === overId) return order;
    const from = order.indexOf(activeId), to = order.indexOf(overId);
    return from < 0 || to < 0 ? order : arrayMove(order, from, to);
  }, [order, activeId, overId]);
  const position = useMemo(() => new Map(projected.map((id, i) => [id, i])), [projected]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragStart = (e: DragStartEvent) => { setActiveId(String(e.active.id)); setOverId(String(e.active.id)); };
  const onDragOver = (e: DragOverEvent) => setOverId(e.over ? String(e.over.id) : null);
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    setOverId(null);
    if (!e.over || e.active.id === e.over.id) return;
    onMove(order.indexOf(String(e.active.id)), order.indexOf(String(e.over.id)));
  };
  const onDragCancel = () => { setActiveId(null); setOverId(null); };
  const titleOf = (id: string | number) => byId.get(String(id))?.title ?? "this book";
  const placeOf = (id: string | number) => order.indexOf(String(id)) + 1;
  const announcements = {
    onDragStart: ({ active }: { active: { id: string | number } }) => `Picked up ${titleOf(active.id)}, now #${placeOf(active.id)}.`,
    onDragOver: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over ? `${titleOf(active.id)} would move to #${placeOf(over.id)}.` : `${titleOf(active.id)} is outside the list.`,
    onDragEnd: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over ? `${titleOf(active.id)} moved to #${placeOf(over.id)}.` : `${titleOf(active.id)} stayed where it was.`,
    onDragCancel: ({ active }: { active: { id: string | number } }) => `Move cancelled. ${titleOf(active.id)} stayed where it was.`,
  };
  const screenReaderInstructions = { draggable: "Press space or enter to pick up a book, use the arrow keys to move it, and press space or enter again to drop it." };

  if (!counts || checkCounts(counts, n)) return <p className="muted">Loading…</p>;
  const newScore = (id: string) => scoreAt(position.get(id) ?? 0, counts);
  const changes = order.filter((id) => currentRating(id) !== scoreAt(order.indexOf(id), counts)).length;
  const suggested = countsFromShares(n, data?.scoring?.shares ?? DEFAULT_SHARES);
  const isSuggested = counts.every((c, k) => c === suggested[k]);
  const ready = !!data && data.complete && data.ranking_version !== null && !saving && !busy;

  const apply = async () => {
    if (!data || data.ranking_version === null) return;
    const msg = `Set ${changes} ${changes === 1 ? "rating" : "ratings"} to the new scores? Your public site will show them. Every rating that changes is saved first, so your old scores are kept.`;
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      const res = await api.ranking.applyScores({ counts, ranking_version: data.ranking_version });
      toast.notify(`${res.changed} ${res.changed === 1 ? "rating" : "ratings"} set to the new scores`);
      onApplied();
      await load();
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 409) {
        toast.notify("Your order changed since the scores loaded, so they were refreshed. Check them and press Apply again.");
        await load();
      } else toast.fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card score-board" aria-labelledby="score-board">
      <div className="spread">
        <h2 id="score-board" style={{ margin: 0 }}>Your books and scores</h2>
        <button type="button" className="btn ghost sm" onClick={onUndo} disabled={!canUndo}>Undo</button>
      </div>
      <p className="small muted">Drag a book by its handle to move it. The new score follows its place in the list.</p>

      <div className="score-dist" role="table" aria-label="How many books get each score">
        <div role="row" className="score-dist-row">
          <span role="rowheader" className="score-dist-head">Score</span>
          {SCORE_TIERS.map((s) => <span role="cell" key={s} className="score-dist-score" title={TIER_MEANING[s] ?? undefined}>{fmt(s)}</span>)}
        </div>
        <div role="row" className="score-dist-row">
          <span role="rowheader" className="score-dist-head">Books</span>
          {counts.map((c, k) => <span role="cell" key={SCORE_TIERS[k]} className="score-dist-count">{c}</span>)}
        </div>
      </div>
      <details className="score-cuts">
        <summary className="small">Change how many books get each score (average {fmt(Math.round((meanScore(counts) ?? 0) * 100) / 100)})</summary>
        <table className="rank-tiers">
          <tbody>
            {SCORE_TIERS.map((score, k) => (
              <tr key={score}>
                <td className="rank-tier-score">{fmt(score)}</td>
                <td className="rank-tier-count">{counts[k]}</td>
                <td className="rank-tier-btns">
                  <button type="button" className="btn ghost sm" aria-label={`One fewer book at ${fmt(score)}`} disabled={counts[k] === 0 || busy} onClick={() => setCounts(nudgeCount(counts, k, -1))}>−</button>
                  <button type="button" className="btn ghost sm" aria-label={`One more book at ${fmt(score)}`} disabled={busy} onClick={() => setCounts(nudgeCount(counts, k, 1))}>+</button>
                </td>
                <td className="small muted">{TIER_MEANING[score] ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isSuggested && <button type="button" className="btn ghost sm" onClick={() => setCounts(suggested)}>Reset</button>}
      </details>

      <div className="score-head" aria-hidden="true"><span /><span>#</span><span>Book</span><span>Old</span><span>New</span></div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel} accessibility={{ announcements, screenReaderInstructions }}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ol className="score-list">
            {order.map((id) => (
              <Row key={id} id={id} rank={(position.get(id) ?? 0) + 1} title={byId.get(id)?.title ?? "Unknown book"}
                old={oldScore(id)} next={newScore(id)} dragging={activeId !== null} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      <div className="score-apply">
        <span className="small">{changes === 0 ? "Your ratings already match these scores." : `${changes} ${changes === 1 ? "rating changes" : "ratings change"}. Old scores are kept.`}</span>
        <button type="button" className="btn primary" disabled={!ready || changes === 0} onClick={() => void apply()}>
          {busy ? "Applying…" : saving ? "Saving order…" : "Apply new scores"}
        </button>
      </div>
    </section>
  );
}
