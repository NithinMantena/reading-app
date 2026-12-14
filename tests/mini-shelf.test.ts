import { afterEach, describe, expect, it } from "vitest";
import { forgo, join, reserve, seatsTaken, type Seat } from "../src/public/mini/presence";
import { handAt } from "../src/public/mini/rig";
import { faceX, SHELF, SHELF_PERIOD, shelfFrame, shelfStill, TIP, type ShelfFrame } from "../src/public/mini/shelf";
import { BEATS, frameAt, frameReturn, frameStill, type Stage } from "../src/public/mini/timeline";

const stage = (): Stage => ({ unit: 0.56, unitCard: 0.86, floorY: 61, spawnX: 285, trapX: 520, ruleY: 158, landX: 840, landY: 1131, aimSide: -1, aimDrop: 44, fallFrom: null });

describe("Mini Nithin: the speech bubble", () => {
  it("stays up for as long as he is on the card, in every mode", () => {
    for (const t of [BEATS.point + 0.6, BEATS.idle, BEATS.idle + 3, BEATS.idle + 6.5, BEATS.idle + 11, BEATS.idle + 40]) expect(frameAt(t, stage()).bubble, `at ${t}`).toBeGreaterThanOrEqual(0.99);
    expect(frameStill(stage()).bubble).toBe(1);
    expect(frameReturn(0.5, stage()).bubble).toBeCloseTo(0);
    for (const tau of [2.5, 6, 13, 30]) expect(frameReturn(tau, stage()).bubble).toBeGreaterThanOrEqual(0.99);
  });
});

/** Where a hand is, in units right of the corner the book tips on and above the shelf. */
function hand(f: ShelfFrame, side: "l" | "r"): [number, number] {
  const [x, y] = handAt(f.pose, side);
  return [SHELF.feet + x, -y];
}

/** How far a point is from the book's face, along its outward normal (positive: outside the book). */
function offFace(f: ShelfFrame, [x, h]: [number, number]): number {
  const a = (f.lean * Math.PI) / 180;
  return (x - faceX(h, f.lean)) * Math.cos(a);
}

describe("Mini Nithin: holding up the last book", () => {
  const moments = [...Array.from({ length: 60 }, (_, i) => (i * TIP.loop) / 60), ...Array.from({ length: 140 }, (_, i) => TIP.loop + (i * 2 * SHELF_PERIOD) / 140)];

  it("never draws a broken number", () => {
    for (const t of moments) {
      const f = shelfFrame(t);
      expect(Number.isFinite(f.lean)).toBe(true);
      for (const v of Object.values(f.pose)) expect(Number.isFinite(v), `at ${t}`).toBe(true);
    }
  });

  it("keeps both hands flat on the book once he has caught it", () => {
    for (const f of [...moments.filter((t) => t >= TIP.catch).map(shelfFrame), shelfStill()]) {
      for (const side of ["l", "r"] as const) {
        const d = offFace(f, hand(f, side));
        expect(d).toBeGreaterThan(2);
        expect(d).toBeLessThan(7);
      }
    }
  });

  it("lets the book lean over him, never upright and never flat", () => {
    expect(shelfFrame(0).lean).toBe(0);
    for (const t of moments.filter((t) => t >= TIP.catch)) {
      const { lean } = shelfFrame(t);
      expect(lean).toBeGreaterThan(SHELF.lean - 1);
      expect(lean).toBeLessThan(SHELF.lean + 3.5);
    }
    expect(shelfStill().lean).toBe(SHELF.lean);
  });

  it("stands clear of the book, inside the room kept for him", () => {
    for (const f of [...moments.map(shelfFrame), shelfStill()]) {
      // His feet are on the shelf, to the right of where the book's foot was.
      expect(f.pose.lfy).toBeCloseTo(-2.6);
      expect(f.pose.rfy).toBeCloseTo(-2.6);
      expect((SHELF.feet + f.pose.lfx - 6) * SHELF.unit).toBeGreaterThan(0);
      expect((SHELF.feet + f.pose.rfx + 10) * SHELF.unit).toBeLessThan(SHELF.room);
    }
  });
});

describe("Mini Nithin: only one at a time", () => {
  const seats: Seat[] = [];
  const take = (rank: number, onScreen = false) => {
    const log: boolean[] = [];
    const seat = join(rank, (ok) => log.push(ok), onScreen);
    seats.push(seat);
    return { seat, log, now: () => log[log.length - 1] };
  };
  afterEach(() => {
    for (const s of seats.splice(0)) s.leave();
    forgo(0);
    expect(seatsTaken()).toBe(0);
  });

  it("lets a place show him only while no better place has him on screen", () => {
    const cameo = take(0);
    const shelf = take(1);
    expect(cameo.now()).toBe(true);
    expect(shelf.now()).toBe(true);
    shelf.seat.report(true);
    expect(cameo.now()).toBe(true);
    cameo.seat.report(true);
    expect(shelf.now()).toBe(false);
    cameo.seat.report(false);
    expect(shelf.now()).toBe(true);
    cameo.seat.report(true);
    cameo.seat.leave();
    expect(shelf.now()).toBe(true);
  });

  it("keeps the place of one still loading, until it arrives or gives up", () => {
    reserve(0);
    const shelf = take(1);
    expect(shelf.now()).toBe(false);
    forgo(0);
    expect(shelf.now()).toBe(true);

    reserve(0);
    expect(shelf.now()).toBe(false);
    // It arrives, at first counted as on screen, then finds it is not.
    const cameo = take(0, true);
    expect(seatsTaken()).toBe(2);
    expect(shelf.now()).toBe(false);
    cameo.seat.report(false);
    expect(shelf.now()).toBe(true);
  });
});
