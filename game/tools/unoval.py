#!/usr/bin/env python3
"""unoval.py — remove the purple "ground oval" Gemini paints under characters on a magenta-keyed sheet (willy.md §13j 6f).

The chroma key (ff00ff) leaves a darker violet ellipse where the character "stands": it is not the key colour, so it stays
and would merge with the feet (rigcut then can't find two feet). This clears strongly violet pixels in the bottom band of each
character only (a purple wig or shirt higher up is kept), then drops leftover specks.

    python tools/unoval.py art/gen/SHEET.png [--band 0.16] [--loose] [--out OUT.png]
"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser(); ap.add_argument('sheet'); ap.add_argument('--band', type=float, default=0.16); ap.add_argument('--out')
ap.add_argument('--loose', action='store_true', help='also the darker, softer violet shadow under props (shadow over the key)')
a = ap.parse_args()
im = Image.open(a.sheet).convert('RGBA'); P = np.array(im).astype(np.int32)
R, G, B, A = P[..., 0], P[..., 1], P[..., 2], P[..., 3]
violet = ((R > G + 35) & (B > G + 30) & (G < 120) & (A > 0)) if a.loose else ((R > G + 45) & (B > G + 55) & (G < 130) & (A > 0))
lab, n = ndimage.label(ndimage.binary_dilation(A > 24, iterations=6))
cleared = 0
for k, sl in enumerate(ndimage.find_objects(lab), 1):
    y0, y1 = sl[0].start, sl[0].stop; band0 = int(y1 - (y1 - y0) * a.band)
    m = np.zeros_like(violet); m[band0:y1, sl[1]] = True; m &= (lab == k) & violet
    # the oval's soft edge: also clear its half-transparent rim next to the cleared pixels
    rim = ndimage.binary_dilation(m, iterations=3) & (A < 200) & (lab == k); rim[:band0] = False
    hit = m | rim; cleared += int(hit.sum()); P[..., 3][hit] = 0
# drop leftover specks (tiny islands) in those bands
al = P[..., 3] > 24; lab2, n2 = ndimage.label(al); sizes = ndimage.sum(np.ones_like(lab2), lab2, range(1, n2 + 1))
for k, s in enumerate(sizes, 1):
    if s < 300: P[..., 3][lab2 == k] = 0
P[..., :3][P[..., 3] == 0] = 0   # fully transparent: no colour left behind either
Image.fromarray(P.clip(0, 255).astype(np.uint8)).save(a.out or a.sheet)
print(f'{a.sheet}: cleared {cleared} px of ground oval')
