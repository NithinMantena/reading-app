"""Mesh and material helpers. Everything static is merged by material into a few big meshes."""
import math
from collections import defaultdict

import bpy
import numpy as np
from mathutils import Matrix, Vector


def srgb(h):
    """0xRRGGBB (as seen on screen) to Blender's linear colour."""
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


MATS = {}


def mat(name, colour, rough=0.45, coat=0.0, metal=0.0, emit=0.0, emit_colour=None, spec=0.5, sheen=0.0, film=0.0, alpha=1.0, transmission=0.0):
    """A material by name, made once."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(colour)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = spec
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.18
    b.inputs["Transmission Weight"].default_value = transmission
    b.inputs["Alpha"].default_value = alpha
    if film:
        b.inputs["Thin Film Thickness"].default_value = film
        b.inputs["Thin Film IOR"].default_value = 1.7
    if emit:
        b.inputs["Emission Color"].default_value = srgb(emit_colour if emit_colour is not None else colour)
        b.inputs["Emission Strength"].default_value = emit
    MATS[name] = m
    return m


def set_emit(m, colour, strength):
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(colour)
    b.inputs["Emission Color"].default_value = srgb(colour)
    b.inputs["Emission Strength"].default_value = strength


# ---------------------------------------------------------------- primitives: (verts, faces, normals)


def rbox(size, r=0.03, k=2):
    """A box with rounded edges, centred on the origin."""
    h = np.array(size, float) / 2
    r = min(r, *(h * 0.98))
    ang = np.linspace(0, math.pi / 4, k + 1)
    # Offsets along an edge direction, as the tangent of the direction on the corner's cube-sphere.
    tan = np.tan(ang)
    side = np.concatenate([-tan[::-1], tan])  # 2(k+1) samples: low corner, high corner
    sign = np.concatenate([-np.ones(k + 1), np.ones(k + 1)])
    n = len(side)
    # A corner patch covers directions with |u|,|v| <= 1; at the flat side both are 0.
    vs, ns, fs = [], [], []
    for ax in range(3):
        a, b = (ax + 1) % 3, (ax + 2) % 3
        for s in (1, -1):
            base = len(vs)
            for i in range(n):
                for j in range(n):
                    d = np.zeros(3)
                    d[ax] = s
                    # low corner runs from -1 (edge) to 0 (flat), high corner from 0 to 1
                    d[a] = side[i]
                    d[b] = side[j]
                    nn = d / np.linalg.norm(d)
                    c = np.zeros(3)
                    c[ax] = s * (h[ax] - r)
                    c[a] = sign[i] * (h[a] - r)
                    c[b] = sign[j] * (h[b] - r)
                    vs.append(c + nn * r)
                    ns.append(nn)
            for i in range(n - 1):
                for j in range(n - 1):
                    q = [base + i * n + j, base + (i + 1) * n + j, base + (i + 1) * n + j + 1, base + i * n + j + 1]
                    fs.append(q if s > 0 else q[::-1])
    return np.array(vs), fs, np.array(ns)


def lathe(profile, seg=24, squash=(1, 1)):
    """Spins (radius, z) points about z. Sharp corners are kept by repeating a point."""
    p = np.array(profile, float)
    m = len(p)
    d = np.gradient(p, axis=0)
    for i in range(m - 1):  # repeated points take the slope of their own side
        if np.allclose(p[i], p[i + 1]):
            d[i] = p[i] - p[i - 1] if i else d[i]
            d[i + 1] = p[i + 2] - p[i + 1] if i + 2 < m else d[i + 1]
    nr, nz = d[:, 1], -d[:, 0]
    ln = np.hypot(nr, nz) + 1e-9
    nr, nz = nr / ln, nz / ln
    vs, ns, fs = [], [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        c, s = math.cos(a), math.sin(a)
        for q in range(m):
            vs.append((p[q, 0] * c * squash[0], p[q, 0] * s * squash[1], p[q, 1]))
            n = np.array((nr[q] * c / squash[0], nr[q] * s / squash[1], nz[q]))
            ns.append(n / (np.linalg.norm(n) + 1e-9))
    for i in range(seg):
        j = (i + 1) % seg
        for q in range(m - 1):
            if np.allclose(p[q], p[q + 1]):
                continue
            fs.append([i * m + q, j * m + q, j * m + q + 1, i * m + q + 1])
    return np.array(vs), fs, np.array(ns)


def cyl(r, h, seg=20, bevel=0.0):
    b = min(bevel, r * 0.9, h * 0.45) or 1e-4
    c = [(r - b + b * math.sin(a), h / 2 - b + b * math.cos(a)) for a in np.linspace(0, math.pi / 2, 4)]
    prof = [(0, -h / 2), (r - b, -h / 2)] + [(x, -z) for x, z in c][0:] + c[::-1] + [(r - b, h / 2), (0, h / 2)]
    prof = [(0, -h / 2), (r - b, -h / 2), (r - b, -h / 2)] + [(x, -z) for x, z in c][1:] + [(r, -h / 2 + b), (r, h / 2 - b)] + c[::-1][1:] + [(r - b, h / 2), (0, h / 2)]
    return lathe(prof, seg)


def ball(r=1.0, scale=(1, 1, 1), seg=24, rings=14, power=1.0):
    """An ellipsoid; power below 1 makes it boxier, like a moulded toy part."""
    a = np.linspace(-math.pi / 2, math.pi / 2, rings)
    vs, ns, fs = [], [], []
    f = lambda v: math.copysign(abs(v) ** power, v)
    for i in range(seg):
        t = 2 * math.pi * i / seg
        for e in a:
            p = np.array((f(math.cos(e)) * f(math.cos(t)), f(math.cos(e)) * f(math.sin(t)), f(math.sin(e))))
            vs.append(p * r * np.array(scale))
            ip = 2 / power - 1
            n = np.array([math.copysign(abs(x) ** ip, x) for x in p]) / np.array(scale) if power != 1 else p / np.array(scale)
            ns.append(n / (np.linalg.norm(n) + 1e-9))
    for i in range(seg):
        j = (i + 1) % seg
        for q in range(rings - 1):
            fs.append([i * rings + q, j * rings + q, j * rings + q + 1, i * rings + q + 1])
    return np.array(vs), fs, np.array(ns)


def sweep(points, radii, seg=12, closed=False, cap=True):
    """A tube through points. radii: one number, or per point (rx, ry)."""
    P = np.array(points, float)
    n = len(P)
    R = np.array(radii, float)
    if R.ndim == 0:
        R = np.full((n, 2), float(R))
    elif R.ndim == 1:
        R = np.stack([R, R], 1)
    if closed:
        T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    else:
        T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    up = np.array((0, 0, 1.0)) if abs(T[0][2]) < 0.9 else np.array((0, 1.0, 0))
    N = np.zeros_like(P)
    x = np.cross(up, T[0])
    x /= np.linalg.norm(x)
    for i in range(n):
        x = x - T[i] * x.dot(T[i])
        x /= np.linalg.norm(x) + 1e-12
        N[i] = x
    B = np.cross(T, N)
    ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    c, s = np.cos(ang), np.sin(ang)
    V = P[:, None] + N[:, None] * (R[:, 0, None] * c)[..., None] + B[:, None] * (R[:, 1, None] * s)[..., None]
    Nn = N[:, None] * c[None, :, None] + B[:, None] * s[None, :, None]
    fs = []
    m = n if closed else n - 1
    for i in range(m):
        i2 = (i + 1) % n
        for j in range(seg):
            j2 = (j + 1) % seg
            fs.append([i * seg + j, i * seg + j2, i2 * seg + j2, i2 * seg + j])
    vs = V.reshape(-1, 3)
    ns = Nn.reshape(-1, 3)
    if cap and not closed:
        for e, sgn in ((0, -1), (n - 1, 1)):
            b = len(vs)
            vs = np.vstack([vs, V[e], P[e][None]])
            ns = np.vstack([ns, np.repeat((T[e] * sgn)[None], seg + 1, 0)])
            for j in range(seg):
                j2 = (j + 1) % seg
                fs.append([b + j2, b + j, b + seg] if sgn < 0 else [b + j, b + j2, b + seg])
    return vs, fs, ns


def torus(R, r, seg=32, ring=10, scale=(1, 1)):
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    return sweep([(R * math.cos(t) * scale[0], R * math.sin(t) * scale[1], 0) for t in a], r, ring, closed=True)


def move(prim, at=(0, 0, 0), rot=None, scale=None):
    v, f, n = prim
    if scale is not None:
        v = v * np.array(scale)
        n = n / np.array(scale)
        n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
    if rot is not None:
        m = np.array(Matrix.Rotation(rot[2], 3, "Z") @ Matrix.Rotation(rot[1], 3, "Y") @ Matrix.Rotation(rot[0], 3, "X"))
        v = v @ m.T
        n = n @ m.T
    return v + np.array(at, float), f, n


class Batch:
    """Collects primitives; `build` makes one object with a slot per material."""

    def __init__(self):
        self.parts = []

    def add(self, m, prim, at=(0, 0, 0), rot=None, scale=None):
        self.parts.append((m, move(prim, at, rot, scale)))
        return self

    def box(self, m, at, size, r=0.03, rot=None, k=2):
        return self.add(m, rbox(size, r, k), at, rot)

    def rod(self, m, at, r, h, rot=None, seg=16, bevel=0.0):
        return self.add(m, cyl(r, h, seg, bevel), at, rot)

    def merge(self, other, matrix=None):
        for m, (v, f, n) in other.parts:
            if matrix is not None:
                M = np.array(matrix.to_3x3())
                v2 = v @ M.T + np.array(matrix.translation)
                n2 = n @ np.linalg.inv(M)
                n2 = n2 / (np.linalg.norm(n2, axis=1, keepdims=True) + 1e-9)
                f2 = [q[::-1] for q in f] if np.linalg.det(M) < 0 else f
                self.parts.append((m, (v2, f2, n2)))
            else:
                self.parts.append((m, (v, f, n)))
        return self

    def mesh(self, name):
        mats, V, N, F, MI = [], [], [], [], []
        base = 0
        for m, (v, f, n) in self.parts:
            if m not in mats:
                mats.append(m)
            i = mats.index(m)
            V.append(v)
            N.append(n)
            F.extend([[q + base for q in face] for face in f])
            MI.extend([i] * len(f))
            base += len(v)
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.vstack(V).tolist(), [], F)
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", MI)
        me.polygons.foreach_set("use_smooth", [True] * len(F))
        me.normals_split_custom_set_from_vertices(np.vstack(N).tolist())
        me.update()
        return me

    def build(self, name, parent=None):
        return obj(name, self.mesh(name), parent)


def obj(name, mesh, parent=None):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


# ---------------------------------------------------------------- small maths


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def ramp(x, a, b):
    """0 before a, 1 after b, eased between."""
    return smooth((x - a) / (b - a))


def pulse(x, a, b, c, d):
    """Up over a..b, down over c..d."""
    return ramp(x, a, b) * (1 - ramp(x, c, d))


def mix(a, b, k):
    return a + (b - a) * k


def mixangle(a, b, k):
    d = (b - a + math.pi) % (2 * math.pi) - math.pi
    return a + d * k
