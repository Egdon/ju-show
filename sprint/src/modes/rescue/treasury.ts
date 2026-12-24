import type { Season } from '../../core/config'
import { BASE, CHUTE, COUNT, EDGE, STEP, X, Y, clamp, ease } from './grid'
import { shelf } from './flow'
import { gardenColor, horizonPaint } from './atmosphere'
import type { Rescue } from './index'
import { Carving, halo, type XY } from './sculpt'

type Hue = string | number
const brass = 0xffbb35,
  gilt = 0xffdf74,
  cream = 0xfff1c5,
  coral = 0xf53538
const jade = 0x008588,
  mint = 0x59f8de,
  ink = 0x27143a,
  umber = 0x711330
const TAU = Math.PI * 2

function wedge(f: Carving, a: XY, b: XY, c: XY, z: number, col: Hue) {
  const cw = (b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])
  f.tri([...a, z], [...(cw ? c : b), z], [...(cw ? b : c), z], col)
}

function path(f: Carving, coords: XY[], z: number, width: number, col: Hue) {
  for (let i = 1; i < coords.length; i++) f.band(...coords[i - 1], ...coords[i], z, width, col)
}

function bean(f: Carving, x: number, y: number, z: number, r: number, color: Hue, n = 8) {
  f.face(halo(n, r), x, y, z, color)
}

function paw(f: Carving, x: number, y: number, z: number, r: number, creamColor: Hue = cream) {
  f.face(halo(9, r * 0.61, r * 0.48), x, y - r * 0.29, z, creamColor)
  for (const d of [-1, 1]) {
    f.face(halo(6, r * 0.21, r * 0.265), x + r * d * 0.27, y + r * 0.56, z, creamColor)
    f.face(halo(6, r * 0.185, r * 0.223), x + r * d * 0.715, y + r * 0.19, z, creamColor)
  }
}

function blossom(f: Carving, x: number, y: number, z: number, r: number, c: Hue) {
  const bloom = halo(20, r).map(([u, v], i): XY => [u * (i % 4 ? 0.98 : 0.47), v * (i % 4 ? 0.98 : 0.47)])
  f.face(bloom, x, y, z, c)
  bean(f, x, y, z + 0.4, r * 0.26, gilt, 6)
}

function cloud(f: Carving, x: number, y: number, z: number, r: number, c: Hue, h: Hue) {
  f.face(halo(10, r, r * 0.25), x, y, z, c)
  bean(f, x - r * 0.38, y + 0.18 * r, z + 0.2, 0.34 * r, c)
  bean(f, x + 0.08 * r, y + 0.3 * r, z + 0.3, 0.45 * r, c, 10)
  bean(f, x + 0.48 * r, y + 0.11 * r, z + 0.4, 0.26 * r, c)
  path(
    f,
    [
      [x - r * 0.72, y],
      [x + r * 0.19, y],
      [x + r * 0.26, y + 0.12 * r],
      [x + 0.18 * r, y + 0.28 * r],
      [x, y + 0.29 * r],
      [x - r * 0.04, y + 0.15 * r],
    ],
    z + 0.5,
    Math.max(1, r * 0.055),
    h,
  )
}

// A continuous profile with the turned-up tips of a glazed market roof.
function pagodaRoof(
  f: Carving,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: Hue,
  snow = false,
) {
  const edge: XY[] = []
  for (let j = -4; j <= 4; j++) {
    const u = j / 4
    edge.push([x + u * w * 0.5, y + u ** 4 * h * 0.46])
  }
  for (let i = 1; i < edge.length; i++) {
    wedge(f, edge[i - 1], edge[i], [x, y + h], z, i % 2 ? color : 0x145476)
  }
  path(f, edge, z + 0.2, h * 0.32, ink)
  path(f, edge, z + 0.4, h * 0.22, brass)
  path(f, edge, z + 0.6, h * 0.09, snow ? 0xe9ffff : cream)
  for (const d of [-1, 1]) {
    const u = x + d * w * 0.5
    path(
      f,
      [
        [x, y + h],
        [x + w * d * 0.23, y + h * 0.32],
        [u, y + h * 0.47],
      ],
      z + 0.7,
      Math.max(2, h * 0.12),
      snow ? 0xe9ffff : mint,
    )
    bean(f, u, y + h * 0.47, z + 1, h * 0.15, gilt, 6)
  }
}

function lantern(f: Carving, x: number, y: number, z: number, r: number, night: boolean) {
  const p = halo(10, r, 1.09 * r)
  f.band(x, y - r * 0.6, x, y - r * 1.9, z, r * 0.24, night ? 0xff9b29 : coral)
  f.face(p, x, y, z + 0.4, umber)
  f.rim(p, x, y, z + 0.5, z + r * 0.35, 0.94, 0.72, 0xf33317, 0xff7544, 0xe21a37)
  f.face(halo(12, r * 0.73, r * 0.78), x, y, z + r * 0.36, night ? 0xff9e17 : 0xff612a)
  f.face(halo(8, r * 0.34, r * 0.72), x, y, z + r * 0.38, 0xffde73)
  f.face(halo(6, r * 0.15, r * 0.54), x, y, z + r * 0.41, cream)
  for (const d of [-1, 1]) f.box(x, y + d * r, z + r * 0.42, r * 1.11, r * 0.25, brass)
}

function horizon(f: Carving, s: Season, low: boolean) {
  f.gradient(-1450, 1450, 122, 1190, -253, s.haze, s.sky)
  f.gradient(-1450, 1450, -1340, -740, -251, 0x1a1a52, 0x292056)
  f.gradient(-1450, 1450, -740, -371, -248, 0x292056, s.water)
  f.gradient(-1450, 1450, -371, 122, -248, s.water, s.night ? 0x45469d : 0x56d3c6)
  // Distant sun or moon, mountains and bands of clouds through the open shaft.
  if (s.night) {
    for (let j = 0; j < 3; j++) {
      const x = -454 + j * 230
      wedge(f, [x, 288], [x + 157, 700], [x + 241, 650], -243 + j, [0x226b95, 0x5558ad, 0x177faa][j])
    }
    bean(f, -305, 510, -231, 42, 0xffe7af, 24)
    bean(f, -286, 530, -230, 41, s.sky, 24)
  } else {
    bean(f, -302, 502, -231, 39, s.index === 2 ? 0xffe7a3 : 0xfff5d1, 20)
    f.band(-354, 495, -300, 495, -230, 4, cream)
  }
  const distant = s.night ? 0x5f68c2 : s.index === 2 ? 0xc98491 : 0x79baca
  const near = s.night ? 0x474888 : s.index === 2 ? 0x7e5192 : 0x27879c
  for (let i = -5; i <= 5; i++) {
    const x = i * 149,
      h = 140 + Math.sin(i * 15) * 44
    f.face(halo(12, 131, h), x, 172, -239, distant)
    f.face(halo(12, 85, h * 0.71), x + 49, 159, -237, near)
  }
  cloud(f, -77, 433, -222, 59, s.haze, s.sky)
  cloud(f, -301, 356, -222, 69, s.haze, s.sky)
  cloud(f, 171, 523, -225, 106, s.haze, s.sky)
  for (const d of [-1, 1]) {
    cloud(f, 367 * d, 788, -202, 144, s.haze, s.sky)
    cloud(f, 229 * d, 656, -205, 114, s.haze, s.sky)
    pagodaRoof(f, 388 * d, -548, -191, 263, 62, s.roof, s.night)
    f.box(388 * d, -672, -193, 177, 259, 0x361535)
    for (let i = -1; i <= 1; i++) {
      const u = 388 * d + i * 47
      f.box(u, -606, -186, 33, 66, 0xff6938)
      f.box(u, -607, -185, 24, 55, 0xffcb63)
      f.band(u, -578, u, -639, -184, 4, 0xb33f36)
      f.band(u - 15, -595, u + 15, -595, -183, 4, 0xb33f36)
    }
    for (let i = 0; i < (low ? 8 : 15); i++) {
      const u = (84 + Math.sin(i * 97) * 199) * d,
        v = -503 - i * 16
      f.band(u, v, u + 63 * d, v, -195, 3, i % 3 ? 0x679dcb : gilt)
    }
    if (!low) lantern(f, d * 293, -508, -179, 21, s.night)
  }
}

// Only wider views expose the market beyond the towers. A roofed counter
// on either side encloses the piston sleeve and frames the open canal.
function balconies(f: Carving, s: Season, low: boolean) {
  for (const d of [-1, 1]) {
    const x = d * 437
    f.box(x, 267, 64, 186, 185, 0x641438, 18, 2, gilt, ink)
    f.box(x, 273, 65, 164, 149, 0x18395c)
    for (let j = -1; j <= 1; j++) {
      const u = x + 51 * j
      f.box(u, 268, 66, 40, 93, 0xc4362e, 0, 1, brass, umber)
      f.gradient(u - 16, u + 16, 226, 307, 67, 0xff8734, 0xffeda5)
      f.band(u, 224, u, 308, 68, 4, 0xa02b2e)
      f.band(u - 18, 275, u + 18, 275, 69, 5, 0xb9322a)
    }
    f.box(x, 200, 70, 192, 19, 0xd12b2d, 3, 0, gilt, ink)
    pagodaRoof(f, x, 351, 73, 190, 47, s.roof, s.night)
    const post = d * 384
    f.band(post, 349, post, 305, 77, 4, umber)
    lantern(f, post, 299, 78, 24, s.night)
    for (let i = 0; i < 3; i++) {
      const u = d * (369 + i * 44)
      f.box(u, 91, 65, 17, 181, 0x702036, 0, 2, brass, ink)
      f.box(u, 91, 66, 6, 180, 0xd84631)
      f.band(u - 6, 12, u + 6, 12, 67, 10, brass)
    }
    f.box(x, 134, 68, 167, 10, 0x712338)
    cloud(f, d * 421, 78, 81, 61, s.haze, s.water)
    if (!low) {
      tree(f, d * 412, 184, 95, s, false)
      cloud(f, d * 521, 87, 82, 81, s.haze, s.water)
      lantern(f, d * 469, 311, 84, 18, s.night)
    }
    for (let j = 0; j < 10; j++) {
      const u = d * (407 + Math.cos(j * 13) * 23),
        y = -26 - j * 36
      f.band(u - 17, y, u + 17, y, -139, 4, j % 4 ? 0x6ccbd3 : gilt)
    }
  }
}

// Hardwood, vermilion lacquer and gold cloisonne trim are merged at build
// time. Empty sockets stay dark even when the harbor is brightly lit.
export function enclosure(s: Season, low: boolean, wide = false, tide = false) {
  const f = new Carving(low)
  f.exterior = (rgb, z) => horizonPaint(s, rgb, z)
  horizon(f, s, low)
  if (wide) {
    f.exterior = (rgb) => gardenColor(s, 'market', rgb)
    balconies(f, s, low)
  }
  // Hardware, sockets, locks, player and threats are on the near side.
  f.exterior = undefined
  const post = 0xb51d36
  f.box(0, -145, -37, 670, 567, 0x1f1539)
  for (let i = 0; i < COUNT; i++) {
    const x = X(i) - 360,
      y = 640 - Y(i)
    f.box(x, y, -26, 87, 86, 0x534061, 0, 8)
    f.box(x, y - 3, -25, 80, 78, 0x281c46, 0, 8)
    if (i % 5 === 2) paw(f, x, y, -24, 20, 0x3b295a)
  }
  for (const d of [-1, 1]) {
    const x = d * 337
    f.box(x, 25, 17, 45, 984, 0x681127, 75, 5)
    f.box(x, 25, 18, 39, 978, post)
    f.box(x - d * 5, 25, 19, 22, 978, 0xeb4138)
    f.box(x - d * 17, 25, 20, 5, 978, gilt)
    f.box(x + d * 15, 25, 21, 4, 978, brass)
    f.box(x - d * 10, 25, 22, 3, 978, 0xff9461)
    for (let j = 0; j < 5; j++) {
      const y = 480 - j * 214
      f.box(x, y, 23, 44, 55, 0x053755, 4, 4, gilt, umber)
      f.box(x, y, 24, 37, 46, jade, 0, 4, mint, ink)
      f.box(x, y, 25, 45, 7, brass)
      const r = j % 2 ? 12 : 17
      f.face(halo(8, r + 3), x, y, 26, 0x833119)
      f.face(halo(8, r + 1), x, y, 27, gilt)
      f.face(halo(8, r - 2), x, y, 28, j % 2 ? 0xd92b33 : 0xae2631)
      if (j % 2) bean(f, x, y, 29, 6, gilt, 4)
      else paw(f, x, y, 29, 12)
    }
    if (!low)
      for (let j = 0; j < 4; j++) {
        const y = 372 - 214 * j
        for (const u of [-1, 1])
          path(
            f,
            [
              [x, y + 47 * u],
              [x + 10, y + 17 * u],
              [x, y + 7 * u],
              [x - 10, y + 17 * u],
              [x, y + 47 * u],
            ],
            25,
            2,
            0xff984d,
          )
      }
  }
  // Moongate and a strip of muted, cool paneling silhouette the cat,
  // the serpent and the steely piston independently of outdoor lighting.
  f.box(139, 281, -57, 387, 306, 0x1a153e)
  f.gradient(-46, 322, 142, 413, -54, 0x104258, 0x251538)
  for (let j = 0; j < 4; j++) {
    const x = 184 + 39 * j
    f.box(x, 266, -53, 32, 245, 0x203055)
    f.band(x - 14, 164, x - 14, 405, -52, 3, 0x244f6a)
    for (let i = 0; i < 2; i++) {
      const v = 203 + 132 * i
      path(
        f,
        [
          [x, v + 29],
          [x + 12, v],
          [x, v - 29],
          [x - 12, v],
          [x, v + 29],
        ],
        -51,
        3,
        0x3f4969,
      )
    }
  }
  if (tide) {
    // A pressure outlet and brass gauge turn the empty side of the tank
    // into a readable source for the incoming water.
    const ring = halo(low ? 10 : 16, 1)
    const x = 241,
      y = 385
    f.rim(ring, x, y, -16, 0, 26, 24, 0x883924, gilt, umber)
    f.rim(ring, x, y, 0, 5, 24, 18, brass, cream, 0xe35d23)
    f.face(halo(low ? 10 : 16, 18), x, y, 5, jade)
    paw(f, x, y + 2, 6, 13)
    f.box(x, y - 24, 6, 29, 12, brass, 0, 2, cream, umber)
    f.box(x, y - 27, 7, 19, 6, ink)
    f.box(280, 279, 4, 8, 195, 0x11203c, 0, 2)
    f.box(280, 279, 5, 3, 188, 0x69d5ed)
    for (let i = 0; i < 8; i++)
      f.band(277, 185 + 25 * i, i % 2 ? 291 : 298, 185 + 25 * i, 6, 3, i % 2 ? gilt : cream)
  }
  const gate = halo(low ? 24 : 48, 114)
  f.face(gate, 75, 263, -50, ink)
  f.rim(gate, 75, 263, -49, -43, 1, 0.95, 0xe68829, cream, 0x932a16)
  f.rim(gate, 75, 263, -43, -40, 0.95, 0.89, jade, mint, 0x1c465e)
  f.rim(gate, 75, 263, -40, -39, 0.89, 0.86, brass, cream)
  bean(f, 75, 263, -49.5, 99, 0x113857, low ? 20 : 36)
  bean(f, 75, 263, -47, 85, 0x197374, low ? 20 : 36)
  bean(f, 75, 263, -45, 61, 0xffdc8b, low ? 20 : 36)
  cloud(f, 79, 225, -43, 64, cream, brass)
  const left = CHUTE - 360,
    right = 360 - EDGE
  const rise = shelf(CHUTE) - shelf(720 - EDGE),
    y = 640 - shelf(CHUTE)
  f.box(left + 11, 285, 1, 27, 249, 0x791930, 57, 1)
  f.box(left + 10, 282, 2, 18, 248, 0xc02c39)
  f.box(left + 16, 282, 3, 4, 244, gilt)
  for (let j = 0; j < 4; j++) f.face(halo(4, 6, 10), left + 6, 184 + 61 * j, 4, brass)
  f.band(left, y - 19, right, y + rise - 19, 5, 42, umber)
  f.band(left, y - 13, right, y + rise - 13, 6, 26, jade)
  f.band(left, y - 18, right, y + rise - 18, 7, 10, 0x074f64)
  f.band(left, y - 4, right, y + rise - 4, 8, 6, gilt)
  f.band(left, y - 27, right, y + rise - 27, 9, 4, brass)
  for (let j = 0; j < 11; j++) {
    const u = left + 14 + j * 33
    f.face(halo(4, 7, 6), u, y - 14 + (rise * (u - left)) / (right - left), 10, j % 2 ? brass : mint)
  }
  // A broad carved clasp replaces a generic hardware bolt at the roof seam.
  bean(f, left + 11, y - 14, 12, 19, umber)
  bean(f, left + 11, y - 14, 13, 16, gilt)
  bean(f, left + 11, y - 14, 14, 13, post)
  paw(f, left + 11, y - 14, 15, 10)
  f.box(135, 147, 6, 363, 36, umber, 55, 4, gilt, ink)
  f.box(135, 149, 8, 360, 23, 0xda3938, 4, 2, cream, brass)
  for (let i = 0; i < 5; i++) {
    const u = -7 + 71 * i
    f.band(u - 27, 148, u + 27, 148, 10, 10, 0xb02231)
    path(
      f,
      [
        [u - 32, 149],
        [u - 13, 149],
        [u - 7, 155],
        [u, 149],
        [u + 7, 155],
        [u + 13, 149],
        [u + 32, 149],
      ],
      11,
      3,
      gilt,
    )
  }
  // Sweeping jade eaves, ribbed tiles and a central imperial paw seal.
  f.box(0, 514, 14, 671, 33, umber, 42, 3, cream, 0x33152a)
  f.box(0, 516, 15, 650, 20, 0xb41732)
  f.box(0, 519, 16, 637, 14, s.roof)
  f.band(-330, 507, 330, 507, 17, 5, gilt)
  for (let i = -15; i <= 15; i++) f.band(i * 20, 513, i * 20, 526, 17, 4, mint)
  for (const d of [-1, 1]) {
    const v: XY[] = [
      [d * 268, 518],
      [d * 307, 520],
      [d * 336, 526],
      [d * 351, 539],
    ]
    path(f, v, 19, 19, 0x063d50)
    path(f, v, 20, 12, jade)
    path(f, v, 21, 4, gilt)
    bean(f, d * 351, 539, 22, 7, gilt)
    for (let j = 0; j < 3; j++) {
      const u = d * (38 + j * 20)
      f.face(halo(6, 13, 7), u, 513, 21, brass)
      f.face(halo(6, 10, 5), u, 514, 22, jade)
    }
  }
  bean(f, 0, 514, 22, 27, umber, 14)
  bean(f, 0, 514, 23, 24, brass, 14)
  bean(f, 0, 514, 24, 20, 0xda252b, 14)
  paw(f, 0, 514, 25, 16)
  const base = 640 - BASE - 15
  f.box(0, base, 3, 640, 30, 0x271339, 10, 5, gilt, 0x70132d)
  for (let i = 0; i < 14; i++) {
    const x = ((i - 6.5) * STEP) / 2
    f.band(x - 10, base - 8, x + 10, base + 8, 5, 8, 0xbb773a)
    f.band(x - 9, base - 6, x + 9, base + 9, 6, 2, brass)
  }
  return f.build()
}

export function doors() {
  const f = new Carving()
  f.box(0, 0, -6, 95, 185, ink, 10, 9)
  f.box(0, 0, -5, 90, 179, 0x103450, 0, 7, gilt, brass)
  f.gradient(-40, 40, -74, 75, -4, 0x103e59, 0x04727e)
  for (let j = -2; j <= 2; j++) {
    const u = j * 16
    f.band(u, -73, u, 74, -3, 3, 0x0d3142)
    f.band(u - 2, -73, u - 2, 74, -2, 1, 0x0e9b9e)
  }
  for (const d of [-1, 1]) {
    f.box(0, d * 73, 1, 92, 12, 0xc78d37, 0, 2, gilt, umber)
    path(
      f,
      [
        [-35, 55 * d],
        [-35, 41 * d],
        [-22, 41 * d],
        [-22, 54 * d],
        [22, 54 * d],
        [22, 41 * d],
        [35, 41 * d],
        [35, 55 * d],
      ],
      2,
      3,
      0xf6ba62,
    )
  }
  f.face(halo(8, 27), 0, 0, 1, umber)
  f.face(halo(8, 24), 0, 0, 2, gilt)
  f.face(halo(8, 20), 0, 0, 3, coral)
  paw(f, 0, 0, 4, 17)
  return f.build()
}

function tree(f: Carving, x: number, y: number, z: number, s: Season, low: boolean) {
  if (s.night) {
    for (let i = 0; i < 3; i++) {
      const u = x - 30 + i * 29,
        h = i === 1 ? 89 : 58
      f.box(u, y + h * 0.3, z, 7, h * 0.6, 0x492e4d)
      for (let j = 0; j < 3; j++) {
        const v = y + h * (0.2 + j * 0.235),
          w = (0.33 - j * 0.035) * h
        wedge(f, [u - w, v], [u + w, v], [u, v + h * 0.45], z + 1 + j, 0x165478)
        wedge(
          f,
          [u - w * 0.84, v + 5],
          [u + w * 0.84, v + 7],
          [u, v + h * 0.45],
          z + 1.3 + j,
          j % 2 ? 0xabecff : cream,
        )
      }
    }
    return
  }
  if (s.index === 1) {
    for (let i = 0; i < 3; i++) {
      const u = x - 26 + i * 24,
        v = y + 23 + (i % 2) * 19
      f.band(u, y, u + 5, v, z, 4, 0x097e77)
      f.face(halo(9, 25, 8), u, y + 5, z + 1, s.leaves)
      for (let j = -2; j <= 2; j++) {
        const a: XY = [u + 4 + j * 13, v + 28 - Math.abs(j) * 6]
        wedge(f, [u - 9, v - 7], [u + 12, v - 7], a, z + 2 + j * 0.2, j % 2 ? 0xfe4e78 : s.bloom)
        wedge(f, [u + 1, v], [u + 8, v], a, z + 2.5 + j * 0.2, 0xffb4b1)
      }
      f.face(halo(6, 10, 4), u, v - 8, z + 4, gilt)
    }
    return
  }
  path(
    f,
    [
      [x, y],
      [x - 7, y + 34],
      [x + 13, y + 60],
    ],
    z,
    9,
    0x803436,
  )
  path(
    f,
    [
      [x - 4, y + 26],
      [x - 26, y + 45],
      [x - 24, y + 66],
    ],
    z,
    6,
    0x803436,
  )
  for (let i = 0; i < 5; i++) {
    const u = x + [28, -25, 8, -7, 31][i],
      v = y + [42, 48, 68, 54, 57][i]
    f.face(halo(8, 23, 18), u, v, z + 1 + i * 0.4, i % 2 ? s.bloom : s.leaves)
    f.face(halo(7, 19, 13), u, v + 6, z + 1.2 + i * 0.4, i % 2 ? s.leaves : s.bloom)
    if (s.index === 0 && (i < 2 || !low)) blossom(f, u - 4, v + 6, z + 4, 10, 0xfff2d9)
    if (s.index === 2) {
      const a = halo(10, 11, 12, TAU * 0.25).map(([a, b], q): XY => [
        a * (q % 2 ? 0.38 : 1),
        b * (q % 2 ? 0.38 : 1),
      ])
      f.face(a, u, v + 4, z + 4, i % 2 ? gilt : 0xf43d16)
    }
  }
}

// A floating merchant house, garden and waterfall rise together. Since this
// sits behind the physical hopper, solid stones always occlude the scenery.
export function island(s: Season, low: boolean) {
  const f = new Carving(low)
  f.exterior = (rgb) => gardenColor(s, 'pavilion', rgb)
  const floor = 0x065d76
  f.face(halo(12, 117, 33), 0, -19, 0, floor)
  for (let j = 0; j < 7; j++) {
    const x = -89 + j * 30,
      h = [27, 58, 77, 85, 64, 46, 22][j]
    f.face(halo(7, 21, h * 0.53), x, -8 - h * 0.45, 1 + j * 0.2, j % 2 ? 0x3e4781 : 0x493366)
    wedge(f, [x - 14, -18], [x + 6, -16], [x - 2, -h], 3, 0x344e78)
  }
  f.face(halo(14, 117, 24), 0, -6, 4, 0x00627b)
  f.face(halo(14, 115, 21), 0, 0, 5, s.night ? 0xf1fffe : 0x5be793)
  f.face(halo(14, 105, 16), 0, 4, 6, s.night ? 0x96e8fa : 0x19b89c)
  // A narrow stream wraps the front of the island, then spills downward.
  f.face(halo(10, 42, 8), 35, 0, 7, 0x2adff7)
  f.gradient(15, 46, -145, 1, 8, 0x287ed2, 0x63fff7)
  f.gradient(18, 22, -135, -3, 8.5, 0x4199ef, 0xe3faff)
  f.gradient(35, 40, -117, -3, 8.5, 0x4199ef, 0xf3ffff)
  cloud(f, 26, -113, 10, 50, s.haze, s.water)
  cloud(f, -51, -62, 11, 62, s.haze, s.water)
  if (!low) cloud(f, 86, -42, 12, 40, s.haze, s.water)
  const main = s.index === 1 ? 12 : -37
  const floors = s.index === 1 ? 2 : s.index === 2 ? 3 : 2
  for (let j = 0; j < floors; j++) {
    const y = j * 31 + 7,
      w = 86 - j * 18
    f.box(main, y + 16, 13 + j * 2, w, 33, 0x8b1730, 3, 2)
    f.box(main, y + 16, 13.3 + j * 2, w - 9, 28, 0xf1422e)
    f.box(main, y + 16, 13.5 + j * 2, w - 19, 18, 0xffb33e)
    for (let i = -1; i <= 1; i++) {
      const u = main + i * w * 0.23
      f.box(u, y + 16, 13.7 + j * 2, w * 0.16, 15, cream)
      f.band(u + 3, y + 9, u + 3, y + 23, 13.9 + j * 2, 2, brass)
    }
    pagodaRoof(f, main, y + 29, 14 + j * 2, w + 34, 24, s.roof, s.night)
  }
  const finial = 7 + 31 * floors + 18
  f.band(main, finial - 5, main, finial + 17, 22, 4, brass)
  bean(f, main, finial + 15, 23, 6, gilt)
  tree(f, s.index === 1 ? -66 : 62, 3, 24, s, low)
  for (const d of [-1, 1]) {
    const x = main + d * 45
    f.band(x, 10, x, 32, 20, 3, 0xa72816)
    lantern(f, x, 19, 21, 8, s.night)
  }
  return f.build()
}

// Paper lantern in the shape of a carp. The caudal fin has a separate
// range of vertices, so its root stays anchored when the tips flutter.
export function flyingCarp(s: Season, low: boolean) {
  const f = new Carving()
  f.exterior = (rgb) => gardenColor(s, 'koi', rgb)
  for (const d of [-1, 1]) {
    const top: XY = [-96, 36 * d],
      middle: XY = [-82, 10 * d]
    wedge(f, [-40, 1], top, middle, 0, 0xf13431)
    wedge(f, [-46, 3], middle, [-90, -1 * d], 0.4, 0xff8440)
    f.band(-45, 3 * d, -92, 32 * d, 1, 4, gilt)
    f.band(-56, 3 * d, -83, 14 * d, 1.2, 2, cream)
    wedge(f, [-19, 19 * d], [11, 23 * d], [-33, 43 * d], 1, 0xed2b37)
    f.band(-28, 39 * d, -15, 26 * d, 2, 3, gilt)
  }
  const n = low ? 14 : 24
  const body = halo(n, 57, 37)
  f.face(halo(n, 60, 40), 0, -1, -1, 0x5e132a)
  f.face(body, 0, 0, 0, 0xa61b35)
  f.rim(body, 0, 0, 0, 9, 1, 0.93, 0xff481a, 0xffcc50, 0xff3843)
  f.rim(body, 0, 0, 9, 14, 0.93, 0.72, 0xff7821, 0xffb71c, 0xfc411b)
  f.face(halo(n, 41, 27), 0, 0, 14, 0xff8528)
  f.face(halo(n, 41, 12), 8, -16, 16, 0xffd479)
  f.face(halo(n, 29, 26), 24, 1, 18, 0xff9e29)
  for (let j = 0; j < 3; j++) {
    const u = -39 + j * 15
    const l = 19 + j * 5
    path(
      f,
      [
        [u + 3, l],
        [u + 11, l * 0.42],
        [u + 12, 0],
        [u + 8, -l * 0.64],
        [u, -l],
      ],
      17,
      3,
      j % 2 ? cream : gilt,
    )
  }
  for (let j = 0; j < 3; j++) {
    const u = -24 + j * 12
    f.face(halo(7, 5, 4), u, 8 + (j % 2) * 4, 18, 0xff4b2c)
  }
  f.face(halo(9, 19, 10), -12, -10, 19, 0xe02342)
  f.face(halo(9, 15, 7), -9, -9, 20, 0xff6921)
  f.band(-17, -10, -2, -8, 21, 3, gilt)
  bean(f, 31, 6, 21, 14, 0x841537, 14)
  bean(f, 31, 6, 22, 12, 0xfff7ce, 14)
  bean(f, 33, 6, 23, 8, 0x24102a, 12)
  bean(f, 35, 10, 24, 3, cream)
  f.face(halo(8, 7, 4), 20, -9, 21, 0xfe3945)
  path(
    f,
    [
      [39, -7],
      [43, -11],
      [49, -9],
    ],
    23,
    3,
    0x8e1938,
  )
  bean(f, 54, -8, 24, 5, 0xe9333f)
  // Crooked coronet and trailing tassel.
  f.band(5, 35, 30, 30, 19, 9, 0xe37017)
  for (let j = 0; j < 3; j++) {
    const x = 7 + j * 11,
      y = 34 - j * 2
    wedge(f, [x - 6, y], [x + 6, y - 3], [x + 3, y + 12 + (j % 2) * 4], 20, gilt)
    bean(f, x + 3, y + 12 + (j % 2) * 4, 21, 3, cream, 6)
  }
  bean(f, 17, 34, 22, 4, jade)
  f.band(-14, 27, 5, 29, 24, 4, 0xfffbed)
  // Two fine bubbles catch the backlight in the upper window.
  for (const [x, y, r] of [
    [68, 4, 4.8],
    [74, 18, 3],
  ]) {
    f.rim(halo(8, 1), x, y, 0, 1, r, r * 0.55, cream)
  }
  f.band(11, -32, 16, -52, 7, 4, 0xff3b32)
  bean(f, 13, -39, 8, 4, gilt)
  return f.build()
}

export function lanterns(s: Season, low: boolean) {
  const f = new Carving()
  f.exterior = (rgb) => gardenColor(s, 'lamps', rgb)
  lantern(f, -103, 27, 0, 13, s.night)
  lantern(f, 99, 73, 0, 15, s.night)
  lantern(f, 114, -1, 0, 9, s.night)
  if (!low) {
    lantern(f, -116, 95, 0, 8, s.night)
    lantern(f, -88, -37, 0, 7, s.night)
  }
  for (let j = 0; j < (low ? 9 : 20); j++) {
    const x = 113 * Math.cos(j * 2.077),
      y = Math.sin(j * 2.53) * 113 + 19
    const hue = j % 2 ? cream : gilt
    if (s.index === 0 && j % 3 === 0) f.face(halo(6, 5, 3, 0.4), x, y, 2, s.bloom)
    else if (s.index === 3) bean(f, x, y, 2, 2 + (j % 2), cream, 6)
    else {
      f.band(x - 3, y, x + 3, y, 2, 2, hue)
      f.band(x, y - 5, x, y + 5, 2, 2, hue)
    }
  }
  return f.build()
}

export function exhibit(g: Rescue) {
  const p = g.progress,
    a = g.ambient
  const freed = ease((p + 0.11 * clamp(g.cleared / 7) - 0.025) / 0.72)
  const rise = ease((p - 0.15) / 0.72)
  const swish = Math.sin(a * 1.24)
  return {
    islandX: 180 + 5 * Math.sin(a * 1.4),
    islandY: 466 - 95 * freed + 5 * Math.cos(a * 2.35),
    // The skylight sits above the inclined roof, clear of both clocks and
    // all three pulls. Keep a little parallax as the island comes into view.
    fishX: 448 + 15 * swish - 30 * rise,
    fishY: 171 + 9 * rise + 1.9 * Math.sin(a * 2.1),
    fishSize: 0.4 + 0.15 * rise,
    roll: 0.042 * Math.sin(a * 3.1) - 0.023,
    lampX: 180 + 6 * Math.sin(a * 1.2),
    lampY: 449 - 132 * rise + 6 * Math.sin(a * 1.8),
  }
}
