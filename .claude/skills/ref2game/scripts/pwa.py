#!/usr/bin/env python3
"""pwa.py — home-screen icons for the PWA (Willy's edition). Run from the project root.

    python3 pwa.py [--src art/gen/app_icon.png] [--out live/icons]

Writes icon-180 (Apple touch), icon-192, icon-512 and icon-512-maskable (art inside the 80% safe zone on the
background colour). Without a source image (or before it is generated) it draws a placeholder: a dark green tile with a W.
Generate the real one with gen.py as `app_icon` (square, opaque, the hero + pet face, no text), then re-run.
"""
import argparse, os
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser(); ap.add_argument('--src', default='art/gen/app_icon.png'); ap.add_argument('--out', default='live/icons')
ap.add_argument('--bg', default='#1b1f17'); a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
if os.path.exists(a.src):
    im = Image.open(a.src).convert('RGBA'); s = min(im.size); im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2))
else:
    im = Image.new('RGBA', (512, 512), a.bg); d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 40, 472, 472), 90, fill='#3d5a2a', outline='#c8e06a', width=14)
    try: f = ImageFont.truetype('DejaVuSans-Bold.ttf', 300)
    except OSError: f = ImageFont.load_default()
    d.text((256, 270), 'W', fill='#f2e6c0', font=f, anchor='mm')
def flat(img, n):
    bg = Image.new('RGBA', img.size, a.bg); bg.alpha_composite(img); return bg.convert('RGB').resize((n, n), Image.LANCZOS)
for n in (180, 192, 512): flat(im, n).save(os.path.join(a.out, f'icon-{n}.png'))
m = Image.new('RGBA', (512, 512), a.bg); m.alpha_composite(im.resize((410, 410), Image.LANCZOS), (51, 51))
m.convert('RGB').save(os.path.join(a.out, 'icon-512-maskable.png'))
print('icons ->', a.out, '(placeholder)' if not os.path.exists(a.src) else '')
