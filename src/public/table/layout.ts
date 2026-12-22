// The ways the big table can be arranged: every book together, by year, by topic, or one topic
// pulled into the middle. Pure: works from the public payload, covered by tests/book-table.test.ts.
import { topicsInUse } from "../lib/books";
import type { PublicBook, PublicSite } from "../types";
import { bounds, chance, pack, type Box, type Piece, type Placed } from "./pack";

export interface TableBook extends Piece {
  book: PublicBook;
  /** Cover width, which is what the rating sets. */
  cover: number;
  /** A book being read may lie open, face down; it takes two covers' width. */
  open: boolean;
}

export type Arrangement = { by: "all" } | { by: "years"; year: string | null } | { by: "topics"; topic: string | null };

export interface TableLabel {
  text: string;
  x: number;
  y: number;
  size: number;
  /** The label and its books together. */
  box: Box;
}

export interface TableLayout {
  places: Placed<TableBook>[];
  labels: TableLabel[];
  bounds: Box;
}

const EARLIER = "Earlier";
const READING = "Reading now";

/**
 * How wide a cover lies on the table. Only what the public site may show counts: a book without
 * a public rating is simply small, whatever the reason.
 */
export function coverWidth(book: Pick<PublicBook, "status" | "rating" | "favorite">): number {
  if (book.status === "reading") return 168;
  const r = book.rating ?? 0;
  if (r >= 10) return 392;
  if (r >= 9) return 282;
  if (r >= 8 || book.favorite) return 186;
  return 112;
}

/** Every book that goes on the table: finished and being read. */
export function tableBooks(site: Pick<PublicSite, "finished" | "reading_now">): TableBook[] {
  return [...site.finished, ...site.reading_now].map((book) => {
    const cover = coverWidth(book);
    const reading = book.status === "reading";
    const open = reading && chance(`${book.slug}open`) < 0.35;
    const height = cover * 1.5;
    const swing = cover > 250 ? 5 : cover > 180 ? 8 : 13;
    return { id: book.slug, book, cover, open, w: open ? cover * 2 : cover, h: height + (reading && !open ? height * 0.13 : 0), rot: (chance(`${book.slug}r`) - 0.5) * swing * (reading ? 1.5 : 1) };
  });
}

/** The groups for "by year", newest first, then books with no date, then the ones being read. */
export function yearNames(books: readonly TableBook[]): string[] {
  const years = [...new Set(books.map((b) => (b.book.status === "finished" ? b.book.finished_year : null)))].filter((y): y is number => y !== null).sort((a, b) => b - a);
  const names = years.map(String);
  if (books.some((b) => b.book.status === "finished" && b.book.finished_year === null)) names.push(EARLIER);
  if (books.some((b) => b.book.status === "reading")) names.push(READING);
  return names;
}

const yearOf = (b: TableBook): string => (b.book.status === "reading" ? READING : b.book.finished_year === null ? EARLIER : String(b.book.finished_year));
const biggestFirst = (a: TableBook, b: TableBook): number => b.cover - a.cover || chance(a.id) - chance(b.id);

function layAll(books: readonly TableBook[], wide: boolean): Placed<TableBook>[] {
  const [rx, ry] = wide ? [1320, 820] : [760, 1240];
  const sorted = [...books].sort(biggestFirst);
  const big = sorted.filter((b) => b.cover > 250).length;
  const items = sorted.map((b, i) => {
    // The large ones are spread evenly like seeds in a sunflower; the rest fall where they fall.
    const large = i < big;
    const angle = large ? i * 2.39996 + 0.9 : chance(`${b.id}q`) * 6.283;
    const far = large ? Math.sqrt((i + 0.35) / big) * 0.78 : Math.sqrt(0.12 + 0.88 * chance(`${b.id}z`));
    return { ...b, tx: Math.cos(angle) * far * rx, ty: Math.sin(angle) * far * ry };
  });
  return pack(items, wide ? { ax: 1.32, ay: 0.76 } : { ax: 0.8, ay: 1.25 });
}

function cluster(books: readonly TableBook[]): Placed<TableBook>[] {
  const items = [...books].sort(biggestFirst).map((b) => ({ ...b, tx: (chance(`${b.id}c`) - 0.5) * 90, ty: (chance(`${b.id}d`) - 0.5) * 60 }));
  return pack(items, { ax: 1.2, ay: 0.85, gap: 15 });
}

/** Roughly how wide a label is set, in the site's heading face. */
const labelWidth = (text: string, size: number) => text.length * size * 0.56;

/** Named groups side by side: in columns when `columns` is given, otherwise packed together. */
function layGroups(groups: readonly [string, TableBook[]][], wide: boolean, columns?: number): Omit<TableLayout, "bounds"> {
  const made = groups.map(([name, books]) => {
    const places = cluster(books);
    const box = bounds(places);
    const size = name.length > 5 ? 150 : 270;
    const head = name ? size * 0.9 : 0;
    return { id: `g-${name}`, rot: 0, name, places, box, size, head, w: Math.max(box.x1 - box.x0, name ? labelWidth(name, size) : 0), h: box.y1 - box.y0 + head };
  });
  let spots: Placed<(typeof made)[number]>[] = [];
  if (columns) {
    let y = 0;
    for (let i = 0; i < made.length; i += columns) {
      let x = 0;
      let tallest = 0;
      for (const g of made.slice(i, i + columns)) {
        spots.push({ o: g, x: x + g.w / 2, y: y + g.h / 2 });
        x += g.w + 150;
        tallest = Math.max(tallest, g.h);
      }
      y += tallest + 130;
    }
  } else {
    spots = pack([...made].sort((a, b) => b.w * b.h - a.w * a.h), { ax: wide ? 1.4 : 0.7, ay: wide ? 0.7 : 1.4, gap: 100 });
  }
  const places: Placed<TableBook>[] = [];
  const labels: TableLabel[] = [];
  for (const { o: g, x, y } of spots) {
    const left = x - g.w / 2;
    const top = y - g.h / 2;
    for (const p of g.places) places.push({ o: p.o, x: p.x + left - g.box.x0, y: p.y + top + g.head - g.box.y0 });
    if (g.name) labels.push({ text: g.name, x: left, y: top, size: g.size, box: { x0: left, y0: top, x1: left + g.w, y1: top + g.h } });
  }
  return { places, labels };
}

function layTopic(books: readonly TableBook[], topic: string, wide: boolean): Omit<TableLayout, "bounds"> {
  const inside = books.filter((b) => b.book.topics.includes(topic));
  const outside = books.filter((b) => !b.book.topics.includes(topic));
  const middle = cluster(inside);
  const b = bounds(middle);
  const size = Math.min(300, Math.max(170, (b.x1 - b.x0) / (topic.length * 0.56)));
  const width = labelWidth(topic, size);
  const box: Box = { x0: Math.min(b.x0, -width / 2), y0: b.y0 - size * 0.95, x1: Math.max(b.x1, width / 2), y1: b.y1 };
  // Everything else is pushed back, leaving clear table around the topic.
  const moat = 190;
  const reach = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2 + moat;
  const clear: Placed = { o: { id: "clear", w: box.x1 - box.x0 + moat * 2, h: box.y1 - box.y0 + moat * 2, rot: 0 }, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  const pushed = [...outside].sort(biggestFirst).map((o) => {
    const a = chance(`${o.id}q`) * 6.283;
    return { ...o, tx: clear.x + Math.cos(a) * reach * (wide ? 1.15 : 0.8), ty: clear.y + Math.sin(a) * reach * (wide ? 0.8 : 1.15) };
  });
  return {
    places: [...middle, ...pack(pushed, { ax: wide ? 1.3 : 0.8, ay: wide ? 0.8 : 1.25, fixed: [clear], squeeze: 3 })],
    labels: [{ text: topic, x: box.x0, y: box.y0, size, box }],
  };
}

/** Where every book lies for one arrangement, centred on 0,0 unless a topic holds the middle. */
export function layTable(books: readonly TableBook[], how: Arrangement, wide: boolean): TableLayout {
  let made: Omit<TableLayout, "bounds">;
  if (how.by === "all") made = { places: layAll(books, wide), labels: [] };
  else if (how.by === "years") {
    made = layGroups(yearNames(books).map((name) => [name, books.filter((b) => yearOf(b) === name)]), wide, wide ? 3 : 1);
  } else if (how.topic && books.some((b) => b.book.topics.includes(how.topic as string))) made = layTopic(books, how.topic, wide);
  else {
    // Each book goes with the first of its topics; the biggest topics are the ones labelled.
    const groups = new Map<string, TableBook[]>();
    for (const b of books) {
      const t = b.book.topics[0] ?? "And the rest";
      groups.set(t, [...(groups.get(t) ?? []), b]);
    }
    made = layGroups([...groups], wide);
  }
  const box = bounds(made.places);
  for (const l of made.labels) {
    box.x0 = Math.min(box.x0, l.box.x0);
    box.x1 = Math.max(box.x1, l.box.x1);
    box.y0 = Math.min(box.y0, l.box.y0);
  }
  return { ...made, bounds: { x0: box.x0 - 90, y0: box.y0 - 90, x1: box.x1 + 90, y1: box.y1 + 90 } };
}

/** Topics on the table, most used first. */
export function tableTopics(books: readonly TableBook[]): string[] {
  return topicsInUse(books.map((b) => b.book)).map((t) => t.topic);
}
