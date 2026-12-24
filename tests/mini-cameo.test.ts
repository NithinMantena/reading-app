import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cameoRequest, CAMEO_PUBLIC } from "../src/public/mini/gate";
import { planStage, type Measured } from "../src/public/mini/layout";
import { MiniNithin } from "../src/public/mini/MiniNithin";
import { handAt, mix, pose, POSE_KEYS, solve, STAND, type Pose } from "../src/public/mini/rig";
import { advance, BEATS, frameAt, frameReturn, frameStill, HANG_WAIT, inHeader, newRun, TRAP_HALF, type Frame, type Stage } from "../src/public/mini/timeline";

const stage = (patch: Partial<Stage> = {}): Stage => ({ unit: 0.56, unitCard: 0.86, floorY: 61, spawnX: 285, trapX: 520, ruleY: 158, landX: 840, landY: 1131, aimSide: -1, aimDrop: 44, fallFrom: null, ...patch });
const phone = (): Stage => stage({ unitCard: 0.68, spawnX: 125, trapX: 223, ruleY: 190, landX: 175, landY: 1420, aimSide: 1, aimDrop: 50 });

/** A point of the figure (in its own units, before squash and rotation) in page pixels. */
function world(f: Frame, x: number, y: number): [number, number] {
  const p = f.pose;
  const a = (p.rot * Math.PI) / 180;
  const qx = x * p.sx - p.px;
  const qy = y * p.sy - p.py;
  return [f.x + (p.px + qx * Math.cos(a) - qy * Math.sin(a)) * f.unit, f.y + (p.py + qx * Math.sin(a) + qy * Math.cos(a)) * f.unit];
}

describe("Mini Nithin: the drawing", () => {
  it("is decoration unless given a name, and draws every part the pose moves", () => {
    const html = renderToStaticMarkup(createElement(MiniNithin));
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("role=");
    const drawn = new Set([...html.matchAll(/data-k="([^"]+)"/g)].map((m) => m[1]));
    const moved = Object.keys(solve(STAND));
    for (const key of moved) expect(drawn.has(key), `no element for ${key}`).toBe(true);
    for (const key of drawn) expect(moved.includes(key), `nothing moves ${key}`).toBe(true);
    expect(drawn.size).toBe([...html.matchAll(/data-k="/g)].length);

    const named = renderToStaticMarkup(createElement(MiniNithin, { title: "Nithin" }));
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="Nithin"');
  });

  it("wears dark blue glasses, and neither a white nor a lavender shirt", () => {
    const html = renderToStaticMarkup(createElement(MiniNithin));
    expect(html).toContain("#1d3a94");
    expect(html).toContain("#e9ae37");
  });

  it("blends poses and never writes a broken number", () => {
    const up = pose({ lhy: -108, rhy: -108, rot: 40, blink: 1 });
    const half = mix(STAND, up, 0.5);
    expect(half.lhy).toBeCloseTo((STAND.lhy - 108) / 2);
    expect(mix(STAND, up, 0)).toBe(STAND);
    expect(mix(STAND, up, 1)).toBe(up);
    for (const p of [STAND, up, half, pose({ lhx: -14.5, lhy: -41.5 })]) {
      for (const attrs of Object.values(solve(p))) for (const value of Object.values(attrs)) expect(value).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe("Mini Nithin: the home page sequence", () => {
  const stages: Array<[string, () => Stage]> = [
    ["desktop", stage],
    ["phone", phone],
    ["card to the left", () => stage({ landX: 300, aimSide: 1 })],
  ];

  it.each(stages)("moves without a jump from start to idle (%s)", (_name, make) => {
    const s = make();
    let prev: Frame | null = null;
    let n = 0;
    for (let t = 0.05; t < BEATS.idle + 26; t += 1 / 120) {
      const f = frameAt(t, s);
      for (const key of POSE_KEYS) if (!Number.isFinite(f.pose[key])) throw new Error(`${key} is not a number at ${t.toFixed(3)}`);
      for (const v of [f.x, f.y, f.unit, f.opacity, f.bubble, f.trap.open, f.trap.alpha]) if (!Number.isFinite(v)) throw new Error(`frame is not a number at ${t.toFixed(3)}`);
      if (++n % 6 === 0) for (const attrs of Object.values(solve(f.pose))) for (const value of Object.values(attrs)) expect(value, `at ${t.toFixed(3)}`).not.toMatch(/NaN|Infinity/);
      if (prev) {
        // His middle never teleports: at most the speed of the fall.
        const [ax, ay] = world(prev, 0, -50);
        const [bx, by] = world(f, 0, -50);
        expect(Math.hypot(bx - ax, by - ay), `jump at ${t.toFixed(3)}`).toBeLessThan(16);
        expect(Math.abs(f.unit - prev.unit)).toBeLessThan(0.01);
      }
      prev = f;
    }
  });

  it("walks on the header's bottom edge, then stands on the card's top border", () => {
    const s = stage();
    for (let t = 0.1; t < BEATS.hop; t += 0.05) expect(frameAt(t, s).y).toBe(s.floorY);
    expect(frameAt(BEATS.walk, s).x).toBeCloseTo(s.spawnX, 0);
    expect(frameAt(BEATS.arrive, s).x).toBeLessThan(s.trapX);
    for (let t = BEATS.land; t < BEATS.idle + 30; t += 0.05) {
      const f = frameAt(t, s);
      expect(f.x).toBe(s.landX);
      expect(f.y).toBeLessThanOrEqual(s.landY);
      expect(f.y).toBeGreaterThan(s.landY - 8);
      expect(f.unit).toBe(s.unitCard);
    }
    expect(frameAt(BEATS.idle + 1, s).y).toBe(s.landY);
  });

  it("keeps his fingers on the double rule while he hangs, then lets go one hand at a time", () => {
    const s = stage();
    for (let t = BEATS.catch; t < BEATS.slip2 - 0.001; t += 1 / 60) {
      const f = frameAt(t, s);
      const right = world(f, ...handAt(f.pose, "r"));
      expect(right[1], `right hand at ${t.toFixed(2)}`).toBeCloseTo(s.ruleY, 0);
      if (t < BEATS.slip1 - 0.02) {
        const left = world(f, ...handAt(f.pose, "l"));
        expect(left[1], `left hand at ${t.toFixed(2)}`).toBeCloseTo(s.ruleY, 0);
        expect(left[0]).toBeLessThan(s.trapX);
      }
    }
    const after = frameAt(BEATS.slip1 + 0.4, s);
    expect(world(after, ...handAt(after.pose, "l"))[1]).toBeGreaterThan(s.ruleY + 20);
    const falling = frameAt(BEATS.slip2 + 0.5, s);
    expect(world(falling, ...handAt(falling.pose, "r"))[1]).toBeGreaterThan(s.ruleY + 20);
  });

  it("opens the trapdoor before he drops and shuts it after", () => {
    const s = stage();
    expect(frameAt(BEATS.walk + 1, s).trap.alpha).toBe(0);
    expect(frameAt(BEATS.stomp, s).trap.open).toBe(0);
    expect(frameAt(BEATS.hop, s).trap.open).toBeGreaterThan(0.9);
    expect(frameAt(BEATS.hop, s).trap.alpha).toBe(1);
    expect(frameAt(BEATS.hang + 0.5, s).trap.alpha).toBe(0);
    expect(frameAt(BEATS.drop, s).trap.x).toBe(s.trapX);
  });

  it("turns over once in the air and lands upright", () => {
    const s = stage();
    const mid = frameAt((BEATS.slip2 + BEATS.land) / 2, s);
    expect(Math.abs(mid.pose.rot)).toBeGreaterThan(120);
    expect(Math.cos((frameAt(BEATS.land - 0.001, s).pose.rot * Math.PI) / 180)).toBeCloseTo(1, 4);
    expect(frameAt(BEATS.land + 0.01, s).pose.rot).toBe(0);
    // Squashed by the landing, with dust.
    const hit = frameAt(BEATS.land + 0.06, s);
    expect(hit.pose.sy).toBeLessThan(0.7);
    expect(hit.pose.dust).toBeGreaterThan(0);
  });

  it("points toward the review, whichever side it lies", () => {
    const left = frameAt(BEATS.point + 0.15, stage({ aimSide: -1 }));
    expect(left.pose.lPoint).toBe(1);
    expect(left.pose.lhx).toBeLessThan(-30);
    expect(left.pose.lhy).toBeGreaterThan(-41.5);
    const right = frameAt(BEATS.point + 0.15, stage({ aimSide: 1 }));
    expect(right.pose.rPoint).toBe(1);
    expect(right.pose.rhx).toBeGreaterThan(30);
    expect(frameAt(BEATS.point + 0.6, stage()).bubble).toBeGreaterThan(0.9);
    const still = frameStill(stage());
    expect(still.pose.lPoint).toBe(1);
    expect(still.y).toBe(stage().landY);
  });

  it("stands on the card on a later visit, with a wave", () => {
    const s = stage();
    expect(frameReturn(0, s).opacity).toBe(0);
    const f = frameReturn(1, s);
    expect(f.opacity).toBe(1);
    expect(f.x).toBe(s.landX);
    expect(f.pose.rhy).toBeLessThan(-50);
    for (let t = 0; t < 30; t += 0.1) for (const key of POSE_KEYS) expect(Number.isFinite((frameReturn(t, s).pose as Pose)[key])).toBe(true);
  });
});

describe("Mini Nithin: the clock", () => {
  const seen = { hangSeen: true, cardReady: true, aboveView: -12 };

  it("runs straight through when the card is in view", () => {
    const s = stage();
    const run = newRun();
    let landings = 0;
    let catches = 0;
    for (let i = 0; i < 60 * 13; i++) {
      const e = advance(run, 1 / 60, s, seen);
      if (e.landed) landings++;
      if (e.caught) catches++;
    }
    expect(run.t).toBeCloseTo(13, 5);
    expect(landings).toBe(1);
    expect(catches).toBe(1);
    expect(s.fallFrom).toBeNull();
  });

  it("hangs until the card is scrolled into view", () => {
    const s = stage();
    const run = newRun();
    for (let i = 0; i < 60 * 9; i++) advance(run, 1 / 60, s, { ...seen, cardReady: false });
    expect(run.t).toBeGreaterThanOrEqual(BEATS.hang);
    expect(run.t).toBeLessThan(BEATS.hangEnd);
    expect(run.released).toBe(false);
    for (let i = 0; i < 60 * 2; i++) advance(run, 1 / 60, s, seen);
    expect(run.released).toBe(true);
    expect(run.t).toBeGreaterThan(BEATS.hangEnd);
    expect(s.fallFrom).toBeNull();
  });

  it("lets go by himself after waiting long enough", () => {
    const s = stage();
    const run = newRun();
    let seconds = 0;
    while (!run.released && seconds < 60) {
      advance(run, 1 / 60, s, { ...seen, cardReady: false });
      seconds += 1 / 60;
    }
    expect(seconds).toBeGreaterThan(BEATS.hang + HANG_WAIT - 0.1);
    expect(seconds).toBeLessThan(BEATS.hang + HANG_WAIT + 2);
  });

  it("drops in from above when nobody saw him hang", () => {
    const s = stage();
    const run = newRun();
    for (let i = 0; i < 60 * 7; i++) advance(run, 1 / 60, s, { hangSeen: false, cardReady: false, aboveView: 900 });
    expect(run.released).toBe(false);
    advance(run, 1 / 60, s, { hangSeen: false, cardReady: true, aboveView: 900 });
    expect(run.released).toBe(true);
    expect(run.t).toBe(BEATS.slip2);
    expect(s.fallFrom).toEqual({ x: s.trapX, y: 900 });
    expect(frameAt(run.t, s).y).toBe(900);
    expect(frameAt(BEATS.land, s).y).toBe(s.landY);
  });

  it("skips the walk when the page is scrolled before he drops", () => {
    const s = stage();
    const run = newRun();
    for (let i = 0; i < 60 * 2; i++) advance(run, 1 / 60, s, seen);
    expect(run.t).toBeCloseTo(2, 5);
    s.floorY = s.ruleY + 300; // the sticky header has travelled down past the rule
    const e = advance(run, 1 / 60, s, { ...seen, hangSeen: false, cardReady: false });
    expect(run.t).toBe(BEATS.hang);
    expect(e.caught).toBe(true);
  });
});

describe("Mini Nithin: the gate", () => {
  it("stays off for visitors until it is made public, and can always be asked for", () => {
    expect(cameoRequest("")).toEqual(CAMEO_PUBLIC ? { seek: null, replay: false, seen: false } : null);
    expect(cameoRequest("?mini=1")).toEqual({ seek: null, replay: true, seen: false });
    expect(cameoRequest("?mini")).toEqual({ seek: null, replay: true, seen: false });
    expect(cameoRequest("?mini=seen")).toEqual({ seek: null, replay: false, seen: true });
    expect(cameoRequest("?mini-t=4.6")).toEqual({ seek: 4.6, replay: false, seen: false });
    expect(cameoRequest("?mini-t=-3")?.seek).toBe(0);
    expect(cameoRequest("?mini-t=abc")).toEqual(CAMEO_PUBLIC ? { seek: null, replay: false, seen: false } : null);
    expect(cameoRequest("?mini=0&mini-t=2")).toBeNull();
  });
});

describe("Mini Nithin: where it happens on the page", () => {
  const b = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
  const desktop: Measured = { vw: 1429, scrollX: 0, scrollY: 0, header: b(0, 0, 1429, 61), brand: b(13, 8, 255, 52), nav: b(985, 8, 1352, 52), mast: b(13, 100, 1352, 160), rule: b(13, 157, 1352, 160), title: b(13, 262, 460, 330), book: b(972, 222, 1270, 730), card: b(13, 1132, 1352, 1700), aim: b(437, 1405, 707, 1470), headEnd: 408, moreStart: 1229 };
  const narrow: Measured = { vw: 360, scrollX: 0, scrollY: 0, header: b(0, 0, 360, 96), brand: b(20, 8, 200, 44), nav: b(20, 52, 340, 88), mast: b(20, 120, 340, 230), rule: b(20, 227, 340, 230), title: b(20, 560, 250, 600), book: b(20, 260, 180, 500), card: b(20, 1500, 340, 1800), aim: b(171, 1560, 290, 1595), headEnd: 150, moreStart: 240 };

  it("puts the trapdoor just past the lead title on a wide page, clear of the links and the cover", () => {
    const { stage: s } = planStage(desktop);
    const half = TRAP_HALF * s.unit;
    expect(s.trapX).toBeGreaterThan(desktop.title!.right);
    expect(s.trapX).toBeLessThan(desktop.title!.right + 120);
    expect(s.trapX + half).toBeLessThan(desktop.nav!.left);
    expect(s.trapX + half).toBeLessThan(desktop.book!.left);
    expect(s.spawnX).toBeGreaterThan(desktop.brand.right);
    expect(s.trapX - s.spawnX).toBeGreaterThan(60);
    expect(s.floorY).toBe(61);
    expect(s.ruleY).toBeCloseTo(157.5, 1);
    expect(s.landY).toBeCloseTo(1133.5, 1);
    expect(s.landX).toBeGreaterThan(desktop.headEnd!);
    expect(s.landX).toBeLessThan(desktop.moreStart!);
    expect(s.aimSide).toBe(-1); // the title is to his left
  });

  it("keeps everything on the screen of a 360px phone, and follows the scroll", () => {
    const { stage: s, landAt } = planStage(narrow);
    const half = TRAP_HALF * s.unit;
    expect(s.trapX / 360).toBeGreaterThan(0.5);
    expect(s.trapX + half).toBeLessThanOrEqual(narrow.mast.right);
    expect(s.spawnX).toBeGreaterThan(20);
    expect(s.spawnX).toBeLessThan(s.trapX);
    expect(s.landX).toBeGreaterThan(narrow.card.left + 30 * s.unitCard);
    expect(s.landX).toBeLessThan(narrow.card.right - 30 * s.unitCard);
    expect(landAt).toBeGreaterThan(0);
    expect(landAt).toBeLessThan(1);
    expect(s.unit).toBeLessThanOrEqual(0.58);
    const moved = planStage({ ...narrow, scrollY: 400, header: b(0, 0, 360, 96), rule: b(20, -173, 340, -170), card: b(20, 1100, 340, 1400), mast: b(20, -280, 340, -170) }).stage;
    expect(moved.ruleY).toBeCloseTo(s.ruleY, 5); // document coordinates do not move with the scroll
    expect(moved.landY).toBeCloseTo(s.landY, 5);
  });

  it("keeps out of a menu that fills the header: he drops out from under it, at the far end of the rule", () => {
    const { stage: s } = planStage(narrow);
    expect(s.dropIn).toBe(true);
    // Clear of the tagline, which stops 54px short of the masthead's edge.
    expect(s.trapX - 25 * s.unit).toBeGreaterThan(narrow.mast.right - 54);
    const run = newRun();
    const seen = { hangSeen: true, cardReady: false, aboveView: 0 };
    advance(run, 1 / 60, s, seen);
    expect(run.t).toBe(BEATS.stomp);
    for (let t = 0; t < BEATS.idle; t += 0.1) expect(inHeader(t, s)).toBe(false);
    // With room to walk, nothing changes.
    const wide = planStage(desktop).stage;
    expect(wide.dropIn).toBe(false);
    expect(inHeader(BEATS.walk, wide)).toBe(true);
    expect(inHeader(BEATS.hang, wide)).toBe(false);
  });

  it("copes without a lead book or anything to point at", () => {
    const { stage: s } = planStage({ ...desktop, title: null, book: null, aim: null, headEnd: null, moreStart: null, nav: null });
    for (const v of [s.trapX, s.spawnX, s.landX, s.landY, s.aimDrop, s.unit, s.unitCard]) expect(Number.isFinite(v)).toBe(true);
    expect(s.trapX).toBeGreaterThan(s.spawnX);
    expect(s.trapX).toBeLessThan(desktop.mast.right);
    expect(Math.abs(s.aimSide)).toBe(1);
  });
});
