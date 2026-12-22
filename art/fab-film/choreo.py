"""Who is on the floor and what they do, second by second. The film is one loop of LOOP seconds:
everything is a function of time, and everything is back where it started when the loop ends.

A small earthquake comes at QUAKE. People stop what they were doing (their own clock pauses),
react, get their breath back and carry on; the robots stop too, sway on their rails and restart."""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from factory import AISLE, BIG, C, G, GALLERY, LANE, MATS, P, PORT_H, RAIL_Z, TABLE, WAFER, pod_batch
from geom import Batch, ball, cyl, mat, mix, move, obj, pulse, ramp, rbox, set_emit, smooth, sweep, torus
from people import SKINS, Person, Pose, blend

FPS = 24
LOOP = 32.0
QUAKE = 17.0
SHAKE_SECS = 4.6
TAU = 2 * math.pi
PI = math.pi


def shake(t):
    """0 to 1: how hard the building shakes."""
    u = t - QUAKE
    return pulse(u, 0.0, 0.5, 2.6, SHAKE_SECS)


class Clock:
    """A clock that pauses for the quake. `period` is how much it advances in one loop."""

    def __init__(self, stop0, stop1, go0, go1):
        self.n = 6400
        ts = np.linspace(0, LOOP, self.n + 1)
        rate = np.array([1 - pulse(t - QUAKE, stop0, stop1, go0, go1) for t in ts])
        self.rate_tab = rate
        self.tab = np.concatenate([[0], np.cumsum((rate[1:] + rate[:-1]) / 2) * LOOP / self.n])
        self.period = self.tab[-1]

    def at(self, t):
        return float(np.interp(t % LOOP, np.linspace(0, LOOP, self.n + 1), self.tab))

    def rate(self, t):
        return float(np.interp(t % LOOP, np.linspace(0, LOOP, self.n + 1), self.rate_tab))


FOLK = Clock(0.15, 0.6, 6.4, 7.4)
ROBOT = Clock(0.05, 0.9, 4.9, 6.2)


def wob(u, k, ph=0.0, clock=FOLK):
    """A slow wave with k whole cycles in the loop."""
    return math.sin(TAU * k * u / clock.period + ph)


class Loop:
    """A closed route with rounded corners, measured by distance."""

    def __init__(self, pts, radius=0.7):
        P0 = [np.array(p, float) for p in pts]
        out = []
        n = len(P0)
        for i in range(n):
            a, b, c = P0[i - 1], P0[i], P0[(i + 1) % n]
            u, v = a - b, c - b
            lu, lv = np.linalg.norm(u), np.linalg.norm(v)
            r = min(radius, lu / 2, lv / 2)
            p, q = b + u / lu * r, b + v / lv * r
            for t in np.linspace(0, 1, 14):
                # Close to a circular arc.
                w = 0.7071
                den = (1 - t) ** 2 + 2 * w * t * (1 - t) + t * t
                out.append(((1 - t) ** 2 * p + 2 * w * t * (1 - t) * b + t * t * q) / den)
        out = [p for i, p in enumerate(out) if np.linalg.norm(p - out[i - 1]) > 1e-6]
        self.p = np.array(out + [out[0]])
        self.cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))])
        self.length = self.cum[-1]

    def at(self, d):
        d = d % self.length
        return float(np.interp(d, self.cum, self.p[:, 0])), float(np.interp(d, self.cum, self.p[:, 1]))

    def yaw(self, d, span=0.22):
        x0, y0 = self.at(d - span)
        x1, y1 = self.at(d + span)
        return math.atan2(-(x1 - x0), y1 - y0)

    def nearest(self, x, y):
        ds = np.linspace(0, self.length, 4000)
        q = [(self.at(d)[0] - x) ** 2 + (self.at(d)[1] - y) ** 2 for d in ds]
        return float(ds[int(np.argmin(q))])


# ------------------------------------------------------------------- walking

STANCE = 0.62


def gait(path, d, stride, pace, size, arms="swing"):
    """A step cycle whose feet stay exactly where they were put down."""
    x, y = path.at(d)
    p = Pose(x, y, path.yaw(d, 0.3))
    feet = []
    for sx, off in ((-1, 0.0), (1, 0.5)):
        c = d / stride + off
        n = math.floor(c)
        ph = c - n
        plant = (n - off) * stride + STANCE / 2 * stride
        if ph < STANCE:
            at, lift = plant, 0.0
            pitch = 0.32 * (1 - ramp(ph, 0, 0.09)) - 0.62 * ramp(ph, 0.44, STANCE)
        else:
            w = (ph - STANCE) / (1 - STANCE)
            at = plant + stride * (0.5 - 0.5 * math.cos(PI * w))
            lift = 0.075 * math.sin(PI * w)
            pitch = mix(-0.62, 0.32, smooth(w * 1.1))
        fx, fy = path.at(at)
        yaw = path.yaw(at, 0.3)
        side = sx * 0.082 * size
        feet.append((fx + side * math.cos(yaw), fy + side * math.sin(yaw), lift * size, yaw - sx * 0.08, pitch))
    p.feet = feet
    a = TAU * d / stride
    p.hip = 0.795 - 0.016 * math.cos(2 * a + 0.5)
    p.hx = -0.018 * math.sin(a + 0.9)
    p.lean = 0.055
    p.twist = 0.13 * math.cos(a)
    p.hyaw = 0.0
    s = 0.21 * math.cos(a)
    p.rh = np.array((0.235, 0.06 + s, 0.81 + 0.10 * max(0, s) * 2))
    p.lh = np.array((-0.235, 0.06 - s, 0.81 + 0.10 * max(0, -s) * 2))
    if pace < 1:
        still = Pose(x, y, p.yaw).stand(size, 0.1)
        still.rh, still.lh = np.array((0.25, 0.05, 0.81)), np.array((-0.25, 0.05, 0.81))
        p = blend(still, p, smooth(pace * 1.25))
    return p


class Walker:
    """Goes round a closed route once a loop. `at_quake`: where they are when it hits."""

    def __init__(self, pts, at_quake, radius=0.75, laps=1, step=0.62):
        self.path = Loop(pts, radius)
        self.dist = self.path.length * laps
        self.stride = self.dist / round(self.dist / (2 * step))
        self.start = self.path.nearest(*at_quake) - self.dist * FOLK.at(QUAKE + 1) / FOLK.period
        self.speed = self.dist / FOLK.period

    def pose(self, t, size):
        d = self.start + self.dist * FOLK.at(t) / FOLK.period
        return gait(self.path, d, self.stride * 1.0, FOLK.rate(t), size)


# ------------------------------------------------------------------- standing jobs


def loc(p, size, w):
    """A point of the world in a figure's own space."""
    c, s = math.cos(p.yaw), math.sin(p.yaw)
    dx, dy = w[0] - p.x, w[1] - p.y
    return np.array((dx * c + dy * s, -dx * s + dy * c, w[2] - p.z)) / size


def idle(p, u, seed):
    p.hx = 0.022 * wob(u, 3, seed)
    p.side = 0.02 * wob(u, 3, seed)
    p.hyaw = 0.16 * wob(u, 4, seed * 1.7) + 0.1 * wob(u, 7, seed)
    p.hpitch = 0.04 * wob(u, 5, seed * 2.1)
    p.curl = 0.12 + 0.08 * wob(u, 8, seed)
    p.lh = np.array((-0.25, 0.05 + 0.015 * wob(u, 5, seed), 0.81))
    p.rh = np.array((0.25, 0.05 + 0.015 * wob(u, 4, seed), 0.81))
    return p


def at(x, y, yaw, size, seed, u, spread=0.115, z=0.0):
    p = Pose(x, y, yaw)
    p.stand(size, spread)
    if z:
        p.z = z
        p.feet = [(f[0], f[1], z, f[3], f[4]) for f in p.feet]
    return idle(p, u, seed)


def tablet_hold(p, u, seed, read=1.0):
    p.lh = np.array((-0.10, 0.30, 1.04 + 0.01 * wob(u, 6, seed)))
    k = max(0.0, wob(u, 14, seed)) * (0.5 + 0.5 * wob(u, 3, seed + 1))
    p.rh = np.array((0.10 + 0.03 * wob(u, 9, seed), 0.335 + 0.02 * k, 1.09 + 0.05 * k))
    up = ramp(wob(u, 3, seed * 1.3), 0.35, 0.75)
    p.hpitch = -0.42 * read * (1 - up)
    p.hyaw = 0.35 * up * wob(u, 2, seed)
    return p


def talk(p, u, seed, big=1.0):
    g, h = wob(u, 9, seed), wob(u, 7, seed * 2)
    p.rh = np.array((0.20 + 0.09 * g * big, 0.33 + 0.05 * h, 1.05 + 0.10 * h * big))
    p.lh = np.array((-0.20 - 0.07 * h * big, 0.32, 1.0 + 0.09 * g * big))
    p.hpitch = 0.06 * wob(u, 13, seed)
    p.hroll = 0.06 * wob(u, 5, seed)
    return p


def look_at(p, size, w):
    q = loc(p, size, w)
    p.hyaw = max(-1.1, min(1.1, math.atan2(-q[0], q[1])))
    p.hpitch = max(-0.7, min(0.7, math.atan2(q[2] - 1.5, math.hypot(q[0], q[1]))))
    return p


# ------------------------------------------------------------------- reactions
# Each takes the pose at the moment of the quake, seconds since it began, a seed and a size.


def tremble(p, u, seed):
    a = shake(QUAKE + u)
    p.hx += 0.016 * a * math.sin(u * 41 + seed)
    p.hy += 0.012 * a * math.sin(u * 47 + seed * 2)
    p.hroll += 0.05 * a * math.sin(u * 37 + seed)
    return p


def shifted(b, dx=0.0, dy=0.0, turn=0.0):
    """Same place, moved in the figure's own directions."""
    c, s = math.cos(b.yaw), math.sin(b.yaw)
    q = Pose(b.x + dx * c - dy * s, b.y + dx * s + dy * c, b.yaw + turn)
    q.z = b.z
    return q


def raise_feet(q, z):
    q.feet = [(f[0], f[1], f[2] + z, f[3], f[4]) for f in q.feet]
    return q


def r_brace(b, u, seed, size):
    """Knees bent, arms out, wobbling like a surfer."""
    q = shifted(b)
    raise_feet(q.stand(size, 0.25, 0.3, 0.05), b.z)
    w = math.sin(u * 7.2 + seed) * (0.4 + 0.6 * shake(QUAKE + u))
    q.hip, q.side, q.lean = 0.64, 0.17 * w, 0.12
    q.hx = 0.05 * w
    q.rh = np.array((0.50, 0.10, 1.12 + 0.20 * w))
    q.lh = np.array((-0.50, 0.10, 1.12 - 0.20 * w))
    q.rel, q.lel = np.array((0.3, -0.4, -1.0)), np.array((-0.3, -0.4, -1.0))
    q.hyaw, q.hpitch, q.wide, q.brow = 0.5 * math.sin(u * 2.3 + seed), 0.18, 1, 1
    return tremble(q, u, seed)


def r_duck(b, u, seed, size):
    """Down on the haunches with both hands over the head."""
    q = shifted(b)
    raise_feet(q.stand(size, 0.15, 0.25, 0.04), b.z)
    q.hip, q.hy, q.lean, q.curl = 0.36, -0.13, 0.52, 0.9
    q.lh, q.rh = np.array((-0.13, 0.15, 0.985)), np.array((0.13, 0.15, 0.985))
    q.lel, q.rel = np.array((-1.0, 0.3, 0.1)), np.array((1.0, 0.3, 0.1))
    peek = pulse(u, 2.6, 3.0, 3.5, 3.9)
    q.hpitch, q.hyaw, q.wide, q.brow = -0.25 + 0.6 * peek, 0.6 * peek * math.sin(u * 5), 1, 1
    return tremble(q, u, seed)


def r_sit(b, u, seed, size):
    """Lands on their bottom, legs out, looking about."""
    q = shifted(b, 0, -0.18)
    c, s = math.cos(q.yaw), math.sin(q.yaw)
    q.feet = []
    for sx in (-1, 1):
        lx, ly = sx * 0.2 * size, 0.50 * size
        q.feet.append((q.x + lx * c - ly * s, q.y + lx * s + ly * c, 0.03, q.yaw - sx * 0.3, 0.75))
    q.hip, q.hy, q.lean = 0.155, -0.12, -0.16
    w = math.sin(u * 6 + seed)
    q.lh, q.rh = np.array((-0.36, -0.28, 0.09)), np.array((0.36, -0.28, 0.09))
    head = pulse(u, 1.2, 1.6, 3.6, 4.2)
    q.rh = mix(q.rh, np.array((0.135, -0.12, 0.97)), head)
    q.lh = mix(q.lh, np.array((-0.135, -0.12, 0.97)), head)
    q.hyaw, q.hpitch, q.wide, q.brow = 0.6 * math.sin(u * 2.6 + seed), 0.25, 1, 1
    return tremble(q, u, seed)


def r_cling(b, u, seed, size):
    """Flat against the machine in front, hugging it."""
    q = shifted(b, 0, 0.20)
    raise_feet(q.stand(size, 0.17, 0.2), b.z)
    q.hip, q.lean, q.hy = 0.74, 0.10, 0.02
    slip = 0.05 * math.sin(u * 5 + seed)
    q.lh, q.rh = np.array((-0.42, 0.25, 1.36 + slip)), np.array((0.42, 0.25, 1.30 - slip))
    q.lel, q.rel = np.array((-0.6, -0.5, -0.8)), np.array((0.6, -0.5, -0.8))
    q.hyaw, q.hpitch, q.wide, q.brow = 1.15 * (1 if math.sin(seed * 9) > 0 else -1), 0.12, 1, 1
    return tremble(q, u, seed)


def r_overhead(b, u, seed, size):
    """Holds what they were carrying high out of harm's way, swaying under it."""
    q = shifted(b)
    q.stand(size, 0.22, 0.28, 0.06)
    w = math.sin(u * 5.6 + seed)
    q.hip, q.side, q.hx = 0.68, 0.13 * w, 0.06 * w
    q.lh, q.rh = np.array((-0.17 - 0.05 * w, 0.17, 1.63)), np.array((0.17 - 0.05 * w, 0.17, 1.63))
    q.lel, q.rel = np.array((-1, 0.1, 0)), np.array((1, 0.1, 0))
    q.hpitch, q.wide, q.brow = 0.38, 1, 1
    return tremble(q, u, seed)


def r_lookup(b, u, seed, size):
    """Freezes, hands half raised, staring at the ceiling and then around."""
    q = shifted(b)
    q.stand(size, 0.19, 0.2, 0.05)
    q.hip, q.lean = 0.71, -0.05
    q.lh, q.rh = np.array((-0.27, 0.27, 1.12)), np.array((0.27, 0.27, 1.12))
    q.hpitch, q.hyaw, q.wide, q.brow = 0.55 - 0.4 * ramp(u, 2.4, 3.2), 0.7 * math.sin(u * 2.2 + seed), 1, 1
    return tremble(q, u, seed)


def r_run(b, u, seed, size):
    """Runs round in a small circle with both arms in the air, and ends where it began."""
    r = 0.62
    c0, s0 = math.cos(b.yaw), math.sin(b.yaw)
    ring = Loop([(b.x + r * (math.cos(a) - 1) * c0 - r * math.sin(a) * s0, b.y + r * (math.cos(a) - 1) * s0 + r * math.sin(a) * c0) for a in np.linspace(0, TAU, 24, endpoint=False)], 0.1)
    k = ring.nearest(b.x, b.y)
    laps = 2 * ramp(u, 0.5, 5.4)
    q = gait(ring, k + laps * ring.length, ring.length / 4, 1.0, size)
    a = u * 13 + seed
    q.lh, q.rh = np.array((-0.24, 0.10, 1.62 + 0.08 * math.sin(a))), np.array((0.24, 0.10, 1.62 - 0.08 * math.sin(a)))
    q.lel, q.rel = np.array((-1, 0, 0.1)), np.array((1, 0, 0.1))
    q.hpitch, q.wide, q.brow = 0.25, 1, 1
    q.lean = 0.1
    return q


def r_relief(b, u, seed, size):
    """Wipes the brow and breathes out."""
    q = shifted(b)
    raise_feet(q.stand(size, 0.12), b.z)
    q.hip, q.curl, q.lean = 0.78, 0.6, 0.08
    s = math.sin((u - 5) * 5)
    q.rh = np.array((0.07 + 0.06 * s, 0.24, 1.52))
    q.rel = np.array((1, 0.2, -0.2))
    q.lh = np.array((-0.25, 0.06, 0.82))
    q.hpitch, q.hroll, q.lid = -0.12, 0.1, 0.25 + 0.75 * ramp(u, 5.9, 6.3)
    return q


# ------------------------------------------------------------------- props


def tablet_mesh():
    b = Batch().box(P(C.orange), (0, 0.004, 0), (0.25, 0.018, 0.33), 0.009).box(P(C.dark), (0, -0.004, 0), (0.24, 0.012, 0.32), 0.005).box(G(0x8FD8FF, 1.3), (0, -0.0105, 0), (0.205, 0.004, 0.275), 0.002)
    ink = G(0x0F4C8A, 0.3)
    for k in range(4):
        b.box(ink, (-0.02 + 0.01 * (k % 2), -0.0135, 0.09 - 0.05 * k), (0.13, 0.003, 0.016), 0.001)
    return b.mesh("tablet")


def cart_mesh():
    b = Batch()
    st = P(C.steel, 0.28, 0.2, 0.7)
    b.box(P(C.blue), (0, 0, 0.26), (0.66, 1.15, 0.06), 0.025)
    b.box(P(C.white), (0, 0, 0.297), (0.58, 1.07, 0.02), 0.008)
    for sx in (-1, 1):
        b.add(st, sweep([(sx * 0.29, -0.54, 0.28), (sx * 0.29, -0.56, 0.75), (sx * 0.29, -0.60, 0.98)], 0.019, 10))
        for sy in (-0.45, 0.45):
            b.rod(P(C.dark), (sx * 0.27, sy, 0.085), 0.085, 0.05, (0, PI / 2, 0), 20, 0.015)
            b.rod(P(C.yellow), (sx * 0.27, sy, 0.085), 0.045, 0.056, (0, PI / 2, 0), 16, 0.01)
            b.box(st, (sx * 0.27, sy, 0.19), (0.03, 0.06, 0.1), 0.008)
    b.rod(P(C.dark), (0, -0.60, 0.98), 0.024, 0.60, (0, PI / 2, 0), 14, 0.01)
    return b.mesh("cart")


def carrier_meshes():
    """The robot: rides under the rail, a dark visor with two round lights at each end."""
    y = P(C.yellow, 0.35, 0.4)
    b = Batch()
    b.box(P(C.mid), (0, 0, -0.10), (0.24, 0.62, 0.16), 0.03)
    for sy in (-0.22, 0.22):
        for sx in (-1, 1):
            b.rod(P(C.dark), (sx * 0.15, sy, 0.0), 0.07, 0.05, (0, PI / 2, 0), 18, 0.012)
    b.box(y, (0, 0, -0.42), (0.66, 1.02, 0.50), 0.12, k=3)
    b.box(P(C.white), (0, 0, -0.62), (0.68, 1.04, 0.10), 0.04)
    b.box(P(C.dark), (0, 0, -0.69), (0.52, 0.80, 0.05), 0.02)
    for s in (-1, 1):
        b.box(P(C.dark, 0.15, 0.6), (0, s * 0.50, -0.38), (0.46, 0.05, 0.19), 0.024)
        b.box(P(C.dark), (s * 0.328, 0, -0.36), (0.02, 0.5, 0.09), 0.01)
    e = Batch()
    for s in (-1, 1):
        for sx in (-1, 1):
            e.rod(MATS["robot-eye"], (sx * 0.10, s * 0.522, -0.38), 0.042, 0.02, (PI / 2, 0, 0), 20, 0.006)
        e.box(MATS["robot-eye"], (s * 0.339, 0, -0.36), (0.008, 0.42, 0.028), 0.003)
    g = Batch().box(P(C.dark), (0, 0, 0), (0.42, 0.42, 0.06), 0.02).box(P(C.orange), (0, 0, -0.03), (0.28, 0.28, 0.05), 0.015)
    belts = Batch()
    for sx in (-0.17, 0.17):
        for sy in (-0.17, 0.17):
            belts.box(P(C.white), (sx, sy, -0.5), (0.035, 0.014, 1.0), 0.002, k=1)
    return b.mesh("carrier"), e.mesh("carrier-eyes"), g.mesh("gripper"), belts.mesh("belts")


def toolbox():
    b = Batch().box(P(C.red), (0, 0, 0.12), (0.52, 0.26, 0.22), 0.03).box(P(0xB7252B), (0, 0, 0.235), (0.54, 0.28, 0.03), 0.012)
    b.add(P(C.dark), sweep([(-0.13, 0, 0.24), (-0.13, 0, 0.32), (0.13, 0, 0.32), (0.13, 0, 0.24)], 0.016, 10))
    b.box(P(C.steel), (0, -0.135, 0.19), (0.07, 0.02, 0.05), 0.008)
    return b


# ------------------------------------------------------------------- robots on rails


class Robots:
    """The main loop: evenly spaced robots that all move two places on, stop, and move again.
    Every other one serves the two load ports; the rest pass through carrying violet pods."""

    N = 14
    DROP = 6  # places from the port they load at to the one they unload at
    HOP = 2
    BODY = 0.72

    def __init__(self):
        mat("robot-eye", 0x7DF3FF, emit=3.0)
        self.near, self.far = -10.0, 30.75
        # Toward the camera on the right, away from it on the left.
        self.loop = Loop([(LANE + 0.28, self.far), (LANE + 0.28, self.near), (-LANE - 0.28, self.near), (-LANE - 0.28, self.far)], 1.6)
        self.gap = self.loop.length / self.N
        self.pick_y = 5.5
        self.a = self.loop.nearest(LANE + 0.28, self.pick_y)
        b = self.a + self.DROP * self.gap
        x, self.drop_y = self.loop.at(b)
        assert x < 0 and 8 < self.drop_y < 9, (x, self.drop_y)
        self.half = ROBOT.period / 2
        self.go = 8.2
        # The upper loop, crossing the hall from side to side.
        self.cross_y = (17.6, 23.4)
        self.cross_z = 7.62
        self.cross = Loop([(-6.2, self.cross_y[0]), (6.2, self.cross_y[0]), (6.2, self.cross_y[1]), (-6.2, self.cross_y[1])], 1.8)
        self.NX = 6

    ports = property(lambda s: [(1, s.pick_y), (-1, s.drop_y)])

    def rails(self, b):
        rail, st = P(0x5E6F88, 0.4, 0.1), P(C.steel, 0.3, 0.1, 0.6)
        for loop, z in ((self.loop, RAIL_Z), (self.cross, self.cross_z)):
            pts = loop.p[:-1]
            ring = []
            for i in range(len(pts)):  # even spacing on the straights
                a, c = pts[i], pts[(i + 1) % len(pts)]
                n = max(1, int(np.linalg.norm(c - a) / 2.0))
                ring += [a + (c - a) * k / n for k in range(n)]
            for dx in (-0.1, 0.1):
                off = []
                for i in range(len(ring)):
                    d = ring[(i + 1) % len(ring)] - ring[i - 1]
                    d /= np.linalg.norm(d)
                    off.append((ring[i][0] + d[1] * dx, ring[i][1] - d[0] * dx, z + 0.10))
                b.add(rail, sweep(off, [(0.035, 0.075)] * len(off), 8, closed=True))
            for d in np.arange(0.9, loop.length, 2.95):
                x, y = loop.at(d)
                if y < -4.6:
                    continue
                b.box(st, (x, y, (z + 0.15 + 8.4) / 2), (0.06, 0.06, 8.4 - z - 0.15), 0.01, k=1)
                yaw = loop.yaw(d)
                b.box(P(C.mid), (x, y, z + 0.2), (0.38, 0.12, 0.06), 0.015, (0, 0, yaw), k=1)

    def build(self):
        self.rigs = []
        body, eyes, grip, belts = carrier_meshes()
        self.eye = MATS["robot-eye"]
        orange, violet, teal = (pod_batch(c).mesh("pod") for c in (C.orange, C.violet, C.teal))
        for i in range(self.N + self.NX):
            r = dict(body=obj("robot", body), eyes=obj("robot-eyes", eyes), grip=obj("robot-grip", grip), belts=obj("robot-belts", belts))
            r["pod"] = obj("robot-pod", teal if i >= self.N else (orange if i % 2 == 0 else violet))
            self.rigs.append(r)
        self.waiting = obj("pod-waiting", orange)
        self.left = obj("pod-left", orange)

    def update(self, t):
        q = shake(t)
        u0 = ROBOT.at(t)
        set_emit(self.eye, 0xFF5A2A if q > 0.05 and math.sin(t * 16) > -0.3 else 0x7DF3FF, 3.0)
        for i in range(self.N):
            lag = 0.35 * math.sin(i * 2.4)
            u = u0 - lag  # may run a little past either end of the loop: the places still match up
            n = math.floor(u / self.half)
            w = u - n * self.half
            hops = n + smooth(w / self.go)
            slot = i + self.HOP * hops
            d = self.a + slot * self.gap
            drop, carrying = 0.0, True
            if i % 2 == 0:
                rest = w - self.go
                s = round(i + self.HOP * (n + 1)) % self.N if rest >= 0 else None
                drop = pulse(rest, 0.15, 1.7, 2.5, 4.0) if s in (0, self.DROP) else 0.0
                k = (slot % self.N)
                if s == 0:
                    carrying = rest > 2.1
                elif s == self.DROP:
                    carrying = rest < 2.1
                else:
                    carrying = 0 <= k < self.DROP
            self._rig(self.rigs[i], self.loop, d, RAIL_Z, t, i, drop, carrying)
        for j in range(self.NX):
            i = self.N + j
            d = (j + self.NX * u0 / ROBOT.period) * self.cross.length / self.NX
            self._rig(self.rigs[i], self.cross, d, self.cross_z, t, i, 0.0, True)
        # The pods on the two ports. Both ports are served at the same moment in each half.
        lag0 = lambda i: 0.35 * math.sin(i * 2.4)
        for o, slot, side, y in ((self.waiting, 0, 1, self.pick_y), (self.left, self.DROP, -1, self.drop_y)):
            # Which robot stands here at the end of this half.
            best = None
            for i in range(0, self.N, 2):
                u = u0 - lag0(i)
                n = math.floor(u / self.half)
                w = u - n * self.half
                if (i + self.HOP * (n + 1)) % self.N == slot:
                    best = w - self.go
                    break
            x = LANE + 0.28
            deep = 1.0
            if best is None:
                o.hide_render = True
                continue
            if slot == 0:
                show = best <= 2.1
                slide = 1 - ramp(best, -4.5, -2.6)
            else:
                show = best > 2.1
                slide = ramp(best, 3.1, 4.7)
                if best < 0:  # already taken in
                    show = False
            o.hide_render = bool(not show or slide > 0.98)
            o.matrix_world = Matrix.Translation((side * (x + slide * deep), y, PORT_H))

    def _rig(self, r, loop, d, z, t, i, drop, carrying):
        x, y = loop.at(d)
        yaw = loop.yaw(d, 0.35)
        q = shake(t)
        late = pulse(t - QUAKE, 0.2, 0.9, 3.4, 6.4)
        side = 0.16 * late * math.sin((t - QUAKE) * 5.2 + i * 1.3)
        fore = 0.07 * late * math.sin((t - QUAKE) * 6.1 + i)
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(side, 4, "Y") @ Matrix.Rotation(fore, 4, "X")
        r["body"].matrix_world = M
        r["eyes"].matrix_world = M
        hang = z - self.BODY - 0.03
        down = 0.04 + drop * (hang - 0.42 - PORT_H - 0.05)
        S = Matrix.Rotation(-side * 0.6 * drop, 4, "Y")
        G0 = M @ Matrix.Translation((0, 0, -self.BODY)) @ S
        r["belts"].matrix_world = G0 @ Matrix.Diagonal((1, 1, down, 1))
        r["belts"].hide_render = bool(drop < 0.002)
        r["grip"].matrix_world = G0 @ Matrix.Translation((0, 0, -down))
        r["pod"].hide_render = not bool(carrying)
        r["pod"].matrix_world = G0 @ Matrix.Translation((0, 0, -down - 0.05 - 0.42))


# ------------------------------------------------------------------- the cast


def envelope(u, on, off, quick=0.38, slow=0.8):
    return pulse(u, on, on + quick, off, off + slow)


CART_X = 2.55


class Cast:
    def __init__(self):
        self.people = {}
        self.jobs = []
        tab = tablet_mesh()
        B = lambda b, n: b.build(n)
        orange, violet, teal, white = (pod_batch(c).mesh("pod") for c in (C.orange, C.violet, C.teal, 0x4A90E2))
        self.pods = (orange, violet, teal, white)
        disc = Batch().add(WAFER(loose=True), cyl(0.31, 0.014, 56, 0.004))
        lines = P(0x5B4FB0, 0.3, 0.2)
        for k in range(-2, 3):
            L = 2 * math.sqrt(0.29**2 - (k * 0.105) ** 2)
            disc.box(lines, (k * 0.105, 0, 0.008), (0.009, L, 0.004), 0.001, k=1).box(lines, (0, k * 0.105, 0.008), (L, 0.009, 0.004), 0.001, k=1)
        self.disc = disc.mesh("disc")

        def add(name, look, size, fn, react=None, on=0.25, off=5.0, tablet=False, extra=None, seed=None, relief=False):
            sd = seed if seed is not None else len(self.jobs) * 1.37 + 0.6
            who = Person(name, look, size)
            tb = obj(name + "-tablet", tab) if tablet else None
            self.people[name] = who
            self.jobs.append(dict(name=name, who=who, fn=fn, react=react, on=on, off=off, tablet=tb, extra=extra, seed=sd, size=size, relief=relief))

        W = lambda skin, **k: dict(suit="white", skin=SKINS[skin], **k)
        U = lambda skin, **k: dict(suit="blue", skin=SKINS[skin], tag=0xFFC01F, mask=0xF2F5F8, **k)
        O = lambda skin, **k: dict(suit="orange", skin=SKINS[skin], tag=0x2D7FEA, mask=0xF2F5F8, **k)
        big_cy = (BIG["y0"] + BIG["y1"]) / 2
        hatch = (-AISLE, big_cy - 0.75)
        tx, ty = TABLE

        # --- 1. On the left, at the front: a machine being looked at, and one being mended.
        def tapper(x, y, side, scr, tap=11):
            """Working a tool's screen. side -1: a machine on the left."""
            def fn(t, u, sd, sz):
                p = at(x, y, PI / 2 if side < 0 else -PI / 2, sz, sd, u)
                k = max(0.0, wob(u, tap * 2, sd)) * ramp(wob(u, 3, sd), -0.3, 0.2)
                p.lean = 0.10
                h = loc(p, sz, (side * (AISLE - 0.13 + 0.05 * k * 1.0), scr + 0.10 * wob(u, 5, sd), 1.52 + 0.07 * wob(u, 7, sd)))
                p.rh = h - np.array((0, 0.05, 0))
                p.rel = np.array((0.6, -0.5, -0.8))
                look_at(p, sz, (side * AISLE, scr, 1.5))
                g = ramp(wob(u, 2, sd * 1.9), 0.55, 0.85)
                p.hyaw = mix(p.hyaw, 0.9 * (1 if math.sin(sd * 5) > 0 else -1), g)
                return p
            return fn

        add("left-tapper", W(2), 1.02, tapper(-3.72, 3.5, -1, 3.51), r_cling, on=0.2)

        def reader(x, y, yaw):
            return lambda t, u, sd, sz: tablet_hold(at(x, y, yaw, sz, sd, u), u, sd)

        add("juggler", W(0), 0.97, reader(-3.15, 2.45, PI / 2 - 0.35), self._juggle, on=0.15, off=5.2, tablet=True, relief=True)

        def mender(t, u, sd, sz):
            p = Pose(-3.55, -0.1, PI / 2)
            p.stand(sz, 0.17, 0.25, 0.06)
            p.hip, p.hy, p.lean, p.curl = 0.36, -0.10, 0.34, 0.6
            w = wob(u, 21, sd) * ramp(wob(u, 3, sd), -0.2, 0.3)
            p.rh = np.array((0.14 + 0.02 * w, 0.44, 0.62 + 0.04 * w))
            p.lh = np.array((-0.15, 0.42, 0.55))
            p.hpitch, p.hyaw = -0.25, 0.3 * wob(u, 3, sd) - 0.2
            return p

        add("mender", O(1), 1.0, mender, r_sit, on=0.3, off=4.9)
        B(toolbox(), "toolbox").matrix_world = Matrix.Translation((-2.85, -0.55, 0)) @ Matrix.Rotation(0.5, 4, "Z")
        # The panel being worked on: a dark opening with coloured leads.
        pn = Batch().box(P(C.dark), (-AISLE + 0.03, -0.1, 0.55), (0.05, 0.95, 0.66), 0.02)
        for k, c in enumerate((C.red, C.blue, C.yellow, C.green)):
            pn.add(P(c), sweep([(-AISLE + 0.06, -0.45 + 0.2 * k, 0.82), (-AISLE + 0.12, -0.38 + 0.18 * k, 0.6), (-AISLE + 0.07, -0.3 + 0.15 * k, 0.32)], 0.018, 8))
        pn.box(P(C.white), (-AISLE + 0.34, 0.42, 0.55), (0.62, 0.04, 0.66), 0.015)
        B(pn, "open-panel")

        # --- 2. On the right, at the front: loading a cart.
        self.cart = obj("cart", cart_mesh())
        self.cart_pods = [obj("cart-pod", m) for m in (violet, orange, teal)]

        def pusher(t, u, sd, sz):
            p = at(CART_X, 2.62, PI, sz, sd, u, 0.12)
            p.lean = 0.12
            cy = self._cart_y(t)
            for s, n in ((-1, "lh"), (1, "rh")):
                setattr(p, n, loc(p, sz, (CART_X - s * 0.2, cy + 0.62, 1.0)))
            p.hyaw = -0.85 * ramp(wob(u, 3, 0.4), -0.2, 0.4)
            p.hpitch = 0.05 * wob(u, 11, sd)
            return p

        add("pusher", W(3), 1.03, pusher, self._chase, on=0.35, off=5.4)

        def chatter(t, u, sd, sz):
            p = tablet_hold(at(1.50, 1.95, -PI / 2 - 0.62, sz, sd, u), u, sd, 0.2)
            g = wob(u, 9, sd)
            on = ramp(wob(u, 3, sd + 0.6), -0.4, 0.1)
            p.rh = mix(p.rh, np.array((0.40 + 0.06 * g, 0.26, 1.14 + 0.10 * wob(u, 7, sd))), on)
            p.hpitch = mix(p.hpitch, 0.05 * wob(u, 13, sd), on)
            p.hyaw = mix(p.hyaw, 0.05, on)
            return p

        add("chatter", W(1), 0.96, chatter, r_brace, on=0.3, off=4.9, tablet=True)

        def shelver(t, u, sd, sz):
            p = at(3.35, -0.35, -PI / 2, sz, sd, u, 0.14)
            k = 0.5 - 0.5 * math.cos(TAU * 3 * u / FOLK.period)
            p.lean = 0.04 + 0.12 * k
            y, z = mix(0.33, 0.46, k), mix(1.02, 1.30, k)
            p.lh, p.rh = np.array((-0.235, y, z)), np.array((0.235, y, z))
            p.hpitch, p.hyaw = -0.12, 0.35 * wob(u, 3, 1)
            return p

        def hugpod(b, u, sd, sz):
            q = r_duck(b, u, sd, sz)
            q.hip, q.lean, q.curl = 0.52, 0.28, 0.5
            q.lh, q.rh = np.array((-0.225, 0.33, 0.83)), np.array((0.225, 0.33, 0.83))
            q.hyaw, q.hpitch = 0.7 * math.sin(u * 2.4), 0.3
            return q

        self.held_pod = obj("held-pod", teal)
        add("shelver", W(4), 1.0, shelver, hugpod, on=0.3, off=4.8, extra=self._hold(self.held_pod, -0.17))

        # --- 3. In the middle: the inspection table.
        def presenter(t, u, sd, sz):
            p = at(tx - 1.42, ty - 0.12, -PI / 2 + 0.05, sz, sd, u)
            g = ramp(wob(u, 4, sd), -0.35, 0.2)
            p.lean = 0.14 * g
            p.rh = mix(np.array((0.24, 0.30, 1.02 + 0.08 * wob(u, 9, sd))), np.array((0.12, 0.47, 1.17 + 0.05 * wob(u, 9, sd))), g)
            p.lh = np.array((-0.22, 0.24 + 0.05 * wob(u, 7, sd), 0.98 + 0.07 * wob(u, 7, sd)))
            p.hpitch, p.hyaw = -0.16 * g + 0.05 * wob(u, 11, sd), 0.32 * wob(u, 4, sd + 1)
            return p

        add("presenter", W(2, brow=0x5A3520), 1.04, presenter, r_duck, on=0.3, off=4.9)

        def nithin(t, u, sd, sz):
            p = tablet_hold(at(tx - 0.55, ty + 1.05, PI + 0.06, sz, sd, u), u, sd)
            # Now and then he looks straight up toward the camera.
            g = ramp(wob(u, 2, 0.2), 0.55, 0.85)
            p.hpitch = mix(p.hpitch, 0.10, g)
            p.hyaw = mix(p.hyaw, -0.06, g)
            return p

        def grab(b, u, sd, sz):
            """Holds on to the table with both hands and looks at the ceiling."""
            q = shifted(b, 0, 0.12)
            q.stand(sz, 0.2, 0.2, 0.05)
            q.hip, q.lean, q.hy = 0.64, 0.20, -0.05
            w = math.sin(u * 6.4)
            q.side = 0.10 * w
            q.lh, q.rh = np.array((-0.30, 0.36, 0.95)), np.array((0.30, 0.36, 0.95))
            q.hpitch, q.hyaw, q.wide, q.brow = 0.30, 0.55 * math.sin(u * 2.1), 1, 1
            return tremble(q, u, sd)

        self.nithin_tab = True
        add("nithin", W(1, specs=1, band=0xF2B632, tag=0xF2B632, brow=0x15131A), 0.98, nithin, grab, on=0.25, off=5.0, tablet=True, seed=2.2)

        def leaner(t, u, sd, sz):
            p = at(tx + 0.62, ty + 1.08, PI - 0.12, sz, sd, u)
            talk(p, u, sd, 0.5)
            g = ramp(wob(u, 3, sd), 0.0, 0.5)
            p.lh = mix(p.lh, np.array((-0.17, 0.30, 0.93)), 0.0)
            p.hpitch = -0.24 * g
            p.hyaw = 0.45 * wob(u, 3, sd + 2)
            return p

        def huddle(b, u, sd, sz):
            """Shuffles up and hugs Nithin's arm."""
            q = shifted(b, 0.60, -0.02, -0.45)
            q.stand(sz, 0.16, 0.2, 0.04)
            q.hip, q.lean, q.side = 0.66, 0.14, 0.10
            q.lh, q.rh = np.array((0.02, 0.33, 1.10)), np.array((0.20, 0.33, 1.02))
            q.hpitch, q.hroll, q.wide, q.brow = 0.05, 0.18, 1, 1
            q.lid = 1 - 0.85 * pulse(u, 1.2, 1.5, 3.2, 3.6)
            return tremble(q, u, sd)

        add("leaner", W(3), 0.95, leaner, huddle, on=0.55, off=4.9)

        def holder(t, u, sd, sz):
            p = at(tx + 1.55, ty - 0.2, PI / 2 + 0.12, sz, sd, u)
            z = 1.13 + 0.03 * wob(u, 4, sd)
            r = 0.05 * wob(u, 6, sd)
            p.lh, p.rh = np.array((-0.255, 0.33 + r, z)), np.array((0.255, 0.33 - r, z))
            p.hpitch = -0.30 * ramp(wob(u, 3, sd), -0.4, 0.2)
            return p

        self.held_disc = obj("held-disc", self.disc)
        add("holder", W(0), 1.0, holder, r_overhead, on=0.25, off=5.0, extra=self._hold(self.held_disc, 0.03, True), relief=False)
        self.float_disc = obj("float-disc", self.disc)

        # --- 4. At the big machine on the left: the crew in blue.
        def climber(t, u, sd, sz):
            p = at(-AISLE + 0.50, hatch[1] + 0.2, PI / 2, sz, sd, u, 0.12, 0.72)
            w = wob(u, 13, sd)
            p.lean = 0.24
            p.rh = np.array((0.14 + 0.05 * w, 0.44, 1.12 + 0.06 * wob(u, 9, sd)))
            p.lh = np.array((-0.17, 0.42, 1.02 - 0.05 * w))
            p.hpitch, p.hyaw = -0.12, 0.25 * wob(u, 4, sd)
            return p

        def hang_on(b, u, sd, sz):
            q = shifted(b)
            raise_feet(q.stand(sz, 0.14), 0.72)
            q.hip, q.lean, q.hy = 0.60, 0.12, -0.06
            q.z = b.z
            w = math.sin(u * 6)
            q.lh, q.rh = np.array((-0.40, 0.02, 0.92)), np.array((0.40, 0.02, 0.92))
            q.side = 0.12 * w
            q.hyaw, q.hpitch, q.wide, q.brow = -1.0, 0.15, 1, 1
            return tremble(q, u, sd)

        add("climber", U(0), 0.98, climber, hang_on, on=0.2, off=5.0)

        def spotter(t, u, sd, sz):
            p = at(-2.72, hatch[1] + 0.95, PI / 2 + 0.45, sz, sd, u)
            p.rh = np.array((0.26, 0.24 + 0.03 * wob(u, 5, sd), 1.12))
            p.lh = np.array((-0.20, 0.32, 1.06 + 0.05 * wob(u, 7, sd)))
            look_at(p, sz, (-3.9, hatch[1] + 0.2, 1.9))
            return p

        add("spotter", U(4), 1.03, spotter, r_brace, on=0.3, off=4.9)

        def blue_reader(t, u, sd, sz):
            return tablet_hold(at(-2.85, hatch[1] - 0.85, PI / 2 - 0.5, sz, sd, u), u, sd)

        add("blue-lead", U(2), 1.05, blue_reader, r_lookup, on=0.2, off=5.0, tablet=True)

        def kneeler(t, u, sd, sz):
            p = Pose(-3.72, hatch[1] - 1.55, PI / 2)
            p.stand(sz, 0.17, 0.25, 0.06)
            p.hip, p.hy, p.lean, p.curl = 0.38, -0.10, 0.3, 0.5
            w = wob(u, 19, sd)
            p.rh, p.lh = np.array((0.15, 0.40, 0.66 + 0.04 * w)), np.array((-0.15, 0.40, 0.60))
            p.hpitch, p.hyaw = -0.3, -0.5 * ramp(wob(u, 3, sd), 0.1, 0.5)
            return p

        add("kneeler", U(1), 0.97, kneeler, r_duck, on=0.35, off=4.8)
        B(toolbox(), "toolbox-2").matrix_world = Matrix.Translation((-2.95, hatch[1] - 1.75, 0)) @ Matrix.Rotation(1.3, 4, "Z")

        # --- Walkers.
        def walker(pts, start, step=0.62, radius=0.75):
            w = Walker(pts, start, radius, 1, step)
            fn = lambda t, u, sd, sz: w.pose(t, sz)
            fn.walk = w
            return fn

        stack_walk = walker([(-1.95, -1.35), (0.55, -1.35), (0.55, 2.95), (-1.95, 2.95)], (-1.95, 1.0), 0.44, 0.9)

        def stacker(t, u, sd, sz):
            p = stack_walk(t, u, sd, sz)
            p.lh, p.rh = np.array((-0.31, 0.27, 0.86)), np.array((0.05, 0.34, 0.86))
            p.lean = -0.07
            p.side, p.hyaw, p.hroll = 0.13, 0.30, 0.10
            p.hpitch = 0.02
            return p

        def stagger(b, u, sd, sz):
            """Totters about under the stack, and just saves it."""
            w = math.sin(u * 3.9)
            q = shifted(b, 0.20 * w * pulse(u, 0.3, 0.9, 3.8, 4.8), 0.10 * math.sin(u * 2.9))
            q.stand(sz, 0.21, 0.25)
            for k in (0, 1):  # quick little steps
                f = q.feet[k]
                q.feet[k] = (f[0], f[1], 0.06 * max(0, math.sin(u * 15.6 + k * PI)) * pulse(u, 0.3, 0.7, 3.8, 4.6), f[3], 0.0)
            q.hip, q.side, q.lean = 0.68, 0.15 * w, -0.08
            q.lh, q.rh = np.array((-0.31, 0.27, 0.84)), np.array((0.05, 0.34, 0.84))
            q.hyaw, q.hpitch, q.wide, q.brow = 0.25, 0.22, 1, 1
            return tremble(q, u, sd)

        self.stack = [obj("stack-pod", m) for m in (violet, teal, orange)]
        add("stacker", W(0, brow=0x5A3520), 1.0, stacker, stagger, on=0.15, off=5.3, extra=self._stack)

        stride = walker([(-1.75, 8.4), (-0.35, 8.4), (-0.35, 22.5), (-1.75, 22.5)], (-1.75, 11.6), 0.64)

        def strider(t, u, sd, sz):
            p = stride(t, u, sd, sz)
            p.lh = np.array((-0.16, 0.20, 1.0))
            return p

        add("strider", W(4), 1.02, strider, r_run, on=0.25, off=5.5, tablet=True)

        cartwalk = walker([(0.95, 9.4), (2.45, 9.4), (2.45, 20.5), (0.95, 20.5)], (0.95, 11.8), 0.56, 0.75)

        def cartman(t, u, sd, sz):
            p = cartwalk(t, u, sd, sz)
            p.lean = 0.13
            p.lh, p.rh = np.array((-0.2, 0.42, 0.985)), np.array((0.2, 0.42, 0.985))
            p.twist *= 0.3
            return p

        def hold_cart(b, u, sd, sz):
            q = shifted(b)
            q.stand(sz, 0.2, 0.2, 0.1)
            q.hip, q.lean, q.hy = 0.58, 0.22, -0.10
            q.lh, q.rh = np.array((-0.2, 0.42, 0.985)), np.array((0.2, 0.42, 0.985))
            q.hyaw, q.hpitch, q.wide, q.brow = 0.6 * math.sin(u * 2.5), 0.3, 1, 1
            return tremble(q, u, sd)

        self.cart2 = obj("cart-2", cart_mesh())
        self.cart2_pods = [obj("cart2-pod", m) for m in (orange, violet)]
        add("cartman", W(2), 0.99, cartman, hold_cart, on=0.2, off=5.0, extra=self._cart2)

        add("far-a", W(1), 1.0, walker([(-2.0, 25.2), (-0.6, 25.2), (-0.6, 37), (-2.0, 37)], (-2.0, 30)), r_run, on=0.3, off=5.5)
        add("far-b", W(0), 0.97, walker([(0.7, 23.6), (2.2, 23.6), (2.2, 35), (0.7, 35)], (0.7, 26)), r_brace, on=0.25, off=5.0)

        # --- At the tools further down.
        add("right-tapper", W(4), 1.0, tapper(3.72, 7.55, 1, 7.55, 9), r_cling, on=0.3)
        add("right-tapper-2", O(2), 1.03, tapper(3.72, 13.45, 1, 13.45, 13), r_duck, on=0.25)
        add("left-far", W(3), 1.0, tapper(-3.72, 21.2, -1, 21.2, 10), r_cling, on=0.35)

        def pair(x, y, yaw, sd2):
            return lambda t, u, sd, sz: talk(at(x, y, yaw, sz, sd, u), u, sd)

        add("pair-1", O(4), 1.02, pair(3.45, 16.2, -0.25, 0), r_lookup, on=0.3)
        add("pair-2", W(1), 0.96, lambda t, u, sd, sz: tablet_hold(at(3.4, 17.15, PI + 0.2, sz, sd, u), u, sd, 0.4), r_duck, on=0.3, tablet=True)
        add("right-far", W(2), 1.0, tapper(3.72, 25.2, 1, 25.2, 8), r_duck, on=0.3)

        # --- Above it all: an older man in a dark suit, with his tea. The quake does not trouble him.
        g = GALLERY

        def elder(t, u, sd, sz):
            p = at(g["x0"] + 0.42, g["y0"] + 0.46, PI - 0.62, sz, sd, u, 0.10, g["z"] + 0.03)
            q = t - QUAKE
            calm = pulse(q, 0.8, 1.6, 5.2, 6.4)
            sip = max(ramp(wob(u, 2, 1.2), 0.72, 0.95) * (1 - calm), pulse(q, 1.9, 2.7, 3.7, 4.5))
            p.rh = mix(np.array((0.13, 0.27, 1.13)), np.array((0.035, 0.235, 1.375)), sip)
            p.rel = np.array((0.8, -0.3, -0.6))
            p.lh = np.array((-0.20, 0.30, 1.03))
            sweep_ = 0.55 * wob(u, 2, 0.4) + 0.12 * wob(u, 5, 1)
            p.hyaw = mix(sweep_, 0.25 * math.sin(q * 1.1), calm)
            p.hpitch = mix(-0.20 + 0.05 * wob(u, 3, 2), -0.10, max(calm, sip))
            p.brow = 0.8 * pulse(q, 0.5, 0.9, 1.6, 2.2)
            return p

        add("elder", dict(suit="dark", skin=0xEBBE98, elder=1, cuff=1), 1.04, elder, None, extra=self._tea)
        cup = Batch().add(P(0xFFFFFF, 0.2, 0.6), ball(1, (0.05, 0.05, 0.045), 18, 12), (0, 0, 0)).add(P(0xFFFFFF, 0.2, 0.6), cyl(0.05, 0.035, 20, 0.004), (0, 0, 0.02)).add(P(0x9A5B2C, 0.3, 0.3), cyl(0.043, 0.004, 20), (0, 0, 0.039))
        cup.add(P(0x2D7FEA, 0.3, 0.4), cyl(0.0515, 0.01, 20, 0.002), (0, 0, 0.022))
        self.cup = cup.build("cup")

    # ---------------- the cart that rolls away

    def _cart_y(self, t):
        q = t - QUAKE
        rock = 0.05 * wob(FOLK.at(t), 5) * FOLK.rate(t)
        away = 1.05 * pulse(q, 0.35, 1.5, 3.4, 5.6)
        return 1.56 + rock - away + 0.05 * shake(t) * math.sin(q * 9)

    def _chase(self, b, u, sd, sz):
        cy = self._cart_y(QUAKE + u)
        lag = 1.05 * pulse(u, 0.75, 1.9, 3.5, 5.6)
        q = Pose(b.x, 2.62 - lag, b.yaw)
        step = pulse(u, 0.7, 0.9, 5.2, 5.6)
        moving = min(1.0, abs(1.05 * (pulse(u + 0.05, 0.75, 1.9, 3.5, 5.6) - pulse(u - 0.05, 0.75, 1.9, 3.5, 5.6))) * 14)
        q.stand(sz, 0.13, 0.12)
        for k in (0, 1):
            f = q.feet[k]
            s = math.sin(lag * 14 + k * PI)
            q.feet[k] = (f[0], f[1] - 0.14 * math.cos(lag * 14 + k * PI) * moving, 0.09 * max(0, s) * moving * step, f[3], -0.3 * max(0, s) * moving)
        reach = pulse(u, 0.3, 0.6, 1.9, 2.3)
        q.hip, q.lean = 0.72, 0.16 + 0.26 * reach
        hy = cy + 0.62
        for s, n in ((-1, "lh"), (1, "rh")):
            setattr(q, n, mix(loc(q, sz, (CART_X - s * 0.2, hy, 1.0)), np.array((s * 0.22, 0.5, 1.22)), reach))
        q.hyaw, q.hpitch, q.wide, q.brow = 0.0, 0.05, 1, 1
        return q

    # ---------------- the tablet that nearly gets away

    def _juggle(self, b, u, sd, sz):
        q = shifted(b, 0, 0, 0.9)
        q.stand(sz, 0.2, 0.25, 0.04)
        q.hip, q.hx = 0.68, 0.05 * math.sin(u * 6)
        x, y, z = self._tablet_air(u)
        q.rh = np.array((max(0.05, x + 0.13), 0.33, 1.05 + 0.10 * math.sin(u * 8.0)))
        q.lh = np.array((min(-0.05, x - 0.13), 0.33, 1.05 - 0.10 * math.sin(u * 8.0)))
        hug = ramp(u, 3.3, 3.7)
        q.rh, q.lh = mix(q.rh, np.array((0.07, 0.24, 1.10)), hug), mix(q.lh, np.array((-0.10, 0.24, 0.99)), hug)
        q.hpitch = 0.5 * (z - 1.25) * (1 - hug) - 0.15 * hug
        q.hyaw, q.wide, q.brow = -0.6 * x, 1, 1
        return tremble(q, u, sd)

    @staticmethod
    def _tablet_air(u):
        """Where the tablet is while it hops from hand to hand: across, height."""
        k = pulse(u, 0.35, 0.5, 3.3, 3.6)
        hop = abs(math.sin((u - 0.4) * 4.0))
        return 0.13 * math.sin((u - 0.4) * 4.0) * k, 0.33, 1.14 + 0.50 * hop * k

    # ---------------- things held

    def _hold(self, o, dz, flat=False):
        def fn(job, p, t):
            who = job["who"]
            a, b = who.hand_m[0].translation, who.hand_m[1].translation
            m = (a + b) / 2
            c, s = math.cos(p.yaw), math.sin(p.yaw)
            f = Vector((-s, c, 0))
            m = m + f * 0.06
            roll = math.atan2(b.z - a.z, max(0.05, (b - a).length))
            o.matrix_world = Matrix.Translation(m + Vector((0, 0, dz))) @ Matrix.Rotation(p.yaw, 4, "Z") @ Matrix.Rotation(-roll, 4, "Y") @ Matrix.Rotation(0.28 if flat else 0.0, 4, "X")
        return fn

    def _stack(self, job, p, t):
        who = job["who"]
        a, b = who.hand_m[0].translation, who.hand_m[1].translation
        c, s = math.cos(p.yaw), math.sin(p.yaw)
        m = (a + b) / 2 + Vector((-s, c, 0)) * 0.10
        q = t - QUAKE
        k = pulse(q, 0.2, 0.9, 3.9, 6.0)
        u = FOLK.at(t)
        side = 0.012 * wob(u, 17) * FOLK.rate(t) + k * 0.115 * math.sin(q * 3.9 - 0.7)
        fore = 0.010 * wob(u, 13, 1) * FOLK.rate(t) + k * 0.045 * math.sin(q * 5.1)
        M = Matrix.Translation(m + Vector((0, 0, -0.05))) @ Matrix.Rotation(p.yaw, 4, "Z") @ Matrix.Scale(0.8, 4)
        for i, o in enumerate(self.stack):
            M = M @ Matrix.Rotation(side, 4, "Y") @ Matrix.Rotation(fore, 4, "X")
            o.matrix_world = M @ Matrix.Rotation(0.06 * (-1) ** i, 4, "Z")
            M = M @ Matrix.Translation((0, 0, 0.415))

    def _cart2(self, job, p, t):
        c, s = math.cos(p.yaw), math.sin(p.yaw)
        ahead = 1.08 * job["size"]
        M = Matrix.Translation((p.x - s * ahead, p.y + c * ahead, 0)) @ Matrix.Rotation(p.yaw, 4, "Z")
        self.cart2.matrix_world = M
        for k, o in enumerate(self.cart2_pods):
            o.matrix_world = M @ Matrix.Translation((0, -0.24 + 0.48 * k, 0.31))

    def _tea(self, job, p, t):
        who = job["who"]
        c, s = math.cos(p.yaw), math.sin(p.yaw)
        at_ = who.hand_m[1] @ Vector((0, 0, 0.055))
        r = Vector((c, s, 0))
        f = Vector((-s, c, 0))
        tip = ramp((at_.z - who.root_m.translation.z) / 1.04, 1.30, 1.40) * 0.5
        rattle = 0.006 * shake(t) * math.sin(t * 50)
        self.cup.matrix_world = Matrix.Translation(at_ - r * 0.055 + f * 0.02 + Vector((0, 0, 0.02 + rattle))) @ Matrix.Rotation(p.yaw, 4, "Z") @ Matrix.Rotation(tip, 4, "X")

    # ---------------- one frame

    def pose_of(self, job, t):
        q = t - QUAKE
        u = FOLK.at(t)
        sd, sz = job["seed"], job["size"]
        p = job["fn"](t, u, sd, sz)
        # Everyone jumps a little at the first jolt.
        if job["react"]:
            k = envelope(q, job["on"], job["off"])
            if k > 0:
                p = blend(p, job["react"](job["fn"](t, u, sd, sz), q, sd, sz), k)
            if job["relief"]:
                k = envelope(q, job["off"] + 0.1, job["off"] + 1.1, 0.45, 0.6)
                if k > 0:
                    p = blend(p, r_relief(p, q, sd, sz), k)
            h = 0.085 * math.sin(PI * min(1, max(0, (q - job["on"] * 0.4) / 0.32)))
            if h > 1e-4:
                p.hip += h
                p.feet = [(f[0], f[1], f[2] + h * 0.95 * sz, f[3], f[4] - 0.4 * h / 0.085) for f in p.feet]
                p.wide = max(p.wide, h / 0.085)
        # Blinks.
        b = (t + sd * 1.9) % (LOOP / round(LOOP / (3.1 + (sd * 0.7) % 1.7)))
        if b < 0.16 and p.wide < 0.5:
            p.lid *= 1 - math.sin(PI * b / 0.16)
        return p

    def update(self, t):
        q = t - QUAKE
        for job in self.jobs:
            p = self.pose_of(job, t)
            who = job["who"]
            who.update(p)
            job["pose"] = p
            if job["tablet"]:
                self._tablet(job, p, t)
            if job["extra"]:
                job["extra"](job, p, t)
        cy = self._cart_y(t)
        M = Matrix.Translation((CART_X, cy, 0)) @ Matrix.Rotation(PI, 4, "Z")
        self.cart.matrix_world = M
        jig = shake(t)
        for k, (o, (x, y, z)) in enumerate(zip(self.cart_pods, ((0.02, -0.26, 0.31), (-0.02, 0.24, 0.31), (0.0, -0.10, 0.725)))):
            top = 1 if k == 2 else 0
            o.matrix_world = M @ Matrix.Translation((x, y, z + 0.02 * jig * abs(math.sin(t * 19 + k)))) @ Matrix.Rotation(0.12 * k - 0.1 + 0.25 * top * jig * math.sin(t * 7), 4, "Z") @ Matrix.Rotation(0.10 * top * jig * math.sin(t * 11), 4, "Y")
        # The wafer that floats over the table's light ring.
        u = FOLK.at(t)
        tilt = 0.50 + 0.05 * wob(u, 5) + 0.35 * jig * math.sin(q * 11)
        self.float_disc.matrix_world = Matrix.Translation((TABLE[0] + 0.05 * jig * math.sin(q * 13), TABLE[1], 1.19 + 0.025 * wob(u, 6))) @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Rotation(0.12 * wob(u, 4, 1), 4, "Y") @ Matrix.Rotation(TAU * 2 * u / FOLK.period, 4, "Z")

    def _tablet(self, job, p, t):
        who, o, sz = job["who"], job["tablet"], job["size"]
        q = t - QUAKE
        c, s = math.cos(p.yaw), math.sin(p.yaw)
        r, f = Vector((c, s, 0)), Vector((-s, c, 0))
        h = who.hand_m[0] @ Vector((0, 0, 0.05))
        walk = job["name"] == "strider"
        base = Matrix.Translation(h + r * (0.10 if not walk else 0.03) * sz + f * 0.035 * sz + Vector((0, 0, 0.06 * sz))) @ Matrix.Rotation(p.yaw, 4, "Z") @ Matrix.Rotation(-0.85, 4, "X")
        if job["react"] is not None and job["name"] == "juggler" and 0.3 < q < 4.0:
            k = pulse(q, 0.3, 0.45, 3.4, 3.9)
            x, y, z = self._tablet_air(q)
            a = who.root_m @ Vector((x, y, z))
            spin = Matrix.Translation(a) @ Matrix.Rotation(p.yaw + 2.2 * math.sin(q * 4), 4, "Z") @ Matrix.Rotation(-0.6 + 0.9 * math.sin(q * 6.5), 4, "X") @ Matrix.Rotation(0.9 * math.sin(q * 4.0), 4, "Y")
            base = base.lerp(spin, k)
        o.matrix_world = base @ Matrix.Scale(sz, 4)
