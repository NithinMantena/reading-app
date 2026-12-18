// Wishlist order helpers: moving a book, and putting a new one at the top, a numbered place or
// the bottom. Positions are what the owner sees (1 = next up); indexes are 0-based. Pure.

/** A copy of `list` with the item at `from` moved to `to` (both clamped to the list). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice();
  if (from < 0 || from >= next.length) return next;
  const [it] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, it);
  return next;
}

export type Placement = { at: "top" } | { at: "bottom" } | { at: "position"; n: number };

/** Where a book goes in a list of `length` other books: 0 for the top, `length` for the bottom. */
export function placementIndex(p: Placement, length: number): number {
  if (p.at === "top") return 0;
  // A blank position box means no place was given: the bottom, like the default.
  if (p.at === "bottom" || !Number.isFinite(p.n)) return length;
  return clampPosition(p.n, length + 1) - 1;
}

/** A copy of `list` with `item` at `index` (a copy already in the list is moved, not duplicated). */
export function insertAt<T extends { id: string }>(list: readonly T[], item: T, index: number): T[] {
  const next = list.filter((x) => x.id !== item.id);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return next;
}

/** A position between 1 and `max` (rounded; anything unusable becomes 1). */
export function clampPosition(n: number, max: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(Math.round(n), Math.max(1, max)));
}

/** What he typed in "Move to position…": the 0-based index, or null when it isn't a number. */
export function parsePosition(input: string, length: number): number | null {
  const t = input.trim();
  if (!/^\d+$/.test(t)) return null;
  return clampPosition(Number(t), length) - 1;
}

/** Describe a placement for the confirmation message. */
export function placementText(index: number, length: number): string {
  if (index === 0) return "at the top";
  if (index >= length - 1) return "at the bottom";
  return `at #${index + 1}`;
}
