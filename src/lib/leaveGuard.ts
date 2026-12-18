// "You have unsaved changes" before leaving an editor. The desk runs under a <BrowserRouter>,
// which has no navigation blocker (react-router's useBlocker needs a data router), so this
// guards the ways out by hand while any editor has unsaved changes:
//   - closing or reloading the tab: the browser's own beforeunload prompt;
//   - clicking a link inside the desk: a capture-phase click listener asks first;
//   - Back/Forward: where the browser has the Navigation API, its cancellable "navigate" event
//     asks before anything moves. Elsewhere the router has already moved by the time a popstate
//     listener here runs (it was registered first), so the question comes just after and, if he
//     stays, the browser steps forward again; the editor's draft backup puts his text back.
// Code that navigates by itself (the quick-jump palette) calls confirmLeave() first.
import { useEffect, useId } from "react";
import { useLocation } from "react-router-dom";

export const LEAVE_MESSAGE = "You have unsaved changes. Leave without saving? A copy stays on this device and is offered back when you return.";

const guards = new Map<string, string>();
/** history.state.idx of the page the guard is on (react-router keeps an index there). */
let currentIdx: number | null = null;
/** He already answered for this Back/Forward in the navigate event; don't ask again on popstate. */
let answeredTraverse = false;
/** The step forward that undoes a cancelled Back: not a navigation to ask about. */
let returning = false;
let installed = false;

function activeMessage(): string | null {
  for (const m of guards.values()) return m;
  return null;
}

export function hasUnsavedChanges(): boolean {
  return guards.size > 0;
}

/** True when there is nothing unsaved, or he agreed to leave anyway. */
export function confirmLeave(): boolean {
  const m = activeMessage();
  return !m || window.confirm(m);
}

export interface LinkClick {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  /** The link's target attribute ("" for none). */
  target: string;
  download: boolean;
  /** The link's resolved href. */
  href: string;
}

/**
 * Whether a click on a link leaves this page inside the app (so it should ask first). New tabs,
 * downloads, modified clicks and links to the same page are left alone; links to other sites are
 * covered by beforeunload instead.
 */
export function leavesPage(click: LinkClick, here: { origin: string; pathname: string; search: string }): boolean {
  if (click.defaultPrevented || click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  if (click.download || (click.target && click.target !== "_self")) return false;
  let url: URL;
  try {
    url = new URL(click.href, here.origin + here.pathname + here.search);
  } catch {
    return false;
  }
  if (url.origin !== here.origin) return false;
  return url.pathname !== here.pathname || url.search !== here.search;
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (!activeMessage()) return;
  e.preventDefault();
  // Older browsers need returnValue set to show the prompt.
  e.returnValue = "";
}

function onClick(e: MouseEvent) {
  const m = activeMessage();
  if (!m) return;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a) return;
  const click: LinkClick = {
    button: e.button, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey,
    defaultPrevented: e.defaultPrevented, target: a.target, download: a.hasAttribute("download"), href: a.href,
  };
  if (!leavesPage(click, window.location)) return;
  if (window.confirm(m)) return;
  // Stay: stop the router's own click handler too.
  e.preventDefault();
  e.stopPropagation();
}

interface NavigateEventLike extends Event {
  navigationType: "push" | "replace" | "reload" | "traverse";
  cancelable: boolean;
  destination?: { sameDocument?: boolean };
}

function onNavigate(e: Event) {
  const n = e as NavigateEventLike;
  if (n.navigationType !== "traverse" || returning) return;
  const m = activeMessage();
  // Leaving the site is beforeunload's job; one the browser won't let us stop is popstate's.
  if (!m || !n.cancelable || n.destination?.sameDocument === false) return;
  answeredTraverse = true;
  if (window.confirm(m)) return;
  answeredTraverse = false;
  e.preventDefault();
}

function onPopState(e: PopStateEvent) {
  const idx = typeof (e.state as { idx?: unknown } | null)?.idx === "number" ? (e.state as { idx: number }).idx : null;
  if (returning) {
    returning = false;
    currentIdx = idx;
    return;
  }
  if (answeredTraverse) {
    answeredTraverse = false;
    return;
  }
  // Guards are removed a moment after their editor closes, so the one just closed by this
  // Back is still here to ask about.
  const m = activeMessage();
  if (!m || idx === null || currentIdx === null || idx === currentIdx) return;
  if (window.confirm(m)) {
    currentIdx = idx;
    return;
  }
  returning = true;
  window.history.go(currentIdx - idx);
}

function install() {
  if (installed) return;
  installed = true;
  window.addEventListener("beforeunload", onBeforeUnload);
  document.addEventListener("click", onClick, true);
  window.addEventListener("popstate", onPopState);
  (window as unknown as { navigation?: EventTarget }).navigation?.addEventListener("navigate", onNavigate);
}

function uninstall() {
  if (!installed || guards.size > 0) return;
  installed = false;
  window.removeEventListener("beforeunload", onBeforeUnload);
  document.removeEventListener("click", onClick, true);
  window.removeEventListener("popstate", onPopState);
  (window as unknown as { navigation?: EventTarget }).navigation?.removeEventListener("navigate", onNavigate);
}

/** Ask before leaving while `dirty` is true. */
export function useLeaveGuard(dirty: boolean, message: string = LEAVE_MESSAGE): void {
  const id = useId();
  const location = useLocation();
  useEffect(() => {
    if (!dirty) return;
    const idx = (window.history.state as { idx?: unknown } | null)?.idx;
    currentIdx = typeof idx === "number" ? idx : null;
  }, [dirty, location.key]);
  useEffect(() => {
    if (!dirty) return;
    guards.set(id, message);
    install();
    return () => {
      // A moment later, not now: a Back that closes this editor is still being handled.
      window.setTimeout(() => {
        guards.delete(id);
        uninstall();
      }, 0);
    };
  }, [dirty, id, message]);
}
