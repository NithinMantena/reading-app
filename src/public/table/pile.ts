// The front table on the home page: which books are dealt for a year, and where they land.
// Pure, covered by tests/book-table.test.ts.
import type { LeadPick } from "../lib/books";
import type { PublicBook, PublicSite } from "../types";
import { bounds, chance, pack } from "./pack";

/** More than this and the covers get too small to be favourites. */
const MOST = 9;

/** Years with something rated highly enough to show, newest first. */
export function frontYears(site: Pick<PublicSite, "finished">): number[] {
  return [...new Set(site.finished.filter((b) => b.rating !== null && b.rating >= 8).map((b) => b.finished_year))].filter((y): y is number => y !== null).sort((a, b) => b - a);
}

/** The year's favourites, best first. `lead` (the book he features) goes first even without a rating. */
export function frontTable(site: Pick<PublicSite, "finished">, year: number | null, lead: LeadPick | null): PublicBook[] {
  const favourites = site.finished
    .filter((b) => year !== null && b.finished_year === year && b.rating !== null && b.rating >= 8)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(b.favorite) - Number(a.favorite));
  if (!lead) return favourites.slice(0, MOST);
  return [lead.book, ...favourites.filter((b) => b.slug !== lead.book.slug)].slice(0, MOST);
}

export interface PileSpot {
  /** Cover width and the top left corner, in pixels of the pile's box. */
  w: number;
  x: number;
  y: number;
  rot: number;
}

const widthOf = (b: PublicBook): number => {
  const r = b.rating ?? 8;
  return r >= 10 ? 392 : r >= 9.5 ? 350 : r >= 9 ? 310 : r >= 8.5 ? 232 : 178;
};

/** Deals the books a few different ways and keeps the deal that lets them be largest in this box. */
export function layPile(books: readonly PublicBook[], w: number, h: number, leadSlug?: string): PileSpot[] {
  if (!books.length) return [];
  const shape = Math.sqrt(w / Math.max(1, h));
  const top = Math.max(...books.map(widthOf));
  let best: { spots: PileSpot[]; scale: number } | null = null;
  for (let k = 0; k < 30; k++) {
    const items = books.map((b, i) => {
      const cover = b.slug === leadSlug ? top : widthOf(b);
      return { id: b.slug, i, cover, w: cover + 16, h: cover * 1.5 + 16, rot: (chance(`${b.slug}p`) - 0.5) * 13, tx: (chance(`${b.slug}${k}x`) - 0.5) * 640 * shape, ty: ((chance(`${b.slug}${k}y`) - 0.5) * 640) / shape };
    });
    const placed = pack(items, { ax: shape, ay: 1 / shape, gap: 8, squeeze: (k % 3) * 2 });
    const box = bounds(placed);
    const scale = Math.min(1.25, (w - 24) / (box.x1 - box.x0), (h - 24) / (box.y1 - box.y0));
    if (best && scale <= best.scale) continue;
    const spots: PileSpot[] = [];
    for (const { o, x, y } of placed) {
      const cw = o.cover * scale;
      spots[o.i] = { w: cw, x: w / 2 + (x - (box.x0 + box.x1) / 2) * scale - cw / 2, y: h / 2 + (y - (box.y0 + box.y1) / 2) * scale - (cw * 1.5) / 2, rot: o.rot };
    }
    best = { spots, scale };
  }
  return best?.spots ?? [];
}
