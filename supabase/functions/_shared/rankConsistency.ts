// Consistency report for "Rank my books": how well the owner's 0–10 ratings agree with the
// order he put his finished books in by choosing between them. Pure functions, unit tested.
// Nothing here changes a rating; the desk only offers a suggested one.

export type Ratings = ReadonlyMap<string, number | null | undefined>;

const rated = (r: number | null | undefined): r is number => typeof r === "number" && Number.isFinite(r);

/** Average ranks (1 = first) for values sorted by `better`, with ties sharing the mean rank. */
function averageRanks(values: number[], higherIsBetter: boolean): number[] {
  const idx = values.map((v, i) => ({ v, i })).sort((a, b) => (higherIsBetter ? b.v - a.v : a.v - b.v));
  const out = new Array<number>(values.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j++;
    const mean = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k].i] = mean;
    i = j + 1;
  }
  return out;
}

function pearson(a: number[], b: number[]): number | null {
  const n = a.length;
  if (n < 2) return null;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  if (da === 0 || db === 0) return null;
  return num / Math.sqrt(da * db);
}

/**
 * Spearman rank correlation between the ranking and the ratings, over rated books only.
 * Tied ratings share their average rank (Pearson on ranks). Null when fewer than three books
 * are rated or every rating is the same.
 */
export function spearman(order: string[], ratings: Ratings): number | null {
  const ids = order.filter((id) => rated(ratings.get(id)));
  if (ids.length < 3) return null;
  const position = ids.map((_, i) => i + 1);
  const ratingRank = averageRanks(ids.map((id) => ratings.get(id) as number), true);
  return pearson(position, ratingRank);
}

/** The correlation in plain words. */
export function describeAgreement(rho: number | null): string {
  if (rho === null) return "Not enough rated books to compare yet.";
  if (rho >= 0.9) return "Your ratings agree with your ranking very closely.";
  if (rho >= 0.7) return "Your ratings mostly agree with your ranking.";
  if (rho >= 0.5) return "Your ratings agree with your ranking fairly well, with some clear exceptions.";
  if (rho >= 0.3) return "Your ratings only loosely follow your ranking.";
  if (rho > 0) return "Your ratings barely follow your ranking.";
  return "Your ratings run against your ranking.";
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const roundHalf = (x: number) => Math.round(x * 2) / 2;

/**
 * The rating each ranked book would have if his own ratings were handed out in rank order:
 * rank positions are spread evenly over his rating distribution (best rank gets his highest
 * rating, last rank his lowest, in between by interpolation), rounded to the nearest half
 * point. Unrated books get a suggestion from where they sit. Empty when nothing is rated.
 */
export function impliedRatings(order: string[], ratings: Ratings): Map<string, number> {
  const dist = order.map((id) => ratings.get(id)).filter(rated).sort((a, b) => b - a);
  const out = new Map<string, number>();
  if (!dist.length) return out;
  const n = order.length;
  order.forEach((id, i) => {
    const q = n === 1 ? 0 : i / (n - 1);
    const pos = q * (dist.length - 1);
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    const v = dist[lo] + (dist[hi] - dist[lo]) * (pos - lo);
    out.set(id, roundHalf(v));
  });
  return out;
}

export interface BookCheck {
  id: string;
  /** 1-based position in the ranking. */
  rank: number;
  /** Quarter of the ranking, 1 = top. */
  quarter: 1 | 2 | 3 | 4;
  rating: number | null;
  suggested: number | null;
  /** rating − suggested: negative means rated lower than its rank implies. */
  gap: number | null;
  /** Ranked below this book but rated higher. */
  belowButRatedHigher: string[];
  /** Ranked above this book but rated lower. */
  aboveButRatedLower: string[];
  /** Why the book is flagged, in plain words; null when it is in line. */
  reason: string | null;
}

export interface ConsistencyReport {
  rho: number | null;
  agreement: string;
  ratedCount: number;
  medianRating: number | null;
  /** Pairs where the higher-ranked book has the lower rating. */
  invertedPairs: number;
  /** Rated pairs compared (ties in rating excluded). */
  comparablePairs: number;
  /** Rated books out of line with their rank, biggest disagreement first. */
  outOfLine: BookCheck[];
  /** Every ranked book in rank order. */
  books: BookCheck[];
  /** Unrated books in rank order, with a suggested rating. */
  unrated: BookCheck[];
}

/** A rated book is out of line when its rating is a point or more from what its rank implies,
 *  or it sits in the top quarter but is rated below the median (or the bottom quarter and above it). */
export const GAP_THRESHOLD = 1;

export function consistencyReport(order: string[], ratings: Ratings): ConsistencyReport {
  const n = order.length;
  const suggested = impliedRatings(order, ratings);
  const values = order.map((id) => ratings.get(id)).filter(rated);
  const med = median(values);
  const books: BookCheck[] = order.map((id, i) => {
    const r = ratings.get(id);
    const rating = rated(r) ? r : null;
    const s = suggested.get(id) ?? null;
    return {
      id, rank: i + 1, quarter: (Math.min(3, Math.floor((i * 4) / Math.max(1, n))) + 1) as 1 | 2 | 3 | 4,
      rating, suggested: s, gap: rating !== null && s !== null ? Math.round((rating - s) * 10) / 10 : null,
      belowButRatedHigher: [], aboveButRatedLower: [], reason: null,
    };
  });

  let inverted = 0, comparable = 0;
  for (let i = 0; i < n; i++) {
    const a = books[i];
    if (a.rating === null) continue;
    for (let j = i + 1; j < n; j++) {
      const b = books[j];
      if (b.rating === null || b.rating === a.rating) continue;
      comparable++;
      if (a.rating < b.rating) {
        inverted++;
        a.belowButRatedHigher.push(b.id);
        b.aboveButRatedLower.push(a.id);
      }
    }
  }
  // Largest rating disagreements first within each list.
  const ratingOf = (id: string) => ratings.get(id) as number;
  for (const b of books) {
    if (b.rating === null) continue;
    b.belowButRatedHigher.sort((x, y) => ratingOf(y) - ratingOf(x));
    b.aboveButRatedLower.sort((x, y) => ratingOf(x) - ratingOf(y));
  }

  for (const b of books) {
    if (b.rating === null || med === null) continue;
    const reasons: string[] = [];
    if (b.quarter === 1 && b.rating < med) reasons.push(`ranked in your top quarter but rated below your median (${fmt(med)})`);
    if (b.quarter === 4 && b.rating > med) reasons.push(`ranked in your bottom quarter but rated above your median (${fmt(med)})`);
    if (b.gap !== null && Math.abs(b.gap) >= GAP_THRESHOLD) {
      reasons.push(b.gap < 0 ? `rated ${fmt(-b.gap)} lower than its rank suggests` : `rated ${fmt(b.gap)} higher than its rank suggests`);
    }
    b.reason = reasons.length ? capitalise(reasons.join("; ")) : null;
  }

  const size = (b: BookCheck) => Math.abs(b.gap ?? 0);
  const outOfLine = books.filter((b) => b.reason)
    .sort((x, y) => size(y) - size(x)
      || (y.belowButRatedHigher.length + y.aboveButRatedLower.length) - (x.belowButRatedHigher.length + x.aboveButRatedLower.length)
      || x.rank - y.rank);

  const rho = spearman(order, ratings);
  return {
    rho, agreement: describeAgreement(rho), ratedCount: values.length, medianRating: med,
    invertedPairs: inverted, comparablePairs: comparable, outOfLine, books,
    unrated: books.filter((b) => b.rating === null),
  };
}

export function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(1);
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
