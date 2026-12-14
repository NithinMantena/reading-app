// There is only one Nithin, so only one Mini Nithin is ever on screen. Every place he can appear
// joins here with a rank (0 is the home page cameo, which always wins) and reports whether its
// figure is in the window. A place may show him only while no place of a better rank is on screen.
// No DOM and no React in here: the places do their own measuring.

export interface Seat {
  /** Whether this place's figure is in the window right now (shown or not). */
  report(onScreen: boolean): void;
  leave(): void;
}

interface Entry {
  rank: number;
  /** Held for a place whose code is still on its way (see reserve). */
  placeholder?: boolean;
  onScreen: boolean;
  allowed: boolean;
  onChange: (allowed: boolean) => void;
}

const entries = new Set<Entry>();

function settle() {
  for (const e of entries) {
    let allowed = true;
    for (const o of entries) if (o !== e && o.rank < e.rank && o.onScreen) allowed = false;
    if (allowed !== e.allowed) {
      e.allowed = allowed;
      e.onChange(allowed);
    }
  }
}

/**
 * Holds a place for one that is still loading, as if he were on screen there, so that a place of
 * a worse rank does not show him for a moment only to lose him when the better one arrives.
 * `join` with the same rank takes it over; `forgo` gives it up if that place will not come.
 */
export function reserve(rank: number): void {
  for (const e of entries) if (e.rank === rank) return;
  entries.add({ rank, placeholder: true, onScreen: true, allowed: true, onChange: () => undefined });
  settle();
}

export function forgo(rank: number): void {
  for (const e of entries) if (e.placeholder && e.rank === rank) entries.delete(e);
  settle();
}

/**
 * Takes a place. `onChange` is called at once with whether it may show him now, and again
 * whenever that changes. Hiding must be immediate (no fade out), so that two never overlap.
 * `onScreen` is the first guess at whether he is in the window, until the place reports.
 */
export function join(rank: number, onChange: (allowed: boolean) => void, onScreen = false): Seat {
  for (const e of entries) if (e.placeholder && e.rank === rank) entries.delete(e);
  const entry: Entry = { rank, onScreen, allowed: true, onChange };
  entries.add(entry);
  let open = true;
  // Ask before telling: a better place may already be on screen.
  entry.allowed = ![...entries].some((o) => o !== entry && o.rank < rank && o.onScreen);
  onChange(entry.allowed);
  settle();
  return {
    report(onScreen: boolean) {
      if (!open || entry.onScreen === onScreen) return;
      entry.onScreen = onScreen;
      settle();
    },
    leave() {
      if (!open) return;
      open = false;
      entries.delete(entry);
      settle();
    },
  };
}

/** For tests: every place, held or waiting. */
export function seatsTaken(): number {
  return entries.size;
}
