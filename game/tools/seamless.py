"""tools/seamless.py — make a generated ground texture tile without seams (willy.md §13j, step 5).

    cd game && python tools/seamless.py art/gen/ground_suburb.png [--out art/gen/ground_suburb.png] [--edge 0.32]

The generator's "seamless" textures still show a seam when tiled. This blends four copies — the original, rolled by half
in x, in y, and in both — with separable smooth masks: near the left/right edges the x-rolled copies win (they wrap in x),
near the top/bottom the y-rolled ones (they wrap in y), the original keeps the middle. Every copy's own seam sits where its
weight is zero, so the result wraps on all four sides; the cost is a little ghosting in the blend bands.
"""
import argparse

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('--out')
ap.add_argument('--edge', type=float, default=0.32, help='width of the blend band, as a fraction of half the size')
a = ap.parse_args()

im = np.asarray(Image.open(a.src).convert('RGB')).astype(np.float32)
h, w = im.shape[:2]
rx = np.roll(im, w // 2, axis=1)
ry = np.roll(im, h // 2, axis=0)
rxy = np.roll(rx, h // 2, axis=0)


def ramp(n):
    """0 in the middle, 1 at both edges, smooth (smoothstep) over the outer `edge` fraction of each half."""
    d = np.abs(np.arange(n) - (n - 1) / 2) / ((n - 1) / 2)          # 0 centre .. 1 edge
    t = np.clip((d - (1 - a.edge)) / a.edge, 0, 1)
    return t * t * (3 - 2 * t)


mx = ramp(w)[None, :, None]
my = ramp(h)[:, None, None]
out = im * (1 - mx) * (1 - my) + rx * mx * (1 - my) + ry * (1 - mx) * my + rxy * mx * my
Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8)).save(a.out or a.src)
print(f'seamless: {a.out or a.src} ({w}x{h}, edge {a.edge})')
