import * as T from 'three'
import { rng, seasonFor, type Season } from '../../core/config'
import type { Level, Stage } from '../../core/types'
import type { MapSpec } from './levels'

const { cos, sin, PI } = Math,
  tau = 2 * PI
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const gold = 0xffbf39,
  cream = 0xffedb1,
  vermilion = 0xea4332,
  chestnut = 0x852035
const mix = (a: number, b: number, t: number) => {
  const channel = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}
type Vertex = T.Vector3
type P = (x: number, y: number, z?: number) => Vertex

// Layered, vertex-painted scenery. Real depth occludes decorations behind
// the playfield. Keeping the color falloff here avoids another post pass.
class Brush {
  readonly pos: number[] = []
  private colors: number[] = []
  private c = new T.Color()
  private v(p: Vertex, paint: number) {
    this.c.setHex(paint)
    this.pos.push(p.x, p.y, p.z)
    this.colors.push(this.c.r, this.c.g, this.c.b)
  }
  tri(a: Vertex, b: Vertex, c: Vertex, top: number, bottom = top) {
    this.v(a, top)
    this.v(b, bottom)
    this.v(c, bottom)
  }
  strip(a: Vertex, b: Vertex, c: Vertex, d: Vertex, top: number, bottom = top) {
    this.v(a, top)
    this.v(b, top)
    this.v(c, bottom)
    this.v(a, top)
    this.v(c, bottom)
    this.v(d, bottom)
  }
  disk(p: P, x: number, y: number, z: number, w: number, h: number, c: number, edge = c, n = 10) {
    const center = p(x, y, z)
    const rim = (a: number) => p(x + w * cos(a), y + h * sin(a), z)
    for (let j = 0; j < n; j++) this.tri(center, rim((j * tau) / n), rim(((j + 1) * tau) / n), c, edge)
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    return g
  }
}
const material = () =>
  new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false, fog: false })

// Preserve circular lanterns even when the board stretches on a tablet.
// Coordinates are camera-relative. Positive local z always faces the viewer.
const lens = 2000
function anchor(k: Stage, cx: number, cy: number, d: number, s = 1): P {
  const scale = d / lens
  const x = (cx - 360) * k.stretch,
    y = 640 - cy
  return (u, v, z = 0) => new T.Vector3((x + u * s) * scale, (y - v * s) * scale, -d + z * s * scale)
}

export function guardianSpot(spec: MapSpec) {
  if (spec.towers === 1) return { x: 563, y: 227, s: 1.06 }
  const boss = spec.rooms[spec.boss]
  if (spec.towers === 2) {
    if (spec.rooms.length % 2 === 1) return { x: boss.x < 360 ? 511 : 204, y: 184, s: 0.89 }
    return { x: boss.x > 360 ? 319 : 387, y: 169, s: 0.65 }
  }
  const vacant = spec.rooms.length % 3
  if (vacant === 1) return { x: boss.x < 360 ? 514 : 206, y: 179, s: 0.77 }
  if (vacant === 2) return { x: spec.rooms[boss.id - 1].x < 360 ? 565 : 155, y: 183, s: 0.65 }
  return { x: boss.x < 360 ? 459 : 261, y: 151, s: 0.53 }
}

function horizon(k: Stage, b: Brush, art: Season, spec: MapSpec) {
  const random = rng(37149 + art.chapter)
  const extent = k.width * 0.5 + 360,
    h = Math.max(1200, k.height * 0.5 + 290)
  const ink = [0x173950, 0x0d3a4d, 0x342039, 0x171544][art.index]
  const water = mix(ink, art.water, 0.42)
  const base = mix(ink, art.haze, 0.56)
  const p = anchor(k, 360, 0, 7140)
  const sky: [number, number][] = [
    [-h, mix(ink, art.sky, 0.25)],
    [0, mix(ink, art.sky, 0.72)],
    [384, base],
    [765, mix(ink, art.water, 0.37)],
    [1200, ink],
    [1280 + h, mix(ink, 0x0e1229, 0.58)],
  ]
  for (let i = 1; i < sky.length; i++) {
    const [a, u] = sky[i - 1],
      [z, v] = sky[i]
    b.strip(p(-extent, a), p(extent, a), p(extent, z), p(-extent, z), u, v)
  }
  const spot = guardianSpot(spec)
  const sun = anchor(k, spot.x, spot.y, 3990, spot.s)
  const glow = art.night ? 0xffefd6 : art.index === 2 ? 0xffb147 : 0xfff3ca
  b.disk(sun, 0, 0, 0, 129, 129, glow, mix(art.sky, base, 0.57), 36)
  b.disk(sun, 0, 0, 5, 104, 104, cream, glow, 38)
  if (art.night) b.disk(sun, 31, -19, 11, 91, 91, mix(ink, art.sky, 0.44), mix(ink, art.haze, 0.39), 38)
  if (art.night) {
    const veil = anchor(k, 360, 0, 6210)
    for (const i of [0, 1]) {
      const r = (v: number, j: number) => veil(v, 216 + 70 * i + 69 * sin(v / 168 + i) + j)
      for (let j = 0; j < 17; j++) {
        const u = -extent + (j * extent * 2) / 17,
          v = u + (extent * 2) / 17
        b.strip(r(u, -144), r(v, -144), r(v, 0), r(u, 0), mix(art.sky, ink, 0.6), i ? 0x33788b : 0x6a54a5)
      }
    }
  }
  // Three receding ridgelines. Gaps between peaks frame the market bridges.
  for (let layer = 0; layer < 3; layer++) {
    const step = [136, 175, 211][layer]
    const color = mix(base, ink, 0.28 + layer * 0.225)
    const foot = 538 + 153 * layer
    const ridge = anchor(k, 360, foot, 5820 - layer * 420)
    const n = Math.ceil(extent / step)
    for (let i = -n; i <= n; i++) {
      const x = i * step + step * 0.16 * layer
      const y = -106 - random() * 167
      const top = x + step * (random() - 0.44) * 0.71
      const width = step * (0.49 + random() * 0.47)
      const left = ridge(x - width, 23),
        right = ridge(x + width, 23)
      const a = ridge(top - 27, y, 14),
        c = ridge(top + 23, y + 13, 13),
        center = ridge(x + 8, 26, 75)
      b.strip(a, c, right, center, color, mix(color, water, 0.61))
      b.tri(a, center, left, mix(color, base, 0.25), mix(color, water, 0.66))
      b.tri(ridge(top - 4, y - 22, 15), a, c, mix(color, art.haze, 0.23), color)
    }
  }
  for (let j = 0; j < (k.quality === 'low' ? 6 : 12); j++) {
    const x = 360 + ((j % 2 ? 1 : -1) * (115 + random() * (extent - 220))) / k.stretch
    const y = 562 + random() * 336
    const tint = mix(ink, water, 0.5)
    pagoda(
      b,
      anchor(k, x, y, 4820 - j * 14, 0.48 + random() * 0.33),
      art,
      2,
      k.quality === 'low' || j % 2 === 0,
      tint,
      0.77,
    )
  }
  // Cloud scrolls, including the curled end with a fine warm edge.
  for (let i = 0; i < (k.quality === 'low' ? 6 : 12); i++) {
    const p = anchor(
      k,
      360 + (((i * 163 + 37) % 904) - 452) / k.stretch,
      205 + ((i * 241) % 918),
      4320 - i * 12,
      0.72 + (i % 3) * 0.26,
    )
    const dir = i % 2 ? 1 : -1
    const color = mix(base, art.haze, 0.28)
    const path = (n: number, w: number) => {
      const t = n / 18,
        a = t * 2.6 * PI,
        r = 36 * (1 - t) + 2
      return p(
        dir * (cos(a + PI * 0.5) * (r + w) - (n === 0 ? 110 : 0)),
        sin(a + PI * 0.5) * (r + w) * 0.62,
        4 * t,
      )
    }
    for (let j = 0; j < 18; j++)
      b.strip(
        path(j, 0),
        path(j + 1, 0),
        path(j + 1, 7 - j * 0.33),
        path(j, 7 - j * 0.33),
        color,
        mix(color, art.haze, 0.52),
      )
  }
  for (let i = 0; i < 42; i++) {
    const point = anchor(k, random() * 760 - 20, 63 + random() * 870, 4180 + i)
    const r = 1.3 + random() * 3
    b.strip(
      point(-r, 0),
      point(0, -r * 2),
      point(r, 0),
      point(0, r * 2),
      art.night ? cream : art.haze,
      art.bloom,
    )
  }
  // The brass pennants frame the board without crossing a power label.
  for (const sign of [-1, 1]) {
    const edge = anchor(k, 360 + sign * 379, 84, 4080)
    const t = (j: number, h: number, z = 0) =>
      edge(-sign * j * 32, 38 + 29 * sin((PI * j) / 8) - j * 9 + h, z)
    for (let i = 0; i < 8; i++) {
      b.strip(t(i, 0), t(i + 1, 0), t(i + 1, 3), t(i, 3), 0x813136, 0xffb257)
      if (i % 2 === 1)
        b.tri(
          t(i + 0.56, 27, 3),
          t(i + 0.11, 2, 1),
          t(i + 0.82, 1, 1),
          art.bloom,
          i % 4 === 1 ? art.accent : 0xf19a22,
        )
      else b.tri(t(i + 0.5, 19, 3), t(i + 0.14, 1, 2), t(i + 0.81, 1, 2), 0xffec87, art.roof)
    }
  }
}

function pagoda(b: Brush, p: P, art: Season, tiers: number, low: boolean, mist: number, strength: number) {
  const color = (c: number) => mix(c, mist, strength)
  const ink = color(0x241e36),
    brick = color(0xa62439),
    rim = color(gold)
  const roof = color(art.roof),
    tile = color(mix(art.roof, 0x132848, 0.6))
  const cap = color(art.night ? art.bloom : mix(art.roof, 0xfeffbf, 0.34))
  const lit = color(0xffd675)
  let base = 0
  for (let floor = 0; floor < tiers; floor++) {
    const w = 95 - floor * 14,
      wall = w * 0.625,
      h = 51 - floor * 4,
      y = base - h
    b.strip(p(-wall, y, -9), p(wall, y, -9), p(wall, base, -9), p(-wall, base, -9), ink, brick)
    for (let i = -1; i <= 1; i++) {
      const x = wall * i * 0.615,
        a = wall * 0.192
      b.strip(
        p(x - a, y + 9, -4),
        p(x + a, y + 9, -4),
        p(x + a, base - 8, -4),
        p(x - a, base - 8, -4),
        lit,
        color(0xf0772e),
      )
      if (!low) {
        b.strip(p(x - 1, y + 8), p(x + 1, y + 8), p(x + 1, base - 7), p(x - 1, base - 7), brick)
        b.strip(p(x - a, y + 19), p(x + a, y + 19), p(x + a, y + 21), p(x - a, y + 21), brick)
      }
    }
    for (const dir of [-1, 1]) {
      b.strip(
        p(dir * (wall - 7), y, 2),
        p(dir * (wall + 2), y, 2),
        p(dir * (wall + 2), base, 2),
        p(dir * (wall - 7), base, 2),
        brick,
        color(art.accent),
      )
      const edge = (v: number, j: number) => p(dir * w * v, y + j - 23 * v ** 4, 10 - v * 18)
      const peak = (v: number) =>
        p(dir * w * (0.45 * v + 0.37 * v ** 3), y - 38 + 18 * v ** 0.63 - 5 * v ** 6, -14)
      const n = low ? 4 : 8
      for (let i = 0; i < n; i++) {
        const u = i / n,
          v = (i + 1) / n
        b.strip(peak(u), peak(v), edge(v, -6), edge(u, -6), i % 2 ? roof : cap, tile)
        b.strip(edge(u, -6), edge(v, -6), edge(v, -2), edge(u, -2), cap, rim)
        b.strip(edge(u, -2), edge(v, -2), edge(v, 5), edge(u, 5), rim, brick)
      }
      b.tri(p(dir * w * 1.025, y - 30, 2), edge(1, 5), edge(0.88, -5), rim, color(0xd77828))
      if (!low) b.disk(p, dir * w * 0.818, y + 12, 8, 5, 9, lit, color(art.accent), 8)
    }
    b.strip(
      p(-wall - 8, base - 7, 11),
      p(wall + 8, base - 7, 11),
      p(wall + 8, base + 2, 11),
      p(-wall - 8, base + 2, 11),
      rim,
      tile,
    )
    base = y - 31
  }
  b.tri(p(0, base - 34, 5), p(9, base, 6), p(-9, base, 6), color(cream), rim)
  b.disk(p, 0, base - 19, 8, 6, 6, color(cream), rim, 8)
}

function island(b: Brush, p: P, art: Season, low: boolean, levels: number) {
  const deep = mix(art.roof, 0x121630, 0.69),
    jade = mix(art.roof, art.water, 0.57)
  const leaves = art.leaves,
    glow = art.bloom
  const n = low ? 9 : 14
  const water = mix(art.water, 0x6efff7, 0.48)
  // The long curtain is behind the pavilion, its center ribbon in front.
  for (let i = 0; i < 3; i++) {
    const x = -78 + 16 * i,
      width = 12 + 4 * i,
      h = 164 + ((i * 57) % 138)
    b.strip(
      p(x, 1, 6),
      p(x + width, 1, 6),
      p(x + width - 3, h, 2),
      p(x - 4, h, 2),
      i === 1 ? 0x83fff2 : water,
      mix(art.water, deep, 0.63),
    )
  }
  const ring = (i: number, r: number, y: number) =>
    p(cos((i * tau) / n) * r, y + sin((i * tau) / n) * r * 0.225, sin((i * tau) / n) * r * 0.49)
  for (let i = 0; i < n; i++) {
    const j = i + 1
    b.strip(ring(i, 121, 8), ring(j, 121, 8), ring(j, 94, 51), ring(i, 94, 51), i % 2 ? jade : art.roof, deep)
    b.tri(p(17, 107), ring(i, 94, 51), ring(j, 94, 51), deep, i % 3 ? art.roof : deep)
    b.strip(
      ring(i, 121, 2),
      ring(j, 121, 2),
      ring(j, 121, 11),
      ring(i, 121, 11),
      mix(jade, 0xffffbd, 0.55),
      jade,
    )
    b.tri(p(0, 1), ring(i, 121, 2), ring(j, 121, 2), art.water, jade)
  }
  pagoda(b, p, art, levels, low, deep, 0.18)
  for (const dir of [-1, 1]) {
    const x = dir * 93
    b.strip(p(x - 3, -41, 25), p(x + 4, -41, 25), p(x + 11, 5, 26), p(x, 5, 26), chestnut, deep)
    for (let j = 0; j < 3; j++) {
      const u = x + (j - 1) * 17,
        v = -27 - (j === 1 ? 19 : j * 5)
      b.disk(p, u, v, 29 + j * 3, 22, 19, leaves, mix(leaves, deep, 0.37), low ? 7 : 12)
      b.disk(p, u - 4, v - 8, 30 + j * 3, 17, 11, glow, leaves, low ? 6 : 9)
      if (!low) b.disk(p, u + 8, v - 6, 36 + j * 3, 4, 4, cream, glow, 6)
      if (art.night) {
        b.tri(p(u - 3, v + 22, 45), p(u - 9, v + 2, 46), p(u + 3, v + 2, 46), art.sky, glow)
        b.tri(p(u + 8, v + 12, 45), p(u + 3, v + 2, 46), p(u + 13, v + 2, 46), art.sky, glow)
      } else if (art.index === 1) {
        for (let a = -1; a <= 1; a++)
          b.tri(
            p(u, v - 3, 45),
            p(u + 7 * a - 5, v - 16 + 3 * a * a, 47),
            p(u + 7 * a + 4, v - 16 + 3 * a * a, 47),
            cream,
            glow,
          )
      } else if (art.index === 2) {
        for (let a = -1; a <= 1; a++)
          b.tri(
            p(u + 12 * a, v - 24 + 6 * a * a, 48),
            p(u - 5, v - 8, 46),
            p(u + 5, v - 8, 46),
            cream,
            art.accent,
          )
      }
    }
  }
  b.strip(p(33, 25, 74), p(48, 25, 74), p(44, 147, 51), p(32, 147, 51), 0x98fff1, mix(water, deep, 0.67))
}

function viaduct(b: Brush, p: P, art: Season, length: number, height: number, low: boolean) {
  const edge = mix(art.roof, 0xffd46a, 0.4),
    dark = mix(art.roof, 0x161239, 0.59)
  const curve = (t: number, y: number, z: number) =>
    p(length * t, height * t - 44 * sin(t * PI) + y, z + sin(t * PI) * 25)
  const n = low ? 12 : 18
  for (let i = 0; i < n; i++) {
    const u = i / n,
      w = (i + 1) / n
    b.strip(curve(u, -4, 5), curve(w, -4, 5), curve(w, 12, 5), curve(u, 12, 5), edge, dark)
    b.strip(curve(u, -3, 5), curve(w, -3, 5), curve(w, 1, 5), curve(u, 1, 5), 0xf29449)
    b.strip(curve(u, -28, 5), curve(w, -28, 5), curve(w, -25, 5), curve(u, -25, 5), 0xba4d36)
    b.strip(
      curve(u, -31, 6),
      curve(u + 0.009, -31, 6),
      curve(u + 0.009, 0, 6),
      curve(u, 0, 6),
      0xffcb63,
      chestnut,
    )
    if (i % 3 === 1)
      b.strip(
        curve(u, 9, -8),
        curve(u + 0.015, 9, -8),
        curve(u + 0.015, 115, -8),
        curve(u, 115, -8),
        dark,
        mix(dark, art.water, 0.31),
      )
    if (i % 2 === 1) {
      const tassel = (x: number, y: number, z = 0) => curve(u + x / length, -34 + y, 18 + z)
      b.disk(tassel, 0, 0, 0, 6, 9, gold, vermilion, 7)
      b.strip(tassel(-4, -8, 3), tassel(4, -8, 3), tassel(4, -11, 3), tassel(-4, -11, 3), cream)
    }
  }
}

// A ribbed silk carp, seen in three-quarter profile. The eye, gills, fins
// and fluted tail live on the lantern surface, not on a HUD sprite.
function carp(k: Stage, art: Season) {
  const b = new Brush(),
    low = k.quality === 'low'
  const p: P = (x, y, z = 0) => new T.Vector3(x, -y, z)
  const ring = [
    [-73, 6, 4],
    [-66, 2, 22],
    [-47, 0, 37],
    [-21, -1, 45],
    [6, -1, 41],
    [27, -2, 30],
    [49, -4, 14],
    [58, -3, 10],
  ]
  const n = low ? 12 : 20
  const profile = (i: number, a: number) => {
    const [x, y, r] = ring[i]
    return p(x, y + sin(a) * r, cos(a) * r * 0.96)
  }
  const colors = [0xff6527, 0xff7924, 0xff9929, 0xff6b15, 0xff8f1f, 0xff5928, 0xffae2e]
  for (let j = 0; j < n; j++) {
    const a = (j * tau) / n,
      z = ((j + 1) * tau) / n
    for (let i = 0; i < ring.length - 1; i++) {
      const tint = (u: number) => {
        const y = sin(u)
        return y > 0.36
          ? mix(0xffc63e, cream, clamp((y - 0.36) / 0.64))
          : mix(colors[i], 0xdc2330, clamp(-y) * 0.86)
      }
      b.strip(profile(i, a), profile(i + 1, a), profile(i + 1, z), profile(i, z), tint(a), tint(z))
    }
    b.tri(p(-75, 6), profile(0, a), profile(0, z), cream)
  }
  // The gold lattice follows the curvature of the paper. Offset slightly to
  // keep highlights independent of the polygon count on low-end phones.
  for (let i = 3; i <= 6; i++) {
    const [x, y, r] = ring[i]
    const rib = (j: number, w: number) => {
      const a = (j / 8 - 0.5) * 2.65
      return p(x + cos(a) * 0.35 + w, y + r * sin(a), 2 + r * cos(a) * 0.965)
    }
    for (let j = 0; j < 8; j++)
      b.strip(rib(j, 0), rib(j, 2), rib(j + 1, 2), rib(j + 1, 0), 0xffb729, 0xffd65e)
  }
  // Flowing dorsal fin and oversized pearl eye, each catching the sunrise.
  b.strip(p(-10, -40), p(21, -55), p(15, -38), p(1, -31), cream, 0xff4a25)
  b.tri(p(39, -44), p(14, -30), p(33, -18), gold, 0xd72139)
  b.disk(p, -52, 13, 39, 10, 6, 0xff7c77, 0xff5752, 11)
  b.disk(p, -47, -7, 38, 16, 17, cream, 0xffc541, 18)
  b.disk(p, -47, -7, 39, 14, 15, 0xfff9e7, 0xfff4b3, 18)
  b.disk(p, -50, -7, 40, 10, 12, 0x44304c, 0x301b3f, 16)
  b.disk(p, -53, -12, 41, 4, 4, 0xffffff, 0xfff6cd, 9)
  b.disk(p, -45, -4, 41, 2, 2, 0xffde8f)
  b.disk(p, -72, 7, 11, 7, 5, cream, 0xf78942)
  b.tri(p(-28, 12, 46), p(6, 11, 47), p(19, 30, 43), 0xffec7e, 0xc72534)
  b.tri(p(-28, 12, 47), p(12, 19, 48), p(12, 34, 43), 0xffa227, 0xf03735)
  b.tri(p(-25, 14, 48), p(12, 22, 49), p(15, 26, 48), cream, gold)
  // Reuse the licensed crown as a crooked finial on the ceremonial fish.
  const crown = k.geometry('prop_crown_imperial', true)
  const position = crown.getAttribute('position')
  const size = position.count
  const tilt = new T.Vector3(0, 0, 1)
  const vertices: Vertex[] = []
  for (let i = 0; i < size; i++) {
    const v = new T.Vector3().fromBufferAttribute(position, i).multiplyScalar(23)
    v.applyAxisAngle(tilt, 0.19)
    v.add(new T.Vector3(-33, 35, 17))
    vertices.push(v)
  }
  const at = (i: number) => vertices[crown.index?.getX(i) ?? i]
  for (let i = 0; i < (crown.index?.count ?? position.count); i += 3) {
    const a = at(i),
      q = at(i + 1),
      r = at(i + 2)
    b.tri(a, q, r, a.z > 17 ? 0xffef82 : 0xff9b11, a.y < 42 ? 0xd75716 : gold)
  }
  b.disk(p, -32, -46, 39, 4, 5, cream, art.accent, 7)
  // Silk tassel and double tail are driven by separate local modes, so the
  // ribbon tips trail the body instead of rotating like a rigid prop.
  const tassel = b.pos.length / 3
  b.strip(p(-17, 36, 12), p(-14, 36, 12), p(-14, 71, 12), p(-17, 71, 12), 0x93302d, gold)
  b.disk(p, -15, 46, 17, 6, 6, cream, 0xe77a18, 9)
  b.disk(p, -15, 58, 17, 5, 5, art.bloom, art.accent, 9)
  b.tri(p(-15, 60, 15), p(-23, 81, 15), p(-9, 79, 15), 0xffc223, 0xff432e)
  const tail = b.pos.length / 3
  for (const side of [-1, 1]) {
    const v = (t: number, e: number) => {
      const x = 45 + 66 * t + 13 * sin(t * PI) * e
      const y = -4 + side * (5 + 51 * t - 11 * t ** 2 + 9 * sin(t * tau) + e * (6 + sin(PI * t) * 19))
      return p(x, y, 3 + e * 7 * sin(PI * t))
    }
    for (let i = 0; i < 9; i++) {
      const a = i / 9,
        z = (i + 1) / 9
      b.strip(v(a, -1), v(z, -1), v(z, 0.3), v(a, 0.3), 0xf02040, 0xff6d21)
      b.strip(v(a, 0.3), v(z, 0.3), v(z, 0.87), v(a, 0.87), 0xff8d17, 0xffda44)
      b.strip(v(a, 0.87), v(z, 0.87), v(z, 1), v(a, 1), cream, 0xffcc4c)
    }
  }
  b.disk(p, 46, -3, 19, 6, 15, cream, 0xffb425, 10)
  const geo = b.build()
  const pos = geo.getAttribute('position') as T.BufferAttribute
  const base = pos.array.slice() as Float32Array
  pos.setUsage(T.DynamicDrawUsage)
  const mesh = new T.Mesh(geo, material())
  mesh.name = 'tower:guardian-carp'
  mesh.frustumCulled = false
  function swim(time: number, charge: number) {
    for (let i = tassel; i < pos.count; i++) {
      const j = 3 * i,
        x = base[j],
        y = base[j + 1],
        z = base[j + 2]
      const u = clamp((x - 44) / 68),
        s = clamp((-y - 36) / 43)
      if (i < tail) pos.setXYZ(i, x + sin(time * 2.7 - s * 1.4) * s * 10, y, z)
      else
        pos.setXYZ(
          i,
          x,
          y + sin(time * 3.6 - 2.2 * u) * u * (8 + 7 * charge),
          z + cos(time * 3.6 - u * 1.38) * u * 23,
        )
    }
    pos.needsUpdate = true
  }
  return { mesh, swim }
}

function paperLamp(low: boolean) {
  const b = new Brush()
  const seq = [
    [-1.58, 0.21, 0xe8371f],
    [-0.99, 0.095, 0xff9821],
    [-0.96, 0.48, 0x8e2434],
    [-0.77, 0.48, 0xffc340],
    [-0.54, 0.77, 0xf34523],
    [0.05, 0.89, 0xffb128],
    [0.55, 0.76, 0xf14820],
    [0.78, 0.48, 0xffc446],
    [0.99, 0.48, 0xbc3b32],
  ]
  const n = low ? 6 : 9
  const v = (row: number, i: number) =>
    new T.Vector3(cos((i * tau) / n) * seq[row][1], seq[row][0], sin((i * tau) / n) * seq[row][1])
  for (let j = 0; j < n; j++) {
    const tint = (i: number) => mix(seq[i][2], j % 2 ? 0xffe762 : 0xde2320, j % 2 ? 0.13 : 0.25)
    for (let i = 0; i < seq.length - 1; i++)
      b.strip(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), tint(i), tint(i + 1))
  }
  return b.build()
}

export function cloudMarket(k: Stage, spec: MapSpec, level: Level) {
  const art = seasonFor(level),
    low = k.quality === 'low'
  const backdrop = new T.Group()
  backdrop.name = 'tower:cloud-market'
  backdrop.position.copy(k.camera.position)
  backdrop.quaternion.copy(k.camera.quaternion)
  k.group.add(backdrop)
  const brush = new Brush()
  horizon(k, brush, art, spec)
  // The near shops are positioned around the four touch columns, not in
  // front of them. Only the ink silhouettes of the city cross behind the HUD.
  const single = spec.towers === 1
  const width = k.stretch
  viaduct(brush, anchor(k, 28, 541, 4110), art, 660 * width, 121, low)
  viaduct(brush, anchor(k, 58, 985, 4050), art, 635 * width, -96, low)
  const homes = [
    [single ? 75 : 27, single ? 532 : 523, 0.86, 2],
    [single ? 651 : 702, 738, 0.92, 2],
    [single ? 457 : 370, 1099, 1.18, 2],
    [single ? 178 : 137, 1238, 1.06, 1],
    [single ? 678 : 662, 1190, 1.05, 2],
  ]
  for (const sign of [-1, 1]) {
    if (k.width > 930) homes.push([360 + sign * 458, 434, 1.28, 3])
    if (k.width > 1410) homes.push([360 + sign * 567, 922, 1.33, 2])
  }
  homes.forEach(([x, y, s, n], j) => island(brush, anchor(k, x, y, 3800 - j * 55, s), art, low, n))
  const backdropMesh = new T.Mesh(brush.build(), material())
  backdropMesh.name = 'tower:sky'
  backdropMesh.userData.season = art.index
  backdropMesh.userData.stalls = homes.length
  backdropMesh.renderOrder = -9
  backdrop.add(backdropMesh)

  const spot = guardianSpot(spec)
  const fish = carp(k, art)
  const location = anchor(k, spot.x, spot.y, 3030)(-12, 0)
  backdrop.add(fish.mesh)
  const beads = new T.InstancedMesh(paperLamp(low), material(), low ? 8 : 13)
  beads.name = 'tower:lantern-procession'
  beads.frustumCulled = false
  beads.instanceMatrix.setUsage(T.DynamicDrawUsage)
  backdrop.add(beads)
  const lamp = new T.Object3D()
  const color = new T.Color()
  const count = beads.instanceMatrix.count
  const posts = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const spread = i < 2 ? 0 : (i * 53) % 117
    const x = 360 + side * (325 - spread),
      y = i === 0 ? 315 : i === 1 ? 429 : 951 - ((i * 157) % 613)
    return anchor(k, x, y, 3120 + i * 8)(0, 0)
  })
  let progress = 0,
    observed = false,
    previous = 0
  return function sync(t: number, target: number, dt: number, reduce: boolean) {
    const aim = clamp(target)
    if (!observed || reduce) progress = aim
    else progress += (aim - progress) * (1 - Math.exp(-Math.min(0.8, Math.max(0, dt, t - previous)) * 8))
    observed = true
    previous = t
    const pulse = reduce ? 0 : sin(2.5 * t)
    const scale = (spot.s * 3030) / lens
    fish.mesh.position.copy(location)
    fish.mesh.position.y += scale * (7 * pulse + progress * 8)
    fish.mesh.position.x -= scale * (7 * progress + 3 * sin(1.4 * t))
    fish.mesh.rotation.set(0.04 * cos(1.8 * t), 0.09 * sin(1.7 * t), 0.055 * pulse - 0.058, 'YXZ')
    fish.mesh.scale.setScalar(scale * (1 + progress * 0.086))
    fish.mesh.userData.charge = progress
    fish.swim(t, progress)
    beads.count = 0
    for (let i = 0; i < count; i++) {
      const u = i < 2 ? 1 : ease((progress - ((i - 2) * 0.81) / (count - 2) - 0.08) / 0.095)
      if (u <= 0.001) continue
      const v = posts[i]
      lamp.position.copy(v)
      lamp.position.y += u * (i < 2 ? 0 : 109) + sin(1.72 * t + i * 1.03) * 9
      lamp.position.x += cos(t * 1.5 + i * 4.01) * 9
      lamp.rotation.set(0, 0.63 * i, 0.16 * sin(t * 1.9 + i * 4))
      lamp.scale.setScalar((i < 2 ? 31 : 13 + (i % 4) * 3) * u)
      lamp.updateMatrix()
      beads.setMatrixAt(beads.count, lamp.matrix)
      color.setRGB(1 + progress * 0.37, 0.83 + progress * 0.28, i % 2 ? 1 : 0.68)
      beads.setColorAt(beads.count++, color)
    }
    beads.instanceMatrix.needsUpdate = true
    if (beads.instanceColor) beads.instanceColor.needsUpdate = true
  }
}
