import { describe, expect, it } from "vitest";
import {
  canUndo, choose, currentPair, estimateLeft, estimateTotal, isComplete, move, newRanking, opponentIndex, parseRankState,
  progress, skip, syncPool, totalBooks, undo, type RankState,
} from "../src/desk/ranking";

const T = "2026-12-11T20:00:00.000Z";

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `b${String(i).padStart(2, "0")}`);

/** Answer every pair from a hidden true order (lower index = better book). */
function runToEnd(s: RankState, truth: string[], max = 10_000): RankState {
  const rank = new Map(truth.map((id, i) => [id, i]));
  for (let i = 0; i < max && !isComplete(s); i++) {
    const p = currentPair(s)!;
    s = choose(s, rank.get(p.book)! < rank.get(p.opponent)! ? p.book : p.opponent, T);
  }
  return s;
}

describe("binary insertion ranking", () => {
  it("recovers the true order in about n·log2(n) choices", () => {
    const truth = ids(50);
    const s = runToEnd(newRanking(truth, T, rng(1)), truth);
    expect(isComplete(s)).toBe(true);
    expect(s.ranked).toEqual(truth);
    expect(s.choices).toBeLessThanOrEqual(estimateTotal(50));
    expect(s.choices).toBeLessThan(50 * Math.log2(50));
    expect(s.completed_at).toBe(T);
    expect(progress(s)).toBe(1);
  });

  it("starts with the first book placed free and counts what is left", () => {
    const s = newRanking(ids(10), T, rng(2));
    expect(s.ranked).toHaveLength(1);
    expect(s.current).not.toBeNull();
    expect(totalBooks(s)).toBe(10);
    expect(estimateLeft(s)).toBe(estimateTotal(10));
    expect(progress(s)).toBe(0);
  });

  it("ignores a winner that is not in the current pair", () => {
    const s = newRanking(ids(5), T, rng(3));
    expect(choose(s, "nope", T)).toBe(s);
  });

  it("keeps each pair's sides stable, and puts the new book on both sides over a run", () => {
    let s = newRanking(ids(30), T, rng(4));
    expect(currentPair(s)).toEqual(currentPair(s));
    let left = 0, right = 0;
    const truth = ids(30);
    const rank = new Map(truth.map((id, i) => [id, i]));
    while (!isComplete(s)) {
      const p = currentPair(s)!;
      if (p.left === p.book) left++;
      else right++;
      s = choose(s, rank.get(p.book)! < rank.get(p.opponent)! ? p.book : p.opponent, T);
    }
    expect(left).toBeGreaterThan(10);
    expect(right).toBeGreaterThan(10);
  });

  it("skip offers a different book from the same range", () => {
    let s = runToEnd(newRanking(ids(8), T, rng(5)), ids(8));
    s = syncPool(s, [...ids(8), "new"], T, rng(5));
    const first = currentPair(s)!;
    expect(first.book).toBe("new");
    const after = skip(s, T);
    const second = currentPair(after)!;
    expect(second.book).toBe("new");
    expect(second.opponent).not.toBe(first.opponent);
    expect(after.current!.lo).toBe(s.current!.lo);
    expect(after.current!.hi).toBe(s.current!.hi);
    expect(after.choices).toBe(s.choices);
  });

  it("skipping every book in range places the book in the middle of it (too close to call)", () => {
    let s = runToEnd(newRanking(ids(4), T, rng(6)), ids(4));
    s = syncPool(s, [...ids(4), "new"], T, rng(6));
    // Narrow to a single book: the new one beats nobody until the range is one wide.
    while (s.current && s.current.hi - s.current.lo > 1) {
      const p = currentPair(s)!;
      s = choose(s, p.opponent, T);
    }
    const tiedWith = s.ranked[s.current!.lo];
    s = skip(s, T);
    expect(isComplete(s)).toBe(true);
    expect(s.ranked.indexOf("new")).toBe(s.ranked.indexOf(tiedWith) + 1);
  });

  it("undo walks back choices and skips one at a time, across placements", () => {
    const truth = ids(12);
    const start = newRanking(truth, T, rng(7));
    const rank = new Map(truth.map((id, i) => [id, i]));
    const states: RankState[] = [start];
    let s = start;
    for (let i = 0; i < 25 && !isComplete(s); i++) {
      const p = currentPair(s)!;
      s = i % 5 === 4 ? skip(s, T) : choose(s, rank.get(p.book)! < rank.get(p.opponent)! ? p.book : p.opponent, T);
      states.push(s);
    }
    for (let i = states.length - 1; i > 0; i--) {
      s = undo(s, T);
      expect(s.ranked).toEqual(states[i - 1].ranked);
      expect(s.pending).toEqual(states[i - 1].pending);
      expect(s.current).toEqual(states[i - 1].current);
      expect(s.choices).toBe(states[i - 1].choices);
    }
    expect(canUndo(s)).toBe(false);
    expect(undo(s, T)).toBe(s);
  });

  it("undo after the last choice reopens the ranking", () => {
    const truth = ids(6);
    const done = runToEnd(newRanking(truth, T, rng(8)), truth);
    const back = undo(done, T);
    expect(isComplete(back)).toBe(false);
    expect(back.completed_at).toBeNull();
    expect(back.ranked).toHaveLength(5);
    expect(runToEnd(back, truth).ranked).toEqual(truth);
  });

  it("resumes from saved JSON exactly where it stopped", () => {
    const truth = ids(20);
    let s = newRanking(truth, T, rng(9));
    const rank = new Map(truth.map((id, i) => [id, i]));
    for (let i = 0; i < 30; i++) {
      const p = currentPair(s)!;
      s = choose(s, rank.get(p.book)! < rank.get(p.opponent)! ? p.book : p.opponent, T);
    }
    const restored = parseRankState(JSON.parse(JSON.stringify(s)))!;
    expect(restored).toEqual(s);
    expect(currentPair(restored)).toEqual(currentPair(s));
    expect(runToEnd(restored, truth).ranked).toEqual(truth);
    // Undo still works after a reload.
    expect(undo(restored, T).choices).toBe(29);
  });

  it("rejects stored states it cannot trust", () => {
    expect(parseRankState(null)).toBeNull();
    expect(parseRankState({ v: 2, ranked: [], pending: [] })).toBeNull();
    expect(parseRankState({ v: 1, ranked: ["a", "b"], pending: ["a"] })).toBeNull();
    expect(parseRankState({ v: 1, ranked: ["a"], pending: [], current: { id: "b", lo: 0, hi: 5, skipped: [] } })).toBeNull();
  });

  it("places only newly finished books into a finished ranking", () => {
    const truth = ids(16);
    const done = runToEnd(newRanking(truth, T, rng(10)), truth);
    const withNew = syncPool(done, [...truth, "late"], T, rng(10));
    expect(withNew.current?.id).toBe("late");
    expect(withNew.completed_at).toBeNull();
    const full = ["b00", "b01", "b02", "late", ...truth.slice(3)];
    const after = runToEnd(withNew, full);
    expect(after.ranked).toEqual(full);
    expect(after.choices - done.choices).toBeLessThanOrEqual(Math.ceil(Math.log2(17)));
    // The original books keep their order.
    expect(after.ranked.filter((id) => id !== "late")).toEqual(truth);
  });

  it("returns the same object when the pool hasn't changed", () => {
    const s = newRanking(ids(5), T, rng(11));
    expect(syncPool(s, [...ids(5)].reverse(), T)).toBe(s);
  });

  it("drops books that are no longer finished and restarts the current search", () => {
    const truth = ids(10);
    let s = newRanking(truth, T, rng(12));
    const rank = new Map(truth.map((id, i) => [id, i]));
    for (let i = 0; i < 12; i++) {
      const p = currentPair(s)!;
      s = choose(s, rank.get(p.book)! < rank.get(p.opponent)! ? p.book : p.opponent, T);
    }
    const gone = s.ranked[0];
    const next = syncPool(s, truth.filter((id) => id !== gone), T);
    expect(next.ranked).not.toContain(gone);
    expect(next.history).toEqual([]);
    if (next.current) expect(next.current).toMatchObject({ lo: 0, hi: next.ranked.length, skipped: [] });
    expect(runToEnd(next, truth.filter((id) => id !== gone)).ranked).toEqual(truth.filter((id) => id !== gone));
  });

  it("fine-tunes a finished ranking with moves that undo cleanly", () => {
    const truth = ids(5);
    const done = runToEnd(newRanking(truth, T, rng(13)), truth);
    const moved = move(done, 4, 0, T);
    expect(moved.ranked).toEqual(["b04", "b00", "b01", "b02", "b03"]);
    expect(undo(moved, T).ranked).toEqual(truth);
    expect(move(done, 0, 9, T)).toBe(done);
    const inProgress = newRanking(truth, T, rng(13));
    expect(move(inProgress, 0, 0, T)).toBe(inProgress);
  });

  it("chooses the middle of the range as the opponent", () => {
    const truth = ids(9);
    const s = runToEnd(newRanking(truth.slice(0, 8), T, rng(14)), truth.slice(0, 8));
    const n = syncPool(s, truth, T, rng(14));
    expect(opponentIndex(n)).toBe(4);
  });

  it("never gets stuck: random choices, skips and undos always leave a pair or a finished ranking", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = rng(seed * 97);
      const all = ids(15);
      let s = newRanking(all, T, r);
      for (let i = 0; i < 400 && !isComplete(s); i++) {
        const x = r();
        if (x < 0.2) s = skip(s, T);
        else if (x < 0.3) s = undo(s, T);
        else {
          const p = currentPair(s)!;
          s = choose(s, r() < 0.5 ? p.book : p.opponent, T);
        }
        if (!isComplete(s)) expect(currentPair(s), `seed ${seed} step ${i}`).not.toBeNull();
        expect([...s.ranked, ...s.pending, ...(s.current ? [s.current.id] : [])].sort()).toEqual(all);
      }
    }
  });
});
