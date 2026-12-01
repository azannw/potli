"""Generate Hisaab's legacy launcher icons (Android 7.x) and a 512 px icon.

Android 8+ uses the vector adaptive icon in res/drawable/ic_launcher_foreground.xml.
The mark is the potli (a tied money pouch) on a 24-unit grid, the same drawing as
that vector and as the Potli component in src/ui.tsx. Every PNG is drawn at 4x and
downsampled with LANCZOS.

Run from anywhere:
    python -I tools/make_icons.py
"""

import re
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"

BG = "#ECECEE"  # a light tile: it stands out on a dark wallpaper
FG = "#111215"
SUPERSAMPLE = 4
POTLI = [
    "M12 8.6c-4.9 0-8 4.4-8 8.1 0 2.4 1.7 3.8 4.2 3.8h7.6c2.5 0 4.2-1.4 4.2-3.8 0-3.7-3.1-8.1-8-8.1z",
    "M8.7 3.6c1.2.4 2.2 1.2 3.3 2.4 1.1-1.2 2.1-2 3.3-2.4.5 1.4-.1 2.7-1.1 3.5h-4.4c-1-.8-1.6-2.1-1.1-3.5z",
]

LEGACY_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
MARK = 0.62  # the 24-unit grid spans this share of the icon
TOKEN = re.compile(r"[MmLlHhVvCcSsZz]|-?(?:\d+\.?\d*|\.\d+)")
ARGS = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Z": 0}


def polygons(d: str, steps: int = 24) -> list[list[tuple[float, float]]]:
    """Flatten an SVG path (M L H V C S Z, absolute or relative) into closed polygons."""
    tokens = TOKEN.findall(d)
    out: list[list[tuple[float, float]]] = []
    poly: list[tuple[float, float]] = []
    x = y = 0.0
    start = (0.0, 0.0)
    ctrl: tuple[float, float] | None = None
    cmd = ""
    i = 0
    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
            if cmd in "Zz":
                if poly:
                    out.append(poly)
                poly = []
                x, y = start
                ctrl = None
                continue
        n = ARGS[cmd.upper()]
        a = [float(v) for v in tokens[i : i + n]]
        i += n
        rel = cmd.islower()
        up = cmd.upper()
        if up == "M":
            if poly:
                out.append(poly)
            x, y = (x + a[0], y + a[1]) if rel else (a[0], a[1])
            start = (x, y)
            poly = [(x, y)]
            cmd = "l" if rel else "L"  # extra pairs after M are lines
            ctrl = None
        elif up in "LHV":
            if up == "L":
                x, y = (x + a[0], y + a[1]) if rel else (a[0], a[1])
            elif up == "H":
                x = x + a[0] if rel else a[0]
            else:
                y = y + a[0] if rel else a[0]
            poly.append((x, y))
            ctrl = None
        else:
            if up == "C":
                p1 = (x + a[0], y + a[1]) if rel else (a[0], a[1])
                rest = a[2:]
            else:  # S: the first control point mirrors the last one
                p1 = (2 * x - ctrl[0], 2 * y - ctrl[1]) if ctrl else (x, y)
                rest = a
            p2 = (x + rest[0], y + rest[1]) if rel else (rest[0], rest[1])
            p3 = (x + rest[2], y + rest[3]) if rel else (rest[2], rest[3])
            for k in range(1, steps + 1):
                t = k / steps
                u = 1 - t
                poly.append(
                    (
                        u**3 * x + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                        u**3 * y + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1],
                    )
                )
            ctrl = p2
            x, y = p3
    if poly:
        out.append(poly)
    return out


def render(size: int, shape: str) -> Image.Image:
    canvas = size * SUPERSAMPLE
    img = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if shape == "square":
        draw.rounded_rectangle([0, 0, canvas - 1, canvas - 1], radius=round(canvas * 0.22), fill=BG)
    else:
        draw.ellipse([0, 0, canvas - 1, canvas - 1], fill=BG)
    unit = canvas * MARK / 24
    off = (canvas - 24 * unit) / 2
    for d in POTLI:
        for poly in polygons(d):
            draw.polygon([(off + px * unit, off + py * unit) for px, py in poly], fill=FG)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    for density, size in LEGACY_SIZES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        render(size, "square").save(folder / "ic_launcher.png", optimize=True)
        render(size, "circle").save(folder / "ic_launcher_round.png", optimize=True)
    render(512, "square").save(ROOT / "tools" / "icon-512.png", optimize=True)
    print("icons written")


if __name__ == "__main__":
    main()
