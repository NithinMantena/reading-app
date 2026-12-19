// The little people's skeleton, as numbers: where a person is, which way they face and how every
// joint is bent. `personPose` turns a moment of a routine into a pose; personMesh.ts draws it.
// Angles are in radians. No DOM and no three.js in here.
import { bump, clamp01, drift, frac, lerp, smooth, TAU } from "./math";
import type { Moment } from "./routine";

/** One arm: swing forward (+) or back, lift out sideways (+), bend at the elbow (0 straight). */
export interface Arm {
  pitch: number;
  roll: number;
  elbow: number;
}

export interface PersonPose {
  x: number;
  z: number;
  yaw: number;
  /** Torso tipped forward (+), and turned relative to the hips. */
  lean: number;
  twist: number;
  /** Head turned left/right relative to the torso, tipped up (+) or down, and cocked sideways. */
  headYaw: number;
  headPitch: number;
  headTilt: number;
  l: Arm;
  r: Arm;
  /** Thigh forward (+) or back; knee bend (0 straight). */
  lHip: number;
  lKnee: number;
  rHip: number;
  rKnee: number;
}

/** Limb lengths, in metres. The figure stands about 1.5 tall: short legs and a big head. */
export const BODY = {
  thigh: 0.29,
  shin: 0.31,
  foot: 0.05,
  torso: 0.5,
  shoulderX: 0.225,
  shoulderY: 0.43,
  upperArm: 0.23,
  foreArm: 0.21,
  hipX: 0.1,
  headY: 0.69,
  head: 0.215,
} as const;

/** How high the hips sit so that the lower foot rests on the floor. */
export function hipHeight(p: PersonPose): number {
  const drop = (hip: number, knee: number) => BODY.thigh * Math.cos(hip) + BODY.shin * Math.cos(hip - knee);
  return Math.max(drop(p.lHip, p.lKnee), drop(p.rHip, p.rKnee)) + BODY.foot;
}

/** What a person can be doing while they stay somewhere. */
export type Act =
  | "stand"
  | "inspect"
  | "tablet"
  | "talk"
  | "listen"
  | "point"
  | "crouch"
  | "lookUp"
  | "lost"
  | "watch"
  | "unload";

/** What they have in their hands as they go. */
export type Carry = "none" | "tablet" | "cart";

export interface PoseOptions {
  /** Scene time, for the small movements that never repeat. */
  t: number;
  /** A number of their own, so that no two people fidget alike. */
  seed: number;
  carry?: Carry;
  /** Metres covered by two steps. */
  stride?: number;
  /** 0 to 1: startled, looking up at the ceiling (the tremor). */
  alarm?: number;
}

const arm = (pitch: number, roll: number, elbow: number): Arm => ({ pitch, roll, elbow });
const mixArm = (a: Arm, b: Arm, k: number): Arm => ({ pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll, b.roll, k), elbow: lerp(a.elbow, b.elbow, k) });

interface Upper {
  lean: number;
  twist: number;
  headYaw: number;
  headPitch: number;
  headTilt: number;
  l: Arm;
  r: Arm;
  /** 0 standing, 1 squatting. */
  squat: number;
}

const mixUpper = (a: Upper, b: Upper, k: number): Upper => ({
  lean: lerp(a.lean, b.lean, k),
  twist: lerp(a.twist, b.twist, k),
  headYaw: lerp(a.headYaw, b.headYaw, k),
  headPitch: lerp(a.headPitch, b.headPitch, k),
  headTilt: lerp(a.headTilt, b.headTilt, k),
  l: mixArm(a.l, b.l, k),
  r: mixArm(a.r, b.r, k),
  squat: lerp(a.squat, b.squat, k),
});

/** Quick taps of a finger: bursts of three, then a rest. */
function taps(t: number, seed: number): number {
  const c = frac(t / 2.6 + seed * 0.37);
  return c < 0.45 ? Math.max(0, Math.sin(c * TAU * 6.6)) : 0;
}

/** A nod now and then. */
function nod(t: number, seed: number): number {
  const c = frac(t / 3.4 + seed * 0.61) * 3.4;
  return bump(c, 0.2, 0.75) + bump(c, 0.8, 1.3) * 0.7;
}

function acting(act: Act, u: number, secs: number, o: PoseOptions): Upper {
  const { t, seed } = o;
  const idle = drift(t, seed);
  const base: Upper = { lean: 0.02, twist: 0, headYaw: 0.25 * idle, headPitch: -0.04, headTilt: 0, l: arm(0.04, 0.07, 0.12), r: arm(0.04, 0.07, 0.12), squat: 0 };
  const tablet = arm(0.42, -0.12, 1.45);
  if (o.carry === "tablet") base.l = tablet;
  switch (act) {
    case "stand":
      return base;
    case "inspect": {
      const k = taps(t, seed);
      return { ...base, lean: 0.1, headYaw: 0.12 * idle, headPitch: -0.12 + 0.06 * idle, r: arm(1.05 + 0.1 * idle, 0.05, 0.75 - 0.3 * k) };
    }
    case "tablet": {
      const k = taps(t, seed);
      // Now and then looks up from it.
      const up = bump(frac(t / 9.5 + seed * 0.21) * 9.5, 6.2, 8.4);
      return { ...base, lean: 0.06, headYaw: 0.5 * idle * up, headPitch: -0.5 + 0.5 * up, l: tablet, r: arm(0.5, -0.2, 1.3 - 0.18 * k) };
    }
    case "talk": {
      const g = Math.sin(t * 2.1 + seed) * 0.5 + 0.5;
      const h = Math.sin(t * 1.3 + seed * 2) * 0.5 + 0.5;
      return { ...base, headYaw: 0.1 * idle, headPitch: 0.04 * Math.sin(t * 3.1 + seed), headTilt: 0.08 * idle, l: o.carry === "tablet" ? tablet : arm(0.35 + 0.35 * h, 0.12, 1.0 + 0.3 * h), r: arm(0.45 + 0.5 * g, 0.15 + 0.1 * g, 0.9 + 0.5 * (1 - g)) };
    }
    case "listen":
      return { ...base, headPitch: -0.03 - 0.22 * nod(t, seed), headTilt: 0.1 * idle, l: o.carry === "tablet" ? tablet : arm(0.3, -0.42, 1.5), r: arm(0.34, -0.45, 1.55) };
    case "point": {
      const jab = 0.06 * Math.sin(t * 2.4 + seed);
      return { ...base, lean: 0.08, headPitch: -0.02, r: arm(1.3 + jab, 0.06, 0.12) };
    }
    case "crouch": {
      // Squats at the panel; partway through stands to stretch his back, then goes down again.
      const c = u / Math.max(secs, 1);
      const upright = secs > 16 ? smooth((c - 0.46) / 0.06) * (1 - smooth((c - 0.62) / 0.06)) : 0;
      const work = 0.12 * Math.sin(t * 5.3 + seed) * taps(t * 0.7, seed + 1);
      const down: Upper = { ...base, lean: 0.42, headYaw: 0.1 * idle, headPitch: -0.3, l: arm(0.95 + work, 0.02, 0.7), r: arm(1.1 - work, 0.02, 0.55 + work), squat: 1 };
      const stretch: Upper = { ...base, lean: -0.14, headPitch: 0.25, l: arm(-0.3, 0.5, 1.6), r: arm(-0.3, 0.5, 1.6), squat: 0 };
      return mixUpper(down, stretch, upright);
    }
    case "lookUp":
      return { ...base, lean: -0.05, headYaw: 0.45 * idle, headPitch: 0.55 + 0.08 * Math.sin(t * 0.6 + seed), l: arm(-0.12, 0.42, 1.55), r: arm(-0.12, 0.42, 1.55) };
    case "lost": {
      // Looks one way, then the other, checks the tablet, scratches his head.
      const c = u / Math.max(secs, 1);
      const sweep = Math.sin(c * TAU * 1.5) * (1 - smooth((c - 0.55) / 0.1));
      const read = smooth((c - 0.5) / 0.08) * (1 - smooth((c - 0.8) / 0.06));
      const scratch = smooth((c - 0.8) / 0.05) * (1 - smooth((c - 0.94) / 0.05));
      const rub = 0.12 * Math.sin(t * 9);
      return {
        ...base,
        twist: 0.3 * sweep,
        headYaw: 0.85 * sweep,
        headPitch: 0.1 * Math.abs(sweep) - 0.45 * read,
        headTilt: 0.16 * scratch,
        l: tablet,
        r: mixArm(arm(0.08, 0.08, 0.2), arm(2.5, 0.35, 2.15 + rub), scratch),
      };
    }
    case "watch": {
      const shift = Math.sin(t * 0.23 + seed);
      return { ...base, lean: -0.02, twist: 0.05 * shift, headYaw: 0.5 * drift(t * 0.5, seed), headPitch: 0.02 + 0.1 * drift(t * 0.4, seed + 3), l: arm(-0.3, -0.16, 0.55), r: arm(-0.3, -0.16, 0.55) };
    }
    case "unload": {
      const c = frac(t / 4.2 + seed);
      const bend = bump(c, 0.1, 0.6);
      return { ...base, lean: 0.12 + 0.5 * bend, headPitch: -0.2, l: arm(0.7 + 0.35 * bend, 0.05, 0.7 - 0.4 * bend), r: arm(0.7 + 0.35 * bend, 0.05, 0.7 - 0.4 * bend) };
    }
  }
}

/** The pose for one moment of a routine. */
export function personPose(m: Moment<Act>, o: PoseOptions): PersonPose {
  const stride = o.stride ?? 1.05;
  const phase = (m.dist / stride) * TAU;
  const pace = m.pace;
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const swing = 0.52 * pace;
  // Walking: arms swing against the legs; a cart or a tablet keeps them busy instead.
  const walking: Upper = {
    lean: 0.07 * pace,
    twist: 0.1 * s * pace,
    headYaw: 0.18 * drift(o.t, o.seed),
    headPitch: -0.03,
    headTilt: 0,
    l: arm(-0.42 * s * pace + 0.04, 0.07, 0.15 + 0.25 * pace),
    r: arm(0.42 * s * pace + 0.04, 0.07, 0.15 + 0.25 * pace),
    squat: 0,
  };
  if (o.carry === "tablet") walking.l = arm(0.42, -0.12, 1.45);
  if (o.carry === "cart") {
    walking.l = arm(0.78, 0.04, 0.5);
    walking.r = arm(0.78, 0.04, 0.5);
    walking.twist = 0;
    walking.lean = 0.12;
  }
  let up = walking;
  if (m.act) {
    const edge = Math.min(0.6, m.actSecs / 2);
    const k = smooth(m.actT / edge) * smooth((m.actSecs - m.actT) / edge);
    up = mixUpper(walking, acting(m.act, m.actT, m.actSecs, o), k);
  }
  const alarm = clamp01(o.alarm ?? 0);
  if (alarm > 0) {
    const startled: Upper = { ...up, lean: up.lean * 0.4 - 0.04, headYaw: up.headYaw * 0.3, headPitch: 0.62, headTilt: 0, l: mixArm(up.l, arm(0.15, 0.3, 0.5), 0.6), r: mixArm(up.r, arm(0.15, 0.3, 0.5), 0.6) };
    startled.squat = up.squat;
    up = mixUpper(up, startled, alarm);
  }
  // Legs: the walk, or the squat.
  const q = up.squat;
  const lHip = lerp(swing * s, 1.72, q);
  const rHip = lerp(-swing * s, 1.72, q);
  const lKnee = lerp(pace * (0.08 + 0.85 * Math.max(0, c)), 2.55, q);
  const rKnee = lerp(pace * (0.08 + 0.85 * Math.max(0, -c)), 2.55, q);
  return { x: m.x, z: m.z, yaw: m.heading, lean: up.lean, twist: up.twist, headYaw: up.headYaw, headPitch: up.headPitch, headTilt: up.headTilt, l: up.l, r: up.r, lHip, lKnee, rHip, rKnee };
}
