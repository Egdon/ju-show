"""Original RGB MatCaps for the 128px mobile studio.

Work in linear light on a supersampled hemisphere. The painted shells, metal,
ruby and etched glass share one studio orientation but respond to it differently.
No outside environment map, palette or image is embedded in the game.
"""
from pathlib import Path

import numpy as np
from PIL import Image


SIZE = 128
SAMPLES = 4
MATERIALS = (
    ('01_24k_gold', (255, 186, 23), 1.0),
    ('02_candy_red', (255, 47, 79), 1.0),
    ('03_candy_blue', (22, 148, 255), .96),
    ('04_candy_yellow', (255, 195, 18), .93),
    ('05_candy_emerald', (8, 224, 152), .91),
    ('06_candy_purple', (168, 81, 255), .98),
    ('07_royal_jewel', (225, 15, 64), 1.1),
    ('08_frost_acrylic', (100, 201, 255), .56),
)


def unit(value):
    a = np.asarray(value, dtype=np.float64)
    return a / np.maximum(1e-10, np.linalg.norm(a, axis=-1, keepdims=True))


def col(r, g, b):
    c = np.array((r, g, b)) / 255.
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def v(a):
    return a[..., None]


def sat(a):
    return np.clip(a, 0., 1.)


def softbox(direction, center, width, height, roll=0.):
    """Continuous elliptical radiance field with a softly feathered shoulder."""
    axis = unit(center)
    u = unit(np.cross((0., 1., 0.), axis))
    w = np.cross(axis, u)
    x = direction @ (np.cos(roll) * u + np.sin(roll) * w)
    y = direction @ (-np.sin(roll) * u + np.cos(roll) * w)
    z = 1. - direction @ axis
    r2 = (x / width) ** 2 + (y / height) ** 2 + (z / max(width, height)) ** 2
    return np.exp(-.5 * r2)


def reflection(n):
    return 2. * n * n[..., 2:] - (0., 0., 1.)


def coat(n, pigment, gloss, frosted=False):
    """A large silk key, bounced floor and a dark flag opposite the key."""
    r = reflection(n)
    key = sat(.13 + .87 * (n @ unit((-.48, .69, .77))))
    sky = sat(n @ unit((.22, .85, .57)))
    floor = sat(n @ unit((-.58, -.81, .05)))
    dark = softbox(n, (.68, -.49, .51), .48, .4, .51)
    shade = (.15 + .78 * key + .16 * sky + .13 * floor) * (1. - .55 * dark)
    grazing = (1. - n[..., 2]) ** 2.45
    broad = softbox(r, (-.66, .91, .52), .62, .37, -.33)
    sheen = softbox(r, (.91, .40, -.37), .34, .61, .19)
    # A peach floor card and blue cyclorama colour the lower penumbra.
    room = (v(.066 * floor ** 2) * col(255, 160, 124)
            + v(.081 * sky ** 2 + .032 * dark) * col(131, 189, 255))
    if frosted:
        # Wide scattering softens the key and lets cyan through the shadow.
        transmission = softbox(n, (.14, -.61, .82), .64, .42)
        return (v(.04 + .79 * shade) * pigment + room +
                v(.24 * transmission) * col(63, 181, 255) +
                v(.028 + .96 * grazing) * col(174, 234, 255) +
                v(gloss * (1.15 * broad + .26 * sheen)) * col(238, 253, 255))
    hotspot = softbox(r, (-.53, .67, .58), .29, .155, -.35)
    bounce = softbox(r, (-.44, -.83, -.43), .57, .36, .52)
    diffuse = v(shade) * pigment + room
    polish = v(gloss * (.36 * broad + .93 * hotspot ** 1.22)) * col(255, 249, 241)
    sheen_color = .48 * pigment + .52 * col(169, 213, 255)
    return (diffuse + polish + v(.31 * sheen * gloss) * sheen_color +
            v(.23 * bounce) * (.23 * col(255, 158, 119) + pigment) +
            v(grazing) * (.14 * col(200, 219, 255) + .52 * pigment))


def gold(n, pigment):
    """Warm metal reflecting the room, with amber shadow and champagne rolloff."""
    r = reflection(n)
    canopy = softbox(r, (-.31, .78, .62), .95, .69, -.33)
    floor = softbox(r, (.39, -.90, -.15), .81, .57, .29)
    key = softbox(r, (-.76, .85, .36), .64, .32, -.3)
    rim = softbox(r, (.94, .40, -.32), .52, .75, .28)
    flag = softbox(r, (.53, -.21, .76), .69, .36, .31)
    bounce = softbox(r, (-.36, -.87, .24), .62, .29, .37)
    shade = (.14 + .94 * canopy + .57 * floor + .46 * rim) * (1. - .75 * flag)
    hue = pigment ** v(1.7 - .91 * sat(shade))
    warm = v(1.38 * shade) * hue
    edge = (1. - n[..., 2]) ** 2.25
    return (warm + v(1.38 * key ** 1.76 + .5 * rim ** 2.3 + .49 * edge) * col(255, 241, 189)
            + v(.13 * rim) * col(165, 206, 255)
            + v(.43 * floor ** 3 + .73 * bounce) * col(255, 195, 67))


def ruby(n, pigment, gloss):
    # Irregular crown and pavilion normals. A spherical nearest-neighbour
    # blend makes oblique cut faces, without concentric rings or radial seams.
    cuts = unit([
        (-.69, .68, .37), (-.13, .85, .55), (.56, .73, .46), (.92, .11, .39),
        (.78, -.48, .54), (.21, -.83, .48), (-.39, -.81, .55),
        (-.83, -.30, .46), (-.62, .14, .76), (-.29, .46, .85),
        (.31, .27, .91), (.45, -.24, .86), (-.15, -.38, .92), (-.08, .04, 1.),
    ])
    acc = np.zeros_like(n)
    for axis in cuts:
        acc += v(np.exp(62. * (n @ axis - 1.))) * axis
    facet = unit(acc)
    surface = unit(.52 * n + .48 * facet)
    r = reflection(surface)
    trans = reflection(unit(.12 * n + .88 * facet))
    key = softbox(r, (-.57, .78, .58), .57, .32, -.32)
    flash = softbox(r, (.82, .48, -.07), .29, .56)
    inner = softbox(trans, (.19, -.86, .34), .79, .63, .34)
    shade = .047 + .83 * sat(surface @ unit((-.42, .74, .32))) ** 1.35
    edge = (1. - n[..., 2]) ** 2.1
    return (v(shade + .47 * edge) * pigment + v(.96 * inner) * col(255, 61, 77)
            + v(gloss * (1.16 * key + .34 * flash)) * col(255, 212, 225)
            + v(.48 * sat(surface[..., 0]) ** 3) * col(207, 30, 138))


def quantize(linear):
    """Filter first, then apply one correlated, sub-LSB blue-noise threshold."""
    c = linear.reshape(SIZE, SAMPLES, SIZE, SAMPLES, 3).mean(axis=(1, 3))
    # Smooth highlight compression avoids flat white regions in RGB8.
    c = np.minimum(.68, c) + .319 * (1. - np.exp(-np.maximum(0., c - .68) / .319))
    c = np.where(c <= .0031308, 12.92 * c, 1.055 * c ** (1. / 2.4) - .055)
    # A small, seamless high-pass rank tile protects smooth gradients. Share
    # the threshold across RGB to avoid colourful speckle on mobile displays.
    seed = np.random.default_rng(372)
    tile = seed.standard_normal((8, 8))
    low = sum(np.roll(tile, k, axis=a) for a in (0, 1) for k in (-1, 1)) / 4.
    rank = (tile - low).ravel().argsort().argsort().reshape(tile.shape)
    noise = np.tile((rank + .5) / 64. - .5, (SIZE // 8, SIZE // 8))
    pixel = np.arange(SIZE) + .5 - SIZE * .5
    disk = pixel[:, None] ** 2 + pixel[None, :] ** 2 <= (SIZE / 2) ** 2
    return Image.fromarray(np.uint8(np.clip(c * 255. + .5 + .58 * v(noise * disk), 0., 255.)))


def render(i, albedo, gloss):
    samples = SIZE * SAMPLES
    a = (np.arange(samples) + .5) * (2. / samples) - 1.
    x, y = np.meshgrid(a, -a)
    # Continue grazing normals outside the circle for bilinear edge samples.
    n = unit(np.dstack((x, y, np.sqrt(sat(1. - x * x - y * y)))))
    if i == 1:
        color = gold(n, albedo)
    elif i == 7:
        color = ruby(n, albedo, gloss)
    else:
        color = coat(n, albedo, gloss, frosted=i == 8)
    return quantize(color)


def make(dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    for i, (label, rgb, gloss) in enumerate(MATERIALS, 1):
        render(i, col(*rgb), gloss).save(dest / ('matcap_' + label + '.png'), optimize=True)
    for unused in ('09_toon_fur_orange', '10_dark_steel'):
        (dest / ('matcap_' + unused + '.png')).unlink(missing_ok=True)


if __name__ == '__main__':
    make(Path(__file__).resolve().parent.parent / 'assets/matcaps')
