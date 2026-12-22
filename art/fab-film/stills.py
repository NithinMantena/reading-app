"""Style frames: one moment, one camera, three ways of drawing it. For choosing a look, not a film.

  python stills.py OUT a|b|c [width] [samples]

Every shape here is a basic solid. A style is a palette, a way of shading and a kind of distance."""
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector

import people
from geom import Batch, ball, cyl, lathe, obj, rbox, srgb, sweep, torus
from people import Person, Pose, SUITS

PI = math.pi

# One entry per style. `ink`: windows, eyes. `pop`: the single accent.
STYLES = {
    "a": dict(shade="soft", fog=0xC2C4E6, floor=0xB4B6DC, machine=0xCFCBEA, machine2=0xBDB9E0, suit=0xFFFDF8, ink=0x3B3A6B, pop=0xFFB22E, mask=0x9DB7E8, glove=0xFFFDF8, near=6.2, far=21.0, top=0.94, blur=0.55, lines=False),
    "b": dict(shade="flat", fog=0xBFE0EC, floor=0x9CCBDD, machine=0x3E78B2, machine2=0x346AA2, suit=0xFFFFFF, ink=0x1D3557, pop=0xFFC233, mask=0x8CC7E0, glove=0xFFFFFF, near=6.0, far=20.0, top=0.95, blur=0.0, lines=False),
    "c": dict(shade="half", fog=0xCFE3DA, floor=0xB2D0C4, machine=0xF3E3C3, machine2=0xE9D5AE, suit=0xFFFFFF, ink=0x25384A, pop=0xF29A2E, mask=0xA6D3DE, glove=0xFFFFFF, near=6.2, far=20.0, top=0.95, blur=0.45, lines=True),
}
S = None
CAM = dict(at=(0.05, -4.75, 1.84), down=4.3, lens=36.0, focus=6.05)
MADE = {}


def paint(c, glow=False, fogged=True):
    """A plain colour, drawn the way the current style draws, fading into the distance."""
    key = (c, glow, fogged)
    if key in MADE:
        return MADE[key]
    m = bpy.data.materials.new(f"p{c:06x}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    if glow:
        sh = N("ShaderNodeEmission")
        sh.inputs[0].default_value = srgb(c)
    elif S["shade"] == "soft":
        sh = N("ShaderNodeBsdfDiffuse")
        sh.inputs[0].default_value = srgb(c)
    else:
        # Two tones and nothing between: lit, or turned away from the light.
        g = N("ShaderNodeNewGeometry")
        d = N("ShaderNodeVectorMath")
        d.operation = "DOT_PRODUCT"
        v = Vector((-0.55, -0.42, 0.72)).normalized()
        d.inputs[1].default_value = v
        L(g.outputs["Normal"], d.inputs[0])
        r = N("ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.02, 0.05
        L(d.outputs["Value"], r.inputs["Value"])
        mx = N("ShaderNodeMix")
        mx.data_type = "RGBA"
        col = srgb(c)
        k = 0.80 if S["shade"] == "flat" else 0.84
        cool = srgb(S["ink"])
        mx.inputs["A"].default_value = tuple(col[i] * k * 0.93 + cool[i] * 0.07 for i in range(3)) + (1,)
        mx.inputs["B"].default_value = col
        L(r.outputs[0], mx.inputs["Factor"])
        flat = N("ShaderNodeEmission")
        L(mx.outputs["Result"], flat.inputs[0])
        sh = flat
        if S["shade"] == "half":  # a little real light, for soft contact shadows
            df = N("ShaderNodeBsdfDiffuse")
            L(mx.outputs["Result"], df.inputs[0])
            q = N("ShaderNodeMixShader")
            q.inputs[0].default_value = 0.45
            L(flat.outputs[0], q.inputs[1])
            L(df.outputs[0], q.inputs[2])
            sh = q
    if fogged:
        cd = N("ShaderNodeCameraData")
        mr = N("ShaderNodeMapRange")
        mr.interpolation_type = "SMOOTHSTEP"
        mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = S["near"], S["far"]
        mr.inputs["To Max"].default_value = S["top"]
        L(cd.outputs["View Distance"], mr.inputs["Value"])
        fac = mr.outputs[0]
        if S["shade"] == "flat":  # distance in clear steps, like cut paper
            sn = N("ShaderNodeMath")
            sn.operation = "SNAP"
            sn.inputs[1].default_value = 0.19
            L(fac, sn.inputs[0])
            fac = sn.outputs[0]
        f = N("ShaderNodeEmission")
        f.inputs[0].default_value = srgb(S["fog"])
        ms = N("ShaderNodeMixShader")
        L(fac, ms.inputs[0])
        L(sh.outputs[0], ms.inputs[1])
        L(f.outputs[0], ms.inputs[2])
        sh = ms
    L(sh.outputs[0], out.inputs[0])
    m["base"] = srgb(c)[:3]
    MADE[key] = m
    return m


# ------------------------------------------------------------------- figures, pared back


def simple_head(look):
    b = Batch()
    skin = paint(look["skin"])
    if look.get("elder"):
        b.add(skin, ball(1, (0.142, 0.148, 0.17), 36, 24, 0.95))
        hair = paint(0xF6F5F0)
        b.add(hair, ball(1, (0.156, 0.152, 0.142), 36, 22, 0.95), (0, -0.045, 0.062))
        b.add(hair, ball(1, (0.115, 0.05, 0.036), 24, 14), (0.02, 0.085, 0.128), (0, 0.12, 0))
        b.add(skin, cyl(0.06, 0.12, 20), (0, -0.01, -0.17))
        ink = paint(S["ink"])
        for s in (-1, 1):
            b.add(ink, sweep(people.rounded_rect(0.078, 0.054, 0.02), 0.0055, 8, closed=True), (s * 0.052, 0.158, 0.024))
        b.add(ink, sweep([(-0.014, 0.162, 0.03), (0.014, 0.162, 0.03)], 0.005, 8))
        return b.mesh("head")
    suit = paint(S["suit"])
    b.add(suit, ball(1, (0.170, 0.176, 0.184), 40, 26, 0.97))
    b.add(suit, ball(1, (0.118, 0.105, 0.075), 28, 16), (0, 0, -0.17))
    b.add(skin, ball(1, (0.130, 0.112, 0.108), 36, 22), (0, 0.086, 0.006))
    # The mask is the lower half of the face, one clean shape.
    b.add(paint(S["mask"]), ball(1, (0.1295, 0.120, 0.072), 36, 20, 0.92), (0, 0.087, -0.052))
    if look.get("specs"):
        for x, z, q in ((-0.066, 0.086, 0.031), (-0.018, 0.102, 0.036), (0.036, 0.098, 0.034), (0.080, 0.074, 0.026)):
            b.add(paint(0x1B1B22), ball(q, (1.05, 0.85, 0.95), 18, 12), (x, 0.150 - abs(x) * 0.35, z))
    return b.mesh("head")


def simple_eyes(look):
    b = Batch()
    y = 0.149 if look.get("elder") else 0.189
    for s in (-1, 1):
        b.add(paint(0x23262F), ball(1, (0.0165, 0.012, 0.026), 18, 12), (s * 0.05, y, 0))
    if look.get("specs"):
        blue = paint(0x1F45D8)
        for s in (-1, 1):
            b.add(blue, sweep(people.rounded_rect(0.092, 0.076, 0.026), 0.0085, 10, closed=True), (s * 0.055, 0.206, 0), (0, 0, -s * 0.15))
        b.add(blue, sweep([(-0.012, 0.211, 0.01), (0.012, 0.211, 0.01)], 0.0075, 8))
    return b.mesh("eyes")


def simple_hand(look, side):
    m = paint(look["skin"] if look.get("elder") else S["glove"])
    b = Batch().add(m, ball(1, (0.044, 0.048, 0.056), 20, 14), (0, 0, 0.036))
    b.add(m, ball(1, (0.018, 0.02, 0.036), 12, 8), (-side * 0.026, 0.032, 0.036), (-0.5, 0, 0))
    return b.mesh("hand")


def simple_boot(look):
    m = paint(S["ink"] if look.get("elder") else S["suit"])
    return Batch().add(m, ball(1, (0.066, 0.124, 0.07), 26, 16, 0.86), (0, 0.036, 0.066)).mesh("boot")


def simple_badge(self):
    b = Batch()
    if self.look.get("elder"):
        b.add(paint(0xFFFFFF), ball(1, (0.056, 0.03, 0.15), 20, 14, 0.85), (0, 0.108, 0.075))
        b.add(paint(0xD8323C), sweep([(0, 0.138, 0.17), (0, 0.143, 0.06), (0, 0.140, -0.04)], [(0.013, 0.007), (0.022, 0.008), (0.01, 0.006)], 10))
    else:
        b.add(paint(S["suit"]), ball(0.01), (0, 0, 0))
    self.badge = b.build(self.name + "-badge")


def figures():
    people._m = lambda name, c, rough=0, coat=0: paint(c)
    people.head_mesh, people.eyes_mesh, people.hand_mesh, people.boot_mesh = simple_head, simple_eyes, simple_hand, simple_boot
    Person._badge = simple_badge
    s = S["suit"]
    SUITS["white"] = dict(suit=s, seam=s, glove=S["glove"], boot=s, sole=s, band=None)
    SUITS["dark"] = dict(suit=S["ink"], seam=S["ink"], glove=None, boot=S["ink"], sole=S["ink"], band=None)


def stand(x, y, yaw, size=1.0, spread=0.11, **k):
    return Pose(x, y, yaw, **k).stand(size, spread)


def stride(p, size, step=0.30, lead=1):
    """Mid-step: one foot ahead with the heel down, the other pushing off."""
    c, s = math.cos(p.yaw), math.sin(p.yaw)
    p.feet = []
    for sx in (-1, 1):
        ly = step * (1 if sx == lead else -1) * size
        lx = sx * 0.085 * size
        p.feet.append((p.x + lx * c - ly * s, p.y + lx * s + ly * c, 0.0, p.yaw, 0.22 if sx == lead else -0.55))
    p.hip = 0.765
    return p


# ------------------------------------------------------------------- the set


def machine(b, side, y, w=2.5, h=2.15, window=True, lit=False, tone=0):
    """One block, one window, one lamp."""
    d = 2.2
    x = side * (2.65 + d / 2)
    b.box(paint(S["machine2"] if tone else S["machine"]), (x, y, h / 2), (d, w, h), 0.11, k=4)
    f = side * 2.65
    if window:
        b.box(paint(S["pop"], glow=S["shade"] != "flat") if lit else paint(S["ink"]), (f, y + 0.18 * side * 0, 1.42), (0.05, w * 0.52, 0.72), 0.024, k=3)
    b.rod(paint(S["machine2"] if not tone else S["machine"]), (x - side * 0.6, y, h + 0.1), 0.05, 0.22, seg=16, bevel=0.01)
    b.add(paint(0x55C98A, glow=S["shade"] != "flat"), ball(0.085), (x - side * 0.6, y, h + 0.26))


def robot(b, side, y, load=True):
    x = side * 1.72
    z = 3.02
    b.box(paint(S["ink"]), (x, y, z + 0.34), (0.12, 0.3, 0.2), 0.04)
    b.box(paint(S["pop"]), (x, y, z), (0.74, 0.92, 0.46), 0.09 if S["shade"] == "flat" else 0.15, k=5)
    b.box(paint(S["ink"]), (x, y - 0.462, z + 0.02), (0.42, 0.03, 0.13), 0.014, k=3)
    if load:
        b.box(paint(S["suit"]), (x, y, z - 0.42), (0.42, 0.42, 0.32), 0.08, k=4)


def build_set():
    b = Batch()
    b.box(paint(S["floor"]), (0, 30, -0.05), (80, 90, 0.1), 0.001)
    for i, y in enumerate((0.15, 2.95, 5.75, 8.55, 11.35, 14.15, 16.95, 19.75)):
        for side in (-1, 1):
            tall = 2.15 + 0.28 * ((i * 2 + (side > 0)) % 3 == 1)
            machine(b, side, y, h=tall, lit=(i + (side > 0)) % 2 == 1, window=not (i == 0 and side < 0), tone=(i + (side > 0)) % 2)
    # One rail a side, hung from above, and a robot or two on each.
    for side in (-1, 1):
        b.box(paint(S["machine2"]), (side * 1.72, 14, 3.5), (0.13, 44, 0.13), 0.04)
        for y in (3.2, 9.4, 15.6):
            b.rod(paint(S["machine2"]), (side * 1.72, y, 4.8), 0.035, 2.5, seg=12)
    robot(b, 1, 2.5)
    robot(b, -1, 6.2)
    robot(b, 1, 10.5, False)
    robot(b, -1, 14.5)
    # The balcony: a plain lit opening over the right-hand row.
    b.box(paint(S["machine"]), (4.35, 8.4, 3.30), (2.9, 1.6, 2.5), 0.1, k=4)
    b.box(paint(0xF7D9A0 if S["shade"] != "flat" else 0xFFDD8A, glow=True), (4.2, 7.60, 3.18), (1.9, 0.06, 1.55), 0.028, k=3)
    b.box(paint(S["machine2"]), (4.2, 7.2, 2.36), (2.25, 0.12, 0.80), 0.05)
    b.build("set")


def screen(at, yaw, w=0.42, h=0.34):
    b = Batch().box(paint(S["ink"]), (0, 0, 0), (w + 0.07, 0.05, h + 0.07), 0.024, k=3)
    b.box(paint(0x9FE0F0, glow=S["shade"] != "flat"), (0, -0.026, 0), (w, 0.02, h), 0.009, k=2)
    o = b.build("screen")
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(yaw, 4, "Z")
    return o


def cart(at, yaw):
    b = Batch().box(paint(S["pop"]), (0, 0, 0.26), (0.66, 1.1, 0.09), 0.044, k=4)
    for sx in (-0.25, 0.25):
        for sy in (-0.4, 0.4):
            b.rod(paint(S["ink"]), (sx, sy, 0.1), 0.1, 0.07, (0, PI / 2, 0), 26, 0.02)
        b.add(paint(S["ink"]), sweep([(sx * 1.1, -0.5, 0.3), (sx * 1.1, -0.56, 0.98)], 0.021, 10))
    b.rod(paint(S["ink"]), (0, -0.56, 0.98), 0.024, 0.60, (0, PI / 2, 0), 14, 0.01)
    for sy, c in ((-0.23, S["machine2"]), (0.25, S["mask"])):
        b.box(paint(c), (0, sy, 0.50), (0.44, 0.42, 0.40), 0.08, k=4)
    o = b.build("cart")
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(yaw, 4, "Z")
    return o


def loc(p, size, w):
    c, s = math.cos(p.yaw), math.sin(p.yaw)
    dx, dy = w[0] - p.x, w[1] - p.y
    return np.array((dx * c + dy * s, -dx * s + dy * c, w[2] - p.z)) / size


def build_people():
    who = []

    def add(name, skin, size, p, **look):
        q = Person(name, dict(suit="dark" if look.get("elder") else "white", skin=skin, **look), size)
        q.update(p)
        who.append(q)
        return q

    # 1. Left, in front: working a screen, half turned to us.
    s = 1.0
    screen((-2.60, 0.42, 1.42), PI / 2 + 0.0)
    p = stand(-1.80, 0.86, 2.02, s, 0.12)
    p.rh = loc(p, s, (-2.50, 0.46, 1.40))
    p.rel = np.array((0.7, -0.4, -0.7))
    p.lh = np.array((-0.25, 0.08, 0.82))
    p.lean, p.hyaw, p.hpitch, p.hx = 0.06, 0.52, 0.0, 0.02
    add("tapper", 0xE8B48C, s, p, brow=0x3A2A22)

    # 2. Middle: Nithin, coming toward us with a tablet.
    s = 0.98
    p = stride(Pose(-0.58, 1.45, PI + 0.05), s, 0.26, 1)
    p.lh, p.rh = np.array((-0.12, 0.31, 1.03)), np.array((0.15, 0.32, 1.05))
    p.hyaw, p.hpitch, p.lean = -0.06, 0.02, 0.05
    n = add("nithin", 0xC1814F, s, p, specs=1, brow=0x15131A)
    t = Batch().box(paint(S["ink"]), (0, 0, 0), (0.25, 0.022, 0.33), 0.011, k=3).build("tablet")
    t.matrix_world = Matrix.Translation(n.root_m @ Vector((0.015, 0.36, 1.09))) @ Matrix.Rotation(p.yaw, 4, "Z") @ Matrix.Rotation(-0.75, 4, "X")

    # 3. Right, in front: one pushes a cart our way, one walks beside it, talking.
    s, yaw = 1.03, 2.72
    p = stride(Pose(2.06, 1.62, yaw), s, 0.30, -1)
    f = Vector((-math.sin(yaw), math.cos(yaw), 0))
    at = Vector((p.x, p.y, 0)) + f * 1.02
    cart(at, yaw)
    r = Vector((math.cos(yaw), math.sin(yaw), 0))
    for k, n_ in ((-1, "lh"), (1, "rh")):
        w = at - f * 0.56 + r * 0.2 * k
        setattr(p, n_, loc(p, s, (w.x, w.y, 0.99)))
    p.lean, p.hyaw, p.hpitch = 0.13, 0.42, 0.02
    add("pusher", 0x9A6440, s, p, brow=0x1C1512)

    s = 0.95
    p = stand(0.88, 1.40, -2.82, s, 0.11)
    p.rh, p.lh = np.array((0.30, 0.30, 1.16)), np.array((-0.20, 0.30, 0.98))
    p.hyaw, p.hroll, p.side = 0.12, 0.05, 0.03
    add("talker", 0xF0C6A2, s, p, brow=0x4A3428)

    # 4. Further back, a few people doing simple things.
    for i, (x, y, yaw, walk, skin) in enumerate(((-0.05, 5.9, -PI / 2 - 0.35, 0, 0xC98A5C), (0.72, 6.1, PI / 2 + 0.35, 0, 0xE8B48C), (-1.75, 8.4, PI, 1, 0xD9A074), (-0.35, 11.6, 0.1, 1, 0xE8B48C), (1.9, 12.6, -PI / 2 - 0.4, 0, 0xC98A5C), (0.4, 16.5, PI, 1, 0xE8B48C))):
        p = stride(Pose(x, y, yaw), 1, 0.26, 1 if i % 2 else -1) if walk else stand(x, y, yaw)
        if walk:
            k = 1 if i % 2 else -1
            p.rh, p.lh = np.array((0.24, 0.06 - 0.18 * k, 0.84)), np.array((-0.24, 0.06 + 0.18 * k, 0.84))
        else:
            p.rh, p.lh = np.array((0.24, 0.30, 1.08)), np.array((-0.2, 0.28, 0.98))
        add(f"far{i}", skin, 0.97 + 0.03 * (i % 3), p)

    # The older man in the lit opening, looking down over the floor.
    p = stand(4.15, 7.44, PI - 0.22, 1.02)
    p.z = 2.10
    p.feet = [(a[0], a[1], 2.10, a[3], a[4]) for a in p.feet]
    p.lh, p.rh = np.array((-0.10, 0.23, 1.06)), np.array((0.14, 0.24, 1.10))
    p.hpitch = -0.14
    add("elder", 0xEBBE98, 1.02, p, elder=1)
    return who


# ------------------------------------------------------------------- picture


def setup(width, samples):
    sc = bpy.context.scene
    c = bpy.data.cameras.new("camera")
    o = obj("camera", c)
    o.location = CAM["at"]
    o.rotation_euler = (math.radians(90 - CAM["down"]), 0, 0)
    c.lens = CAM["lens"]
    if S["blur"]:
        c.dof.use_dof = True
        c.dof.focus_distance = CAM["focus"]
        c.dof.aperture_fstop = 0.16 / S["blur"]
    sc.camera = o
    w = bpy.data.worlds.new("air")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    # We see the fog's colour; the light it gives is a soft neutral sky.
    lp, mx = nt.nodes.new("ShaderNodeLightPath"), nt.nodes.new("ShaderNodeMixShader")
    seen = nt.nodes.new("ShaderNodeBackground")
    seen.inputs[0].default_value = srgb(S["fog"])
    bg.inputs[0].default_value = (0.86, 0.93, 1.0, 1)
    bg.inputs[1].default_value = 0.62
    nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0])
    nt.links.new(bg.outputs[0], mx.inputs[1])
    nt.links.new(seen.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes["World Output"].inputs[0])
    sun = bpy.data.lights.new("key", "SUN")
    sun.energy, sun.angle, sun.color = 2.7, math.radians(24), (1.0, 0.95, 0.86)
    k = obj("key", sun)
    k.rotation_euler = Vector((0.50, 0.42, -0.80)).to_track_quat("-Z", "Y").to_euler()
    sc.render.engine = "CYCLES"
    cy = sc.cycles
    cy.samples, cy.use_denoising, cy.use_adaptive_sampling = samples, S["shade"] != "flat", False
    cy.max_bounces, cy.diffuse_bounces = 3, 2
    sc.render.resolution_x, sc.render.resolution_y = width, width * 9 // 16
    sc.view_settings.view_transform = "Standard"


def ground_shadows():
    """Flat ovals under everything, for the styles with no cast shadow."""
    if S["shade"] != "flat":
        return
    b = Batch()
    dark = paint(0x7DB4CB)
    for x, y, rx, ry in ((-1.75, 0.83, 0.36, 0.2), (-0.56, 1.45, 0.36, 0.24), (1.72, 1.05, 0.72, 0.62), (0.9, 1.40, 0.34, 0.2), (-0.05, 5.9, 0.36, 0.2), (0.72, 6.1, 0.36, 0.2), (-1.75, 8.4, 0.36, 0.22)):
        b.add(dark, cyl(1, 0.004, 48), (x + 0.12, y + 0.04, 0.003), None, (rx, ry, 1))
    b.build("shadows")


def lines(out, width, base):
    """Thin ink lines, found where shapes end: at twice the size, then brought down."""
    from PIL import Image, ImageFilter

    sc = bpy.context.scene
    sc.camera.data.dof.use_dof = False
    sc.cycles.samples, sc.cycles.use_denoising = 1, False
    sc.cycles.pixel_filter_type, sc.cycles.filter_width = "BOX", 0.01
    k = 3
    sc.render.resolution_x, sc.render.resolution_y = width * k, width * 9 // 16 * k
    sc.view_settings.view_transform = "Raw"
    sc.render.image_settings.color_depth = "16"
    lay = bpy.context.view_layer
    got = {}
    for o in bpy.data.objects:
        if "-eyes" in o.name or "-brow" in o.name:
            o.hide_render = True
    for m in MADE.values():  # plain colours, no light and no fog
        nt = m.node_tree
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs[0].default_value = (*m["base"], 1)
        nt.links.new(e.outputs[0], next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL").inputs[0])
    for kind in ("colour", "normal", "depth"):
        m = bpy.data.materials.new(kind)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        e, o = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(e.outputs[0], o.inputs[0])
        if kind == "normal":
            g, a = nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeVectorMath")
            a.operation = "MULTIPLY_ADD"
            a.inputs[1].default_value = a.inputs[2].default_value = (0.5, 0.5, 0.5)
            nt.links.new(g.outputs["Normal"], a.inputs[0])
            nt.links.new(a.outputs[0], e.inputs[0])
        else:
            g, a = nt.nodes.new("ShaderNodeCameraData"), nt.nodes.new("ShaderNodeMath")
            a.operation = "DIVIDE"
            a.inputs[1].default_value = 30.0
            nt.links.new(g.outputs["View Z Depth"], a.inputs[0])
            nt.links.new(a.outputs[0], e.inputs[0])
        lay.material_override = None if kind == "colour" else m
        path = f"{out}/_{kind}.png"
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(path)
        im.colorspace_settings.name = "Non-Color"
        a = np.empty(len(im.pixels), np.float32)
        im.pixels.foreach_get(a)
        got[kind] = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
        os.remove(path)
    lay.material_override = None
    n, z = got["normal"] * 2 - 1, got["depth"][..., 0] * 30
    z = np.where(z < 0.05, 60, z)
    c = got["colour"]
    e = np.zeros(z.shape, np.float32)
    for ax in (0, 1):
        lo, hi = [slice(None)] * 2, [slice(None)] * 2
        lo[ax], hi[ax] = slice(None, -1), slice(1, None)
        lo, hi = tuple(lo), tuple(hi)
        zz = np.minimum(z[lo], z[hi])
        dc = np.abs(c[lo] - c[hi]).sum(2)
        dn = 1 - (n[lo] * n[hi]).sum(2)
        # Depth that bends sharply, not a surface merely seen at a slant.
        d2 = np.zeros(z.shape, np.float32)
        mid = [slice(None)] * 2
        mid[ax] = slice(1, -1)
        d2[tuple(mid)] = np.abs(np.diff(z, 2, axis=ax))
        hit = (dc > 0.03) | ((dn > 0.85) & (zz < 9)) | (np.maximum(d2[lo], d2[hi]) > 0.022 * zz)
        e[lo] = np.maximum(e[lo], hit)
    fade = np.clip(1 - (z - 6.6) / 3.4, 0, 1)
    a = Image.fromarray((e * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * round(width / 600) + 1))
    f = Image.fromarray((fade * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    size = (width, width * 9 // 16)
    a = np.asarray(a.resize(size, Image.BOX)).astype(float) / 255 * np.asarray(f.resize(size, Image.BOX)) / 255
    pic = np.asarray(Image.open(base).convert("RGB")).astype(float)
    ink = np.array([(S["ink"] >> s) & 255 for s in (16, 8, 0)], float)
    k = (a * 0.86)[..., None]
    Image.fromarray((pic * (1 - k) + ink * k).round().astype(np.uint8)).save(base)


def main():
    global S
    out, style = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 1600
    samples = int(sys.argv[4]) if len(sys.argv) > 4 else 48
    S = STYLES[style]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    figures()
    build_set()
    build_people()
    ground_shadows()
    setup(width, samples)
    t = time.time()
    path = f"{out}/style-{style}.png"
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("render", style, round(time.time() - t, 1), "s")
    if S["lines"]:
        lines(out, width, path)
        print("with lines", round(time.time() - t, 1), "s")


if __name__ == "__main__":
    main()
