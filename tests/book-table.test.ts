// The big table, the front table and the book scenes: nothing overlaps, sizes give away nothing
// the ratings rule hides, and only the first ten books are animated.
import { describe, expect, it } from "vitest";
import { FIXTURE } from "../src/public/fixture";
import { SCENES } from "../src/public/scenes/art";
import { coverWidth, layTable, tableBooks, tableTopics, yearNames, type Arrangement } from "../src/public/table/layout";
import { frontTable, frontYears, layPile } from "../src/public/table/pile";
import type { PublicBook } from "../src/public/types";

const finished: PublicBook[] = Array.from({ length: 60 }, (_, i) => ({
  ...FIXTURE.finished[0],
  slug: `book-${i}`,
  title: `Book ${i}`,
  rating: [null, 8, 8.5, 9, null, 9.5, null, 10][i % 8],
  favorite: false,
  finished_year: 2026 - (i % 4),
  finished_on: null,
  topics: [["History", "Business", "Science", "Fiction"][(i * 7) % 4]],
}));
const site = { ...FIXTURE, finished };

/** Corners of a tilted cover, for a separating-axis test. */
function corners(x: number, y: number, w: number, h: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * w * Math.cos(a) - j * h * Math.sin(a)) / 2, y + (i * w * Math.sin(a) + j * h * Math.cos(a)) / 2]);
}
function overlap(a: number[][], b: number[][]): boolean {
  for (const p of [a, b])
    for (let i = 0; i < 4; i++) {
      const n = [p[(i + 1) % 4][1] - p[i][1], p[i][0] - p[(i + 1) % 4][0]];
      const on = (q: number[][]) => q.map((c) => c[0] * n[0] + c[1] * n[1]);
      const [pa, pb] = [on(a), on(b)];
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
  return true;
}

describe("the big table", () => {
  const books = tableBooks(site);
  const ways: Arrangement[] = [{ by: "all" }, { by: "years", year: null }, { by: "topics", topic: null }, { by: "topics", topic: "History" }];

  it("lays every book once, with no two covers overlapping, however it is arranged", () => {
    for (const how of ways)
      for (const wide of [true, false]) {
        const { places } = layTable(books, how, wide);
        expect(new Set(places.map((p) => p.o.id)).size).toBe(books.length);
        const boxes = places.map(({ o, x, y }) => corners(x, y, o.cover, o.cover * 1.5, o.rot));
        for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) expect(overlap(boxes[i], boxes[j])).toBe(false);
      }
  });

  it("makes better books larger and gives every unrated book the same size", () => {
    const w = (rating: number | null) => coverWidth({ status: "finished", rating, favorite: false });
    expect(w(10)).toBeGreaterThan(w(9));
    expect(w(9)).toBeGreaterThan(w(8));
    expect(w(8)).toBeGreaterThan(w(null));
  });

  it("offers the years and topics that are there", () => {
    expect(yearNames(books).slice(0, 2)).toEqual(["2026", "2025"]);
    expect(tableTopics(books)).toEqual(expect.arrayContaining(["History", "Business"]));
  });
});

describe("the front table", () => {
  it("shows only books rated 8 or more, best first, unless he features one himself", () => {
    expect(frontYears(site)).not.toContain(null);
    for (const y of frontYears(site)) {
      const ratings = frontTable(site, y, null).map((b) => b.rating);
      expect(ratings.every((r) => r !== null && r >= 8)).toBe(true);
      expect([...ratings].sort((a, b) => (b ?? 0) - (a ?? 0))).toEqual(ratings);
    }
    const chosen = finished[0];
    expect(frontTable(site, 2026, { book: chosen, reason: "chosen", year: 2026 } as never)[0]).toBe(chosen);
  });

  it("keeps the pile inside its box on phones and desktops", () => {
    for (const [w, h] of [[370, 460], [1000, 700]]) {
      const books = frontTable(site, frontYears(site)[0], null);
      const spots = layPile(books, w, h);
      expect(spots).toHaveLength(books.length);
      for (const s of spots) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.y).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w).toBeLessThanOrEqual(w);
        expect(s.y + s.w * 1.5).toBeLessThanOrEqual(h);
      }
    }
  });
});

describe("book scenes", () => {
  it("animates exactly the first ten books, and not Focus", () => {
    expect(Object.keys(SCENES)).toHaveLength(10);
    expect(SCENES).not.toHaveProperty("focus");
  });
});
