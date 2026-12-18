// Unsaved text kept on this device, so a closed tab, a crash or a wrong tap never loses a review
// or a journal entry. One entry per editor and record ("review:<book id>", "journal:<entry id>"),
// written while there are unsaved changes and removed once they are saved or discarded.
// Pure (storage is passed in) so it can be unit tested.

export interface StoredDraft<T> {
  v: 1;
  /** When the draft was last written (ISO). */
  at: string;
  value: T;
}

/** The parts of Storage used here (localStorage in the browser, a Map in tests). */
export interface DraftStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export const DRAFT_PREFIX = "desk.draft:";
/** Drafts older than this are dropped rather than offered. */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const draftKey = (kind: string, id: string): string => `${DRAFT_PREFIX}${kind}:${id}`;

/** The browser's localStorage, or null where it can't be used (private mode, tests, SSR). */
export function browserStore(): DraftStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readDraft<T>(store: DraftStore | null, key: string, now = Date.now()): StoredDraft<T> | null {
  if (!store) return null;
  let raw: string | null = null;
  try {
    raw = store.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as StoredDraft<T>;
    const t = Date.parse(d?.at);
    if (d?.v !== 1 || Number.isNaN(t) || d.value === undefined) throw new Error("bad draft");
    if (now - t > DRAFT_MAX_AGE_MS) {
      removeDraft(store, key);
      return null;
    }
    return d;
  } catch {
    removeDraft(store, key);
    return null;
  }
}

/** Returns false when the browser refused (quota, private mode). */
export function writeDraft<T>(store: DraftStore | null, key: string, value: T, now = new Date()): boolean {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify({ v: 1, at: now.toISOString(), value } satisfies StoredDraft<T>));
    return true;
  } catch {
    return false;
  }
}

export function removeDraft(store: DraftStore | null, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Every desk draft key on this device. */
export function draftKeys(store: DraftStore | null): string[] {
  if (!store || typeof store.key !== "function" || typeof store.length !== "number") return [];
  const out: string[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(DRAFT_PREFIX)) out.push(k);
    }
  } catch {
    /* ignore */
  }
  return out;
}

export function clearAllDrafts(store: DraftStore | null): void {
  for (const k of draftKeys(store)) removeDraft(store, k);
}

/** "today at 3:42 PM", "yesterday at 9:05 AM" or "Dec 12 at 3:42 PM" (with the year when it isn't this year). */
export function draftTime(at: string, now = new Date(), locale?: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "earlier";
  const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86400000);
  if (days === 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  const date = d.toLocaleDateString(locale, { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
  return `${date} at ${time}`;
}

export interface DraftOffer<T> {
  value: T;
  at: string;
}

export interface KeeperOptions<T> {
  store: DraftStore | null;
  equals: (a: T, b: T) => boolean;
  /** Debounce for writes while typing. */
  delay?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
  now?: () => Date;
}

/**
 * The rules behind useDraftBackup, without React, so they can be tested step by step:
 *   open(key, saved)        once per record: returns an earlier draft worth offering, if any
 *   update(key, value, dirty) on every change: writes (debounced) while dirty, removes once clean
 *   flush()                 page hidden or editor closed: write now
 *   accept() / dismiss()    his answer to the offer
 *   clear()                 after a successful save
 * An offered draft is not removed by the editor being clean (he hasn't answered yet), but new
 * typing is written over it: the newest unsaved text is what a crash would otherwise lose.
 */
export class DraftKeeper<T> {
  private key: string | null = null;
  private value: T | undefined;
  private dirty = false;
  private offered: (DraftOffer<T> & { key: string }) | null = null;
  private checked = new Set<string>();
  private timer: unknown = null;
  private readonly o: Required<Omit<KeeperOptions<T>, "store">> & { store: DraftStore | null };

  constructor(opts: KeeperOptions<T>) {
    this.o = {
      delay: 400,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
      now: () => new Date(),
      ...opts,
    };
  }

  open(key: string, saved: T | null): DraftOffer<T> | null {
    if (this.checked.has(key)) return this.offer(key);
    this.checked.add(key);
    const found = readDraft<T>(this.o.store, key, this.o.now().getTime());
    if (!found) return null;
    if (saved !== null && this.o.equals(found.value, saved)) {
      removeDraft(this.o.store, key);
      return null;
    }
    this.offered = { key, value: found.value, at: found.at };
    return this.offer(key);
  }

  /** The offer for this record, if one is waiting for an answer. */
  offer(key: string | null): DraftOffer<T> | null {
    return this.offered && this.offered.key === key ? { value: this.offered.value, at: this.offered.at } : null;
  }

  update(key: string | null, value: T, dirty: boolean): void {
    // Another record: what was typed for the last one is written first, not dropped.
    if (key !== this.key) this.flush();
    else this.cancel();
    this.key = key;
    this.value = value;
    this.dirty = dirty;
    if (!key) return;
    if (dirty) this.timer = this.o.setTimer(() => { this.timer = null; this.write(); }, this.o.delay);
    else if (this.offered?.key !== key) removeDraft(this.o.store, key);
  }

  flush(): void {
    this.cancel();
    this.write();
  }

  accept(): T | null {
    const o = this.offer(this.key);
    if (!o) return null;
    this.offered = null;
    return o.value;
  }

  dismiss(): void {
    const o = this.offered;
    if (!o || o.key !== this.key) return;
    this.offered = null;
    // Text typed since opening is the newest draft now; keep that one.
    if (!this.dirty) removeDraft(this.o.store, o.key);
  }

  clear(): void {
    this.cancel();
    if (this.key) removeDraft(this.o.store, this.key);
    this.offered = null;
    // Saved: nothing to write on close until the next change says otherwise.
    this.dirty = false;
  }

  dispose(): void {
    this.flush();
  }

  private write() {
    if (this.key && this.dirty) writeDraft(this.o.store, this.key, this.value, this.o.now());
  }

  private cancel() {
    if (this.timer !== null) this.o.clearTimer(this.timer);
    this.timer = null;
  }
}
