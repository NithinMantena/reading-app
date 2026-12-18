// Unsaved review and journal text kept on the device: the storage helpers and the rules the
// useDraftBackup hook follows (DraftKeeper), driven step by step with a fake clock.
import { describe, expect, it } from "vitest";
import { clearAllDrafts, DRAFT_MAX_AGE_MS, DraftKeeper, draftKey, draftKeys, draftTime, readDraft, writeDraft, type DraftStore } from "../src/lib/drafts";
import { leavesPage, type LinkClick } from "../src/lib/leaveGuard";

function memoryStore(): DraftStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}

type Review = { headline: string; review: string };
const same = (a: Review, b: Review) => a.headline === b.headline && a.review === b.review;

/** A keeper with a manual clock and timers. */
function setup(store = memoryStore()) {
  let now = new Date("2026-12-18T15:00:00Z").getTime();
  const timers = new Map<number, () => void>();
  let n = 0;
  const keeper = new DraftKeeper<Review>({
    store, equals: same, delay: 400,
    setTimer: (fn) => { const id = ++n; timers.set(id, fn); return id; },
    clearTimer: (id) => { timers.delete(id as number); },
    now: () => new Date(now),
  });
  const tick = (ms = 400) => { now += ms; const fns = [...timers.values()]; timers.clear(); fns.forEach((f) => f()); };
  return { store, keeper, tick, advance: (ms: number) => { now += ms; } };
}

const key = draftKey("review", "book-1");
const saved: Review = { headline: "", review: "" };

describe("draft storage", () => {
  it("round-trips a draft and drops broken or expired ones", () => {
    const s = memoryStore();
    writeDraft(s, key, { a: 1 }, new Date("2026-12-18T10:00:00Z"));
    expect(readDraft(s, key, Date.parse("2026-12-18T11:00:00Z"))).toEqual({ v: 1, at: "2026-12-18T10:00:00.000Z", value: { a: 1 } });
    expect(readDraft(s, key, Date.parse("2026-12-18T10:00:00Z") + DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(s.map.has(key)).toBe(false);
    s.setItem(key, "{not json");
    expect(readDraft(s, key)).toBeNull();
    expect(s.map.has(key)).toBe(false);
  });

  it("survives a browser that refuses storage", () => {
    const refusing: DraftStore = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
    expect(writeDraft(refusing, key, 1)).toBe(false);
    expect(readDraft(refusing, key)).toBeNull();
    expect(readDraft(null, key)).toBeNull();
  });

  it("lists and clears only desk drafts", () => {
    const s = memoryStore();
    s.setItem("lib.tab", "finished");
    writeDraft(s, draftKey("review", "a"), 1);
    writeDraft(s, draftKey("journal", "new"), 2);
    expect(draftKeys(s).sort()).toEqual(["desk.draft:journal:new", "desk.draft:review:a"]);
    clearAllDrafts(s);
    expect([...s.map.keys()]).toEqual(["lib.tab"]);
  });

  it("says when a draft is from in words", () => {
    const now = new Date(2026, 11, 18, 16, 0);
    expect(draftTime(new Date(2026, 11, 18, 15, 42).toISOString(), now, "en-US")).toBe("today at 3:42 PM");
    expect(draftTime(new Date(2026, 11, 17, 9, 5).toISOString(), now, "en-US")).toBe("yesterday at 9:05 AM");
    expect(draftTime(new Date(2026, 11, 12, 15, 42).toISOString(), now, "en-US")).toBe("Dec 12 at 3:42 PM");
    expect(draftTime(new Date(2025, 11, 12, 15, 42).toISOString(), now, "en-US")).toBe("Dec 12, 2025 at 3:42 PM");
    expect(draftTime("nonsense", now)).toBe("earlier");
  });
});

describe("DraftKeeper (the draft-backup hook's rules)", () => {
  it("writes unsaved text after a pause, not on every keystroke", () => {
    const { store, keeper, tick } = setup();
    expect(keeper.open(key, saved)).toBeNull();
    keeper.update(key, saved, false);
    keeper.update(key, { headline: "", review: "W" }, true);
    keeper.update(key, { headline: "", review: "Wonder" }, true);
    expect(store.map.has(key)).toBe(false);
    tick();
    expect(readDraft<Review>(store, key)?.value.review).toBe("Wonder");
  });

  it("writes at once when the page is hidden or the editor closes", () => {
    const { store, keeper } = setup();
    keeper.open(key, saved);
    keeper.update(key, { headline: "H", review: "" }, true);
    keeper.flush();
    expect(readDraft<Review>(store, key)?.value.headline).toBe("H");
    keeper.update(key, { headline: "H2", review: "" }, true);
    keeper.dispose();
    expect(readDraft<Review>(store, key)?.value.headline).toBe("H2");
  });

  it("offers an earlier draft once, and restoring hands its text back", () => {
    const { store, keeper } = setup();
    writeDraft(store, key, { headline: "Lost", review: "Typed before the tab closed" }, new Date("2026-12-18T14:00:00Z"));
    const offer = keeper.open(key, saved);
    expect(offer).toEqual({ value: { headline: "Lost", review: "Typed before the tab closed" }, at: "2026-12-18T14:00:00.000Z" });
    // The editor opens clean: the offered draft must not be removed before he answers.
    keeper.update(key, saved, false);
    expect(store.map.has(key)).toBe(true);
    // Strict-mode re-run: same offer, not a second read.
    expect(keeper.open(key, saved)).toEqual(offer);
    expect(keeper.accept()?.review).toBe("Typed before the tab closed");
    expect(keeper.offer(key)).toBeNull();
  });

  it("never offers a draft that matches what is saved, and removes it", () => {
    const { store, keeper } = setup();
    writeDraft(store, key, { headline: "Same", review: "Text" });
    expect(keeper.open(key, { headline: "Same", review: "Text" })).toBeNull();
    expect(store.map.has(key)).toBe(false);
  });

  it("Discard removes the old draft, unless he has typed since (that is the newest draft)", () => {
    const a = setup();
    writeDraft(a.store, key, { headline: "Old", review: "" });
    a.keeper.open(key, saved);
    a.keeper.update(key, saved, false);
    a.keeper.dismiss();
    expect(a.store.map.has(key)).toBe(false);

    const b = setup();
    writeDraft(b.store, key, { headline: "Old", review: "" });
    b.keeper.open(key, saved);
    b.keeper.update(key, { headline: "New", review: "" }, true);
    b.tick();
    b.keeper.dismiss();
    expect(readDraft<Review>(b.store, key)?.value.headline).toBe("New");
  });

  it("a successful save clears the draft, and closing afterwards doesn't bring it back", () => {
    const { store, keeper, tick } = setup();
    keeper.open(key, saved);
    keeper.update(key, { headline: "", review: "Done" }, true);
    tick();
    expect(store.map.has(key)).toBe(true);
    keeper.clear();
    expect(store.map.has(key)).toBe(false);
    // The editor unmounts (e.g. a new journal entry moves to its own address) before re-rendering.
    keeper.dispose();
    expect(store.map.has(key)).toBe(false);
  });

  it("text typed while the save was on its way is backed up again", () => {
    const { store, keeper, tick } = setup();
    keeper.open(key, saved);
    keeper.update(key, { headline: "", review: "Sent" }, true);
    keeper.clear();
    keeper.update(key, { headline: "", review: "Sent, and more" }, true);
    tick();
    expect(readDraft<Review>(store, key)?.value.review).toBe("Sent, and more");
    // The saved copy catches up: clean, so the draft goes.
    keeper.update(key, { headline: "", review: "Sent, and more" }, false);
    expect(store.map.has(key)).toBe(false);
  });

  it("moving to another record keeps what was typed for the last one", () => {
    const { store, keeper } = setup();
    keeper.open(key, saved);
    keeper.update(key, { headline: "", review: "Book one" }, true);
    const other = draftKey("review", "book-2");
    keeper.open(other, saved);
    keeper.update(other, saved, false);
    expect(readDraft<Review>(store, key)?.value.review).toBe("Book one");
  });

  it("does nothing until the saved copy has loaded", () => {
    const { store, keeper, tick } = setup();
    keeper.update(null, { headline: "x", review: "" }, true);
    tick();
    keeper.flush();
    expect(store.map.size).toBe(0);
  });
});

describe("leaving with unsaved changes", () => {
  const here = { origin: "https://example.test", pathname: "/desk/library/1", search: "" };
  const click = (over: Partial<LinkClick>): LinkClick => ({
    button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, target: "", download: false,
    href: "https://example.test/desk/wishlist", ...over,
  });

  it("asks before following a link to another desk page", () => {
    expect(leavesPage(click({}), here)).toBe(true);
    expect(leavesPage(click({ href: "https://example.test/desk/library/1?review=1" }), here)).toBe(true);
  });

  it("lets new tabs, other sites, the same page and modified clicks through", () => {
    expect(leavesPage(click({ target: "_blank" }), here)).toBe(false);
    expect(leavesPage(click({ metaKey: true }), here)).toBe(false);
    expect(leavesPage(click({ ctrlKey: true }), here)).toBe(false);
    expect(leavesPage(click({ button: 1 }), here)).toBe(false);
    expect(leavesPage(click({ download: true }), here)).toBe(false);
    expect(leavesPage(click({ href: "https://elsewhere.test/" }), here)).toBe(false);
    expect(leavesPage(click({ href: "https://example.test/desk/library/1#notes" }), here)).toBe(false);
    expect(leavesPage(click({ defaultPrevented: true }), here)).toBe(false);
  });
});
