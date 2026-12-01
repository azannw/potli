"""Generate Hisaab's legacy launcher icons (Android 7.x) and a 512 px icon.

Android 8+ uses the vector adaptive icon in res/drawable/ic_launcher_foreground.xml.
The mark is a tally (four strokes and a slash) on a 24-unit grid, the same
drawing as that vector. Every PNG is drawn at 4x and downsampled with LANCZOS.

Run from anywhere:
    python -I tools/make_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"

BG = "#111215"
FG = "#ECECEE"
SUPERSAMPLE = 4
STROKE = 2.1  # in grid units
LINES = [((6, 5), (6, 19)), ((10, 5), (10, 19)), ((14, 5), (14, 19)), ((18, 5), (18, 19)), ((3, 16.2), (21, 7.8))]

LEGACY_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
MARK = 0.58  # the 24-unit grid spans this share of the icon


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
    width = STROKE * unit
    for (x1, y1), (x2, y2) in LINES:
        a = (off + x1 * unit, off + y1 * unit)
        b = (off + x2 * unit, off + y2 * unit)
        draw.line([a, b], fill=FG, width=round(width))
        r = width / 2
        for x, y in (a, b):  # round caps
            draw.ellipse([x - r, y - r, x + r, y + r], fill=FG)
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
