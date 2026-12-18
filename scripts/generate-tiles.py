"""
Generates the arcade room's surfaces, because generating them by prompt kept failing.

These are drawn to match the hand made sprites rather than to be quiet, which is a reversal of the
first attempt and worth explaining. The cabinets and the phoenix are saturated, hard outlined and
clearly patterned. A floor of near invisible noise sitting under them does not read as restraint, it
reads as a different medium: the sprites look pasted onto a photograph of a carpet. So the tiles now
carry the same three things the sprites do.

**Hard outlines.** Every structural line is near black, the same near black the sprites are outlined
in, and it is one pixel and fully opaque. Nothing here fades.

**Colour that is saturated but level in value.** The pattern is magenta, violet and cyan rather than
three shades of the base, but they all sit within a narrow band of lightness. That is the trick that
lets a floor be colourful without swallowing the sprites: the warm bright phoenix is still the only
light thing in frame, so she pops on value while the floor pops on hue.

**A pattern you can actually see.** A diamond lattice on a checker, with an accent at each crossing.
It repeats every sixty four pixels, so the eye reads it as a floor rather than as texture.

Everything is seamless by construction: patterns are drawn with modular arithmetic across the whole
tile, so an edge continues into its neighbour with nothing to line up by hand.

Usage: python3 scripts/generate-tiles.py
"""

from PIL import Image

TILE = 32
FLOOR_SIZE = 64
SEED_UNUSED = None

# the near black everything is outlined in, taken from the sprites so the room shares their edges
INK = (0x08, 0x12, 0x1C)

"""
The floor is cool and everything standing on it is warm, which is the one rule that cannot be traded
away for a nicer pattern.

The phoenix is orange and gold with magenta feathers, and the cabinets are magenta. Put those on a
purple floor and they are the same half of the colour wheel as the thing they are standing on, so the
player loses track of their own character in a busy room. On teal they separate instantly without a
single outline being added, because complementary hues do that work for free.

So the floor and the rug are teal, the pattern accents are cool, and the only magenta down here is a
hairline on the rug's border. Magenta stays where it belongs: on the walls that frame the room, and on
the machines and the bird a player is meant to be looking at.
"""

"""
The floor is dark as well as cool, which are two separate jobs.

Cool separates it from the phoenix by hue. Dark separates it from her by value, and value is the one
a player reads first and reads from across a room. She is the brightest thing in the frame and the
floor has to stay well below her, so these sit at roughly a third of her lightness. The pattern is
still perfectly legible at this depth because it is carried by hue and by hard edges rather than by
being bright.
"""

FLOOR_BASE = (0x0C, 0x1F, 0x30)
FLOOR_ALT = (0x10, 0x28, 0x3C)
FLOOR_LATTICE = (0x1B, 0x44, 0x5F)
FLOOR_ACCENT_A = (0x2E, 0xAE, 0xCE)
FLOOR_ACCENT_B = (0x54, 0x8C, 0xAA)

WALL_BASE = (0x1B, 0x10, 0x30)
WALL_PANEL = (0x2A, 0x19, 0x49)
WALL_NEON = (0xFF, 0x3D, 0x8B)
WALL_NEON_DIM = (0x8E, 0x22, 0x4E)

RUG_BASE = (0x0A, 0x1C, 0x2B)
RUG_BAND = (0x11, 0x2F, 0x45)
# a mid cyan rather than the full brightness one, since she stands on this and has to out-shine it
RUG_CHEVRON = (0x23, 0x81, 0xA1)
RUG_EDGE = (0xC7, 0x30, 0x6D)

RUG_WIDTH = TILE * 10
RUG_HEIGHT = TILE * 4


def fill(pixels, box, colour):
    """
    Paints a solid rectangle, which is the only drawing primitive any of this needs.
    """
    left, top, right, bottom = box

    for y in range(top, bottom):
        for x in range(left, right):
            pixels[x, y] = colour + (255,)


def floor_tile():
    """
    A sixty four pixel tile: a two by two checker, a hard grid, a diamond lattice and four accents.

    The lattice is drawn with modular arithmetic over the whole tile rather than per cell, which is
    what makes it continue across the seam into the next tile instead of stopping at the edge.
    """
    image = Image.new("RGBA", (FLOOR_SIZE, FLOOR_SIZE))
    pixels = image.load()

    for row in range(2):
        for column in range(2):
            colour = FLOOR_BASE if (row + column) % 2 == 0 else FLOOR_ALT
            fill(
                pixels,
                (column * TILE, row * TILE, (column + 1) * TILE, (row + 1) * TILE),
                colour,
            )

    # the lattice: two families of diagonals crossing at each tile centre
    for y in range(FLOOR_SIZE):
        for x in range(FLOOR_SIZE):
            if (x + y) % TILE == 0 or (x - y) % TILE == 0:
                pixels[x, y] = FLOOR_LATTICE + (255,)

    # a hard grid on the tile boundaries, which is the line the sprites are outlined in
    for i in range(FLOOR_SIZE):
        for edge in (0, TILE):
            pixels[i, edge] = INK + (255,)
            pixels[edge, i] = INK + (255,)

    # one accent where the diagonals cross, alternating so the floor reads as two repeating motifs
    for row in range(2):
        for column in range(2):
            cx = column * TILE + TILE // 2
            cy = row * TILE + TILE // 2
            colour = FLOOR_ACCENT_A if (row + column) % 2 == 0 else FLOOR_ACCENT_B

            for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                pixels[cx + dx, cy + dy] = colour + (255,)
            pixels[cx, cy] = INK + (255,)

    return image


def wall_tile():
    """
    A panelled wall with a neon strip running along it, which is what an arcade wall is.

    The strip is two pixels of magenta over one of a darker magenta. That lower line is doing the work
    of a glow without any blur, which is how pixel art fakes light and why it still looks drawn.
    """
    image = Image.new("RGBA", (TILE, TILE))
    pixels = image.load()

    fill(pixels, (0, 0, TILE, TILE), WALL_BASE)
    fill(pixels, (2, 2, TILE - 2, TILE - 8), WALL_PANEL)

    fill(pixels, (0, TILE - 6, TILE, TILE - 4), WALL_NEON)
    fill(pixels, (0, TILE - 4, TILE, TILE - 3), WALL_NEON_DIM)

    for i in range(TILE):
        pixels[i, 0] = INK + (255,)
        pixels[0, i] = INK + (255,)
        pixels[i, TILE - 1] = INK + (255,)

    return image


def rug():
    """
    The rug in front of the machines, drawn whole so it can carry a real border.

    A tile cannot have a border: a tile that carries its own frame draws that frame through the middle
    of the rug as well as around the outside. Drawing it once at its final size is simpler than any
    scheme of corner and edge tiles, and this rug is never going to be a different size.
    """
    image = Image.new("RGBA", (RUG_WIDTH, RUG_HEIGHT))
    pixels = image.load()

    fill(pixels, (0, 0, RUG_WIDTH, RUG_HEIGHT), RUG_BASE)

    # chevrons, which is a rug pattern that reads instantly and costs one line of arithmetic
    for y in range(RUG_HEIGHT):
        for x in range(RUG_WIDTH):
            if (x + abs(y - RUG_HEIGHT // 2)) % 24 < 3:
                pixels[x, y] = RUG_CHEVRON + (255,)
            elif (x + abs(y - RUG_HEIGHT // 2)) % 24 < 6:
                pixels[x, y] = RUG_BAND + (255,)

    fill(pixels, (0, 0, RUG_WIDTH, 3), RUG_BASE)
    fill(pixels, (0, RUG_HEIGHT - 3, RUG_WIDTH, RUG_HEIGHT), RUG_BASE)
    fill(pixels, (0, 0, 3, RUG_HEIGHT), RUG_BASE)
    fill(pixels, (RUG_WIDTH - 3, 0, RUG_WIDTH, RUG_HEIGHT), RUG_BASE)

    for x in range(RUG_WIDTH):
        pixels[x, 0] = INK + (255,)
        pixels[x, 2] = RUG_EDGE + (255,)
        pixels[x, RUG_HEIGHT - 1] = INK + (255,)
        pixels[x, RUG_HEIGHT - 3] = RUG_EDGE + (255,)

    for y in range(RUG_HEIGHT):
        pixels[0, y] = INK + (255,)
        pixels[2, y] = RUG_EDGE + (255,)
        pixels[RUG_WIDTH - 1, y] = INK + (255,)
        pixels[RUG_WIDTH - 3, y] = RUG_EDGE + (255,)

    return image


def write(image, path, preview_scale=4):
    """
    Writes the asset, plus a scaled up preview beside the other references so a person can see it.

    The preview is nearest neighbour, since any smoothing on the way up would hide the very artefacts
    it exists to reveal.
    """
    image.save(path)
    preview = path.replace("public/assets/", "docs/references/tiles/").replace(
        ".png", "-preview.png"
    )
    image.resize(
        (image.width * preview_scale, image.height * preview_scale), Image.NEAREST
    ).save(preview)
    print(f"wrote {path}  ({image.width}x{image.height})")


def main():
    write(floor_tile(), "public/assets/tile-floor.png")
    write(wall_tile(), "public/assets/tile-wall.png")
    write(rug(), "public/assets/rug.png")

    # proof that the two tiles repeat, which is the only thing that actually matters about a tile
    for name, size, repeats in (("floor", FLOOR_SIZE, 4), ("wall", TILE, 8)):
        tile = Image.open(f"public/assets/tile-{name}.png")
        sheet = Image.new("RGBA", (size * repeats, size * repeats))
        for y in range(repeats):
            for x in range(repeats):
                sheet.paste(tile, (x * size, y * size))
        sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(
            f"/tmp/tiled-{name}.png"
        )
        print(f"wrote /tmp/tiled-{name}.png")


if __name__ == "__main__":
    main()
