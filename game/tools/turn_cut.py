#!/usr/bin/env python3
"""turn_cut.py -- cut a turnaround sheet (several views of one object on a keyed background) into separate sprites.
usage: turn_cut.py SHEET.png OUT_BASE spec...   spec = INDEX:ANGLE[:m][:SCALE]   (pieces sorted in reading order, rows first)
  m = mirror the piece. Each piece is trimmed, scaled and saved as OUT_BASE_rANGLE.png (willy.md 13yb)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

def pieces(im):
    a = np.array(im)[:, :, 3] > 8
    lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=12))
    boxes = []
    for sl in ndimage.find_objects(lab):
        if (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start) > 4000: boxes.append((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop))
    rows = sorted(boxes, key=lambda b: b[1]); out, cur = [], []
    for b in rows:   # group into rows by vertical overlap
        if cur and b[1] > max(c[3] for c in cur) - 40: out += sorted(cur); cur = []
        cur.append(b)
    return out + sorted(cur)

if __name__ == '__main__':
    im = Image.open(sys.argv[1]).convert('RGBA'); P = pieces(im); print(len(P), 'pieces', P)
    for spec in sys.argv[3:]:
        f = spec.split(':'); i, ang = int(f[0]), f[1]; m = 'm' in f[2:]; sc = float(next((x for x in f[2:] if x != 'm'), 1))
        p = im.crop(P[i]); p = p.crop(p.getbbox())
        if m: p = p.transpose(Image.FLIP_LEFT_RIGHT)
        if sc != 1: p = p.resize((round(p.width * sc), round(p.height * sc)), Image.LANCZOS)
        p.save('%s_r%s.png' % (sys.argv[2], ang)); print(ang, p.size)
