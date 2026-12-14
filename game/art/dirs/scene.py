# "Like in the game" mock for the 8-direction pilot: zombies walk at Willy from all sides, each picks the sprite of its
# heading (angle snapped to 45 degrees; screen y is squashed by the camera, so the heading uses dy / 0.75).
import math, sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
G = Image.open('art/gen/ground_tex.png').convert('RGB')
W, H = 1600, 1000
bg = Image.new('RGB', (W, H))
for y in range(0, H, G.height):
    for x in range(0, W, G.width): bg.paste(G, (x, y))
bg = bg.convert('RGBA')
NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
def dir8(dx, dy):
    a = math.degrees(math.atan2(dy / 0.75, dx)) % 360
    return NAMES[round(a / 45) % 8]
hx, hy = 800, 560
things = [(hx, hy, 'willy', dir8(1, -0.8), 230)]
for ang in [10, 60, 115, 160, 205, 250, 295, 335]:
    a = math.radians(ang)
    x, y = hx + math.cos(a) * 520, hy + math.sin(a) * 330
    things.append((x, y, 'z_farmer', dir8(hx - x, hy - y), 230))
sh = Image.new('RGBA', bg.size, 0); d = ImageDraw.Draw(sh)
for x, y, *_ in things: d.ellipse((x - 50, y - 12, x + 50, y + 14), fill=(0, 0, 0, 95))
bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5)))
for x, y, n, k, h in sorted(things, key=lambda t: t[1]):
    sp = Image.open(f'art/dirs/{n}_{k}.png')
    sp = sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS)
    bg.alpha_composite(sp, (round(x - sp.width / 2), round(y - h + 6)))
bg.convert('RGB').save(out, quality=90)
