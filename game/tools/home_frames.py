#!/usr/bin/env python3
"""Willy's home (willy.md §13q): the cutaways of every level from the generated pictures.
  bld_home1_in_raw.png (ground floor, lv1 frame) → bld_home1_in, bld_home2_in (same frame), bld_home3_in (lv3 frame)
  bld_home2_f2.png (second floor open, lv2 frame) → bld_home3_f2 (lv3 frame); bld_home3_f3 is generated in the lv3 frame.
The lv3 picture is the lv2 one shrunk: x3 = 102 + 0.8·x, y3 = 195 + 0.8·y. Then bld_cut.py home1 home2 home3. Run from game/."""
from PIL import Image
T3 = (0.8, 102, 195)
def to3(src, dst):
    im = Image.open(src).convert('RGBA'); k, ox, oy = T3
    im.transform(im.size, Image.AFFINE, (1 / k, 0, -ox / k, 0, 1 / k, -oy / k), resample=Image.BICUBIC).save(dst)
raw = Image.open('art/gen/bld_home1_in_raw.png').convert('RGBA')
raw.save('art/gen/bld_home1_in.png'); raw.save('art/gen/bld_home2_in.png')
to3('art/gen/bld_home1_in_raw.png', 'art/gen/bld_home3_in.png')
to3('art/gen/bld_home2_f2.png', 'art/gen/bld_home3_f2.png')
print('ok')
