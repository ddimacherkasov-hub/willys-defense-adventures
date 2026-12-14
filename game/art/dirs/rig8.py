# Willy paper doll (willy.md §13uh): from the cut layers (art/dirs/w8_<view>.json) and the hand-set proportions
# (art/dirs/w8_rig.json) work out the rest pose of each view -> live/rig8.js (window.RIG8) + a preview next to the turnaround.
# python3 art/dirs/rig8.py [preview.png]
import json, sys
from PIL import Image, ImageDraw
P = json.load(open('art/dirs/w8_rig.json')); H = P['H']; OUT = {'H': H, 'views': {}}
def fr(J, p, f): b = J[p]['bbox']; return [b[0] + f[0] * (b[2] - b[0]), b[1] + f[1] * (b[3] - b[1])]
prev = []
for v, C in P['views'].items():
    J = json.load(open(f'art/dirs/w8_{v}.json')); R = {}
    sc = {p: C[p]['h'] / (J[p]['bbox'][3] - J[p]['bbox'][1]) for p in ['head', 'torso', 'arm', 'hand', 'leg', 'foot', 'pack']}
    sc['cap'] = C['cap']['w'] / (J['cap']['bbox'][2] - J['cap']['bbox'][0])
    # part placement: each part = (asset, scale, pivot in part px, position of the pivot in rig units at rest)
    foot_top = H - C['foot']['h']; ank = foot_top + 0.25 * C['foot']['h']   # the ankle: a little into the sock
    hip_y = ank - C['leg']['h'] * 0.97
    th = C['torso']; tb = J['torso']['bbox']; s = sc['torso']
    hips = [fr(J, 'torso', h) for h in th['hip']]; cx = 0   # place the torso so its hip points sit at hip_y around x = 0
    hmx = (hips[0][0] + hips[1][0]) / 2; T = lambda q: [(q[0] - hmx) * s, hip_y + (q[1] - hips[0][1]) * s]
    neck = T(fr(J, 'torso', th['neck'])); sh = [T(fr(J, 'torso', q)) for q in th['sh']]; hp = [T(q) for q in hips]
    R['torso'] = {'piv': fr(J, 'torso', [0.5, th['hip'][0][1]]), 's': s, 'at': T(fr(J, 'torso', [0.5, th['hip'][0][1]]))}
    hb = J['head']['bbox']; R['head'] = {'piv': fr(J, 'head', C['head']['neck']), 's': sc['head'], 'at': neck}
    headTop = [neck[0] + (fr(J, 'head', [0.5, 0])[0] - R['head']['piv'][0]) * sc['head'], neck[1] - (R['head']['piv'][1] - hb[1]) * sc['head']]
    capAt = [neck[0] + (fr(J, 'head', C['cap']['at'])[0] - R['head']['piv'][0]) * sc['head'], neck[1] + (fr(J, 'head', C['cap']['at'])[1] - R['head']['piv'][1]) * sc['head']]
    R['cap'] = {'piv': fr(J, 'cap', C['cap']['piv']), 's': sc['cap'], 'at': capAt}
    R['pack'] = {'piv': fr(J, 'pack', [0.5, 0.5]), 's': sc['pack'], 'at': T(fr(J, 'torso', C['pack']['at'])), 'z': C['pack']['z']}
    import math
    def ends(p, s0, inset):   # a limb's root (top middle) and tip (bottom middle) as drawn: its length and its rest angle (0 = straight down)
        t, b = J[p]['top'], J[p]['bot']; t = [t[0], t[1] + inset * (b[1] - t[1])]; b = [b[0], b[1] - inset * (b[1] - t[1])]
        return t, math.hypot(b[0] - t[0], b[1] - t[1]) * s0, math.atan2(-(b[0] - t[0]), b[1] - t[1])
    at0, al, aa = ends('arm', sc['arm'], 0.04); lt0, ll, la = ends('leg', sc['leg'], 0.02)
    for i, side in enumerate('LR'):
        R['arm' + side] = {'piv': at0, 's': sc['arm'], 'at': sh[i], 'len': al, 'a0': aa}
        R['hand' + side] = {'piv': fr(J, 'hand', [0.5, 0.06]), 's': sc['hand']}
        R['leg' + side] = {'piv': lt0, 's': sc['leg'], 'at': hp[i], 'len': ll, 'a0': la}
        R['foot' + side] = {'piv': fr(J, 'foot', [0.5, 0.25]), 's': sc['foot']}
    for k in R: R[k]['img'] = 'w8_%s_%s' % (v, k.rstrip('LR') if k[-1] in 'LR' and k[:-1] in ('arm', 'hand', 'leg', 'foot') else k)
    R['mir'] = C.get('mir', {}); R['near'] = C.get('near', 'both'); R['armA'] = C.get('armA', 0); OUT['views'][v] = R
    # preview: rest pose drawn in rig units ×2 next to the turnaround figure
    K = 2; W0 = 200; cv = Image.new('RGBA', (W0 * K * 2, H * K + 20), (225, 225, 220, 255))
    def put(k, at, mir=False, dark=False, ang=0.0):
        r = R[k]; im = Image.open('art/gen/' + r['img'] + '.png'); s2 = r['s'] * K
        im = im.resize((max(1, round(im.width * s2)), max(1, round(im.height * s2))), Image.LANCZOS)
        px, py = r['piv'][0] * s2, r['piv'][1] * s2
        if mir: im = im.transpose(Image.FLIP_LEFT_RIGHT); px = im.width - px
        if abs(ang) > 1e-4:   # rotate about the pivot: pad so the pivot is the centre, rotate, then the pivot stays in the middle
            import math
            Wd = int(2 * max(px, im.width - px, py, im.height - py)) + 2; pad = Image.new('RGBA', (Wd, Wd), 0); pad.alpha_composite(im, (round(Wd / 2 - px), round(Wd / 2 - py)))
            im = pad.rotate(-math.degrees(ang), resample=Image.BICUBIC); px = py = Wd / 2
        if dark: im = Image.blend(im, Image.new('RGBA', im.size, (40, 40, 60, 0)), 0.0)
        cv.alpha_composite(im, (round(W0 * K / 2 + at[0] * K - px), round(at[1] * K - py)))
    import math
    MI = C.get('mir', {}); AA = C.get('armA', 0)
    # every limb is turned so that at rest it hangs straight down (its drawn slant a0 undone); g = the pose angle
    def tip(r, g): return [r['at'][0] - math.sin(g) * r['len'], r['at'][1] + math.cos(g) * r['len']]
    def limb(side):
        r = R['arm' + side]; m = MI.get('arm') == side; g = AA if side == 'L' else -AA; a0 = -r['a0'] if m else r['a0']
        put('arm' + side, r['at'], m, ang=g - a0); put('hand' + side, tip(r, g), m, ang=g)
    def leg(side):
        r = R['leg' + side]; m = MI.get('foot') == side; a0 = -r['a0'] if m else r['a0']; put('leg' + side, r['at'], m, ang=-a0); put('foot' + side, tip(r, 0), m)
    NR = C.get('near', 'both'); far = None if NR == 'both' else ('R' if NR == 'L' else 'L')
    if R['pack']['z'] == 'back': put('pack', R['pack']['at'])
    if far: leg(far); leg(NR); limb(far); put('torso', R['torso']['at']); limb(NR)
    else: leg('L'); leg('R'); put('torso', R['torso']['at']); limb('L'); limb('R')
    if R['pack']['z'] == 'front': put('pack', R['pack']['at'])
    put('head', R['head']['at']); put('cap', R['cap']['at'])
    ref = Image.open(f'art/dirs/willy_{v}.png'); ref = ref.resize((round(ref.width * H * K / ref.height), H * K)); cv.alpha_composite(ref, (W0 * K + (W0 * K - ref.width) // 2, 0))
    prev.append(cv)
open('live/rig8.js', 'w').write('// live/rig8.js — Willy paper doll rest poses per view (willy.md §13uh), written by art/dirs/rig8.py\nwindow.RIG8 = ' + json.dumps(OUT, default=float) + ';\n')
if len(sys.argv) > 1:
    W = sum(p.width for p in prev); c = Image.new('RGB', (W, prev[0].height), (255, 255, 255)); x = 0
    for p in prev: c.paste(p, (x, 0)); x += p.width
    c.save(sys.argv[1])
