import * as T from 'three'
import { gems } from './grid'

// All silhouettes use local coordinates with +Y up. Build the cut edges,
// inset faces and highlights in a single geometry, once, when the room mounts.
export type XY = [number, number]
type XYZ = [number, number, number]
type Hue = T.ColorRepresentation
const TAU = Math.PI * 2

export function halo(n: number, rx: number, ry = rx, turn = 0): XY[] {
  return Array.from({ length: n }, (_, i) => [
    rx * Math.cos(turn + (TAU * i) / n),
    ry * Math.sin(turn + (TAU * i) / n),
  ])
}

function rounded(w: number, h: number, r: number, n: number): XY[] {
  const pts: XY[] = []
  r = Math.max(0, Math.min(r, 0.49 * w, 0.49 * h))
  if (!r)
    return [
      [w / 2, h / 2],
      [-w / 2, h / 2],
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
    ]
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? 1 : -1) * (w / 2 - r),
      y = (i <= 1 ? 1 : -1) * (h / 2 - r)
    for (let j = 0; j <= n; j++) {
      const a = ((i + j / n) * TAU) / 4
      pts.push([x + r * Math.cos(a), y + r * Math.sin(a)])
    }
  }
  return pts
}

// Emblems remain distinguishable without colour. The same profiles are
// shared with the software fallback.
export const icons: XY[][] = [
  [
    [22, 10],
    [21, 16],
    [17, 20],
    [10, 21],
    [5, 20],
    [0, 15],
    [-5, 20],
    [-10, 21],
    [-17, 20],
    [-21, 16],
    [-22, 10],
    [-21, 4],
    [-16, -4],
    [0, -19],
    [16, -4],
    [21, 4],
  ],
  [
    [24, 3],
    [15, 17],
    [-15, 17],
    [-24, 3],
    [0, -21],
  ],
  halo(16, 1).map(([x, y]) => {
    const r = 22 - 41 * x * x * y * y
    return [x * r, y * r]
  }),
  halo(10, 1, 1, TAU / 4).map(([x, y], i) => [x * (i % 2 ? 12 : 25), y * (i % 2 ? 12 : 25)]),
]

const palette: Hue[][] = [
  ['#6b032c', '#b90434', '#ff1744', '#ff6982', '#ffdaae', '#ff3456', '#b00839'],
  ['#082383', '#004bdf', '#0b92ff', '#69deff', '#e0ffff', '#21beff', '#0438ad'],
  ['#02482e', '#048939', '#00cf65', '#67ff80', '#eaffbe', '#00e888', '#008c4e'],
  ['#8d3500', '#e77b05', '#ffb609', '#fff169', '#fffec3', '#ffda1e', '#e76700'],
]

// A room is a sequence of independent carvings. The writer borrows at
// most one workspace, immutable results own separate, exact-sized slices.
let bench: { positions: Float32Array; colors: Float32Array } | undefined
export class Carving {
  private positions: Float32Array
  private colors: Float32Array
  private written = 0
  private color = new T.Color()
  private reserve() {
    if (!this.positions.length) throw Error('A sealed carving cannot be modified')
    if (this.written + 9 <= this.positions.length) return
    const pos = new Float32Array(this.positions.length * 2)
    const tint = new Float32Array(pos.length)
    pos.set(this.positions)
    tint.set(this.colors)
    this.positions = pos
    this.colors = tint
  }
  private corner(p: XYZ, shade: T.Color) {
    const at = this.written
    const v = this.positions,
      c = this.colors
    v[at] = p[0]
    v[at + 1] = p[1]
    v[at + 2] = p[2]
    c[at] = shade.r
    c[at + 1] = shade.g
    c[at + 2] = shade.b
    this.written += 3
  }
  constructor(private readonly shallow = false) {
    this.positions = bench?.positions ?? new Float32Array(576)
    this.colors = bench?.colors ?? new Float32Array(576)
    bench = undefined
  }
  exterior?: (rgb: number, z: number) => number
  private pigment(hue: Hue, z: number): Hue {
    return this.exterior
      ? this.exterior(typeof hue === 'number' ? hue : this.color.set(hue).getHex(), z)
      : hue
  }
  tri(a: XYZ, b: XYZ, c: XYZ, hue: Hue) {
    this.reserve()
    const h = this.color.set(this.pigment(hue, a[2]))
    this.corner(a, h)
    this.corner(b, h)
    this.corner(c, h)
  }
  gradient(left: number, right: number, bottom: number, top: number, z: number, low: Hue, high: Hue) {
    const a: XYZ = [left, bottom, z],
      b: XYZ = [right, bottom, z],
      c: XYZ = [right, top, z],
      d: XYZ = [left, top, z]
    const base = new T.Color(this.pigment(low, z)),
      cap = new T.Color(this.pigment(high, z))
    this.reserve()
    this.corner(a, base)
    this.corner(b, base)
    this.corner(c, cap)
    this.reserve()
    this.corner(a, base)
    this.corner(c, cap)
    this.corner(d, cap)
  }
  face(shape: XY[], x: number, y: number, z: number, hue: Hue) {
    // A flat convex cap needs no central vertex. Retain the centre fan for
    // hearts, lotus petals and other shapes that turn back on themselves.
    const size = shape.length
    if (
      shape.every(([ax, ay], i) => {
        const [bx, by] = shape[(i + 1) % size],
          [cx, cy] = shape[(i + 2) % size]
        return (bx - ax) * (cy - by) > (by - ay) * (cx - bx)
      })
    ) {
      const start: XYZ = [x + shape[0][0], y + shape[0][1], z]
      for (let i = 1; i < size - 1; i++) {
        const a = shape[i],
          b = shape[i + 1]
        this.tri(start, [x + a[0], y + a[1], z], [x + b[0], y + b[1], z], hue)
      }
      return
    }
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i],
        b = shape[(i + 1) % shape.length]
      this.tri([x, y, z], [x + a[0], y + a[1], z], [x + b[0], y + b[1], z], hue)
    }
  }
  rim(
    shape: XY[],
    x: number,
    y: number,
    from: number,
    to: number,
    a: number,
    b: number,
    hue: Hue,
    glint?: Hue,
    shade?: Hue,
  ) {
    const outer = shape.map(([u, v]): XYZ => [x + u * a, y + v * a, from])
    const inner = shape.map(([u, v]): XYZ => [x + u * b, y + v * b, to])
    for (let i = 0; i < shape.length; i++) {
      const j = (i + 1) % shape.length
      const dy = shape[j][1] - shape[i][1],
        dx = shape[j][0] - shape[i][0]
      const brightness = (-dx - 0.37 * dy) / (Math.hypot(dx, dy) || 1)
      const h = brightness > 0.55 && glint ? glint : brightness < -0.4 && shade ? shade : hue
      this.tri(outer[i], outer[j], inner[i], h)
      this.tri(inner[i], outer[j], inner[j], h)
    }
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tint: Hue,
    d = 0,
    r = 0,
    light?: Hue,
    dark?: Hue,
  ) {
    const path = rounded(w, h, r, 1)
    // Slim enamel inlays use a raised face with a painted edge at phone
    // scale. Deep timbers retain the extruded sides that can face the lens.
    if (d && (!this.shallow || d >= 16)) this.rim(path, x, y, z - d, z, 1, 1, tint, light, dark)
    this.face(path, x, y, z, tint)
    if (light)
      this.band(x - w * 0.5 + r, y + h * 0.5 - 1, x + w * 0.5 - r, y + h * 0.5 - 1, z + 0.4, 2, light)
    if (dark) this.band(x - w * 0.5 + r, y - h * 0.5 + 2, x + w * 0.5 - r, y - h * 0.5 + 2, z + 0.4, 4, dark)
  }
  band(ax: number, ay: number, bx: number, by: number, z: number, w: number, hue: Hue) {
    const s = (w * 0.5) / (Math.hypot(bx - ax, by - ay) || 1),
      dx = (ay - by) * s,
      dy = (bx - ax) * s
    const a: XYZ = [ax - dx, ay - dy, z],
      b: XYZ = [bx - dx, by - dy, z],
      c: XYZ = [bx + dx, by + dy, z],
      d: XYZ = [ax + dx, ay + dy, z]
    this.tri(a, b, c, hue)
    this.tri(a, c, d, hue)
  }
  stud(x: number, y: number, z: number, r = 6) {
    this.face(halo(6, r), x, y, z, '#47200e')
    this.face(halo(6, r * 0.82), x, y + 1.7, z + 0.5, '#eca648')
    this.band(x - r * 0.46, y + 1.4, x + r * 0.15, y + 3.6, z + 1, 1.8, '#fff9ae')
  }
  build() {
    if (!this.positions.length) throw Error('Carving already sealed')
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(this.positions.slice(0, this.written), 3))
    g.setAttribute('color', new T.BufferAttribute(this.colors.slice(0, this.written), 3))
    g.computeVertexNormals()
    if (this.positions.length <= 73728 && (!bench || bench.positions.length < this.positions.length)) {
      bench = { positions: this.positions, colors: this.colors }
      // Do not leave the builder pointing at the workspace it just returned.
      this.positions = this.colors = new Float32Array(0)
    }
    return g
  }
}

export function jewel(i: number, low: boolean, medium = false) {
  const f = new Carving(),
    p = palette[i]
  const body = rounded(85, 85, 16, low ? 1 : medium ? 2 : 3)
  // Tiles never turn over. A continuous outer bevel replaces the buried
  // base and the concentric facets on a 40 px gem.
  if (low) f.rim(body, 0, 0, -7, 3, 1, 0.74, p[2], p[3], p[1])
  else {
    if (!medium) f.rim(body, 0, 0, -12, -6, 1, 0.98, p[1], p[2], p[0])
    f.rim(body, 0, 0, -6, 1, medium ? 1 : 0.98, 0.86, p[2], p[3], p[1])
    f.rim(body, 0, 0, 1, 3, 0.86, 0.74, p[3], p[4], p[2])
  }
  f.face(
    body.map(([x, y]) => [x * 0.74, y * 0.74]),
    0,
    0,
    3,
    gems[i],
  )
  const icon = low && i === 0 ? icons[0].filter((_v, j) => ![1, 4, 6, 9].includes(j)) : icons[i]
  if (low || medium) f.rim(icon, 0, 0, 3.2, 9, 1.08, 0.78, p[6], p[4], p[1])
  else {
    f.rim(icon, 0, 0, 3.2, 4.5, 1.13, 1, p[6], p[1], p[4])
    f.rim(icon, 0, 0, 4.5, 9, 1, 0.78, p[5], p[4], p[6])
  }
  f.face(
    icon.map(([x, y]) => [x * 0.78, y * 0.78]),
    0,
    0,
    9,
    p[5],
  )
  if (i === 1) {
    f.tri([-18, 2, 9.2], [0, -16, 9.2], [-5, 2, 9.2], p[2])
    f.tri([0, -16, 9.2], [18, 2, 9.2], [5, 2, 9.2], p[3])
    f.tri([-5, 2, 9.2], [5, 2, 9.2], [0, 12, 9.2], p[4])
  }
  f.band(-25, 28, -10, 28, 5, 3.8, '#fffffc')
  f.face(halo(6, 3), -30, 24, 5, '#fff')
  return f.build()
}

// Interlocking timber and metal straps in one relief. Do not build a
// separate solid plank, cap and full bolt for every few pixels of wood.
function reliefCrate(reinforced: boolean, low: boolean) {
  const f = new Carving(true)
  const rim = rounded(85, 84, 7, 1)
  f.rim(rim, 0, 0, -12, 1, 1, 0.88, 0x973b0f, 0xffc167, 0x73270b)
  f.box(0, 0, 1, 75, 75, 0x914216)
  for (let i = -1; i < 2; i++) f.box(i * 21, 0, 2, 19, 65, i ? 0xc96317 : 0xe58027)
  for (const side of [-1, 1]) {
    f.box(33 * side, 0, 3, 10, 76, 0xf4a959)
    f.box(0, 33 * side, 4, 76, 11, 0xffc269)
    f.band(-30, -30 * side, 30, 30 * side, 4.2, 13, 0x783008)
    f.band(-30, -30 * side, 30, 30 * side, 4.6, 8, 0xffc767)
    if (!low) f.band(-35, 33 * side + 4, 35, 33 * side + 4, 5, 2, 0xffefa2)
    if (reinforced) {
      f.box(23 * side, 0, 7, 13, 83, 0x475875)
      f.box(23 * side + 1, 0, 8, 7, 83, 0xb8cbe6)
    }
    for (const end of [-1, 1]) {
      const x = side * (reinforced ? 23 : 32)
      if (low) f.face(halo(4, 4.3), x, 32 * end, 9, 0x743617)
      else f.stud(x, 32 * end, 9, 4.5)
    }
  }
  if (!reinforced) {
    f.band(5, 38, -7, 13, 8, 4.8, 0x46220b)
    f.band(-7, 13, 4, 12, 8, 4.8, 0x46220b)
    f.band(4, 12, -8, -18, 8, 4.7, 0x46220b)
  }
  return f.build()
}

export function crate(reinforced: boolean, low = false, medium = false) {
  if (low || medium) return reliefCrate(reinforced, low)
  const f = new Carving()
  f.box(0, 0, -2, 85, 84, '#883e12', 14, 7, '#f7ac52', '#51200c')
  for (let i = -1; i <= 1; i++)
    f.box(i * 22, 0, 0, 20, 74, i ? '#ce6920' : '#e07f27', 2, 2, '#ffc464', '#74340a')
  for (const s of [-1, 1]) {
    f.box(33 * s, 0, 4, 11, 78, '#f5af5d', 6, 1, '#fff0a6', '#8d401d')
    f.box(0, 33 * s, 5, 78, 12, '#f5af5d', 7, 2, '#fff0a6', '#8d401d')
    f.band(-30, -30 * s, 30, 30 * s, 5.1, 13, '#763408')
    f.band(-30, -30 * s, 30, 30 * s, 5.3, 10, '#ffc764')
    for (const d of [-1, 1]) f.stud(33 * s, 33 * d, 6, 4.5)
  }
  if (reinforced) {
    for (const d of [-1, 1]) {
      f.box(23 * d, 0, 9, 12, 83, '#485674', 3, 2, '#b0d1fb', '#1a1d34')
      f.box(23 * d + 1, 0, 10, 6, 83, '#a5b4c7')
      for (const s of [-1, 1]) f.stud(d * 23, s * 31, 11, 4)
    }
  } else {
    f.band(5, 38, -7, 13, 8, 4.8, '#46220b')
    f.band(-7, 13, 4, 12, 8, 4.8, '#46220b')
    f.band(4, 12, -8, -18, 8, 4.7, '#46220b')
  }
  return f.build()
}

export function booster(low = false) {
  const f = new Carving(low)
  for (const s of [-1, 1]) {
    const x = 23 * s,
      y = -22
    f.face(
      [
        [0, 21],
        [-7, 8],
        [-12, -12],
        [12, -12],
        [8, 7],
      ],
      x,
      y,
      4,
      '#d41956',
    )
    f.band(x - 6, -32, x + 6, -32, 5, 4, '#ffcc18')
  }
  f.box(0, -26, 5, 23, 14, '#4b4168', 12, 3, '#fbffff', '#413546')
  f.box(0, -4, 10, 34, 45, '#fdf7ff', 19, 5, '#fff', '#ffcb32')
  f.box(10, -4, 11, 6, 40, '#a7bdfb', 0, 2)
  f.box(0, -15, 12, 35, 9, '#ee2142', 2, 1, '#ff8472', '#b80834')
  f.tri([-21, 15, 12], [21, 15, 12], [0, 40, 12], '#ff304b')
  f.tri([4, 15, 13], [21, 15, 13], [0, 40, 13], '#b30837')
  f.band(-17, 16, 1, 37, 13, 3, '#fff397')
  f.face(halo(10, 10), 0, 4, 14, '#12397b')
  f.face(halo(10, 7), 0, 4, 15, '#24dfff')
  f.face(halo(7, 3), -3, 7, 16, '#fff')
  return f.build()
}

export function pin(low: boolean, span = false) {
  const extension = span ? 350 : 0
  const f = new Carving(low)
  const ring = halo(low ? 12 : 28, 1)
  f.box(144 + extension / 2, 0, -2, 246 + extension, 25, '#8f3d00', 12, 6)
  f.box(144 + extension / 2, 2, 1, 246 + extension, 20, '#ffaa00', 3, 6, '#fff46e', '#cf5201')
  f.box(144 + extension / 2, 5, 3, 236 + extension, 8, '#ffdd00')
  f.box(150 + extension / 2, 7, 4, 216 + extension, 3, '#fffab1')
  f.box(44, 0, 5, 24, 31, '#ffb300', 9, 5, '#ffff98', '#b7490a')
  f.box(44, 4, 6, 13, 18, '#ffe45e', 0, 2)
  for (let i = 0; i < 3; i++) f.box(61 + 11 * i, 1, 4, 5, 19, '#df7500')
  if (!low) f.rim(ring, 0, 0, -8, -1, 34, 35, '#753909')
  f.rim(ring, 0, 0, -1, 4, 35, 32, '#fb8d00', '#ffdc24', '#a44500')
  f.rim(ring, 0, 0, 4, 9, 32, 24, '#ffbd00', '#fff086', '#f67d00')
  f.rim(ring, 0, 0, 9, 6, 24, 19, '#ffec51', '#ffbd00', '#ffffb2')
  f.rim(ring, 0, 0, 6, -9, 19, 18, '#81350a', '#c86100', '#fff165')
  return f.build()
}

export function piston() {
  const f = new Carving()
  // Distinct facets keep each tooth visible against the timber.
  f.box(103, 0, -57, 153, 45, '#5e6f83', 28, 5, '#c6dfec', '#233247')
  for (let j = 0; j < 4; j++) f.box(54 + 37 * j, 0, -55, 6, 44, '#c6deed')
  f.box(5, 0, -33, 46, 242, '#4e5a72', 36, 4, '#cbd5ec', '#282c41')
  f.box(0, 0, -26, 30, 228, '#232024', 7, 3)
  for (let i = 0; i < 7; i++) {
    const y = i * 30 - 84
    f.band(-14, y + 8, 14, y - 5, -24, 12, '#ffc700')
  }
  f.box(-21, 0, -22, 13, 230, '#adbdcf', 44, 3, '#e1ecfc', '#2f3b4b')
  f.box(-22, 0, -20, 4, 224, '#f4fbff')
  for (const s of [-1, 1]) f.stud(1, s * 108, -19, 7)
  for (let j = -2; j <= 2; j++) {
    const y = j * 45
    const a: XYZ = [-28, y + 22, -21],
      b: XYZ = [-28, y - 22, -21],
      c: XYZ = [-28, y, 3],
      tip: XYZ = [-85, y, -12]
    f.tri(tip, c, a, '#e9faff')
    f.tri(tip, b, c, '#99aecd')
    f.band(-84, y, -28, y + 2, 4, 1.8, '#fff')
    f.band(-28, y - 18, -28, y + 18, 4, 3, '#526383')
  }
  return f.build()
}
