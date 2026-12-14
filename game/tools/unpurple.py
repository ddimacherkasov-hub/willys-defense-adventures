"""tools/unpurple.py — remove the violet ground ovals Gemini paints under props that unoval.py missed (willy.md §13aa critic):
the oval shows through holes (cart wheels, sign legs) and as a violet fringe on outlines. Big violet blobs → transparent,
thin fringe → the dark ink colour. Usage: python tools/unpurple.py art/gen/sp_cart.png [...]  (in place; then prep.py)"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

for f in sys.argv[1:]:
    im = np.array(Image.open(f).convert('RGBA')).astype(np.float32)
    r, g, b, a = (im[..., i] / 255 for i in range(4))
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); sat = (mx - mn) / (mx + 1e-6)
    pur = (a > 0.05) & (sat > 0.3) & (b > g + 0.1) & (r > g + 0.03) & (b > 0.3)
    pur = ndimage.binary_dilation(pur, iterations=1) & (a > 0.05) & (b > g + 0.04)   # the soft rim of each blob too
    lab, n = ndimage.label(pur); sizes = ndimage.sum(pur, lab, range(1, n + 1))
    big = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 60])
    thin = pur & ~big
    im[big, 3] = 0
    lum = (0.3 * im[..., 0] + 0.59 * im[..., 1] + 0.11 * im[..., 2])[thin]
    ink = np.array([58, 40, 30], np.float32)
    im[thin, :3] = ink * 0.6 + (lum[:, None] * np.array([0.35, 0.3, 0.27])) * 0.4
    Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(f)
    print(f, 'removed', int(big.sum()), 'inked', int(thin.sum()))
