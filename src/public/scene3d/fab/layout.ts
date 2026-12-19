// The fab's floor plan, in metres. x runs left to right as the camera sees it, y is up, and z
// comes toward the camera, so the corridor runs away from it along -z.
// A central corridor; on each side, blocks of tools standing back to back with aisles (bays)
// between them. The left side is the lithography area, lit yellow. One block there is a single
// very large machine. No DOM and no three.js in here.

export const FAB = {
  /** Half the corridor's width. */
  corridor: 2.6,
  /** The walls. */
  near: 8.4,
  far: -47,
  left: -14.4,
  right: 10.2,
  ceiling: 6.4,
  /** Height of the ceiling rails' underside; carriers hang from it. */
  rail: 5.0,
  /** The two rail lanes down the corridor: out along +x, back along -x. */
  lane: 1.1,
  tool: { w: 1.8, h: 2.0, d: 1.2, pitch: 2.0, first: 4.4 },
  /** Front face of the first block, the distance from one block to the next, and how many. */
  firstFront: -6.8,
  blockPitch: 6.4,
  blocks: 7,
  /** Space between the two rows of a block. */
  chase: 0.4,
  /** Where a pod rests on a tool: how far out from its front, and how high. */
  port: { out: 0.33, y: 0.98 },
} as const;

/** The big machine: the block behind the first one on the left. */
export const BIG = { x0: -13.7, x1: -5.0, z0: -16.0, z1: -13.2, h: 3.25 } as const;

/** The visitors' gallery: a window high in the right wall, at the end of the third bay, with its own raised floor. */
export const WINDOW = { z0: -19.9, z1: -15.7, y0: 2.55, y1: 4.35, depth: 2.2, floor: 1.5 } as const;

export const blockFront = (j: number): number => FAB.firstFront - FAB.blockPitch * j;
export const blockBack = (j: number): number => blockFront(j) - 2 * FAB.tool.d - FAB.chase;

export interface Tool {
  /** Centre of its footprint. */
  x: number;
  z: number;
  /** 1 faces the camera (+z), -1 faces away. */
  face: 1 | -1;
  side: "left" | "right";
  block: number;
  /** Where a pod rests on it. */
  portZ: number;
}

function buildTools(): Tool[] {
  const out: Tool[] = [];
  const { tool } = FAB;
  for (let j = 0; j < FAB.blocks; j++) {
    for (const side of ["left", "right"] as const) {
      if (side === "left" && j === 1) continue; // the big machine stands here
      // The first block on the left is short, so the big machine behind it can be seen.
      const count = side === "right" ? 3 : j === 0 ? 2 : 5;
      for (let i = 0; i < count; i++) {
        const x = (tool.first + i * tool.pitch) * (side === "left" ? -1 : 1);
        const front = blockFront(j);
        out.push({ x, z: front - tool.d / 2, face: 1, side, block: j, portZ: front + FAB.port.out });
        const back = blockBack(j);
        out.push({ x, z: back + tool.d / 2, face: -1, side, block: j, portZ: back - FAB.port.out });
      }
    }
  }
  return out;
}

export const TOOLS: readonly Tool[] = buildTools();

/** The tool whose light blinks amber until someone sees to it: second on the left, front row. */
export const AMBER_TOOL = TOOLS.find((t) => t.side === "left" && t.block === 0 && t.face === 1 && t.x < -6)!;

/** Compass headings: which way a person faces. */
export const FACE = { away: Math.PI, camera: 0, right: Math.PI / 2, left: -Math.PI / 2 } as const;
