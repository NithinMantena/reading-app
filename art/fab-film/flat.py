"""The flat, drawn style: one wide factory scene, drawn three entirely different ways.

  python flat.py OUT paper|ink|print [scale]

STAGE says who and what is where; it knows nothing about style. Each class below is a style: it
decides what a wall, a machine, a robot and a person look like. `far` runs from 0 (front) to 1 (lost in fog)."""
import math
import sys
import time

import numpy as np
import skia
from PIL import Image, ImageFilter

W, H = 1920, 1080
PI = math.pi


# ------------------------------------------------------------------------------ shapes


def rr(x, y, w, h, r=0, r2=None):
    """A box from its top left; r rounds the top corners, r2 the bottom ones."""
    r2 = r if r2 is None else r2
    q = skia.RRect()
    q.setRectRadii(skia.Rect.MakeXYWH(x, y, w, h), [(r, r), (r, r), (r2, r2), (r2, r2)])
    return skia.Path.RRect(q)


def oval(cx, cy, rx, ry=None):
    ry = rx if ry is None else ry
    return skia.Path.Oval(skia.Rect.MakeLTRB(cx - rx, cy - ry, cx + rx, cy + ry))


def poly(pts):
    return skia.Path.Polygon([skia.Point(*p) for p in pts], True)


def soft(pts, closed=True, t=0.5):
    """A smooth curve through points."""
    n, b = len(pts), skia.PathBuilder()
    g = lambda i: np.array(pts[i % n] if closed else pts[max(0, min(n - 1, i))], float)
    b.moveTo(*map(float, pts[0]))
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        a, c = p1 + (p2 - p0) * t / 3, p2 - (p3 - p1) * t / 3
        b.cubicTo(*map(float, (*a, *c, *p2)))
    if closed:
        b.close()
    return b.detach()


def tube(pts, w0, w1=None, n=26):
    """A limb: a bent line with width, rounded at both ends."""
    w1 = w0 if w1 is None else w1
    m = skia.PathMeasure(soft(pts, False, 1.0), False)
    L = m.getLength()
    left, right = [], []
    for i in range(n):
        p, d = m.getPosTan(L * i / (n - 1))
        w = (w0 + (w1 - w0) * i / (n - 1)) / 2
        left.append((p.x() - d.y() * w, p.y() + d.x() * w))
        right.append((p.x() + d.y() * w, p.y() - d.x() * w))
    out = poly(left + right[::-1])
    out = skia.Op(out, oval(*pts[0], w0 / 2), skia.kUnion_PathOp)
    return skia.Op(out, oval(*pts[-1], w1 / 2), skia.kUnion_PathOp)


def join(*paths):
    out = paths[0]
    for p in paths[1:]:
        out = skia.Op(out, p, skia.kUnion_PathOp)
    return out


def cut(a, b):
    return skia.Op(a, b, skia.kIntersect_PathOp)


def less(a, b):
    return skia.Op(a, b, skia.kDifference_PathOp)


def rgb(h):
    return np.array([(h >> s) & 255 for s in (16, 8, 0)], float)


def mix(a, b, k):
    r = rgb(a) * (1 - k) + rgb(b) * k
    return (int(r[0]) << 16) | (int(r[1]) << 8) | int(r[2])


def col(h, a=1.0):
    return skia.Color(int(h >> 16) & 255, int(h >> 8) & 255, int(h) & 255, int(255 * a))


# ------------------------------------------------------------------------------ the scene

VP = (960, 612)  # where everything going into the distance ends up
SKIN = dict(a=0xF0CDB5, b=0xC99673, c=0xA67A60, d=0xE3B594)
# Openings in the walls, one behind another: left, right, top, floor line, distance.
WALLS = [(128, 1792, 74, 950, 0.10), (386, 1534, 178, 878, 0.36), (590, 1330, 300, 822, 0.58), (746, 1174, 414, 780, 0.78)]
# Machines: left edge, width, height, floor line, distance, kind.
MACHINES = [
    (836, 62, 74, 768, 0.88, 1), (1026, 60, 92, 768, 0.88, 0),
    (690, 104, 128, 796, 0.74, 0), (1122, 108, 108, 796, 0.74, 2),
    (520, 150, 176, 838, 0.54, 2), (1256, 146, 206, 838, 0.54, 1),
    (300, 206, 262, 894, 0.32, 1), (1432, 214, 228, 894, 0.32, 0),
    (-30, 262, 372, 968, 0.04, 0), (1716, 250, 330, 968, 0.04, 2),
]
# Robots crossing: x, y of the rail, size, distance, way they face, carrying something.
CROSS = [(330, 214, 1.0, 0.08, 1, 1), (1470, 214, 1.0, 0.08, -1, 0), (700, 344, 0.62, 0.42, -1, 1), (1240, 344, 0.62, 0.42, 1, 1)]
RAILS = [(214, 0.08, 1.0), (344, 0.42, 0.62)]
# Rails into the distance start here, off the top, and robots sit along them (1 is nearest).
DEEP = [((640, -150), (0.74, 0.43, 0.24, 0.13)), ((1280, -150), (0.50, 0.29, 0.17, 0.10))]

# People. at: feet. h: height. face: -1 left, 0 to us, 1 right. arms: elbow and hand, in heights from the feet.
STAGE = [
    dict(at=(905, 786), h=62, far=0.80, face=0, skin="a", arms=(((-0.24, 0.40), (-0.22, 0.28)), ((0.24, 0.40), (0.22, 0.28)))),
    dict(at=(1008, 790), h=64, far=0.78, face=-1, skin="c", arms=(((-0.2, 0.40), (-0.30, 0.46)), ((0.2, 0.38), (0.12, 0.28))), step=1),
    dict(at=(842, 828), h=88, far=0.62, face=1, skin="d", arms=(((-0.22, 0.40), (-0.16, 0.28)), ((0.24, 0.42), (0.36, 0.48))), step=1),
    dict(at=(1092, 832), h=90, far=0.60, face=-1, skin="b", arms=(((-0.22, 0.42), (-0.34, 0.52)), ((0.22, 0.40), (0.20, 0.27)))),
    dict(at=(712, 868), h=118, far=0.44, face=-1, skin="b", arms=(((-0.26, 0.46), (-0.44, 0.52)), ((0.22, 0.38), (0.18, 0.27)))),
    dict(at=(1196, 872), h=120, far=0.42, face=1, skin="a", arms=(((-0.22, 0.38), (-0.20, 0.27)), ((0.26, 0.46), (0.42, 0.56)))),
    dict(at=(968, 880), h=124, far=0.40, face=0, skin="d", mood="happy", arms=(((-0.25, 0.44), (-0.12, 0.40)), ((0.25, 0.44), (0.12, 0.40))), prop="box"),
]
FRONT = [
    # Two at a machine: one pressing, one not so sure about it.
    dict(at=(318, 1000), h=200, face=-1, skin="a", mood="keen", arms=(((-0.25, 0.46), (-0.44, 0.55)), ((0.24, 0.40), (0.22, 0.27)))),
    dict(at=(470, 1018), h=188, face=-1, skin="c", mood="doubt", arms=(((-0.25, 0.36), (-0.10, 0.44)), ((0.27, 0.42), (0.20, 0.30)))),
    # Two carrying one box, badly.
    dict(at=(668, 1026), h=196, face=1, skin="d", mood="strain", step=1, lean=-0.03, arms=(((0.02, 0.34), (0.25, 0.36)), ((0.24, 0.32), (0.30, 0.34)))),
    dict(at=(872, 1020), h=204, face=-1, skin="b", mood="strain", step=1, lean=0.04, arms=(((-0.24, 0.32), (-0.30, 0.34)), ((0.02, 0.34), (-0.25, 0.36)))),
    # Nithin.
    dict(at=(1076, 1008), h=206, face=0, skin="b", mood="calm", who="nithin", prop="tablet", arms=(((-0.29, 0.38), (-0.13, 0.33)), ((0.29, 0.38), (0.13, 0.33)))),
    # One who has seen something up there, and one who finds it funny.
    dict(at=(1288, 1026), h=198, face=1, skin="a", mood="wow", arms=(((-0.28, 0.44), (-0.24, 0.62)), ((0.28, 0.52), (0.36, 0.80)))),
    dict(at=(1428, 1004), h=186, face=-1, skin="c", mood="happy", arms=(((-0.24, 0.36), (-0.09, 0.32)), ((0.24, 0.36), (0.09, 0.31)))),
    # A cart going home.
    dict(at=(1716, 1030), h=202, face=-1, skin="d", mood="calm", step=1, lean=-0.03, arms=(((-0.10, 0.36), (-0.36, 0.42)), ((-0.02, 0.32), (-0.34, 0.40)))),
]
CRATE = (770, 958, 92, 62)  # what the two are carrying: middle, and size
CART = (1572, 1030)
WINDOW = (1566, 384, 150, 128)  # where Morris Chang stands
MOODS = {
    # eyes, how open, brow height, brow slope (down towards the nose is positive), where they look
    "calm": ("dot", 1.0, 0.0, 0.0, (0, 0)), "keen": ("dot", 1.1, 0.012, 0.1, (0, 0)), "doubt": ("half", 0.8, 0.004, 0.6, (0, 0)),
    "strain": ("squeeze", 1, -0.006, 0.8, (0, 0)), "wow": ("dot", 1.45, 0.030, -0.5, (0.3, 0.9)), "happy": ("arc", 1, 0.014, -0.2, (0, 0)),
}


class Style:
    def __init__(self, scale):
        self.s = scale
        self.rng = np.random.default_rng(7)

    def surface(self, colour):
        s = skia.Surface(W * self.s, H * self.s)
        c = s.getCanvas()
        c.clear(col(colour))
        c.scale(self.s, self.s)
        return s, c

    def pixels(self, s):
        a = s.toarray(colorType=skia.kRGBA_8888_ColorType)[..., :3].astype(np.float32)
        return a

    def noise(self, blur, seed):
        """Even noise from 0 to 1 at the working size."""
        k = max(1, int(blur * self.s / 3))
        rng = np.random.default_rng(seed)
        im = Image.fromarray((rng.random((H * self.s // k + 1, W * self.s // k + 1)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))
        a = np.asarray(im.resize((W * self.s, H * self.s), Image.BICUBIC), np.float32)
        return np.clip((a - a.mean()) / (a.std() * 5) + 0.5, 0, 1)

    def draw(self):
        self.back()
        for i, w in reversed(list(enumerate(WALLS))):
            for m in MACHINES:
                if (i == 3 and m[4] > 0.8):
                    self.machine(*m)
            self.wall(i, *w)
            for m in MACHINES:
                lo, hi = [(-1, 0.1), (0.1, 0.4), (0.4, 0.6), (0.6, 0.8)][i]
                if i and lo < m[4] <= hi:
                    self.machine(*m)
            if i == 1:
                self.window(*WINDOW)
            for p in STAGE:
                lo, hi = [(-1, 0.1), (0.1, 0.45), (0.45, 0.65), (0.65, 0.9)][i]
                if lo < p["far"] <= hi:
                    self.someone(p)
        for (x, y), stops in DEEP:
            self.deep_rail(x, y)
            for t in sorted(stops):
                self.robot_front(VP[0] + (x - VP[0]) * t, VP[1] + (y - VP[1]) * t, 1.5 * t, min(0.92, 1.02 - 1.25 * t))
        for y, far, size in RAILS[::-1]:
            self.cross_rail(y, far, size)
            for r in CROSS:
                if r[1] == y:
                    self.robot_side(*r)
        for m in MACHINES:
            if m[4] < 0.1:
                self.machine(*m)
        for p in sorted(FRONT, key=lambda p: p["at"][1]):
            self.someone(p)
        self.crate(*CRATE)
        self.cart(*CART)
        return self.finish()

    def someone(self, p):
        """Turns a person into places on the page, then lets the style draw them."""
        x, y = p["at"]
        h, lean = p["h"], p.get("lean", 0.0)
        P = lambda u, v: (x + (u + lean * v) * h, y - v * h)
        q = dict(P=P, h=h, x=x, y=y, f=p["face"], far=p.get("far", 0.0), skin=SKIN[p["skin"]], mood=MOODS[p.get("mood", "calm")], who=p.get("who"), prop=p.get("prop"), step=p.get("step", 0))
        q["arms"] = p["arms"]
        self.person(**q)


# ------------------------------------------------------------------------------ 1. cut paper


class Paper(Style):
    """Coloured paper, cut with scissors and laid in layers. No lines at all; edges and shadows do the work."""

    fog, wallc, floor, white, ink = 0xF3F0E9, 0xB5C6C6, 0xD9DDD6, 0xFDFCF8, 0x4C5760
    sand, rose, sage, blue = 0xE2CDB4, 0xDDA08A, 0xB4C6B2, 0xA9C6D6

    def tone(self, c, far):
        return mix(c, self.fog, far * 0.93)

    def piece(self, path, c, far=0.0, lift=3.0):
        cv, k = self.c, 1 - 0.75 * far
        cv.save()
        cv.translate(lift * 0.7, lift * 1.15)
        cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(0x5A5F66, 0.30 * k), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, max(0.6, lift * 0.85))))
        cv.restore()
        cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(self.tone(c, far))))
        cv.save()  # the cut edge catches a little light
        cv.clipPath(path, True)
        cv.drawPath(path, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.5, Color=col(0xFFFFFF, 0.45 * k)))
        cv.restore()

    def mark(self, path, c, far=0.0):
        self.c.drawPath(path, skia.Paint(AntiAlias=True, Color=col(self.tone(c, far))))

    def back(self):
        self.srf, self.c = self.surface(self.fog)
        self.mark(oval(960, 640, 150, 170), 0xFBF9F4)

    def wall(self, i, l, r, t, b, far):
        hole = rr(l, t, r - l, H, 70 - 12 * i)
        self.piece(less(rr(-60, -60, W + 120, b + 60), hole), self.wallc, far, 9 - i * 1.6)
        self.piece(rr(-60, b, W + 120, H, 0), self.floor, far * 0.85, 2.5)

    def window(self, x, y, w, h):
        self.mark(rr(x, y, w, h, 16), 0xFBEFD2, 0.1)
        cx, by = x + w / 2, y + h
        f = 0.16
        clip = rr(x, y, w, h, 16)
        for p, c, lift in (
            (rr(cx - 34, by - 52, 68, 70, 28), 0x5F6B7C, 2), (poly([(cx - 9, by - 53), (cx + 9, by - 53), (cx, by - 24)]), 0xFFFFFF, 0), (poly([(cx - 3, by - 50), (cx + 3, by - 50), (cx + 4, by - 30), (cx, by - 24), (cx - 4, by - 30)]), 0xC9796A, 0),
            (oval(cx, by - 74, 21, 23), SKIN["a"], 1.5), (less(oval(cx, by - 80, 24, 22), oval(cx + 1, by - 66, 20, 19)), 0xFFFFFF, 1)):
            q = cut(p, clip)
            self.piece(q, c, f, lift) if lift else self.mark(q, c, f)
        for s in (-1, 1):
            self.c.drawPath(oval(cx + s * 8, by - 73, 6.2), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.8, Color=col(0x5B5B60)))
            self.mark(oval(cx + s * 8, by - 73, 1.9, 2.5), self.ink)
        self.piece(rr(x - 12, by - 5, w + 24, 14, 5), self.wallc, 0.22, 3)

    def machine(self, x, w, h, b, far, kind):
        k = h / 330
        self.piece(rr(x, b - h, w, h, 30 * k + 4, 4), (self.sand, self.sage, self.rose)[kind], far + 0.12 * (kind == 2), 5 * (1 - far) + 1)
        cx = x + w / 2 + (w * 0.10 if x < 0 else -w * 0.05 if x > 1700 else 0)
        if kind == 0:
            self.mark(oval(cx, b - h * 0.62, h * 0.17), self.ink, far + 0.25 * (1 - far))
            self.piece(oval(cx, b - h * 0.62, h * 0.115), 0xF6E2B4, far, 1.5)
        elif kind == 1:
            self.mark(rr(cx - w * 0.28, b - h * 0.76, w * 0.56, h * 0.34, h * 0.17, 3), 0xF6E2B4, far)
        else:
            for j in range(3):
                self.mark(rr(cx - w * 0.26, b - h * (0.78 - 0.13 * j), w * 0.52, h * 0.06, h * 0.03), 0xFFFFFF, far + 0.05)
        self.piece(rr(cx - w * 0.30, b - h * 0.27, w * 0.60, h * 0.27, 8 * k + 2, 0), self.white, far + 0.10, 1.5)
        self.piece(oval(cx, b - h - 7 * k, 11 * k + 2), 0x9CC7A4, far, 1.5)

    def deep_rail(self, x, y):
        n = 40  # fades as it goes
        for i in range(n):
            a, b = 1 - i / n, 1 - (i + 1.05) / n
            e = lambda t, s: (VP[0] + (x - VP[0] + s * 15) * t, VP[1] + (y - VP[1]) * t)
            self.mark(poly([e(a, -1), e(a, 1), e(max(b, 0), 1), e(max(b, 0), -1)]), self.wallc, 0.30 + 0.70 * min(1, (1 - a) * 1.12) ** 1.5)

    def cross_rail(self, y, far, size):
        self.piece(rr(-40, y - 7 * size, W + 80, 13 * size, 4), 0x8FA4A8, far, 4 * size)

    def robot_front(self, x, y, s, far):
        far = max(0, far)
        self.piece(rr(x - 7 * s, y - 4 * s, 14 * s, 34 * s, 3 * s), self.ink, far + 0.2 * (1 - far), 1)
        self.piece(rr(x - 34 * s, y + 88 * s, 68 * s, 44 * s, 10 * s), self.white, far, 3 * s)
        self.piece(rr(x - 56 * s, y + 24 * s, 112 * s, 74 * s, 34 * s), self.rose, far, 4 * s)
        self.mark(rr(x - 30 * s, y + 46 * s, 60 * s, 24 * s, 12 * s), self.ink, far + 0.1 * (1 - far))
        for q in (-1, 1):
            self.mark(oval(x + q * 13 * s, y + 58 * s, 5 * s), 0xF6E2B4, far * 0.7)

    def robot_side(self, x, y, s, far, way, load):
        if load:
            self.piece(rr(x - 38 * s, y + 96 * s, 76 * s, 50 * s, 10 * s), self.white, far, 4 * s)
        for q in (-1, 1):
            self.piece(rr(x + q * 36 * s - 7 * s, y - 9 * s, 14 * s, 40 * s, 6 * s), self.ink, far + 0.2, 2 * s)
        self.piece(rr(x - 84 * s, y + 24 * s, 168 * s, 82 * s, 40 * s), self.rose, far, 6 * s)
        self.mark(rr(x + way * 40 * s - 34 * s, y + 46 * s, 68 * s, 30 * s, 15 * s), self.ink, far + 0.1)
        for q in (-1, 1):
            self.mark(oval(x + way * 46 * s + q * 13 * s, y + 61 * s, 5.5 * s), 0xF6E2B4, far)

    def person(self, P, h, x, y, f, far, skin, mood, who, prop, step, arms):
        lift = 3.0 * h / 200
        self.mark(oval(x, y, h * 0.27, h * 0.035), mix(self.floor, 0x5A5F66, 0.22), far)
        fold = mix(self.white, self.blue, 0.42)
        for s in (-1, 1):  # boots
            fx = s * (0.10 + 0.06 * step) + 0.03 * f
            up = 0.03 * step * (s == -f)
            a = P(fx - 0.09 + 0.02 * f, 0.13 + up)
            self.piece(rr(a[0], a[1], h * 0.18, h * 0.135, h * 0.05, h * 0.03), fold, far, lift * 0.5)
        order = [0, 1] if f >= 0 else [1, 0]
        if f:  # the arm on the far side goes behind
            self.arm(P, h, arms[order[0]], order[0], fold, far, lift)
        body = soft([P(-0.13, 0.58), P(-0.21, 0.40), P(-0.225, 0.20), P(-0.19, 0.075), P(0, 0.06), P(0.19, 0.075), P(0.225, 0.20), P(0.21, 0.40), P(0.13, 0.58), P(0, 0.62)], t=1)
        self.piece(body, self.white, far, lift)
        cx, cz = P(0.015 * f, 0.755)
        self.piece(oval(cx, cz, h * 0.205, h * 0.215), self.white, far, lift)
        o = 0.055 * f  # the face slides round to the side they look
        fx, fz = P(0.015 * f + o, 0.755)
        rx, ry = h * (0.150 - 0.012 * abs(f)), h * 0.138
        opening = cut(oval(fx, fz, rx, ry), oval(cx, cz, h * 0.186, h * 0.196))
        self.mark(opening, mix(skin, 0x7A5A4A, 0.10), far)
        self.mark(cut(opening, oval(fx, fz + h * 0.012, rx, ry)), skin, far)
        if who == "nithin":
            for t in np.linspace(-1, 1, 6):
                self.mark(oval(fx + t * rx * 0.70, fz - ry * (0.94 - 0.30 * t * t), h * 0.034), 0x34343C, far)
        mask = cut(rr(fx - rx * 1.1, fz + h * 0.022, rx * 2.2, h * 0.17, h * 0.03, h * 0.09), oval(fx, fz, rx * 1.05, ry * 1.06))
        self.piece(mask, self.blue, far, lift * 0.35)
        self.face(fx + 0.012 * f * h, fz - h * 0.022, h, f, far, mood)
        if who == "nithin":
            for s in (-1, 1):
                self.c.drawPath(rr(fx + s * h * 0.062 - h * 0.049, fz - h * 0.066, h * 0.098, h * 0.084, h * 0.03), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.017, Color=col(0x3E66A8)))
        for i in ([order[1]] if f else [0, 1]):
            if prop == "tablet" and i == 1:
                a = P(-0.15, 0.44)
                self.piece(rr(a[0], a[1], h * 0.30, h * 0.20, h * 0.02), self.ink, far, lift)
            if prop == "box" and i == 1:
                a = P(-0.16, 0.50)
                self.piece(rr(a[0], a[1], h * 0.32, h * 0.22, h * 0.03), self.rose, far, lift)
            self.arm(P, h, arms[i], i, self.white, far, lift)

    def arm(self, P, h, a, i, c, far, lift):
        s = -1 if i == 0 else 1
        pts = [P(s * 0.135, 0.52), P(*a[0]), P(*a[1])]
        self.piece(oval(*pts[2], h * 0.052), self.sage, far, lift * 0.5)
        mid = tuple(pts[2][j] * 0.90 + pts[1][j] * 0.10 for j in (0, 1))
        self.piece(tube([pts[0], pts[1], mid], h * 0.115, h * 0.10), c, far, lift * 0.7)

    def face(self, x, y, h, f, far, mood):
        kind, wide, up, slope, look = mood
        for s in (-1, 1):
            ex = x + s * h * 0.058
            c = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.017, StrokeCap=skia.Paint.kRound_Cap, Color=col(self.tone(self.ink, far)))
            if kind in ("dot", "half"):
                self.mark(oval(ex + look[0] * h * 0.012, y - look[1] * h * 0.010, h * 0.0175, h * 0.024 * wide), self.ink, far)
            elif kind == "arc":
                self.c.drawPath(soft([(ex - h * 0.024, y + h * 0.010), (ex, y - h * 0.014), (ex + h * 0.024, y + h * 0.010)], False, 1), c)
            else:
                self.c.drawPath(skia.Path.Polygon([skia.Point(ex - s * h * 0.018, y - h * 0.016), skia.Point(ex + s * -h * -0.012, y), skia.Point(ex - s * h * 0.018, y + h * 0.014)], False), c)
            if h > 110:
                by = y - h * (0.050 + up)
                c.setStrokeWidth(h * 0.013)
                self.c.drawLine(ex - h * 0.022, by - s * -slope * h * 0.011 * -1, ex + h * 0.022, by + s * -slope * h * 0.011, c)

    def crate(self, x, y, w, h):
        self.piece(rr(x - w / 2, y - h / 2, w, h, 9), self.rose, 0, 4)
        self.mark(rr(x - w * 0.24, y - 8, w * 0.48, 16, 8), self.white)

    def cart(self, x, y):
        self.piece(rr(x - 58, y - 128, 84, 58, 10), self.sage, 0, 3)
        self.piece(rr(x - 70, y - 72, 106, 44, 10), self.rose, 0, 3)
        self.piece(tube([(x + 66, y - 92), (x + 60, y - 54), (x + 56, y - 28)], 9), self.ink, 0.15, 2)
        self.piece(rr(x - 84, y - 32, 150, 13, 6), self.ink, 0.15, 3)
        for q in (-58, 40):
            self.piece(oval(x + q, y - 10, 13), self.ink, 0, 2)
            self.mark(oval(x + q, y - 10, 5), self.white)

    def finish(self):
        a = self.pixels(self.srf)
        g = 1 + (self.noise(1.0, 1) - 0.5) * 0.050 + (self.noise(9, 2) - 0.5) * 0.030
        return np.clip(a * g[..., None], 0, 255)


# ------------------------------------------------------------------------------ 2. ink and wash


class Ink(Style):
    """A pen and a little watercolour. The line is alive: it wavers, swells and overshoots. Most of the page stays bare."""

    ink, blue, ochre, rose, sage, grey = 0x474A58, 0xBCD0DC, 0xEFD7A2, 0xE8B9AA, 0xC5D3BB, 0xD5D6D8

    def back(self):
        self.ws, self.w = self.surface(0xFFFFFF)
        self.ls, self.l = self.surface(0xFFFFFF)
        for x, y, rx, ry, k in ((300, 420, 560, 330, 0.50), (1650, 380, 520, 340, 0.50), (960, 1010, 1200, 120, 0.55)):
            c = skia.Paint(AntiAlias=True, Color=col(self.blue, k), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 110))
            self.w.drawPath(oval(x, y, rx, ry), c)

    def clear(self, path):
        for c in (self.w, self.l):
            c.drawPath(path, skia.Paint(AntiAlias=True, Color=skia.ColorWHITE))

    def wash(self, path, c, k=0.8, slip=(3.5, -2.0)):
        """A wet shape: misses its outline a little, and dries darker at the edge."""
        cv = self.w
        cv.save()
        cv.translate(*slip)
        wob = skia.DiscretePathEffect.Make(26, 2.2)
        cv.drawPath(path, skia.Paint(AntiAlias=True, Color=col(c, k), BlendMode=skia.BlendMode.kMultiply, PathEffect=wob))
        cv.clipPath(path, True)
        cv.drawPath(path, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=4, Color=col(c, k * 0.55), BlendMode=skia.BlendMode.kMultiply, MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 1.2)))
        cv.restore()

    def pen(self, path, w=2.6, far=0.0, shake=1.0, shut=None):
        """Draws along a path as a hand would."""
        m = skia.PathMeasure(path, False)
        ink = col(mix(self.ink, 0xFFFFFF, min(0.9, far * 0.98)))
        while True:
            L = m.getLength()
            if L > 1:
                n = max(18, int(L / 5))
                ph = self.rng.random(6) * 2 * PI
                pts = []
                for i in range(n + 1):
                    d = L * i / n
                    p, t = m.getPosTan(d)
                    o = shake * (0.9 * math.sin(d / 23 + ph[0]) + 0.6 * math.sin(d / 9.5 + ph[1]) + 1.1 * math.sin(d / 71 + ph[2]))
                    pts.append((p.x() - t.y() * o * 0.62, p.y() + t.x() * o * 0.62, w * (0.80 + 0.30 * math.sin(d / 47 + ph[3]) + 0.14 * math.sin(d / 13 + ph[4]))))
                for a, b in zip(pts, pts[1:]):
                    self.l.drawLine(a[0], a[1], b[0], b[1], skia.Paint(AntiAlias=True, Color=ink, StrokeWidth=max(0.7, (a[2] + b[2]) / 2), StrokeCap=skia.Paint.kRound_Cap))
            if not m.nextContour():
                break

    def seg(self, a, b, w=2.4, far=0.0, shake=1.0):
        self.pen(skia.Path.Line(skia.Point(*a), skia.Point(*b)), w, far, shake)

    def hatch(self, x, y, w, h, far, gap=9):
        for i in range(int((w + h) / gap)):
            d = i * gap
            a, b = (x + min(d, w), y + max(0, d - w)), (x + max(0, d - h), y + min(d, h))
            self.seg(a, b, 1.2, far + 0.25, 0.6)

    def wall(self, i, l, r, t, b, far):
        # Tall thin columns and a sagging beam, open to the sky of the page.
        k = 1 - far
        self.clear(rr(-20, b, W + 40, H - b))
        self.seg((-10, b), (l + 30, b + 1), 2.2, far)
        self.seg((r - 30, b), (W + 10, b - 1), 2.2, far)
        for s, x in ((-1, l), (1, r)):
            w = 46 * k + 6
            self.wash(rr(x - w / 2, t - 6, w, b - t + 6), self.grey, 0.75 * k)
            self.seg((x - w / 2, t), (x - w / 2 + 2, b), 2.3, far)
            self.seg((x + w / 2, t - 4), (x + w / 2 - 1, b), 2.3, far)
            self.seg((x + s * w / 2, t + 90 * k), (x - s * (w / 2 + 110 * k), t + 4), 2.0, far)
        self.pen(soft([(l - 60, t - 4), ((l + r) / 2, t + 7 * k), (r + 60, t - 3)], False), 2.4, far)
        self.pen(soft([(l - 60, t + 26 * k), ((l + r) / 2, t + 36 * k), (r + 60, t + 26 * k)], False), 2.2, far)
        n = int((r - l) / (150 * k + 14))
        for j in range(n + 1):
            x = l + (r - l) * j / n
            self.seg((x, t + 1), (x + (12 if j % 2 else -12) * k, t + 30 * k), 1.6, far + 0.1)

    def window(self, x, y, w, h):
        y0 = y + h
        box = rr(x, y, w, h, 0)
        self.clear(box)
        self.wash(box, self.ochre, 0.55)
        cx = x + w / 2
        body = soft([(cx - 20, y0 - 55), (cx - 37, y0 - 34), (cx - 40, y0), (cx + 40, y0), (cx + 37, y0 - 34), (cx + 20, y0 - 55)], t=0.8)
        head = oval(cx, y0 - 76, 21, 24)
        self.clear(join(body, head))
        self.wash(body, 0x8791A5, 0.85, (1, 0))
        self.wash(head, SKIN["a"], 0.8, (1, 0))
        self.pen(body, 2.0, 0.12, 0.6)
        self.pen(head, 2.0, 0.12, 0.6)
        hair = soft([(cx - 22, y0 - 74), (cx - 27, y0 - 92), (cx - 10, y0 - 107), (cx + 14, y0 - 105), (cx + 27, y0 - 90), (cx + 22, y0 - 74), (cx + 14, y0 - 90), (cx - 8, y0 - 91)], t=0.9)
        self.clear(hair)
        self.pen(hair, 1.8, 0.12, 0.6)
        for s in (-1, 1):
            self.pen(oval(cx + s * 9, y0 - 75, 7), 1.7, 0.1, 0.3)
            self.l.drawCircle(cx + s * 9, y0 - 75, 1.9, skia.Paint(AntiAlias=True, Color=col(self.ink)))
        self.pen(soft([(cx - 6, y0 - 62), (cx, y0 - 60), (cx + 6, y0 - 62.5)], False), 1.6, 0.1, 0.2)
        self.wash(poly([(cx - 3, y0 - 51), (cx + 3, y0 - 51), (cx + 5, y0 - 28), (cx, y0 - 20), (cx - 5, y0 - 28)]), 0xC9736A, 0.9, (0, 0))
        for a, b in (((x, y), (x + w, y)), ((x, y - 1), (x, y0)), ((x + w, y), (x + w, y0)), ((x - 16, y0), (x + w + 16, y0)), ((x - 16, y0 + 11), (x + w + 16, y0 + 10))):
            self.seg(a, b, 2.3, 0.1)

    def machine(self, x, w, h, b, far, kind):
        k = h / 330
        lean = (4, -5, 3)[kind] * k
        body = poly([(x + lean, b - h), (x + w + lean * 0.4, b - h + 3 * k), (x + w, b), (x, b)])
        self.clear(body)
        self.wash(body, (self.ochre, self.sage, self.rose)[kind], 0.62 * (1 - far) ** 0.9)
        self.pen(body, 2.8, far)
        cx = x + w / 2 + (w * 0.10 if x < 0 else -w * 0.05 if x > 1700 else 0)
        # A pipe wandering up to the ceiling.
        px = cx + w * (0.24, -0.22, 0.2)[kind]
        top = b - h - 250 * k
        for q in (-7 * k - 1, 7 * k + 1):
            self.pen(soft([(px + q, b - h + 2), (px + q, b - h - 60 * k), (px + q + 34 * k, b - h - 110 * k), (px + q + 34 * k, top)], False, 1), 2.0, far)
        if kind == 0:
            self.pen(oval(cx, b - h * 0.64, h * 0.16), 2.5, far)
            self.pen(oval(cx, b - h * 0.64, h * 0.12), 1.7, far)
            self.seg((cx, b - h * 0.64), (cx + h * 0.07, b - h * 0.71), 2.2, far)
        elif kind == 1:
            q = rr(cx - w * 0.28, b - h * 0.78, w * 0.56, h * 0.30, 6 * k)
            self.wash(q, self.ochre, 0.6 * (1 - far))
            self.pen(q, 2.4, far)
            self.seg((cx, b - h * 0.78), (cx, b - h * 0.48), 1.8, far)
        else:
            for j in range(3):
                self.pen(oval(cx + (j - 1) * w * 0.20, b - h * 0.76, h * 0.045), 2.0, far)
                self.seg((cx - w * 0.27, b - h * (0.60 - 0.07 * j)), (cx + w * 0.27, b - h * (0.60 - 0.07 * j)), 1.8, far)
        if h > 90:
            self.hatch(cx - w * 0.28, b - h * 0.32, w * 0.56, h * 0.20, far, 10 * k + 3)

    def deep_rail(self, x, y):
        for q in (-13, 13):
            m = [(VP[0] + (x + q - VP[0]) * t, VP[1] + (y - VP[1]) * t) for t in np.linspace(1, 0.07, 12)]
            for i in range(11):
                self.seg(m[i], m[i + 1], 2.4 * (1 - i / 13), 0.10 + 0.07 * i, 0.5)

    def cross_rail(self, y, far, size):
        self.seg((-10, y - 5 * size), (W + 10, y - 3 * size), 2.6 * size + 0.4, far)
        self.seg((-10, y + 6 * size), (W + 10, y + 7 * size), 2.2 * size + 0.4, far)

    def pot(self, x, y, s, far, wide):
        body = soft([(x - 0.72 * wide * s, y + 34 * s), (x - wide * s, y + 66 * s), (x - 0.82 * wide * s, y + 100 * s), (x, y + 108 * s), (x + 0.82 * wide * s, y + 100 * s), (x + wide * s, y + 66 * s), (x + 0.72 * wide * s, y + 34 * s), (x, y + 27 * s)], t=1)
        self.clear(body)
        self.wash(body, self.rose, 0.80 * (1 - far) ** 0.9, (4 * s, -2 * s))
        self.pen(body, 1.2 + 1.7 * s, far, min(1, s + 0.2))

    def claw(self, x, y, s, far, load, swing=0):
        self.pen(soft([(x, y + 106 * s), (x + 5 * s + swing, y + 122 * s), (x + swing, y + 138 * s)], False), 1 + 1.4 * s, far, 0.5)
        if load:
            q = poly([(x - 30 * s + swing, y + 138 * s), (x + 31 * s + swing, y + 140 * s), (x + 27 * s + swing, y + 184 * s), (x - 28 * s + swing, y + 183 * s)])
            self.clear(q)
            self.wash(q, self.blue, 0.7 * (1 - far), (3 * s, -1 * s))
            self.pen(q, 1 + 1.5 * s, far, 0.6)
        else:
            for w in (-1, 1):
                self.pen(soft([(x + swing, y + 138 * s), (x + swing + w * 17 * s, y + 148 * s), (x + swing + w * 8 * s, y + 164 * s)], False), 1 + 1.4 * s, far, 0.4)

    def dots(self, x, y, s, far, gap):
        for w in (-1, 1):
            e = oval(x + w * gap * s, y, 10 * s)
            self.clear(e)
            self.pen(e, 0.9 + 1.2 * s, far, 0.3)
            self.l.drawCircle(x + w * gap * s, y, 3.6 * s, skia.Paint(AntiAlias=True, Color=col(mix(self.ink, 0xFFFFFF, far * 0.95))))

    def robot_front(self, x, y, s, far):
        far = max(0, far)
        self.seg((x, y), (x, y + 30 * s), 1 + 2.4 * s, far, 0.3)
        self.pen(oval(x, y + 2 * s, 11 * s), 0.9 + 1.4 * s, far, 0.3)
        self.pot(x, y, s, far, 58)
        self.claw(x, y, s, far, s > 0.5)
        self.dots(x, y + 62 * s, s, far, 14)

    def robot_side(self, x, y, s, far, way, load):
        for w in (-1, 1):
            self.pen(oval(x + w * 34 * s, y - 13 * s, 10 * s), 1 + 1.4 * s, far, 0.4)
            self.seg((x + w * 34 * s, y - 3 * s), (x + w * 30 * s, y + 34 * s), 1 + 2 * s, far, 0.4)
        self.pot(x, y, s, far, 88)
        self.claw(x - way * 6 * s, y, s, far, load, -way * 12 * s)
        self.dots(x + way * 42 * s, y + 62 * s, s, far, 13)
        for j in range(3):  # going somewhere
            a = x - way * (112 + 8 * (j % 2)) * s
            self.seg((a, y + (48 + 20 * j) * s), (a - way * (46 - 12 * (j % 2)) * s, y + (48 + 20 * j) * s), 1.8, far + 0.2, 0.5)

    def person(self, P, h, x, y, f, far, skin, mood, who, prop, step, arms):
        w = 0.8 + 1.75 * h / 200
        sh = min(1.0, h / 170)
        k = (1 - far) ** 0.9
        self.wash(oval(x + h * 0.05, y + 2, h * 0.27, h * 0.03), self.grey, 0.9 * k, (0, 0))
        order = [0, 1] if f >= 0 else [1, 0]
        if f:
            self.arm(P, h, arms[order[0]], order[0], far, w, sh, True)
        for s in (-1, 1):  # baggy legs and big soft boots
            fx = s * (0.085 + 0.055 * step) + 0.01 * f
            up = 0.035 * step * (s == -f)
            leg = poly([P(s * 0.015, 0.24), P(s * 0.155, 0.24), P(fx + 0.062, 0.07 + up), P(fx - 0.062, 0.07 + up)])
            toe = 0.05 * (f if f else s * 0.5)
            boot = soft([P(fx - 0.07, 0.085 + up), P(fx - 0.078 + min(0, toe), 0.03 + up), P(fx + toe * 0.4, 0.0 + up), P(fx + 0.078 + max(0, toe), 0.03 + up), P(fx + 0.07, 0.085 + up)], t=1)
            q = join(leg, boot)
            self.clear(q)
            self.wash(q, self.blue, 0.42 * k, (2, 0))
            self.pen(q, w, far, sh)
        body = soft([P(-0.10, 0.57), P(-0.19, 0.45), P(-0.215, 0.30), P(-0.17, 0.185), P(0.0, 0.165), P(0.17, 0.185), P(0.215, 0.30), P(0.19, 0.45), P(0.10, 0.57)], t=1.05)
        self.clear(body)
        shade = cut(body, soft([P(0.06, 0.60), P(0.10, 0.40), P(0.04, 0.16), P(0.30, 0.12), P(0.30, 0.60)], t=1))
        self.wash(shade, self.blue, 0.50 * k, (0, 0))
        self.pen(body, w, far, sh)
        if h > 110:  # a zip and two creases
            self.pen(soft([P(0.03 * f, 0.55), P(0.045 * f + 0.008, 0.38), P(0.03 * f, 0.22)], False), w * 0.55, far + 0.15, 0.6)
            self.pen(soft([P(-0.17, 0.27), P(-0.12, 0.25), P(-0.09, 0.265)], False), w * 0.55, far + 0.1, 0.4)
        o = 0.02 * f
        hood = soft([P(-0.155 + o, 0.565), P(-0.198 + o, 0.70), P(-0.165 + o, 0.86), P(o - 0.02 * f, 0.965), P(0.165 + o, 0.86), P(0.198 + o, 0.70), P(0.155 + o, 0.565), P(o, 0.545)], t=1)
        self.clear(hood)
        self.wash(cut(hood, soft([P(0.09 + o, 1.0), P(0.13 + o, 0.75), P(0.05 + o, 0.53), P(0.4, 0.53), P(0.4, 1.0)], t=1)), self.blue, 0.45 * k, (0, 0))
        fx, fz = P(0.075 * f + o, 0.735)
        rx, ry = h * (0.142 - 0.014 * abs(f)), h * 0.128
        opening = cut(soft([(fx - rx, fz), (fx - rx * 0.72, fz - ry * 0.85), (fx, fz - ry), (fx + rx * 0.72, fz - ry * 0.85), (fx + rx, fz), (fx + rx * 0.75, fz + ry * 0.9), (fx, fz + ry * 1.05), (fx - rx * 0.75, fz + ry * 0.9)], t=1), hood)
        self.wash(opening, mix(skin, 0xFFFFFF, 0.12), 0.95 * k + 0.02, (h * 0.008, -h * 0.004))
        if h > 110:
            for s in (-1, 1):
                self.w.drawPath(oval(fx + s * h * 0.085, fz + h * 0.004, h * 0.026, h * 0.019), skia.Paint(AntiAlias=True, Color=col(0xE29A8C, 0.55 * k), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, h * 0.008)))
        self.pen(hood, w, far, sh)
        self.pen(opening, w * 0.8, far, sh * 0.7)
        if who == "nithin":
            for t in np.linspace(-1, 1, 6):
                c = oval(fx + t * rx * 0.74, fz - ry * (0.90 - 0.34 * t * t), h * 0.031)
                self.wash(c, 0x55555F, 0.75, (0, 0))
                self.pen(c, w * 0.6, 0, 0.5)
        m = soft([(fx - rx * 0.98, fz + h * 0.022), (fx, fz + h * 0.006), (fx + rx * 0.98, fz + h * 0.022), (fx + rx * 0.80, fz + h * 0.108), (fx, fz + h * 0.142), (fx - rx * 0.80, fz + h * 0.108)], t=0.9)
        self.clear(m)
        self.wash(m, self.blue, 0.9 * k, (1.5, -0.5))
        self.pen(m, w * 0.85, far, sh * 0.6)
        if h > 110:
            for j in (0.058, 0.086):
                self.pen(soft([(fx - rx * 0.62, fz + h * j), (fx, fz + h * (j - 0.008)), (fx + rx * 0.62, fz + h * j)], False), w * 0.45, far + 0.1, 0.4)
        self.eyes(fx + 0.012 * f * h, fz - h * 0.030, h, far, mood, w, who)
        for i in ([order[1]] if f else [0, 1]):
            if prop and i == 1:
                t = prop == "tablet"
                q = poly([P(-0.15, 0.435 if t else 0.49), P(0.155, 0.44 if t else 0.485), P(0.145, 0.235 if t else 0.27), P(-0.145, 0.23 if t else 0.275)])
                self.clear(q)
                self.wash(q, 0x7B8498 if t else self.rose, 0.85 * k, (2, -1))
                self.pen(q, w, far, sh)
            self.arm(P, h, arms[i], i, far, w, sh, False)

    def arm(self, P, h, a, i, far, w, sh, behind):
        s = -1 if i == 0 else 1
        pts = [P(s * 0.125, 0.51), P(*a[0]), P(*a[1])]
        d = np.array(pts[2]) - np.array(pts[1])
        d = d / (np.linalg.norm(d) + 1e-6)
        c = np.array(pts[2]) + d * h * 0.012
        glove = join(oval(*c, h * 0.043), oval(*(c + np.array((-d[1], d[0])) * -s * h * 0.036), h * 0.018))
        self.clear(glove)
        self.wash(glove, self.sage, 0.9 * (1 - far), (1, 0))
        self.pen(glove, w * 0.85, far, sh * 0.5)
        mid = tuple(pts[2][j] * 0.86 + pts[1][j] * 0.14 for j in (0, 1))
        t = tube([pts[0], pts[1], mid], h * 0.112, h * 0.105)
        self.clear(t)
        self.wash(t, self.blue, (0.55 if behind else 0.16) * (1 - far), (1, 0))
        self.pen(t, w, far, sh)
        if not behind:  # open the shoulder so the arm belongs to the body
            self.clear(oval(pts[0][0] - s * h * 0.022, pts[0][1] + h * 0.006, h * 0.045))

    def eyes(self, x, y, h, far, mood, w, who):
        kind, wide, up, slope, look = mood
        dark = skia.Paint(AntiAlias=True, Color=col(mix(self.ink, 0xFFFFFF, far * 0.95)))
        for s in (-1, 1):
            ex = x + s * h * 0.056
            if kind in ("dot", "half"):
                if wide > 1.2:
                    e = oval(ex, y, h * 0.036, h * 0.042)
                    self.clear(e)
                    self.pen(e, w * 0.6, far, 0.3)
                self.l.drawPath(oval(ex + look[0] * h * 0.012, y - look[1] * h * 0.016, h * 0.0155, h * 0.0205), dark)
            elif kind == "arc":
                self.pen(soft([(ex - h * 0.026, y + h * 0.010), (ex, y - h * 0.014), (ex + h * 0.026, y + h * 0.010)], False, 1), w * 0.95, far, 0.2)
            else:
                self.pen(skia.Path.Polygon([skia.Point(ex + s * h * 0.022, y - h * 0.018), skia.Point(ex - s * h * 0.018, y), skia.Point(ex + s * h * 0.022, y + h * 0.014)], False), w * 0.9, far, 0.2)
            if h > 110:
                by = y - h * (0.050 + up + (0.012 if wide > 1.2 else 0))
                self.seg((ex - s * h * 0.024, by + slope * h * 0.012), (ex + s * h * 0.024, by - slope * h * 0.012), w * 0.95, far, 0.4)
            if who == "nithin":
                g = rr(ex + s * h * 0.006 - h * 0.046, y - h * 0.040, h * 0.092, h * 0.080, h * 0.03)
                self.w.drawPath(g, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.026, Color=col(0x4E74B4), BlendMode=skia.BlendMode.kMultiply))
                self.pen(g, w * 0.7, 0, 0.3)

    def crate(self, x, y, w, h):
        q = poly([(x - w / 2, y - h / 2 + 3), (x + w / 2, y - h / 2 - 2), (x + w / 2 - 3, y + h / 2), (x - w / 2 + 2, y + h / 2 + 2)])
        self.clear(q)
        self.wash(q, self.rose, 0.85)
        self.pen(q, 2.6)
        self.seg((x - w / 2 + 2, y - 8), (x + w / 2 - 2, y - 11), 1.8)
        self.pen(rr(x - 9, y - 15, 18, 13, 3), 1.8, 0, 0.4)

    def cart(self, x, y):
        for q, c in ((poly([(x - 56, y - 124), (x + 22, y - 127), (x + 26, y - 74), (x - 58, y - 72)]), self.sage), (poly([(x - 68, y - 72), (x + 38, y - 74), (x + 36, y - 30), (x - 66, y - 30)]), self.rose)):
            self.clear(q)
            self.wash(q, c, 0.85)
            self.pen(q, 2.5)
        self.pen(soft([(x + 74, y - 96), (x + 62, y - 90), (x + 60, y - 26)], False), 3.4)
        d = rr(x - 84, y - 32, 150, 12, 5)
        self.clear(d)
        self.wash(d, 0x9AA0AE, 0.8)
        self.pen(d, 2.4)
        for q in (-56, 40):
            self.clear(oval(x + q, y - 9, 13))
            self.pen(oval(x + q, y - 9, 13), 2.6, 0, 0.6)
            self.pen(oval(x + q, y - 9, 4), 1.8, 0, 0.2)

    def finish(self):
        wash, line = self.pixels(self.ws) / 255, self.pixels(self.ls) / 255
        # Colour pools and thins; paper shows its tooth.
        pool = 0.62 + 0.70 * self.noise(46, 3) + 0.22 * (self.noise(1.6, 4) - 0.5)
        wash = 1 - (1 - wash) * np.clip(pool, 0.3, 1.25)[..., None]
        page = rgb(0xFCF9F2) * (1 + (self.noise(1.3, 5) - 0.5) * 0.035)[..., None]
        line = 1 - (1 - line) * np.clip(0.86 + 0.28 * self.noise(2.2, 6), 0, 1)[..., None]
        return np.clip(page * wash * line, 0, 255)


# ------------------------------------------------------------------------------ 3. three-ink print


class Print(Style):
    """A poster printed in three pale inks. Everything is a circle, a bar or a block, and every tint is made of dots."""

    inks = (0x6C8DB8, 0xF09A8B, 0xF6D68E)

    # A tone is how much of each ink: blue, coral, yellow (0 to 1).
    paper, white = (0, 0, 0), (0.02, 0, 0)

    def back(self):
        self.srf, self.c = self.surface(0x000000)
        self.msrf, self.m = self.surface(0x000000)  # where a tint is laid flat instead of in dots
        self.flat = False
        self.fill(oval(960, 612, 190), (0, 0.04, 0.30))

    def ink(self, t, far=0.0):
        """Fog is a thinner layer of ink over whatever is behind."""
        k = (1 - min(1, far)) ** 1.1
        return skia.Color(*(int(255 * min(1, max(0, v))) for v in t), int(255 * k))

    def fill(self, path, t, far=0.0):
        self.c.drawPath(path, skia.Paint(AntiAlias=True, Color=self.ink(t, far)))
        self.m.drawPath(path, skia.Paint(AntiAlias=True, Color=skia.ColorWHITE if self.flat else skia.ColorBLACK))

    def solid(self, path, t, far=0.0):
        self.flat = True
        self.fill(path, t, far)
        self.flat = False

    def half(self, path, t, far, x):
        """Shades everything right of x: one straight edge, no gradient."""
        self.fill(cut(path, rr(x, -50, W, H + 100)), t, far)

    def wall(self, i, l, r, t, b, far):
        rad = (r - l) / 2 if i == 3 else 0
        hole = rr(l, t, r - l, H, rad)
        self.fill(less(rr(-10, -10, W + 20, b + 10), hole), ((0.30, 0, 0.0), (0.21, 0, 0), (0.13, 0.03, 0.0), (0.07, 0.06, 0.02))[i])
        self.fill(rr(-10, b, W + 20, H - b + 10), (0.0, 0.07 - 0.015 * i, 0.12 - 0.02 * i))
        if i < 2:  # tall bars give the ceiling its height
            for q in range(4 - i):
                a = 26 + q * 34 - i * 6
                for x in ((l - a - 8, r + a) if i else (l - a + 4, r + a - 12)):
                    self.fill(rr(x, 0 if not i else t - 60, 8, b if not i else b - t + 60), (0.42 - 0.12 * i, 0, 0))

    def window(self, x, y, w, h):
        box = rr(x, y, w, h, w / 2, 0)
        self.fill(box, (0, 0.0, 0.55), 0.1)
        cx, by = x + w / 2, y + h
        self.fill(cut(oval(cx, by, 42, 50), box), (0.92, 0.10, 0), 0.12)
        self.fill(poly([(cx - 12, by - 52), (cx + 12, by - 52), (cx, by - 22)]), self.paper)
        self.fill(poly([(cx - 4, by - 50), (cx + 4, by - 50), (cx, by - 22)]), (0, 1, 0.2))
        self.fill(oval(cx, by - 72, 27), self.paper)
        self.solid(rr(cx - 20, by - 78, 40, 32, 0, 18), (0.0, 0.24, 0.30))
        for s in (-1, 1):
            self.fill(less(oval(cx + s * 10, by - 68, 9), oval(cx + s * 10, by - 68, 6.6)), (0.95, 0.4, 0))
            self.fill(oval(cx + s * 10, by - 68, 2.4), (1, 0.5, 0))
        self.fill(rr(x - 14, by, w + 28, 10), (0.75, 0, 0), 0.1)

    def machine(self, x, w, h, b, far, kind):
        body = rr(x, b - h, w, h)
        base = ((0.0, 0.42, 0.16), (0.0, 0.05, 0.62), (0.46, 0.10, 0.0))[kind]
        far = far * 0.95
        cx = x + w / 2 + (w * 0.10 if x < 0 else -w * 0.05 if x > 1700 else 0)
        self.fill(rr(x, b - h - w * 0.0, w, h), base, far)
        self.half(body, tuple(v + 0.13 for v in base), far, x + w * 0.80 if x > -1 else x + w * 0.86)
        r = min(w * 0.30, h * 0.20)
        cy = b - h * 0.66
        if kind == 0:
            self.fill(oval(cx, cy, r), self.white, far)
            self.fill(cut(oval(cx, cy, r), rr(cx - r, cy, 2 * r, r)), (0.95, 0.15, 0), far)
        elif kind == 1:
            for j in range(3):
                q = oval(cx, cy + r * 0.8, r * (1.25 - 0.42 * j))
                self.fill(cut(q, rr(cx - 2 * r, cy - 2 * r, 4 * r, 2.8 * r)), ((0.95, 0.15, 0), self.white, (0, 0.85, 0.1))[j], far)
        else:
            for j in range(4):
                self.fill(rr(cx - r * 1.1 + j * r * 0.60, cy - r * (0.5 + 0.2 * j), r * 0.36, r * (1.4 + 0.2 * j)), self.white if j % 2 else (0, 0.06, 0.8), far)
        self.fill(rr(cx - w * 0.30, b - h * 0.24, w * 0.60, h * 0.05), (0.95, 0.15, 0), far)
        self.fill(rr(cx - w * 0.30, b - h * 0.14, w * 0.60, h * 0.05), (0.95, 0.15, 0), far)

    def deep_rail(self, x, y):
        n = 24
        for i in range(n):  # a dashed line running away
            a, b = 0.93 ** i, 0.93 ** (i + 0.62)
            e = lambda t, s: (VP[0] + (x - VP[0] + s * 11) * t, VP[1] + (y - VP[1]) * t)
            self.fill(poly([e(a, -1), e(a, 1), e(b, 1), e(b, -1)]), (0.95, 0.15, 0), 0.10 + 0.034 * i)

    def cross_rail(self, y, far, size):
        self.fill(rr(-10, y - 5 * size, W + 20, 10 * size), (0.95, 0.15, 0), far)

    def robot_front(self, x, y, s, far):
        far = max(0, far)
        self.fill(rr(x - 5 * s, y, 10 * s, 40 * s), (0.95, 0.15, 0), far)
        q = rr(x - 34 * s, y + 92 * s, 68 * s, 46 * s)
        self.fill(q, self.white, far)
        self.half(q, (0.34, 0, 0), far, x)
        self.fill(oval(x, y + 72 * s, 52 * s), (0, 0.88, 0.14), far)
        self.half(oval(x, y + 72 * s, 52 * s), (0.22, 0.95, 0.10), far, x)
        self.fill(oval(x, y + 72 * s, 27 * s), self.white, far)
        self.fill(oval(x, y + 72 * s, 13 * s), (1, 0.35, 0), far)

    def robot_side(self, x, y, s, far, way, load):
        self.fill(rr(x - 32 * s, y, 9 * s, 44 * s), (0.95, 0.15, 0), far)
        self.fill(rr(x + 23 * s, y, 9 * s, 44 * s), (0.95, 0.15, 0), far)
        if load:
            q = rr(x - 38 * s, y + 104 * s, 76 * s, 48 * s)
            self.fill(q, self.white, far)
            self.half(q, (0.34, 0, 0), far, x)
        # A bullet: flat at the back, round at the front.
        q = join(rr(x - 74 * s, y + 34 * s, 106 * s, 76 * s), oval(x + 32 * s, y + 72 * s, 38 * s))
        if way < 0:
            q = join(rr(x - 32 * s, y + 34 * s, 106 * s, 76 * s), oval(x - 32 * s, y + 72 * s, 38 * s))
        self.fill(q, (0, 0.88, 0.14), far)
        self.fill(cut(q, rr(x - 200 * s, y + 72 * s, 400 * s, 60 * s)), (0.22, 0.95, 0.10), far)
        self.fill(oval(x + way * 32 * s, y + 72 * s, 25 * s), self.white, far)
        self.fill(oval(x + way * 38 * s, y + 72 * s, 12 * s), (1, 0.35, 0), far)
        for j in range(3):
            w = (56, 86, 40)[j] * s
            a = x - way * 90 * s
            self.fill(rr(a if way < 0 else a - w, y + (42 + 25 * j) * s, w, 8 * s), (0, 0.55, 0.10), far)

    def person(self, P, h, x, y, f, far, skin, mood, who, prop, step, arms):
        dark, shade = (0.98, 0.25, 0), (0.30, 0.0, 0.0)
        lum = rgb(skin).mean() / 255
        face = (max(0, 0.85 - lum) * 0.75, 0.24 + (0.82 - lum) * 0.9, 0.34 + (0.82 - lum) * 0.8)
        self.fill(oval(x, y + h * 0.005, h * 0.30, h * 0.026), (0.34, 0.12, 0.1), far)
        order = [0, 1] if f >= 0 else [1, 0]
        if f:
            self.arm(P, h, arms[order[0]], order[0], far, True)
        for s in (-1, 1):  # boots: two half circles
            fx = s * (0.115 + 0.06 * step)
            c = P(fx, 0.0 + 0.03 * step * (s == -f))
            self.solid(cut(oval(c[0], c[1], h * 0.095), rr(c[0] - h, c[1] - h, 2 * h, h)), (0.62, 0.05, 0), far)
        a = P(-0.21, 0.575)
        body = rr(a[0], a[1], h * 0.42, h * 0.50, h * 0.21, h * 0.03)
        self.fill(body, self.white, far * 0.8)
        self.half(body, shade, far, P(0.0, 0.3)[0])
        cx, cz = P(0, 0.755)
        hood = oval(cx, cz, h * 0.212)
        self.fill(hood, self.white, far * 0.8)
        self.half(hood, shade, far, cx)
        self.fill(less(cut(hood, rr(cx - h, cz + h * 0.175, 2 * h, h)), rr(0, 0, 0, 0)), (0, 0.80, 0.12), far)
        # The face is one round window in the hood, half of it mask.
        fx, r = cx + f * h * 0.052, h * 0.148
        pane = oval(fx, cz, r)
        self.solid(pane, face, far)
        if who == "nithin":
            self.fill(cut(pane, rr(fx - r, cz - r, 2 * r, r * 0.52)), (1, 0.9, 0.5))
            for t in np.linspace(-1, 1, 5):
                self.fill(oval(fx + t * r * 0.72, cz - r * 0.50, r * 0.20), (1, 0.9, 0.5))
        m = cut(pane, rr(fx - r, cz + h * 0.022, 2 * r, r))
        self.solid(m, (0.50, 0, 0.0), far)
        self.eyes(fx + f * h * 0.012, cz - h * 0.028, h, far, mood, dark, who)
        for i in ([order[1]] if f else [0, 1]):
            if prop and i == 1:
                q = P(-0.155, 0.43 if prop == "tablet" else 0.48)
                self.fill(rr(q[0], q[1], h * 0.31, h * 0.20), dark if prop == "tablet" else (0, 0.80, 0.12), far)
            self.arm(P, h, arms[i], i, far, False)

    def arm(self, P, h, a, i, far, behind):
        s = -1 if i == 0 else 1
        pts = [P(s * 0.150, 0.475), P(*a[0]), P(*a[1])]
        p = skia.PathBuilder()
        p.moveTo(*pts[0])
        p.lineTo(*pts[1])
        p.lineTo(*pts[2])
        path = p.detach()

        def rod(w, t, k):
            for c, q in ((self.c, self.ink(t, k)), (self.m, skia.ColorWHITE)):
                c.drawPath(path, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w, StrokeJoin=skia.Paint.kRound_Join, StrokeCap=skia.Paint.kRound_Cap, Color=q))

        rod(h * 0.128, (0.62, 0.05, 0), far + 0.1 * (1 - far))
        rod(h * 0.102, self.white if not behind else (0.30, 0, 0), 0 if not behind else far)
        self.fill(oval(*pts[2], h * 0.062), (0, 0.80, 0.12), far)

    def eyes(self, x, y, h, far, mood, dark, who):
        kind, wide, up, slope, look = mood
        pen = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.018, Color=self.ink(dark, far))
        for s in (-1, 1):
            ex = x + s * h * 0.060
            if kind == "dot":
                self.fill(oval(ex + look[0] * h * 0.010, y - look[1] * h * 0.012, h * 0.021 * wide ** 0.5), dark, far)
                if wide > 1.2:
                    self.c.drawPath(oval(ex, y, h * 0.040), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.012, Color=self.ink(dark, far)))
            elif kind == "half":
                self.fill(cut(oval(ex, y - h * 0.008, h * 0.029), rr(ex - h, y - h * 0.008, 2 * h, h)), dark, far)
            elif kind == "arc":
                self.fill(cut(oval(ex, y + h * 0.010, h * 0.029), rr(ex - h, y - h, 2 * h, h * 1.010)), dark, far)
            else:
                self.c.drawPath(skia.Path.Polygon([skia.Point(ex + s * h * 0.024, y - h * 0.022), skia.Point(ex - s * h * 0.018, y), skia.Point(ex + s * h * 0.024, y + h * 0.022)], False), pen)
            if who == "nithin":
                self.c.drawPath(oval(ex, y, h * 0.047), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.018, Color=self.ink((1, 0, 0))))

    def crate(self, x, y, w, h):
        q = rr(x - w / 2, y - h / 2, w, h)
        self.fill(q, (0, 0.06, 0.85))
        self.half(q, (0.0, 0.30, 0.95), 0, x + w * 0.25)
        self.fill(oval(x, y, 15), self.paper)

    def cart(self, x, y):
        self.fill(rr(x - 56, y - 126, 80, 54), (0.62, 0.05, 0))
        self.fill(cut(oval(x - 16, y - 72, 27), rr(x - 90, y - 126, 160, 54)), self.paper)
        self.fill(rr(x - 68, y - 72, 106, 42), (0, 0.80, 0.12))
        self.fill(rr(x + 56, y - 100, 9, 76), (0.95, 0.25, 0))
        self.fill(rr(x - 84, y - 32, 150, 11), (0.95, 0.25, 0))
        for q in (-56, 40):
            self.fill(oval(x + q, y - 10, 14), (0.95, 0.25, 0))
            self.fill(oval(x + q, y - 10, 5), self.paper)

    def finish(self):
        plates, mask0 = self.pixels(self.srf) / 255, self.pixels(self.msrf)[..., 0] / 255
        yy, xx = np.mgrid[0:H * self.s, 0:W * self.s].astype(np.float32)
        out = np.ones((*plates.shape[:2], 3), np.float32) * (rgb(0xF8F5EE) / 255)
        speck = self.noise(1.2, 8)
        cell = 4.4 * self.s
        for i, (ang, slip, seed) in enumerate(((45, (0, 0), 1), (75, (1.6, 1.0), 2), (15, (-1.4, 1.4), 3))):
            p = np.roll(plates[..., i], (int(slip[1] * self.s), int(slip[0] * self.s)), (0, 1))
            mask = np.roll(mask0, (int(slip[1] * self.s), int(slip[0] * self.s)), (0, 1))
            a = math.radians(ang)
            u, v = (xx * math.cos(a) + yy * math.sin(a)) / cell, (-xx * math.sin(a) + yy * math.cos(a)) / cell
            screen = 0.5 + 0.25 * (np.cos(2 * PI * u) + np.cos(2 * PI * v))  # 1 at the middle of a dot
            order = np.sort(screen[::7, ::7].ravel())
            level = np.interp(1 - p, np.linspace(0, 1, 256), order[np.linspace(0, len(order) - 1, 256).astype(int)])
            dot = np.clip((screen - level) * cell * 0.9 + 0.5, 0, 1)
            dot = np.where(p < 0.035, 0, np.where(p > 0.86, p, dot))
            keep = (mask > 0.5) & (p > 0.01)
            dot = np.where(keep, p, dot)
            dot = dot * (0.84 + 0.10 * self.noise(30, 10 + i) + 0.12 * (speck > 0.18))  # ink never lies quite evenly
            out *= 1 - np.clip(dot, 0, 1)[..., None] * (1 - rgb(self.inks[i]) / 255)
        return np.clip(out * 255 * (1 + (self.noise(1.2, 9) - 0.5) * 0.02)[..., None], 0, 255)


STYLES = {"paper": Paper, "ink": Ink, "print": Print}


def main():
    out, name = sys.argv[1], sys.argv[2]
    scale = int(sys.argv[3]) if len(sys.argv) > 3 else 2
    t = time.time()
    a = STYLES[name](scale).draw()
    Image.fromarray(a.round().astype(np.uint8)).resize((W, H), Image.LANCZOS).save(f"{out}/flat-{name}.png")
    print(name, round(time.time() - t, 1), "s")


if __name__ == "__main__":
    main()
