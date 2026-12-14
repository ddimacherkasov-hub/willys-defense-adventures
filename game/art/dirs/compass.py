# Contact sheet for the 8-direction pilot: each character on the grass in a ring, facing outwards (willy.md: 8 directions).
import math, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
out = sys.argv[1]
G = Image.open('art/gen/ground_tex.png').convert('RGB')
W, H = 1800, 1060
bg = Image.new('RGB', (W, H))
for y in range(0, H, G.height):
    for x in range(0, W, G.width): bg.paste(G, (x, y))
bg = bg.convert('RGBA')
d = ImageDraw.Draw(bg)
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
except Exception: F = ImageFont.load_default()
DIRS = {'n': -90, 'ne': -45, 'e': 0, 'se': 45, 's': 90, 'sw': 135, 'w': 180, 'nw': -135}
def ring(name, cx, cy, title):
    d.text((cx, 40), title, font=F, fill='white', anchor='mm', stroke_width=4, stroke_fill='black')
    rx, ry = 330, 300
    d.ellipse((cx - rx * 0.55, cy - ry * 0.45, cx + rx * 0.55, cy + ry * 0.45), outline=(255, 255, 255, 90), width=3)
    items = []
    for k, ang in DIRS.items():
        a = math.radians(ang)
        x, y = cx + math.cos(a) * rx, cy + math.sin(a) * ry
        items.append((y, k, x))
    for y, k, x in sorted(items):
        sp = Image.open(f'art/dirs/{name}_{k}.png')
        h = 200; sp = sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS)
        sh = Image.new('RGBA', bg.size, 0); ImageDraw.Draw(sh).ellipse((x - 55, y + 40, x + 55, y + 64), fill=(0, 0, 0, 90))
        bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5)))
        bg.alpha_composite(sp, (round(x - sp.width / 2), round(y + 52 - h)))
        d.text((x, y + 76), k.upper(), font=F, fill='white', anchor='mm', stroke_width=4, stroke_fill='black')
ring('willy', 450, 560, 'WILLY - 8 directions')
ring('z_farmer', 1350, 560, 'FARMER ZOMBIE - 8 directions')
bg.convert('RGB').save(out, quality=90)
