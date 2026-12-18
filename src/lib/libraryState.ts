// The Library's filters live in the address (?tab=finished&sort=title&q=caro&view=covers) so
// opening a book and pressing Back returns to the same list. Tab and view also fall back to the
// last choice on this device. Pure, so it can be unit tested.
import type { LibraryStatus } from "./types";

export type LibraryTab = "all" | Exclude<LibraryStatus, "want_to_read"> | "archived";
export type LibraryView = "table" | "covers";
export type LibrarySort = "updated" | "created" | "finished" | "started" | "rating" | "title";

export interface LibraryState {
  tab: LibraryTab;
  view: LibraryView;
  sort: LibrarySort;
  q: string;
}

export const LIBRARY_TABS: readonly LibraryTab[] = ["all", "reading", "finished", "stopped", "unknown", "archived"];
export const LIBRARY_SORTS: readonly LibrarySort[] = ["updated", "created", "finished", "started", "rating", "title"];
export const LIBRARY_DEFAULTS: LibraryState = { tab: "all", view: "table", sort: "updated", q: "" };

const pick = <T extends string>(allowed: readonly T[], ...values: (string | null | undefined)[]): T | undefined =>
  values.find((v): v is T => !!v && (allowed as readonly string[]).includes(v));

/**
 * The state the address asks for. `wishlist` is true for the old "Want to read" tab
 * (?tab=want_to_read), which now lives on the Wishlist page.
 */
export function readLibraryState(params: URLSearchParams, remembered: { tab?: string | null; view?: string | null } = {}): LibraryState & { wishlist: boolean } {
  const tabParam = params.get("tab");
  return {
    tab: pick(LIBRARY_TABS, tabParam, tabParam ? null : remembered.tab) ?? LIBRARY_DEFAULTS.tab,
    view: pick(["table", "covers"] as const, params.get("view"), remembered.view) ?? LIBRARY_DEFAULTS.view,
    sort: pick(LIBRARY_SORTS, params.get("sort")) ?? LIBRARY_DEFAULTS.sort,
    q: params.get("q") ?? "",
    wishlist: tabParam === "want_to_read",
  };
}

/**
 * The address for a state: defaults are left out, and any other parameters already there are
 * kept. Tab and view are written whenever they differ from the default, so the address alone
 * reproduces the list even on another device.
 */
export function libraryParams(state: LibraryState, current: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const p = new URLSearchParams(current);
  const set = (k: keyof LibraryState, v: string) => (v === LIBRARY_DEFAULTS[k] ? p.delete(k) : p.set(k, v));
  set("tab", state.tab);
  set("view", state.view);
  set("sort", state.sort);
  if (state.q) p.set("q", state.q);
  else p.delete("q");
  return p;
}
