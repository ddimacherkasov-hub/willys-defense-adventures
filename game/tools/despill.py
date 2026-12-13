"""tools/despill.py — remove the magenta fringe the key leaves on soft edges (willy.md §13j, step 5).

    cd game && python tools/despill.py art/gen/concrete_patch.png [art/gen/other.png ...] [--fade 2.0]

Generated sprites are drawn on a magenta key; soft edges (grass tufts, fuzz) keep a pink tint after keying. Only in a band
of `edge` px next to the transparent outside (so real pink / purple paint inside the sprite is kept), for every pixel with a
magenta excess m = min(r, b) - g > 0 this subtracts m from red and blue (the tint goes neutral) and lowers alpha by fade * m
(a strongly tinted pixel was mostly key colour). Files are rewritten in place.
"""
import argparse

import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('files', nargs='+')
ap.add_argument('--fade', type=float, default=2.0)
ap.add_argument('--edge', type=int, default=4, help='width of the edge band in px')
a = ap.parse_args()
for f in a.files:
    A = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32)
    r, g, b, al = A[..., 0], A[..., 1], A[..., 2], A[..., 3]
    band = ndimage.binary_dilation(al < 128, iterations=a.edge)          # within `edge` px of the outside
    m = np.clip(np.minimum(r, b) - g, 0, None) * band
    before = int(((al > 20) & (m > 50)).sum())
    A[..., 0] = r - m; A[..., 2] = b - m; A[..., 3] = np.clip(al - a.fade * m, 0, 255)
    Image.fromarray(np.clip(A + 0.5, 0, 255).astype(np.uint8), 'RGBA').save(f)
    m2 = np.clip(np.minimum(A[..., 0], A[..., 2]) - A[..., 1], 0, None)
    print(f'despill: {f}: tinted px {before} -> {int(((A[..., 3] > 20) & (m2 > 50)).sum())}')
