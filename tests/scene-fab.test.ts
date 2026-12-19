import { describe, expect, it } from "vitest";
import { makePath } from "../src/public/scene3d/kit/path";
import { hipHeight, personPose } from "../src/public/scene3d/kit/person";
import { makeRoutine } from "../src/public/scene3d/kit/routine";
import { tremorAt } from "../src/public/scene3d/kit/tremor";
import { carrierAt, CARRIERS, LAP } from "../src/public/scene3d/fab/carriers";
import { amberSeenTo, CART_AHEAD, CAST, QUANTUM } from "../src/public/scene3d/fab/cast";
import { BIG, FAB, TOOLS } from "../src/public/scene3d/fab/layout";
import { sceneRequest } from "../src/public/scene3d/gate";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

describe("scene kit: paths and routines", () => {
  it("measures a path by distance and rounds its corners", () => {
    const p = makePath(
      [
        [0, 0],
        [0, 10],
        [10, 10],
      ],
      1,
    );
    expect(p.length).toBeGreaterThan(19);
    expect(p.length).toBeLessThan(20);
    expect(p.at(0)).toMatchObject({ x: 0, z: 0 });
    expect(p.at(5).heading).toBeCloseTo(0);
    expect(p.at(p.length - 2).heading).toBeCloseTo(Math.PI / 2);
    // The corner is cut: the path never reaches it.
    let nearest = Infinity;
    for (let s = 0; s <= p.length; s += 0.05) nearest = Math.min(nearest, Math.hypot(p.at(s).x, p.at(s).z - 10));
    expect(nearest).toBeGreaterThan(0.2);
  });

  it("moves without jumps, and comes round to where it began", () => {
    const r = makeRoutine<"wait">(
      [
        [0, 0, { secs: 4, act: "wait", face: 1 }],
        [0, 8],
        [6, 8, { secs: 3, act: "wait" }],
      ],
      { speed: 1.5 },
    );
    let was = r.at(0);
    for (let t = 0.02; t < r.period * 2.2; t += 0.02) {
      const now = r.at(t);
      expect(Math.hypot(now.x - was.x, now.z - was.z), `at ${t}`).toBeLessThan(0.05);
      expect(now.dist).toBeGreaterThanOrEqual(was.dist - 1e-9);
      was = now;
    }
    const a = r.at(1);
    const b = r.at(1 + r.period * 3);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.z).toBeCloseTo(a.z);
    expect(r.at(2).act).toBe("wait");
    expect(r.at(2).pace).toBe(0);
  });

  it("can be made to take an exact time by lengthening a stop", () => {
    const points = [
      [0, 0, { secs: 2, act: "wait" }],
      [9, 0, { secs: 2, act: "wait" }],
    ] as const;
    const r = makeRoutine<"wait">(points, { speed: 1, fit: { period: 60, stop: 1 } });
    expect(r.period).toBe(60);
    expect(r.stops[0].secs).toBe(2);
    expect(r.stops[1].secs).toBeGreaterThan(30);
    expect(() => makeRoutine<"wait">(points, { speed: 1, fit: { period: 10, stop: 0 } })).toThrow();
  });
});

describe("scene kit: the tremor", () => {
  const plan = { first: 50, every: 120, pause: 3 };
  it("stops people's clocks for a moment and never runs them backwards", () => {
    let was = -1;
    for (let t = 0; t < 400; t += 0.05) {
      const q = tremorAt(t, plan);
      expect(q.peopleTime).toBeGreaterThanOrEqual(was);
      expect(q.shake).toBeGreaterThanOrEqual(0);
      expect(q.shake).toBeLessThanOrEqual(1);
      was = q.peopleTime;
    }
    expect(tremorAt(49, plan)).toMatchObject({ shake: 0, alarm: 0, peopleTime: 49 });
    expect(tremorAt(51.5, plan).alarm).toBeGreaterThan(0.9);
    // Each one costs them exactly the pause.
    expect(tremorAt(100, plan).peopleTime).toBeCloseTo(97);
    expect(tremorAt(300, plan).peopleTime).toBeCloseTo(291);
    expect(tremorAt(100, plan).alarm).toBe(0);
  });
});

describe("Chip War scene: robot carriers", () => {
  const all = (t: number) => Array.from({ length: CARRIERS }, (_, i) => carrierAt(i, t));

  it("never lets two carriers touch", () => {
    let nearest = Infinity;
    // Sixty laps covers every combination of the carriers' lap patterns.
    for (let t = 0; t < LAP * 60; t += 0.1) {
      const s = all(t);
      for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) nearest = Math.min(nearest, Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z));
    }
    expect(nearest).toBeGreaterThan(1.3);
  });

  it("glides: no jumps, even where a side trip rejoins the loop", () => {
    for (let i = 0; i < CARRIERS; i++) {
      let was = carrierAt(i, 0);
      for (let t = 0.05; t < LAP * 13; t += 0.05) {
        const now = carrierAt(i, t);
        expect(Math.hypot(now.x - was.x, now.z - was.z), `carrier ${i} at ${t.toFixed(2)}`).toBeLessThan(0.14);
        was = now;
      }
    }
  });

  it("lowers its gripper only when stopped over a tool's port, and stays inside the hall", () => {
    let lowered = 0;
    for (let t = 0; t < LAP * 13; t += 0.25) {
      for (const s of all(t)) {
        expect(s.x).toBeGreaterThan(FAB.left);
        expect(s.x).toBeLessThan(FAB.right);
        expect(s.z).toBeGreaterThan(FAB.far);
        expect(s.z).toBeLessThan(FAB.near);
        if (s.drop > 0.01) {
          lowered++;
          const tool = TOOLS.find((k) => Math.abs(k.x - s.x) < 0.05 && Math.abs(k.portZ - s.z) < 0.05);
          expect(tool, `a port under (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`).toBeTruthy();
        }
        for (const p of s.ports) expect(TOOLS.some((k) => Math.abs(k.x - p.x) < 0.05 && Math.abs(k.portZ - p.z) < 0.05)).toBe(true);
      }
    }
    expect(lowered).toBeGreaterThan(100);
  });

  it("hands a pod over without it vanishing or doubling", () => {
    // Around every handover the pod is in exactly one place: the gripper or the port.
    for (let i = 0; i < CARRIERS; i++) {
      for (let t = 0; t < LAP * 13; t += 0.1) {
        const s = carrierAt(i, t);
        if (s.drop > 0.98) expect((s.loaded ? 1 : 0) + s.ports.filter((p) => p.inside < 0.01 && Math.hypot(p.x - s.x, p.z - s.z) < 0.05).length, `carrier ${i} at ${t.toFixed(1)}`).toBe(1);
      }
    }
  });
});

describe("Chip War scene: the people", () => {
  const bodies = (m: (typeof CAST)[number], t: number): Array<[number, number]> => {
    const p = m.routine.at(t);
    const out: Array<[number, number]> = [[p.x, p.z]];
    if (m.carry === "cart") out.push([p.x + Math.sin(p.heading) * CART_AHEAD, p.z + Math.cos(p.heading) * CART_AHEAD]);
    return out;
  };

  it("gives everyone a round of a whole number of quanta, no two pairs falling into step quickly", () => {
    const periods = CAST.map((m) => m.routine.period);
    for (const p of periods) expect(p % QUANTUM).toBe(0);
    // Taken together the floor does not repeat for over an hour.
    expect(periods.reduce((a, b) => (a * b) / gcd(a, b), 1)).toBeGreaterThanOrEqual(3600);
  });

  it("never walks anyone into anyone else, over every pair's whole joint cycle", () => {
    for (let i = 0; i < CAST.length; i++) {
      for (let j = i + 1; j < CAST.length; j++) {
        const a = CAST[i];
        const b = CAST[j];
        const span = (a.routine.period * b.routine.period) / gcd(a.routine.period, b.routine.period);
        let nearest = Infinity;
        for (let t = 0; t < span; t += 0.1) for (const [ax, az] of bodies(a, t)) for (const [bx, bz] of bodies(b, t)) nearest = Math.min(nearest, Math.hypot(ax - bx, az - bz));
        expect(nearest, `${a.name} and ${b.name}`).toBeGreaterThan(0.5);
      }
    }
  });

  it("keeps everyone on the floor, out of the tools and the big machine", () => {
    for (const m of CAST) {
      for (let t = 0; t < m.routine.period; t += 0.1) {
        const p = m.routine.at(t);
        const where = `${m.name} at ${t.toFixed(1)}`;
        if (m.suit === "visitor") expect(p.x, where).toBeGreaterThan(FAB.right + 0.4);
        else {
          expect(p.x, where).toBeGreaterThan(FAB.left + 0.3);
          expect(p.x, where).toBeLessThan(FAB.right - 0.3);
        }
        for (const k of TOOLS) expect(Math.abs(p.x - k.x) < FAB.tool.w / 2 + 0.2 && Math.abs(p.z - k.z) < FAB.tool.d / 2 + 0.2, `${where} in a tool`).toBe(false);
        expect(p.x > BIG.x0 - 0.2 && p.x < BIG.x1 + 1.4 && p.z > BIG.z0 - 0.2 && p.z < BIG.z1 + 0.25, `${where} in the big machine`).toBe(false);
      }
    }
  });

  it("poses them with whole numbers and their feet on the ground", () => {
    for (const m of CAST) {
      for (let t = 0; t < m.routine.period; t += 0.37) {
        for (const alarm of [0, 1]) {
          const pose = personPose(m.routine.at(t), { t, seed: m.seed, carry: m.carry, alarm });
          for (const v of [pose.x, pose.z, pose.yaw, pose.lean, pose.twist, pose.headYaw, pose.headPitch, pose.l.pitch, pose.l.elbow, pose.r.pitch, pose.r.elbow, pose.lHip, pose.lKnee, pose.rHip, pose.rKnee]) expect(Number.isFinite(v), `${m.name} at ${t}`).toBe(true);
          const h = hipHeight(pose);
          expect(h).toBeGreaterThan(0.15);
          expect(h).toBeLessThan(0.7);
          if (alarm) expect(pose.headPitch).toBeGreaterThan(0.5);
        }
      }
    }
  });

  it("has someone see to the amber lamp, which then goes back to blinking", () => {
    const fixer = CAST.find((m) => m.name === "fixer")!.routine;
    let on = 0;
    let off = 0;
    for (let t = 0; t < fixer.period; t += 0.5) amberSeenTo(t) ? on++ : off++;
    expect(on).toBeGreaterThan(20);
    expect(off).toBeGreaterThan(20);
  });
});

describe("the scene flag", () => {
  it("shows a scene only when the address asks, and never when it says no", () => {
    expect(sceneRequest("")).toBeNull();
    expect(sceneRequest("?scene=1")).toEqual({ seek: null });
    expect(sceneRequest("?scene-t=12.5")).toEqual({ seek: 12.5 });
    expect(sceneRequest("?scene=0&scene-t=3")).toBeNull();
    expect(sceneRequest("?scene-t=")).toBeNull();
  });
});
