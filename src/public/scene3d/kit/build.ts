// Building blocks for a set: many small shapes of different colours baked into one piece of
// geometry, so a whole room costs a draw call or two however many boxes it is made of.
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Euler, Matrix4, Quaternion, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Hex = number;

const m4 = new Matrix4();
const quat = new Quaternion();
const euler = new Euler();
const pos = new Vector3();
const scl = new Vector3();
const tint = new Color();

export interface Place {
  /** Centre. */
  at: readonly [number, number, number];
  /** Turn, in radians, about x, y and z. */
  turn?: readonly [number, number, number];
  scale?: readonly [number, number, number];
}

/** Shapes collected under one material. Colours are baked into the vertices. */
export class Batch {
  private parts: BufferGeometry[] = [];

  /** Adds a ready-made shape. The shape is consumed. */
  add(geometry: BufferGeometry, colour: Hex, place: Place, shade = 1): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute("uv");
    euler.set(place.turn?.[0] ?? 0, place.turn?.[1] ?? 0, place.turn?.[2] ?? 0);
    quat.setFromEuler(euler);
    pos.set(place.at[0], place.at[1], place.at[2]);
    scl.set(place.scale?.[0] ?? 1, place.scale?.[1] ?? 1, place.scale?.[2] ?? 1);
    g.applyMatrix4(m4.compose(pos, quat, scl));
    tint.setHex(colour).multiplyScalar(shade);
    const n = g.getAttribute("position").count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colours[i * 3] = tint.r;
      colours[i * 3 + 1] = tint.g;
      colours[i * 3 + 2] = tint.b;
    }
    g.setAttribute("color", new BufferAttribute(colours, 3));
    this.parts.push(g);
    return this;
  }

  /** A box given its centre and size. */
  box(colour: Hex, at: readonly [number, number, number], size: readonly [number, number, number], turn?: readonly [number, number, number], shade = 1): this {
    return this.add(new BoxGeometry(size[0], size[1], size[2]), colour, { at, turn }, shade);
  }

  /** An upright cylinder (or one turned), given its centre, radius and height. */
  rod(colour: Hex, at: readonly [number, number, number], radius: number, height: number, turn?: readonly [number, number, number], sides = 8): this {
    return this.add(new CylinderGeometry(radius, radius, height, sides, 1), colour, { at, turn });
  }

  ball(colour: Hex, at: readonly [number, number, number], radius: number, scale?: readonly [number, number, number], detail = 12): this {
    return this.add(new SphereGeometry(radius, detail, Math.max(6, Math.round(detail * 0.7))), colour, { at, scale });
  }

  /** A capsule standing on its end unless turned: `length` is the straight part. */
  pill(colour: Hex, at: readonly [number, number, number], radius: number, length: number, scale?: readonly [number, number, number], turn?: readonly [number, number, number]): this {
    return this.add(new CapsuleGeometry(radius, length, 3, 10), colour, { at, scale, turn });
  }

  ring(colour: Hex, at: readonly [number, number, number], radius: number, tube: number, turn?: readonly [number, number, number]): this {
    return this.add(new TorusGeometry(radius, tube, 5, 14), colour, { at, turn });
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  /** Everything as one geometry. The batch is emptied. */
  build(): BufferGeometry {
    const merged = this.parts.length ? mergeGeometries(this.parts, false) : new BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) throw new Error("Shapes could not be merged");
    return merged;
  }
}

/** A small picture drawn in code, for a floor or a shadow. */
export function drawn(size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void, repeat = false): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx, size);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = RepeatWrapping;
  return tex;
}
