#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""SLOOP Station's icons, cut from the lofisons set (packaging/icon/sloop-station*.png, from lofisons/lofisounds,
silk/assets/icons): round, neutral, the initials "Sl" with their shadow and the name in small katakana.

  - the page and the desktop: the round icon; at 32 px and under, the print with no katakana (-small);
  - the web app's maskable icon and Android's adaptive one: the drawing alone (-front) on the neutral ground;
  - Android's themed icons: the silhouette (-mono); the splash: the round icon on the app's ground.

Usage: python3 tools/icons.py        (needs Pillow; writes assets/, packaging/icon.ico and android/.../res)
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
GROUND = (0x0E, 0x0E, 0x0E, 255)
PLATE = (0x17, 0x17, 0x17, 255)
LAUNCHER = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

art = {k: Image.open(ROOT / 'packaging' / 'icon' / f'sloop-station{k}.png').convert('RGBA') for k in ('', '-small', '-front', '-mono')}


def cut(n: int, kind: str = '') -> Image.Image:
    return art['-small' if not kind and n <= 32 else kind].resize((n, n), Image.LANCZOS)


def main():
    for n in (192, 512):
        cut(n).save(ROOT / 'assets' / f'icon-{n}.png', optimize=True)
    sizes = (16, 24, 32, 48, 64, 128, 256)
    cut(256).save(ROOT / 'packaging' / 'icon.ico', sizes=[(n, n) for n in sizes], append_images=[cut(n) for n in sizes[:-1]])
    # the drawing keeps to the middle two thirds: a mask cuts at 80 %
    mask = Image.new('RGBA', (512, 512), PLATE)
    big = cut(614, '-front')
    mask.alpha_composite(big.crop((51, 51, 563, 563)))
    mask.save(ROOT / 'assets' / 'icon-maskable-512.png', optimize=True)
    for name, n in LAUNCHER.items():
        d = RES / f'mipmap-{name}'
        for file in ('ic_launcher', 'ic_launcher_round'):
            cut(n).save(d / f'{file}.png', optimize=True)
        for file, kind in (('foreground', '-front'), ('monochrome', '-mono')):
            cut(n * 108 // 48, kind).save(d / f'ic_launcher_{file}.png', optimize=True)
    for p in RES.glob('drawable*/splash.png'):
        w, h = Image.open(p).size
        s = Image.new('RGBA', (w, h), GROUND)
        icon = cut(round(min(w, h) * 0.30))
        s.alpha_composite(icon, ((w - icon.width) // 2, (h - icon.height) // 2))
        s.convert('RGB').save(p, optimize=True)
    print('icons written')


if __name__ == '__main__':
    main()
