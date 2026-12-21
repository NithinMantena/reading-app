// Live preview: the desk's site editor shows the public site in a frame beside its controls and
// sends it the site as the desk works it out (the server's own shaping, over the desk's data), so
// a change shows the moment it is made, before the public payload catches up. Messages go only
// between two windows of this same site; anything else is ignored. Nothing is stored or sent on.
import type { PublicSite } from "./types";

export type LiveMessage =
  | { type: "nn-live-ready" }
  | { type: "nn-live-site"; site: PublicSite }
  | { type: "nn-live-nav"; path: string }
  | { type: "nn-live-scroll"; id: string }
  | { type: "nn-live-at"; path: string };

/** The query flag the desk puts on the frame's address. */
export const LIVE_FLAG = "live";

function sameOriginParent(): boolean {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin;
  } catch {
    // A page of another site framed us: reading its address throws.
    return false;
  }
}

/** True when this page is the desk's live preview frame. Worked out once, on load. */
export const isLivePreview: boolean =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get(LIVE_FLAG) === "1" && sameOriginParent();

/** A message from the desk window that framed this page, or null for anything else. */
export function liveMessage(e: MessageEvent): LiveMessage | null {
  if (!isLivePreview || e.origin !== window.location.origin || e.source !== window.parent) return null;
  const d = e.data as { type?: unknown } | null;
  return d && typeof d === "object" && typeof d.type === "string" && d.type.startsWith("nn-live-") ? (d as LiveMessage) : null;
}

/** Sends a message to the desk window (only when this page is its preview frame). */
export function tellDesk(msg: LiveMessage): void {
  if (isLivePreview) window.parent.postMessage(msg, window.location.origin);
}

/** A path inside the public site that the desk may send the frame to (no other site, no desk). */
export function safeLivePath(path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/desk")) return null;
  return /^\/[A-Za-z0-9\-_/?=&.%]*$/.test(path) ? path : null;
}
