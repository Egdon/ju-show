"""Original seamless toy finishes. Run from any directory with NumPy + Pillow."""
from pathlib import Path

import numpy as np
from PIL import Image

SS = 4
TAU = np.pi * 2


def grid(size):
    a = (np.arange(size * SS, dtype=np.float32) + .5) / (size * SS)
    return np.meshgrid(a, a)


def filter_pixels(field):
    n = len(field) // SS
    return field.reshape(n, SS, n, SS).mean(axis=(1, 3))


def noise(x, y, cols, rows, seed):
    """Periodic cubic value noise, also used for anisotropic brushed grain."""
    cells = np.random.default_rng(seed).standard_normal((rows, cols)).astype(np.float32)
    u, v = x * cols, y * rows
    i, j = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    u, v = u - i, v - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    i0, i1, j0, j1 = i % cols, (i + 1) % cols, j % rows, (j + 1) % rows
    return ((1 - v) * ((1 - u) * cells[j0, i0] + u * cells[j0, i1])
            + v * ((1 - u) * cells[j1, i0] + u * cells[j1, i1]))


def palette(indices, colours):
    image = Image.fromarray(indices.astype(np.uint8))
    image.putpalette(np.clip(np.rint(colours), 0, 255).astype(np.uint8).tobytes())
    return image


def normal(relief, strength, rgb8=False):
    # Differentiate the filtered height on a torus. V points up in Three's
    # flipped PNGs. Spend more codes on small slopes than on bevel highlights,
    # or write continuous RGB8 for high-curvature surfaces (tile, micro grain).
    h = filter_pixels(relief)
    dx = (np.roll(h, 1, axis=1) - np.roll(h, -1, axis=1)) * .5
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * .5
    if rgb8:
        sx = np.clip(dx, -strength, strength)
        sy = np.clip(dy, -strength, strength)
        vectors = np.stack([sx, sy, np.ones_like(sx)], axis=-1)
        vectors /= np.linalg.norm(vectors, axis=-1, keepdims=True)
        rgb = np.clip(np.rint(127.5 * (vectors + 1)), 0, 255).astype(np.uint8)
        return Image.fromarray(rgb, mode='RGB')

    def encode(d):
        t = np.clip(d / strength, -1, 1)
        return np.rint(7 + 7 * np.sign(t) * np.sqrt(np.abs(t)))

    a = np.arange(-7, 8) / 7
    x, y = np.meshgrid(strength * a * np.abs(a), strength * a * np.abs(a))
    vectors = np.stack([x, y, np.ones_like(x)], axis=-1)
    vectors /= np.linalg.norm(vectors, axis=-1, keepdims=True)
    return palette(encode(dx) + 15 * encode(dy), 127.5 * (vectors + 1))


def wood(x, y):
    # Long, wandering growth rings with tight cathedrals near the heartwood.
    wander = noise(x, y, 3, 5, 912)
    v = y + .015 * wander + .007 * np.sin(TAU * (2 * x - y))
    heart = np.sin(TAU * x + 2.8 * np.sin(TAU * y)) ** 2
    rings = TAU * (16 * v + .48 * heart + .17 * np.sin(44 * np.pi * v))
    grain = np.cos(rings) * .48 - np.exp(-5 * (1 - np.sin(rings)))
    fibre = noise(x, v, 13, 169, 49)
    pore = np.maximum(0, noise(x, v, 41, 217, 50) - 1.15)
    edge = np.abs((y * 4 + .5) % 1 - .5) * 64
    bevel = np.exp(-(edge / 1.22) ** 2)
    patina = np.sin(TAU * y) * .5 + noise(x, y, 4, 8, 91) * .68
    shade = 6.6 * grain + 2.7 * fibre - 6 * pore + 4.8 * patina - 39 * bevel
    h = .087 * grain + .056 * fibre - .115 * pore - .96 * bevel
    return (241, 198, 143), (.67, .96, 1.07), shade, h, .55


def metal(x, y):
    brush = noise(x, y, 5, 303, 52)
    hair = noise(x, y, 20, 221, 53)
    u, v = np.abs(x - .5), np.abs(y - .5)
    seam = np.exp(-((.5 - np.maximum(u, v)) * 225) ** 2)
    radius = 256 * np.hypot(u - .454, v - .454)
    bevel = np.exp(-((radius - 3.4) / .83) ** 2)
    stud = np.exp(-(radius / 2.9) ** 4)
    shade = 5.2 * brush + 2.3 * hair + 2.1 * np.sin(TAU * 3 * y) - 31 * seam - 43 * bevel + 12 * stud
    h = .087 * brush + .033 * hair - .83 * seam - .68 * bevel + .48 * stud
    return (207, 218, 230), (1., .99, .93), shade, h, .6


def road(x, y):
    stone = noise(x, y, 98, 98, 64)
    grit = noise(x, y, 238, 238, 65)
    pits = np.maximum(0, stone - 1.28)
    shade = 1.65 * noise(x, y, 13, 13, 66) + 2.35 * stone + 5.4 * grit - 13 * pits
    return (123, 144, 165), (.94, .99, 1.), shade, .12 * stone + .17 * grit - .32 * pits, .39


def tile(x, y):
    # Shingles overlap the next, staggered row. Trace the upper lip before
    # choosing the visible tile, then shade the occluded strip below it.
    row = np.floor(y * 6)
    v = y * 6 - row

    def across(r):
        return 2 * ((x * 6 + r * .5) % 1) - 1

    def scallop(u):
        return .37 * np.sqrt(1 - .98 * u * u)

    under = v - scallop(across(row - 1))
    u = across(row - (under < 0))
    t = v + (under < 0)
    lip = 1 + scallop(u) - t
    d = np.minimum(lip, .5 * (1 - np.abs(u)))
    groove = np.exp(-d * 35)
    cast = np.where(under < 0, 0., np.exp(-under * 13))
    ridge = np.exp(-((d - .068) / .035) ** 2)
    crown = 1 - u * u
    shade = 10 * crown + 6 * t - 52 * groove - 47 * cast + 8 * ridge
    h = 1.8 * crown + .5 * t - 1.48 * groove - .63 * cast + .2 * ridge
    return (238, 229, 210), (.92, 1., 1.03), shade, h, .91


def make(dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)

    def save(name, image):
        path = dest / ('tex_' + name + '.png')
        image.save(path, optimize=True)
        print(path.name, path.stat().st_size)

    x, y = grid(256)
    for surface in (wood, metal, road, tile):
        base, tint, light, relief, strength = surface(x, y)
        ramp = np.array(base) + np.arange(-128, 128)[:, None] * tint
        indices = np.clip(np.rint(filter_pixels(light)) + 128, 0, 255)
        name = 'vinyl_' + surface.__name__
        save(name + '_albedo', palette(indices, ramp))
        save(name + '_normal', normal(relief, strength, rgb8=(surface is tile)))

    x, y = grid(128)
    pebble = .24 * noise(x, y, 91, 91, 11) + .19 * noise(x, y, 146, 146, 12)
    save('detail_micro_normal', normal(pebble, .51, rgb8=True))

    x, y = grid(64)
    r2 = (2 * x - 1) ** 2 + (2 * y - 1) ** 2
    falloff = np.exp(-4.8 * r2) * np.clip(4 * (1 - r2), 0, 1)
    shadow = Image.new('LA', (64, 64), (255, 0))
    shadow.putalpha(Image.fromarray(np.rint(255 * filter_pixels(falloff)).astype(np.uint8)))
    save('contact_shadow', shadow)


if __name__ == '__main__':
    make(Path(__file__).resolve().parent.parent / 'assets/textures')
