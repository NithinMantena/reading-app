import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/motion";
import { MINI_VIEW, MiniNithin, type MiniHandle } from "./MiniNithin";
import { join } from "./presence";
import { SHELF, shelfFrame, shelfStill, SLAM, TIP, type ShelfFrame } from "./shelf";
import "./mini.css";

/**
 * Mini Nithin at the end of the "Further along the shelf" row, holding up the last book as it
 * tips over onto him. Rendered by Spines inside the last book's list item, so he moves with it in
 * every layout, including the row that scrolls sideways on a phone.
 *
 * Less going on than the home page cameo: when he first comes into view the book tips and he
 * catches it; he strains, sweats and glances at you for a quarter of a minute, then slams it back
 * into place and stands beside it, happy, from then on (for the rest of the visit: the struggle is
 * only for the first viewing). The scene's clock runs only while he is in the window, so the slam
 * is never missed. He gives way to any Mini Nithin of a better rank that is on screen (see
 * presence.ts); while he is away the book stands up straight. For readers who prefer reduced
 * motion he simply holds it.
 */
const RESTING = shelfStill().pose;

/** Whether he has put the book back during this visit. */
let settled = false;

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
    /** How far into the scene he is, in seconds seen, or null while he is away. */
    let clock: number | null = null;
    let last = 0;
    let raf = 0;
    let beat = 0;

    const draw = (frame: ShelfFrame) => {
      mini.set(frame.pose);
      // Once the book is back it is an ordinary book again.
      const held = still || clock === null || clock < SLAM.end;
      item.classList.toggle("is-held", held);
      if (held) item.style.setProperty("--held", frame.lean.toFixed(2));
      else item.style.removeProperty("--held");
    };

    const away = () => {
      clock = null;
      fig.classList.remove("is-on");
      item.classList.remove("is-held");
      item.style.removeProperty("--held");
    };

    const tick = (now: number) => {
      raf = 0;
      if (!alive || clock === null) return;
      // Only time in the window counts, and a stalled tab does not skip ahead.
      if (last) clock += Math.min(now - last, 100) / 1000;
      last = now;
      const t = clock;
      if (t >= SLAM.end) settled = true;
      // Outside the tip and the slam, every other frame is plenty.
      if (t < TIP.loop || (t >= SLAM.start && t < SLAM.end) || ++beat % 2 === 0) draw(shelfFrame(t));
      if (inView) raf = requestAnimationFrame(tick);
      else last = 0;
    };

    const update = () => {
      if (!alive) return;
      if (!allowed) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        away();
        return;
      }
      if (clock === null) {
        // He arrives as the shelf comes into view, so that the tip is seen. Once he has put the
        // book back he is simply standing there.
        if (!inView) return;
        clock = settled ? SLAM.end : 0;
        last = 0;
        fig.classList.add("is-on");
        draw(still ? shelfStill() : shelfFrame(clock));
      }
      if (!still && inView && !raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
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
