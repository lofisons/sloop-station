# SPDX-License-Identifier: MIT
"""An app's icons, cut from its prints: what Windows, macOS, Linux, a page and Android ask for.

    python3 pack.py ART OUT [--png=16,32,...] [--favicon=FILE] [--android=RES]

ART is the icon's PNG of 1024 (app.png), beside its app-small.png and, for Android, its app-front.png
and app-mono.png. It writes OUT/icon.png (1024), icon.ico and icon.icns. Needs Pillow.
"""
import sys
from pathlib import Path
from PIL import Image

LAUNCHER = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def pack(art, out, png=(), favicon=None, android=None):
    art, out = Path(art), Path(out)
    kind = lambda k: Image.open(art.with_name(f"{art.stem}{k}.png")).convert("RGBA")
    full, small = kind(""), kind("-small")
    at = lambda n: (small if n <= 32 else full).resize((n, n), Image.LANCZOS)
    ico = lambda file, sizes: at(sizes[-1]).save(file, sizes=[(s, s) for s in sizes], append_images=[at(s) for s in sizes[:-1]])
    out.mkdir(parents=True, exist_ok=True)
    full.save(out / "icon.png")
    ico(out / "icon.ico", (16, 20, 24, 32, 40, 48, 64, 128, 256))

    # macOS leaves air round an icon
    def mac(n):
        inner = round(n * 0.86)
        sheet = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        sheet.paste(at(inner), ((n - inner) // 2, (n - inner) // 2))
        return sheet
    mac(1024).save(out / "icon.icns", append_images=[mac(s) for s in (16, 32, 64, 128, 256, 512)])
    for n in png:
        at(n).save(out / f"{n}x{n}.png")
    if favicon:
        ico(favicon, (16, 32, 48))
    if android:
        for name, n in LAUNCHER.items():
            d = Path(android) / f"mipmap-{name}"
            for file in ("ic_launcher", "ic_launcher_round"):
                at(n).save(d / f"{file}.png")
            for file, k in (("foreground", "-front"), ("monochrome", "-mono")):
                kind(k).resize((n * 108 // 48,) * 2, Image.LANCZOS).save(d / f"ic_launcher_{file}.png")


if __name__ == "__main__":
    plain = [a for a in sys.argv[1:] if not a.startswith("--")]
    named = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--"))
    pack(*plain, png=[int(n) for n in named.get("png", "").split(",") if n], favicon=named.get("favicon"), android=named.get("android"))
