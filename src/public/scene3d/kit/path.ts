// A route across the floor (or along a rail): straight runs joined by rounded corners, measured
// by distance so that anything can travel it at a steady speed. No DOM and no three.js in here.
import { lerpAngle } from "./math";

export type XZ = readonly [number, number];

export interface PathPoint {
  x: number;
  z: number;
  /** Which way travel points, as a turn about the vertical: 0 faces +z, a quarter turn faces +x. */
  heading: number;
}

export interface Path {
  readonly length: number;
  /** The point `s` along the path; clamped to its ends. */
  at(s: number): PathPoint;
}

const STEP = 0.12;

/** Straight runs through `points`, with every inside corner rounded to about `radius`. */
export function makePath(points: readonly XZ[], radius = 0.6): Path {
  if (points.length < 2) throw new Error("A path needs two points");
  const xs: number[] = [];
  const zs: number[] = [];
  const push = (x: number, z: number) => {
    const n = xs.length;
    if (n && Math.hypot(x - xs[n - 1], z - zs[n - 1]) < 1e-6) return;
    xs.push(x);
    zs.push(z);
  };
  const line = (ax: number, az: number, bx: number, bz: number) => {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(d / STEP));
    for (let i = 0; i <= n; i++) push(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
  };
  let [px, pz] = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const [bx, bz] = points[i];
    const [cx, cz] = points[i + 1];
    const [ax, az] = points[i - 1];
    const la = Math.hypot(ax - bx, az - bz);
    const lc = Math.hypot(cx - bx, cz - bz);
    const ux = (ax - bx) / la;
    const uz = (az - bz) / la;
    const vx = (cx - bx) / lc;
    const vz = (cz - bz) / lc;
    const cos = Math.max(-1, Math.min(1, ux * vx + uz * vz));
    const half = Math.acos(cos) / 2;
    // How far back from the corner the curve starts; never more than half of either run.
    const cut = Math.min(half > 1e-3 ? radius / Math.tan(half) : 0, la / 2, lc / 2);
    if (cut < 1e-3) {
      line(px, pz, bx, bz);
      [px, pz] = [bx, bz];
      continue;
    }
    const sx = bx + ux * cut;
    const sz = bz + uz * cut;
    const ex = bx + vx * cut;
    const ez = bz + vz * cut;
    line(px, pz, sx, sz);
    const n = Math.max(4, Math.ceil((cut * 2) / STEP));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const a = (1 - t) * (1 - t);
      const b = 2 * t * (1 - t);
      const c = t * t;
      push(a * sx + b * bx + c * ex, a * sz + b * bz + c * ez);
    }
    [px, pz] = [ex, ez];
  }
  const last = points[points.length - 1];
  line(px, pz, last[0], last[1]);

  const n = xs.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  const heads = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    heads[i] = Math.atan2(xs[b] - xs[a], zs[b] - zs[a]);
  }
  const length = cum[n - 1];
  return {
    length,
    at(s: number): PathPoint {
      if (s <= 0) return { x: xs[0], z: zs[0], heading: heads[0] };
      if (s >= length) return { x: xs[n - 1], z: zs[n - 1], heading: heads[n - 1] };
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= s) lo = mid;
        else hi = mid;
      }
      const k = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
      return { x: xs[lo] + (xs[hi] - xs[lo]) * k, z: zs[lo] + (zs[hi] - zs[lo]) * k, heading: lerpAngle(heads[lo], heads[hi], k) };
    },
  };
}
