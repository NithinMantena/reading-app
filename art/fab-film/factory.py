"""The factory: hall, tool rows, overhead rails, the big machine, the gallery. Nothing in here moves
except what `Factory` hands back (lamps, doors, wafers), which choreo.py drives."""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

from geom import Batch, MATS, ball, cyl, lathe, mat, obj, rbox, srgb, sweep, torus

AISLE = 4.4  # half the aisle's width: the tools' fronts
NEAR, FAR = -14.0, 46.0
SIDE = 17.0
CEIL = 8.4
PITCH = 2.95
RAIL_Z = 6.15
LANE = 3.72  # the main rail lanes run right above the load ports
PORT_H = 0.98
GALLERY = dict(x0=5.05, x1=9.8, y0=7.4, y1=11.6, z=3.05, h=2.5)
TABLE = (0.15, 4.9)
BIG = dict(y0=10.1, y1=15.8, d=4.2, h=3.5)


class C:
    """The palette. Neutral whites and greys, a few clear accents."""

    white = 0xF1F3F6
    cool = 0xDDE4ED
    warm = 0xF2ECDF
    grey = 0xAEB9C8
    mid = 0x76859B
    dark = 0x262E3D
    steel = 0xB8C2CF
    yellow = 0xFFC01F
    orange = 0xFF7F1E
    violet = 0x7C5CF0
    teal = 0x12B8A6
    blue = 0x2D7FEA
    red = 0xE5383B
    green = 0x2BD672
    floor = 0xAFBECF
    wall = 0x7F93AD
    ceiling = 0x60738F


def P(c, rough=0.42, coat=0.15, metal=0.0):
    return mat(f"paint-{c:06x}-{rough}-{metal}", c, rough=rough, coat=coat, metal=metal)


def G(c, power=1.0):
    return mat(f"glow-{c:06x}-{power}", c, rough=0.5, emit=power)


def screen(b, at, w, h, tint, rand, rot=None, n=5):
    """A control screen facing +x: a lit panel with a few bars and lines."""
    M = Matrix.Translation(at) @ (Matrix.Rotation(rot, 4, "Z") if rot else Matrix())
    s = Batch()
    s.box(P(C.dark), (0.0, 0, 0), (0.05, w + 0.07, h + 0.07), 0.018)
    s.box(G(tint, 0.85), (0.021, 0, 0), (0.014, w, h), 0.006)
    ink = G(0xFFFFFF, 1.5)
    deep = G(0x123A66, 0.3)
    s.box(deep, (0.028, 0, h * 0.38), (0.006, w * 0.9, h * 0.12), 0.002)
    for i in range(n):
        bh = h * (0.12 + 0.36 * rand.random())
        s.box(ink if i % 2 else deep, (0.028, -w * 0.36 + w * 0.72 * i / (n - 1) * 0.55, -h * 0.38 + bh / 2), (0.006, w * 0.07, bh), 0.002)
    s.add(ink, torus(h * 0.15, h * 0.03, 20, 6), (0.03, w * 0.28, -h * 0.12), (0, math.pi / 2, 0))
    b.merge(s, M)


TOWER = [(C.green, 0), (0xFFB000, 1), (C.red, 2)]


def tower(b, at, lamps):
    """A signal tower. The lit lamps go in their own meshes so the scene can change them."""
    x, y, z = at
    b.rod(P(C.mid), (x, y, z + 0.13), 0.022, 0.26, seg=10)
    b.rod(P(C.dark), (x, y, z + 0.275), 0.062, 0.03, seg=16, bevel=0.006)
    for c, i in TOWER:
        lamps[i].add(MATS["lamp-%d" % i], cyl(0.056, 0.105, 16, 0.012), (x, y, z + 0.345 + 0.115 * i))
    b.rod(P(C.dark), (x, y, z + 0.70), 0.056, 0.03, seg=16, bevel=0.01)


def recess(b, y, z, w, h, depth, back, body, frame=C.dark, wafer=True, far=False):
    """A lit chamber behind a window in a tool's front (front plane x = 0, facing +x)."""
    f = 0.055
    for dy, dz, sy, sz in ((0, h / 2 + f / 2, w + 2 * f, f), (0, -h / 2 - f / 2, w + 2 * f, f), (w / 2 + f / 2, 0, f, h), (-w / 2 - f / 2, 0, f, h)):
        b.box(P(frame), (0.012, y + dy, z + dz), (0.06, sy, sz), 0.014)
    b.box(back, (-depth, y, z), (0.03, w + 0.1, h + 0.1), 0.004)
    inner = P(0xD9C9A8 if back is AMBER() else 0xB9B4E8)
    b.box(inner, (-depth / 2, y, z - h / 2 - 0.01), (depth, w + 0.06, 0.03), 0.004)
    b.box(inner, (-depth / 2, y, z + h / 2 + 0.01), (depth, w + 0.06, 0.03), 0.004)
    for sy in (-1, 1):
        b.box(inner, (-depth / 2, y + sy * (w / 2 + 0.02), z), (depth, 0.03, h + 0.06), 0.004)
    if wafer:
        b.rod(P(C.steel, 0.3, 0.2, 0.8), (-depth * 0.5, y, z - h / 2 + 0.09), w * 0.20, 0.16, seg=24, bevel=0.02)
        b.rod(WAFER(), (-depth * 0.5, y, z - h / 2 + 0.185), min(w * 0.34, depth * 0.44), 0.014, seg=36, bevel=0.004)
        if not far:
            b.box(P(C.white), (-depth * 0.5, y + w * 0.36, z + h * 0.2), (0.1, 0.1, h * 0.5), 0.02)
            b.box(P(C.orange), (-depth * 0.5, y + w * 0.2, z + h * 0.02), (0.08, w * 0.34, 0.06), 0.02)


def AMBER():
    return G(0xFFB437, 2.2)


def VIO():
    return G(0x8E6BFF, 2.0)


def WAFER(loose=False):
    """The rainbow sheen of a wafer. `loose`: for one that moves, whose colours fan out from its centre."""
    name = "wafer-loose" if loose else "wafer"
    if name in MATS:
        return MATS[name]
    m = mat(name, 0x9C8CF2, rough=0.22, metal=0.35, coat=0.5, emit=0.38)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    # Rainbow sheen that turns with the angle, like a real wafer.
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs[0].default_value = 0.35
    geo = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexGradient")
    ad = nt.nodes.new("ShaderNodeMath")
    ad.operation = "ADD"
    hue = nt.nodes.new("ShaderNodeValToRGB")
    cr = hue.color_ramp
    cr.interpolation = "EASE"
    stops = [(0.0, 0x4F6BFF), (0.2, 0x35D0E6), (0.4, 0x66E39A), (0.58, 0xFFD55E), (0.76, 0xFF7FA8), (1.0, 0x8F6BFF)]
    while len(cr.elements) < len(stops):
        cr.elements.new(0.5)
    for e, (pos, c) in zip(cr.elements, stops):
        e.position = pos
        e.color = srgb(c)
    fr = nt.nodes.new("ShaderNodeMath")
    fr.operation = "FRACT"
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 2.0 if loose else 1.7
    nt.links.new(lw.outputs["Facing"], ad.inputs[0])
    if loose:
        wave.gradient_type = "RADIAL"
    nt.links.new(geo.outputs["Object" if loose else "Window"], wave.inputs[0])
    nt.links.new(wave.outputs[1], ad.inputs[1])
    nt.links.new(ad.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], fr.inputs[0])
    nt.links.new(fr.outputs[0], hue.inputs[0])
    nt.links.new(hue.outputs[0], b.inputs["Base Color"])
    nt.links.new(hue.outputs[0], b.inputs["Emission Color"])
    return m


def pod_batch(colour, shell=None):
    """A wafer carrier box: a coloured shell with a clear-looking front showing the stack."""
    b = Batch()
    b.box(P(colour, 0.35, 0.4), (0, 0, 0.19), (0.42, 0.42, 0.36), 0.05)
    b.box(P(C.white), (0, 0, 0.385), (0.2, 0.2, 0.05), 0.015)
    b.box(P(C.dark), (0, 0, 0.42), (0.25, 0.25, 0.022), 0.008)
    for s in (-1, 1):
        b.box(P(C.white), (s * 0.217, 0, 0.21), (0.02, 0.24, 0.07), 0.01)
        b.box(P(C.dark), (0, s * 0.213, 0.19), (0.3, 0.012, 0.25), 0.01)
        for k in range(5):
            b.box(G(0xCFE3FF, 0.7), (0, s * 0.219, 0.09 + 0.05 * k), (0.25, 0.008, 0.016), 0.003)
    return b


def tool(kind, rand, lamps, w=PITCH - 0.12, far=False):
    """One machine. Local: front plane x = 0 facing +x, y along the row, z up."""
    b = Batch()
    body = P(rand.choice([C.white, C.white, C.cool, C.warm]))
    trim = P(C.cool if body is not P(C.cool) else C.white)
    accent = rand.choice([C.teal, C.blue, C.blue, C.orange])
    d = 2.3
    h = {"window": 2.5, "dark": 2.35, "chamber": 2.15, "stocker": 3.0}[kind]
    b.box(P(C.mid), (-d / 2 - 0.04, 0, 0.075), (d - 0.1, w - 0.08, 0.15), 0.01)
    x = -0.0
    if kind in ("window", "dark"):
        wy, ww, wh, wz = -w * 0.14, w * 0.50, 0.92, 1.46
        # The body is built round the window.
        b.box(body, (-d / 2, 0, (0.14 + wz - wh / 2) / 2 + 0.0), (d, w, wz - wh / 2 - 0.14), 0.035)
        b.box(body, (-d / 2, 0, (wz + wh / 2 + h) / 2), (d, w, h - wz - wh / 2), 0.035)
        y0, y1 = wy - ww / 2, wy + ww / 2
        b.box(body, (-d / 2, (-w / 2 + y0) / 2, wz), (d - 0.012, y0 + w / 2 - 0.012, wh + 0.08), 0.012)
        b.box(body, (-d / 2, (w / 2 + y1) / 2, wz), (d - 0.012, w / 2 - y1 - 0.012, wh + 0.08), 0.012)
        b.box(body, (-d + 0.35, 0, wz), (0.7, w - 0.02, wh + 0.08), 0.01)
        if kind == "window":
            recess(b, wy, wz, ww, wh, 0.95, AMBER(), body, far=far)
        else:
            recess(b, wy, wz, ww, wh, 0.95, VIO(), body, far=far)
        screen(b, (0.03, w * 0.32, 1.52), 0.42, 0.34, 0x5CC8FF if kind == "window" else 0x6FF0C8, rand)
        b.box(P(C.steel), (0.06, w * 0.32, 1.25), (0.16, 0.46, 0.035), 0.012)
        for k in range(3):
            b.rod(G([C.green, 0xFFB000, C.blue][k], 0.9), (0.012, w * 0.32 - 0.12 + 0.12 * k, 1.85), 0.022, 0.02, (0, math.pi / 2, 0), 12, 0.005)
    elif kind == "chamber":
        b.box(body, (-d / 2, 0, (h + 0.14) / 2), (d, w, h - 0.14), 0.05)
        for sy in (-1, 1):
            b.rod(P(C.steel, 0.28, 0.2, 0.7), (-0.75, sy * w * 0.24, h + 0.18), 0.46, 0.4, seg=32, bevel=0.05)
            b.rod(P(accent), (-0.75, sy * w * 0.24, h + 0.4), 0.38, 0.1, seg=32, bevel=0.04)
            b.rod(P(C.dark), (0.0, sy * w * 0.24, 1.35), 0.3, 0.07, (0, math.pi / 2, 0), 32, 0.02)
            b.rod(VIO() if sy > 0 else AMBER(), (0.03, sy * w * 0.24, 1.35), 0.22, 0.03, (0, math.pi / 2, 0), 28, 0.01)
        screen(b, (0.03, 0, 1.62), 0.3, 0.28, 0x5CC8FF, rand)
        b.add(P(C.steel, 0.3, 0.2, 0.7), sweep([(-0.75, -w * 0.24, h + 0.5), (-0.75, -w * 0.24, h + 0.8), (-0.8, -w * 0.12, h + 0.95), (-0.8, w * 0.12, h + 0.95), (-0.75, w * 0.24, h + 0.8), (-0.75, w * 0.24, h + 0.5)], 0.07, 12))
    else:  # stocker: shelves of pods behind glass
        for sy in (-1, 1):
            b.box(body, (-d / 2, sy * (w / 2 - 0.09), h / 2 + 0.07), (d, 0.18, h - 0.14), 0.03)
        b.box(body, (-d / 2, 0, h - 0.15), (d - 0.02, w - 0.02, 0.34), 0.04)
        b.box(body, (-d / 2, 0, 0.32), (d - 0.02, w - 0.3, 0.36), 0.03)
        b.box(P(0x3A4459), (-0.72, 0, h / 2), (0.05, w - 0.3, h - 0.5), 0.01)
        cols = [C.orange, C.violet, C.teal]
        for r in range(4 if not far else 3):
            z = 0.52 + r * 0.56 * (1 if not far else 1.3)
            b.box(P(C.steel), (-0.38, 0, z - 0.02), (0.66, w - 0.34, 0.03), 0.008)
            for q in range(4):
                if rand.random() < 0.86:
                    pc = rand.choice(cols)
                    b.box(P(pc, 0.35, 0.4), (-0.34, -w * 0.33 + q * w * 0.22, z + 0.19), (0.4, 0.42, 0.36), 0.05)
                    b.box(P(C.white), (-0.13, -w * 0.33 + q * w * 0.22, z + 0.19), (0.02, 0.24, 0.13), 0.008)
        b.box(G(0xE8F3FF, 2.0), (-0.12, 0, h - 0.37), (0.06, w - 0.5, 0.03), 0.01)
    # Front details: a colour band, door seams, handles, vents.
    if kind != "stocker":
        b.box(P(accent), (0.004, 0, h - 0.16), (0.02, w - 0.14, 0.055), 0.008)
        if not far:
            seam = P(C.grey)
            low = 0.86
            for y in (-w * 0.17, w * 0.17):
                b.box(seam, (0.001, y, low / 2 + 0.1), (0.008, 0.014, low - 0.18), 0.002)
            for y in (-w * 0.33, 0, w * 0.33):
                b.box(P(C.dark), (0.018, y + 0.24, 0.62), (0.035, 0.03, 0.2), 0.012)
            for k in range(5):
                b.box(P(C.mid), (0.002, w * 0.33 - 0.05, 0.27 + 0.05 * k), (0.012, 0.4, 0.018), 0.004)
    # On the roof.
    r = rand.random()
    if kind in ("window", "dark"):
        b.box(trim, (-d * 0.55, -w * 0.12, h + 0.17), (d * 0.6, w * 0.55, 0.34), 0.05)
        b.box(P(C.mid), (-d * 0.55, -w * 0.12, h + 0.35), (d * 0.42, w * 0.36, 0.05), 0.02)
        if r < 0.6:
            b.box(P(C.grey), (-d * 0.5, w * 0.3, h + 0.12), (d * 0.4, w * 0.22, 0.24), 0.04)
        if r > 0.45:
            b.add(P(C.steel, 0.35, 0.1, 0.5), sweep([(-d * 0.8, w * 0.3, h), (-d * 0.8, w * 0.3, h + 1.1), (-d * 1.0, w * 0.3, h + 1.35), (-d * 1.35, w * 0.3, h + 1.4)], 0.11, 14))
    tower(b, (-0.24, w * 0.40 if kind != "chamber" else w * 0.44, h), lamps)
    return b


def port(b, y):
    """A load port: the shelf a robot sets a pod on, in front of a tool."""
    b.box(P(C.white), (0.38, y, PORT_H / 2 - 0.02), (0.66, 0.66, PORT_H - 0.08), 0.04)
    b.box(P(C.dark), (0.40, y, PORT_H - 0.03), (0.64, 0.6, 0.05), 0.015)
    b.box(P(C.mid), (0.38, y, 0.05), (0.6, 0.6, 0.1), 0.01)
    b.box(G(C.teal, 1.4), (0.715, y, PORT_H - 0.16), (0.012, 0.42, 0.03), 0.005)
    for s in (-1, 1):
        b.box(P(C.yellow), (0.40, y + s * 0.315, PORT_H + 0.0), (0.6, 0.025, 0.05), 0.01)


class Factory:
    def __init__(self, ports, crossing):
        """ports: [(side, y)] where robots stop. crossing: the upper rail loop's y positions."""
        rand = random.Random(18)
        for i, (c, _) in enumerate(TOWER):
            mat("lamp-%d" % i, c, rough=0.3, emit=1.0 if i == 0 else 0.0)
        lamps = [Batch(), Batch(), Batch()]
        b = Batch()
        self._hall(b, rand)
        kinds = {
            -1: ["dark", "window", "window", "chamber", "dark", None, None, "stocker", "window", "chamber", "window", "stocker", "dark", "window", "chamber", "window"],
            1: ["window", "stocker", "dark", "window", "chamber", "window", "dark", "stocker", "window", "chamber", "dark", "window", "stocker", "window", "dark", "window"],
        }
        self.tool_y = [-3.3 + PITCH * i for i in range(16)]
        for side in (-1, 1):
            for i, k in enumerate(kinds[side]):
                y = self.tool_y[i]
                if k is None or y > FAR - 3:
                    continue
                t = tool(k, rand, tl := [Batch(), Batch(), Batch()], far=y > 16)
                M = Matrix.Translation((side * AISLE, y, 0)) @ Matrix.Rotation(0 if side < 0 else math.pi, 4, "Z")
                b.merge(t, M)
                for a, c in zip(lamps, tl):
                    a.merge(c, M)
        for side, y in ports:
            t = Batch()
            port(t, 0)
            b.merge(t, Matrix.Translation((side * AISLE, y, 0)) @ Matrix.Rotation(0 if side < 0 else math.pi, 4, "Z"))
        self._back_rows(b, rand, lamps)
        self._big(b, rand, lamps)
        self._gallery(b)
        self._table(b)
        b.build("factory")
        self.lamps = [x.build("lamps-%d" % i) for i, x in enumerate(lamps)]
        self._lights()

    # ------------------------------------------------------------ the room

    def _hall(self, b, rand):
        length = FAR - NEAR
        my = (FAR + NEAR) / 2
        # Floor: glossy raised tiles.
        f = mat("floor", C.floor, rough=0.2, coat=0.0, spec=0.5)
        nt = f.node_tree
        bs = nt.nodes["Principled BSDF"]
        tc = nt.nodes.new("ShaderNodeTexCoord")
        br = nt.nodes.new("ShaderNodeTexBrick")
        br.offset = 0
        br.inputs["Color1"].default_value = srgb(0x93A6C0)
        br.inputs["Color2"].default_value = srgb(0x889CB8)
        br.inputs["Mortar"].default_value = srgb(0x6A7F9E)
        br.inputs["Scale"].default_value = 1.0
        br.inputs["Mortar Size"].default_value = 0.012
        br.inputs["Mortar Smooth"].default_value = 0.2
        br.inputs["Brick Width"].default_value = 1.2
        br.inputs["Row Height"].default_value = 1.2
        nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
        nt.links.new(br.outputs["Color"], bs.inputs["Base Color"])
        fl = Batch().box(f, (0, my, -0.05), (2 * SIDE, length, 0.1), 0.001).build("floor")
        # Painted lines.
        for s in (-1, 1):
            b.box(P(C.yellow, 0.35), (s * 2.95, 14, 0.003), (0.09, 58, 0.006), 0.002)
        # Walls and ceiling cast no shadow, so the key light can come from outside.
        w = Batch()
        w.box(P(C.wall), (0, FAR + 0.1, CEIL / 2), (2 * SIDE, 0.2, CEIL), 0.01)
        for s in (-1, 1):
            w.box(P(C.wall if s > 0 else 0xE6C67E), (s * (SIDE + 0.1), my, CEIL / 2), (0.2, length, CEIL), 0.01)
        w.box(P(C.ceiling, 0.6, 0), (0, my, CEIL + 0.1), (2 * SIDE, length, 0.2), 0.01)
        # Ceiling grid and lamps.
        for x in np.arange(-15, 15.1, 3.0):
            w.box(P(0x4C5D78, 0.6, 0), (x, my, CEIL - 0.05), (0.1, length, 0.12), 0.01)
        for y in np.arange(NEAR + 1, FAR, 3.0):
            w.box(P(0x4C5D78, 0.6, 0), (0, y, CEIL - 0.05), (2 * SIDE, 0.1, 0.12), 0.01)
            for x in (-1.5, 1.5, -7.5, 7.5, 10.5):
                w.box(P(C.white), (x, y + 1.5, CEIL - 0.05), (2.1, 0.62, 0.1), 0.03)
                w.box(G(0xF4FAFF, 1.25), (x, y + 1.5, CEIL - 0.1), (1.95, 0.46, 0.04), 0.01)
            for x in (-10.5, -13.5):
                w.box(G(0xFFB52E, 1.3), (x, y + 1.5, CEIL - 0.1), (1.95, 0.46, 0.04), 0.01)
        # The far wall: a wafer in relief, big enough to read, and doors under it.
        wx = MATS.get("mural")
        for r, c in ((2.35, 0xF1F3F6), (2.2, 0x5B6FF0), (1.85, 0x36B9E8), (1.45, 0x3ED6B0), (1.0, 0xFFD25A), (0.55, 0xFF8A5C)):
            w.rod(P(c, 0.35, 0.3), (0, FAR - 0.05 - (2.35 - r) * 0.05, 5.15), r, 0.08, (math.pi / 2, 0, 0), 64, 0.02)
        for k in range(-5, 6):
            hh = 2 * math.sqrt(max(0.05, 2.2**2 - (k * 0.38) ** 2))
            w.box(P(C.white), (k * 0.38, FAR - 0.22, 5.15), (0.03, 0.02, hh), 0.004)
            w.box(P(C.white), (0, FAR - 0.22, 5.15 + k * 0.38), (hh, 0.02, 0.03), 0.004)
        w.box(P(C.white), (0, FAR - 0.02, 1.35), (4.4, 0.1, 2.7), 0.04)
        for s in (-1, 1):
            w.box(P(0x5C7191), (s * 0.98, FAR - 0.08, 1.25), (1.85, 0.08, 2.4), 0.03)
            w.box(G(0xDFF2FF, 1.4), (s * 0.98, FAR - 0.13, 1.7), (1.1, 0.03, 0.8), 0.03)
        shell = w.build("shell")
        shell.visible_shadow = False
        self.shell = shell
        # Columns behind the first row, and big ducts.
        for s in (-1, 1):
            for y in np.arange(-1.9, FAR - 2, PITCH * 3):
                if s > 0 and GALLERY["y0"] - 3 < y < GALLERY["y1"] + 1:
                    continue
                b.box(P(C.warm), (s * 7.35, y, CEIL / 2), (0.52, 0.52, CEIL), 0.05)
                b.box(P(C.yellow), (s * 7.35, y, 3.55), (0.54, 0.54, 0.5), 0.05)
            b.rod(P(C.steel, 0.32, 0.2, 0.55), (s * 8.7, my, CEIL - 0.75), 0.42, length, (math.pi / 2, 0, 0), 28)
            for y in np.arange(NEAR + 2, FAR, 3.0):
                b.rod(P(C.grey), (s * 8.7, y, CEIL - 0.75), 0.45, 0.1, (math.pi / 2, 0, 0), 28, 0.02)
            for k, c in enumerate((C.blue, C.red, C.teal)):
                b.rod(P(c), (s * (5.35 + 0.22 * k), my, CEIL - 0.45), 0.065, length, (math.pi / 2, 0, 0), 12)

    def _back_rows(self, b, rand, lamps):
        """Machines in the bays beyond: seen over the first row's roofs."""
        for s in (-1, 1):
            for row, x in enumerate((10.6, 13.9)):
                for y in np.arange(-3, FAR - 4, 3.3):
                    if s > 0 and row == 0 and GALLERY["y0"] - 2 < y < GALLERY["y1"] + 1:
                        continue
                    if s < 0 and row == 0 and BIG["y0"] - 1 < y < BIG["y1"] + 1:
                        continue
                    h = 2.3 + 0.9 * rand.random()
                    b.box(P(rand.choice([C.white, C.cool, C.warm])), (s * x, y, h / 2), (2.0, 2.9, h), 0.06, k=1)
                    b.box(P(rand.choice([C.grey, C.cool, C.mid])), (s * x, y - 0.3, h + 0.18), (1.3, 1.5, 0.36), 0.05, k=1)
                    glow = AMBER() if s < 0 or rand.random() < 0.35 else G(0x7FD4FF, 1.2)
                    b.box(P(C.dark), (s * x, y - 1.44, h * 0.66), (1.3, 0.05, 0.74), 0.02, k=1)
                    b.box(glow, (s * x, y - 1.47, h * 0.66), (1.14, 0.03, 0.58), 0.01, k=1)
                    if rand.random() < 0.7:
                        tower(b, (s * x - s * 0.7, y - 1.0, h), lamps)

    def _big(self, b, rand, lamps):
        """The very large machine on the left, its hatch open for the crew in blue."""
        y0, y1, d, h = BIG["y0"], BIG["y1"], BIG["d"], BIG["h"]
        w = y1 - y0
        cy = (y0 + y1) / 2
        X = -AISLE
        t = Batch()
        t.box(P(C.mid), (-d / 2, 0, 0.09), (d - 0.1, w - 0.1, 0.18), 0.01)
        hy, hw, hz, hh = -0.75, 2.3, 1.55, 1.75  # the hatch
        t.box(P(C.white), (-d / 2, 0, (0.16 + hz - hh / 2) / 2), (d, w, hz - hh / 2 - 0.16), 0.05)
        t.box(P(C.white), (-d / 2, 0, (hz + hh / 2 + h) / 2), (d, w, h - hz - hh / 2), 0.06)
        t.box(P(C.white), (-d / 2, (-w / 2 + hy - hw / 2) / 2, hz), (d - 0.016, hy - hw / 2 + w / 2 - 0.016, hh + 0.1), 0.02)
        t.box(P(C.white), (-d / 2, (w / 2 + hy + hw / 2) / 2, hz), (d - 0.016, w / 2 - hy - hw / 2 - 0.016, hh + 0.1), 0.02)
        t.box(P(C.white), (-d + 0.6, 0, hz), (1.2, w - 0.04, hh + 0.1), 0.02)
        recess(t, hy, hz, hw, hh, 1.5, VIO(), None, wafer=False)
        steel = P(C.steel, 0.25, 0.2, 0.8)
        # Works inside the hatch: mirrors, a source vessel, pipes.
        t.add(steel, ball(1, (0.42, 0.42, 0.42), 28, 18), (-0.95, hy - 0.55, hz - 0.2))
        t.rod(P(C.orange), (-0.95, hy - 0.55, hz + 0.33), 0.2, 0.3, seg=24, bevel=0.03)
        for k in range(3):
            t.rod(WAFER(), (-0.9, hy + 0.35 + 0.02 * k, hz - 0.45 + 0.45 * k), 0.24, 0.05, (0, math.pi / 2 - 0.5, 0.3), 28, 0.01)
            t.add(P([C.blue, C.orange, C.teal][k]), sweep([(-1.3, hy - 1.0, hz - 0.6 + 0.3 * k), (-0.8, hy - 0.2, hz - 0.65 + 0.4 * k), (-1.0, hy + 0.4, hz - 0.5 + 0.35 * k), (-1.3, hy + 1.1, hz - 0.3 + 0.3 * k)], 0.035, 10))
        # Band, name plate, second window, screen, vents.
        t.box(P(C.blue), (0.006, 0, h - 0.34), (0.03, w - 0.1, 0.2), 0.012)
        t.box(P(C.blue), (-d / 2, -w / 2 - 0.006, h - 0.34), (d - 0.1, 0.03, 0.2), 0.012)
        recess(t, 1.75, 1.95, 1.1, 0.8, 0.7, AMBER(), None)
        screen(t, (0.03, 1.75, 1.12), 0.6, 0.42, 0x5CC8FF, rand)
        for k in range(7):
            t.box(P(C.mid), (-d / 2 - 0.9 + 0.3 * k, -w / 2 - 0.003, 0.9), (0.18, 0.012, 0.7), 0.004)
        screen(t, (-0.75, -w / 2 - 0.03, 1.75), 0.55, 0.4, 0x6FF0C8, rand, rot=-math.pi / 2)
        # Roof: drums, a fat duct, boxes.
        t.box(P(C.cool), (-d * 0.5, 0.5, h + 0.25), (d * 0.7, w * 0.55, 0.5), 0.08)
        for k, (yy, r) in enumerate(((-2.1, 0.5), (-0.95, 0.38))):
            t.rod(steel, (-1.3, yy, h + 0.45), r, 0.9, seg=32, bevel=0.1)
            t.rod(P(C.blue if k == 0 else C.orange), (-1.3, yy, h + 0.55), r + 0.015, 0.14, seg=32, bevel=0.02)
        t.add(steel, sweep([(-1.3, -2.1, h + 0.8), (-1.3, -2.1, h + 1.5), (-1.6, -2.1, h + 1.9), (-3.0, -2.1, h + 2.1), (-4.2, -2.1, h + 2.1)], 0.22, 18))
        tl = [Batch(), Batch(), Batch()]
        tower(t, (-0.3, w * 0.45, h), tl)
        tower(t, (-0.3, -w * 0.45, h), tl)
        M = Matrix.Translation((X, cy, 0))
        b.merge(t, M)
        for a, c in zip(lamps, tl):
            a.merge(c, M)
        self.hatch = Vector((X, cy + hy, hz))
        # A hatched work zone on the floor, and the step stand the crew uses.
        for k in range(12):
            b.box(P(C.yellow if k % 2 else C.dark, 0.35), (X + 1.42, y0 + 0.25 + k * 0.5, 0.004), (0.1, 0.5, 0.008), 0.002)
        st = Batch()
        for k in range(3):
            st.box(P(C.yellow), (0.55 - 0.24 * k, 0, 0.24 * (k + 1) - 0.03), (0.3, 0.8, 0.05), 0.015)
        for sy in (-1, 1):
            st.add(P(C.steel, 0.3, 0.1, 0.6), sweep([(0.68, sy * 0.4, 0.0), (0.68, sy * 0.4, 0.2), (0.06, sy * 0.4, 0.75), (0.06, sy * 0.4, 1.5), (-0.1, sy * 0.4, 1.6)], 0.022, 10))
            st.rod(P(C.steel, 0.3, 0.1, 0.6), (-0.05, sy * 0.4, 0.36), 0.022, 0.72, seg=10)
        self.stand_at = (X + 0.42, cy + hy + 0.2)
        b.merge(st, Matrix.Translation((*self.stand_at, 0)))

    def _gallery(self, b):
        """The balcony over the right-hand row: a warm room open to the floor behind a glass rail."""
        g = GALLERY
        x0, x1, y0, y1, z, h = g["x0"], g["x1"], g["y0"], g["y1"], g["z"], g["h"]
        mx, my, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
        b.box(P(C.white), (mx, my, z - 0.14), (w + 0.2, d + 0.2, 0.28), 0.05)
        b.box(P(C.blue), (x0 - 0.1, my, z - 0.14), (0.02, d + 0.1, 0.1), 0.006)
        b.box(P(C.blue), (mx, y0 - 0.1, z - 0.14), (w + 0.1, 0.02, 0.1), 0.006)
        b.box(P(0xA8703F, 0.35, 0.3), (mx, my, z + 0.01), (w, d, 0.03), 0.005)
        b.box(P(C.white), (mx, my, z + h + 0.1), (w + 0.3, d + 0.3, 0.24), 0.06)
        b.box(G(0xFFE3B0, 1.3), (mx - 0.6, my, z + h - 0.03), (w * 0.55, d * 0.6, 0.03), 0.01)
        b.box(P(0xC98B52, 0.5, 0.1), (x1 - 0.05, my, z + h / 2), (0.1, d, h), 0.01)
        b.box(P(0xC98B52, 0.5, 0.1), (mx, y1 - 0.05, z + h / 2), (w, 0.1, h), 0.01)
        for k in range(9):
            b.box(P(0xA8703F, 0.5, 0.1), (x0 + 0.5 + k * 0.52, y1 - 0.12, z + h / 2), (0.05, 0.05, h - 0.1), 0.01)
        # A painting, a plant, a side table with a pot of tea.
        b.box(P(0xE9C46A), (x0 + 2.2, y1 - 0.18, z + 1.45), (1.3, 0.05, 0.85), 0.02)
        b.box(P(0x1F6F8B), (x0 + 2.2, y1 - 0.21, z + 1.45), (1.16, 0.03, 0.71), 0.01)
        b.box(P(0xF4F1DE), (x0 + 2.2, y1 - 0.23, z + 1.25), (1.16, 0.02, 0.22), 0.01)
        b.rod(P(0xE76F51), (x0 + 2.55, y1 - 0.23, z + 1.6), 0.1, 0.02, (math.pi / 2, 0, 0), 20)
        b.rod(P(0xE8E3DA), (x0 + 3.6, y1 - 0.6, z + 0.25), 0.24, 0.48, seg=24, bevel=0.04)
        for k in range(9):
            a = k * 2.4
            r = 0.16 + 0.05 * (k % 3)
            b.add(P(0x2E9E5B, 0.5, 0.1), ball(1, (0.09, 0.05, 0.26), 12, 8), (x0 + 3.6 + r * math.cos(a), y1 - 0.6 + r * math.sin(a), z + 0.78 + 0.08 * (k % 4)), (0.5 * math.sin(a), 0.5 * math.cos(a), 0))
        b.rod(P(0x7A4B27, 0.35, 0.3), (x0 + 1.75, y0 + 1.3, z + 0.62), 0.3, 0.04, seg=28, bevel=0.012)
        b.rod(P(0x7A4B27, 0.35, 0.3), (x0 + 1.75, y0 + 1.3, z + 0.31), 0.035, 0.6, seg=12)
        b.add(P(C.white, 0.25, 0.5), ball(1, (0.11, 0.11, 0.09), 20, 12), (x0 + 1.75, y0 + 1.3, z + 0.73))
        b.add(P(C.white, 0.25, 0.5), sweep([(x0 + 1.66, y0 + 1.3, z + 0.72), (x0 + 1.58, y0 + 1.3, z + 0.77), (x0 + 1.55, y0 + 1.3, z + 0.82)], 0.018, 8))
        # Posts, hand rail, glass.
        for x, y in ((x0, y0), (x0, y1), (x1, y0), (x0, my), (mx, y0)):
            b.box(P(C.white), (x, y, z + h / 2 if (x, y) in ((x0, y0), (x0, y1), (x1, y0)) else z + 0.5), (0.09, 0.09, h if (x, y) in ((x0, y0), (x0, y1), (x1, y0)) else 1.0), 0.02)
        rail = P(C.steel, 0.25, 0.2, 0.8)
        b.rod(rail, (x0, my, z + 1.02), 0.035, d, (math.pi / 2, 0, 0), 14, 0.01)
        b.rod(rail, (mx, y0, z + 1.02), 0.035, w, (0, math.pi / 2, 0), 14, 0.01)
        glass = mat("glass", 0xBFE6FF, rough=0.05, alpha=0.09)
        gl = Batch().box(glass, (x0, my, z + 0.5), (0.02, d - 0.1, 0.9), 0.004).box(glass, (mx, y0, z + 0.5), (w - 0.1, 0.02, 0.9), 0.004)
        o = gl.build("gallery-glass")
        o.visible_shadow = False
        # Legs down to the floor behind the row.
        for x, y in ((x1 - 0.2, y0 + 0.2), (x1 - 0.2, y1 - 0.2), (x0 + 2.4, y0 + 0.2), (x0 + 2.4, y1 - 0.2)):
            b.box(P(C.cool), (x, y, z / 2), (0.22, 0.22, z), 0.03)

    def _table(self, b):
        """The inspection table in the middle of the aisle."""
        x, y = TABLE
        b.box(P(C.white), (x, y, 0.86), (1.9, 1.1, 0.1), 0.045)
        b.box(P(C.blue), (x, y - 0.545, 0.86), (1.7, 0.02, 0.04), 0.008)
        b.box(P(C.cool), (x, y, 0.46), (1.2, 0.62, 0.72), 0.05)
        b.box(P(C.mid), (x, y, 0.05), (1.3, 0.72, 0.1), 0.02)
        for k in range(3):
            b.box(P(C.grey), (x - 0.38 + 0.38 * k, y - 0.315, 0.5), (0.34, 0.015, 0.58), 0.01)
            b.box(P(C.dark), (x - 0.38 + 0.38 * k, y - 0.33, 0.7), (0.14, 0.02, 0.025), 0.008)
        # A light ring that the wafer floats over.
        b.rod(P(C.dark), (x, y, 0.925), 0.40, 0.03, seg=40, bevel=0.01)
        b.add(G(0x9BE4FF, 1.6), torus(0.36, 0.016, 48, 8), (x, y, 0.95))
        for k, c in enumerate((C.orange, C.teal)):
            b.box(P(c, 0.35, 0.4), (x + 0.70, y - 0.28 + 0.3 * k, 0.945), (0.26, 0.2, 0.07), 0.02)
        b.box(P(C.dark), (x - 0.70, y + 0.05, 0.92), (0.3, 0.42, 0.02), 0.008)
        b.box(G(0x5CC8FF, 1.0), (x - 0.70, y + 0.05, 0.932), (0.26, 0.38, 0.006), 0.002)

    # ------------------------------------------------------------ light

    def _lights(self):
        sc = bpy.context.scene
        w = bpy.data.worlds.new("air")
        sc.world = w
        bg = w.node_tree.nodes["Background"] if w.node_tree else None
        if bg is None:
            w.use_nodes = True
            bg = w.node_tree.nodes["Background"]
        bg.inputs[0].default_value = (0.80, 0.88, 1.0, 1)
        bg.inputs[1].default_value = 0.55
        sun = bpy.data.lights.new("key", "SUN")
        sun.energy = 2.6
        sun.angle = math.radians(9)
        sun.color = (1.0, 0.97, 0.92)
        o = obj("key", sun)
        o.rotation_euler = (math.radians(38), math.radians(-24), 0)
        self.key = sun

        def area(name, at, sx, sy, power, c, rot=(0, 0, 0)):
            a = bpy.data.lights.new(name, "AREA")
            a.shape = "RECTANGLE"
            a.size, a.size_y = sx, sy
            a.energy = power
            a.color = c
            q = obj(name, a)
            q.location = at
            q.rotation_euler = rot
            q.visible_camera = False
            q.visible_glossy = False
            return a

        self.wash = area("wash", (0, 14, CEIL - 0.4), 7, 46, 1500, (0.93, 0.97, 1.0))
        area("litho", (-12, 14, CEIL - 0.4), 6, 46, 1500, (1.0, 0.68, 0.26))
        area("right", (12, 14, CEIL - 0.4), 6, 46, 900, (0.9, 0.96, 1.0))
        g = GALLERY
        area("room", ((g["x0"] + g["x1"]) / 2 - 0.8, (g["y0"] + g["y1"]) / 2, g["z"] + g["h"] - 0.1), 2.4, 2.4, 110, (1.0, 0.88, 0.7))
        # A soft light on whoever stands at the balcony rail.
        area("balcony", (g["x0"] - 1.6, g["y0"] - 3.0, g["z"] + 2.6), 1.6, 1.6, 170, (1.0, 0.95, 0.88), (math.radians(62), 0, math.radians(-32)))

    def light_only(self, name, objects):
        """Lets one lamp fall on these objects and nothing else."""
        group = bpy.data.collections.new(name + "-lit")
        for o in objects:
            group.objects.link(o)
        bpy.data.objects[name].light_linking.receiver_collection = group
