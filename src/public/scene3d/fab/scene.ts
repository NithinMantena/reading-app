// The Chip War scene: a chip factory seen from a camera high on the wall at one end of its main
// corridor. Robot carriers run along the ceiling; engineers in cleanroom suits go about their
// work. Everything is placed from the scene's time alone, so any moment can be drawn by itself.
//
// Things a patient viewer may notice, none of them pointed out: the very large machine in the
// yellow bay with its own crew in blue; an older man in a suit watching from behind a window; a
// slight tremor every few minutes that makes everyone look up; one engineer with blue glasses who
// does not seem to know where he is going; and a signal lamp that blinks amber until someone
// comes to see to it.
import { Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PointLight, Scene, Vector3, type BufferGeometry } from "three";
import { Batch } from "../kit/build";
import { clamp, drift, smooth } from "../kit/math";
import { personPose } from "../kit/person";
import { PersonFigure, PersonKit, type Look } from "../kit/personMesh";
import type { Show } from "../kit/stage";
import { tremorAt, type TremorPlan } from "../kit/tremor";
import { carrierAt, CARRIERS } from "./carriers";
import { amberSeenTo, CART_AHEAD, CAST, type Suit } from "./cast";
import { FAB } from "./layout";
import { buildSet, PALETTE } from "./set";

/** The first tremor comes a little over a minute in; after that, every few minutes. */
export const TREMOR: TremorPlan = { first: 71, every: 197, pause: 3.4 };

/** Scene time at the first frame: the hall is already busy. */
export const START_AT = 20;

const SKIN = [0xc98d62, 0xe0ac86, 0x9d6a45, 0xd29b72] as const;
const suitLook = (skin: number, extra: Partial<Look> = {}): Look => ({ suit: 0xf3f5f8, hood: true, mask: 0xcfe0ec, skin, gloves: 0xa9c9ea, boots: 0xd3d9e0, ...extra });
const WHITE: Look[] = SKIN.map((s) => suitLook(s));
const BLUE: Look[] = SKIN.slice(0, 2).map((s) => suitLook(s, { suit: 0x9fc4ee, mask: 0xdfeaf4, gloves: 0xf1f4f7, boots: 0x8fb2dc }));
const NITHIN: Look = suitLook(0xb9794f, { glasses: 0x2f49c7 });
const VISITOR: Look = { suit: 0x232a3a, legs: 0x1c2230, hood: false, skin: 0xe3b48f, hair: 0xe8e8e6, glasses: 0x30343c, gloves: 0xe3b48f, boots: 0x15181d, shirt: 0xf2f2f0 };

function lookFor(suit: Suit, glasses: boolean | undefined, n: number): Look {
  if (suit === "visitor") return VISITOR;
  if (glasses) return NITHIN;
  return suit === "blue" ? BLUE[n % BLUE.length] : WHITE[n % WHITE.length];
}

/** How far a carrier's gripper comes down to reach a tool. */
const BODY_H = 0.34;
const POD_H = 0.34;
const HANG = FAB.rail - BODY_H - 0.12;
const REACH = HANG - POD_H / 2 - (FAB.port.y + POD_H / 2);

function carrierGeometry(): { body: BufferGeometry; lights: BufferGeometry; grip: BufferGeometry; belts: BufferGeometry; pod: BufferGeometry } {
  const body = new Batch()
    .box(0xeef1f5, [0, -BODY_H / 2, 0], [0.5, BODY_H, 0.92])
    .box(0x2b313c, [0, -BODY_H - 0.015, 0], [0.44, 0.03, 0.8])
    .box(0x596170, [0, 0.03, 0.3], [0.3, 0.08, 0.16])
    .box(0x596170, [0, 0.03, -0.3], [0.3, 0.08, 0.16])
    .build();
  // Its running lights: a strip down each side, a lamp at the front and a red one behind.
  const lights = new Batch()
    .box(PALETTE.teal, [0.255, -0.12, 0], [0.01, 0.05, 0.7])
    .box(PALETTE.teal, [-0.255, -0.12, 0], [0.01, 0.05, 0.7])
    .box(0xf4fbff, [0, -0.12, 0.465], [0.2, 0.06, 0.01])
    .box(0xff6a5c, [0, -0.12, -0.465], [0.2, 0.05, 0.01])
    .build();
  const grip = new Batch().box(0x39404c, [0, 0, 0], [0.4, 0.05, 0.42]).box(0x6c7482, [0, -0.045, 0], [0.2, 0.04, 0.2]).build();
  // Four belts, one unit tall, hanging down from y = 0; stretched to length as the gripper goes down.
  const belts = new Batch();
  for (const [x, z] of [
    [-0.16, -0.17],
    [0.16, -0.17],
    [-0.16, 0.17],
    [0.16, 0.17],
  ] as const)
    belts.box(0x9aa2ae, [x, -0.5, z], [0.025, 1, 0.012]);
  const pod = new Batch()
    .box(PALETTE.pod, [0, 0, 0], [0.4, POD_H, 0.42])
    .box(PALETTE.podDark, [0, POD_H / 2 + 0.02, 0], [0.2, 0.04, 0.2])
    .box(0xc77b2c, [0, 0, 0.212], [0.34, POD_H - 0.06, 0.01])
    .box(PALETTE.podDark, [0.205, 0.02, 0], [0.012, 0.08, 0.22])
    .box(PALETTE.podDark, [-0.205, 0.02, 0], [0.012, 0.08, 0.22])
    .build();
  return { body, lights, grip, belts: belts.build(), pod };
}

interface CarrierRig {
  root: Group;
  grip: Group;
  belts: Mesh;
  pod: Mesh;
  ports: Mesh[];
}

function cartGeometry(): BufferGeometry {
  const b = new Batch();
  const steel = 0xb9c0ca;
  for (const y of [0.22, 0.62, 0.98]) b.box(steel, [0, y, 0], [0.56, 0.03, 0.8]);
  for (const x of [-0.26, 0.26]) for (const z of [-0.38, 0.38]) b.box(0x8b929d, [x, 0.52, z], [0.03, 1.0, 0.03]).ball(0x2b313c, [x, 0.06, z], 0.06, undefined, 8);
  b.box(0x8b929d, [0, 1.02, -0.44], [0.56, 0.03, 0.03]);
  b.box(PALETTE.pod, [0.02, 0.41, 0.12], [0.36, 0.32, 0.38]).box(PALETTE.pod, [-0.04, 0.81, -0.1], [0.36, 0.32, 0.38]).box(0x5a8fd8, [0.08, 1.07, 0.2], [0.3, 0.14, 0.24]);
  return b.build();
}

export function makeFabScene(): Show {
  const scene = new Scene();
  scene.background = new Color(PALETTE.fog);
  scene.fog = new Fog(PALETTE.fog, 22, 66);
  const camera = new PerspectiveCamera(38, 2.4, 0.3, 90);
  const eye = new Vector3(1.7, 4.75, 7.3);
  const aim = new Vector3(-0.9, 1.35, -11);

  // Light: a cool wash from above, a key from behind the camera, yellow pools over the
  // lithography side and a little teal on the right.
  scene.add(new HemisphereLight(0xd6e0ff, 0x343a46, 1.75));
  const key = new DirectionalLight(0xffffff, 1.5);
  key.position.set(3, 9, 8);
  scene.add(key);
  for (const [x, z, power] of [
    [-8.5, -6, 60],
    [-9.5, -13.5, 70],
    [-7, -24, 50],
  ] as const) {
    const p = new PointLight(0xffbe5c, power, 26, 2);
    p.position.set(x, 4.6, z);
    scene.add(p);
  }
  const fill = new PointLight(0xa8ece4, 22, 22, 2);
  fill.position.set(7, 4.4, -5);
  scene.add(fill);

  const set = buildSet();
  scene.add(set.group);

  // Carriers and their pods.
  const cg = carrierGeometry();
  const lit = new MeshLambertMaterial({ vertexColors: true });
  const lamps = new MeshBasicMaterial({ vertexColors: true });
  const carriers: CarrierRig[] = [];
  for (let i = 0; i < CARRIERS; i++) {
    const root = new Group();
    root.add(new Mesh(cg.body, lit), new Mesh(cg.lights, lamps));
    const belts = new Mesh(cg.belts, lit);
    belts.position.y = -BODY_H;
    const grip = new Group();
    grip.add(new Mesh(cg.grip, lit));
    const pod = new Mesh(cg.pod, lit);
    pod.position.y = -0.07 - POD_H / 2;
    grip.add(pod);
    root.add(belts, grip);
    root.position.y = FAB.rail;
    const ports = [0, 1].map(() => {
      const m = new Mesh(cg.pod, lit);
      m.visible = false;
      scene.add(m);
      return m;
    });
    scene.add(root);
    carriers.push({ root, grip, belts, pod, ports });
  }

  // People.
  const kit = new PersonKit();
  const tabletGeometry = new Batch().box(0x20252e, [0, 0, 0], [0.2, 0.27, 0.016]).box(0xbfe6ff, [0, 0, 0.009], [0.17, 0.23, 0.004]).build();
  const tabletMaterial = new MeshBasicMaterial({ vertexColors: true });
  const figures = CAST.map((m, i) => {
    const f = new PersonFigure(kit, lookFor(m.suit, m.glasses, i), m.size);
    if (m.carry === "tablet") {
      const tablet = new Mesh(tabletGeometry, tabletMaterial);
      tablet.position.set(0.07, -0.05, 0.06);
      tablet.rotation.set(0, 0, -0.25);
      f.leftHand.add(tablet);
    }
    scene.add(f.root);
    return f;
  });
  const cartG = cartGeometry();
  const cart = new Mesh(cartG, lit);
  scene.add(cart);

  // People take on the yellow of the lithography side as they walk into it.
  const daylight = new Color(0xffffff);
  const yellowLight = new Color().setRGB(1.0, 0.86, 0.56);
  const personLight = new Color();
  const amber = new Color(PALETTE.amber);
  const green = new Color(PALETTE.green);
  const dark = new Color(PALETTE.lampOff);
  const violet = new Color(PALETTE.violet);

  return {
    scene,
    camera,
    frame(aspect: number) {
      // A wide strip sees the bays on both sides; a narrow one (a phone) mostly the corridor.
      camera.fov = clamp(36 + (2.5 - aspect) * 10, 34, 54);
    },
    update(t: number) {
      const quake = tremorAt(t, TREMOR);
      const pt = quake.peopleTime;

      for (let i = 0; i < CARRIERS; i++) {
        const s = carrierAt(i, t);
        const rig = carriers[i];
        rig.root.position.x = s.x;
        rig.root.position.z = s.z;
        rig.root.rotation.y = s.heading;
        const down = 0.06 + s.drop * REACH;
        rig.grip.position.y = -BODY_H - down;
        rig.belts.scale.y = down;
        rig.pod.visible = s.loaded;
        // In a tremor, whatever hangs sways a little.
        rig.grip.rotation.z = quake.shake * 0.05 * Math.sin(t * 9 + i);
        for (let k = 0; k < rig.ports.length; k++) {
          const p = s.ports[k];
          const mesh = rig.ports[k];
          mesh.visible = Boolean(p) && p.inside < 0.98;
          if (p) mesh.position.set(p.x, FAB.port.y + POD_H / 2, p.z + p.into * p.inside * 0.62);
        }
      }

      CAST.forEach((m, i) => {
        const moment = m.routine.at(pt);
        const behindGlass = m.suit === "visitor";
        figures[i].set(personPose(moment, { t, seed: m.seed, carry: m.carry, alarm: behindGlass ? quake.alarm * 0.5 : quake.alarm, stride: 1.05 * m.size }), m.floor ?? 0);
        figures[i].light(personLight.copy(daylight).lerp(yellowLight, smooth((-FAB.corridor - moment.x) / 1.2)));
        if (m.carry === "cart") {
          cart.position.set(moment.x + Math.sin(moment.heading) * CART_AHEAD, 0, moment.z + Math.cos(moment.heading) * CART_AHEAD);
          cart.rotation.y = moment.heading;
        }
      });

      // The lamp blinks amber until it has been seen to; the big machine's strip breathes.
      if (amberSeenTo(pt)) set.lamp.color.copy(green);
      else set.lamp.color.copy(Math.sin(t * 5.2) > -0.2 ? amber : dark);
      set.beam.color.copy(violet).multiplyScalar(0.55 + 0.45 * Math.sin(t * 1.9) * Math.sin(t * 0.37));

      // The camera barely moves: a slow drift, and the tremor.
      const j = quake.shake * 0.022;
      camera.position.set(eye.x + 0.12 * drift(t * 0.11, 3) + j * Math.sin(t * 47), eye.y + 0.04 * drift(t * 0.13, 7) + j * Math.sin(t * 61 + 1), eye.z);
      camera.lookAt(aim.x + 0.25 * drift(t * 0.09, 11), aim.y, aim.z);
    },
    dispose() {
      set.dispose();
      kit.dispose();
      for (const g of [cg.body, cg.lights, cg.grip, cg.belts, cg.pod, tabletGeometry, cartG]) g.dispose();
      lit.dispose();
      lamps.dispose();
      tabletMaterial.dispose();
    },
  };
}
