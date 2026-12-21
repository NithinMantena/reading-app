// Motion plumbing: reduced-motion checks, a shared scroll-reveal observer, pointer tilt for
// covers and View Transitions navigation. Everything here degrades to "content shown, no movement".
import { flushSync } from "react-dom";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* ---------- Scroll reveal ---------- */

type RevealCallback = (delayMs: number) => void;

// Content must never stay hidden because an animation did not fire. Three safety nets sit behind
// the observer: (1) if the observer has not reported at all shortly after the first element is
// watched, it is treated as broken and everything is shown; (2) on every scroll or resize, any
// waiting element that is in fact on screen is shown; (3) a tab that returns from the background
// is swept the same way.
const pending = new Map<Element, RevealCallback>();
let observer: IntersectionObserver | null = null;
let observerAlive = false;
let watchdog: ReturnType<typeof setTimeout> | null = null;
let sweepFrame = 0;
let listening = false;

const STAGGER_MS = 70;
const STAGGER_MAX = 9;
const WATCHDOG_MS = 1200;

function fire(el: Element, delay: number) {
  const cb = pending.get(el);
  if (!cb) return;
  pending.delete(el);
  observer?.unobserve(el);
  cb(delay);
  if (!pending.size) stopListening();
}

function revealAll() {
  for (const el of [...pending.keys()]) fire(el, 0);
}

function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return false;
  return r.top < window.innerHeight && r.bottom > 0;
}

function sweep() {
  sweepFrame = 0;
  const due = [...pending.keys()].filter(onScreen);
  due.forEach((el, i) => fire(el, Math.min(i, STAGGER_MAX) * STAGGER_MS));
}

function requestSweep() {
  if (!sweepFrame && pending.size) sweepFrame = requestAnimationFrame(sweep);
}

function startListening() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("scroll", requestSweep, { passive: true });
  window.addEventListener("resize", requestSweep, { passive: true });
  document.addEventListener("visibilitychange", requestSweep);
}

function stopListening() {
  if (!listening) return;
  listening = false;
  window.removeEventListener("scroll", requestSweep);
  window.removeEventListener("resize", requestSweep);
  document.removeEventListener("visibilitychange", requestSweep);
}

function revealObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      observerAlive = true;
      // Elements that arrive together are staggered in reading order: top to bottom, then left to right.
      const shown = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => Math.round(a.boundingClientRect.top - b.boundingClientRect.top) || a.boundingClientRect.left - b.boundingClientRect.left);
      shown.forEach((entry, i) => fire(entry.target, Math.min(i, STAGGER_MAX) * STAGGER_MS));
    },
    { rootMargin: "0px 0px -4% 0px", threshold: 0.01 },
  );
  return observer;
}

/**
 * Calls `onReveal` once when `el` scrolls into view (immediately when motion is reduced or
 * unsupported). Guaranteed to fire for anything that is actually on screen; see the notes above.
 */
export function observeReveal(el: Element, onReveal: RevealCallback): () => void {
  if (typeof IntersectionObserver === "undefined" || prefersReducedMotion()) {
    onReveal(0);
    return () => {};
  }
  pending.set(el, onReveal);
  try {
    revealObserver().observe(el);
  } catch {
    pending.delete(el);
    onReveal(0);
    return () => {};
  }
  startListening();
  if (!observerAlive && watchdog === null) {
    // A working observer always reports once for every element it starts watching.
    watchdog = setTimeout(() => {
      watchdog = null;
      if (!observerAlive) revealAll();
      else requestSweep();
    }, WATCHDOG_MS);
  }
  return () => {
    pending.delete(el);
    observer?.unobserve(el);
    if (!pending.size) stopListening();
  };
}

/* ---------- Scroll-linked depth ---------- */

/**
 * Gives every `[data-depth]` element a `--p` custom property from -1 (below the middle of the
 * screen) to 1 (above it), which CSS turns into a small transform. One passive scroll listener,
 * one frame per scroll, reads before writes. Does nothing when motion is reduced.
 */
export function attachDepth(root: HTMLElement): () => void {
  if (prefersReducedMotion() || typeof window === "undefined") return () => {};
  let frame = 0;
  const paint = () => {
    frame = 0;
    const vh = window.innerHeight || 1;
    const els = root.querySelectorAll<HTMLElement>("[data-depth]");
    const values: Array<[HTMLElement, string]> = [];
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      const p = Math.max(-1, Math.min(1, (vh / 2 - (r.top + r.height / 2)) / vh));
      values.push([el, p.toFixed(3)]);
    });
    for (const [el, v] of values) el.style.setProperty("--p", v);
  };
  const request = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request, { passive: true });
  request();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    window.removeEventListener("scroll", request);
    window.removeEventListener("resize", request);
  };
}

/* ---------- Cover tilt (one delegated listener for every cover) ---------- */

const MAX_TILT = 9;

/** Tilts `[data-tilt]` elements toward the pointer and lifts them. Returns a cleanup function. */
export function attachTilt(root: HTMLElement): () => void {
  if (prefersReducedMotion()) return () => {};
  let active: HTMLElement | null = null;
  let frame = 0;
  let px = 0;
  let py = 0;

  const release = () => {
    if (!active) return;
    const el = active;
    active = null;
    el.classList.remove("is-tilting");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
    el.style.removeProperty("--gx");
    el.style.removeProperty("--gy");
  };

  const paint = () => {
    frame = 0;
    if (!active) return;
    const r = active.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const x = Math.min(1, Math.max(0, (px - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (py - r.top) / r.height));
    active.style.setProperty("--ry", `${((x - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
    active.style.setProperty("--rx", `${((0.5 - y) * 2 * MAX_TILT * 0.7).toFixed(2)}deg`);
    active.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
    active.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
  };

  const track = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-tilt]") ?? null;
    if (el !== active) {
      release();
      active = el;
      el?.classList.add("is-tilting");
    }
    if (!active) return;
    px = e.clientX;
    py = e.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  };

  const onMove = (e: PointerEvent) => {
    // Touch tilts on press only, so scrolling a shelf with a thumb stays calm.
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    track(e);
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") track(e);
  };
  const onEnd = (e: PointerEvent) => {
    if (e.pointerType === "touch") release();
  };

  root.addEventListener("pointermove", onMove, { passive: true });
  root.addEventListener("pointerdown", onDown, { passive: true });
  root.addEventListener("pointerup", onEnd, { passive: true });
  root.addEventListener("pointercancel", release, { passive: true });
  root.addEventListener("pointerleave", release, { passive: true });
  return () => {
    if (frame) cancelAnimationFrame(frame);
    release();
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointerup", onEnd);
    root.removeEventListener("pointercancel", release);
    root.removeEventListener("pointerleave", release);
  };
}

/* ---------- View transitions ---------- */

interface ViewTransitionLike {
  finished: Promise<void>;
}
type TransitionDocument = Document & { startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike };

const COVER_NAME = "nn-cover";

export function canViewTransition(): boolean {
  return typeof document !== "undefined" && typeof (document as TransitionDocument).startViewTransition === "function" && !prefersReducedMotion();
}

function setName(el: HTMLElement | null | undefined, name: string) {
  if (el) el.style.setProperty("view-transition-name", name);
}

function clearNames() {
  document.querySelectorAll<HTMLElement>("[data-cover]").forEach((el) => {
    if (el.style.getPropertyValue("view-transition-name")) el.style.removeProperty("view-transition-name");
  });
}

function inViewport(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
}

/** The first on-screen cover for a book, used as the starting point when a text link opens it. */
export function findCover(slug: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-cover="${CSS.escape(slug)}"]`);
  return [...all].find(inViewport) ?? null;
}

/**
 * Runs a navigation inside a view transition so one cover carries across the page change.
 * - Going to a book: the pressed cover (`source`) becomes the book page's hero cover.
 * - Leaving a book: no cover travels. The hero cover fades where it is while the page crossfades, so
 *   going back is a quiet change rather than a cover flying back onto the shelf (owner's ask, 12 Dec).
 * Falls back to calling `update` directly when the browser cannot do it or motion is reduced.
 */
export function transitionTo(update: () => void, source?: HTMLElement | null): void {
  if (!canViewTransition()) {
    update();
    return;
  }
  const doc = document as TransitionDocument;
  const root = document.documentElement;
  clearNames();
  setName(source, COVER_NAME);
  root.classList.add("nn-vt");
  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition!(() => {
      flushSync(update);
      // The view transition is this page's entrance, so its own fade-in must never run. It is
      // switched off on the element itself, not only through the html class: removing the class
      // once the transition ends would otherwise start the fade from scratch and make the page blink.
      document.querySelectorAll<HTMLElement>(".nn-page").forEach((el) => el.setAttribute("data-entered", ""));
      clearNames();
      window.scrollTo(0, 0);
      const hero = document.querySelector<HTMLElement>("[data-cover-hero]");
      if (source && hero) setName(hero, COVER_NAME);
    });
  } catch {
    root.classList.remove("nn-vt");
    clearNames();
    update();
    return;
  }
  const done = () => {
    root.classList.remove("nn-vt");
    clearNames();
  };
  transition.finished.then(done, done);
}

/** Resolves the view transition of a back step once the earlier page is on screen (see pageArrived). */
let pendingBack: (() => void) | null = null;

/**
 * Steps back through history (the book page's back arrow) inside a quiet crossfade. Unlike
 * transitionTo the page is not sent to the top: Layout puts the reader back where they were, then
 * calls pageArrived, which lets the crossfade finish on the restored spot.
 */
export function transitionBack(go: () => void): void {
  if (!canViewTransition()) {
    go();
    return;
  }
  const doc = document as TransitionDocument;
  const root = document.documentElement;
  clearNames();
  root.classList.add("nn-vt");
  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition!(
      () =>
        new Promise<void>((resolve) => {
          const finish = () => {
            if (pendingBack !== finish) return;
            pendingBack = null;
            document.querySelectorAll<HTMLElement>(".nn-page").forEach((el) => el.setAttribute("data-entered", ""));
            resolve();
          };
          pendingBack = finish;
          go();
          // The history step normally lands within a frame or two; never hold the page frozen.
          window.setTimeout(finish, 700);
        }),
    );
  } catch {
    root.classList.remove("nn-vt");
    pendingBack = null;
    go();
    return;
  }
  const done = () => {
    root.classList.remove("nn-vt");
    clearNames();
  };
  transition.finished.then(done, done);
}

/** Called by Layout after each page change, once the page is in place and scrolled. */
export function pageArrived(): void {
  pendingBack?.();
}

/* ---------- Visits ---------- */

const SESSION_KEY = "nn.sessionSince";

/**
 * The "new since" marker for this tab. `lastVisit()` moves forward on every page load, which would
 * make a new arrival stop being new after one refresh; pinning the first value for the tab session
 * keeps arrivals marked for the whole visit.
 */
export function visitSince(readLastVisit: () => string | null): string | null {
  const stamped = readLastVisit();
  try {
    const pinned = sessionStorage.getItem(SESSION_KEY);
    if (pinned !== null) return pinned === "" ? null : pinned;
    sessionStorage.setItem(SESSION_KEY, stamped ?? "");
  } catch {
    /* storage blocked */
  }
  return stamped;
}
