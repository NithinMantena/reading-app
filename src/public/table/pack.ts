// Laying loose, tilted books on a table so that none overlap. Pure arithmetic: no DOM, no React.
// Every piece starts where it would like to be and spirals out to the nearest free spot; the pile
// is then squeezed towards the middle. The same input always gives the same table.
import { hashString } from "../lib/color";

export interface Piece {
  id: string;
  w: number;
  h: number;
  /** Tilt in degrees. */
  rot: number;
  /** Where it would like its centre to be. */
  tx?: number;
  ty?: number;
}

export interface Placed<T extends Piece = Piece> {
  o: T;
  x: number;
  y: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A steady number between 0 and 1 for a text. */
export function chance(text: string): number {
  let h = hashString(text);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

type Corner = [number, number];

interface Slot<T extends Piece> extends Placed<T> {
  ex: number;
  ey: number;
  corners: Corner[];
}

const rad = (deg: number) => (deg * Math.PI) / 180;

function cornersOf(o: Piece, x: number, y: number, pad: number): Corner[] {
  const c = Math.cos(rad(o.rot));
  const s = Math.sin(rad(o.rot));
  const w = o.w / 2 + pad;
  const h = o.h / 2 + pad;
  return [
    [x + w * c - h * s, y + w * s + h * c],
    [x - w * c - h * s, y - w * s + h * c],
    [x - w * c + h * s, y - w * s - h * c],
    [x + w * c + h * s, y + w * s - h * c],
  ];
}

/** Half the width and height of the upright box around a tilted piece. */
function extent(o: Piece, pad: number): [number, number] {
  const c = Math.cos(Math.abs(rad(o.rot)));
  const s = Math.sin(Math.abs(rad(o.rot)));
  const w = o.w / 2 + pad;
  const h = o.h / 2 + pad;
  return [w * c + h * s, w * s + h * c];
}

/** Whether two tilted rectangles overlap (separating axes). */
function overlap(a: Corner[], b: Corner[], rotA: number, rotB: number): boolean {
  for (const deg of [rotA, rotB]) {
    const t = rad(deg);
    for (const [u, v] of [
      [Math.cos(t), Math.sin(t)],
      [-Math.sin(t), Math.cos(t)],
    ]) {
      const pa = a.map((p) => p[0] * u + p[1] * v);
      const pb = b.map((p) => p[0] * u + p[1] * v);
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
  }
  return true;
}

export interface PackOptions {
  /** How far the table stretches sideways and down: more than 1 spreads that way. */
  ax?: number;
  ay?: number;
  gap?: number;
  /** Areas already taken; they are not returned. */
  fixed?: Placed[];
  /** Rounds of pulling everything towards the middle. */
  squeeze?: number;
}

/** Places each piece, in order, without overlaps. */
export function pack<T extends Piece>(list: readonly T[], { ax = 1, ay = 1, gap = 9, fixed = [], squeeze = 6 }: PackOptions = {}): Placed<T>[] {
  const pad = gap / 2;
  const slot = <P extends Piece>(o: P, x: number, y: number): Slot<P> => {
    const [ex, ey] = extent(o, pad);
    return { o, x, y, ex, ey, corners: cornersOf(o, x, y, pad) };
  };
  const taken: Slot<Piece>[] = fixed.map((f) => slot(f.o, f.x, f.y));
  const placed: Slot<T>[] = [];
  const hits = (o: T, x: number, y: number, skip?: Slot<T>): boolean => {
    const [ex, ey] = extent(o, pad);
    let mine: Corner[] | null = null;
    for (const p of taken) {
      if ((p as unknown) === skip) continue;
      if (Math.abs(p.x - x) >= p.ex + ex || Math.abs(p.y - y) >= p.ey + ey) continue;
      mine ??= cornersOf(o, x, y, pad);
      if (overlap(mine, p.corners, o.rot, p.o.rot)) return true;
    }
    return false;
  };
  const put = (o: T, x: number, y: number) => {
    const s = slot(o, x, y);
    taken.push(s as Slot<Piece>);
    placed.push(s);
  };

  for (const o of list) {
    const tx = o.tx ?? 0;
    const ty = o.ty ?? 0;
    if (!hits(o, tx, ty)) {
      put(o, tx, ty);
      continue;
    }
    const step = Math.max(12, Math.min(o.w, o.h) * 0.13);
    search: for (let r = step; r < 20000; r += step) {
      const n = Math.ceil((6.283 * r) / (step * 1.5));
      const start = chance(o.id + Math.round(r)) * 6.283;
      for (let i = 0; i < n; i++) {
        const a = start + (i / n) * 6.283;
        const x = tx + Math.cos(a) * r * ax;
        const y = ty + Math.sin(a) * r * ay;
        if (!hits(o, x, y)) {
          put(o, x, y);
          break search;
        }
      }
    }
  }

  for (let round = 0; round < squeeze; round++) {
    const inOut = [...placed].sort((a, b) => Math.hypot(a.x / ax, a.y / ay) - Math.hypot(b.x / ax, b.y / ay));
    for (const p of inOut) {
      const d = Math.hypot(p.x, p.y) || 1;
      for (const s of [60, 24, 9]) {
        for (const [dx, dy] of [
          [-p.x / d, -p.y / d],
          [-Math.sign(p.x), 0],
          [0, -Math.sign(p.y)],
        ]) {
          for (let go = 0; go < 12; go++) {
            const nx = p.x + dx * s;
            const ny = p.y + dy * s;
            if (Math.hypot(nx, ny) >= Math.hypot(p.x, p.y) || hits(p.o, nx, ny, p)) break;
            p.x = nx;
            p.y = ny;
          }
        }
      }
      p.corners = cornersOf(p.o, p.x, p.y, pad);
    }
  }
  return placed.map(({ o, x, y }) => ({ o, x, y }));
}

/** The upright box around everything placed. */
export function bounds(ps: readonly Placed[]): Box {
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of ps) {
    const [ex, ey] = extent(p.o, 0);
    b.x0 = Math.min(b.x0, p.x - ex);
    b.x1 = Math.max(b.x1, p.x + ex);
    b.y0 = Math.min(b.y0, p.y - ey);
    b.y1 = Math.max(b.y1, p.y + ey);
  }
  return ps.length ? b : { x0: 0, y0: 0, x1: 0, y1: 0 };
}
