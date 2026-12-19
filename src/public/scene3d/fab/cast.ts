// Who is in the fab and what each of them does, round and round. Every routine's period is a
// whole number of QUANTUM seconds, each different, so the floor as a whole does not repeat for
// over an hour, while any two people can be checked against each other exactly
// (tests/scene-fab.test.ts walks every pair through their joint cycle to see they never collide).
// No DOM and no three.js in here.
import { makeRoutine, type Routine, type RoutineOptions, type Waypoint } from "../kit/routine";
import type { Act, Carry } from "../kit/person";
import { AMBER_TOOL, BIG, blockFront, FACE, WINDOW, FAB } from "./layout";

export const QUANTUM = 12;

export type Suit = "white" | "blue" | "visitor";

export interface Member {
  name: string;
  routine: Routine<Act>;
  suit: Suit;
  carry: Carry;
  /** Blue-framed glasses over the hood's opening. */
  glasses?: boolean;
  /** Height, as a share of the usual. */
  size: number;
  /** How high the floor they stand on is, when it is not the hall's. */
  floor?: number;
  seed: number;
}

/**
 * A routine whose period is rounded up to a whole number of quanta (at least `quanta` of them),
 * by lengthening one of its stops: the first, unless `stretch` names another.
 */
function rounds(points: ReadonlyArray<Waypoint<Act>>, opts: RoutineOptions, quanta = 0, stretch = 0): Routine<Act> {
  const natural = makeRoutine(points, opts).period;
  const period = Math.max(quanta, Math.ceil((natural + 0.5) / QUANTUM)) * QUANTUM;
  return makeRoutine(points, { ...opts, fit: { period, stop: stretch } });
}

const stay = (secs: number, act: Act, face?: number) => ({ secs, act, face });

/** Where people stand to work at a tool in the first block. */
const AT_TOOL = blockFront(0) + 0.82;
/** Where the crew stands at the big machine. */
const AT_BIG = BIG.z1 + 0.85;
/** The corridor's edges, clear of the walking lanes. */
const SHOULDER = FAB.corridor + 0.3;

const people: Array<Omit<Member, "seed">> = [
  // Up and down the corridor.
  {
    name: "strider",
    suit: "white",
    carry: "tablet",
    size: 1.03,
    routine: rounds(
      [
        [2.15, -24, stay(5, "tablet", FACE.away)],
        [2.15, -39],
        [-2.15, -39],
        [-2.15, -1.2],
        [2.15, -1.2],
      ],
      { speed: 1.42, offset: 31 },
    ),
  },
  {
    name: "second",
    suit: "white",
    carry: "none",
    size: 0.97,
    routine: rounds(
      [
        [-0.85, -31, stay(7, "lookUp", FACE.camera)],
        [0.85, -31],
        [0.85, -9.5],
        [-0.85, -9.5],
      ],
      { speed: 1.2, offset: 6 },
    ),
  },
  {
    name: "third",
    suit: "white",
    carry: "none",
    size: 1.0,
    routine: rounds(
      [
        [-1.5, -27, stay(6, "stand", FACE.right)],
        [1.5, -27],
        [1.5, -4.6],
        [-1.5, -4.6],
      ],
      { speed: 1.32, offset: 17 },
    ),
  },
  // Pushes a cart from one side of the hall to the other and back.
  {
    name: "cart",
    suit: "white",
    carry: "cart",
    size: 1,
    routine: rounds(
      [
        [8.3, -4.4, stay(9, "unload", FACE.right)],
        [8.3, -3.3],
        [-9.4, -3.3],
        [-9.4, -4.4, stay(8, "unload", FACE.left)],
      ],
      { speed: 1.0, radius: 0.5, turn: 0.9, offset: 21.5 },
    ),
  },
  // Two at a tool on the right: one explains, the other listens.
  {
    name: "pointer",
    suit: "white",
    carry: "none",
    size: 1.04,
    routine: rounds(
      [
        [4.0, AT_TOOL, stay(15, "point", FACE.away)],
        [4.72, AT_TOOL, stay(11, "inspect", FACE.away)],
      ],
      { speed: 1.05, offset: 3 },
    ),
  },
  {
    name: "listener",
    suit: "white",
    carry: "tablet",
    size: 0.95,
    routine: rounds(
      [
        [4.4, AT_TOOL + 0.85, stay(19, "listen", FACE.away)],
        [5.55, AT_TOOL + 0.75, stay(9, "tablet", FACE.left)],
      ],
      { speed: 0.9, offset: 1 },
      4,
    ),
  },
  // At an open panel with a toolbox.
  {
    name: "mender",
    suit: "white",
    carry: "none",
    size: 1,
    routine: rounds(
      [
        [8.45, AT_TOOL - 0.1, stay(30, "crouch", FACE.away)],
        [9.55, -4.9, stay(5, "stand", FACE.left)],
      ],
      { speed: 0.95, offset: 20 },
      5,
    ),
  },
  // Stands watching the carriers overhead.
  {
    name: "gazer",
    suit: "white",
    carry: "tablet",
    size: 0.99,
    routine: rounds(
      [
        [-11.3, -5.6, stay(13, "lookUp", FACE.right - 0.3)],
        [-11.9, -8.0, stay(9, "tablet", FACE.away)],
      ],
      { speed: 1.0, offset: 40 },
      6,
    ),
  },
  // On the left: sees to the tool with the amber light, among other things.
  {
    name: "fixer",
    suit: "white",
    carry: "tablet",
    size: 1.02,
    routine: rounds(
      [
        [AMBER_TOOL.x + 0.1, AT_TOOL, stay(14, "inspect", FACE.away)],
        [-8.2, -5.8],
        [-9.6, -8.3, stay(8, "tablet", FACE.away + 0.4)],
        [-8.2, -5.6],
        [-4.5, AT_TOOL, stay(10, "inspect", FACE.away)],
      ],
      { speed: 1.1, offset: 25 },
      7,
      1,
    ),
  },
  // Two who cross paths in the middle of the corridor, stop for a word, and go on.
  {
    name: "left-talker",
    suit: "white",
    carry: "none",
    size: 1.01,
    routine: rounds(
      [
        [-0.4, -7.9, stay(7, "talk", FACE.right)],
        [-0.4, -5.9],
        [-3.3, -5.45, stay(11, "stand", FACE.camera)],
        [-2.9, -6.6],
      ],
      { speed: 1.15, offset: 0 },
      4,
      1,
    ),
  },
  {
    name: "right-talker",
    suit: "white",
    carry: "tablet",
    size: 0.96,
    routine: rounds(
      [
        [0.4, -7.9, stay(7, "listen", FACE.left)],
        [0.4, -9.3],
        [SHOULDER + 0.2, -11.4, stay(12, "tablet", FACE.right)],
        [SHOULDER, -9.9],
      ],
      { speed: 1.15, offset: 0 },
      4,
      1,
    ),
  },
  // Slightly lost: tries one bay, then another, then checks the tablet again.
  {
    name: "nithin",
    suit: "white",
    carry: "tablet",
    glasses: true,
    size: 0.93,
    routine: rounds(
      [
        [SHOULDER + 0.05, -17.6, stay(11, "lost", FACE.right)],
        [SHOULDER, -23.2],
        [SHOULDER + 0.25, -24.2, stay(10, "lost", FACE.right)],
        [SHOULDER, -22.8],
        [SHOULDER, -13.8, stay(8, "lost", FACE.camera)],
      ],
      { speed: 0.95, offset: 50 },
      6,
    ),
  },
  // The crew at the big machine, in blue.
  {
    name: "crew-panel",
    suit: "blue",
    carry: "none",
    size: 1.02,
    routine: rounds(
      [
        [-9.2, AT_BIG - 0.1, stay(34, "crouch", FACE.away)],
        [-10.2, AT_BIG + 1.0, stay(6, "stand", FACE.right)],
      ],
      { speed: 0.9, offset: 12 },
      5,
    ),
  },
  {
    name: "crew-lead",
    suit: "blue",
    carry: "tablet",
    size: 1.05,
    routine: rounds(
      [
        [-11.3, AT_BIG + 0.1, stay(16, "tablet", FACE.away)],
        [-12.6, AT_BIG, stay(9, "point", FACE.away)],
      ],
      { speed: 0.9, offset: 5 },
      3,
    ),
  },
  {
    name: "crew-walker",
    suit: "blue",
    carry: "none",
    size: 0.98,
    routine: rounds(
      [
        [-6.3, AT_BIG, stay(12, "inspect", FACE.away)],
        [-7.6, AT_BIG + 0.2, stay(9, "inspect", FACE.away)],
      ],
      { speed: 1.0, offset: 9 },
      4,
    ),
  },
  // Behind the glass: an older man in a suit, watching.
  {
    name: "visitor",
    suit: "visitor",
    carry: "none",
    size: 1.02,
    floor: WINDOW.floor,
    routine: rounds(
      [
        [FAB.right + 0.62, (WINDOW.z0 + WINDOW.z1) / 2 + 0.5, stay(40, "watch", FACE.left)],
        [FAB.right + 0.62, (WINDOW.z0 + WINDOW.z1) / 2 - 0.9, stay(26, "watch", FACE.left + 0.25)],
      ],
      { speed: 0.55, ease: 0.6, offset: 0 },
      7,
    ),
  },
];

export const CAST: readonly Member[] = people.map((p, i) => ({ ...p, seed: i * 7.31 + 1.7 }));

/** The cart goes this far ahead of whoever pushes it. */
export const CART_AHEAD = 0.72;

/**
 * Whether the amber light has been seen to: it goes green a few seconds after the fixer reaches
 * that tool and stays green for a while after they leave. `t` is on people's clocks.
 */
export function amberSeenTo(t: number): boolean {
  const fixer = CAST.find((m) => m.name === "fixer")!.routine;
  // The fixer's cycle starts as they arrive at that tool.
  const u = fixer.at(t).cycleT;
  return u > 4 && u < fixer.stops[0].secs + 18;
}
