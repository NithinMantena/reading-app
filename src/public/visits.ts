// Tells the site which public page was opened, so the CMS can show how many people visit.
// No cookies and nothing kept on the visitor's device; public/functions/visit.js does the counting.
// Only on the live address: never in the desk's preview, a draft preview, or a local copy.
import { isLivePreview } from "./live";

const HOST = "nithins-nightstand.pages.dev";
let last: string | null = null;

/** The page and where the visitor came from, or null when this view isn't one to count. */
export function visitOf(path: string, before: string | null, host: string, preview: boolean, referrer: string): { path: string; from: string } | null {
  if (preview || host !== HOST || path === before || /^\/(desk|preview)(\/|$)/.test(path)) return null;
  return { path, from: before === null ? referrer : `https://${HOST}/` };
}

export function countVisit(path: string): void {
  const visit = visitOf(path, last, window.location.hostname, isLivePreview, document.referrer);
  if (!visit) return;
  last = path;
  // Never in the visitor's way: a failure is ignored.
  void fetch("/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(visit), keepalive: true }).catch(() => {});
}
