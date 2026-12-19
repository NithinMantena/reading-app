// The fab itself: floor, walls, ceiling, rows of tools, the big machine, the ceiling rails and the
// visitors' window. All of it is baked into a few pieces of geometry: one lit by the room's
// lights, one that glows on its own (lamps, screens), plus the floor and the glass.
import { Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, type BufferGeometry, type Material, type Texture } from "three";
import { Batch, drawn, type Hex } from "../kit/build";
import { rng } from "../kit/math";
import { railRuns } from "./carriers";
import { AMBER_TOOL, BIG, blockBack, blockFront, FAB, TOOLS, WINDOW, type Tool } from "./layout";

export const PALETTE = {
  fog: 0x10141c,
  floor: 0x9aa3b0,
  wall: 0x3a4250,
  wallDark: 0x2a303b,
  ceiling: 0x1d222b,
  tool: [0xe6e9ee, 0xdadfe6, 0xcfd6df, 0xe9e6df] as Hex[],
  plinth: 0x69717e,
  panel: 0x1b212c,
  shelf: 0xa7afba,
  rail: 0x4d5562,
  white: 0xeaf2ff,
  amber: 0xffc152,
  teal: 0x49dccb,
  screen: [0x6fe3d6, 0x8fc4ff, 0xbfe9ff, 0x7fe0a0] as Hex[],
  green: 0x4be38f,
  lampOff: 0x3d3324,
  violet: 0x8f6dff,
  blue: 0x4a82d8,
  pod: 0xf0a043,
  podDark: 0x3a3028,
} as const;

/** Everything on the lithography side is seen under yellow light. */
const YELLOW: readonly [number, number, number] = [1.0, 0.88, 0.6];
const inYellow = (x: number): boolean => x < -FAB.corridor - 0.3;

function warm(colour: Hex, x: number): Hex {
  if (!inYellow(x)) return colour;
  const r = ((colour >> 16) & 255) * YELLOW[0];
  const g = ((colour >> 8) & 255) * YELLOW[1];
  const b = (colour & 255) * YELLOW[2];
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

function addTool(lit: Batch, glow: Batch, t: Tool, rand: () => number): void {
  const { w, h, d } = FAB.tool;
  const f = t.face;
  const front = t.z + (f * d) / 2;
  const far = t.block >= 3;
  const body = PALETTE.tool[Math.floor(rand() * PALETTE.tool.length)];
  const c = (hex: Hex) => warm(hex, t.x);
  lit.box(c(body), [t.x, h / 2 + 0.06, t.z], [w, h - 0.12, d]);
  lit.box(c(PALETTE.plinth), [t.x, 0.09, t.z], [w + 0.04, 0.18, d + 0.04]);
  // The opening a pod goes into and the shelf it rests on; a dark trim along the top.
  lit.box(c(PALETTE.panel), [t.x, 1.2, front + f * 0.012], [0.6, 0.46, 0.03]);
  lit.box(c(PALETTE.shelf), [t.x, FAB.port.y - 0.04, front + f * 0.27], [0.66, 0.07, 0.54]);
  lit.box(c(0x596170), [t.x, h - 0.16, front + f * 0.012], [w - 0.16, 0.07, 0.03]);
  if (!far) {
    lit.box(c(0xb4bbc5), [t.x - 0.9 + 0.012, h / 2, front + f * 0.006], [0.02, h - 0.3, 0.02]);
    lit.box(c(0xb4bbc5), [t.x - 0.52, h / 2 + 0.3, front + f * 0.006], [0.02, h - 0.9, 0.02]);
    lit.box(c(0xb4bbc5), [t.x, 0.72, front + f * 0.006], [w - 0.1, 0.02, 0.02]);
  }
  // The operator's screen.
  const screen = PALETTE.screen[Math.floor(rand() * PALETTE.screen.length)];
  lit.box(c(0x596170), [t.x + 0.56, 1.5, front + f * 0.03], [0.44, 0.33, 0.06]);
  glow.box(screen, [t.x + 0.56, 1.5, front + f * 0.065], [0.38, 0.27, 0.01], undefined, 0.7 + 0.3 * rand());
  // The signal tower: three lamps on a pole, the bottom one lit green.
  const tx = t.x + 0.74;
  const tz = t.z + f * 0.4;
  lit.rod(c(PALETTE.plinth), [tx, h + 0.1, tz], 0.018, 0.2, undefined, 6);
  lit.rod(c(0x5a2c2c), [tx, h + 0.42, tz], 0.045, 0.09, undefined, 8);
  lit.rod(c(PALETTE.lampOff), [tx, h + 0.32, tz], 0.045, 0.09, undefined, 8);
  if (t !== AMBER_TOOL) glow.rod(PALETTE.green, [tx, h + 0.22, tz], 0.045, 0.09, undefined, 8);
  // Something on top: a unit, a duct up to the ceiling, or nothing.
  const top = rand();
  if (top < 0.45) lit.box(c(PALETTE.tool[2]), [t.x - 0.15, h + 0.17, t.z], [1.1, 0.34, 0.7]);
  if (t.block > 0 && top > 0.36 && top < 0.56) lit.rod(c(0xb7bec8), [t.x + (rand() - 0.5) * 0.8, (h + FAB.ceiling) / 2, t.z - f * 0.2], 0.09, FAB.ceiling - h, undefined, 10);
}

function addBigMachine(lit: Batch): void {
  const c = (hex: Hex) => warm(hex, BIG.x0);
  const cx = (BIG.x0 + BIG.x1) / 2;
  const cz = (BIG.z0 + BIG.z1) / 2;
  const w = BIG.x1 - BIG.x0;
  const d = BIG.z1 - BIG.z0;
  const front = BIG.z1;
  lit.box(c(0xe9ecf0), [cx, 1.6, cz], [w, 2.9, d]);
  lit.box(c(PALETTE.plinth), [cx, 0.09, cz], [w + 0.06, 0.18, d + 0.06]);
  // A taller part over the middle, and a lower one at the corridor end where wafers go in.
  lit.box(c(0xdfe3e9), [cx - 0.7, BIG.h - 0.12, cz], [5.4, 0.36, d - 0.5]);
  lit.box(c(0xdde2e8), [BIG.x1 + 0.62, 1.12, cz], [1.2, 2.06, d - 0.5]);
  lit.box(c(PALETTE.plinth), [BIG.x1 + 0.62, 0.09, cz], [1.24, 0.18, d - 0.46]);
  lit.box(c(PALETTE.panel), [BIG.x1 + 0.62, 1.25, front - 0.25 + 0.012], [0.62, 0.5, 0.03]);
  // Panel seams, a blue band along the top, doors and their handles.
  for (let x = BIG.x0 + 1.45; x < BIG.x1 - 0.2; x += 1.45) lit.box(c(0x9aa2ae), [x, 1.6, front + 0.008], [0.025, 2.86, 0.02]);
  lit.box(c(PALETTE.blue), [cx, 2.72, front + 0.012], [w, 0.14, 0.03]);
  lit.box(c(PALETTE.panel), [cx - 2.9, 1.2, front + 0.012], [1.2, 1.5, 0.03]);
  lit.box(c(0x9aa2ae), [cx - 2.9, 1.2, front + 0.04], [0.03, 0.6, 0.03]);
  lit.box(c(PALETTE.panel), [cx + 2.5, 2.0, front + 0.012], [1.0, 0.5, 0.03]);
  // Fat pipes up to the ceiling.
  for (const [x, z, r] of [
    [cx - 2.2, cz - 0.4, 0.24],
    [cx + 1.1, cz + 0.3, 0.2],
    [cx + 2.9, cz - 0.6, 0.16],
  ] as const)
    lit.rod(c(0x9097a2), [x, (BIG.h + FAB.ceiling) / 2, z], r, FAB.ceiling - BIG.h, undefined, 12);
}

export interface FabSet {
  group: Group;
  /** The strip of light on the big machine's front, for the scene to pulse. */
  beam: MeshBasicMaterial;
  /** The one signal lamp that changes. */
  lamp: MeshBasicMaterial;
  dispose(): void;
}

export function buildSet(): FabSet {
  const lit = new Batch();
  const glow = new Batch();
  const rand = rng(20261219);
  const { left, right, near, far, ceiling, corridor } = FAB;
  const depth = near - far;
  const midZ = (near + far) / 2;

  // Walls: the far one with a lit doorway, the left one, and the right one around the window.
  lit.box(PALETTE.wall, [(left + right) / 2, ceiling / 2, far - 0.1], [right - left, ceiling, 0.2]);
  lit.box(PALETTE.wallDark, [0, 1.3, far + 0.02], [3.4, 2.6, 0.06]);
  glow.box(PALETTE.white, [0, 2.75, far + 0.06], [3.4, 0.1, 0.04], undefined, 0.8);
  lit.box(warm(PALETTE.wall, left), [left - 0.1, ceiling / 2, midZ], [0.2, ceiling, depth]);
  const rw = right + 0.1;
  lit.box(PALETTE.wall, [rw, ceiling / 2, (WINDOW.z1 + near) / 2], [0.2, ceiling, near - WINDOW.z1]);
  lit.box(PALETTE.wall, [rw, ceiling / 2, (far + WINDOW.z0) / 2], [0.2, ceiling, WINDOW.z0 - far]);
  const wz = (WINDOW.z0 + WINDOW.z1) / 2;
  const ww = WINDOW.z1 - WINDOW.z0;
  lit.box(PALETTE.wall, [rw, WINDOW.y0 / 2, wz], [0.2, WINDOW.y0, ww]);
  lit.box(PALETTE.wall, [rw, (WINDOW.y1 + ceiling) / 2, wz], [0.2, ceiling - WINDOW.y1, ww]);
  // The window's frame, and the dim room behind it.
  for (const y of [WINDOW.y0, WINDOW.y1]) lit.box(0x8d95a1, [right - 0.01, y, wz], [0.06, 0.07, ww + 0.1]);
  for (const z of [WINDOW.z0, wz, WINDOW.z1]) lit.box(0x8d95a1, [right - 0.01, (WINDOW.y0 + WINDOW.y1) / 2, z], [0.06, WINDOW.y1 - WINDOW.y0, 0.07]);
  const roomX = right + 0.2 + WINDOW.depth;
  const roomMid = right + 0.2 + WINDOW.depth / 2;
  const roomH = WINDOW.y1 + 0.35 - WINDOW.floor;
  glow.box(0x4d4135, [roomX, WINDOW.floor + roomH / 2, wz], [0.1, roomH, ww + 1.2]);
  glow.box(0x3a322a, [roomMid, WINDOW.floor + roomH, wz], [WINDOW.depth, 0.1, ww + 1.2]);
  glow.box(0x2c2620, [roomMid, WINDOW.floor - 0.05, wz], [WINDOW.depth, 0.1, ww + 1.2]);
  glow.box(0xffd9a0, [roomMid, WINDOW.floor + roomH - 0.07, wz], [0.2, 0.04, ww * 0.7], undefined, 0.75);
  for (const z of [WINDOW.z0 - 0.6, WINDOW.z1 + 0.6]) glow.box(0x40372e, [roomMid, WINDOW.floor + roomH / 2, z], [WINDOW.depth, roomH, 0.1]);

  // Along the left wall: pipe runs and a row of gas cabinets, each with a small lamp.
  for (const [y, r, hex] of [
    [3.9, 0.09, 0x9aa2ae],
    [4.2, 0.06, 0xc9a23f],
    [3.62, 0.05, 0x4a82d8],
  ] as const)
    lit.rod(warm(hex, left), [left + 0.2, y, midZ], r, depth, [Math.PI / 2, 0, 0], 8);
  for (let z = near - 3; z > far + 3; z -= 2.6) {
    lit.box(warm(0xcfd6df, left), [left + 0.35, 1.05, z], [0.6, 2.1, 1.5]);
    lit.box(warm(PALETTE.panel, left), [left + 0.66, 1.45, z], [0.02, 0.7, 0.9]);
    glow.box(PALETTE.green, [left + 0.67, 1.95, z + 0.5], [0.01, 0.05, 0.12]);
  }

  // Ceiling, with lamps: cool white over the corridor and the right, yellow over the left.
  lit.box(PALETTE.ceiling, [(left + right) / 2, ceiling + 0.1, midZ], [right - left, 0.2, depth]);
  for (let z = near - 2; z > far + 1; z -= 3.2) {
    for (const x of [-2.25, 2.25]) glow.box(PALETTE.white, [x, ceiling - 0.03, z], [0.22, 0.05, 2.1]);
  }
  for (let j = 0; j <= FAB.blocks; j++) {
    const z = j === 0 ? blockFront(0) + 2.2 : (blockBack(j - 1) + blockFront(Math.min(j, FAB.blocks - 1))) / 2;
    if (j === FAB.blocks) break;
    for (let x = 4.6; x < right - 0.8; x += 3.0) glow.box(PALETTE.white, [x, ceiling - 0.03, z], [2.2, 0.05, 0.22]);
    for (let x = -4.6; x > left + 0.8; x -= 3.0) glow.box(PALETTE.amber, [x, ceiling - 0.03, z], [2.2, 0.05, 0.22]);
  }
  // Big silver ducts running the length of the hall.
  for (const x of [-3.3, 3.3]) lit.rod(warm(0x7c8490, x), [x, ceiling - 0.42, midZ], 0.3, depth, [Math.PI / 2, 0, 0], 12);

  // Tools, and the dark cover over the gap between the two rows of a block.
  for (const t of TOOLS) addTool(lit, glow, t, rand);
  for (let j = 0; j < FAB.blocks; j++) {
    const z = (blockFront(j) - FAB.tool.d + blockBack(j) + FAB.tool.d) / 2;
    const { first, pitch, w } = FAB.tool;
    lit.box(0x2a303b, [first + pitch, 1.86, z], [2 * pitch + w, 0.1, FAB.chase + 0.02]);
    if (j === 1) continue;
    const count = j === 0 ? 2 : 5;
    const span = (count - 1) * pitch + w;
    lit.box(warm(0x2a303b, left), [-(first + ((count - 1) * pitch) / 2), 1.86, z], [span, 0.1, FAB.chase + 0.02]);
  }
  addBigMachine(lit);

  // Rails, hung from the ceiling.
  const railY = FAB.rail + 0.07;
  for (const run of railRuns()) {
    let since = 0;
    for (let i = 1; i < run.length; i++) {
      const [ax, az] = run[i - 1];
      const [bx, bz] = run[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const turn = Math.atan2(bx - ax, bz - az);
      lit.box(PALETTE.rail, [(ax + bx) / 2, railY, (az + bz) / 2], [0.16, 0.14, len + 0.03], [0, turn, 0]);
      since += len;
      if (since > 4.2) {
        since = 0;
        lit.box(PALETTE.rail, [bx, (railY + ceiling) / 2, bz], [0.04, ceiling - railY, 0.04]);
      }
    }
  }

  // A toolbox by the open panel, and lines along the corridor's edges.
  lit.box(0xc0392b, [9.05, 0.16, blockFront(0) + 0.55], [0.5, 0.3, 0.26]);
  lit.box(0x30343c, [9.05, 0.34, blockFront(0) + 0.55], [0.3, 0.04, 0.04]);
  for (const x of [-corridor, corridor]) lit.box(warm(0xd8dee6, x - 0.5), [x, 0.006, midZ], [0.07, 0.01, depth]);

  const litGeometry = lit.build();
  const glowGeometry = glow.build();
  const litMaterial = new MeshLambertMaterial({ vertexColors: true });
  const glowMaterial = new MeshBasicMaterial({ vertexColors: true });
  const group = new Group();
  group.add(new Mesh(litGeometry, litMaterial), new Mesh(glowGeometry, glowMaterial));

  // The floor: raised tiles with a fine grid. The lithography side is a separate, yellow piece.
  const tiles: Texture = drawn(
    128,
    (ctx, s) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "rgba(20,26,36,0.16)";
      for (let y = 8; y < s; y += 16) for (let x = 8; x < s; x += 16) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      ctx.strokeStyle = "rgba(20,26,36,0.5)";
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, s, s);
    },
    true,
  );
  tiles.anisotropy = 8;
  const disposables: Array<BufferGeometry | Material | Texture> = [litGeometry, glowGeometry, litMaterial, glowMaterial, tiles];
  const floor = (x0: number, x1: number, colour: Hex) => {
    const g = new PlaneGeometry(x1 - x0, depth).rotateX(-Math.PI / 2);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / 1.2, (uv.getY(i) * depth) / 1.2);
    const m = new MeshLambertMaterial({ map: tiles, color: colour });
    const mesh = new Mesh(g, m);
    mesh.position.set((x0 + x1) / 2, 0, midZ);
    group.add(mesh);
    disposables.push(g, m);
  };
  floor(left, -corridor, warm(PALETTE.floor, left));
  floor(-corridor, right, PALETTE.floor);
  // The visitors' room has a floor too, and glass in the window.
  const glassGeometry = new PlaneGeometry(ww, WINDOW.y1 - WINDOW.y0).rotateY(-Math.PI / 2);
  const glassMaterial = new MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.1, depthWrite: false });
  const glass = new Mesh(glassGeometry, glassMaterial);
  glass.position.set(right - 0.03, (WINDOW.y0 + WINDOW.y1) / 2, wz);
  glass.renderOrder = 2;
  group.add(glass);
  disposables.push(glassGeometry, glassMaterial);

  // The two things that change: the big machine's strip of light, and one signal lamp.
  const beam = new MeshBasicMaterial({ color: PALETTE.violet });
  const beamGeometry = new Batch().box(0xffffff, [(BIG.x0 + BIG.x1) / 2 + 0.3, 1.78, BIG.z1 + 0.02], [2.3, 0.2, 0.02]).build();
  const beamMesh = new Mesh(beamGeometry, beam);
  const lamp = new MeshBasicMaterial({ color: PALETTE.amber });
  const lampGeometry = new Batch().rod(0xffffff, [AMBER_TOOL.x + 0.74, FAB.tool.h + 0.32, AMBER_TOOL.z + AMBER_TOOL.face * 0.4], 0.047, 0.09, undefined, 8).build();
  group.add(beamMesh, new Mesh(lampGeometry, lamp));
  beam.vertexColors = false;
  disposables.push(beam, beamGeometry, lamp, lampGeometry);

  return {
    group,
    beam,
    lamp,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
