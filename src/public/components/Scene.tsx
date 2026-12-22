import { useEffect, useRef, type CSSProperties } from "react";
import { SCENES } from "../scenes/art";
import type { PublicBook } from "../types";
import { Cover } from "./Cover";
import { useBookPalette } from "./Wash";

export function hasScene(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(SCENES, slug);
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
  const scene = SCENES[slug];
  return (
    <span ref={ref} className="sc is-off" data-scene={slug} aria-hidden="true" style={{ background: scene.bg }}>
      <svg viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" focusable="false" dangerouslySetInnerHTML={{ __html: scene.art }} />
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

/** The picture that stands for a book: its scene when it has one, otherwise its cover at rest. */
export function BookPicture({ book, hero = false }: { book: PublicBook; hero?: boolean }) {
  return hasScene(book.slug) ? <Scene slug={book.slug} /> : <Still book={book} hero={hero} />;
}
