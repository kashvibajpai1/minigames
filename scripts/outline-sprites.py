"""
Adds a hard one pixel outline around a sprite's silhouette.

An outline is what stops a sprite dissolving into whatever it is standing on. The floor was already
made dark and cool so the phoenix separates from it, but separation by colour alone fails wherever she
happens to overlap something of a similar value, and in a room with props she overlaps something most
of the time. A line around her works everywhere and costs nothing to look at.

This runs offline rather than in the game. Outlining at runtime means either a shader or drawing every
sprite five times, and both are a lot of machinery for something that never changes after the artist
saves the file.

Originals are left untouched and outlined copies are written alongside them with an `-outlined`
suffix, so the script can be run again after new art arrives without destroying anything.

Usage: python3 scripts/outline-sprites.py
"""

from PIL import Image

# the near black the tiles are drawn with, so a sprite's edge matches the room's edges
INK = (0x08, 0x12, 0x1C, 255)
# the machine you are standing at is outlined in the colour the whole project uses for "selected"
FOCUS = (0xFF, 0xD1, 0x66, 255)

SPRITES = [
    ("phoenix-front", INK),
    ("phoenix-back", INK),
    ("phoenix-left", INK),
    ("phoenix-right", INK),
    ("phoenix-left-walk", INK),
    ("phoenix-right-walk", INK),
    ("cabinet-idle", INK),
    ("cabinet-lit", FOCUS),
]


def outline(image, colour):
    """
    Returns the image one pixel larger on every side, with its silhouette traced in `colour`.

    The canvas has to grow, because a sprite drawn to the edge of its own file has nowhere to put a
    line. Growing by one on each side keeps the sprite centred, which is how every one of these is
    positioned, so nothing in the game moves as a result.
    """
    grown = Image.new("RGBA", (image.width + 2, image.height + 2), (0, 0, 0, 0))
    grown.paste(image, (1, 1))

    source = grown.load()
    result = grown.copy()
    target = result.load()

    for y in range(grown.height):
        for x in range(grown.width):
            if source[x, y][3] > 0:
                continue

            neighbours = [
                (x - 1, y),
                (x + 1, y),
                (x, y - 1),
                (x, y + 1),
            ]

            touching = any(
                0 <= nx < grown.width
                and 0 <= ny < grown.height
                and source[nx, ny][3] > 128
                for nx, ny in neighbours
            )

            if touching:
                target[x, y] = colour

    return result


def main():
    for name, colour in SPRITES:
        source = f"public/assets/{name}.png"
        image = Image.open(source).convert("RGBA")
        outline(image, colour).save(f"public/assets/{name}-outlined.png")
        print(f"outlined {name}  ({image.width}x{image.height} -> {image.width + 2}x{image.height + 2})")


if __name__ == "__main__":
    main()
