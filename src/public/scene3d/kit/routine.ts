// What one mover (a person, a robot carrier) does, round and round: travel a path, stay somewhere
// for a while, travel on. A routine is a pure function of time, so any moment can be drawn on its
// own and tested, and two movers with different periods never fall into step.
// No DOM and no three.js in here.
import { lerpAngle, mod, smooth } from "./math";
import { makePath, type Path, type XZ } from "./path";

export interface Stay<A extends string = string> {
  /** Seconds spent here. */
  secs: number;
  /** What is done meanwhile. */
  act: A;
  /** Which way to face while here; left out, the mover keeps the way it arrived. */
  face?: number;
}

/** A corner of the route; with `stay`, a stop there. */
export type Waypoint<A extends string = string> = readonly [x: number, z: number, stay?: Stay<A>];

interface Leg<A extends string> {
  kind: "go" | "stay";
  /** When the leg starts, in seconds into the cycle, and how long it lasts. */
  t0: number;
  secs: number;
  path?: Path;
  easeIn?: boolean;
  easeOut?: boolean;
  /** Distance travelled in the cycle before this leg. */
  d0: number;
  stay?: Stay<A>;
  at?: { x: number; z: number };
  /** For a stay: the headings arrived with and left with. */
  hIn?: number;
  hOut?: number;
  /** Index of this stay among the routine's stays. */
  stop?: number;
}

export interface Moment<A extends string = string> {
  x: number;
  z: number;
  heading: number;
  /** Speed now, as a share of cruising speed (0 standing, 1 at full pace). */
  pace: number;
  /** Distance travelled since the routine began (for the walk cycle). Never jumps. */
  dist: number;
  /** While staying: what is being done, how long for, and how far into it; else null. */
  act: A | null;
  /** Which of the routine's stops this is (in route order), or -1 while travelling. */
  stop: number;
  actSecs: number;
  actT: number;
  /** How many whole cycles have gone by. */
  lap: number;
  /** Seconds into the current cycle. */
  cycleT: number;
}

export interface Routine<A extends string = string> {
  /** Seconds for one round. */
  readonly period: number;
  /** Metres travelled in one round. */
  readonly distance: number;
  /** When, within the cycle, each stop begins, in route order. */
  readonly stops: ReadonlyArray<{ t0: number; secs: number; x: number; z: number; act: A }>;
  at(t: number): Moment<A>;
}

export interface RoutineOptions {
  /** Cruising speed, metres a second. */
  speed: number;
  /** Seconds taken to reach that speed from rest, and to stop. */
  ease?: number;
  /** Corner radius, metres. */
  radius?: number;
  /** Seconds taken to turn on the spot at a stop. 0 never turns on the spot (things on rails). */
  turn?: number;
  /** Shifts the whole routine: the mover starts this many seconds in. */
  offset?: number;
  /**
   * Makes one round take exactly this long by lengthening the stay with this index (among the
   * stays). For movers that must keep time with others.
   */
  fit?: { period: number; stop: number };
}

/**
 * A closed routine through `points`: the last point leads back to the first. Points with a
 * `stay` are stops; the mover eases to rest there and eases away again.
 */
export function makeRoutine<A extends string>(points: ReadonlyArray<Waypoint<A>>, opts: RoutineOptions): Routine<A> {
  const { speed, ease = 0.5, radius = 0.6, turn = 0.55, offset = 0 } = opts;
  const n = points.length;
  if (n < 2) throw new Error("A routine needs two points");
  // Start the cycle at a stop if there is one, so every travel leg runs stop to stop.
  const first = Math.max(
    0,
    points.findIndex((p) => p[2]),
  );
  const order = Array.from({ length: n }, (_, i) => points[(first + i) % n]);
  const hasStops = Boolean(order[0][2]);
  const legs: Leg<A>[] = [];
  let run: XZ[] = [[order[0][0], order[0][1]]];
  const stays: Leg<A>[] = [];
  const flush = (end: Waypoint<A>) => {
    run.push([end[0], end[1]]);
    const path = makePath(run, radius);
    legs.push({ kind: "go", t0: 0, secs: 0, d0: 0, path, easeIn: hasStops, easeOut: hasStops });
    run = [[end[0], end[1]]];
  };
  if (hasStops) {
    const s0: Leg<A> = { kind: "stay", t0: 0, secs: order[0][2]!.secs, d0: 0, stay: order[0][2], at: { x: order[0][0], z: order[0][1] }, stop: 0 };
    legs.push(s0);
    stays.push(s0);
  }
  for (let i = 1; i <= n; i++) {
    const p = order[i % n];
    if (i === n) {
      flush(p);
    } else if (p[2]) {
      flush(p);
      const s: Leg<A> = { kind: "stay", t0: 0, secs: p[2].secs, d0: 0, stay: p[2], at: { x: p[0], z: p[1] }, stop: stays.length };
      legs.push(s);
      stays.push(s);
    } else {
      run.push([p[0], p[1]]);
    }
  }
  // Durations.
  for (const leg of legs) {
    if (leg.kind !== "go") continue;
    const len = leg.path!.length;
    const eased = (leg.easeIn ? 1 : 0) + (leg.easeOut ? 1 : 0);
    if (eased && len < speed * ease * 1.05) throw new Error("A leg is too short to ease in and out of");
    leg.secs = len / speed + (ease / 2) * eased;
  }
  if (opts.fit) {
    const total = legs.reduce((sum, l) => sum + l.secs, 0);
    const s = stays[opts.fit.stop];
    if (!s) throw new Error("No such stop to lengthen");
    s.secs += opts.fit.period - total;
    if (s.secs < 0) throw new Error(`The round is ${(-s.secs).toFixed(1)}s too long to fit`);
  }
  let t = 0;
  let d = 0;
  for (const leg of legs) {
    leg.t0 = t;
    leg.d0 = d;
    t += leg.secs;
    if (leg.kind === "go") d += leg.path!.length;
  }
  // A fitted round is exactly as long as asked, not out by a rounding error.
  const period = opts.fit ? opts.fit.period : t;
  const distance = d;
  // Headings in and out of each stay.
  legs.forEach((leg, i) => {
    if (leg.kind !== "stay") return;
    const before = legs[(i - 1 + legs.length) % legs.length];
    const after = legs[(i + 1) % legs.length];
    leg.hIn = before.path!.at(before.path!.length).heading;
    leg.hOut = after.path!.at(0).heading;
  });

  const along = (leg: Leg<A>, u: number): { s: number; pace: number } => {
    const len = leg.path!.length;
    if (leg.easeIn && u < ease) return { s: (speed * u * u) / (2 * ease), pace: u / ease };
    const r = leg.secs - u;
    if (leg.easeOut && r < ease) return { s: len - (speed * r * r) / (2 * ease), pace: Math.max(0, r / ease) };
    return { s: (leg.easeIn ? (speed * ease) / 2 : 0) + speed * (u - (leg.easeIn ? ease : 0)), pace: 1 };
  };

  return {
    period,
    distance,
    stops: stays.map((s) => ({ t0: s.t0, secs: s.secs, x: s.at!.x, z: s.at!.z, act: s.stay!.act })),
    at(time: number): Moment<A> {
      const shifted = time + offset;
      const lap = Math.floor(shifted / period);
      const c = mod(shifted, period);
      let lo = 0;
      let hi = legs.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (legs[mid].t0 <= c) lo = mid;
        else hi = mid - 1;
      }
      const leg = legs[lo];
      const u = c - leg.t0;
      if (leg.kind === "go") {
        const { s, pace } = along(leg, u);
        const p = leg.path!.at(s);
        return { x: p.x, z: p.z, heading: p.heading, pace, dist: lap * distance + leg.d0 + s, act: null, stop: -1, actSecs: 0, actT: 0, lap, cycleT: c };
      }
      const stay = leg.stay!;
      let heading = leg.hIn!;
      if (turn > 0) {
        const face = stay.face ?? leg.hIn!;
        // Turn to face, and turn to leave, sharing the time if the stay is short.
        const w = Math.min(turn, leg.secs / 2);
        heading = lerpAngle(leg.hIn!, face, smooth(u / w));
        if (u > leg.secs - w) heading = lerpAngle(face, leg.hOut!, smooth((u - (leg.secs - w)) / w));
      }
      return { x: leg.at!.x, z: leg.at!.z, heading, pace: 0, dist: lap * distance + leg.d0, act: stay.act, stop: leg.stop!, actSecs: leg.secs, actT: u, lap, cycleT: c };
    },
  };
}
