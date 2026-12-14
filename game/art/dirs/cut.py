# Cut a 5-view turnaround sheet (art/gen/<name>_turn8.png) into 8 direction sprites by mirroring (willy.md: 8 directions pilot).
# python3 art/dirs/cut.py willy right   -> art/dirs/willy_{s,se,e,ne,n,sw,w,nw}.png
# 'right' = the sheet's middle views face right (S, SE, E, NE, N); 'left' = they face left (S, SW, W, NW, N).
import sys
import numpy as np
from PIL import Image, ImageOps
name, face = sys.argv[1], sys.argv[2]
im = Image.open(f'art/gen/{name}_turn8.png').convert('RGBA')
a = np.array(im)[:, :, 3] > 40
# figures can touch (a zombie's reaching hand on the next one): grow each figure from its core (the mask eroded until the
# 5 bodies come apart) along the mask, so a touching hand stays with the arm it belongs to
from scipy import ndimage
core = a.copy()
for _ in range(60):
    lab, n = ndimage.label(core)
    sizes = ndimage.sum(core, lab, range(1, n + 1))
    big = [i + 1 for i, v in enumerate(sizes) if v > 4000]
    if len(big) >= 5: break
    core = ndimage.binary_erosion(core, iterations=3)
assert len(big) == 5, len(big)
big.sort(key=lambda i: ndimage.center_of_mass(lab == i)[1])
own = np.zeros(a.shape, np.int32)
for k, i in enumerate(big): own[lab == i] = k + 1
while True:
    grown = ndimage.grey_dilation(own, size=3)
    new = (own == 0) & a & (grown > 0)
    if not new.any(): break
    own[new] = grown[new]
merged = list(range(5))
order = ['s', 'se', 'e', 'ne', 'n'] if face == 'right' else ['s', 'sw', 'w', 'nw', 'n']
mir = {'se': 'sw', 'e': 'w', 'ne': 'nw', 'sw': 'se', 'w': 'e', 'nw': 'ne'}
for d, k in zip(order, merged):
    arr = np.array(im); arr[:, :, 3] = np.where(own == k + 1, arr[:, :, 3], 0)
    cell = Image.fromarray(arr)
    cell = cell.crop(cell.getbbox())
    cell.save(f'art/dirs/{name}_{d}.png')
    if d in mir: ImageOps.mirror(cell).save(f'art/dirs/{name}_{mir[d]}.png')
print(name, 'ok')
