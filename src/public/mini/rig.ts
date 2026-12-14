// Mini Nithin's skeleton. A pose is a flat record of numbers, so any two poses can be blended;
// `solve` turns one into the SVG attributes of each part. No DOM and no React in here, so the
// same maths serves the component, the choreography and the tests.
//
// Units: the figure stands about 100 units tall with its feet on y = 0 and x = 0 between them.
// y grows downward, as in SVG. "Left" and "right" always mean the viewer's left and right.

export interface Pose {
  /** Whole figure: rotation in degrees about (px, py), then squash and stretch about the feet. */
  rot: number;
  px: number;
  py: number;
  sx: number;
  sy: number;
  /** Everything above the legs, moved as one: sway and drop (a positive bodyY crouches). */
  bodyX: number;
  bodyY: number;
  /** Chest and head tilt about the hips, in degrees. */
  lean: number;
  headRot: number;
  headX: number;
  headY: number;
  /** Where the face is turned: -1 left, 1 right; lookY -1 up, 1 down. */
  look: number;
  lookY: number;
  /** 0 eyes open, 1 shut. */
  blink: number;
  /** Eye size: 1 normal, about 1.35 startled. */
  eyes: number;
  /** 1 screws the eyes shut into > <. */
  squeeze: number;
  /** Eyebrows: lift (negative is up) and worry (inner ends up), in units and degrees. */
  brow: number;
  browTilt: number;
  /** 0 smile, 1 open grin, 2 "oh", 3 gritted teeth. Rounded to the nearest. */
  mouth: number;
  /** Hand targets, in the chest's own frame. */
  lhx: number;
  lhy: number;
  rhx: number;
  rhy: number;
  /** Which way each elbow bends, -1 to 1. */
  lElbow: number;
  rElbow: number;
  /** 1 extends the index finger. */
  lPoint: number;
  rPoint: number;
  /** Ankle targets, in the figure's frame. */
  lfx: number;
  lfy: number;
  rfx: number;
  rfy: number;
  lKnee: number;
  rKnee: number;
  /** Shoe rotation in degrees, and which way the toe points (-1 left, 1 right). */
  lFoot: number;
  rFoot: number;
  lToe: number;
  rToe: number;
  /** Effects drawn with the figure. Each is 0 when absent. */
  dust: number;
  stars: number;
  starSpin: number;
  sweat: number;
  poof: number;
}

export const MOUTH = { smile: 0, grin: 1, oh: 2, grit: 3 } as const;

/** Standing at ease, facing the reader. */
export const STAND: Pose = {
  rot: 0,
  px: 0,
  py: -50,
  sx: 1,
  sy: 1,
  bodyX: 0,
  bodyY: 0,
  lean: 0,
  headRot: 0,
  headX: 0,
  headY: 0,
  look: 0,
  lookY: 0,
  blink: 0,
  eyes: 1,
  squeeze: 0,
  brow: 0,
  browTilt: 0,
  mouth: MOUTH.grin,
  lhx: -19.5,
  lhy: -18.5,
  rhx: 19.5,
  rhy: -18.5,
  lElbow: 1,
  rElbow: -1,
  lPoint: 0,
  rPoint: 0,
  lfx: -6.8,
  lfy: -2.6,
  rfx: 6.8,
  rfy: -2.6,
  lKnee: 0.6,
  rKnee: -0.6,
  lFoot: 0,
  rFoot: 0,
  lToe: -1,
  rToe: 1,
  dust: 0,
  stars: 0,
  starSpin: 0,
  sweat: 0,
  poof: 0,
};

export const POSE_KEYS = Object.keys(STAND) as Array<keyof Pose>;

export function pose(patch: Partial<Pose>, base: Pose = STAND): Pose {
  return { ...base, ...patch };
}

/** Blend two poses: k = 0 gives a, k = 1 gives b. */
export function mix(a: Pose, b: Pose, k: number): Pose {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = { ...a };
  for (const key of POSE_KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

/* ---------- Geometry ---------- */

export const SHOULDER_X = 14.5;
export const SHOULDER_Y = -41.5;
export const HIP_X = 6.2;
export const HIP_Y = -21.5;
export const HIP_PIVOT_Y = -22;
const ARM_UPPER = 13;
const ARM_FORE = 13;
const LEG_UPPER = 10;
const LEG_LOWER = 9.5;
/** Head centre, and the neck it turns on, in the chest's frame. */
export const HEAD_Y = -68;
const NECK_DROP = 21;

type Pt = [number, number];

const f = (n: number): string => (Math.abs(n) < 0.005 ? "0" : n.toFixed(2).replace(/\.?0+$/, ""));

/**
 * A two-part limb from s to t, drawn as one curve. Shorter than the limb, it bows at the joint
 * toward `bend`; longer, it simply stretches, which is how he hangs from a line above his big head.
 * Returns the curve's control point.
 */
function limb(s: Pt, t: Pt, l1: number, l2: number, bend: number): Pt {
  const dx = t[0] - s[0];
  const dy = t[1] - s[1];
  const d = Math.hypot(dx, dy) || 0.001;
  const mid: Pt = [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2];
  if (d >= l1 + l2) return mid;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a)) * Math.max(-1, Math.min(1, bend));
  const jx = s[0] + (dx * a) / d + (-dy / d) * h;
  const jy = s[1] + (dy * a) / d + (dx / d) * h;
  // A curve whose middle passes through the joint.
  return [2 * jx - mid[0], 2 * jy - mid[1]];
}

const lerpPt = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const curve = (s: Pt, c: Pt, t: Pt): string => `M${f(s[0])} ${f(s[1])}Q${f(c[0])} ${f(c[1])} ${f(t[0])} ${f(t[1])}`;

/** The part of a curve from its start to k. */
function head(s: Pt, c: Pt, t: Pt, k: number): string {
  const a = lerpPt(s, c, k);
  const b = lerpPt(c, t, k);
  return curve(s, a, lerpPt(a, b, k));
}

/** The part of a curve from k to its end. */
function tail(s: Pt, c: Pt, t: Pt, k: number): string {
  const a = lerpPt(s, c, k);
  const b = lerpPt(c, t, k);
  return curve(lerpPt(a, b, k), b, t);
}

const deg = (rad: number): number => (rad * 180) / Math.PI;

export type Attrs = Record<string, string>;
export type Solved = Record<string, Attrs>;

const show = (on: boolean): Attrs => ({ display: on ? "inline" : "none" });

/** Every attribute that changes with the pose, by part. */
export function solve(p: Pose): Solved {
  const out: Solved = {};

  out.root = { transform: `translate(${f(p.px)} ${f(p.py)}) rotate(${f(p.rot)}) translate(${f(-p.px)} ${f(-p.py)}) scale(${f(p.sx)} ${f(p.sy)})` };
  out.body = { transform: `translate(${f(p.bodyX)} ${f(p.bodyY)})` };
  out.hips = out.body;
  out.torso = { transform: `rotate(${f(p.lean)} 0 ${HIP_PIVOT_Y})` };
  out.head = { transform: `translate(${f(p.headX)} ${f(HEAD_Y + p.headY)}) rotate(${f(p.headRot)} 0 ${NECK_DROP})` };
  out.face = { transform: `translate(${f(p.look * 2.6)} ${f(p.lookY * 1.6)})` };

  // Arms, in the chest's frame.
  for (const side of ["l", "r"] as const) {
    const sign = side === "l" ? -1 : 1;
    const s: Pt = [sign * SHOULDER_X, SHOULDER_Y];
    const t: Pt = side === "l" ? [p.lhx, p.lhy] : [p.rhx, p.rhy];
    const c = limb(s, t, ARM_UPPER, ARM_FORE, side === "l" ? p.lElbow : p.rElbow);
    const d = curve(s, c, t);
    const sleeve = head(s, c, t, 0.36);
    const dirX = t[0] - c[0];
    const dirY = t[1] - c[1];
    const point = side === "l" ? p.lPoint : p.rPoint;
    const k = side === "l" ? "armL" : "armR";
    out[`${k}.ink`] = { d };
    out[`${k}.skin`] = { d };
    out[`${k}.sleeveInk`] = { d: sleeve };
    out[`${k}.sleeve`] = { d: sleeve };
    out[`${k}.hand`] = { transform: `translate(${f(t[0])} ${f(t[1])}) rotate(${f(deg(Math.atan2(dirY, dirX)))})` };
    out[`${k}.finger`] = { ...show(point > 0.05), transform: `scale(${f(Math.max(0.05, point))} 1)` };
  }

  // Legs, in the figure's frame: the hips ride with the body, the feet stay where they are put.
  for (const side of ["l", "r"] as const) {
    const sign = side === "l" ? -1 : 1;
    const s: Pt = [sign * HIP_X + p.bodyX, HIP_Y + p.bodyY];
    const t: Pt = side === "l" ? [p.lfx, p.lfy] : [p.rfx, p.rfy];
    const c = limb(s, t, LEG_UPPER, LEG_LOWER, side === "l" ? p.lKnee : p.rKnee);
    const d = curve(s, c, t);
    const k = side === "l" ? "legL" : "legR";
    const toe = side === "l" ? p.lToe : p.rToe;
    out[`${k}.ink`] = { d };
    out[`${k}.denim`] = { d };
    out[`${k}.cuff`] = { d: tail(s, c, t, 0.74) };
    out[`${k}.shoe`] = { transform: `translate(${f(t[0])} ${f(t[1])}) rotate(${f(side === "l" ? p.lFoot : p.rFoot)}) scale(${f(Math.abs(toe) < 0.25 ? (toe < 0 ? -0.25 : 0.25) : toe)} 1)` };
  }

  // Face.
  const shut = p.blink > 0.75;
  const squeezed = p.squeeze > 0.5;
  const open = `scale(${f(p.eyes)} ${f(p.eyes * Math.max(0.12, 1 - p.blink))})`;
  out.eyesOpen = show(!shut && !squeezed);
  out.eyesShut = show(shut && !squeezed);
  out.eyesSqueeze = show(squeezed);
  out.eyeL = { transform: `translate(${f(-11.3 + p.look * 0.9)} ${f(2.4 + p.lookY * 0.9)}) ${open}` };
  out.eyeR = { transform: `translate(${f(11.3 + p.look * 0.9)} ${f(2.4 + p.lookY * 0.9)}) ${open}` };
  out.browL = { transform: `translate(-11.3 ${f(-8.2 + p.brow)}) rotate(${f(-p.browTilt)})` };
  out.browR = { transform: `translate(11.3 ${f(-8.2 + p.brow)}) rotate(${f(p.browTilt)})` };
  const mouth = Math.round(p.mouth);
  out.mouthSmile = show(mouth === MOUTH.smile);
  out.mouthGrin = show(mouth === MOUTH.grin);
  out.mouthOh = show(mouth === MOUTH.oh);
  out.mouthGrit = show(mouth === MOUTH.grit);

  // Effects, in the figure's frame but never rotated or squashed with it.
  const dust = Math.max(0, Math.min(1, p.dust));
  out.dust = { ...show(dust > 0.01 && dust < 0.99), opacity: f(Math.min(1, (1 - dust) * 1.6)) };
  out.dustL = { transform: `translate(${f(-14 - dust * 20)} ${f(-2 - dust * 7)}) scale(${f(0.5 + dust * 1.1)})` };
  out.dustR = { transform: `translate(${f(14 + dust * 20)} ${f(-2 - dust * 7)}) scale(${f(0.5 + dust * 1.1)})` };
  out.dustL2 = { transform: `translate(${f(-6 - dust * 34)} ${f(-1 - dust * 2)}) scale(${f(0.35 + dust * 0.7)})` };
  out.dustR2 = { transform: `translate(${f(6 + dust * 34)} ${f(-1 - dust * 2)}) scale(${f(0.35 + dust * 0.7)})` };

  out.stars = { ...show(p.stars > 0.02), opacity: f(Math.min(1, p.stars)) };
  for (let i = 0; i < 3; i++) {
    const a = p.starSpin * Math.PI * 2 + (i * Math.PI * 2) / 3;
    // An ellipse over the head; stars at the back are smaller.
    const depth = Math.sin(a);
    out[`star${i}`] = { transform: `translate(${f(p.bodyX + Math.cos(a) * 24)} ${f(-103 + p.bodyY + depth * 5.5)}) scale(${f(0.8 + depth * 0.22)}) rotate(${f(p.starSpin * 240 + i * 40)})` };
  }

  const sweat = p.sweat % 1;
  out.sweat = { ...show(p.sweat > 0.001), opacity: f(Math.sin(Math.PI * sweat)) };
  out.sweatL = { transform: `translate(${f(-27 - sweat * 9)} ${f(-86 - sweat * 10 + sweat * sweat * 14)}) rotate(-28)` };
  out.sweatR = { transform: `translate(${f(27 + sweat * 9)} ${f(-90 - sweat * 9 + sweat * sweat * 14)}) rotate(28)` };

  const poof = Math.max(0, Math.min(1, p.poof));
  out.poof = { ...show(poof > 0.01 && poof < 0.99), opacity: f(Math.min(1, (1 - poof) * 2)), transform: `translate(0 -50) scale(${f(0.35 + poof * 0.95)}) rotate(${f(poof * 40)})` };

  return out;
}

/** Where a hand ends up in the figure's frame, before the whole-body rotation and squash. */
export function handAt(p: Pose, side: "l" | "r"): Pt {
  const x = side === "l" ? p.lhx : p.rhx;
  const y = side === "l" ? p.lhy : p.rhy;
  const a = (p.lean * Math.PI) / 180;
  const ry = y - HIP_PIVOT_Y;
  return [x * Math.cos(a) - ry * Math.sin(a) + p.bodyX, x * Math.sin(a) + ry * Math.cos(a) + HIP_PIVOT_Y + p.bodyY];
}
