import { describe, expect, it } from "vitest";
import { consistencyReport, describeAgreement, impliedRatings, median, spearman } from "../src/desk/rankConsistency";

const map = (o: Record<string, number | null>) => new Map(Object.entries(o));

describe("Spearman rank correlation", () => {
  it("is 1 when ratings follow the ranking and -1 when they run against it", () => {
    const order = ["a", "b", "c", "d", "e"];
    expect(spearman(order, map({ a: 10, b: 9, c: 8, d: 7, e: 6 }))).toBeCloseTo(1);
    expect(spearman(order, map({ a: 6, b: 7, c: 8, d: 9, e: 10 }))).toBeCloseTo(-1);
  });

  it("gives tied ratings their average rank", () => {
    // Positions 1..4, rating ranks 1.5, 1.5, 3, 4: Pearson on ranks.
    const rho = spearman(["a", "b", "c", "d"], map({ a: 9, b: 9, c: 8, d: 7 }))!;
    expect(rho).toBeCloseTo(0.9487, 3);
  });

  it("skips unrated books and needs three rated ones", () => {
    expect(spearman(["a", "x", "b"], map({ a: 9, x: null, b: 8 }))).toBeNull();
    expect(spearman(["a", "x", "b", "c"], map({ a: 9, x: null, b: 8, c: 7 }))).toBeCloseTo(1);
    expect(spearman(["a", "b", "c"], map({ a: 8, b: 8, c: 8 }))).toBeNull();
  });

  it("describes agreement in plain words", () => {
    expect(describeAgreement(0.95)).toMatch(/very closely/);
    expect(describeAgreement(0.75)).toMatch(/mostly/);
    expect(describeAgreement(-0.2)).toMatch(/against/);
    expect(describeAgreement(null)).toMatch(/Not enough/);
  });
});

describe("suggested ratings from rank", () => {
  it("hands out his own ratings in rank order", () => {
    const order = ["a", "b", "c", "d", "e"];
    const r = map({ a: 6, b: 10, c: 8, d: 9, e: 7 });
    expect([...impliedRatings(order, r).values()]).toEqual([10, 9, 8, 7, 6]);
  });

  it("interpolates for unrated books and rounds to half points", () => {
    const order = ["a", "x", "b"];
    const s = impliedRatings(order, map({ a: 10, x: null, b: 7 }));
    expect(s.get("a")).toBe(10);
    expect(s.get("x")).toBe(8.5);
    expect(s.get("b")).toBe(7);
  });

  it("suggests nothing when nothing is rated", () => {
    expect(impliedRatings(["a", "b"], map({ a: null, b: null })).size).toBe(0);
  });

  it("computes medians", () => {
    expect(median([7, 9, 8])).toBe(8);
    expect(median([7, 8, 9, 10])).toBe(8.5);
    expect(median([])).toBeNull();
  });
});

describe("consistency report", () => {
  // Ranked best first. "low" is ranked 2nd but rated 6; "high" is ranked last but rated 10.
  const order = ["a", "low", "b", "c", "d", "e", "f", "high"];
  const ratings = map({ a: 10, low: 6, b: 9, c: 8.5, d: 8, e: 7.5, f: 7, high: 10 });
  const report = consistencyReport(order, ratings);

  it("counts pairs where the higher-ranked book has the lower rating", () => {
    // low (6) is above 6 books rated higher; f (7), e (7.5), d (8), c (8.5), b (9) are above high (10).
    expect(report.invertedPairs).toBe(6 + 5);
    expect(report.comparablePairs).toBe(27);
  });

  it("flags the books out of line, biggest disagreement first", () => {
    // Same size of gap and same number of conflicts: higher rank first.
    expect(report.outOfLine.map((b) => b.id)).toEqual(["low", "high"]);
    const low = report.outOfLine.find((b) => b.id === "low")!;
    expect(low.rank).toBe(2);
    expect(low.suggested).toBe(10);
    expect(low.gap).toBe(-4);
    expect(low.reason).toMatch(/top quarter but rated below your median/);
    // Ranked above these but rated them higher, highest rated first.
    expect(low.belowButRatedHigher).toEqual(["high", "b", "c", "d", "e", "f"]);
    const high = report.outOfLine[1];
    expect(high.reason).toMatch(/bottom quarter but rated above your median/);
    expect(high.aboveButRatedLower.slice(0, 2)).toEqual(["low", "f"]);
  });

  it("lists unrated books with a suggestion, and leaves consistent books alone", () => {
    const r = consistencyReport(["a", "x", "b", "c"], map({ a: 9, x: null, b: 8, c: 7 }));
    expect(r.outOfLine).toEqual([]);
    expect(r.unrated.map((b) => [b.id, b.rank, b.suggested])).toEqual([["x", 2, 8.5]]);
    expect(r.rho).toBeCloseTo(1);
  });
});
