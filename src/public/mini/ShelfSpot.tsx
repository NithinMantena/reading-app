import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/motion";
import { MINI_VIEW, MiniNithin, type MiniHandle } from "./MiniNithin";
import { join } from "./presence";
import { SHELF, shelfFrame, shelfStill, TIP, type ShelfFrame } from "./shelf";
import "./mini.css";

/**
 * Mini Nithin at the end of the "Further along the shelf" row, holding up the last book as it
 * tips over onto him. Rendered by Spines inside the last book's list item, so he moves with it in
 * every layout, including the row that scrolls sideways on a phone.
 *
 * Less going on than the home page cameo: when he first comes into view the book tips and he
 * catches it; after that he strains, sweats and glances at you, only while he is in the window.
 * He gives way to any Mini Nithin of a better rank that is on screen (see presence.ts); while he is
 * away the book stands up straight. For readers who prefer reduced motion he simply holds it.
 */
const RESTING = shelfStill().pose;

export default function ShelfSpot() {
  const figRef = useRef<HTMLDivElement | null>(null);
  const miniRef = useRef<MiniHandle | null>(null);

  useEffect(() => {
    const fig = figRef.current;
    const mini = miniRef.current;
    const item = fig?.closest<HTMLElement>(".nn-spine") ?? null;
    if (!fig || !mini || !item) return;
    const still = prefersReducedMotion();

    let alive = true;
    let allowed = false;
    let inView = false;
    /** When the current showing started (performance.now()), or null while he is away. */
    let since: number | null = null;
    let raf = 0;
    let beat = 0;

    const draw = (frame: ShelfFrame) => {
      mini.set(frame.pose);
      item.style.setProperty("--held", frame.lean.toFixed(2));
    };

    const away = () => {
      since = null;
      fig.classList.remove("is-on");
      item.classList.remove("is-held");
      item.style.removeProperty("--held");
    };

    const tick = (now: number) => {
      raf = 0;
      if (!alive || since === null) return;
      // Once he has caught it, every other frame is plenty.
      const t = (now - since) / 1000;
      if (t < TIP.loop || ++beat % 2 === 0) draw(shelfFrame(t));
      if (inView) raf = requestAnimationFrame(tick);
    };

    const update = () => {
      if (!alive) return;
      if (!allowed) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        away();
        return;
      }
      if (since === null) {
        // He arrives as the shelf comes into view, so that the tip is seen.
        if (!inView) return;
        since = performance.now();
        item.classList.add("is-held");
        fig.classList.add("is-on");
        draw(still ? shelfStill() : shelfFrame(0));
      }
      if (!still && inView && !raf) raf = requestAnimationFrame(tick);
    };

    const seat = join(1, (ok) => {
      allowed = ok;
      update();
    });

    let watch: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      watch = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        inView = entry.isIntersecting;
        seat.report(inView);
        update();
      });
      watch.observe(mini.svg ?? fig);
    } else {
      inView = true;
      seat.report(true);
      update();
    }

    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      watch?.disconnect();
      seat.leave();
      away();
    };
  }, []);

  const u = SHELF.unit;
  return (
    <div className="nn-shelfmini" ref={figRef} style={{ transform: `translateX(${(SHELF.feet * u).toFixed(1)}px)` }}>
      <MiniNithin
        ref={miniRef}
        size={100 * u}
        pose={RESTING}
        style={{ position: "absolute", left: `${(MINI_VIEW.x * u).toFixed(2)}px`, top: `${(MINI_VIEW.y * u).toFixed(2)}px` }}
      />
    </div>
  );
}
