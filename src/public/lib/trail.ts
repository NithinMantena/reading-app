// Where each page was opened from, and how far down it was scrolled, so a book page's back arrow
// can return the reader to exactly the spot they left (owner's ask, 21 Dec).
//
// Entries are keyed by the router's location key, which lives in the browser history entry, so the
// trail survives a reload of the tab. It is kept for the tab only (sessionStorage).

const STORE_KEY = "nn.trail";
const MAX_ENTRIES = 120;

export interface TrailEntry {
  /** The page this one was opened from: its location key and path (with any search). */
  from?: { key: string; path: string };
  /** The last scroll position seen on this page. */
  y?: number;
}

type Trail = Record<string, TrailEntry>;

let trail: Trail | null = null;
let order: string[] = [];

function load(): Trail {
  if (trail) return trail;
  trail = {};
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { trail?: Trail; order?: string[] };
      if (parsed && typeof parsed.trail === "object" && parsed.trail) trail = parsed.trail;
      if (Array.isArray(parsed?.order)) order = parsed.order.filter((k) => typeof k === "string" && k in trail!);
    }
  } catch {
    /* storage blocked or bad JSON: start afresh */
  }
  return trail;
}

function touch(key: string): TrailEntry {
  const t = load();
  if (!t[key]) {
    t[key] = {};
    order.push(key);
    while (order.length > MAX_ENTRIES) {
      const old = order.shift();
      if (old) delete t[old];
    }
  }
  return t[key];
}

/** Writes the trail to sessionStorage (on page changes and when the tab is hidden). */
export function persistTrail(): void {
  if (!trail) return;
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify({ trail, order }));
  } catch {
    /* storage blocked */
  }
}

/**
 * Records a page change. A new page (PUSH) remembers the page it was opened from; a page that
 * replaced another (REPLACE) inherits where that one came from. Going back or forward (POP)
 * changes nothing.
 */
export function notePageChange(navType: string, key: string, prev: { key: string; path: string } | null): void {
  if (navType === "POP" || !prev || prev.key === key) return;
  if (navType === "PUSH") touch(key).from = { key: prev.key, path: prev.path };
  else {
    const inherited = load()[prev.key]?.from;
    if (inherited) touch(key).from = inherited;
  }
  persistTrail();
}

export function saveScroll(key: string, y: number): void {
  touch(key).y = Math.max(0, Math.round(y));
}

export function savedScroll(key: string): number | null {
  const y = load()[key]?.y;
  return typeof y === "number" ? y : null;
}

/** The page this one was opened from, or null when it was opened directly (a shared link, a new tab). */
export function cameFrom(key: string): { key: string; path: string } | null {
  return load()[key]?.from ?? null;
}

/** For tests. */
export function resetTrail(): void {
  trail = {};
  order = [];
}

/**
 * What to call the page a back arrow returns to. `titleFor` turns a book slug into its title.
 */
export function backLabel(path: string, titleFor: (slug: string) => string | null): string {
  const bare = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (bare === "/") return "Home";
  if (bare === "/books") return "The shelf";
  if (bare === "/reviews") return "Reviews";
  if (bare === "/up-next") return "Up next";
  if (bare === "/ask") return "Ask";
  if (bare === "/journal" || bare.startsWith("/journal/")) return "Journal";
  const book = /^\/(?:books|up-next)\/([^/]+)(\/review)?$/.exec(bare);
  if (book) {
    let slug = book[1];
    try { slug = decodeURIComponent(slug); } catch { /* a malformed address: use it as it is */ }
    const title = titleFor(slug);
    if (title) return book[2] ? `Review: ${title}` : title;
  }
  return "Back";
}
