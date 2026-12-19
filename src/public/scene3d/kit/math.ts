// Small maths shared by every scene. No DOM and no three.js in here.

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (k: number): number => {
  const v = clamp01(k);
  return v * v * (3 - 2 * v);
};
/** 0 before a, 1 after b, straight in between. */
export const seg = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
/** A single hump between a and b. */
export const bump = (t: number, a: number, b: number): number => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));
export const frac = (v: number): number => v - Math.floor(v);
/** Remainder that is never negative. */
export const mod = (v: number, m: number): number => ((v % m) + m) % m;

/** The shortest way round from angle a to angle b, k of the way. */
export function lerpAngle(a: number, b: number, k: number): number {
  const d = mod(b - a + Math.PI, TAU) - Math.PI;
  return a + d * k;
}

/** A repeatable random number generator (mulberry32), so a set looks the same on every visit. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth, never-repeating wobble in -1..1 from a few sines that do not share a period. */
export function drift(t: number, seed = 0): number {
  return (Math.sin(t * 0.731 + seed * 1.7) + Math.sin(t * 1.127 + seed * 2.9) * 0.6 + Math.sin(t * 0.283 + seed * 4.1) * 0.8) / 2.4;
}
