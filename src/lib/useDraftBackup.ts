// Keep an editor's unsaved text on this device and offer it back next time the editor opens.
//
//   const backup = useDraftBackup({ kind: "review", id: book.id, value: draft, saved, dirty, equals: same });
//   backup.offer  -> { value, at } when an older unsaved draft was found (show <DraftRestore>)
//   backup.accept() returns that value for the editor to take; backup.dismiss() throws it away
//   backup.clear() after a successful save
//
// While there are unsaved changes they are written (debounced, and at once when the page is
// hidden or the editor closes). A draft identical to the saved copy is never offered. The rules
// live in DraftKeeper (drafts.ts), which is unit tested; this hook connects it to React.
import { useCallback, useEffect, useRef, useState } from "react";
import { browserStore, draftKey, DraftKeeper, type DraftOffer } from "./drafts";

export type { DraftOffer };

export interface DraftBackup<T> {
  offer: DraftOffer<T> | null;
  accept: () => T | null;
  dismiss: () => void;
  clear: () => void;
}

export function useDraftBackup<T>(opts: {
  /** Which editor ("review", "journal"). */
  kind: string;
  /** Which record; null while its saved copy is still loading (nothing is read or written). */
  id: string | null;
  value: T;
  /** The saved copy, to skip offering a draft that matches it. */
  saved: T | null;
  dirty: boolean;
  equals: (a: T, b: T) => boolean;
}): DraftBackup<T> {
  const { kind, id, value, saved, dirty, equals } = opts;
  const key = id ? draftKey(kind, id) : null;
  const equalsRef = useRef(equals);
  equalsRef.current = equals;
  const keeper = useRef<DraftKeeper<T> | null>(null);
  if (!keeper.current) keeper.current = new DraftKeeper<T>({ store: browserStore(), equals: (a, b) => equalsRef.current(a, b) });
  const k = keeper.current;
  const [offer, setOffer] = useState<DraftOffer<T> | null>(null);
  const [cleared, setCleared] = useState(0);

  // Look for an earlier draft once per record, before anything is written for it.
  useEffect(() => {
    if (key) setOffer(k.open(key, saved));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    k.update(key, value, dirty);
  }, [k, key, value, dirty, cleared]);

  // Closing the tab or leaving the editor inside the debounce still keeps the text.
  useEffect(() => {
    const flush = () => k.flush();
    const onHide = () => { if (document.visibilityState === "hidden") k.flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      k.dispose();
    };
  }, [k]);

  const accept = useCallback(() => {
    const v = k.accept();
    setOffer(null);
    return v;
  }, [k]);
  const dismiss = useCallback(() => {
    k.dismiss();
    setOffer(null);
  }, [k]);
  const clear = useCallback(() => {
    k.clear();
    setOffer(null);
    // Run update again: typing that went on during the save is backed up again.
    setCleared((n) => n + 1);
  }, [k]);

  return { offer: offer && key ? offer : null, accept, dismiss, clear };
}
