"""The chosen look: ink and wash, wide, nearly all white. One drawing, printed in two tints.

  python wide.py OUT [scale]

Three sheets are drawn and stacked: `deep` and `mid` hold outlines only and are blurred; `front`
is sharp and holds the people at work. TINTS at the top is the place to grade the colour."""
import math
import sys
import time

import numpy as np
import skia
from PIL import Image, ImageFilter

import flat
from flat import Ink, MOODS, SKIN, col, cut, join, less, mix, oval, poly, rgb, rr, soft, tube

flat.W, flat.H = W, H = 2580, 1080  # 2.39 to 1, the shape of a cinema screen
TINTS = {  # paper, darkest ink, how much of the drawing's own colour is kept
    "white": (0xFCFCFB, 0x000000, 0.66),
    "cream": (0xFCF6E8, 0x140B00, 0.70),
}
BLUR = dict(deep=5.0, mid=2.6)  # in page pixels
FADE = dict(deep=0.42, mid=0.60)
VP = (842, 640)
FLOOR = 1000

MOODS = dict(MOODS)
MOODS.update(  # eyes, openness, brow height, brow slope, where they look (x, y)
    down=("lid", 1.0, 0.004, -0.10, (0.2, -1.2)), work=("dot", 1.0, 0.000, 0.18, (0.8, -0.5)), up=("dot", 1.08, 0.014, -0.25, (0.8, 0.8)),
    peer=("squeeze1", 1.0, 0.002, 0.15, (0.8, -0.2)), carry=("dot", 1.0, 0.006, -0.30, (0.7, -1.1)), easy=("dot", 1.0, 0.008, -0.10, (0.9, 0.0)),
)


class Wide(Ink):
    ink, blue, ochre, rose, sage, grey = 0x4A4B50, 0xCDD1D5, 0xDEDBD3, 0xDAD5D0, 0xD3D6D2, 0xD9DADB

    # ---------------------------------------------------------------- sheets

    def begin(self):
        self.sheets = {}
        for name in ("deep", "mid", "front"):
            ws, w = self.surface(0xFFFFFF)
            ls, l = self.surface(0xFFFFFF)
            ms, m = self.surface(0x000000)
            self.sheets[name] = (ws, w, ls, l, ms, m)

    def on(self, name):
        _, self.w, _, self.l, _, self.m = self.sheets[name]
        self.plain = name != "front"

    def clear(self, path):
        super().clear(path)
        self.m.drawPath(path, skia.Paint(AntiAlias=True, Color=skia.ColorWHITE))

    def box(self, x, y, w, h, line=2.4, far=0.0, wash=None, k=0.6, tilt=0.0):
        q = poly([(x, y + tilt), (x + w, y - tilt), (x + w, y + h), (x, y + h)])
        self.clear(q)
        if wash:
            self.wash(q, wash, k, (2, -1))
        self.pen(q, line, far, 0.8)
        return q

    def tone(self, path, k, c=None, slip=(0, 0)):
        self.wash(path, c or self.grey, k, slip)

    # ---------------------------------------------------------------- wafers, pods, carriers

    def pod(self, x, y, s, far=0.0):
        """A wafer pod. x: middle, y: bottom, s: size, 1 for the front."""
        w, h, lw = 74 * s, 62 * s, 0.9 + 1.4 * s
        top = rr(x - 13 * s, y - h - 11 * s, 26 * s, 9 * s, 3 * s)
        q = soft([(x - w / 2, y - h + 8 * s), (x - w / 2 + 9 * s, y - h), (x + w / 2 - 9 * s, y - h), (x + w / 2, y - h + 8 * s), (x + w / 2 - 3 * s, y - 2 * s), (x, y), (x - w / 2 + 3 * s, y - 2 * s)], t=0.55)
        for p in (top, q):
            self.clear(p)
        self.tone(q, 0.65 * (1 - far), 0xCDCDCB, (2 * s, -1))
        self.pen(top, lw * 0.8, far, 0.4)
        self.pen(q, lw, far, 0.6)
        if not self.plain:
            for j in range(4):
                self.seg((x - w * 0.30, y - h * (0.26 + 0.15 * j)), (x + w * 0.30, y - h * (0.26 + 0.15 * j)), lw * 0.45, far + 0.15, 0.3)

    def carrier(self, x, y, s, far=0.0, way=0, drop=None):
        """An overhead carrier on a rail at y: a yoke with a pod between its shoulders. drop: lowers the pod to here."""
        lw = 0.9 + 1.7 * s
        for q in (-30, 30):
            self.pen(oval(x + q * s, y - 9 * s, 8 * s), lw * 0.8, far, 0.3)
            self.seg((x + q * s, y), (x + q * s, y + 20 * s), lw * 1.2, far, 0.2)
        if drop:
            for q in (-20, 20):
                self.seg((x + q * s, y + 60 * s), (x + q * 0.62 * s, drop - 72 * s), lw * 0.55, far + 0.1, 0.5)
            self.pod(x, drop, s, far)
        else:
            self.pod(x, y + 138 * s, s * 0.98, far)
        yoke = poly([(x - 66 * s, y + 20 * s), (x + 66 * s, y + 18 * s), (x + 67 * s, y + 118 * s), (x + 47 * s, y + 119 * s), (x + 45 * s, y + 62 * s), (x - 45 * s, y + 62 * s), (x - 47 * s, y + 119 * s), (x - 67 * s, y + 118 * s)])
        self.clear(yoke)
        self.tone(yoke, 0.42 * (1 - far), 0xD6D6D4, (3 * s, -2))
        self.pen(yoke, lw, far, 0.7)
        if not self.plain:
            for q in (-1, 1):  # two small lenses, watching the track
                self.l.drawCircle(x + way * 26 * s + q * 9 * s, y + 40 * s, 3.6 * s, skia.Paint(AntiAlias=True, Color=col(mix(self.ink, 0xFFFFFF, far))))
            for j in range(3 if way and not drop else 0):
                a = x - way * (88 + 9 * (j % 2)) * s
                self.seg((a, y + (42 + 22 * j) * s), (a - way * (44 - 12 * (j % 2)) * s, y + (42 + 22 * j) * s), 1.5, far + 0.3, 0.4)

    def track(self, y, far, s):
        for d, w in ((-4, 2.3), (6, 1.8)):
            self.seg((-10, y + d * s), (W + 10, y + d * s + 1), w * s + 0.3, far, 0.9)

    # ---------------------------------------------------------------- the background: outlines

    def tool(self, x, w, h, b, far, kind=0):
        """A process tool, as a shape: a cabinet, its load ports, a signal lamp."""
        self.box(x, b - h, w, h, 2.6, far)
        self.seg((x, b - h * 0.52), (x + w, b - h * 0.52), 2.0, far)
        n = 3 if w > 150 else 2
        for j in range(1, n + (kind == 1)):
            self.seg((x + w * j / (n + (kind == 1)), b - h), (x + w * j / (n + (kind == 1)), b - h * 0.52), 1.6, far)
        if kind == 0:
            for j in range(n):
                c = x + w * (j + 0.5) / n
                self.box(c - w * 0.10, b - h * 0.42, w * 0.20, h * 0.20, 1.8, far)
        self.seg((x + w * 0.86, b - h), (x + w * 0.86, b - h - 0.10 * h), 2.4, far)

    def scenery(self):
        self.on("deep")
        for k in (0.30, 0.19):  # end walls of the hall, very tall
            l, r, t, b = VP[0] - 1500 * k, VP[0] + 1500 * k, VP[1] - 1750 * k, VP[1] + 640 * k
            self.pen(skia.Path.Polygon([skia.Point(l, b), skia.Point(l, t), skia.Point(r, t), skia.Point(r, b)], False), 2.4, 0.45)
        for x, w, h, b, k in ((706, 60, 66, 730, 1), (930, 62, 74, 730, 0), (628, 88, 104, 766, 0), (1006, 90, 96, 766, 1)):
            self.tool(x, w, h, b, 0.2, k)
        for x, b, h, f, a in ((802, 742, 54, 1, 0), (884, 744, 56, -1, 0), (846, 772, 74, 0, 1), (936, 780, 78, 1, 0), (752, 782, 80, -1, 1)):
            self.ghost(x, b, h, f, a)
        self.on("mid")
        self.seg((520, 812), (1130, 812), 1.8, 0.35)
        self.seg((2060, 842), (W + 10, 842), 1.8, 0.35)
        self.tool(512, 112, 164, 812, 0.05, 1)
        self.tool(1050, 150, 186, 812, 0.05, 0)
        self.tool(2076, 190, 236, 842, 0.05, 1)
        self.tool(2300, 252, 200, 842, 0.05, 0)
        for x, b, h, f, a in ((716, 838, 112, 1, 2), (800, 842, 116, -1, 0), (984, 850, 120, 1, 1), (2298, 884, 128, 1, 2)):
            self.ghost(x, b, h, f, a)
        # Rails running into the distance, with carriers getting smaller along them.
        for x in (250, 1500):
            for q in (-13, 13):
                P = [(VP[0] + (x + q - VP[0]) * t, VP[1] + (-330 - VP[1]) * t) for t in np.linspace(1, 0.05, 14)]
                for i in range(13):
                    self.on("mid" if i < 7 else "deep")
                    self.seg(P[i], P[i + 1], 2.5 * (1 - i / 17), 0.0, 0.5)
        for x, stops in ((250, (0.57, 0.36, 0.22, 0.13)), (1500, (0.50, 0.29, 0.17))):
            for t in stops[::-1]:
                self.on("mid" if t > 0.25 else "deep")
                self.carrier(VP[0] + (x - VP[0]) * t, VP[1] + (-330 - VP[1]) * t, 1.35 * t, 0.0)
        self.on("mid")
        self.track(330, 0.1, 0.6)
        for x, way in ((1160, 1), (1930, -1), (2440, 1)):
            self.carrier(x, 330, 0.60, 0.0, way)

    def ghost(self, x, b, h, f, act):
        """Someone far off: a shape and what the arms are doing, no face."""
        arms = ((((-0.24, 0.40), (-0.20, 0.28)), ((0.24, 0.42), (0.40, 0.50))), (((-0.25, 0.42), (-0.10, 0.38)), ((0.25, 0.42), (0.10, 0.38))), (((-0.24, 0.40), (-0.22, 0.27)), ((0.26, 0.46), (0.38, 0.62))))[act]
        if f < 0:
            arms = tuple(tuple((-u, v) for u, v in a) for a in arms[::-1])
        self.someone(dict(at=(x, b), h=h, face=f, skin="a", far=0.0, arms=arms, step=act == 0))

    # ---------------------------------------------------------------- the front: machines

    def scanner(self, x, y, w, h):
        """The big lithography machine: a long white wall of panels with a dark belt and a dark foot."""
        b = y + h
        self.box(x, y, w, h, 3.0)
        n = 9
        X = [x + w * i / n for i in range(n + 1)]
        belt = y + h * 0.50
        self.tone(rr(x + w * 0.66, y, w * 0.34, h), 0.20)
        self.tone(rr(x, b - h * 0.20, w, h * 0.20), 0.16)
        for i in range(1, n):
            self.seg((X[i], y + 2), (X[i], b - 20), 1.7 if i % 3 else 2.2, 0.12)
        for a, c, v in ((X[0], X[7], belt), (X[7], X[9], y + h * 0.30)):
            q = rr(a, v - 5, c - a, 10)
            self.clear(q)
            self.w.drawPath(q, skia.Paint(AntiAlias=True, Color=col(0x85868A)))
            self.seg((a, v - 5), (c, v - 5), 1.8)
            self.seg((a, v + 5), (c, v + 5), 1.6)
        foot = rr(x + 6, b - 20, w - 12, 20)
        self.clear(foot)
        self.w.drawPath(foot, skia.Paint(AntiAlias=True, Color=col(0x929397)))
        self.pen(foot, 2.0, 0, 0.6)
        # Lamp on the front, handles, and the operator's screen in its recess.
        lamp = rr(X[1] + 40, y + 34, 13, 44, 4)
        self.pen(lamp, 1.8, 0, 0.3)
        self.tone(rr(X[1] + 41, y + 64, 11, 13), 0.9, 0x9AA39A)
        for i in (0, 3, 4, 8):
            self.seg((X[i] + 14, belt + 40), (X[i] + 14, belt + 66), 2.2, 0.1, 0.3)
        q = self.box(X[1] + 8, belt + 18, X[2] - X[1] - 16, 72, 2.2)
        self.tone(q, 0.7)
        s = self.box(X[1] + 20, belt + 25, X[2] - X[1] - 40, 46, 1.9)
        for j, k in enumerate((0.7, 0.45, 0.6)):
            self.seg((X[1] + 28, belt + 36 + 11 * j), (X[1] + 28 + (X[2] - X[1] - 58) * k, belt + 36 + 11 * j), 1.5, 0.25, 0.3)
        self.box(X[1] + 4, belt + 90, X[2] - X[1] - 8, 9, 2.0)
        # One bay is open: mirrors inside, and the light bouncing between them.
        a, c, t, d = X[5], X[7], belt - 118, b - 30
        bay = rr(a, t, c - a, d - t)
        self.clear(bay)
        self.tone(bay, 0.95, 0xB9BABD)
        self.pen(bay, 2.6)
        M = [(a + 40, d - 48, 34, 12, 0.35), (c - 46, d - 104, 34, 12, -0.5), (a + 48, d - 158, 36, 12, 0.45), (c - 52, d - 214, 32, 11, -0.4)]
        ray = [(a + 90, d - 8)] + [(m[0], m[1]) for m in M] + [(a + 72, t + 4)]
        for p, q in zip(ray, ray[1:]):
            self.w.drawLine(*p, *q, skia.Paint(AntiAlias=True, StrokeWidth=9, Color=col(0xFFFFFF, 0.75), StrokeCap=skia.Paint.kRound_Cap))
            self.seg(p, q, 1.1, 0.3, 0.2)
        for mx, my, rx, ry, turn in M:
            e = skia.Path(oval(0, 0, rx, ry))
            e.transform(skia.Matrix().setRotate(math.degrees(turn)).postTranslate(mx, my))
            self.clear(e)
            self.tone(e, 0.4)
            self.pen(e, 2.0, 0, 0.4)
        door = poly([(c, t), (c + 34, t - 12), (c + 34, d + 8), (c, d)])
        self.clear(door)
        self.tone(door, 0.45)
        self.pen(door, 2.5)

    def loader(self, x, y, w, h):
        """A process tool with three load ports along its front."""
        b = y + h
        self.box(x, y, w, h, 2.9)
        self.tone(rr(x, b - h * 0.16, w, h * 0.16), 0.22)
        self.seg((x, y + h * 0.36), (x + w, y + h * 0.36), 2.1)
        for j in (1, 2):
            self.seg((x + w * j / 3, y), (x + w * j / 3, y + h * 0.36), 1.7, 0.12)
        win = self.box(x + w * 0.08, y + h * 0.09, w * 0.52, h * 0.17, 1.9)
        self.tone(win, 0.55)
        for j in range(3):
            c = x + w * (0.17 + 0.29 * j)
            f = self.box(c - 48, y + h * 0.42, 96, 92, 2.0)
            self.tone(f, 0.55)
            self.box(c - 54, y + h * 0.42 + 92, 108, 13, 2.1)
            self.seg((c, y + h * 0.42 + 106), (c, b - 8), 1.5, 0.2)
        s = x + w - 34
        for j, k in enumerate((0x8D8E91, 0xC9CAC8, 0xA3AAA3)):
            q = rr(s, y - 16 * (3 - j), 13, 15, 2)
            self.clear(q)
            self.tone(q, 0.9, k)
            self.pen(q, 1.7, 0, 0.3)
        self.ports = [x + w * (0.17 + 0.29 * j) for j in range(3)], y + h * 0.42 + 92

    def bench(self, x, w):
        t = FLOOR - 106
        self.box(x, t, w, 13, 2.5)
        for q in (x + 12, x + w - 14):
            self.seg((q, t + 13), (q, FLOOR), 2.6)
        self.seg((x + 12, FLOOR - 36), (x + w - 14, FLOOR - 36), 1.7, 0.15)
        # A microscope.
        m = x + 40
        self.box(m - 26, t - 12, 74, 12, 2.2)
        arm = tube([(m + 36, t - 14), (m + 46, t - 52), (m + 18, t - 80)], 15, 13)
        self.clear(arm)
        self.tone(arm, 0.7)
        self.pen(arm, 2.1, 0, 0.5)
        self.box(m - 22, t - 34, 52, 7, 1.9)
        for p, w0, w1 in (([(m + 4, t - 74), (m + 4, t - 42)], 15, 10), ([(m + 16, t - 74), (m - 22, t - 98)], 19, 15)):
            q = tube(p, w0, w1)
            self.clear(q)
            self.tone(q, 0.25)
            self.pen(q, 2.1, 0, 0.5)
        # Finished wafers in a rack.
        r = self.box(x + w - 84, t - 44, 60, 44, 2.2)
        self.tone(r, 0.35)
        for j in range(5):
            self.seg((x + w - 76, t - 9 - 7 * j), (x + w - 32, t - 9 - 7 * j), 1.4, 0.1, 0.3)

    def trolley(self, x):
        y = FLOOR
        for q in (-44, 44):
            self.seg((x + q, y - 100), (x + q, y - 18), 2.6)
        for v in (100, 38):
            d = rr(x - 60, y - v, 120, 9, 3)
            self.clear(d)
            self.pen(d, 2.2, 0, 0.6)
        self.pod(x - 1, y - 100, 0.92)
        self.pod(x + 2, y - 38, 0.86)
        self.pen(soft([(x + 60, y - 98), (x + 74, y - 104), (x + 82, y - 112)], False), 2.8, 0, 0.4)
        for q in (-44, 44):
            self.clear(oval(x + q, y - 9, 9))
            self.pen(oval(x + q, y - 9, 9), 2.4, 0, 0.4)

    # ---------------------------------------------------------------- people

    def someone(self, p):
        x, y = p["at"]
        h, lean, sink = p["h"], p.get("lean", 0.0), p.get("sink", 0.0)
        P = lambda u, v: (x + (u + lean * v) * h, y - (v - sink) * h)
        F = lambda u, v: (x + u * h, y - v * h)
        self.figure(P, F, h, x, y, p["face"], p.get("far", 0.0), mix(SKIN[p["skin"]], 0xCFC6BE, 0.12), MOODS[p.get("mood", "work")], p.get("who"), p.get("prop"), p.get("step", 0), p["arms"], p.get("back", False), p.get("nod", 0.0), sink)

    def figure(self, P, F, h, x, y, f, far, skin, mood, who, prop, step, arms, back, nod, sink):
        w, sh, k = 0.8 + 1.75 * h / 200, min(1.0, h / 170), 1 - far
        sf = (f > 0) - (f < 0)
        if not self.plain:
            self.wash(oval(x + h * 0.04, y + 2, h * 0.27, h * 0.028), self.grey, 0.9, (0, 0))
        order = [0, 1] if f >= 0 else [1, 0]
        if f or back:
            for i in order[: 2 if back else 1]:
                self.arm(P, h, arms[i], i, far, w, sh, True)
        for s in (-1, 1):
            fx = s * (0.085 + 0.055 * step + 0.05 * (sink > 0)) + 0.01 * f
            up = 0.035 * step * (s == -sf)
            top = 0.24 - sink
            leg = poly([F(s * 0.015, top), F(s * 0.155, top), F(fx + 0.062, 0.07 + up), F(fx - 0.062, 0.07 + up)])
            toe = 0.05 * (sf if f else s * 0.5) * (0.3 if back else 1)
            q = join(leg, soft([F(fx - 0.07, 0.085 + up), F(fx - 0.078 + min(0, toe), 0.03 + up), F(fx + toe * 0.4, up), F(fx + 0.078 + max(0, toe), 0.03 + up), F(fx + 0.07, 0.085 + up)], t=1))
            self.clear(q)
            self.wash(q, self.blue, 0.40 * k, (2, 0))
            self.pen(q, w, far, sh)
        body = soft([P(-0.10, 0.57), P(-0.19, 0.45), P(-0.215, 0.30), P(-0.17, 0.185), P(0.0, 0.165), P(0.17, 0.185), P(0.215, 0.30), P(0.19, 0.45), P(0.10, 0.57)], t=1.05)
        self.clear(body)
        if not self.plain:
            self.wash(cut(body, soft([P(0.06, 0.60), P(0.10, 0.40), P(0.04, 0.16), P(0.30, 0.12), P(0.30, 0.60)], t=1)), self.blue, 0.46, (0, 0))
        self.pen(body, w, far, sh)
        if not self.plain:
            z = 0.0 if back else 0.045 * f
            self.pen(soft([P(z * 0.7, 0.55), P(z + 0.006, 0.38), P(z * 0.7, 0.22)], False), w * 0.5, far + 0.2, 0.6)
            self.pen(soft([P(-0.17, 0.27), P(-0.12, 0.25), P(-0.09, 0.265)], False), w * 0.5, far + 0.15, 0.4)
        o = 0.02 * f + 0.05 * nod * sf
        d = -0.03 * nod  # a bowed head sits lower
        hood = soft([P(-0.155 + o, 0.565 + d), P(-0.198 + o, 0.70 + d), P(-0.165 + o, 0.86 + d), P(o - 0.02 * f, 0.965 + d), P(0.165 + o, 0.86 + d), P(0.198 + o, 0.70 + d), P(0.155 + o, 0.565 + d), P(o, 0.545 + d)], t=1)
        self.clear(hood)
        if self.plain:
            self.pen(hood, w, far, sh)
            if f:
                e = P(0.115 * f + o, 0.735 + d)
                self.pen(cut(oval(e[0], e[1], h * 0.115, h * 0.120), hood), w * 0.7, far, 0.5)
        else:
            self.wash(cut(hood, soft([P(0.09 + o, 1.0), P(0.13 + o, 0.75), P(0.05 + o, 0.53), P(0.4, 0.53), P(0.4, 1.0)], t=1)), self.blue, 0.42, (0, 0))
            if back:
                self.pen(hood, w, far, sh)
                self.pen(soft([P(o + 0.01, 0.95 + d), P(o + 0.02, 0.78 + d), P(o + 0.005, 0.60 + d)], False), w * 0.5, 0.2, 0.5)
                self.pen(soft([P(o - 0.13, 0.60 + d), P(o, 0.575 + d), P(o + 0.13, 0.60 + d)], False), w * 0.6, 0.1, 0.4)
            else:
                self.head(P, h, f, sf, o, d - 0.012 * nod, hood, skin, mood, who, w)
        if prop == "tablet":
            q = poly([P(-0.02 * sf - 0.14, 0.455), P(-0.02 * sf + 0.15, 0.46), P(-0.02 * sf + 0.14, 0.275), P(-0.02 * sf - 0.13, 0.27)])
            self.clear(q)
            self.wash(q, 0x8A8B90, 0.8, (2, -1))
            self.pen(q, w, 0, sh)
        if prop == "pod":
            c = P(0.36 * sf, 0.30)
            self.pod(c[0], c[1], h / 215)
        if not back:
            for i in ([order[1]] if f else [0, 1]):
                self.arm(P, h, arms[i], i, far, w, sh, False)

    def head(self, P, h, f, sf, o, d, hood, skin, mood, who, w):
        fx, fz = P(0.078 * f + o, 0.735 + d)
        rx, ry = h * (0.142 - 0.014 * abs(f)), h * 0.128
        opening = cut(soft([(fx - rx, fz), (fx - rx * 0.72, fz - ry * 0.85), (fx, fz - ry), (fx + rx * 0.72, fz - ry * 0.85), (fx + rx, fz), (fx + rx * 0.75, fz + ry * 0.9), (fx, fz + ry * 1.05), (fx - rx * 0.75, fz + ry * 0.9)], t=1), hood)
        self.wash(opening, skin, 0.92, (h * 0.006, -h * 0.003))
        self.pen(hood, w, 0, 1.0)
        self.pen(opening, w * 0.8, 0, 0.6)
        if who == "nithin":
            for t in np.linspace(-1, 1, 6):
                c = cut(oval(fx + t * rx * 0.74, fz - ry * (0.90 - 0.34 * t * t), h * 0.031), hood)
                self.wash(c, 0x55555B, 0.85, (0, 0))
                self.pen(c, w * 0.45, 0, 0.5)
        m = soft([(fx - rx * 0.98, fz + h * 0.022), (fx, fz + h * 0.006), (fx + rx * 0.98, fz + h * 0.022), (fx + rx * 0.80, fz + h * 0.108), (fx, fz + h * 0.142), (fx - rx * 0.80, fz + h * 0.108)], t=0.9)
        c = P(o + 0.025 * f, 0.735)
        m = cut(m, oval(c[0], fz, h * 0.205, h * 0.3))
        self.clear(m)
        self.wash(m, self.blue, 0.75, (1.5, -0.5))
        self.pen(m, w * 0.85, 0, 0.6)
        for j in (0.058, 0.086):
            q = cut(rr(fx - rx * 0.62, fz + h * (j - 0.002), rx * 1.24, h * 0.0045), m)
            self.l.drawPath(q, skia.Paint(AntiAlias=True, Color=col(self.ink, 0.55)))
        kind, wide, up, slope, look = mood
        ex0 = fx - 0.026 * f * h + look[0] * sf * h * 0.010
        ey = fz - h * 0.030 - look[1] * h * 0.010
        gap = h * (0.056 if who != "nithin" else 0.058) * (1 - 0.16 * abs(f) * (who != "nithin"))
        dark = skia.Paint(AntiAlias=True, Color=col(self.ink))
        for s in (-1, 1):
            ex = ex0 + s * gap
            if kind == "dot":
                self.l.drawPath(oval(ex, ey, h * 0.0150, h * 0.0195 * wide), dark)
            elif kind == "lid":  # eyes lowered to the work: we see the lids
                self.pen(soft([(ex - h * 0.021, ey - h * 0.004), (ex, ey + h * 0.009), (ex + h * 0.021, ey - h * 0.004)], False, 1), w * 1.05, 0, 0.1)
            elif kind == "squeeze1" and s == -sf:
                self.seg((ex - h * 0.022, ey), (ex + h * 0.022, ey + h * 0.002), w * 0.9, 0, 0.3)
            elif kind == "squeeze1":
                self.l.drawPath(oval(ex, ey, h * 0.0150, h * 0.0190), dark)
            by = ey - h * (0.048 + up)
            self.seg((ex - s * h * 0.023, by + slope * h * 0.011), (ex + s * h * 0.023, by - slope * h * 0.011), w * 0.95, 0, 0.4)
            if who == "nithin":
                g = rr(ex - h * 0.041, ey - h * 0.036, h * 0.082, h * 0.072, h * 0.028)
                self.w.drawPath(g, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=h * 0.019, Color=col(0x4F7FD0), BlendMode=skia.BlendMode.kMultiply))
                self.pen(g, w * 0.30, 0.25, 0.2)

    # ---------------------------------------------------------------- the whole picture

    def draw(self):
        self.begin()
        self.scenery()
        self.on("front")
        self.seg((-10, 958), (W + 10, 956), 1.9, 0.35)
        self.track(150, 0.12, 1.0)
        self.window(2178, 356, 150, 128)
        self.loader(48, 624, 470, 336)
        self.scanner(1128, 548, 936, 412)
        xs, py = self.ports
        self.pod(xs[1], py, 0.94)
        self.carrier(xs[2], 150, 1.0, 0.0, 0, drop=py - 60)
        self.carrier(1010, 150, 1.0, 0.0, -1)
        self.carrier(1846, 150, 1.0, 0.0, 1)
        S = self.someone
        # 1. Loading: a pod by hand, one by the overhead carrier, more on the way.
        S(dict(at=(74, FLOOR), h=204, face=1.25, skin="d", mood="carry", nod=0.5, prop="pod", arms=(((0.02, 0.36), (0.28, 0.34)), ((0.16, 0.30), (0.33, 0.33)))))
        S(dict(at=(478, FLOOR + 3), h=196, face=-1.25, skin="c", mood="up", arms=(((-0.27, 0.46), (-0.36, 0.62)), ((0.23, 0.38), (0.13, 0.30)))))
        self.trolley(642)
        S(dict(at=(782, FLOOR + 1), h=200, face=-1.25, skin="a", mood="easy", step=1, lean=-0.05, arms=(((-0.10, 0.40), (-0.27, 0.51)), ((0.00, 0.38), (-0.25, 0.47)))))
        # 2. Running the big machine: one on the screen, Nithin checking the numbers.
        S(dict(at=(1212, FLOOR + 2), h=202, face=1.0, back=True, skin="a", arms=(((-0.24, 0.40), (-0.12, 0.44)), ((0.27, 0.50), (0.30, 0.70)))))
        S(dict(at=(1392, FLOOR), h=206, face=-1.0, skin="b", mood="down", nod=0.6, who="nithin", prop="tablet", arms=(((-0.28, 0.36), (-0.15, 0.32)), ((0.27, 0.38), (0.09, 0.37)))))
        # 3. Servicing: two at the open bay, one down with the tools.
        S(dict(at=(1610, FLOOR + 2), h=204, face=1.3, skin="b", mood="work", lean=0.05, arms=(((0.10, 0.50), (0.40, 0.60)), ((0.20, 0.38), (0.42, 0.46)))))
        self.wrench(1702, 868)
        self.kit(1716, FLOOR + 2)
        S(dict(at=(1812, FLOOR + 4), h=200, face=-1.0, back=True, sink=0.13, skin="d", arms=(((-0.28, 0.46), (-0.32, 0.60)), ((0.26, 0.42), (0.20, 0.50)))))
        self.beam(1896, 872, 1822, 800)
        S(dict(at=(1978, FLOOR), h=198, face=-1.3, skin="c", mood="peer", nod=0.2, arms=(((-0.16, 0.38), (-0.35, 0.60)), ((0.22, 0.36), (0.04, 0.33)))))
        self.torch(1902, 876)
        # 4. Checking the finished wafers.
        self.bench(2196, 236)
        S(dict(at=(2146, FLOOR + 2), h=202, face=1.3, skin="a", mood="peer", nod=0.8, lean=0.05, arms=(((-0.05, 0.34), (0.24, 0.46)), ((0.22, 0.34), (0.36, 0.50)))))
        self.wafer(2404, 806, 37)
        S(dict(at=(2482, FLOOR), h=200, face=-1.2, skin="d", mood="up", arms=(((-0.22, 0.48), (-0.29, 0.75)), ((0.24, 0.36), (0.06, 0.32)))))
        return self.finish()

    def wafer(self, x, y, r):
        e = oval(x, y, r * 0.92, r)
        self.clear(e)
        self.tone(e, 0.45, 0xD2D2D4)
        self.pen(e, 2.3, 0, 0.5)
        for i in (-2, -1, 0, 1, 2):
            d = r * 0.36 * i
            q = math.sqrt(max(0, 1 - (0.36 * i) ** 2)) * r * 0.88
            self.seg((x + d, y - q), (x + d, y + q), 0.9, 0.35, 0.2)
            self.seg((x - q * 0.94, y + d), (x + q * 0.94, y + d), 0.9, 0.35, 0.2)

    def wrench(self, x, y):
        q = join(tube([(x - 22, y + 6), (x + 22, y - 10)], 8), oval(x + 25, y - 11, 10))
        q = less(q, oval(x + 31, y - 14, 5.5))
        self.clear(q)
        self.tone(q, 0.9, 0xA9AAAD)
        self.pen(q, 1.8, 0, 0.3)

    def kit(self, x, y):
        self.pen(soft([(x - 16, y - 34), (x, y - 48), (x + 16, y - 34)], False), 2.4, 0, 0.4)
        q = self.box(x - 34, y - 34, 68, 32, 2.4)
        self.tone(q, 0.6)
        self.seg((x - 34, y - 22), (x + 34, y - 22), 1.6)

    def beam(self, x, y, tx, ty):
        a = math.atan2(ty - y, tx - x)
        d = math.hypot(tx - x, ty - y)
        q = poly([(x, y), (x + d * math.cos(a - 0.22), y + d * math.sin(a - 0.22)), (x + d * math.cos(a + 0.22), y + d * math.sin(a + 0.22))])
        self.w.drawPath(q, skia.Paint(AntiAlias=True, Color=col(0xFFFFFF, 0.70), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 3)))

    def torch(self, x, y):
        q = tube([(x + 14, y + 10), (x - 8, y - 5)], 11, 15)
        self.clear(q)
        self.tone(q, 0.9, 0x8D8E92)
        self.pen(q, 1.9, 0, 0.3)

    def finish(self):
        s = self.s
        out = np.ones((H * s, W * s, 3), np.float32)
        pool = (0.72 + 0.50 * self.noise(46, 3) + 0.18 * (self.noise(1.6, 4) - 0.5))[..., None]
        bite = np.clip(0.88 + 0.24 * self.noise(2.2, 6), 0, 1)[..., None]
        for name in ("deep", "mid", "front"):
            ws, _, ls, _, ms, _ = self.sheets[name]
            w, l, m = self.pixels(ws) / 255, self.pixels(ls) / 255, self.pixels(ms)[..., :1] / 255
            if name != "front":
                f = lambda a: np.asarray(Image.fromarray((a * 255).astype(np.uint8).squeeze()).filter(ImageFilter.GaussianBlur(BLUR[name] * s)), np.float32) / 255
                w, l, m = f(w), f(l), f(m)[..., None]
                k = FADE[name]
                w, l = 1 - (1 - w) * k * 0.5, 1 - (1 - l) * k * 1.35
            else:
                l = 1 - (1 - l) * bite
            sheet = (1 - (1 - w) * np.clip(pool, 0.4, 1.2)) * np.clip(l, 0, 1)
            out = (out * (1 - m) + m) * sheet
        return out

    def tint(self, a, name):
        paper, dark, keep = TINTS[name]
        g = (a @ np.array((0.30, 0.59, 0.11), np.float32))[..., None]
        a = g + (a - g) * keep
        lo, hi = rgb(dark), rgb(paper)
        tooth = (1 + (self.noise(1.3, 5) - 0.5) * 0.030)[..., None]
        return np.clip((lo + (hi - lo) * a) * tooth, 0, 255)


def main():
    out = sys.argv[1]
    t = time.time()
    p = Wide(int(sys.argv[2]) if len(sys.argv) > 2 else 2)
    a = p.draw()
    for name in TINTS:
        Image.fromarray(p.tint(a, name).round().astype(np.uint8)).resize((W, H), Image.LANCZOS).save(f"{out}/wide-{name}.png")
    print(round(time.time() - t, 1), "s")


if __name__ == "__main__":
    main()
