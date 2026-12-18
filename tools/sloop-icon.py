#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Draw a sloop (one mast: mainsail + jib) in ultramarine on white, the source for tools/icons.py.
from PIL import Image, ImageDraw
import sys
S = 2048
im = Image.new('RGB', (S, S), (255, 255, 255))
d = ImageDraw.Draw(im)
INK = (33, 25, 196)        # lofisons ultramarine #2119c4
VER = (232, 74, 39)        # a vermilion pennant
mx = 1060                  # the mast
top, boom = 330, 1360
d.rectangle([mx - 22, top, mx + 22, 1470], fill=INK)                 # mast
d.polygon([(mx - 60, top + 90), (mx - 60, boom), (430, boom)], fill=INK)   # mainsail
d.polygon([(mx + 70, top + 210), (mx + 70, 1300), (1620, 1300)], fill=INK)  # jib
d.polygon([(mx + 22, top), (mx + 230, top + 55), (mx + 22, top + 110)], fill=VER)  # pennant
# the hull
d.polygon([(330, 1480), (1760, 1480), (1560, 1720), (520, 1720)], fill=INK)
im.save(sys.argv[1] if len(sys.argv) > 1 else "packaging/icon/source.png")
