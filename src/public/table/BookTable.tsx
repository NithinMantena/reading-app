import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from "react";
import { Arrow } from "../components/Bits";
import { Cover } from "../components/Cover";
import { TLink } from "../components/TLink";
import { byline, formatRating, pickOne, shownRating } from "../lib/books";
import { paletteFromSeed } from "../lib/color";
import { prefersReducedMotion } from "../lib/motion";
import type { PublicBook, PublicSite } from "../types";
import { Camera, type View } from "./camera";
import { layTable, tableBooks, tableTopics, yearNames, type Arrangement, type TableBook, type TableLayout } from "./layout";
import { chance } from "./pack";

export function bookLabel(book: PublicBook): string {
  const by = byline(book.authors);
  const rating = shownRating(book);
  return `${book.title}${by ? ` by ${by}` : ""}${book.status === "reading" ? ", reading now" : rating !== null ? `, rated ${formatRating(rating)} out of 10` : ""}`;
}

const keyOf = (how: Arrangement, wide: boolean) => `${how.by}|${how.by === "topics" ? (how.topic ?? "") : ""}|${wide}`;

/** Where the reader had pushed the table, so coming back from a book finds it as it was left. */
let left: { key: string; view: View } | null = null;

/** The whole cover, or both halves of a book lying open. */
export function TableCover({ item }: { item: TableBook }) {
  const { book, open, cover } = item;
  const size = cover > 200 ? "L" : "M";
  if (!open) {
    return (
      <>
        {book.status === "reading" && <span className="bt-ribbon" />}
        <Cover book={book} size={size} decorative tilt={false} />
      </>
    );
  }
  const pal = paletteFromSeed(book.title);
  return (
    <span className="bt-open">
      <span className="bt-open__pages" />
      <span className="bt-open__back" style={{ background: `hsl(${pal.h} ${pal.s}% 30%)` }} />
      <span className="bt-open__front">
        <Cover book={book} size={size} decorative tilt={false} />
      </span>
    </span>
  );
}

/**
 * Every book on one big table: drag to push it around, pinch or use the buttons to zoom, press a
 * book to open it. The better the rating, the larger the book.
 */
export function BookTable({ site, how, onArrange }: { site: PublicSite; how: Arrangement; onArrange: (next: Arrangement) => void }) {
  const items = useMemo(() => tableBooks(site), [site]);
  const years = useMemo(() => yearNames(items), [items]);
  const topics = useMemo(() => tableTopics(items), [items]);
  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const camera = useRef<Camera | null>(null);
  const [wide, setWide] = useState<boolean | null>(null);
  const cache = useRef<{ items: TableBook[]; made: Map<string, TableLayout> }>({ items, made: new Map() });

  const key = wide === null ? null : keyOf(how, wide);
  const layout = useMemo(() => {
    if (wide === null || key === null) return null;
    if (cache.current.items !== items) cache.current = { items, made: new Map() };
    const known = cache.current.made.get(key);
    if (known) return known;
    const made = layTable(items, how, wide);
    cache.current.made.set(key, made);
    return made;
    // `how` is covered by the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, key]);

  // The camera, once, and the table's shape: laid out lengthways on a phone, sideways on a screen.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const world = worldRef.current;
    if (!stage || !world) return;
    const cam = new Camera(stage, world, (view) => {
      if (left) left.view = view;
    });
    camera.current = cam;
    setWide(cam.wide);
    const watch = new ResizeObserver(() => {
      if (!cam.measure()) return;
      setWide(cam.wide);
      cam.jump(cam.view);
    });
    watch.observe(stage);
    return () => {
      watch.disconnect();
      cam.destroy();
      camera.current = null;
    };
  }, []);

  const target = (cam: Camera, l: TableLayout): View => {
    if (how.by === "all") return cam.opening();
    if (how.by === "topics" && how.topic && l.labels[0]) return cam.fit(l.labels[0].box, 1.1);
    if (how.by === "years") {
      const label = l.labels.find((x) => x.text === how.year) ?? (cam.wide ? undefined : l.labels[0]);
      if (label) return cam.fit(label.box, 1.12);
    }
    return cam.fit(l.bounds, 0.99);
  };

  const shown = useRef<string | null>(null);
  const shownYear = useRef<string | null>(null);
  const [moving, setMoving] = useState(false);
  const year = how.by === "years" ? how.year : null;
  useLayoutEffect(() => {
    const cam = camera.current;
    if (!cam || !layout || key === null) return;
    cam.setArea(layout.bounds);
    const before = shown.current;
    shown.current = key;
    if (before === null) {
      shownYear.current = year;
      const back = left?.key === key ? left.view : null;
      left = { key, view: cam.view };
      cam.jump(back ?? target(cam, layout));
      return;
    }
    left = { key, view: cam.view };
    const yearBefore = shownYear.current;
    shownYear.current = year;
    if (before === key) {
      // Another year of the same table; anything else (fresh data) leaves the reader where they are.
      if (yearBefore !== year) cam.fly(target(cam, layout), 900);
      return;
    }
    if (before.split("|")[2] !== key.split("|")[2] || prefersReducedMotion()) {
      cam.jump(target(cam, layout));
      return;
    }
    setMoving(true);
    cam.sweep(target(cam, layout));
    const timer = window.setTimeout(() => setMoving(false), 1300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, key, year]);

  const spot = useMemo(() => new Map(layout?.places.map((p) => [p.o.id, p]) ?? []), [layout]);

  // "Pick one for me": the table slides to a book at random from the ones showing.
  const [picked, setPicked] = useState<PublicBook | null>(null);
  const pickable = useMemo(() => items.filter((i) => spot.has(i.id)), [items, spot]);
  const suggests = useMemo(() => pickOne(pickable.map((i) => i.book)) !== null, [pickable]);
  useEffect(() => setPicked(null), [key]);
  const suggest = () => {
    const book = pickOne(pickable.map((i) => i.book), picked?.slug ?? null);
    const p = book && spot.get(pickable.find((i) => i.book === book)?.id ?? "");
    if (!book || !p) return;
    setPicked(book);
    camera.current?.fly({ x: p.x, y: p.y, z: Math.min(1.1, Math.max(0.55, 170 / p.o.cover)) }, 900);
  };

  // Tabbing to a book brings it to the middle; the arrow keys walk to the nearest one that way.
  const onFocus = (e: FocusEvent) => {
    const p = spot.get((e.target as HTMLElement).dataset.book ?? "");
    const cam = camera.current;
    if (!p || !cam || !(e.target as HTMLElement).matches(":focus-visible")) return;
    cam.fly({ x: p.x, y: p.y, z: Math.max(cam.view.z, Math.min(1, 120 / p.o.cover)) }, 450);
  };
  const onKey = (e: KeyboardEvent) => {
    const cam = camera.current;
    if (!cam) return;
    if (e.key === "+" || e.key === "=") return cam.zoomBy(1.4);
    if (e.key === "-") return cam.zoomBy(1 / 1.4);
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    const here = spot.get((e.target as HTMLElement).dataset.book ?? "");
    if (!dir || !here || e.metaKey || e.altKey || e.ctrlKey) return;
    e.preventDefault();
    let best: string | null = null;
    let score = Infinity;
    for (const [id, p] of spot) {
      const dx = p.x - here.x;
      const dy = p.y - here.y;
      const ahead = dx * dir[0] + dy * dir[1];
      if (ahead < 20) continue;
      const s = ahead + (Math.abs(dx * dir[1]) + Math.abs(dy * dir[0])) * 2.2;
      if (s < score) {
        score = s;
        best = id;
      }
    }
    if (best) stageRef.current?.querySelector<HTMLElement>(`[data-book="${CSS.escape(best)}"]`)?.focus();
  };

  // Pressing the mode you are in goes back to its opening view.
  const pick = (next: Arrangement) => {
    const cam = camera.current;
    if (cam && layout && wide !== null && keyOf(next, wide) === key && (next.by !== "years" || next.year === year)) cam.fly(target(cam, layout));
    else onArrange(next);
  };

  const subRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (subRef.current) subRef.current.scrollLeft = 0;
  }, [how.by]);

  const mode = (by: Arrangement["by"], label: string, next: Arrangement) => (
    <button type="button" className="bt-tab" aria-pressed={how.by === by} onClick={() => pick(next)}>
      {label}
    </button>
  );

  return (
    <>
      {how.by !== "all" && (
        <div className="bt-sub" ref={subRef} role="group" aria-label={how.by === "years" ? "Year" : "Topic"}>
          {how.by === "years"
            ? years.map((y) => (
                <button key={y} type="button" className="bt-tab" aria-pressed={how.year === y} onClick={() => pick({ by: "years", year: y })}>
                  {y}
                </button>
              ))
            : topics.map((t) => (
                <button key={t} type="button" className="bt-tab" aria-pressed={how.topic === t} onClick={() => pick({ by: "topics", topic: how.topic === t ? null : t })}>
                  {t}
                </button>
              ))}
        </div>
      )}
      <div className="bt-modes" role="group" aria-label="Arrange the table">
        {mode("all", "All", { by: "all" })}
        {mode("years", "Years", { by: "years", year: null })}
        {mode("topics", "Topics", { by: "topics", topic: null })}
      </div>
      <div className="bt-zoom">
        <button type="button" aria-label="Zoom out" onClick={() => camera.current?.zoomBy(1 / 1.6)}>
          −
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => camera.current?.zoomBy(1.6)}>
          +
        </button>
      </div>
      <div className={`bt-stage${moving ? " is-arranging" : ""}`} ref={stageRef} onFocus={onFocus} onKeyDown={onKey}>
        <div className="bt-world" ref={worldRef} style={{ visibility: layout ? undefined : "hidden" }}>
          {layout && <div className="bt-board" style={{ left: layout.bounds.x0, top: layout.bounds.y0, width: layout.bounds.x1 - layout.bounds.x0, height: layout.bounds.y1 - layout.bounds.y0 }} />}
          {layout?.labels.map((l) => (
            <div key={l.text} className="bt-label" aria-hidden="true" style={{ fontSize: l.size, transform: `translate(${l.x}px, ${l.y}px)` }}>
              {l.text}
            </div>
          ))}
          {items.map((item) => {
            const p = spot.get(item.id);
            const height = item.cover * 1.5;
            const style: CSSProperties = {
              width: item.w,
              height,
              transform: p ? `translate(${(p.x - item.w / 2).toFixed(1)}px, ${(p.y - item.h / 2).toFixed(1)}px) rotate(${item.rot.toFixed(2)}deg)` : undefined,
              // The place was packed with room for the ribbon, so the tilt is about that taller box.
              transformOrigin: `50% ${(item.h / 2).toFixed(1)}px`,
              transitionDelay: moving ? `${(chance(item.id + how.by) * 0.22).toFixed(3)}s` : undefined,
            };
            return (
              <TLink key={item.id} to={`/books/${item.book.slug}`} morph className="bt-book" data-book={item.id} draggable={false} title={item.book.title} aria-label={bookLabel(item.book)} style={style}>
                <span className="bt-book__in">
                  <TableCover item={item} />
                </span>
              </TLink>
            );
          })}
        </div>
      </div>
      {suggests && (
        <div className="bt-pick">
          {picked && (
            <TLink to={`/books/${picked.slug}`} aria-label={`Open ${bookLabel(picked)}`}>
              <span>{picked.title}</span>
              <Arrow />
            </TLink>
          )}
          <button type="button" onClick={suggest}>
            {picked ? "Another" : "Pick one for me"}
          </button>
          <span className="nn-sr" role="status">
            {picked ? bookLabel(picked) : ""}
          </span>
        </div>
      )}
    </>
  );
}
