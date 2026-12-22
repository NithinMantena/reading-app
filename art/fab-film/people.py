"""The figures: simple moulded toy people with ordinary proportions (about five heads tall), posed
by where their hips, hands and feet are. Arms and legs bend smoothly, with no visible joints.

Local space of a figure: x to its right, y the way it faces, z up; metres for a 1.68 m person."""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from geom import Batch, ball, cyl, lathe, mat, mix, obj, rbox, sweep, torus

THIGH, SHIN, ANKLE = 0.37, 0.36, 0.085
UPPER, FORE = 0.255, 0.235
SPINE = 0.49
SHOULDER = (0.158, 0.0, -0.085)  # from the neck
HEAD_UP = 0.170
HIP_X = 0.088

SUITS = {
    "white": dict(suit=0xEBEEF3, seam=0xB4BFCE, glove=0x8FC1F2, boot=0xE4E8EE, sole=0x8E98A8, band=None),
    "blue": dict(suit=0x3F8FE0, seam=0x2A6DB8, glove=0xF4F6F9, boot=0x3578C4, sole=0x24406B, band=None),
    "orange": dict(suit=0xF58A33, seam=0xCB6A1C, glove=0xF4F6F9, boot=0xD97523, sole=0x6B3A17, band=None),
    "dark": dict(suit=0x22304F, seam=0x182340, glove=None, boot=0x17181C, sole=0x0C0C0F, band=None),
}
SKINS = [0xE8B48C, 0xC98A5C, 0xF0C6A2, 0x8E5B3A, 0xD9A074]


def _m(name, c, rough=0.42, coat=0.3):
    return mat(f"toy-{name}-{c:06x}", c, rough=rough, coat=coat)


def rounded_rect(w, h, r, n=5):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n):
            a = math.radians(a0 + 90 * i / (n - 1))
            pts.append((cx + r * math.cos(a), 0, cz + r * math.sin(a)))
    return pts


def head_mesh(look):
    b = Batch()
    s = SUITS[look["suit"]]
    skin = _m("skin", look["skin"], 0.5, 0.15)
    if look.get("elder"):
        hair = _m("hair", 0xF2F2EF, 0.6, 0.05)
        b.add(skin, ball(1, (0.142, 0.15, 0.17), 32, 20, 0.95), (0, 0, 0))
        b.add(skin, cyl(0.062, 0.12, 20), (0, -0.01, -0.17))
        for sx in (-1, 1):
            b.add(skin, ball(1, (0.018, 0.03, 0.036), 14, 10), (sx * 0.146, 0.0, -0.005))
            b.add(hair, ball(1, (0.032, 0.07, 0.075), 16, 10), (sx * 0.128, -0.035, 0.05))
        b.add(hair, ball(1, (0.155, 0.15, 0.135), 32, 18, 0.95), (0, -0.045, 0.068))
        # A side parting: a low soft wave across the brow.
        b.add(hair, ball(1, (0.10, 0.055, 0.04), 20, 12), (0.035, 0.075, 0.135), (0, 0.22, 0))
        b.add(hair, ball(1, (0.05, 0.05, 0.035), 18, 10), (-0.085, 0.065, 0.125), (0, -0.5, 0))
        b.add(skin, ball(1, (0.022, 0.028, 0.026), 14, 10), (0, 0.158, -0.018))
        smile = [(x, 0.142 - x * x * 3.2, -0.083 + x * x * 9) for x in np.linspace(-0.042, 0.042, 9)]
        b.add(_m("mouth", 0x7C3F34), sweep(smile, 0.0045, 8))
        frame = mat("specs-elder", 0x2B2B30, rough=0.25, metal=0.6)
        for sx in (-1, 1):
            b.add(frame, sweep(rounded_rect(0.076, 0.052, 0.018), 0.0045, 8, closed=True), (sx * 0.052, 0.158, 0.026))
            b.add(frame, sweep([(sx * 0.09, 0.155, 0.032), (sx * 0.142, 0.08, 0.034), (sx * 0.15, 0.0, 0.03)], 0.004, 8))
        b.add(frame, sweep([(-0.015, 0.16, 0.034), (0, 0.166, 0.038), (0.015, 0.16, 0.034)], 0.004, 8))
        return b.mesh("head-elder")
    suit = _m("suit", s["suit"])
    seam = _m("seam", s["seam"])
    b.add(suit, ball(1, (0.172, 0.18, 0.187), 36, 22, 0.96), (0, 0, 0.0))
    # The hood's skirt, tucked over the shoulders.
    b.add(suit, lathe([(0.10, -0.12), (0.128, -0.152), (0.146, -0.178), (0.152, -0.196), (0.142, -0.208), (0.09, -0.21)], 32, (1, 0.9)))
    b.add(skin, ball(1, (0.133, 0.115, 0.112), 30, 18), (0, 0.082, 0.008))
    rim = [(0.126 * math.cos(a), 0.128 - 0.012 * abs(math.cos(a)), 0.008 + 0.108 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    b.add(suit, sweep(rim, 0.0165, 10, closed=True))
    # A seam over the crown.
    b.add(seam, sweep([(0, 0.176 * math.cos(a), 0.185 * math.sin(a)) for a in np.linspace(0.75, 2.9, 24)], 0.0042, 6))
    mask = _m("mask", look.get("mask", 0xA9D3F2), 0.65, 0.0)
    b.add(mask, ball(1, (0.108, 0.108, 0.063), 28, 16, 0.86), (0, 0.098, -0.052))
    for z in (-0.036, -0.062):
        b.add(_m("maskline", 0x86B7DC, 0.7, 0), sweep([(0.098 * math.sin(a), 0.098 + 0.109 * math.cos(a), z) for a in np.linspace(-1.05, 1.05, 14)], 0.0026, 6))
    if look.get("specs"):
        hair = _m("hair", 0x15131A, 0.55, 0.15)
        for i, (x, z, r) in enumerate([(-0.088, 0.066, 0.021), (-0.055, 0.092, 0.026), (-0.012, 0.098, 0.028), (0.034, 0.096, 0.027), (0.074, 0.078, 0.023)]):
            b.add(hair, ball(r, (1.1, 0.8, 0.95), 14, 10), (x, 0.158 - abs(x) * 0.28, z))
        frame = mat("specs-blue", 0x1F45D8, rough=0.25, coat=0.6)
        for sx in (-1, 1):
            b.add(frame, sweep(rounded_rect(0.088, 0.066, 0.02), 0.0088, 10, closed=True), (sx * 0.053, 0.203, 0.026), (0, 0, -sx * 0.16))
            b.add(frame, sweep([(sx * 0.097, 0.192, 0.034), (sx * 0.118, 0.152, 0.034)], 0.0075, 8))
        b.add(frame, sweep([(-0.013, 0.208, 0.036), (0, 0.212, 0.039), (0.013, 0.208, 0.036)], 0.0075, 8))
    return b.mesh("head")


def eyes_mesh(look):
    b = Batch()
    dark = mat("eye", 0x15161B, rough=0.12, coat=0.8)
    glint = mat("glint", 0xFFFFFF, emit=1.0)
    y = 0.147 if look.get("elder") else 0.187
    for sx in (-1, 1):
        b.add(dark, ball(1, (0.0185, 0.012, 0.0265), 18, 12), (sx * 0.052, y, 0))
        b.add(glint, ball(0.0062, (1, 0.7, 1), 10, 8), (sx * 0.052 + 0.007, y + 0.0105, 0.0105))
    return b.mesh("eyes")


def brow_mesh(look, sx):
    c = 0xDCDCD8 if look.get("elder") else look.get("brow", 0x2A1D18)
    y = 0.143 if look.get("elder") else 0.176
    b = Batch().add(_m("brow", c, 0.6, 0), sweep([(-0.025, -0.004, -0.003), (-0.009, 0.001, 0.003), (0.009, 0.001, 0.003), (0.025, -0.004, -0.003)], [0.0052, 0.0075, 0.0075, 0.0052], 8))
    me = b.mesh("brow")
    return me, Vector((sx * 0.054, y, 0))


def hand_mesh(look, side):
    s = SUITS[look["suit"]]
    m = _m("skin", look["skin"], 0.5, 0.15) if s["glove"] is None else _m("glove", s["glove"], 0.5, 0.2)
    b = Batch().add(m, ball(1, (0.036, 0.046, 0.056), 18, 12, 0.92), (0, 0.004, 0.047))
    b.add(m, ball(1, (0.017, 0.019, 0.036), 12, 8), (-side * 0.024, 0.036, 0.042), (-0.5, 0, 0))
    b.add(m, cyl(0.043 if s["glove"] else 0.036, 0.03, 16, 0.008), (0, 0, 0.004))
    if look.get("cuff"):
        b.add(_m("shirt", 0xFBFBFA), cyl(0.048, 0.02, 16, 0.006), (0, 0, -0.012))
    return b.mesh("hand")


def boot_mesh(look):
    s = SUITS[look["suit"]]
    m, sole = _m("boot", s["boot"]), _m("sole", s["sole"], 0.6, 0)
    b = Batch().add(m, ball(1, (0.057, 0.118, 0.066), 22, 14, 0.82), (0, 0.042, 0.066))
    b.add(m, cyl(0.062, 0.09, 20, 0.015), (0, -0.012, 0.10))
    b.add(sole, lathe([(0, 0), (0.94, 0), (1, 0.009), (1, 0.021), (0.94, 0.03), (0, 0.03)], 26, (0.058, 0.121)), (0, 0.042, 0))
    return b.mesh("boot")


def bezier_joint(a, b, c, k=0.5, cap=0.06, n=5):
    """a to c by way of b, with the corner at b rounded off."""
    p, q = b + (a - b) * k, b + (c - b) * k
    d = (b - a) / (np.linalg.norm(b - a) + 1e-9)
    out = [a - d * cap, a - d * cap * 0.72, a, mix(a, p, 0.5)]
    for t in np.linspace(0, 1, n):
        out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    out += [mix(q, c, 0.5), mix(q, c, 0.8), c, c]
    return np.array(out)


def two_bone(a, c, l1, l2, pole):
    """Where the middle joint goes, and the end pulled back within reach."""
    d = c - a
    L = np.linalg.norm(d) + 1e-9
    reach = (l1 + l2) * 0.995
    if L > reach:
        c = a + d * reach / L
        d, L = c - a, reach
    L = max(L, abs(l1 - l2) + 0.02)
    u = d / (np.linalg.norm(d) + 1e-9)
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(0.0, l1 * l1 - x * x))
    p = pole - u * pole.dot(u)
    p /= np.linalg.norm(p) + 1e-9
    return a + u * x + p * h, c


TORSO = [  # share of the spine, half width, half depth
    (-0.17, 0.055, 0.05),
    (-0.13, 0.118, 0.10),
    (-0.05, 0.158, 0.13),
    (0.08, 0.166, 0.134),
    (0.26, 0.160, 0.128),
    (0.46, 0.166, 0.130),
    (0.66, 0.176, 0.130),
    (0.80, 0.166, 0.120),
    (0.91, 0.138, 0.104),
    (1.0, 0.09, 0.08),
    (1.05, 0.05, 0.05),
]
SEG_T, SEG_L = 24, 14
ARM_R = [0.012, 0.045, 0.067, 0.069, 0.065, 0.062, 0.060, 0.059, 0.059, 0.059, 0.057, 0.050, 0.030]
LEG_R = [0.02, 0.07, 0.096, 0.097, 0.090, 0.086, 0.084, 0.083, 0.083, 0.085, 0.086, 0.074, 0.040]


def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    if axis == "x":
        return np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
    if axis == "y":
        return np.array(((c, 0, s), (0, 1, 0), (-s, 0, c)))
    return np.array(((c, -s, 0), (s, c, 0), (0, 0, 1)))


class Pose:
    """Everything that says how a figure stands. Feet are in the world (they stay put); the rest is local."""

    __slots__ = ("x", "y", "z", "yaw", "hip", "hx", "hy", "lean", "side", "twist", "curl", "hyaw", "hpitch", "hroll", "lh", "rh", "lel", "rel", "feet", "wide", "lid", "brow", "browtilt")

    def __init__(self, x=0.0, y=0.0, yaw=0.0, **k):
        self.x, self.y, self.z, self.yaw = x, y, 0.0, yaw
        self.hip, self.hx, self.hy = 0.80, 0.0, 0.0
        self.lean = self.side = self.twist = self.curl = 0.0
        self.hyaw = self.hpitch = self.hroll = 0.0
        self.lh, self.rh = np.array((-0.245, 0.05, 0.80)), np.array((0.245, 0.05, 0.80))
        self.lel, self.rel = np.array((-0.35, -1.0, -0.2)), np.array((0.35, -1.0, -0.2))
        self.feet = None  # [(x, y, z, yaw, pitch)] for left and right, in the world
        self.wide, self.lid, self.brow, self.browtilt = 0.0, 1.0, 0.0, 0.0
        for n, v in k.items():
            setattr(self, n, np.array(v, float) if isinstance(v, (tuple, list)) else v)

    def stand(self, size, spread=0.115, out=0.12, stagger=0.0):
        """Feet flat under the body."""
        c, s = math.cos(self.yaw), math.sin(self.yaw)
        self.feet = []
        for sx in (-1, 1):
            lx, ly = sx * spread * size, -sx * stagger * size
            self.feet.append((self.x + lx * c - ly * s, self.y + lx * s + ly * c, 0.0, self.yaw - sx * out, 0.0))
        return self


def blend(a, b, k):
    """Pose a turning into pose b. Feet lift a little as they change place."""
    if k <= 0:
        return a
    if k >= 1:
        return b
    p = Pose()
    for n in Pose.__slots__:
        if n == "feet":
            continue
        va, vb = getattr(a, n), getattr(b, n)
        if n == "yaw":
            p.yaw = va + ((vb - va + math.pi) % (2 * math.pi) - math.pi) * k
        else:
            setattr(p, n, va + (vb - va) * k)
    p.feet = []
    for i, (fa, fb) in enumerate(zip(a.feet, b.feet)):
        kk = min(1, max(0, k * 1.6 - 0.6 * i))
        far = math.hypot(fa[0] - fb[0], fa[1] - fb[1])
        lift = 4 * kk * (1 - kk) * min(0.09, far * 0.35)
        yaw = fa[3] + ((fb[3] - fa[3] + math.pi) % (2 * math.pi) - math.pi) * kk
        p.feet.append((mix(fa[0], fb[0], kk), mix(fa[1], fb[1], kk), mix(fa[2], fb[2], kk) + lift, yaw, mix(fa[4], fb[4], kk)))
    return p


class Person:
    def __init__(self, name, look, size=1.0):
        self.name, self.look, self.size = name, look, size
        s = SUITS[look["suit"]]
        self.head = obj(name + "-head", head_mesh(look))
        self.eyes = obj(name + "-eyes", eyes_mesh(look))
        self.brows = [(obj(name + "-brow", me), at) for me, at in (brow_mesh(look, -1), brow_mesh(look, 1))]
        self.hands = [obj(name + "-hand", hand_mesh(look, sx)) for sx in (-1, 1)]
        boot = boot_mesh(look)
        self.boots = [obj(name + "-boot", boot) for _ in range(2)]
        self._body(s)
        self._badge()
        self.chest_m = Matrix()
        self.hand_m = [Matrix(), Matrix()]
        self.root_m = Matrix()

    def _body(self, s):
        look = self.look
        suit, seam = _m("suit", s["suit"]), _m("seam", s["seam"])
        band = _m("band", look["band"]) if look.get("band") else suit
        legs = _m("suit", look["legs"]) if look.get("legs") else suit
        nT, nL = len(TORSO), len(ARM_R)
        faces, mi = [], []

        def tube(base, rings, seg, pick):
            for i in range(rings - 1):
                for j in range(seg):
                    j2 = (j + 1) % seg
                    faces.append([base + i * seg + j, base + i * seg + j2, base + (i + 1) * seg + j2, base + (i + 1) * seg + j])
                    mi.append(pick(i, j))

        # Slots: 0 suit, 1 seam, 2 arm band, 3 legs
        tube(0, nT, SEG_T, lambda i, j: 3 if i < 2 and look.get("legs") else 0)
        self.at = [nT * SEG_T + k * nL * SEG_L for k in range(4)]
        for k in range(4):
            tube(self.at[k], nL, SEG_L, (lambda i, j: 2 if i == 3 else (1 if i == nL - 3 and s["glove"] else 0)) if k < 2 else (lambda i, j: 1 if i == nL - 3 and s["glove"] else 3))
        self.nv = nT * SEG_T + 4 * nL * SEG_L
        me = bpy.data.meshes.new(self.name + "-body")
        me.from_pydata([(0, 0, 0)] * self.nv, [], faces)
        for m in (suit, seam, band, legs):
            me.materials.append(m)
        me.polygons.foreach_set("material_index", mi)
        me.polygons.foreach_set("use_smooth", [True] * len(faces))
        self.body = obj(self.name + "-body", me)

    def _badge(self):
        """What sits on the chest: a zip and a pocket badge, or a shirt front and tie."""
        b = Batch()
        look = self.look
        if look.get("elder"):
            shirt = _m("shirt", 0xFBFBFA)
            tie = _m("tie", 0xC9252F, 0.5, 0.1)
            b.add(shirt, ball(1, (0.066, 0.028, 0.15), 20, 14, 0.8), (0, 0.108, 0.075))
            b.add(tie, ball(1, (0.019, 0.016, 0.02), 12, 8), (0, 0.137, 0.165))
            b.add(tie, sweep([(0, 0.137, 0.155), (0, 0.141, 0.08), (0, 0.142, 0.0), (0, 0.138, -0.045)], [(0.012, 0.007), (0.021, 0.008), (0.028, 0.008), (0.008, 0.006)], 10))
            lapel = _m("lapel", 0x2C3E66)
            for sx in (-1, 1):
                b.add(lapel, sweep([(sx * 0.07, 0.092, 0.205), (sx * 0.074, 0.124, 0.12), (sx * 0.045, 0.142, 0.02), (sx * 0.012, 0.142, -0.07)], [(0.02, 0.012), (0.03, 0.013), (0.026, 0.012), (0.012, 0.008)], 10))
            b.add(_m("shirt", 0xFBFBFA), rbox((0.05, 0.012, 0.018), 0.005), (-0.105, 0.127, 0.10), (0, 0, 0.35))
        else:
            s = SUITS[look["suit"]]
            seam = _m("seam", s["seam"])
            b.add(seam, sweep([(0.0, 0.106, 0.17), (0, 0.127, 0.10), (0, 0.1325, 0.02), (0, 0.1315, -0.08), (0, 0.135, -0.17)], 0.0055, 8))
            tag = look.get("tag", 0x49A5F0)
            b.add(_m("card", 0xFFFFFF, 0.4, 0.3), rbox((0.062, 0.012, 0.078), 0.008), (-0.085, 0.133, 0.055), (0, 0, 0.18))
            b.add(_m("tag", tag), rbox((0.062, 0.014, 0.026), 0.006), (-0.085, 0.134, 0.082), (0, 0, 0.18))
        self.badge = b.build(self.name + "-badge")

    def update(self, p):
        size = self.size
        R0 = rot("z", p.yaw)
        root = np.array((p.x, p.y, p.z))
        W = lambda v: root + (R0 @ v) * size
        Ri = R0.T
        ankles, boots = [], []
        for f in p.feet:
            fr = rot("z", f[3] - p.yaw) @ rot("x", f[4])
            g = Ri @ (np.array((f[0], f[1], f[2])) - root) / size
            # Pitch turns about the ball of the foot when positive (heel up).
            piv = np.array((0, 0.10, 0.0)) if f[4] < 0 else np.array((0, -0.05, 0.0))
            org = g + rot("z", f[3] - p.yaw) @ piv - fr @ piv
            boots.append((org, fr))
            ankles.append(org + fr @ np.array((0, -0.012, ANKLE + 0.03)))
        hip = np.array((p.hx, p.hy, p.hip))
        for a, sx in zip(ankles, (-1, 1)):
            flat = math.hypot(hip[0] + sx * HIP_X - a[0], hip[1] - a[1])
            hip[2] = min(hip[2], a[2] + math.sqrt(max(0.02, ((THIGH + SHIN) * 0.988) ** 2 - flat * flat)))
        Rs = rot("y", p.side) @ rot("x", -p.lean)
        up = Rs @ np.array((0, 0, 1.0))
        fwd = Rs @ np.array((0, 1.0, 0))
        neck = hip + up * SPINE + fwd * (p.curl * 0.12)
        mid = hip + up * SPINE * 0.5 - fwd * (p.curl * 0.05)
        V = np.empty((self.nv, 3))
        ang = np.linspace(0, 2 * math.pi, SEG_T, endpoint=False)
        ca = np.sign(np.cos(ang)) * np.abs(np.cos(ang)) ** 0.88
        sa = np.sign(np.sin(ang)) * np.abs(np.sin(ang)) ** 0.88
        for i, (u, rx, ry) in enumerate(TORSO):
            uu = min(1.0, max(0.0, u))
            c = (1 - uu) ** 2 * hip + 2 * uu * (1 - uu) * mid + uu * uu * neck
            t = 2 * (1 - uu) * (mid - hip) + 2 * uu * (neck - mid)
            t /= np.linalg.norm(t)
            c = c + t * ((u - uu) * SPINE)
            x = rot("z", p.twist * uu) @ np.array((1.0, 0, 0))
            x = x - t * x.dot(t)
            x /= np.linalg.norm(x)
            y = np.cross(t, x)
            V[i * SEG_T : (i + 1) * SEG_T] = c + np.outer(ca * rx, x) + np.outer(sa * ry, y)
            if abs(u - 0.66) < 1e-6:
                chest = (c, np.stack([x, y, t], 1))
        # Chest frame at the top of the spine, for the shoulders.
        Ct = neck
        Cr = chest[1]
        ang = np.linspace(0, 2 * math.pi, SEG_L, endpoint=False)
        cl, sl = np.cos(ang), np.sin(ang)

        def limb(at, a, b, c, radii, k):
            P = bezier_joint(a, b, c, k, radii[2] * 0.95)
            T = np.gradient(P, axis=0)
            T[-1] = T[-2] = P[-2] - P[-3]
            T /= np.linalg.norm(T, axis=1, keepdims=True)
            x = np.cross(T[0], (0.03, 0.05, 1.0) if abs(T[0][2]) < 0.8 else (0.1, 1.0, 0))
            for i in range(len(P)):
                x = x - T[i] * x.dot(T[i])
                x /= np.linalg.norm(x)
                y = np.cross(T[i], x)
                V[at + i * SEG_L : at + (i + 1) * SEG_L] = P[i] + radii[i] * (np.outer(cl, x) + np.outer(sl, y))
            return T[-1]

        for k, (sx, tgt, pole) in enumerate(((-1, p.lh, p.lel), (1, p.rh, p.rel))):
            sh = Ct + Cr @ np.array((sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
            el, wr = two_bone(sh, np.array(tgt, float), UPPER, FORE, np.array(pole, float))
            inner = sh - Cr[:, 0] * sx * 0.035
            d = limb(self.at[k], inner, el, wr, ARM_R, 0.42)
            zc = d
            yc = np.array((0, 1.0, 0.35)) - zc * np.dot((0, 1.0, 0.35), zc)
            if np.linalg.norm(yc) < 0.2:
                yc = np.array((0, 0, 1.0)) - zc * zc[2]
            yc /= np.linalg.norm(yc)
            xc = np.cross(yc, zc)
            self.hand_m[k] = self._place(self.hands[k], W(wr), R0 @ np.stack([xc, yc, zc], 1), size)
        for k, (sx, ank) in enumerate(((-1, ankles[0]), (1, ankles[1]))):
            hj = hip + np.array((sx * HIP_X, 0, -0.01))
            fr = boots[k][1]
            pole = fr @ np.array((sx * 0.12, 1.0, 0.0))
            kn, an = two_bone(hj, ank, THIGH, SHIN, pole)
            limb(self.at[2 + k], hj + np.array((0, 0, 0.03)), kn, an, LEG_R, 0.45)
            shift = an - ank  # out of reach: the boot goes with the leg
            self._place(self.boots[k], W(boots[k][0] + shift), R0 @ fr, size)
        VW = root + (V @ R0.T) * size
        self.body.data.vertices.foreach_set("co", VW.ravel())
        self.body.data.update()
        self.chest_m = self._place(self.badge, W(chest[0]), R0 @ chest[1], size)
        # The head rides on the neck but mostly keeps its own bearing.
        Rh = rot("z", p.hyaw) @ rot("x", p.hpitch) @ rot("y", p.hroll)
        nod = neck + up * 0.05 + Rh @ np.array((0, 0.012, HEAD_UP - 0.05))
        hm = self._place(self.head, W(nod), R0 @ Rh, size * 0.94)
        self.head_m = hm
        e = (1 + 0.38 * p.wide) * 1.0
        self.eyes.matrix_world = hm @ Matrix.Translation((0, 0, 0.026)) @ Matrix.Diagonal((1 + 0.10 * p.wide, 1, max(0.08, p.lid * e), 1))
        for (o, at), sx in zip(self.brows, (-1, 1)):
            o.matrix_world = hm @ Matrix.Translation(at + Vector((0, 0, 0.076 + 0.02 * p.brow))) @ Matrix.Rotation(sx * p.browtilt, 4, "Y")
        self.root_m = Matrix.Translation(Vector(root)) @ Matrix(R0.tolist()).to_4x4() @ Matrix.Scale(size, 4)

    @staticmethod
    def _place(o, at, r, size):
        m = Matrix(((*(r[0] * size), at[0]), (*(r[1] * size), at[1]), (*(r[2] * size), at[2]), (0, 0, 0, 1)))
        o.matrix_world = m
        return m
