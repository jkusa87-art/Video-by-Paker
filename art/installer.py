#!/usr/bin/env python3
"""Grafiki instalatora (welcome.bmp, welcome-1..4.bmp, header.bmp, icon.ico) z klatek ikony."""
import subprocess, sys, os
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'desktop', 'installer')
frames = os.path.join(here, 'frames'); os.makedirs(frames, exist_ok=True)
subprocess.run([sys.executable, os.path.join(here, 'icon.py'), frames], check=True)
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def bg():
    im = Image.new('RGB', (328, 628)); d = ImageDraw.Draw(im)
    for y in range(628):
        t = y / 627; d.line([(0, y), (328, y)], fill=(int(0x1a + (0x0b - 0x1a) * t), int(0x22 + (0x10 - 0x22) * t), int(0x36 + (0x1c - 0x36) * t)))
    return im
def page(icon):
    im = bg(); ic = icon.resize((280, 280), Image.LANCZOS)
    im.paste(ic, (24, 60), ic); d = ImageDraw.Draw(im)
    def c(t, y, f, fill=(255, 255, 255)):
        w = d.textlength(t, font=f); d.text(((328 - w) / 2, y), t, font=f, fill=fill)
    c('Wideo', 380, ImageFont.truetype(FB, 34)); c('by Paker', 440, ImageFont.truetype(F, 22))
    d.line([(124, 500), (204, 500)], fill=(255, 122, 26), width=2)
    c('YouTube w oknie Paker', 530, ImageFont.truetype(F, 17), (220, 228, 240))
    return im
src = [Image.open(os.path.join(frames, 'f%02d.png' % i)).convert('RGBA').resize((512, 512)) for i in (0, 4, 8, 12)]
big = Image.open(os.path.join(frames, 'icon-512.png')).convert('RGBA')
page(big).save(os.path.join(out, 'welcome.bmp'))
for i, f in enumerate(src): page(f).save(os.path.join(out, 'welcome-%d.bmp' % (i + 1)))
h = Image.new('RGB', (300, 114), (255, 255, 255)); ic = big.resize((96, 96), Image.LANCZOS); h.paste(ic, (196, 9), ic); h.save(os.path.join(out, 'header.bmp'))
big.save(os.path.join(out, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('ok')
