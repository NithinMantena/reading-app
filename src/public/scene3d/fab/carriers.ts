// The robot carriers on the ceiling rails. Through traffic runs a long loop down the corridor and
// back; on some laps a carrier peels off into the nearest bay on one side, lowers its pod onto a
// tool, picks another up further along and rejoins the loop. Far bays have little shuttles of
// their own.
//
// Nothing here can collide, by construction: the loop is a conveyor of evenly spaced slots moving
// at one speed, a carrier owns a slot, and a side trip is timed (by lengthening its first stop)
// to hand the carrier back to its own slot. tests/scene-fab.test.ts checks the rest.
// Everything is a pure function of time. No DOM and no three.js in here.
import { mod, seg, smooth } from "../kit/math";
import type { XZ } from "../kit/path";
import { makeRoutine, type Routine, type Waypoint } from "../kit/routine";
import { blockBack, blockFront, FAB } from "./layout";

export type Hoist = "deliver" | "collect";

const SPEED = 2.2;
const RADIUS = 1.0;
const L = FAB.lane;
/** Where the loop turns round at each end. */
const NEAR = 2.2;
const FAR = -45.2;
/** The side trips' two rails over the first bay: over the tools' ports, and the way back. */
const PORTS_Z = blockFront(0) + FAB.port.out;
const BACK_Z = PORTS_Z + 1.9;

const stop = (secs: number, act: Hoist) => ({ secs, act });

/** Each route as its corners, closed. Also what the rails are drawn from. */
const LOOP: Waypoint<Hoist>[] = [
  [-L, 0],
  [-L, NEAR],
  [L, NEAR],
  [L, FAR],
  [-L, FAR],
];
const RIGHT_TRIP: Waypoint<Hoist>[] = [
  [-L, 0],
  [-L, NEAR],
  [L, NEAR],
  [L, PORTS_Z],
  [FAB.tool.first, PORTS_Z, stop(11, "deliver")],
  [FAB.tool.first + 2 * FAB.tool.pitch, PORTS_Z, stop(11, "collect")],
  [9.35, PORTS_Z],
  [9.35, BACK_Z],
  [-L, BACK_Z],
];
const LEFT_TRIP: Waypoint<Hoist>[] = [
  [-L, 0],
  [-L, NEAR],
  [L, NEAR],
  [L, BACK_Z],
  [-8.6, BACK_Z],
  [-8.6, PORTS_Z],
  [-(FAB.tool.first + FAB.tool.pitch), PORTS_Z, stop(11, "deliver")],
  [-FAB.tool.first, PORTS_Z, stop(11, "collect")],
  [-L, PORTS_Z],
];

/** A shuttle's oval over bay `j` (between block j-1 and block j) on one side. */
function shuttle(j: number, side: 1 | -1, a: number, b: number): Waypoint<Hoist>[] {
  const zBack = blockBack(j - 1) - FAB.port.out;
  const zFront = blockFront(j) + FAB.port.out;
  const x0 = side * 3.3;
  const x1 = side * (side > 0 ? 9.2 : 13.4);
  const at = (i: number) => side * (FAB.tool.first + i * FAB.tool.pitch);
  return [
    [x0, zBack],
    [at(a), zBack, stop(11, "collect")],
    [x1, zBack],
    [x1, zFront],
    [at(b), zFront, stop(12, "deliver")],
    [x0, zFront],
  ];
}


interface Run {
  routine: Routine<Hoist>;
  /** Added to the carrier's clock so that zero is the moment it passes the shared mark. */
  shift: number;
  /** For each stop: which way the tool is from the port (+1 toward +z). */
  into: number[];
}

/** The moment (in a routine's own cycle) at which it passes closest to a point. */
function whenAt(r: Routine<Hoist>, x: number, z: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let t = 0; t < r.period; t += 0.02) {
    const m = r.at(t);
    const d = (m.x - x) ** 2 + (m.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

const routes: Routine<Hoist>[] = [];

function run(points: Waypoint<Hoist>[], into: number[], fit?: number): Run {
  const routine = makeRoutine(points, { speed: SPEED, ease: 0.8, radius: RADIUS, turn: 0, fit: fit ? { period: fit, stop: 0 } : undefined });
  routes.push(routine);
  return { routine, shift: 0, into };
}

const loopRun = run(LOOP, []);
/** Seconds for one lap of the loop. */
export const LAP = loopRun.routine.period;
const rightRun = run(RIGHT_TRIP, [-1, -1], LAP);
const leftRun = run(LEFT_TRIP, [-1, -1], LAP);
// Every loop route passes this mark, just before the near turn; laps are counted from it.
for (const r of [loopRun, rightRun, leftRun]) r.shift = whenAt(r.routine, -L, 0);

/** Slots on the loop. */
export const SLOTS = 9;

interface Spec {
  runs: Run[];
  /** Which run on each lap, round and round. */
  laps: number[];
  /** Seconds ahead of slot zero. */
  phase: number;
  period: number;
  /** Whether it carries a pod when on a run with no stops. */
  loaded: boolean;
}

const THROUGH = 0;
const RIGHT = 1;
const LEFT = 2;
const onLoop = (slot: number, laps: number[], loaded = true): Spec => ({ runs: [loopRun, rightRun, leftRun], laps, phase: (slot * LAP) / SLOTS, period: LAP, loaded });

function onShuttle(j: number, side: 1 | -1, a: number, b: number, phase: number): Spec {
  const r = run(shuttle(j, side, a, b), [1, -1]);
  return { runs: [r], laps: [0], phase, period: r.routine.period, loaded: false };
}

const SPECS: Spec[] = [
  onLoop(0, [THROUGH, RIGHT, THROUGH, THROUGH]),
  onLoop(1, [THROUGH, THROUGH, THROUGH], false),
  onLoop(2, [THROUGH, THROUGH, LEFT, THROUGH, THROUGH]),
  onLoop(4, [THROUGH, THROUGH, THROUGH, RIGHT]),
  onLoop(5, [THROUGH], true),
  onLoop(6, [LEFT, THROUGH, THROUGH, THROUGH, THROUGH, THROUGH]),
  onLoop(8, [THROUGH, THROUGH], false),
  onShuttle(2, 1, 0, 2, 3),
  onShuttle(3, 1, 2, 1, 17),
  onShuttle(5, 1, 1, 0, 9),
  onShuttle(3, -1, 1, 3, 21),
  onShuttle(4, -1, 4, 2, 5),
  onShuttle(6, -1, 0, 3, 30),
];

export const CARRIERS = SPECS.length;

/** Every rail, as a closed run of points along each route, for the set to draw. */
export function railRuns(): XZ[][] {
  return routes.map((r) => {
    const out: XZ[] = [];
    for (let t = 0; t <= r.period; t += 0.18) {
      const m = r.at(t);
      const last = out[out.length - 1];
      if (!last || Math.hypot(m.x - last[0], m.z - last[1]) > 0.3) out.push([m.x, m.z]);
    }
    out.push(out[0]);
    return out;
  });
}

export interface PodOnPort {
  x: number;
  z: number;
  /** 0 resting on the port, 1 drawn inside the tool (out of sight). */
  inside: number;
  /** Which way the tool is: +1 toward +z. */
  into: number;
}

export interface CarrierState {
  x: number;
  z: number;
  heading: number;
  /** 0 to 1: how far down the gripper is. */
  drop: number;
  /** Whether a pod is in the gripper. */
  loaded: boolean;
  /** Pods of this carrier's that are sitting on tools just now. */
  ports: PodOnPort[];
}

/** Within a stop: the gripper goes down, holds, and comes up; the pod changes hands at GRIP. */
const DOWN = [0.7, 4.0] as const;
const GRIP = 4.5;
const UP = [5.0, 8.3] as const;
/** A delivered pod sits this long before the tool takes it in; a pod to collect is put out this long before. */
const REST = 3;
const SLIDE = 1.4;
const AHEAD = 5;

export function carrierAt(index: number, t: number): CarrierState {
  const spec = SPECS[index];
  const clock = t + spec.phase;
  const lap = Math.floor(clock / spec.period);
  const r = spec.runs[spec.laps[mod(lap, spec.laps.length)]];
  const m = r.routine.at(clock + r.shift);
  const stops = r.routine.stops;
  const period = r.routine.period;
  let loaded = spec.loaded;
  const ports: PodOnPort[] = [];
  if (stops.length) {
    // Loaded or not follows from the last pod handed over, going back round the cycle.
    let latest = -Infinity;
    stops.forEach((s) => {
      const since = mod(m.cycleT - (s.t0 + GRIP), period);
      const when = m.cycleT - since;
      if (when > latest) {
        latest = when;
        loaded = s.act === "collect";
      }
    });
    stops.forEach((s, i) => {
      // Seconds since this stop began, from -AHEAD up to a cycle less that.
      const u = mod(m.cycleT - s.t0 + AHEAD, period) - AHEAD;
      if (s.act === "deliver") {
        if (u >= GRIP && u < GRIP + REST + SLIDE) ports.push({ x: s.x, z: s.z, inside: smooth(seg(u, GRIP + REST, GRIP + REST + SLIDE)), into: r.into[i] });
      } else if (u >= -AHEAD && u < GRIP) {
        ports.push({ x: s.x, z: s.z, inside: 1 - smooth(seg(u, -AHEAD, -AHEAD + SLIDE)), into: r.into[i] });
      }
    });
  }
  const drop = m.act ? smooth(seg(m.actT, DOWN[0], DOWN[1])) * (1 - smooth(seg(m.actT, UP[0], UP[1]))) : 0;
  return { x: m.x, z: m.z, heading: m.heading, drop, loaded, ports };
}
