// Draws the little people: a figure made of a few rounded shapes, jointed at the hips, knees,
// shoulders, elbows and neck, and posed from the numbers in person.ts. Each kind of figure (a
// "look") bakes its colours into its geometry, so every person shares one material.
import { BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, type Texture } from "three";
import { Batch, drawn, type Hex } from "./build";
import { BODY, hipHeight, type PersonPose } from "./person";

export interface Look {
  /** Overalls (or jacket), and trousers when they differ. */
  suit: Hex;
  legs?: Hex;
  /** A hood covers the head, leaving the eyes; without one the head is bare. */
  hood: boolean;
  mask?: Hex;
  skin: Hex;
  hair?: Hex;
  /** Glasses' frames. */
  glasses?: Hex;
  gloves: Hex;
  boots: Hex;
  /** A shirt front showing at the collar. */
  shirt?: Hex;
  /** A band round the upper arm. */
  band?: Hex;
}

interface Parts {
  torso: BufferGeometry;
  head: BufferGeometry;
  upperArm: BufferGeometry;
  foreArm: BufferGeometry;
  thigh: BufferGeometry;
  shin: BufferGeometry;
}

const DARK = 0x1c1f26;

function buildParts(look: Look): Parts {
  const legs = look.legs ?? look.suit;
  const torso = new Batch()
    .pill(look.suit, [0, 0.27, 0], 0.185, 0.24, [1, 1, 0.84])
    .ball(legs, [0, 0.03, 0], 0.175, [1.04, 0.72, 0.86]);
  if (look.shirt !== undefined) torso.ball(look.shirt, [0, 0.4, 0.105], 0.07, [0.8, 1.25, 0.5]);
  const r = BODY.head;
  const head = new Batch();
  if (look.hood) {
    head.ball(look.suit, [0, 0, 0], r, undefined, 18);
    head.ball(look.skin, [0, 0.03, 0.118], r, [0.76, 0.36, 0.52], 14);
    if (look.mask !== undefined) head.ball(look.mask, [0, -0.07, 0.112], r, [0.6, 0.4, 0.52], 12);
    // The hood's skirt over the shoulders.
    head.ball(look.suit, [0, -0.17, -0.01], 0.17, [1.1, 0.5, 0.95], 12);
  } else {
    head.ball(look.skin, [0, 0, 0], r * 0.95, undefined, 18);
    if (look.hair !== undefined) head.ball(look.hair, [0, 0.045, -0.03], r, [1.0, 0.82, 0.98], 16);
    head.ball(look.skin, [0, -0.2, 0], 0.07, [1, 0.8, 1], 8);
  }
  const eyeZ = look.hood ? 0.222 : 0.196;
  head.ball(DARK, [-0.068, 0.035, eyeZ], 0.024, undefined, 8).ball(DARK, [0.068, 0.035, eyeZ], 0.024, undefined, 8);
  if (look.glasses !== undefined) {
    const z = eyeZ + 0.014;
    head.ring(look.glasses, [-0.068, 0.035, z], 0.046, 0.011).ring(look.glasses, [0.068, 0.035, z], 0.046, 0.011).box(look.glasses, [0, 0.04, z], [0.05, 0.014, 0.014]);
  }
  const upperArm = new Batch().pill(look.suit, [0, -BODY.upperArm / 2, 0], 0.064, BODY.upperArm - 0.05).ball(look.suit, [0, 0, 0], 0.075);
  if (look.band !== undefined) upperArm.rod(look.band, [0, -BODY.upperArm * 0.55, 0], 0.068, 0.05, undefined, 10);
  const foreArm = new Batch().pill(look.suit, [0, -BODY.foreArm / 2, 0], 0.056, BODY.foreArm - 0.04).ball(look.gloves, [0, -BODY.foreArm - 0.02, 0], 0.062, undefined, 8).build();
  const thigh = new Batch().pill(legs, [0, -BODY.thigh / 2, 0], 0.088, BODY.thigh - 0.06).build();
  const shin = new Batch()
    .pill(legs, [0, -BODY.shin / 2, 0], 0.076, BODY.shin - 0.08)
    .add(new Batch().ball(look.boots, [0, 0, 0], 0.085, [0.95, 0.62, 1.55], 10).build(), look.boots, { at: [0, -BODY.shin + 0.005, 0.05] })
    .build();
  return { torso: torso.build(), head: head.build(), upperArm: upperArm.build(), foreArm, thigh, shin };
}

/** Shared by every figure in a scene; `dispose` frees it all. */
export class PersonKit {
  private readonly materials: MeshLambertMaterial[] = [];
  private readonly looks = new Map<Look, Parts>();
  private readonly shadowTex: Texture = drawn(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(0,0,0,0.6)");
    g.addColorStop(0.55, "rgba(0,0,0,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  readonly shadowMaterial = new MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, color: 0x000000 });
  readonly shadowGeometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  /** A material of a figure's own, so that it can take on the colour of the light it stands in. */
  material(): MeshLambertMaterial {
    const m = new MeshLambertMaterial({ vertexColors: true });
    this.materials.push(m);
    return m;
  }

  parts(look: Look): Parts {
    let p = this.looks.get(look);
    if (!p) {
      p = buildParts(look);
      this.looks.set(look, p);
    }
    return p;
  }

  dispose(): void {
    for (const p of this.looks.values()) for (const g of Object.values(p)) (g as BufferGeometry).dispose();
    for (const m of this.materials) m.dispose();
    this.shadowMaterial.dispose();
    this.shadowGeometry.dispose();
    this.shadowTex.dispose();
  }
}

interface Limb {
  upper: Group;
  lower: Group;
}

export class PersonFigure {
  readonly root = new Group();
  private readonly hips = new Group();
  private readonly torso = new Group();
  private readonly head = new Group();
  private readonly armL: Limb;
  private readonly armR: Limb;
  private readonly legL: Limb;
  private readonly legR: Limb;
  /** Where something carried in the left hand goes. */
  readonly leftHand = new Group();
  private readonly material: MeshLambertMaterial;

  constructor(kit: PersonKit, look: Look, size = 1) {
    const parts = kit.parts(look);
    this.material = kit.material();
    const mesh = (g: BufferGeometry) => new Mesh(g, this.material);
    this.root.scale.setScalar(size);
    this.root.add(this.hips);
    this.hips.add(this.torso);
    this.torso.add(mesh(parts.torso));
    this.head.position.y = BODY.headY;
    this.head.rotation.order = "YXZ";
    this.head.add(mesh(parts.head));
    this.torso.add(this.head);

    const limb = (parent: Group, x: number, y: number, upper: BufferGeometry, lower: BufferGeometry, length: number): Limb => {
      const a = new Group();
      a.position.set(x, y, 0);
      a.rotation.order = "XYZ";
      a.add(mesh(upper));
      const b = new Group();
      b.position.y = -length;
      b.add(mesh(lower));
      a.add(b);
      parent.add(a);
      return { upper: a, lower: b };
    };
    this.armL = limb(this.torso, -BODY.shoulderX, BODY.shoulderY, parts.upperArm, parts.foreArm, BODY.upperArm);
    this.armR = limb(this.torso, BODY.shoulderX, BODY.shoulderY, parts.upperArm, parts.foreArm, BODY.upperArm);
    this.legL = limb(this.hips, -BODY.hipX, 0, parts.thigh, parts.shin, BODY.thigh);
    this.legR = limb(this.hips, BODY.hipX, 0, parts.thigh, parts.shin, BODY.thigh);
    this.leftHand.position.y = -BODY.foreArm;
    this.armL.lower.add(this.leftHand);

    const shadow = new Mesh(kit.shadowGeometry, kit.shadowMaterial);
    shadow.scale.set(0.85, 1, 0.85);
    shadow.position.y = 0.012;
    shadow.renderOrder = 1;
    this.root.add(shadow);
  }

  /** The colour of the light the figure stands in; white leaves its own colours as they are. */
  light(colour: Color): void {
    this.material.color.copy(colour);
  }

  /** Poses the figure; `floor` is the height of what it stands on. */
  set(p: PersonPose, floor = 0): void {
    this.root.position.set(p.x, floor, p.z);
    this.root.rotation.y = p.yaw;
    this.hips.position.y = hipHeight(p);
    this.torso.rotation.set(p.lean, p.twist, 0);
    this.head.rotation.set(-p.headPitch, p.headYaw, p.headTilt);
    this.armL.upper.rotation.set(-p.l.pitch, 0, -p.l.roll);
    this.armL.lower.rotation.x = -p.l.elbow;
    this.armR.upper.rotation.set(-p.r.pitch, 0, p.r.roll);
    this.armR.lower.rotation.x = -p.r.elbow;
    this.legL.upper.rotation.x = -p.lHip;
    this.legL.lower.rotation.x = p.lKnee;
    this.legR.upper.rotation.x = -p.rHip;
    this.legR.lower.rotation.x = p.rKnee;
  }
}
