"""Builds the film and renders frames.

  python film.py check                 walk through the loop: distances, foot sliding, the join
  python film.py still  OUT t [t ...]  single frames
  python film.py frames OUT [a b]      every frame (skips those already there, so it can resume)

GRADE is the one place for the look of the picture: white point, exposure and contrast. The film is
rendered neutral on purpose, so it can be graded afterwards."""
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np

from choreo import FPS, LOOP, QUAKE, Cast, Robots, shake
from factory import GALLERY, Factory
from geom import MATS, Batch, obj, set_emit

GRADE = dict(view="Khronos PBR Neutral", look="None", exposure=0.22, gamma=1.0)
SIZE = (1600, 900)
SAMPLES = 8
CAMERA = dict(at=(-0.35, -7.6, 4.95), down=13.2, turn=-1.2, lens=25.0)


class Film:
    def __init__(self, size=SIZE, samples=SAMPLES):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.robots = Robots()
        self.factory = Factory(self.robots.ports, self.robots.cross_y)
        b = Batch()
        self.robots.rails(b)
        b.build("rails")
        self.robots.build()
        self.cast = Cast()
        e = self.cast.people["elder"]
        self.factory.light_only("balcony", [e.head, e.body, e.badge, e.eyes, self.cast.cup, *e.hands, *e.boots])
        self._camera()
        self._render(size, samples)

    def _camera(self):
        c = bpy.data.cameras.new("camera")
        o = obj("camera", c)
        o.location = CAMERA["at"]
        o.rotation_euler = (math.radians(90 - CAMERA["down"]), 0, math.radians(CAMERA["turn"]))
        c.lens = CAMERA["lens"]
        c.clip_end = 120
        bpy.context.scene.camera = o

    def _render(self, size, samples):
        s = bpy.context.scene
        s.render.engine = "CYCLES"
        c = s.cycles
        c.samples = samples
        c.use_adaptive_sampling = False
        c.use_denoising = True
        c.denoiser = "OPENIMAGEDENOISE"
        c.denoising_prefilter = "FAST"
        c.denoising_quality = "BALANCED"
        c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces, c.transmission_bounces = 3, 1, 2, 4, 0
        c.caustics_reflective = c.caustics_refractive = False
        c.use_fast_gi = True
        c.ao_bounces_render = 1
        c.sample_clamp_indirect = 4
        c.seed = 7  # the same noise every frame: a still wall stays still
        s.world.light_settings.distance = 4
        s.render.use_persistent_data = True
        s.render.threads_mode = "AUTO"
        s.render.resolution_x, s.render.resolution_y = size
        s.render.image_settings.file_format = "PNG"
        s.render.image_settings.compression = 30
        s.view_settings.view_transform = GRADE["view"]
        s.view_settings.look = GRADE["look"]
        s.view_settings.exposure = GRADE["exposure"]
        s.view_settings.gamma = GRADE["gamma"]

    def at(self, t):
        t = t % LOOP
        self.robots.update(t)
        self.cast.update(t)
        q = shake(t)
        on = q > 0.04 and math.sin(t * 13) > -0.1
        warn = 0.04 < q
        set_emit(MATS["lamp-0"], 0x2BD672 if not warn else 0x16663A, 1.4 if not warn else 0.0)
        set_emit(MATS["lamp-1"], 0xFFB000 if on else 0x8A6410, 4.0 if on else 0.0)
        set_emit(MATS["lamp-2"], 0xE5383B if on else 0x7E2426, 3.0 if on else 0.0)
        dip = 1 - 0.16 * q * (0.5 + 0.5 * math.sin(t * 31) * math.sin(t * 17))
        self.factory.wash.energy = 1500 * dip
        self.factory.key.energy = 2.6 * dip

    def frame(self, t, path):
        self.at(t)
        bpy.context.scene.render.filepath = path
        bpy.ops.render.render(write_still=True)


def check(film):
    """What pictures can miss: people too close, feet that slide, a jump where the loop joins."""
    cast = film.cast
    names = [j["name"] for j in cast.jobs]
    close, slide = {}, {}
    prev = None
    step = 1 / FPS
    for f in range(int(LOOP * FPS) + 1):
        t = f * step
        poses = [cast.pose_of(j, t % LOOP if f < LOOP * FPS else 0.0) for j in cast.jobs]
        for i in range(len(poses)):
            for k in range(i + 1, len(poses)):
                a, b = poses[i], poses[k]
                if abs(a.z - b.z) > 1:
                    continue
                d = math.hypot(a.x - b.x, a.y - b.y)
                if d < close.get((names[i], names[k]), (9, 0))[0]:
                    close[(names[i], names[k])] = (d, t)
        if prev:
            for n, a, b in zip(names, prev, poses):
                jump = math.hypot(a.x - b.x, a.y - b.y)
                if jump > 0.22:
                    print("JUMP", n, round(t, 2), round(jump, 2))
                for fa, fb in zip(a.feet, b.feet):
                    if max(fa[2] - a.z, fb[2] - b.z) < 0.004 and max(abs(fa[4]), abs(fb[4])) < 0.05:
                        m = math.hypot(fa[0] - fb[0], fa[1] - fb[1])
                        if m > slide.get(n, (0, 0))[0]:
                            slide[n] = (m, t)
        prev = poses
    for k, (d, t) in sorted(close.items(), key=lambda x: x[1][0])[:14]:
        print("near", k, round(d, 2), "m at", round(t, 1))
    for n, (m, t) in sorted(slide.items(), key=lambda x: -x[1][0])[:8]:
        print("slide", n, round(m * 1000), "mm a frame at", round(t, 1))


if __name__ == "__main__":
    what = sys.argv[1]
    quick = os.environ.get("QUICK")
    film = Film((640, 360), 4) if quick else Film()
    if what == "check":
        check(film)
    elif what == "still":
        for t in sys.argv[3:]:
            t0 = time.time()
            film.frame(float(t), f"{sys.argv[2]}/t{float(t):05.2f}.png")
            print("still", t, round(time.time() - t0, 1), "s", flush=True)
    else:
        out = sys.argv[2]
        os.makedirs(out, exist_ok=True)
        a, b = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, int(LOOP * FPS))
        by = int(sys.argv[5]) if len(sys.argv) > 5 else 1
        for f in range(a, b, by):
            p = f"{out}/f{f:04d}.png"
            if os.path.exists(p) and os.path.getsize(p) > 1000:
                continue
            t0 = time.time()
            film.frame(f / FPS, p[:-4] + ".part.png")
            os.replace(p[:-4] + ".part.png", p)
            print("frame", f, round(time.time() - t0, 1), flush=True)
