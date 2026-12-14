# Willy paper doll (willy.md §13uh): cut a view's part sheet art/gen/willy_p_<view>.png into its 8 layers
# (cap, head, pack | torso, arm, hand, leg, foot) -> art/gen/w8_<view>_<part>.png, joints -> art/dirs/w8_<view>.json
# python3 art/dirs/cut8.py s se e ne n
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage
TOP, BOT = ['cap', 'head', 'pack'], ['torso', 'arm', 'hand', 'leg', 'foot']
def derim(arr):   # the generator sometimes draws a white "sticker" rim round each piece: peel light, grey edge pixels
    for _ in range(12):
        a = arr[:, :, 3] > 40; edge = a & ~ndimage.binary_erosion(a)
        rgb = arr[:, :, :3].astype(int); light = (rgb.min(2) > 185) & (rgb.max(2) - rgb.min(2) < 45)
        kill = edge & light
        if not kill.any(): break
        arr[kill, 3] = 0
    return arr
def rowsx(m, y):   # x extent of the mask in row y
    xs = np.where(m[y])[0]; return (xs.min(), xs.max()) if len(xs) else (0, 0)
for view in sys.argv[1:]:
    im = np.array(Image.open(f'art/gen/willy_p_{view}.png').convert('RGBA')); A = im[:, :, 3] > 60
    lab, n = ndimage.label(ndimage.binary_closing(A, iterations=2))
    sz = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1)); keep = list(np.argsort(-sz)[:8] + 1)
    bl = []
    for l in keep:
        yy, xx = np.where(lab == l); bl.append({'l': l, 'cx': xx.mean(), 'cy': yy.mean(), 'box': (xx.min(), yy.min(), xx.max() + 1, yy.max() + 1)})
    ymid = np.median([b['cy'] for b in bl]) if False else (min(b['box'][3] for b in sorted(bl, key=lambda b: b['cy'])[:3]) + max(b['box'][1] for b in sorted(bl, key=lambda b: b['cy'])[-5:])) / 2
    top = sorted([b for b in bl if b['cy'] < ymid], key=lambda b: b['cx']); bot = sorted([b for b in bl if b['cy'] >= ymid], key=lambda b: b['cx'])
    assert len(top) == 3 and len(bot) == 5, (view, len(top), len(bot))
    J = {}
    for name, b in list(zip(TOP, top)) + list(zip(BOT, bot)):
        x0, y0, x1, y1 = b['box']; x0 -= 3; y0 -= 3; x1 += 3; y1 += 3
        part = im[y0:y1, x0:x1].copy(); m = ndimage.binary_dilation(lab[y0:y1, x0:x1] == b['l'], iterations=2); part[~m, 3] = 0
        part = derim(part); PI = Image.fromarray(part); PI = PI.resize((max(1, PI.width // 2), max(1, PI.height // 2)), Image.LANCZOS)   # half size: still ~4x what the phone shows
        PI.save(f'art/gen/w8_{view}_{name}.png'); part = np.array(PI)
        mm = part[:, :, 3] > 60; ys = np.where(mm.any(1))[0]; h, w = mm.shape
        mm = ndimage.binary_opening(mm, iterations=2); lb, nb = ndimage.label(mm)   # the piece itself: its biggest blob, no specks
        if nb > 1: mm = lb == (1 + int(np.argmax(ndimage.sum(mm, lb, range(1, nb + 1)))))
        ys = np.where(mm.any(1))[0]; band = max(4, int(0.07 * (ys[-1] - ys[0])))
        tx = np.where(mm[ys[0]:ys[0] + band])[1].mean(); bx = np.where(mm[ys[-1] - band:ys[-1] + 1])[1].mean()   # middles of the top and bottom bands
        J[name] = {'w': w, 'h': h, 'top': [float(tx), int(ys[0])], 'bot': [float(bx), int(ys[-1])], 'bbox': [int(np.where(mm.any(0))[0][0]), int(ys[0]), int(np.where(mm.any(0))[0][-1]), int(ys[-1])]}
    json.dump(J, open(f'art/dirs/w8_{view}.json', 'w'), indent=1, default=float)
    print(view, {k: (v['w'], v['h']) for k, v in J.items()})
