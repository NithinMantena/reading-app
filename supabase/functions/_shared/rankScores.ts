// Scores from "Rank my books" (Dec 11, 2026, his scale): the forced ranking is the rating
// system, on a 5 to 10 scale in half points centred on 7.5. Pure functions, shared by the desk
// (live preview) and the API (which recomputes before it writes anything). Unit tested.
//
//   10   changed my life and the way I think
//    9   highly suggest reading
//  7.5   average: not especially enjoyable, but not bad
//    6   don't read
//    5   misleading or wrong: don't read

/** The scores, best first. */
export const SCORE_TIERS = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5] as const;

/** His words for the anchor scores. */
export const TIER_MEANING: Readonly<Record<number, string>> = {
  10: "Changed my life and the way I think",
  9: "Highly suggest reading",
  7.5: "Average: not especially enjoyable, but not bad",
  6: "Don't read",
  5: "Misleading or wrong: don't read",
};

/**
 * Default share of the ranking at each score, in percent, best first (sums to 100). Bell
 * shaped around 7.5 with a slightly longer top tail, so the mean lands on about 7.5 and only
 * the very top books reach 10.
 */
export const DEFAULT_SHARES: readonly number[] = [4, 5, 8, 11, 13, 18, 13, 11, 9, 5, 3];

const TIERS = SCORE_TIERS.length;

/**
 * How many books land at each score for a ranking of n books, from shares in percent. Uses the
 * rounded cumulative share, so the counts always add up to n and the order is kept. With two or
 * more books the top score and the bottom score each get at least one book.
 */
export function countsFromShares(n: number, shares: readonly number[] = DEFAULT_SHARES): number[] {
  if (!Number.isInteger(n) || n < 0) throw new Error("n must be a whole number");
  const s = normaliseShares(shares);
  const counts = new Array<number>(TIERS).fill(0);
  let cum = 0, prev = 0;
  for (let k = 0; k < TIERS; k++) {
    cum += s[k];
    const edge = k === TIERS - 1 ? n : Math.round((cum * n) / 100);
    counts[k] = Math.max(0, edge - prev);
    prev = Math.max(prev, edge);
  }
  if (n >= 2) {
    if (counts[0] === 0) take(counts, 0, 1);
    if (counts[TIERS - 1] === 0) take(counts, TIERS - 1, -1);
  }
  return counts;
}

/** Give tier `to` one book from the nearest tier in direction `dir` that has more than one. */
function take(counts: number[], to: number, dir: 1 | -1) {
  for (let k = to + dir; k >= 0 && k < counts.length; k += dir) {
    if (counts[k] > 1 || (counts[k] === 1 && k !== 0 && k !== counts.length - 1)) {
      counts[k]--;
      counts[to]++;
      return;
    }
  }
}

function normaliseShares(shares: readonly number[]): number[] {
  if (shares.length !== TIERS || shares.some((x) => typeof x !== "number" || !Number.isFinite(x) || x < 0)) {
    throw new Error(`shares must be ${TIERS} non-negative numbers`);
  }
  const total = shares.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new Error("shares must not all be zero");
  return shares.map((x) => (x * 100) / total);
}

/** Shares in percent (one decimal) from counts, to carry a tweak over to a longer ranking. */
export function sharesFromCounts(counts: readonly number[]): number[] {
  const n = counts.reduce((a, b) => a + b, 0);
  return counts.map((c) => (n ? Math.round((c * 1000) / n) / 10 : 0));
}

/** Null when the counts fit a ranking of n books, otherwise what is wrong, in plain words. */
export function checkCounts(counts: unknown, n: number): string | null {
  if (!Array.isArray(counts) || counts.length !== TIERS) return `counts must list ${TIERS} numbers, one for each score from 10 down to 5`;
  if (counts.some((c) => !Number.isInteger(c) || c < 0)) return "counts must be whole numbers, zero or more";
  const sum = (counts as number[]).reduce((a, b) => a + b, 0);
  if (sum !== n) return `counts add up to ${sum}, but the ranking has ${n} books`;
  return null;
}

/** The score at each position (0 = top) for counts that add up to the ranking's length. */
export function scoreAt(index: number, counts: readonly number[]): number {
  let edge = 0;
  for (let k = 0; k < TIERS; k++) {
    edge += counts[k];
    if (index < edge) return SCORE_TIERS[k];
  }
  return SCORE_TIERS[TIERS - 1];
}

/** Every ranked book's score, in rank order. Throws when the counts don't fit. */
export function scoresFromCounts(order: readonly string[], counts: readonly number[]): Map<string, number> {
  const problem = checkCounts(counts, order.length);
  if (problem) throw new Error(problem);
  return new Map(order.map((id, i) => [id, scoreAt(i, counts)]));
}

/** Average score for a set of counts (null for an empty ranking). */
export function meanScore(counts: readonly number[]): number | null {
  const n = counts.reduce((a, b) => a + b, 0);
  if (!n) return null;
  return counts.reduce((s, c, k) => s + c * SCORE_TIERS[k], 0) / n;
}

/**
 * Move the boundary under one score: +1 gives that score one more book, taken from the next
 * lower score that has one (for the bottom score, from the next higher one); -1 hands one book
 * down to the next lower score (for the bottom score, up). Order and total are kept.
 */
export function nudgeCount(counts: readonly number[], tier: number, delta: 1 | -1): number[] {
  const out = [...counts];
  if (tier < 0 || tier >= TIERS) return out;
  const dir = tier === TIERS - 1 ? -1 : 1;
  if (delta === 1) {
    for (let k = tier + dir; k >= 0 && k < TIERS; k += dir) {
      if (out[k] > 0) { out[k]--; out[tier]++; break; }
    }
  } else if (out[tier] > 0) {
    out[tier]--;
    out[tier + dir]++;
  }
  return out;
}

/**
 * Score for a book newly placed at `index` after scores were applied: the score its position
 * gets under the applied shares for the new length, kept between the scores of the books just
 * above and below it so the ranking stays in order and no other book has to change.
 */
export function scoreForNewBook(order: readonly string[], index: number, ratings: ReadonlyMap<string, number | null | undefined>, shares: readonly number[]): number {
  const counts = countsFromShares(order.length, shares);
  let score = scoreAt(index, counts);
  const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
  for (let i = index - 1; i >= 0; i--) {
    const r = ratings.get(order[i]);
    if (num(r)) { score = Math.min(score, r); break; }
  }
  for (let i = index + 1; i < order.length; i++) {
    const r = ratings.get(order[i]);
    if (num(r)) { score = Math.max(score, r); break; }
  }
  return score;
}
