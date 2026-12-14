#!/usr/bin/env python3
"""Walk-in buildings (willy.md §13p): derive the extra sprites of a building from its generated pictures.
  art/gen/bld_<id>.png         outside view (source)  → bld_<id>_door.png (door leaf), bld_<id>_doorway.png (dark opening)
  art/gen/bld_<id>_in_raw.png  empty cutaway (source) → bld_<id>_in.png (fitted onto the outside view) and bld_<id>_rim.png
The generator draws cutaways after one template, so a cutaway's ground corners L, F, R (cut) differ from the outside view's
(ext): the cutaway is mapped onto the outside view by the affine map cut(L, F, R) → ext(L, F, R). Without cut/raw (the house)
bld_<id>_in.png is the source itself and needs no fitting. All outputs keep the 1024 px canvas of the outside view.
Numbers must match BLD_ART in live/sim.js (ext corners, B mapped, door t). Run from game/: python3 tools/bld_cut.py [id ...]"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TEMPLATE = dict(L=(84, 607), F=(615, 876), R=(942, 607), B=(490, 350), door=(0.62, 0.83), rim=(112, 132, 150, 152, 112))
BLD = {
  # ext: outside-view ground corners; cut: cutaway corners (+ back corner B), door t0..t1 along L→F and rim heights at
  # L, d0, d1, F, R in cutaway px; leaf: the door leaf in the outside view (TL, TR, BR, BL); hinge: 'L' or 'R'
  'house':      dict(ext=dict(L=(100, 605), F=(615, 875), R=(945, 610)), cut=None, B=(485, 352), door=(0.63, 0.825), rim=(112, 132, 150, 152, 112),
                     leaf=((420, 566), (509, 599), (509, 791), (420, 758)), hinge='R'),
  'coop':       dict(ext=dict(L=(130, 663), F=(616, 876), R=(917, 693)), cut=TEMPLATE, leaf=((400, 547), (523, 587), (523, 820), (400, 787)), hinge='L'),
  'toolshed':   dict(ext=dict(L=(130, 663), F=(616, 876), R=(917, 693)), cut=TEMPLATE, leaf=((400, 547), (523, 587), (523, 820), (400, 787)), hinge='L'),
  'garage':     dict(ext=dict(L=(120, 656), F=(617, 876), R=(920, 693)), cut=TEMPLATE, leaf=((420, 607), (513, 640), (513, 833), (420, 796)), hinge='R'),
  'greenhouse': dict(ext=dict(L=(129, 707), F=(587, 927), R=(920, 720)), cut=dict(L=(91, 653), F=(593, 933), R=(920, 656), B=(493, 440), door=(0.38, 0.63), rim=(95, 110, 125, 130, 95)),
                     leaf=((300, 571), (397, 607), (397, 813), (300, 780)), hinge='R'),
  'cellar':     dict(ext=dict(L=(120, 700), F=(547, 880), R=(920, 667)), cut=dict(L=(120, 693), F=(600, 873), R=(920, 627), B=(520, 460), door=(0.42, 0.61), rim=(95, 95, 100, 110, 95)),
                     leaf=((253, 447), (400, 513), (400, 787), (253, 727)), hinge='L'),
  'workshop2':  dict(ext=dict(L=(140, 735), F=(530, 942), R=(900, 738)), cut=dict(L=(100, 610), F=(615, 875), R=(935, 610), B=(485, 350), door=(0.6, 0.81), rim=(95, 116, 140, 135, 95)),
                     leaf=((375, 645), (458, 683), (458, 910), (375, 852)), hinge='R', upright=1),
  'hospital2':  dict(ext=dict(L=(130, 682), F=(560, 897), R=(920, 662)), cut=dict(L=(100, 605), F=(610, 872), R=(935, 605), B=(490, 352), door=(0.38, 0.6), rim=(95, 120, 115, 132, 90)),
                     leaf=((292, 515), (405, 565), (405, 780), (292, 730)), hinge='R', upright=1),
  'trailer':    dict(ext=dict(L=(140, 693), F=(653, 853), R=(913, 627)), cut=dict(L=(140, 693), F=(653, 853), R=(913, 627), B=(460, 400), door=(0.55, 0.74), rim=(170, 170, 170, 210, 200)),
                     leaf=((416, 520), (513, 547), (513, 800), (416, 767)), hinge='R'),
  'home1':      dict(ext=dict(L=(175, 620), F=(625, 870), R=(915, 705)), cut=None, B=(465, 455), door=(0.4, 0.55), rim=(105, 100, 105, 150, 120),
                     leaf=((355, 565), (420, 598), (420, 727), (355, 692)), hinge='L'),
  'home2':      dict(ext=dict(L=(175, 620), F=(625, 870), R=(915, 705)), cut=None, B=(465, 455), door=(0.4, 0.55), rim=(105, 100, 105, 150, 120),
                     leaf=((355, 565), (420, 598), (420, 727), (355, 692)), hinge='L'),
  'home3':      dict(ext=dict(L=(242, 691), F=(602, 891), R=(834, 759)), cut=None, B=(474, 559), door=(0.4, 0.55), rim=(84, 80, 84, 120, 96),
                     leaf=((386, 647), (438, 673), (438, 777), (386, 749)), hinge='L'),
  # turned views of Willy's home (willy.md 13yb): 45 = front view (cutaway already fitted), 135 = gable end towards the camera,
  # the door wall (L→F) is the long right wall seen edge-on, so no door leaf; 90 / 315 are mirrors drawn in code
  'home1_r45':  dict(ext=dict(L=(190, 850), F=(850, 850), R=(775, 485)), cut=None, B=(255, 485), door=(0.4, 0.56), rim=(95, 95, 95, 95, 0),
                     leaf=((462, 748), (552, 748), (552, 848), (462, 848)), hinge='L'),
  'home1_r135': dict(ext=dict(L=(558, 450), F=(578, 880), R=(275, 880)), cut=dict(L=(665, 400), F=(690, 940), R=(310, 940), B=(355, 400), door=(0.45, 0.6), rim=(0, 0, 10, 160, 160)),
                     leaf=None, hinge='R'),
}

def lerp(p, q, u): return (p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u)

def affine(src, dst):
    """2x3 matrix M with M·(x, y, 1) = dst for the three src points."""
    A = np.array([[x, y, 1] for x, y in src], float); return np.linalg.solve(A, np.array(dst, float)).T   # rows: x', y'

def upright(src, dst):
    """like affine(), but walls stay vertical: x' = a·x + b (least squares), y' = c·x + d·y + e (exact)"""
    X = np.array([[x, 1] for x, y in src], float); ax = np.linalg.lstsq(X, np.array([p[0] for p in dst], float), rcond=None)[0]
    Y = np.array([[x, y, 1] for x, y in src], float); ay = np.linalg.solve(Y, np.array([p[1] for p in dst], float))
    return np.array([[ax[0], 0, ax[1]], [ay[0], ay[1], ay[2]]])

def fitm(b, src, dst): return upright(src, dst) if b.get('upright') else affine(src, dst)

def geo(bid):
    """Everything in outside-view px: L, F, R, B, door t (what sim.js needs)."""
    b = BLD[bid]; c = b['cut']; E = b['ext']
    if not c: return dict(L=E['L'], F=E['F'], R=E['R'], B=b['B'], door=b['door'])
    M = fitm(b, [c['L'], c['F'], c['R']], [E['L'], E['F'], E['R']]); B = M @ np.array([*c['B'], 1])
    if b.get('upright'): E = {k: tuple(int(round(v)) for v in M @ np.array([*c[k], 1])) for k in ('L', 'F', 'R')}   # where the fitted cutaway's corners land
    return dict(L=E['L'], F=E['F'], R=E['R'], B=(round(B[0]), round(B[1])), door=c['door'])

def cut(bid):
    b = BLD[bid]; c = b['cut'] or dict(L=b['ext']['L'], F=b['ext']['F'], R=b['ext']['R'], door=b['door'], rim=b['rim'])
    src = f'art/gen/bld_{bid}_in_raw.png' if b['cut'] else f'art/gen/bld_{bid}_in.png'
    room = Image.open(src).convert('RGBA')
    L, F, R = c['L'], c['F'], c['R']; d0, d1 = lerp(L, F, c['door'][0]), lerp(L, F, c['door'][1])
    hL, h0, h1, hF, hR = c['rim']; dn = 24   # the rim reaches a little below the ground line (its bottom outline)
    up = lambda p, h: (p[0], p[1] - h); down = lambda p: (p[0], p[1] + dn)
    m = Image.new('L', room.size, 0); d = ImageDraw.Draw(m)
    d.polygon([down(L), down(d0), up(d0, h0), up(L, hL)], fill=255)                       # front-left wall, left of the door
    d.polygon([down(d1), down(F), down(R), up(R, hR), up(F, hF), up(d1, h1)], fill=255)  # door post → front corner → right wall
    m = m.filter(ImageFilter.GaussianBlur(1))
    rim = Image.new('RGBA', room.size, (0, 0, 0, 0)); rim.paste(room, (0, 0), m)
    if b['cut']:   # fit the cutaway (and its rim) onto the outside view
        E = b['ext']; Mi = fitm(b, [E['L'], E['F'], E['R']], [L, F, R]) if not b.get('upright') else np.linalg.inv(np.vstack([upright([L, F, R], [E['L'], E['F'], E['R']]), [0, 0, 1]]))[:2]   # output px → cutaway px (PIL wants the inverse map)
        fit = lambda im: im.transform(im.size, Image.AFFINE, tuple(Mi.flatten()), resample=Image.BICUBIC)
        fit(room).save(f'art/gen/bld_{bid}_in.png'); rim = fit(rim)
    rim.save(f'art/gen/bld_{bid}_rim.png')
    if not b['leaf']: print(bid, geo(bid)); return
    out = Image.open(f'art/gen/bld_{bid}.png').convert('RGBA')
    lm = Image.new('L', out.size, 0); ImageDraw.Draw(lm).polygon(b['leaf'], fill=255)
    leaf = Image.new('RGBA', out.size, (0, 0, 0, 0)); leaf.paste(out, (0, 0), lm); leaf.save(f'art/gen/bld_{bid}_door.png')
    xs = [p[0] for p in b['leaf']]; ys = [p[1] for p in b['leaf']]; y0, y1 = min(ys), max(ys)
    way = Image.new('RGBA', out.size, (0, 0, 0, 0)); px = way.load(); lpx = lm.load()
    for y in range(int(y0), int(y1) + 1):   # the opening behind the leaf: dark inside, a little lighter towards the floor
        q = (y - y0) / max(1, y1 - y0); col = (int(38 + 40 * q), int(26 + 26 * q), int(20 + 14 * q))
        for x in range(int(min(xs)), int(max(xs)) + 1):
            if lpx[x, y]: px[x, y] = col + (255,)
    way.save(f'art/gen/bld_{bid}_doorway.png')
    print(bid, geo(bid))

for bid in (sys.argv[1:] or BLD): cut(bid)
