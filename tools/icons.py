#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""SLOOP Station's icons, all from one painting (packaging/icon/source.png, a sloop, a one-masted sailboat, on white).

The boat is lifted off its white (a flood from the edges, so the white inside the painting stays), then set
with air around it:
  - desktop (Linux, Windows, the web app): a squircle (a superellipse, n = 5) of white, the body 824 of 1024 as on
    macOS' grid, the boat inside it at most 80 % of the body across (a tenth of air on each side);
  - Android: a circle. The adaptive icon's foreground keeps every painted pixel inside a circle of 30 dp of the 108 dp
    canvas (the safe zone is 33 dp: 3 dp of air before any mask cuts), on a white background; the legacy icons are
    white circles; the monochrome one is the boat's silhouette, for themed icons; the splash is the round icon on
    white.

Usage: python3 tools/icons.py        (needs Pillow; writes assets/, packaging/icon.ico and android/.../res)
"""
from pathlib import Path
from collections import deque
import base64, io, math

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
WHITE = (255, 255, 255, 255)


def lift(src: Image.Image) -> Image.Image:
    """The painting without its white: what the edges' near-white reaches is background, feathered by a pixel."""
    rgb = src.convert('RGB')
    w, h = rgb.size
    px = rgb.load()
    near_white = lambda p: min(p) >= 236 and max(p) - min(p) <= 14
    bg = bytearray(w * h)
    todo = deque((x, y) for x in range(w) for y in (0, h - 1))
    todo.extend((x, y) for y in range(h) for x in (0, w - 1))
    while todo:
        x, y = todo.pop()
        i = y * w + x
        if bg[i] or not near_white(px[x, y]):
            continue
        bg[i] = 1
        if x > 0: todo.append((x - 1, y))
        if x < w - 1: todo.append((x + 1, y))
        if y > 0: todo.append((x, y - 1))
        if y < h - 1: todo.append((x, y + 1))
    mask = Image.frombytes('L', (w, h), bytes(0 if b else 255 for b in bg))
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = rgb.convert('RGBA')
    out.putalpha(mask)
    return out.crop(mask.getbbox())


def reach(art: Image.Image) -> float:
    """How far the farthest painted pixel is from the art's centre, in its pixels."""
    a = art.getchannel('A').point(lambda v: 255 if v > 24 else 0)
    w, h = art.size
    cx, cy = w / 2, h / 2
    small = a.resize((max(1, w // 4), max(1, h // 4)), Image.NEAREST)
    sp = small.load()
    best = 0
    for y in range(small.size[1]):
        for x in range(small.size[0]):
            if sp[x, y]:
                best = max(best, math.hypot((x + 0.5) * 4 - cx, (y + 0.5) * 4 - cy))
    return best


def squircle_mask(size: int, body: int, n: float = 5.0, ss: int = 4) -> Image.Image:
    big = size * ss
    r = body * ss / 2
    c = big / 2
    pts = []
    for k in range(720):
        t = 2 * math.pi * k / 720
        ct, st = math.cos(t), math.sin(t)
        pts.append((c + r * math.copysign(abs(ct) ** (2 / n), ct), c + r * math.copysign(abs(st) ** (2 / n), st)))
    m = Image.new('L', (big, big), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m.resize((size, size), Image.LANCZOS)


def circle_mask(size: int, diameter: float, ss: int = 4) -> Image.Image:
    big = size * ss
    r = diameter * ss / 2
    m = Image.new('L', (big, big), 0)
    ImageDraw.Draw(m).ellipse((big / 2 - r, big / 2 - r, big / 2 + r, big / 2 + r), fill=255)
    return m.resize((size, size), Image.LANCZOS)


def place(canvas: Image.Image, art: Image.Image, scale: float) -> Image.Image:
    a = art.resize((max(1, round(art.width * scale)), max(1, round(art.height * scale))), Image.LANCZOS)
    canvas.alpha_composite(a, ((canvas.width - a.width) // 2, (canvas.height - a.height) // 2))
    return canvas


def desktop(art: Image.Image, size: int = 1024) -> Image.Image:
    """The squircle: white body with a hairline and a soft shadow (it sits on any desktop), the boat in it."""
    body = size * 824 / 1024
    shape = squircle_mask(size, body)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    shadow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    shadow.putalpha(shape.point(lambda v: v * 0.28).filter(ImageFilter.GaussianBlur(size * 0.012)))
    out.alpha_composite(shadow, (0, round(size * 0.008)))
    face = Image.new('RGBA', (size, size), WHITE)
    place(face, art, body * 0.80 / max(art.size))
    face.putalpha(shape)
    out.alpha_composite(face)
    edge = ImageChops.subtract(shape, shape.filter(ImageFilter.MinFilter(3)))
    line = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    line.putalpha(edge.point(lambda v: v * 0.10))
    out.alpha_composite(line)
    return out


def android_foreground(art: Image.Image, px: int) -> Image.Image:
    """108 dp across; every painted pixel within 30 dp of the centre."""
    out = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    return place(out, art, (px * 30 / 108) / reach(art))


def android_round(art: Image.Image, px: int) -> Image.Image:
    """A legacy launcher icon: a white circle (the 48 dp grid's 44 dp), the boat with the same air."""
    d = px * 44 / 48
    face = Image.new('RGBA', (px, px), WHITE)
    place(face, art, (d / 2 * 0.80) / reach(art))
    face.putalpha(circle_mask(px, d))
    return face


def main():
    src = Image.open(ROOT / 'packaging' / 'icon' / 'source.png')
    art = lift(src)
    art.save(ROOT / 'packaging' / 'icon' / 'art.png', optimize=True)

    # desktop and the web app
    big = desktop(art, 1024)
    big.save(ROOT / 'packaging' / 'icon' / 'icon-1024.png', optimize=True)
    for s in (192, 512):
        big.resize((s, s), Image.LANCZOS).save(ROOT / 'assets' / f'icon-{s}.png', optimize=True)
    big.resize((256, 256), Image.LANCZOS).save(ROOT / 'packaging' / 'icon.ico',
                                               sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    buf = io.BytesIO()
    big.resize((256, 256), Image.LANCZOS).save(buf, 'PNG', optimize=True)
    (ROOT / 'assets' / 'icon.svg').write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 256 256" width="256" height="256">'
        '<title>SLOOP Station</title><image width="256" height="256" href="data:image/png;base64,'
        + base64.b64encode(buf.getvalue()).decode() + '"/></svg>\n')
    # the web app's maskable icon: full bleed white, the boat inside the 40 % radius every mask keeps
    mask = Image.new('RGBA', (512, 512), WHITE)
    place(mask, art, (512 * 0.36) / reach(art)).save(ROOT / 'assets' / 'icon-maskable-512.png', optimize=True)

    # Android
    for dpi, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
        d = RES / f'mipmap-{dpi}'
        fg = android_foreground(art, round(108 * k))
        fg.save(d / 'ic_launcher_foreground.png', optimize=True)
        mono = Image.new('RGBA', fg.size, WHITE)
        mono.putalpha(fg.getchannel('A'))
        mono.save(d / 'ic_launcher_monochrome.png', optimize=True)
        rnd = android_round(art, round(48 * k))
        rnd.save(d / 'ic_launcher_round.png', optimize=True)
        rnd.save(d / 'ic_launcher.png', optimize=True)
    # the splash: the round icon on white, a fifth of the short side
    for p in RES.glob('drawable*/splash.png'):
        w, h = Image.open(p).size
        s = Image.new('RGBA', (w, h), WHITE)
        icon = android_round(art, round(min(w, h) * 0.30))
        s.alpha_composite(icon, ((w - icon.width) // 2, (h - icon.height) // 2))
        s.convert('RGB').save(p, optimize=True)
    print('icons written')


if __name__ == '__main__':
    main()
