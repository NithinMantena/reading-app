// The home page cameo as a pure function of time: give it a moment and the measured page, and it
// says where Mini Nithin is, how big, and in what pose. Nothing here touches the DOM, so any moment
// can be shown on its own (the ?mini-t= debug seek) and the whole thing can be tested.
import { MOUTH, mix, pose, SHOULDER_X, SHOULDER_Y, STAND, type Pose } from "./rig";

/** When each part of the sequence starts, in seconds. */
export const BEATS = {
  /** Pops in beside the site name. */
  spawn: 0,
  /** Waves at the reader. */
  wave: 0.55,
  /** Walks right along the bottom edge of the header. */
  walk: 1.0,
  /** Stops short of the trapdoor and looks down. */
  arrive: 3.0,
  /** Stamps on the floor; the trapdoor swings open at stomp + 0.22. */
  stomp: 3.25,
  /** Peers into the hole. */
  peer: 3.55,
  /** Crouches to jump. */
  crouch: 3.95,
  /** Hops over the hole. */
  hop: 4.2,
  /** Drops through it. */
  drop: 4.5,
  /** Catches the double rule by his fingertips and bounces. */
  catch: 4.8,
  /** Hangs, swinging and kicking. This stretch loops while he waits for the review card to be scrolled into view. */
  hang: 5.3,
  hangEnd: 6.9,
  /** The left hand slips. */
  slip1: 7.25,
  /** The right hand slips, and he falls, turning over once. */
  slip2: 8.25,
  /** Lands on the card's top border, sitting, with a thud. */
  land: 9.75,
  /** Shakes it off and gets up. */
  up: 10.45,
  /** On his feet, turning to the card. */
  stand: 11.0,
  /** Points at the review, three jabs. */
  point: 11.2,
  /** Settles into the idle loop. */
  idle: 12.8,
} as const;

export const HANG_PERIOD = BEATS.hangEnd - BEATS.hang;
export const IDLE_PERIOD = 12;
/** How far below his hands his feet are while he hangs, in units. */
export const HANG_REACH = 108;
const HANG_GRIP = 29;
/** Half the width of the trapdoor, in units. */
export const TRAP_HALF = 30;

/** The measured page, in document pixels. */
export interface Stage {
  /** Pixels per unit while he is up in the header and hanging; and once he is on the card. */
  unit: number;
  unitCard: number;
  /** The header's bottom edge: the floor he walks on. */
  floorY: number;
  spawnX: number;
  /** Centre of the trapdoor, which is also where he hangs. */
  trapX: number;
  /** The double rule he catches. */
  ruleY: number;
  /** Where his feet come down on the card's top border. */
  landX: number;
  landY: number;
  /** Which way the review lies from there (-1 left, 1 right) and how steeply below, in degrees. */
  aimSide: -1 | 1;
  aimDrop: number;
  /** Where the fall starts, when it does not start from the rule (he drops in from off screen). */
  fallFrom?: { x: number; y: number } | null;
  /** The menu fills the header (a phone), so he has no floor to walk on: he starts by dropping out from under it. */
  dropIn?: boolean;
}

export interface Frame {
  /** His feet, in document pixels. */
  x: number;
  y: number;
  unit: number;
  opacity: number;
  pose: Pose;
  /** The trapdoor: 0 shut, 1 hanging open (it overshoots a little); alpha fades the whole thing. */
  trap: { x: number; y: number; open: number; alpha: number };
  /** The speech bubble: 0 hidden, 1 shown (it overshoots as it pops). */
  bubble: number;
}

/* ---------- Easing ---------- */

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (k: number): number => {
  const v = clamp01(k);
  return v * v * (3 - 2 * v);
};
/** 0 before a, 1 after b. */
const seg = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const outBack = (k: number): number => {
  const v = clamp01(k) - 1;
  return 1 + v * v * (2.7 * v + 1.7);
};
const frac = (v: number): number => v - Math.floor(v);
/** A bump from 0 up to 1 and back, between a and b. */
const bump = (t: number, a: number, b: number): number => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));

/* ---------- Poses ---------- */

/** Turned to walk right. */
const RIGHTWARD: Partial<Pose> = { look: 0.9, lToe: 1, rToe: 1, lKnee: -0.7, rKnee: -0.7 };

function gaitFoot(theta: number): [number, number] {
  const A = 8;
  if (theta < 0.5) return [A * (1 - 4 * theta), 0];
  const u = (theta - 0.5) * 2;
  return [-A + 2 * A * smooth(u), Math.sin(Math.PI * u)];
}

/** One stride per unit of phi: a quick, bouncy little walk to the right. */
function walkPose(phi: number): Pose {
  const [lx, ll] = gaitFoot(frac(phi));
  const [rx, rl] = gaitFoot(frac(phi + 0.5));
  const c = Math.cos(TAU * phi);
  return pose({
    ...RIGHTWARD,
    lfx: -2.5 + lx,
    lfy: -2.6 - 6.5 * ll,
    rfx: 2.5 + rx,
    rfy: -2.6 - 6.5 * rl,
    lFoot: -16 * ll,
    rFoot: -16 * rl,
    bodyY: 1.8 - 3 * Math.abs(Math.sin(TAU * phi)),
    lean: 5,
    headRot: 2.5 * Math.sin(2 * TAU * phi),
    // Arms pump like a march: one fist up as the other comes down.
    lhx: -18 + 3.5 * c,
    lhy: -25.5 - 6 * c,
    rhx: 18 + 3.5 * c,
    rhy: -25.5 + 6 * c,
    lElbow: 1,
    rElbow: -1,
    mouth: MOUTH.grin,
  });
}

/** Hanging from the rule by both hands. `off` drops the body below the hands (his arms stretch). */
function hangBase(off: number): Pose {
  return pose({
    px: 0,
    py: -HANG_REACH,
    bodyY: off,
    lhx: -HANG_GRIP,
    lhy: -HANG_REACH - off,
    rhx: HANG_GRIP,
    rhy: -HANG_REACH - off,
    lElbow: 0,
    rElbow: 0,
    lfx: -6.5,
    lfy: -1.5 + off,
    rfx: 6.5,
    rfy: -1.5 + off,
    lKnee: 0.4,
    rKnee: -0.4,
    lFoot: -30,
    rFoot: 30,
    mouth: MOUTH.grit,
    brow: -2,
    browTilt: 14,
    eyes: 1.15,
  });
}

/** Swings a two-handed hang by `rot` degrees about the rule, turning the grip the other way so his fingers stay put. */
function swing(p: Pose, rot: number): Pose {
  const a = (rot * Math.PI) / 180;
  const off = p.bodyY;
  p.rot = rot;
  p.lhx = -HANG_GRIP * Math.cos(a);
  p.lhy = -HANG_REACH - off + HANG_GRIP * Math.sin(a);
  p.rhx = HANG_GRIP * Math.cos(a);
  p.rhy = -HANG_REACH - off - HANG_GRIP * Math.sin(a);
  return p;
}

/** The hang loop: swings, kicks, strains. Repeats every HANG_PERIOD and starts and ends at rest. */
function hangPose(tau: number): Pose {
  const w = (TAU * tau) / HANG_PERIOD;
  const off = 2.4 * Math.sin(2 * w);
  const kick = Math.sin(2 * w);
  const base = swing(hangBase(off), 6 * Math.sin(w));
  return {
    ...base,
    lfx: -6.5 + 3.5 * kick,
    lfy: -1.5 + off - 6 * Math.max(0, kick),
    rfx: 6.5 + 3.5 * kick,
    rfy: -1.5 + off - 6 * Math.max(0, -kick),
    headRot: 4 * Math.sin(w + 1),
    look: 0.5 * Math.sin(w),
    lookY: 0.7 * Math.cos(w),
    blink: bump(tau, HANG_PERIOD * 0.55, HANG_PERIOD * 0.55 + 0.14),
    sweat: 0.001 + frac(tau / 0.8),
  };
}

/** Sitting where he fell, legs out, hands on the floor. */
const SIT: Pose = pose({
  bodyY: 17.5,
  lfx: -27,
  lfy: -4,
  rfx: 27,
  rfy: -4,
  lFoot: 62,
  rFoot: -62,
  lKnee: 1,
  rKnee: -1,
  lhx: -11,
  lhy: -21.5,
  rhx: 11,
  rhy: -21.5,
  lElbow: 1,
  rElbow: -1,
  squeeze: 1,
  mouth: MOUTH.grit,
  brow: 1,
});

/**
 * Pointing at the review. `ext` is how far the arm is thrown out: 0 drawn back, 1 a full jab.
 * The other hand goes to his hip.
 */
function pointPose(side: -1 | 1, drop: number, ext: number): Pose {
  const a = (Math.max(16, Math.min(58, drop)) * Math.PI) / 180;
  const reach = 13 + 16.5 * ext;
  const hx = side * (SHOULDER_X + Math.cos(a) * reach);
  const hy = SHOULDER_Y + 2 + Math.sin(a) * reach;
  const hip = { x: -side * 16.5, y: -27 };
  const k = clamp01(ext);
  const p = pose({
    lean: side * 7 * ext,
    bodyX: side * 1.5 * ext,
    bodyY: 1.2 * k,
    headRot: side * 5 * k,
    look: side * 0.75 * k,
    lookY: 0.55 * k,
    brow: -2.6 * k,
    mouth: MOUTH.grin,
  });
  if (side > 0) {
    Object.assign(p, { rhx: hx, rhy: hy, rPoint: 1, rElbow: -0.8, lhx: hip.x, lhy: hip.y, lElbow: 1 });
  } else {
    Object.assign(p, { lhx: hx, lhy: hy, lPoint: 1, lElbow: 0.8, rhx: hip.x, rhy: hip.y, rElbow: -1 });
  }
  return p;
}

/** A jab that starts at `at`: out fast and a little too far, back to about half. */
function jab(t: number, at: number): number {
  const u = t - at;
  if (u <= 0) return 0;
  if (u < 0.11) return 1.16 * smooth(u / 0.11);
  if (u < 0.2) return lerp(1.16, 1, smooth((u - 0.11) / 0.09));
  return 1;
}

function blinkAt(t: number, at: number): number {
  return bump(t, at, at + 0.15);
}

/** Standing on the card between gestures. Repeats every IDLE_PERIOD. */
function idlePose(tau: number, s: Stage): { pose: Pose; bubble: number } {
  const t = frac(tau / IDLE_PERIOD) * IDLE_PERIOD;
  const breath = 0.5 * Math.sin((TAU * t) / 3);
  let p = pose({ bodyY: breath, mouth: MOUTH.smile, blink: Math.max(blinkAt(t, 1.2), blinkAt(t, 4.6), blinkAt(t, 4.86), blinkAt(t, 6.4), blinkAt(t, 10.6)) });

  // Taps a foot and looks at the card, hands on hips.
  const wait = smooth(seg(t, 1.9, 2.2)) * (1 - smooth(seg(t, 3.5, 3.8)));
  if (wait > 0) {
    const tap = t > 2.3 && t < 3.5 ? Math.abs(Math.sin((Math.PI * (t - 2.3)) / 0.4)) : 0;
    const waiting = pose({
      bodyY: breath,
      mouth: MOUTH.smile,
      blink: p.blink,
      lhx: -16.5,
      lhy: -27,
      rhx: 16.5,
      rhy: -27,
      look: s.aimSide * 0.7,
      lookY: 0.6,
      headRot: s.aimSide * 4,
      ...(s.aimSide > 0 ? { lFoot: 24 * tap, lfy: -2.6 - 1.2 * tap } : { rFoot: -24 * tap, rfy: -2.6 - 1.2 * tap }),
    });
    p = mix(p, waiting, wait);
  }

  // Points again, twice, and says so.
  const again = smooth(seg(t, 7.0, 7.2)) * (1 - smooth(seg(t, 8.9, 9.2)));
  if (again > 0) {
    const ext = t < 7.7 ? lerp(jab(t, 7.2), 0.55, smooth(seg(t, 7.5, 7.7))) : lerp(0.55, 1, jab(t, 7.7));
    const pointing = pointPose(s.aimSide, s.aimDrop, ext);
    pointing.blink = p.blink;
    p = mix(p, pointing, again);
    p.mouth = again > 0.3 ? MOUTH.grin : MOUTH.smile;
    p.lPoint = s.aimSide < 0 ? again : 0;
    p.rPoint = s.aimSide > 0 ? again : 0;
  }
  // The bubble stays up the whole time he is on the card, so nobody has to guess what he means;
  // it gives a little bounce when he points again.
  const bubble = 1 + 0.12 * bump(t, 7.25, 7.7);
  return { pose: p, bubble };
}

/* ---------- The sequence ---------- */

function rotate(x: number, y: number, degrees: number): [number, number] {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

/** The lopsided swing once he hangs by the right hand alone: settles at about -19 degrees. */
const dangleRot = (tau: number): number => -19 * (1 - Math.exp(-5 * tau) * Math.cos(8.5 * tau));
/** The right hand's grip giving way in two small jerks. */
const creep = (tau: number): number => 2.6 * smooth(seg(tau, 0.6, 0.66)) + 3 * smooth(seg(tau, 0.8, 0.86));

/** One hand left. He swings out under it, looks at the reader, and the grip creeps. */
function danglePose(tau: number): Pose {
  const c = creep(tau);
  const flail = Math.exp(-2.2 * tau);
  const aside = smooth(seg(tau, 0.42, 0.56));
  const p = hangBase(c);
  Object.assign(p, {
    px: HANG_GRIP,
    rot: dangleRot(tau),
    lhx: -34 - 7 * Math.sin(9 * tau) * flail,
    lhy: lerp(-HANG_REACH, -34, smooth(tau / 0.26)) + 7 * Math.sin(11 * tau) * flail,
    lElbow: 0.6,
    lfx: -6.5 + 7 * Math.sin(10 * tau) * flail,
    lfy: -1.5 + c - 5 * Math.abs(Math.sin(10 * tau)) * flail,
    rfx: 6.5 + 7 * Math.sin(10 * tau + 1.6) * flail,
    rfy: -1.5 + c - 5 * Math.abs(Math.sin(10 * tau + 1.6)) * flail,
    mouth: aside > 0.5 ? MOUTH.grit : MOUTH.oh,
    eyes: lerp(1.35, 1.2, aside),
    browTilt: 18,
    look: lerp(-0.4, 0, aside),
    lookY: lerp(0.8, 0, aside),
    blink: blinkAt(tau, 0.7),
    sweat: 0.001 + frac(tau / 0.45),
  });
  return p;
}

function trapAt(t: number, s: Stage): Frame["trap"] {
  const hit = BEATS.stomp + 0.22;
  const shut = BEATS.catch + 0.1;
  let open = 0;
  if (t >= hit && t < shut) {
    const u = t - hit;
    open = 1 - Math.exp(-6 * u) * Math.cos(11 * u);
  } else if (t >= shut) {
    const u = (t - shut) / 0.34;
    // Swings back up and rattles shut.
    open = u >= 1 ? 0 : (1 - smooth(u)) * (1 - 0.25 * Math.sin(Math.PI * u)) + 0.06 * Math.sin(TAU * 2 * u) * (1 - u);
  }
  const alpha = smooth(seg(t, BEATS.arrive, BEATS.arrive + 0.2)) * (1 - smooth(seg(t, shut + 0.34, shut + 0.6)));
  return { x: s.trapX, y: s.floorY, open: Math.max(0, open), alpha };
}

/** Where the review card is and how to stand on it: used once he has landed. */
function onCard(s: Stage, p: Pose, bubble = 0): Frame {
  return { x: s.landX, y: s.landY, unit: s.unitCard, opacity: 1, pose: p, trap: { x: s.trapX, y: s.floorY, open: 0, alpha: 0 }, bubble };
}

/** Whether he may be drawn over the header: only while he walks along it. Otherwise it passes in front of him. */
export function inHeader(t: number, s: Stage): boolean {
  return !s.dropIn && t < BEATS.catch;
}

/** The whole sequence. Times past BEATS.idle run the idle loop. */
export function frameAt(t: number, s: Stage): Frame {
  const B = BEATS;
  const u = s.unit;
  const trap = trapAt(t, s);
  const standX = s.trapX - (TRAP_HALF + 15) * u;
  const hangY = s.ruleY + HANG_REACH * u;
  const base = { unit: u, opacity: 1, trap, bubble: 0 };

  if (t < B.spawn) return { ...base, x: s.spawnX, y: s.floorY, opacity: 0, pose: STAND };

  /* Up in the header. */
  if (t < B.walk) {
    const pop = outBack(seg(t, 0, 0.42));
    const hello = smooth(seg(t, 0.18, 0.5)) * (1 - smooth(seg(t, B.walk - 0.16, B.walk)));
    const p = pose({
      sx: Math.max(0.02, pop),
      sy: Math.max(0.02, pop * (1 + 0.18 * bump(t, 0, 0.3))),
      poof: seg(t, 0, 0.55),
      lhx: lerp(-19.5, -24, hello),
      lhy: lerp(-18.5, -26, hello),
      rhx: lerp(19.5, 39 + 4 * Math.sin(TAU * 4.5 * (t - 0.3)), hello),
      rhy: lerp(-18.5, -59 - 2 * Math.cos(TAU * 4.5 * (t - 0.3)), hello),
      rElbow: lerp(-1, -0.7, hello),
      headRot: 5 * hello * Math.sin(TAU * 2.2 * (t - 0.3)),
      blink: blinkAt(t, 0.62),
      mouth: MOUTH.grin,
    });
    return { ...base, x: s.spawnX, y: s.floorY, opacity: seg(t, 0, 0.04), pose: mix(p, walkPose(0), smooth(seg(t, B.walk - 0.14, B.walk))) };
  }

  if (t < B.arrive) {
    const k = (t - B.walk) / (B.arrive - B.walk);
    const go = lerp(k, smooth(k), 0.55);
    const strides = Math.max(3, Math.min(7, Math.round((standX - s.spawnX) / u / 55)));
    return { ...base, x: lerp(s.spawnX, standX, go), y: s.floorY, pose: walkPose(strides * go) };
  }

  if (t < B.crouch) {
    // Stops, looks down, stamps: the trapdoor drops open and he peers in.
    const settle = smooth(seg(t, B.arrive, B.arrive + 0.16));
    const lift = bump(t, B.stomp, B.stomp + 0.22);
    const thump = bump(t, B.stomp + 0.2, B.stomp + 0.36);
    const peer = smooth(seg(t, B.peer, B.peer + 0.14));
    const grin = smooth(seg(t, B.peer + 0.2, B.peer + 0.32));
    const p = pose({
      ...RIGHTWARD,
      look: lerp(0.9, 0.15, grin),
      lookY: lerp(0.9, 0, grin),
      headRot: 6 * (1 - grin),
      lean: 3 + 9 * peer * (1 - grin),
      rfx: 6.8 + 7 * lift,
      rfy: -2.6 - 9 * lift,
      rFoot: -20 * lift,
      bodyY: 2.2 * thump,
      sy: 1 - 0.05 * thump,
      brow: -2.5 * peer,
      eyes: 1 + 0.25 * peer * (1 - grin),
      mouth: peer > 0.5 && grin < 0.5 ? MOUTH.oh : MOUTH.grin,
      lhx: -19.5 - 3 * lift,
      rhx: 19.5 + 4 * lift,
      rhy: -18.5 - 5 * lift,
      blink: blinkAt(t, B.peer + 0.22),
    });
    return { ...base, x: standX, y: s.floorY, pose: mix(walkPose(0), p, settle) };
  }

  const ready = pose({ ...RIGHTWARD, bodyY: 7.5, lean: 9, lhx: -27, lhy: -27, rhx: 5, rhy: -25, lElbow: 1, rElbow: -1, sy: 0.94, sx: 1.05, mouth: MOUTH.grin, brow: -1 });
  const dropping: Pose = { ...hangBase(0), py: -50, sy: 1.07, sx: 0.95, mouth: MOUTH.oh, eyes: 1.3, brow: -3, browTilt: 6, lookY: 0.6 };

  if (t < B.hop) {
    const k = smooth(seg(t, B.crouch, B.crouch + 0.2));
    const still = pose({ ...RIGHTWARD, look: 0.15, lean: 3, mouth: MOUTH.grin });
    return { ...base, x: standX, y: s.floorY, pose: mix(still, ready, k) };
  }

  if (t < B.drop) {
    const k = (t - B.hop) / (B.drop - B.hop);
    return { ...base, x: lerp(standX, s.trapX, smooth(k)), y: s.floorY - 4 * 15 * u * k * (1 - k), pose: mix(ready, dropping, smooth(k * 1.25)) };
  }

  if (t < B.catch) {
    const k = (t - B.drop) / (B.catch - B.drop);
    return { ...base, x: s.trapX, y: lerp(s.floorY, hangY, k * k), pose: dropping };
  }

  /* Hanging from the rule. */
  if (t < B.hang) {
    const tc = t - B.catch;
    const jolt = 14 * Math.sin(13 * tc) * Math.exp(-5 * tc);
    const p: Pose = { ...swing(hangBase(jolt), 4 * Math.sin(9 * tc) * Math.exp(-4 * tc)), squeeze: tc < 0.2 ? 1 : 0, sweat: 0.001 + frac(tc / 0.5), lfy: -1.5 + jolt - 5 * bump(tc, 0, 0.3), rfy: -1.5 + jolt - 7 * bump(tc, 0.05, 0.35) };
    return { ...base, x: s.trapX, y: hangY, pose: mix(p, hangPose(0), smooth(seg(t, B.hang - 0.12, B.hang))) };
  }

  if (t < B.hangEnd) return { ...base, x: s.trapX, y: hangY, pose: hangPose(t - B.hang) };

  if (t < B.slip1) {
    // Looks up at his left hand as it starts to go.
    const k = seg(t, B.hangEnd, B.slip1);
    const p = hangBase(0);
    const slide = smooth(seg(k, 0.55, 1));
    Object.assign(p, { look: -0.8 * smooth(k * 3), lookY: -0.9 * smooth(k * 3), eyes: 1.3, lhx: -HANG_GRIP - 3.5 * slide + 1.3 * Math.sin(k * 40) * (1 - slide), sweat: 0.001 + frac(k * 1.4), headRot: -5 * smooth(k * 3) });
    return { ...base, x: s.trapX, y: hangY, pose: mix(hangPose(0), p, smooth(k * 4)) };
  }

  if (t < B.slip2) return { ...base, x: s.trapX, y: hangY, pose: danglePose(t - B.slip1) };

  /* The fall. */
  if (t < B.land) {
    const k = (t - B.slip2) / (B.land - B.slip2);
    const tau = t - B.slip2;
    const last = danglePose(B.slip2 - B.slip1);
    const r0 = last.rot;
    const c0 = last.bodyY;
    // The swing turned about his hand; the tumble turns about his middle. Shift so nothing jumps.
    const [rx, ry] = rotate(HANG_GRIP, -HANG_REACH + 50, r0);
    const from = s.fallFrom ?? { x: s.trapX + (HANG_GRIP - rx) * u, y: hangY + (-HANG_REACH + 50 - ry) * u };
    const dir = s.landX >= from.x ? 1 : -1;
    const turn = (1 - Math.cos(Math.PI * k)) / 2;
    const unit = lerp(u, s.unitCard, smooth(k));
    const spiral = Math.min(64, 26 + Math.abs(s.landX - from.x) * 0.12) * Math.sin(TAU * 1.25 * k) * (1 - k) * Math.min(1, k * 5);
    const w = TAU * 4.2 * tau;
    const brace = smooth(seg(k, 0.8, 1));
    const flying = pose({
      py: -50,
      bodyY: c0 * (1 - smooth(k * 4)),
      sy: 1 + 0.1 * k,
      sx: 1 - 0.06 * k,
      lhx: -SHOULDER_X + 27 * Math.cos(((-150 + 55 * Math.sin(w)) * Math.PI) / 180),
      lhy: SHOULDER_Y + 27 * Math.sin(((-150 + 55 * Math.sin(w)) * Math.PI) / 180),
      rhx: SHOULDER_X + 27 * Math.cos(((-30 + 55 * Math.sin(w + 2)) * Math.PI) / 180),
      rhy: SHOULDER_Y + 27 * Math.sin(((-30 + 55 * Math.sin(w + 2)) * Math.PI) / 180),
      lElbow: 0.5,
      rElbow: -0.5,
      lfx: -9 + 6 * Math.sin(w + 1),
      lfy: -4 - 5 * Math.max(0, Math.sin(w + 1)),
      rfx: 9 + 6 * Math.sin(w + 2.6),
      rfy: -4 - 5 * Math.max(0, Math.sin(w + 2.6)),
      lFoot: -20,
      rFoot: 20,
      mouth: MOUTH.oh,
      eyes: 1.35,
      brow: -3,
      browTilt: 10,
      headRot: 5 * Math.sin(w * 0.5),
    });
    const landing: Pose = { ...SIT, py: -50, squeeze: 0, mouth: MOUTH.oh, eyes: 1.35, brow: -3, sy: 1.1, sx: 0.94, bodyY: 9, lhy: -44, rhy: -44, lhx: -32, rhx: 32 };
    const p = mix(mix({ ...last, px: 0, py: -50 }, flying, smooth(k * 9)), landing, brace);
    p.rot = lerp(r0, 360 * dir, turn);
    p.sweat = 0;
    return {
      ...base,
      unit,
      x: lerp(from.x, s.landX, smooth(k)) + spiral,
      y: lerp(from.y, s.landY, 0.12 * k + 0.88 * k * k),
      pose: p,
    };
  }

  /* On the card. */
  if (t < B.up) {
    const tau = t - B.land;
    const hit = seg(tau, 0, 0.06);
    const spring = tau < 0.06 ? 0 : Math.exp(-8 * (tau - 0.06)) * Math.cos(21 * (tau - 0.06));
    const squash = tau < 0.06 ? lerp(-0.25, 1, hit) : spring;
    const p: Pose = {
      ...SIT,
      sy: 1 - 0.4 * squash,
      sx: 1 + 0.34 * squash,
      dust: seg(tau, 0, 0.6),
      stars: smooth(seg(tau, 0.12, 0.26)),
      starSpin: tau * 1.5,
      headRot: 7 * Math.sin(tau * 9) * Math.exp(-1.5 * tau),
      headY: 2.5 * Math.max(0, squash),
    };
    return onCard(s, p);
  }

  if (t < B.stand) {
    const tau = t - B.up;
    const span = B.stand - B.up;
    const shake = bump(tau, 0, 0.2);
    const rise = outBack(seg(tau, 0.16, span - 0.08));
    const hop = bump(tau, 0.2, span - 0.04);
    const sitting: Pose = { ...SIT, squeeze: tau < 0.1 ? 1 : 0, blink: bump(tau, 0.1, 0.24), mouth: tau < 0.14 ? MOUTH.grit : MOUTH.smile, headRot: 11 * shake * Math.sin(tau * 62), stars: 1 - smooth(seg(tau, 0, 0.16)), starSpin: (B.up - B.land + tau) * 1.5 };
    const p = mix(sitting, pose({ mouth: MOUTH.grin, lhx: -22, lhy: -24, rhx: 22, rhy: -24 }), rise);
    p.mouth = rise > 0.4 ? MOUTH.grin : sitting.mouth;
    p.squeeze = sitting.squeeze;
    const f = onCard(s, p);
    f.y -= 5 * s.unitCard * hop * smooth(rise);
    return f;
  }

  if (t < B.point) {
    // Turns to the card and draws his arm back.
    const k = smooth(seg(t, B.stand, B.point));
    const from = pose({ mouth: MOUTH.grin, lhx: -22, lhy: -24, rhx: 22, rhy: -24 });
    return onCard(s, mix(from, pointPose(s.aimSide, s.aimDrop, 0), k));
  }

  if (t < B.idle) {
    const tau = t - B.point;
    // Three jabs, each drawn back before the next; then he holds the last one.
    let ext = jab(tau, 0);
    for (const at of [0.45, 0.9]) {
      if (tau >= at - 0.16) ext = tau < at ? lerp(1, 0.5, smooth((tau - (at - 0.16)) / 0.16)) : lerp(0.5, 1, jab(tau, at));
    }
    const p = pointPose(s.aimSide, s.aimDrop, ext);
    // Between jabs he looks back at the reader: are you reading this?
    const glance = smooth(seg(tau, 1.12, 1.24));
    p.look = lerp(p.look, 0, glance);
    p.lookY = lerp(p.lookY, 0, glance);
    p.blink = blinkAt(tau, 1.3);
    const settle = smooth(seg(t, B.idle - 0.24, B.idle));
    const idle = idlePose(0, s).pose;
    const out = mix(p, idle, settle);
    out.mouth = MOUTH.grin;
    out.lPoint = s.aimSide < 0 ? 1 - settle : 0;
    out.rPoint = s.aimSide > 0 ? 1 - settle : 0;
    return onCard(s, out, outBack(seg(tau, 0.22, 0.5)));
  }

  const { pose: p, bubble } = idlePose(t - B.idle, s);
  return onCard(s, p, bubble);
}

/**
 * A later visit in the same session: he is already on the card. A small wave, then the idle loop.
 * `tau` counts from when he is first shown.
 */
export function frameReturn(tau: number, s: Stage): Frame {
  const hello = smooth(seg(tau, 0.3, 0.55)) * (1 - smooth(seg(tau, 1.5, 1.8)));
  const { pose: idle, bubble } = idlePose(tau + 10, s);
  const waving = pose({
    mouth: MOUTH.grin,
    rhx: 39 + 4 * Math.sin(TAU * 4.5 * tau),
    rhy: -59 - 2 * Math.cos(TAU * 4.5 * tau),
    rElbow: -0.7,
    lhx: -21,
    lhy: -22,
    headRot: 4 * Math.sin(TAU * 2.2 * tau),
    blink: idle.blink,
  });
  // He says it once the wave is done, and keeps saying it.
  const f = onCard(s, mix(idle, waving, hello), tau < 2.3 ? outBack(seg(tau, 1.65, 1.95)) : bubble);
  f.opacity = seg(tau, 0, 0.25);
  return f;
}

/** For readers who prefer no motion: standing on the card, pointing, quite still, and saying so. */
export function frameStill(s: Stage): Frame {
  return onCard(s, pointPose(s.aimSide, s.aimDrop, 1), 1);
}

/* ---------- The clock ---------- */

/** Where the sequence has got to. */
export interface Run {
  t: number;
  /** He has been let go of the hang loop (the card came into view, or he waited long enough). */
  released: boolean;
  /** How long he has been hanging, waiting, in seconds. */
  waited: number;
}

/** What the page looks like to the reader right now. */
export interface Sight {
  /** His hands on the rule are on screen, below the header. */
  hangSeen: boolean;
  /** The review card has been shown and its top border is in view. */
  cardReady: boolean;
  /** Just above the top of the window, in document pixels: where he drops in from if nobody saw him hang. */
  aboveView: number;
}

/** How long he will hang waiting for the card to be scrolled into view before letting go anyway. */
export const HANG_WAIT = 10;

export const newRun = (): Run => ({ t: 0, released: false, waited: 0 });

/**
 * Moves the sequence on by dt seconds. Time runs straight through except in two places where the
 * reader's scrolling changes the story:
 * - if the page is scrolled before he has dropped, so that the rule is no longer below the header,
 *   the walk and the trapdoor are skipped and he is taken to be hanging;
 * - once hanging, he loops there until the review card is in view (or HANG_WAIT has passed). If by
 *   then the rule itself is out of sight, the slips are skipped and he falls in from above.
 * Reports the moments the page reacts to.
 */
export function advance(run: Run, dt: number, s: Stage, sight: Sight): { caught: boolean; landed: boolean } {
  const before = run.t;
  run.t += dt;
  // The trapdoor swings open in the header's bottom edge and out he falls; the walk is skipped.
  if (s.dropIn && run.t < BEATS.stomp) run.t = BEATS.stomp;
  if (run.t < BEATS.catch && s.ruleY - s.floorY < 30 * s.unit) run.t = BEATS.hang;
  if (!run.released && run.t >= BEATS.hang) {
    run.waited += dt;
    const go = sight.cardReady || run.waited >= HANG_WAIT;
    if (go && !sight.hangSeen) {
      run.released = true;
      s.fallFrom = { x: s.trapX, y: sight.aboveView };
      run.t = BEATS.slip2;
    } else if (run.t >= BEATS.hangEnd) {
      if (go) run.released = true;
      else run.t = BEATS.hang + ((run.t - BEATS.hang) % HANG_PERIOD);
    }
  }
  return { caught: before < BEATS.catch && run.t >= BEATS.catch, landed: before < BEATS.land && run.t >= BEATS.land };
}
