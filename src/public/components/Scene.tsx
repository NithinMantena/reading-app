import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FactoryLoop } from "../reviews/focus/Loop";
import { GROUNDS } from "../scenes/grounds";
import type { SceneArt } from "../scenes/kit";
import type { PublicBook } from "../types";
import { Cover } from "./Cover";
import { useBookPalette } from "./Wash";

export function hasScene(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(GROUNDS, slug);
}

// The drawings are a file of their own, fetched once, the first time a scene is shown.
let drawings: Record<string, SceneArt> | null = null;
let fetching: Promise<void> | null = null;

/** Fetches the drawings, once. Also called ahead of time, so a book opens with its scene in place. */
export function fetchDrawings(): Promise<void> {
  fetching ??= import("../scenes/art").then(
    (mod) => {
      drawings = mod.SCENES;
    },
    () => {
      fetching = null; // offline, or a stale build: the ground colour stays, and the next scene tries again
    },
  );
  return fetching;
}

function useDrawing(slug: string): string {
  const [, arrived] = useState(drawings !== null);
  useEffect(() => {
    if (drawings) return;
    let live = true;
    void fetchDrawings().then(() => live && arrived(drawings !== null));
    return () => {
      live = false;
    };
  }, []);
  return drawings?.[slug]?.art ?? "";
}

/** A book's animated scene. It only moves while it is on screen. */
function Scene({ slug }: { slug: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.classList.remove("is-off");
      return;
    }
    const watch = new IntersectionObserver((entries) => el.classList.toggle("is-off", !entries[entries.length - 1].isIntersecting), { rootMargin: "60px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const art = useDrawing(slug);
  return (
    <span ref={ref} className="sc is-off" data-scene={slug} aria-hidden="true" style={{ background: GROUNDS[slug] }}>
      <svg viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" focusable="false" dangerouslySetInnerHTML={{ __html: art }} />
    </span>
  );
}

/** A book with no scene yet: its cover, large, on a ground taken from the cover's own colour. */
function Still({ book, hero = false }: { book: PublicBook; hero?: boolean }) {
  const { palette } = useBookPalette(book);
  const style = { "--g-h": palette.h, "--g-s": `${Math.min(70, Math.max(24, palette.s))}%` } as CSSProperties;
  return (
    <span className="ft-still" style={style}>
      <span className="ft-still__cover">
        <Cover book={book} size="L" decorative={!hero} eager={hero} hero={hero} tilt={false} />
      </span>
    </span>
  );
}

/** Focus has a film in place of a drawing: the chip factory, washed pale, with the book standing in the middle. */
function Factory({ book, hero = false }: { book: PublicBook; hero?: boolean }) {
  return (
    <span className="ft-still ft-still--film">
      <FactoryLoop />
      <span className="ft-still__cover">
        <Cover book={book} size="L" decorative={!hero} eager={hero} hero={hero} tilt={false} />
      </span>
    </span>
  );
}

/** The picture that stands for a book: its scene when it has one, otherwise its cover at rest. */
export function BookPicture({ book, hero = false }: { book: PublicBook; hero?: boolean }) {
  if (book.slug === "focus") return <Factory book={book} hero={hero} />;
  return hasScene(book.slug) ? <Scene slug={book.slug} /> : <Still book={book} hero={hero} />;
}
