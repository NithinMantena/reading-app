"""The soft, pale style: rounded toy people with real faces, in a factory made of a few big shapes.

  python soft.py OUT 1|2|3 [width] [samples]

A person is one seamless suit (parts melted together), a hood, a head and a face. The face is all
settings: eyes, lids, brows and mouth. LOOKS holds everything that differs between versions."""
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from geom import ball, cyl, lathe, obj, rbox, srgb, sweep

PI = math.pi
LOOKS = {
    # fog: what distance turns into. ink: the darkest colour anywhere. pop: the one accent.
    "1": dict(eyes="dots", hood=True, fog=0xE9EDF0, floor=0xD3DAE0, wall=0xC8D2DB, wall2=0xBAC6D1, suit=0xFCFBF8, glove=0xDDE4EA, ink=0x4C5665, pop=0xE2AE9A, robot=0xE7C6B4, light=0xFFF6E8),
    "2": dict(eyes="round", hood=True, fog=0xF3EEE9, floor=0xE0D7CF, wall=0xD8CCC3, wall2=0xCCBEB4, suit=0xFDFBF7, glove=0xEDE2D9, ink=0x5A4C4C, pop=0x9DB8AE, robot=0xB4C8BF, light=0xFFF3DC),
    "3": dict(eyes="round", hood=False, fog=0xEBEFEA, floor=0xD3DAD2, wall=0xC7D0C7, wall2=0xB9C4BA, suit=0xFBFBF6, glove=0xDFE6DC, ink=0x4D5750, pop=0xE8CF9A, robot=0xEAD8AE, light=0xFFF8E4),
}
S = None
CAM = dict(at=(0.0, -4.0, 1.74), down=6.5, lens=40.0, focus=4.0)
NEAR, FAR, TOP, BLUR = 4.4, 17.0, 0.93, 0.42
MADE = {}


def paint(c, glow=0.0, fogged=True):
    key = (c, glow, fogged)
    if key in MADE:
        return MADE[key]
    m = bpy.data.materials.new(f"s{c:06x}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    sh = N("ShaderNodeEmission" if glow else "ShaderNodeBsdfDiffuse")
    sh.inputs[0].default_value = srgb(c)
    if glow:
        sh.inputs[1].default_value = glow
    if fogged:
        cd, mr = N("ShaderNodeCameraData"), N("ShaderNodeMapRange")
        mr.interpolation_type = "SMOOTHSTEP"
        mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value, mr.inputs["To Max"].default_value = NEAR, FAR, TOP
        L(cd.outputs["View Distance"], mr.inputs["Value"])
        f, ms = N("ShaderNodeEmission"), N("ShaderNodeMixShader")
        f.inputs[0].default_value = srgb(S["fog"])
        L(mr.outputs[0], ms.inputs[0])
        L(sh.outputs[0], ms.inputs[1])
        L(f.outputs[0], ms.inputs[2])
        sh = ms
    L(sh.outputs[0], N("ShaderNodeOutputMaterial").inputs[0])
    MADE[key] = m
    return m


def shape(name, material, parts, M=Matrix(), melt=0.0, relax=10):
    """One object from (primitive, place) parts. melt: voxel size that fuses them into one skin."""
    vs, fs, n = [], [], 0
    for prim, at in parts:
        at = at if isinstance(at, Matrix) else Matrix.Translation(at)
        v = np.asarray(prim[0], float)
        A = np.array(at)
        vs.append(v @ A[:3, :3].T + A[:3, 3])
        fs += [[i + n for i in f] for f in prim[1]]
        n += len(v)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in np.concatenate(vs)], [], fs)
    me.materials.append(material)
    o = obj(name, me)
    o.matrix_world = M
    if melt:
        r = o.modifiers.new("melt", "REMESH")
        r.mode, r.voxel_size, r.use_smooth_shade = "VOXEL", melt, True
        s = o.modifiers.new("relax", "SMOOTH")
        s.factor, s.iterations = 0.5, relax
    else:
        for p in me.polygons:
            p.use_smooth = True
    return o


def T(x, y, z):
    return Matrix.Translation((x, y, z))


def bend(a, b, length, way, n=12):
    """A soft limb from a to b: one curve, no hard elbow."""
    a, b, way = Vector(a), Vector(b), Vector(way).normalized()
    d = (b - a).length
    c = (a + b) / 2 + way * math.sqrt(max(0.0, length ** 2 - d ** 2)) * 0.95
    return [tuple(a * (1 - t) ** 2 + c * 2 * t * (1 - t) + b * t * t) for t in np.linspace(0, 1, n)]


# --------------------------------------------------------------------------- the face

HEAD = (0.166, 0.156, 0.186)


def on_face(x, z, lift=0.0):
    a, b, c = HEAD
    y = -b * math.sqrt(max(0.02, 1 - (x / a) ** 2 - (z / c) ** 2))
    n = Vector((x / a ** 2, y / b ** 2, z / c ** 2)).normalized()
    return Vector((x, y, z)) + n * lift, n


def line_on_face(pts, r, lift=0.001):
    P = [tuple(on_face(x, z, lift)[0]) for x, z in pts]
    w = [(r * (0.55 + 0.45 * math.sin(PI * i / (len(P) - 1))),) * 2 for i in range(len(P))]
    return sweep(P, w, seg=10)


def patch(outline, lift):
    """A flat drawn shape laid onto the curve of the head."""
    P = np.array(outline, float)
    c = P.mean(0)
    rings, n = 7, len(P)
    vs = [tuple(on_face(*c, lift)[0])]
    for k in range(1, rings + 1):
        for p in P:
            q = c + (p - c) * k / rings
            vs.append(tuple(on_face(*q, lift if k < rings else -0.004)[0]))
    fs = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
    for k in range(rings - 1):
        for i in range(n):
            a, b = 1 + k * n + i, 1 + k * n + (i + 1) % n
            fs.append([a, a + n, b + n, b])
    return np.array(vs), fs, None


def oval(x, z, rx, rz, n=40, turn=0.0, power=1.0):
    out = []
    for i in range(n):
        t = 2 * PI * i / n
        u, v = rx * math.copysign(abs(math.cos(t)) ** power, math.cos(t)), rz * math.copysign(abs(math.sin(t)) ** power, math.sin(t))
        out.append((x + u * math.cos(turn) - v * math.sin(turn), z + u * math.sin(turn) + v * math.cos(turn)))
    return out


def grin(x, z, w, up, drop, n=24):
    """An open smile: a curved top lip and a deeper curve below."""
    top = [(x + w * t, z + up * t * t) for t in np.linspace(-1, 1, n)]
    low = [(x + w * t, z + up * t * t - drop * (1 - t * t) ** 0.6) for t in np.linspace(1, -1, n)[1:-1]]
    return top + low


def pad(x, z, rx, rz, thick, lift=0.0):
    """A rounded button sitting on the face, turned to follow it."""
    p, n = on_face(x, z, lift)
    q = n.to_track_quat("Y", "Z").to_matrix().to_4x4()
    return ball(1.0, (1, 1, 1), 28, 16), Matrix.Translation(p) @ q @ Matrix.Diagonal((rx, thick, rz, 1))


def face(name, M, skin, f, glasses=None):
    ink, shade = paint(S["ink"]), paint(mixed(skin, 0xB9705E, 0.30))
    ex, ez = 0.060, 0.022
    gx, gz = f.get("gaze", (0, 0))
    lids = f.get("lids", (0.0, 0.0))
    for s, side in ((-1, 0), (1, 1)):
        x, big = s * ex, f.get("wide", 1.0)
        if S["eyes"] == "dots":
            if f.get("shut"):
                shape(name + "-eye", ink, [(line_on_face([(x + 0.024 * t, ez + 0.013 * (1 - t * t)) for t in np.linspace(-1, 1, 12)], 0.0062), T(0, 0, 0))], M)
            else:
                shape(name + "-eye", ink, [pad(x + gx * 0.012, ez + gz * 0.010, 0.0175 * big ** 0.5, 0.0265 * big, 0.007)], M)
                shape(name + "-spark", paint(0xFFFFFF, 1.0), [pad(x + gx * 0.012 - 0.006, ez + gz * 0.010 + 0.011 * big, 0.0052, 0.0062, 0.004, 0.0060)], M)
        else:
            rx, rz = 0.034, 0.041 * big
            shape(name + "-white", paint(0xFFFEFB), [pad(x, ez, rx, rz, 0.010)], M)
            shape(name + "-eye", ink, [pad(x + gx * 0.014, ez + gz * 0.016, 0.0165, 0.0205, 0.006, 0.0085)], M)
            shape(name + "-spark", paint(0xFFFFFF, 1.0), [pad(x + gx * 0.014 - 0.0055, ez + gz * 0.016 + 0.0075, 0.0045, 0.0050, 0.003, 0.0140)], M)
            lid = lids[side]
            if lid:  # a soft upper lid, which does most of the mood
                cut = 1 - 2 * lid
                a0 = math.asin(max(-1, min(1, cut)))
                arc = [(x + (rx + 0.004) * math.cos(t), ez + (rz + 0.004) * math.sin(t)) for t in np.linspace(a0, PI - a0, 22)]
                p = patch(arc, 0.0165)
                shape(name + "-lid", paint(mixed(skin, 0xB9705E, 0.13)), [(p, T(0, 0, 0))], M)
        by, tilt = f.get("brow", (0.0, 0.0))
        if side == 1 and "brow2" in f:
            by, tilt = f["brow2"]
        z0 = ez + (0.050 if S["eyes"] == "dots" else 0.060) + by
        shape(name + "-brow", paint(f.get("hair", S["ink"])), [(line_on_face([(x + 0.027 * t, z0 + s * tilt * t * 0.012 + 0.006 * (1 - t * t)) for t in np.linspace(-1, 1, 12)], 0.0066, 0.002), T(0, 0, 0))], M)
    shape(name + "-nose", paint(mixed(skin, 0xB9705E, 0.16)), [pad(0, -0.022, 0.0135, 0.011, 0.013)], M)
    if f.get("blush", 0.5):
        for s in (-1, 1):
            shape(name + "-blush", paint(mixed(skin, 0xE48F7E, 0.30)), [(patch(oval(s * 0.093, -0.030, 0.021, 0.014), 0.0012), T(0, 0, 0))], M)
    mz, kind = -0.075, f["mouth"]
    inside, tongue = paint(0x8E5450), paint(0xDD9288)
    if kind == "smile":
        w, skew = f.get("w", 0.042), f.get("skew", 0.0)
        shape(name + "-mouth", inside, [(line_on_face([(w * t, mz + 0.016 * t * t + skew * t * 0.010 - 0.006) for t in np.linspace(-1, 1, 20)], 0.0058), T(0, 0, 0))], M)
    elif kind == "grin":
        shape(name + "-mouth", inside, [(patch(grin(0, mz + 0.004, 0.050, 0.012, 0.050), 0.0015), T(0, 0, 0))], M)
        shape(name + "-tongue", tongue, [(patch(oval(0.0, mz - 0.034, 0.024, 0.0095), 0.0034), T(0, 0, 0))], M)
        shape(name + "-teeth", paint(0xFFFEFB), [(patch(grin(0, mz + 0.0005, 0.038, 0.012, 0.012), 0.0034), T(0, 0, 0))], M)
    elif kind == "oh":
        shape(name + "-mouth", inside, [(patch(oval(0, mz - 0.010, 0.019, 0.026), 0.0015), T(0, 0, 0))], M)
    elif kind == "wobble":
        shape(name + "-mouth", inside, [(line_on_face([(0.040 * t, mz - 0.006 - 0.012 * t * t + 0.005 * math.sin(t * 7)) for t in np.linspace(-1, 1, 26)], 0.0058), T(0, 0, 0))], M)
    if glasses:
        g = paint(glasses)
        rims = []
        for s in (-1, 1):
            pts = [tuple(on_face(x, z, 0.022)[0]) for x, z in oval(s * 0.062, ez - 0.001, 0.048, 0.045, 36, power=0.72)]
            rims.append((sweep(pts, 0.0066, seg=10, closed=True), T(0, 0, 0)))
        rims.append((sweep([tuple(on_face(x, ez + 0.008, 0.022)[0]) for x in np.linspace(-0.017, 0.017, 5)], 0.0062, seg=8), T(0, 0, 0)))
        for s in (-1, 1):
            rims.append((sweep([tuple(on_face(s * 0.108, ez + 0.004, 0.022)[0]), (s * 0.172, -0.045, ez + 0.006), (s * 0.170, 0.02, ez + 0.006)], 0.0058, seg=8), T(0, 0, 0)))
        shape(name + "-glasses", g, rims, M)


def mixed(a, b, t):
    ch = lambda c: np.array([(c >> s) & 255 for s in (16, 8, 0)], float)
    r = ch(a) * (1 - t) + ch(b) * t
    return (int(r[0]) << 16) | (int(r[1]) << 8) | int(r[2])


# --------------------------------------------------------------------------- the person


def hood_shell(gap=0.019, wide=1.02, tall=1.12, low=-0.10):
    """The hood: a soft egg open at the front, with a rolled edge."""
    a, b, c = (h + gap for h in HEAD)
    n, m = 64, 30
    vs, fs, rim = [], [], []

    def at(px, pz, k):  # direction with polar axis out of the face
        th = k
        d = Vector((math.sin(th) * px, -math.cos(th), math.sin(th) * pz))
        r = 1 / math.sqrt((d.x / a) ** 2 + (d.y / b) ** 2 + (d.z / c) ** 2)
        return d * r

    for i in range(n):
        t = 2 * PI * i / n
        px, pz = math.cos(t), math.sin(t)
        th0 = 0.98 * (1 / math.sqrt((px / wide) ** 2 + (pz / tall) ** 2)) + (low * 0 if pz > 0 else 0.0)
        for j in range(m):
            vs.append(tuple(at(px, pz, th0 + (PI - th0) * j / (m - 1))))
        rim.append(tuple(at(px, pz, th0)))
    for i in range(n):
        for j in range(m - 1):
            p, q = i * m + j, ((i + 1) % n) * m + j
            fs.append([p, p + 1, q + 1, q])
    return (np.array(vs), fs, None), sweep(rim, 0.0145, seg=12, closed=True)


def hand(side, at, along, turn=0.0):
    """A mitten and a thumb."""
    q = Vector(along).normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    M = Matrix.Translation(at) @ q @ Matrix.Rotation(turn, 4, "Z")
    return [
        (ball(1, (0.047, 0.036, 0.056), 24, 14), M @ T(0, 0, 0.036)),
        (ball(1, (0.019, 0.019, 0.036), 16, 10), M @ T(-side * 0.044, 0, 0.034) @ Matrix.Rotation(-side * 0.55, 4, "Y")),
    ]


def person(name, x, y, yaw, skin, mood, hands, look=(0, 0, 0), size=1.0, girth=1.0, tall=1.0, lean=0.0, feet=((-0.095, 0.0), (0.095, 0.0)), hood=None, hair=None, hair_colour=0x5A4A45, glasses=None, pop=None, suit=None, elbows=((-1, 0.5, -0.8), (1, 0.5, -0.8)), turns=(0.0, 0.0), detail=0.010):
    hood = S["hood"] if hood is None else hood
    B = T(x, y, 0) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(size, 4)
    k = tall
    up = lambda z: 0.60 + (z - 0.60) * k if z > 0.60 else z
    tip = lambda z: lean * max(0, z - 0.6)
    g = girth
    prof = [(0, 0.50), (0.10 * g, 0.51), (0.150 * g, 0.565), (0.176 * g, 0.67), (0.180 * g, 0.80), (0.160 * g, 0.93), (0.142 * g, 1.03), (0.118, 1.11), (0.094, 1.17), (0.090, 1.23), (0, 1.25)]
    body = [(lathe([(r, up(z)) for r, z in prof], 36, (1, 0.84)), T(tip(1.0) * 0.6, 0, 0))]
    wrists = []
    for i, s in ((0, -1), (1, 1)):
        sh = Vector((s * (0.118 + 0.02 * (g - 1)) + tip(1.06), 0.0, up(1.055)))
        h = Vector(hands[i])
        P = bend(sh, h, 0.50, elbows[i])
        rr = np.interp(np.linspace(0, 1, len(P)), [0, 0.35, 0.8, 1], [0.066, 0.056, 0.052, 0.058])
        body.append((sweep(P, [(r, r) for r in rr], seg=18), T(0, 0, 0)))
        d = Vector(P[-1]) - Vector(P[-2])
        wrists.append((h, d))
        fx, fy = feet[i][:2]
        fz = feet[i][2] if len(feet[i]) > 2 else 0.0
        L = bend((s * 0.074 * g, 0, 0.66), (fx, fy, 0.10 + fz), 0.575, (0, -1, 0), 10)
        body.append((sweep(L, [(q, q) for q in np.interp(np.linspace(0, 1, len(L)), [0, 0.3, 1], [0.080 * g, 0.088 * g, 0.070])], seg=18), T(0, 0, 0)))
        body.append((ball(1, (0.068, 0.112, 0.056), 28, 14, 0.9), T(fx, fy - 0.034, 0.055 + fz) @ Matrix.Rotation(-0.10 * s, 4, "Z")))
    cloth = paint(suit or S["suit"])
    shape(name + "-suit", cloth, body, B, melt=detail, relax=16)
    gl = []
    for i, s in ((0, -1), (1, 1)):
        gl += hand(s, wrists[i][0], wrists[i][1], turns[i])
    shape(name + "-gloves", paint(S["glove"]), gl, B, melt=detail * 0.7, relax=5)
    H = B @ T(tip(1.4), -0.012, up(1.23) + 0.158) @ Euler((look[1], look[2], look[0]), "XYZ").to_matrix().to_4x4()
    shape(name + "-head", paint(skin), [(ball(1, HEAD, 56, 40), T(0, 0, 0))], H)
    collar = [(lathe([(0.090 + 0.022 * math.cos(t), up(1.195) + 0.024 * math.sin(t)) for t in np.linspace(0, 2 * PI, 17)], 40, (1.05, 0.95)), T(tip(1.2), 0, 0))]
    shape(name + "-collar", paint(pop or S["pop"]), collar, B)
    if hood:
        shell, rim = hood_shell()
        shape(name + "-hood", cloth, [(shell, T(0, 0, 0))], H)
        shape(name + "-rim", cloth, [(rim, T(0, 0, 0))], H)
    tuft = []
    rng = np.random.default_rng(4)
    a, b, c = HEAD
    if hair == "curls":
        if hood:
            for t in np.linspace(-0.92, 0.92, 7):
                px, pz = 0.092 * t, 0.128 - 0.030 * t * t
                p, _ = on_face(px, pz, 0.012)
                tuft.append((ball(0.028 + 0.004 * math.cos(t * 9), (1, 0.85, 1), 18, 12), Matrix.Translation(p)))
        else:
            for i in range(70):
                u = (i + 0.5) / 70
                el, az = math.asin(1 - u * 0.98), i * 2.39996
                d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
                if d.y < -0.25 and d.z < 0.62 or d.z < 0.10 and d.y < 0.05:
                    continue
                tuft.append((ball(0.040 + 0.006 * rng.random(), (1, 1, 1), 16, 10), T(d.x * a * 1.05, d.y * b * 1.05, d.z * c * 1.05)))
    elif hair in ("sweep", "bun", "crop", "bob") and not hood:
        # One moulded cap of hair, cut away from the face.
        n, m, vs, fs = 56, 18, [], []
        for i in range(n):
            t = 2 * PI * i / n
            front = max(0, -math.sin(t)) ** 1.4
            side = 0.10 if hair in ("sweep", "bun") else 0.0
            low = {"sweep": -0.30, "bun": -0.35, "crop": -0.12, "bob": -0.92}[hair]
            edge = low + (0.60 + side * math.cos(t) - low) * front
            if hair == "bob" and front > 0.02:
                edge = low + (0.60 - low) * min(1, front * 1.9)
            for j in range(m):
                el = PI / 2 + (edge - PI / 2) * j / (m - 1)
                r = 1.125 - 0.05 * (j / (m - 1)) ** 4
                vs.append((a * r * math.cos(el) * math.cos(t), b * r * math.cos(el) * math.sin(t), c * r * math.sin(el)))
        for i in range(n):
            for j in range(m - 1):
                p, q = i * m + j, ((i + 1) % n) * m + j
                fs.append([p, q, q + 1, p + 1])
        o = shape(name + "-hair", paint(hair_colour), [((np.array(vs), fs, None), T(0, 0, 0))], H)
        so = o.modifiers.new("thick", "SOLIDIFY")
        so.thickness, so.offset = 0.016, 1
        be = o.modifiers.new("soft", "SUBSURF")
        be.levels = be.render_levels = 2
        if hair == "bun":
            shape(name + "-bun", paint(hair_colour), [(ball(0.062, (1, 1, 0.92)), T(0, 0.05, c + 0.045))], H)
    if tuft:
        shape(name + "-hair", paint(hair_colour), tuft, H, melt=0.006, relax=3)
    if not hood:
        ears = [(ball(1, (0.018, 0.026, 0.034)), T(s * (a + 0.002), 0.008, 0.004)) for s in (-1, 1)]
        shape(name + "-ears", paint(mixed(skin, 0xB9705E, 0.08)), ears, H)
    mood = dict(mood)
    mood.setdefault("hair", hair_colour)
    face(name, H, skin, mood, glasses)
    return B, H


# --------------------------------------------------------------------------- the place


def slab(x, y, w, d, h, tone, r=0.16):
    shape("slab", paint(tone), [(rbox((w, d, h + r), r, 6), T(x, y, h / 2 - r / 2))])


def place():
    shape("floor", paint(S["floor"]), [((np.array([(-30, -8, 0), (30, -8, 0), (30, 60, 0), (-30, 60, 0)], float), [[0, 1, 2, 3]], None), T(0, 0, 0))])
    a, b = S["wall"], S["wall2"]
    # Machines: plain blocks. Two have a lit window.
    slab(-3.05, 1.7, 1.7, 1.9, 2.05, a)
    slab(-3.35, 4.6, 2.0, 2.3, 2.75, b)
    slab(-3.1, 8.0, 1.9, 2.4, 2.2, a)
    slab(-3.4, 11.8, 2.2, 2.6, 3.3, b)
    slab(3.15, 1.5, 1.7, 1.8, 2.45, b)
    slab(3.2, 4.4, 1.8, 2.4, 1.95, a)
    slab(3.45, 8.2, 2.2, 2.9, 2.35, b)
    slab(3.2, 12.0, 2.0, 2.4, 2.9, a)
    lit = paint(S["light"], 1.0)
    shape("window", lit, [(rbox((0.03, 0.95, 0.62), 0.014, 3), T(-2.195, 1.75, 1.32))])
    shape("window", lit, [(rbox((0.03, 1.1, 0.5), 0.014, 3), T(2.295, 4.45, 1.25))])
    # A block with a balcony cut into it, lit from behind. Someone is usually standing there.
    m = mixed(b, a, 0.5)
    slab(1.75, 7.3, 1.9, 1.2, 2.06, m, 0.10)
    slab(1.75, 8.2, 1.9, 0.9, 4.6, m, 0.10)
    shape("opening", lit, [(rbox((1.30, 0.05, 0.98), 0.02, 3), T(1.62, 7.74, 2.56))])
    # One rail, and the robots that hang from it.
    shape("rail", paint(b), [(rbox((0.10, 40, 0.10), 0.03, 3), T(-0.92, 17.0, 2.84))])
    for y, load in ((3.1, True), (7.0, False), (11.0, True)):
        shape("robot", paint(S["robot"]), [(rbox((0.62, 0.62, 0.42), 0.18, 8), T(-0.92, y, 2.36))])
        shape("robot-neck", paint(S["ink"]), [(cyl(0.05, 0.3, 20), T(-0.92, y, 2.64))])
        shape("robot-eye", paint(S["ink"]), [(rbox((0.24, 0.02, 0.075), 0.009, 3), T(-0.92, y - 0.310, 2.38))])
        if load:
            shape("pod", paint(S["suit"]), [(rbox((0.34, 0.34, 0.24), 0.08, 6), T(-0.92, y, 2.05))])


def cast():
    skinA, skinB, skinC, skinD = 0xF1CDB6, 0xC48E6C, 0xA87B63, 0xE6B897
    blue = 0x46659F
    # The proud one, holding a finished wafer up to the light.
    person("ada", -1.12, 0.15, 0.30, skinA, dict(mouth="grin", gaze=(0.7, 0.5), brow=(0.006, 0.3), lids=(0.0, 0.0)), ((-0.23, -0.10, 0.70), (0.30, -0.24, 1.30)), look=(0.22, -0.06, 0.08), lean=-0.05, hair="bun", hair_colour=0xB98A63, elbows=((-1, 0.3, 0.0), (1, 0.2, -1)))
    w = T(-1.12, 0.15, 0) @ Matrix.Rotation(0.30, 4, "Z") @ T(0.315, -0.285, 1.50) @ Matrix.Rotation(0.25, 4, "Z")
    shape("wafer", paint(mixed(S["pop"], 0xFFFFFF, 0.35)), [(cyl(0.155, 0.014, 64, 0.004), Matrix.Rotation(PI / 2, 4, "X"))], w)
    chips = [(rbox((0.040, 0.020, 0.040), 0.007, 2), T(0.049 * i, 0, 0.049 * j)) for i in range(-2, 3) for j in range(-2, 3) if i * i + j * j < 7]
    shape("chips", paint(S["pop"]), chips, w)
    # Nithin: curls, blue glasses, a tablet, and a small knowing smile straight at us.
    person("nithin", -0.07, 0.55, -0.02, skinB, dict(mouth="smile", skew=0.75, gaze=(0, 0.1), brow=(0.0, 0.1), brow2=(0.010, 0.2), lids=(0.24, 0.24)), ((-0.115, -0.245, 0.90), (0.130, -0.225, 0.90)), look=(0.02, 0.03, -0.05), tall=1.04, hair="curls", hair_colour=0x3D3A40, glasses=blue, elbows=((-1, 0.6, -0.5), (1, 0.6, -0.5)), turns=(0.4, -0.4))
    shape("tablet", paint(S["ink"]), [(rbox((0.27, 0.020, 0.20), 0.009, 3), Matrix.Rotation(-0.42, 4, "X"))], T(-0.07, 0.55, 0) @ T(0.012, -0.300, 0.985))
    # The startled one, who has just felt the floor move.
    person("bo", 1.24, -0.02, -0.30, skinC, dict(mouth="oh", gaze=(-0.5, 0.75), wide=1.14, brow=(0.017, -0.9), lids=(0, 0)), ((-0.285, -0.19, 1.24), (0.285, -0.17, 1.20)), look=(-0.16, -0.10, 0.07), girth=1.16, tall=0.95, hair="crop", hair_colour=0x4A3B38, elbows=((-1, 0.2, -1), (1, 0.2, -1)))
    # A pair talking further back, one worried, and someone beyond them.
    person("cy", 0.76, 4.0, 0.95, skinD, dict(mouth="smile", gaze=(0.4, 0), brow=(0.004, 0.2)), ((-0.24, -0.06, 0.72), (0.20, -0.30, 0.98)), hair="sweep", hair_colour=0x7B6256, detail=0.014)
    person("di", 1.38, 4.15, -0.95, skinA, dict(mouth="wobble", gaze=(-0.4, 0.3), brow=(0.012, -0.8)), ((-0.17, -0.27, 0.95), (0.17, -0.27, 0.95)), hair="bob", hair_colour=0x8E6A55, girth=1.05, detail=0.014)
    person("ed", -0.98, 5.0, 0.3, skinB, dict(mouth="smile"), ((-0.25, -0.05, 0.70), (0.25, -0.05, 0.70)), feet=((-0.09, -0.14), (0.09, 0.16)), hair="crop", detail=0.018)
    # Morris Chang, up in the bright opening, in no hurry.
    person("morris", 1.50, 7.30, -0.10, skinA, dict(mouth="smile", brow=(0, 0)), ((-0.08, -0.24, 0.98), (0.10, -0.24, 0.94)), hood=False, hair="sweep", hair_colour=0xF4F2EE, glasses=0x6B6B70, suit=0x6E7688, pop=0xF5F3EF, size=0.98, detail=0.016)
    for o in bpy.data.objects:
        if o.name.startswith("morris"):
            o.location.z += 1.30


def setup(width, samples):
    sc = bpy.context.scene
    c = bpy.data.cameras.new("camera")
    o = obj("camera", c)
    o.location = CAM["at"]
    o.rotation_euler = (math.radians(90 - CAM["down"]), 0, 0)
    c.lens = CAM["lens"]
    c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, CAM["focus"], 0.20 / BLUR
    sc.camera = o
    w = bpy.data.worlds.new("air")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    lp, mx, seen = nt.nodes.new("ShaderNodeLightPath"), nt.nodes.new("ShaderNodeMixShader"), nt.nodes.new("ShaderNodeBackground")
    seen.inputs[0].default_value = srgb(S["fog"])
    f = np.array(srgb(S["fog"])[:3])
    bg.inputs[0].default_value = (*(0.55 + 0.45 * f / f.max()), 1)
    bg.inputs[1].default_value = 0.80
    nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0])
    nt.links.new(bg.outputs[0], mx.inputs[1])
    nt.links.new(seen.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes["World Output"].inputs[0])
    sun = bpy.data.lights.new("key", "SUN")
    sun.energy, sun.angle, sun.color = 1.45, math.radians(34), srgb(S["light"])[:3]
    k = obj("key", sun)
    k.rotation_euler = Vector((0.55, 0.55, -0.75)).to_track_quat("-Z", "Y").to_euler()
    sc.render.engine = "CYCLES"
    cy = sc.cycles
    cy.samples, cy.use_denoising, cy.use_adaptive_sampling = samples, True, False
    cy.max_bounces, cy.diffuse_bounces = 3, 2
    sc.render.resolution_x, sc.render.resolution_y = width, width * 9 // 16
    sc.view_settings.view_transform = "Standard"


def main():
    global S
    out, v = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 1920
    samples = int(sys.argv[4]) if len(sys.argv) > 4 else 32
    S = LOOKS[v]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    place()
    cast()
    setup(width, samples)
    t = time.time()
    bpy.context.scene.render.filepath = f"{out}/soft-{v}.png"
    bpy.ops.render.render(write_still=True)
    print("render", v, round(time.time() - t, 1), "s")


if __name__ == "__main__":
    main()
