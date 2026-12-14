// Mini Nithin on the "Further along the shelf" row: the last book is tipping over onto him and he
// holds it up with both hands. As a pure function of time, like timeline.ts, so any moment can be
// drawn on its own and tested. Nothing here touches the DOM.
import { HIP_PIVOT_Y, MOUTH, mix, pose, type Pose } from "./rig";

/** The scene, in his units (he stands about 100 tall) unless it says otherwise. */
export const SHELF = {
  /** Pixels per unit. */
  unit: 0.78,
  /** How far the book leans once he has it, in degrees (clockwise, onto him). */
  lean: 15,
  /** His feet, to the right of the book's bottom right corner (the corner it tips on). */
  feet: 68,
  /** Where his hands meet the book's face, as heights above the shelf. */
  handHigh: 104,
  handLow: 54,
  /** Room kept to the right of the last book for him and the overhang, in pixels. Matches editorial.css. */
  room: 88,
} as const;

/** One moment of the scene. */
export interface ShelfFrame {
  pose: Pose;
  /** The book's lean, in degrees. */
  lean: number;
}

/** When the scene starts (he has just been shown): the book creaks, tips, and he catches it. */
export const TIP = {
  /** The book starts to go. */
  go: 0.15,
  /** It lands in his hands. */
  catch: 0.6,
  /** The wobble has died down and the loop takes over. */
  loop: 1.2,
} as const;
/** The loop that follows, in seconds. */
export const SHELF_PERIOD = 7;

const TAU = Math.PI * 2;
const rad = (d: number): number => (d * Math.PI) / 180;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (k: number): number => {
  const v = clamp01(k);
  return v * v * (3 - 2 * v);
};
const seg = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const bump = (t: number, a: number, b: number): number => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));
const frac = (v: number): number => v - Math.floor(v);

/** Where the book's right face is, `h` units above the shelf, in units right of the corner it tips on. */
export function faceX(h: number, lean: number): number {
  return h * Math.tan(rad(lean));
}

/**
 * The chest-frame hand target that puts a hand at (wx, wy) in his own frame (feet at the origin),
 * undoing the whole-figure rotation (about the feet), the body's shift and the chest's lean.
 */
export function reach(p: Pose, wx: number, wy: number): [number, number] {
  // The figure is turned about (px, py); here that is his feet.
  const a = rad(-p.rot);
  const qx = wx * Math.cos(a) - wy * Math.sin(a);
  const qy = wx * Math.sin(a) + wy * Math.cos(a);
  const bx = qx - p.bodyX;
  const by = qy - p.bodyY - HIP_PIVOT_Y;
  const l = rad(-p.lean);
  return [bx * Math.cos(l) - by * Math.sin(l), bx * Math.sin(l) + by * Math.cos(l) + HIP_PIVOT_Y];
}

/** The hand's centre sits this far from the face it presses on. */
const PALM = 4.2;

/** Puts both hands flat on the book's face, wherever the book is. */
function onBook(p: Pose, lean: number, low = SHELF.handLow, high = SHELF.handHigh): Pose {
  const out = { ...p };
  const nx = Math.cos(rad(lean));
  const ny = Math.sin(rad(lean));
  // The face's outward normal points right and a little down.
  const at = (h: number): [number, number] => reach(p, faceX(h, lean) - SHELF.feet + PALM * nx, -h + PALM * ny);
  [out.lhx, out.lhy] = at(low);
  [out.rhx, out.rhy] = at(high);
  return out;
}

/** Braced under the book: leaning into it, knees bent, teeth gritted. */
export const BRACE: Pose = pose({
  px: 0,
  py: 0,
  bodyX: -3,
  bodyY: 4,
  lean: -14,
  headRot: 6,
  look: -0.55,
  lookY: -0.7,
  brow: -0.6,
  browTilt: 16,
  mouth: MOUTH.grit,
  lElbow: 1,
  rElbow: 1,
  lfx: -9,
  lfy: -2.6,
  rfx: 15,
  rfy: -2.6,
  lKnee: 0.9,
  rKnee: 0.6,
  lToe: -1,
  rToe: -1,
  lFoot: 0,
  rFoot: -14,
});

/** Just shown, before the book goes: standing beside it. */
const BESIDE: Pose = pose({ px: 0, py: 0, look: -0.8, lookY: -0.4, mouth: MOUTH.smile, lhx: -19.5, lhy: -18.5, rhx: 19.5, rhy: -18.5 });

/** Arms flung up as it comes down. */
const WHOA: Pose = pose({ px: 0, py: 0, look: -0.9, lookY: -1, eyes: 1.35, brow: -2.5, mouth: MOUTH.oh, lhx: -26, lhy: -70, rhx: 4, rhy: -84, lElbow: 1, rElbow: 1, bodyY: 1 });

/** The book's lean during the tip, before the loop. */
function tipLean(t: number): number {
  if (t <= TIP.go) return 0;
  if (t < TIP.catch) {
    // Falling: slow to start, then quicker, like anything that topples.
    const k = (t - TIP.go) / (TIP.catch - TIP.go);
    return (SHELF.lean + 1.6) * k * k;
  }
  // Caught: a damped bounce back to where he holds it.
  const u = t - TIP.catch;
  return SHELF.lean + 1.6 * Math.exp(-6 * u) * Math.cos(15 * u);
}

/** The loop: he trembles, the book pushes harder now and then and he pushes it back, sweats, and glances at you. */
function loopFrame(tau: number): ShelfFrame {
  const t = frac(tau / SHELF_PERIOD) * SHELF_PERIOD;
  // A slow sway, and every loop the book gains on him before he shoves it back.
  const gain = smooth(seg(t, 2.6, 3.4)) * (1 - smooth(seg(t, 4.0, 4.5)));
  const lean = SHELF.lean + 0.5 * Math.sin((TAU * t) / 3.5) + 2.4 * gain;
  const shove = bump(t, 4.0, 4.6);
  const shake = 0.35 * Math.sin(TAU * 9 * t) * (1 + 1.5 * gain);
  const glance = smooth(seg(t, 5.3, 5.55)) * (1 - smooth(seg(t, 6.3, 6.6)));
  const blink = Math.max(bump(t, 1.1, 1.26), bump(t, 6.0, 6.16));
  const p = pose(
    {
      bodyX: BRACE.bodyX + shake,
      bodyY: BRACE.bodyY + 3.2 * gain - 1.5 * shove,
      lean: BRACE.lean - 2.5 * gain + 2 * shove,
      // Looks up at the book; for a moment, at you: a little help?
      look: BRACE.look + 0.55 * glance,
      lookY: BRACE.lookY + 0.7 * glance,
      headRot: BRACE.headRot - 4 * glance,
      squeeze: gain > 0.5 ? 1 : 0,
      brow: BRACE.brow - 1.4 * glance,
      browTilt: BRACE.browTilt + 6 * glance,
      mouth: glance > 0.5 ? MOUTH.oh : MOUTH.grit,
      blink,
      sweat: 0.001 + frac(t / 1.75),
    },
    BRACE,
  );
  return { pose: onBook(p, lean), lean };
}

/** The scene `t` seconds after he was shown. */
export function shelfFrame(t: number): ShelfFrame {
  if (t >= TIP.loop) return loopFrame(t - TIP.loop);
  const lean = tipLean(t);
  const poof = t < 0.3 ? 0.01 + t / 0.3 : 0;
  if (t < TIP.catch) {
    // Pops in beside the book; it starts to go; arms up.
    const up = smooth(seg(t, TIP.go, TIP.go + 0.2));
    const p = mix(BESIDE, WHOA, up);
    p.poof = poof;
    // Hands meet the book just as it arrives.
    const meet = smooth(seg(t, TIP.catch - 0.18, TIP.catch));
    return { pose: mix(p, onBook(mix(WHOA, BRACE, meet), lean), meet), lean };
  }
  // The catch: he sinks under it and comes back up into the brace.
  const u = t - TIP.catch;
  const sink = Math.exp(-7 * u) * Math.sin(Math.min(Math.PI, 9 * u + 0.6));
  const into = loopFrame(0).pose;
  const p = pose({ bodyY: into.bodyY + 4 * sink, sy: 1 - 0.05 * sink, sx: 1 + 0.03 * sink, squeeze: u < 0.35 ? 1 : 0, sweat: u > 0.1 ? 0.001 + u / 1.75 : 0 }, into);
  return { pose: onBook(p, lean), lean };
}

/** For readers who prefer no motion: holding it, quite still. */
export function shelfStill(): ShelfFrame {
  return { pose: onBook(pose({}, BRACE), SHELF.lean), lean: SHELF.lean };
}
