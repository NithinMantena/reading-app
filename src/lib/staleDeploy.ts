// After a deploy, a tab (or a phone) that still runs the previous build asks for code chunks
// whose file names no longer exist, so a lazy page such as a bespoke review fails to load and the
// plain fallback shows instead. Reloading once fetches the new build, and the page then works.
const KEY = "nn.reloadedForDeploy";
const WINDOW_MS = 60_000;

/** Reloads the page to pick up the newest build, at most once a minute. Returns true when it reloads. */
export function reloadForNewDeploy(): boolean {
  if (typeof window === "undefined") return false;
  // Offline, a chunk fails because there is no network, and a reload would only show an error page.
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    const last = Number(window.sessionStorage.getItem(KEY) ?? "0");
    if (Date.now() - last < WINDOW_MS) return false;
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Vite fires this when a lazy chunk or its stylesheet cannot be fetched. */
export function watchForStaleDeploy(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadForNewDeploy()) event.preventDefault();
  });
}
