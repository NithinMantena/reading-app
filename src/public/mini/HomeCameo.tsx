import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { prefersReducedMotion } from "../lib/motion";
import { cameoRequest } from "./gate";
import { MINI_VIEW, MiniNithin, type MiniHandle } from "./MiniNithin";
import { planStage } from "./layout";
import { join } from "./presence";
import { BEATS, TRAP_HALF, advance, frameAt, frameReturn, frameStill, inHeader, newRun, type Frame, type Stage } from "./timeline";
import "./mini.css";

/**
 * Mini Nithin's entrance on the home page. He pops in beside the site name, walks along the
 * header's bottom edge, opens a trapdoor, drops and catches the double rule by his fingertips,
 * loses his grip one hand at a time, tumbles down the page, lands on the top edge of the latest
 * review's paper, gets up and points at it.
 *
 * How it is put together:
 * - One layer in <body>, positioned in document coordinates, that never takes a pointer event.
 * - Every position comes from the real page, measured at run time and again on resize.
 * - The motion itself is timeline.ts: a pure function of one clock. This file only owns the clock
 *   (including the wait, hanging, until the card is scrolled into view) and writes the result out.
 * - Once per browser session. Afterwards, and for readers who prefer reduced motion, he simply
 *   stands on the card.
 * - He is the first of the places Mini Nithin appears (see presence.ts): while he is in the window,
 *   no other Mini Nithin shows.
 */

const SEEN_KEY = "nn-mini-home";

/** What he says about the card he lands on: he never calls something a review that isn't one yet. */
const SAYS: Record<string, string> = {
  written: "Read this review!",
  coming: "Review coming soon!",
  score: "Look at this one!",
};

interface Anchors {
  site: HTMLElement | null;
  header: HTMLElement;
  brand: HTMLElement;
  nav: HTMLElement | null;
  rule: HTMLElement;
  mast: HTMLElement | null;
  card: HTMLElement;
  aim: HTMLElement | null;
  heading: HTMLElement | null;
  more: HTMLElement | null;
}

function findAnchors(): Anchors | null {
  const header = document.querySelector<HTMLElement>(".nn-header");
  const brand = header?.querySelector<HTMLElement>(".nn-brand") ?? null;
  const rule = document.querySelector<HTMLElement>(".nn-mast__rule");
  const card = document.querySelector<HTMLElement>("[data-mini-card]");
  if (!header || !brand || !rule || !card) return null;
  const band = card.closest<HTMLElement>(".ft-reviews");
  return {
    site: document.querySelector<HTMLElement>(".nn"),
    header,
    brand,
    nav: header.querySelector<HTMLElement>(".nn-nav"),
    rule,
    mast: rule.parentElement,
    card,
    aim: card.querySelector<HTMLElement>(".ft-paper__title"),
    heading: band?.querySelector<HTMLElement>(".ft-head .ft-h2") ?? null,
    more: band?.querySelector<HTMLElement>(".ft-head .ft-go") ?? null,
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The right-hand end of an element's text (its last line), which a block's own box does not tell. */
function textRight(el: HTMLElement): number {
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = range.getClientRects();
    if (rects.length) return rects[rects.length - 1].right;
  } catch {
    // Fall through to the box.
  }
  return el.getBoundingClientRect().right;
}

export default function HomeCameo() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const actorRef = useRef<HTMLDivElement | null>(null);
  const trapRef = useRef<HTMLDivElement | null>(null);
  const belowRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLSpanElement | null>(null);
  const flapRef = useRef<HTMLSpanElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const miniRef = useRef<MiniHandle | null>(null);

  useEffect(() => {
    const request = cameoRequest();
    const root = rootRef.current;
    const actor = actorRef.current;
    const trap = trapRef.current;
    const below = belowRef.current;
    const slot = slotRef.current;
    const flap = flapRef.current;
    const bubble = bubbleRef.current;
    const mini = miniRef.current;
    if (!request || !root || !actor || !below || !trap || !slot || !flap || !bubble || !mini) return;

    let seenBefore = false;
    try {
      seenBefore = window.sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      // Storage may be unavailable; then he simply performs again.
    }
    const mode: "seek" | "still" | "sequence" | "return" =
      request.seek !== null ? "seek" : prefersReducedMotion() ? "still" : request.seen || (seenBefore && !request.replay) ? "return" : "sequence";

    let alive = true;
    let raf = 0;
    let timer = 0;
    let tries = 0;
    let els: Anchors | null = null;
    let stage: Stage | null = null;
    /** Where along the card's top border he lands, as a fraction of its width. */
    let landAt = 0.6;
    let headerBottom = 0;
    let cardTop = 0;
    let bubbleHalf = 60;
    const run = newRun();
    /** The clock for the two modes that do not run the sequence: a frozen moment, or a later visit. */
    let t = request.seek ?? 0;
    let last = 0;
    let marked = false;
    let scrolledForSeek = false;
    let started = false;
    let cardNear = true;
    let cardSettled = false;
    let onCardAlpha = 1;

    // Where he was last drawn, to tell the other places whether he is in the window.
    // Until he is first drawn, count him as on screen: he is about to be.
    const seat = join(0, () => undefined, true);
    let shown: { x: number; y: number; unit: number; opacity: number } | null = null;
    const report = () => {
      if (!shown || shown.opacity < 0.02) {
        seat.report(false);
        return;
      }
      const { x, y, unit } = shown;
      // A generous box: he turns over as he falls.
      const r = 75 * unit;
      const cy = y - 55 * unit;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      seat.report(cy + r > window.scrollY && cy - r < window.scrollY + window.innerHeight && x + r > window.scrollX && x - r < window.scrollX + vw);
    };

    const hide = () => {
      actor.style.opacity = "0";
      trap.style.opacity = "0";
      bubble.style.opacity = "0";
      shown = null;
      report();
    };

    /** Reads the page. False when a part he needs is missing, in which case he stays away. */
    const measure = (): boolean => {
      els = findAnchors();
      if (!els) {
        stage = null;
        hide();
        return false;
      }
      const box = (el: HTMLElement | null) => el?.getBoundingClientRect() ?? null;
      const hr = els.header.getBoundingClientRect();
      const cr = els.card.getBoundingClientRect();
      const more = box(els.more);
      const plan = planStage({
        vw: document.documentElement.clientWidth || window.innerWidth,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        header: hr,
        brand: els.brand.getBoundingClientRect(),
        nav: box(els.nav),
        mast: (els.mast ?? els.rule).getBoundingClientRect(),
        rule: els.rule.getBoundingClientRect(),
        title: null,
        book: null,
        card: cr,
        aim: box(els.aim),
        headEnd: els.heading ? textRight(els.heading) : null,
        moreStart: more && more.width > 0 ? more.left : null,
      });
      plan.stage.fallFrom = stage?.fallFrom ?? null;
      stage = plan.stage;
      landAt = plan.landAt;
      headerBottom = hr.bottom;
      cardTop = cr.top;
      const { unit, unitCard } = stage;
      const half = TRAP_HALF * unit;

      // He is drawn at his largest size and scaled down, never up, so he stays sharp.
      const svg = mini.svg;
      if (svg) {
        svg.style.width = `${(MINI_VIEW.w * unitCard).toFixed(2)}px`;
        svg.style.height = `${(MINI_VIEW.h * unitCard).toFixed(2)}px`;
      }
      actor.style.marginLeft = `${(MINI_VIEW.x * unitCard).toFixed(2)}px`;
      actor.style.marginTop = `${(MINI_VIEW.y * unitCard).toFixed(2)}px`;
      actor.style.transformOrigin = `${(-MINI_VIEW.x * unitCard).toFixed(2)}px ${(-MINI_VIEW.y * unitCard).toFixed(2)}px`;
      trap.style.setProperty("--trap-w", `${(2 * half).toFixed(1)}px`);
      bubble.textContent = SAYS[els.card.dataset.miniCard ?? ""] ?? SAYS.score;
      bubbleHalf = bubble.offsetWidth / 2 || 60;
      const height = els.site?.getBoundingClientRect().height || document.documentElement.scrollHeight;
      root.style.height = `${Math.ceil(height)}px`;
      return true;
    };

    /** The two things that move without a resize: the sticky header and the card (reveal, hover). */
    const follow = (s: Stage, e: Anchors) => {
      const hr = e.header.getBoundingClientRect();
      const cr = e.card.getBoundingClientRect();
      headerBottom = hr.bottom;
      cardTop = cr.top;
      s.floorY = window.scrollY + hr.bottom;
      s.landX = window.scrollX + cr.left + landAt * cr.width;
      s.landY = window.scrollY + cr.top + 1.5;
    };

    /** Keeps him behind the header, so he never covers the menu; free to walk along it when there is room. */
    let clipped = "";
    const clip = (s: Stage, free: boolean) => {
      const next = free ? "none" : `inset(${Math.max(0, Math.round(s.floorY))}px 0 0 0)`;
      if (next !== clipped) below.style.clipPath = clipped = next;
    };

    const paint = (frame: Frame, s: Stage, opacity: number) => {
      actor.style.opacity = opacity.toFixed(3);
      shown = { x: frame.x, y: frame.y, unit: frame.unit, opacity };
      report();
      actor.style.transform = `translate(${frame.x.toFixed(2)}px, ${frame.y.toFixed(2)}px) scale(${(frame.unit / s.unitCard).toFixed(4)})`;
      mini.set(frame.pose);

      const door = frame.trap;
      trap.style.opacity = door.alpha.toFixed(3);
      if (door.alpha > 0) {
        trap.style.transform = `translate(${door.x.toFixed(2)}px, ${door.y.toFixed(2)}px)`;
        flap.style.transform = `rotate(${(-door.open * 98).toFixed(2)}deg)`;
        slot.style.transform = `scaleX(${Math.min(1, door.open * 1.5).toFixed(3)})`;
      }

      const b = frame.bubble;
      // The bubble is his, so it is never shown without him (on a card still fading in, say).
      bubble.style.opacity = (clamp(b * 3, 0, 1) * opacity).toFixed(3);
      if (b > 0) {
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const bx = clamp(frame.x - s.aimSide * 4 * frame.unit, window.scrollX + bubbleHalf + 6, window.scrollX + vw - bubbleHalf - 6);
        const by = frame.y - 105 * frame.unit - 7;
        bubble.style.setProperty("--tail", `${clamp(frame.x - bx, -bubbleHalf + 14, bubbleHalf - 14).toFixed(1)}px`);
        bubble.style.transform = `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) translate(-50%, -100%) scale(${b.toFixed(3)})`;
      }
    };

    const markSeen = () => {
      if (marked) return;
      marked = true;
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        // Not worth a word.
      }
    };

    /** The card has been shown to the reader (it sits in a scroll reveal). */
    const cardShown = (e: Anchors): boolean => !e.card.classList.contains("nn-reveal") || e.card.classList.contains("is-in");

    /** The card is on the page for the reader, with its top border in view. */
    const cardReady = (e: Anchors): boolean => cardShown(e) && cardTop < window.innerHeight - 36 && cardTop > headerBottom + 24;

    /** How visible the card is, so that he fades in with it and never stands on one that is not there yet. */
    const cardAlpha = (e: Anchors): number => {
      if (cardSettled) return 1;
      if (!cardShown(e)) return 0;
      const v = Number.parseFloat(window.getComputedStyle(e.card).opacity);
      if (!Number.isFinite(v) || v > 0.995) {
        cardSettled = true;
        return 1;
      }
      return v;
    };

    /** The thud: the card gives a little under him. A one-off animation, so the
        page's layout is left alone. */
    const thud = (e: Anchors) => {
      if (typeof e.card.animate !== "function") return;
      try {
        e.card.animate([{ transform: "translateY(0)" }, { transform: "translateY(3.5px)", offset: 0.3 }, { transform: "translateY(-1px)", offset: 0.65 }, { transform: "translateY(0)" }], { duration: 320, easing: "ease-out" });
      } catch {
        // Decoration only.
      }
    };

    const step = (now: number) => {
      if (!els || !stage || !els.card.isConnected || !els.header.isConnected || !els.rule.isConnected) {
        if (!measure()) return;
      }
      const s = stage!;
      const e = els!;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      follow(s, e);

      let frame: Frame;
      let opacity = 1;
      onCardAlpha = 1;
      if (mode === "seek") {
        frame = frameAt(t, s);
        if (t >= BEATS.land) onCardAlpha = cardAlpha(e);
      } else if (mode === "still") {
        frame = frameStill(s);
        onCardAlpha = cardAlpha(e);
      } else if (mode === "return") {
        // His little wave waits until the card is there to be seen.
        onCardAlpha = cardAlpha(e);
        if (onCardAlpha > 0.5 && cardTop < window.innerHeight - 20 && cardTop > 0) started = true;
        if (started) t += dt;
        frame = frameReturn(t, s);
      } else {
        const ruleInView = s.ruleY - window.scrollY;
        const hangSeen = ruleInView >= headerBottom - 2 && ruleInView < window.innerHeight;
        const events = advance(run, dt, s, { hangSeen, cardReady: cardReady(e), aboveView: window.scrollY - 12 });
        if (events.caught || run.t >= BEATS.catch) markSeen();
        if (events.landed) thud(e);
        frame = frameAt(run.t, s);
        // Hanging from a rule that has scrolled up under the header: keep him out of sight.
        if (run.t >= BEATS.catch && run.t < BEATS.slip2 && !hangSeen && ruleInView < headerBottom) opacity = 0;
        if (run.t >= BEATS.land) onCardAlpha = cardAlpha(e);
      }
      clip(s, mode === "sequence" ? inHeader(run.t, s) : mode === "seek" && inHeader(t, s));
      paint(frame, s, frame.opacity * opacity * onCardAlpha);

      if (mode === "seek" && !scrolledForSeek) {
        // Bring the frozen moment into view, once, so a screenshot shows it.
        scrolledForSeek = true;
        const y = frame.y - window.scrollY;
        if (y < headerBottom + 30 || y > window.innerHeight - 30) window.scrollTo(0, Math.max(0, frame.y - window.innerHeight * 0.62));
      }
    };

    /** Whether there is anything left to animate right now. */
    const busy = (): boolean => {
      if (!stage) return false;
      if (mode === "still") return onCardAlpha < 1 && cardNear;
      if (mode === "seek") return true;
      if (mode === "sequence" && run.t < BEATS.idle) return true;
      return cardNear;
    };

    let beat = 0;
    const tick = (now: number) => {
      raf = 0;
      if (!alive) return;
      // Idling, every other frame is plenty.
      const idling = mode === "return" || (mode === "sequence" && run.t >= BEATS.idle);
      if (idling && stage && ++beat % 2 === 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      try {
        step(now);
      } catch {
        // He is decoration: on any surprise, leave quietly.
        stage = null;
        hide();
        return;
      }
      if (busy()) raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!alive || raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };

    let resizeFrame = 0;
    const remeasure = () => {
      if (resizeFrame || !alive) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        if (!alive) return;
        if (measure()) kick();
      });
    };

    let sizeWatch: ResizeObserver | null = null;
    let cardWatch: IntersectionObserver | null = null;
    const begin = () => {
      timer = 0;
      if (!alive) return;
      if (!measure()) {
        // The page may still be settling. Look a few more times, then give up for this visit.
        if (++tries < 8) timer = window.setTimeout(begin, 700);
        else seat.report(false);
        return;
      }
      window.addEventListener("resize", remeasure, { passive: true });
      window.addEventListener("scroll", report, { passive: true });
      if (typeof ResizeObserver !== "undefined" && els?.site) {
        sizeWatch = new ResizeObserver(remeasure);
        sizeWatch.observe(els.site);
      }
      if (typeof IntersectionObserver !== "undefined" && els) {
        // Once he is idling on the card, he only moves while the card is near the window.
        cardWatch = new IntersectionObserver(
          (entries) => {
            cardNear = entries.some((entry) => entry.isIntersecting);
            if (cardNear) kick();
          },
          { rootMargin: "160px 0px 160px 0px" },
        );
        cardWatch.observe(els.card);
      }
      kick();
    };

    // Wait for the fonts, then a beat more for the lead's own entrance, so the anchors are where they will stay.
    const fonts: Promise<unknown> = document.fonts?.ready ?? Promise.resolve();
    const wait = mode === "sequence" ? 900 : 350;
    fonts
      .catch(() => undefined)
      .then(() => {
        if (alive) timer = window.setTimeout(begin, wait);
      });

    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("resize", remeasure);
      window.removeEventListener("scroll", report);
      seat.leave();
      sizeWatch?.disconnect();
      cardWatch?.disconnect();
    };
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="nn-cameo" ref={rootRef} aria-hidden="true">
      <div className="nn-cameo__trap" ref={trapRef}>
        <span className="nn-cameo__slot" ref={slotRef} />
        <span className="nn-cameo__flap" ref={flapRef} />
      </div>
      <div className="nn-cameo__below" ref={belowRef}>
        <div className="nn-cameo__actor" ref={actorRef}>
          <MiniNithin ref={miniRef} size={100} />
        </div>
        <div className="nn-cameo__bubble" ref={bubbleRef} />
      </div>
    </div>,
    document.body,
  );
}
