// Motion plumbing: reduced-motion checks, a shared scroll-reveal observer, pointer tilt for
// covers and View Transitions navigation. Everything here degrades to "content shown, no movement".
import { flushSync } from "react-dom";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* ---------- Scroll reveal ---------- */

type RevealCallback = (delayMs: number) => void;

const callbacks = new WeakMap<Element, RevealCallback>();
let observer: IntersectionObserver | null = null;

const STAGGER_MS = 70;
const STAGGER_MAX = 9;

function revealObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      // Elements that arrive together are staggered in reading order: top to bottom, then left to right.
      const shown = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => Math.round(a.boundingClientRect.top - b.boundingClientRect.top) || a.boundingClientRect.left - b.boundingClientRect.left);
      shown.forEach((entry, i) => {
        observer?.unobserve(entry.target);
        const cb = callbacks.get(entry.target);
        callbacks.delete(entry.target);
        cb?.(Math.min(i, STAGGER_MAX) * STAGGER_MS);
      });
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
  );
  return observer;
}

/** Calls `onReveal` once when `el` scrolls into view (immediately when motion is reduced or unsupported). */
export function observeReveal(el: Element, onReveal: RevealCallback): () => void {
  if (typeof IntersectionObserver === "undefined" || prefersReducedMotion()) {
    onReveal(0);
    return () => {};
  }
  callbacks.set(el, onReveal);
  revealObserver().observe(el);
  return () => {
    callbacks.delete(el);
    observer?.unobserve(el);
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
type TransitionDocument = Document & { startViewTransition?: (update: () => void) => ViewTransitionLike };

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
 * - Leaving a book: its hero cover flies back to the same book on the next page, when it is on screen.
 * Falls back to calling `update` directly when the browser cannot do it or motion is reduced.
 */
export function transitionTo(update: () => void, source?: HTMLElement | null): void {
  if (!canViewTransition()) {
    update();
    return;
  }
  const doc = document as TransitionDocument;
  const root = document.documentElement;
  const oldHero = document.querySelector<HTMLElement>("[data-cover-hero]");
  const leavingSlug = oldHero?.dataset.cover ?? null;
  clearNames();
  setName(source ?? oldHero, COVER_NAME);
  root.classList.add("nn-vt");
  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition!(() => {
      flushSync(update);
      clearNames();
      window.scrollTo(0, 0);
      const hero = document.querySelector<HTMLElement>("[data-cover-hero]");
      if (hero) {
        setName(hero, COVER_NAME);
      } else if (leavingSlug) {
        setName(findCover(leavingSlug), COVER_NAME);
      }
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
