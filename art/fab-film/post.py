"""Turns rendered frames into the film: adds the camera's shake during the quake, then encodes.

  python post.py FRAMES OUT.mp4 [crf] [width] [step]

Set LUT to a .cube file to grade the film without rendering it again."""
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image

FPS, LOOP, QUAKE = 24, 32.0, 17.0
LUT = os.environ.get("LUT")


def ramp(x, a, b):
    x = min(1.0, max(0.0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def jolt(t):
    """Shift (share of the width), turn (degrees) and zoom for a moment."""
    u = t - QUAKE
    k = ramp(u, 0.0, 0.25) * (1 - ramp(u, 2.2, 4.4))
    zoom = 1 + 0.022 * ramp(u, -0.6, 0.1) * (1 - ramp(u, 4.2, 5.6))
    if k <= 0:
        return 0, 0, 0, zoom
    x = 0.0052 * k * (math.sin(u * 47) * 0.6 + math.sin(u * 29 + 1) * 0.5)
    y = 0.0044 * k * (math.sin(u * 53 + 2) * 0.6 + math.sin(u * 34) * 0.5)
    return x, y, 0.20 * k * math.sin(u * 25 + 0.7), zoom


def main():
    src, out = sys.argv[1], sys.argv[2]
    crf = sys.argv[3] if len(sys.argv) > 3 else "18"
    step = int(sys.argv[5]) if len(sys.argv) > 5 else 1
    first = Image.open(f"{src}/f0000.png")
    w, h = first.size
    width = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4] != "0" else w
    vf = f"scale={width}:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv"
    if LUT:
        vf = f"lut3d={LUT}," + vf
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", f"{FPS / step}", "-i", "-", "-vf", vf + ",format=yuv420p",
           "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-g", "48", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(0, int(LOOP * FPS), step):
        im = Image.open(f"{src}/f{f:04d}.png").convert("RGB")
        x, y, a, z = jolt(f / FPS)
        if z != 1:
            r = math.radians(a)
            c, s = math.cos(r) / z, math.sin(r) / z
            cx, cy = w / 2, h / 2
            im = im.transform((w, h), Image.AFFINE, (c, s, cx - c * cx - s * cy + x * w, -s, c, cy + s * cx - c * cy + y * w), Image.BICUBIC)
        p.stdin.write(np.asarray(im).tobytes())
    p.stdin.close()
    sys.exit(p.wait())


if __name__ == "__main__":
    main()
