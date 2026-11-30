"""Generate Split's Android launcher icons.

The logo is a divide sign drawn on a 5x5 grid of rounded squares, defined on a
108x108 design grid (the adaptive-icon canvas). Every PNG is drawn at 4x its
target size and downsampled with LANCZOS for clean edges.

Run from anywhere:
    python -I tools/make_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"

DESIGN = 108          # design grid size
CELL = 12             # cell size
GAP = 3               # gap between cells
ORIGIN = 18           # first cell at (18, 18)
CELL_RADIUS = 3       # cell corner radius
SUPERSAMPLE = 4

BG = "#1D1F23"        # background tile
EMPTY = "#26292E"     # empty cell
DIM = "#686D76"
MID = "#8F949C"
LIT = "#ECEEF1"

# (col, row) -> colour; anything not listed is EMPTY.
CELLS = {
    (0, 2): DIM, (1, 2): MID, (2, 2): LIT, (3, 2): MID, (4, 2): DIM,
    (2, 0): LIT,
    (2, 4): LIT,
}

LEGACY_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FOREGROUND_SIZES = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}


# The adaptive foreground shrinks the grid around the centre so the lit cells sit
# inside Android's 66-unit safe circle (the full grid is 72 units wide).
FOREGROUND_SCALE = 0.82
CENTRE = DESIGN / 2


def draw_cells(draw: ImageDraw.ImageDraw, canvas: int, scale: float = 1.0) -> None:
    """Draw the 5x5 grid, with the 108 design grid mapped onto `canvas` pixels,
    scaled by `scale` around the design centre (54, 54)."""
    k = canvas / DESIGN

    def px(p: float) -> float:
        return (CENTRE + (p - CENTRE) * scale) * k

    for row in range(5):
        for col in range(5):
            x = ORIGIN + col * (CELL + GAP)
            y = ORIGIN + row * (CELL + GAP)
            box = [
                round(px(x)),
                round(px(y)),
                round(px(x + CELL)) - 1,
                round(px(y + CELL)) - 1,
            ]
            draw.rounded_rectangle(box, radius=CELL_RADIUS * scale * k, fill=CELLS.get((col, row), EMPTY))


def render(size: int, background: str | None, scale: float = 1.0) -> Image.Image:
    """background: 'square' (rounded, ~22% radius), 'circle', or None (transparent)."""
    canvas = size * SUPERSAMPLE
    img = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if background == "square":
        draw.rounded_rectangle([0, 0, canvas - 1, canvas - 1], radius=round(canvas * 0.22), fill=BG)
    elif background == "circle":
        draw.ellipse([0, 0, canvas - 1, canvas - 1], fill=BG)
    draw_cells(draw, canvas, scale)
    # Pillow premultiplies alpha for RGBA resizes, so edges do not pick up dark fringes.
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    for density, size in LEGACY_SIZES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        render(size, "square").save(folder / "ic_launcher.png", optimize=True)
        render(size, "circle").save(folder / "ic_launcher_round.png", optimize=True)

    for density, size in FOREGROUND_SIZES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        render(size, None, FOREGROUND_SCALE).save(folder / "ic_launcher_foreground.png", optimize=True)

    render(512, "square").save(ROOT / "tools" / "icon-512.png", optimize=True)
    print("icons written")


if __name__ == "__main__":
    main()
