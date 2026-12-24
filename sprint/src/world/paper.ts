import * as T from 'three'
import { floatGarden } from './flowers'
import type { Season } from '../core/config'
type V = [number, number, number]
const { sin, cos, abs, PI, pow, max, min } = Math
const tau = PI * 2
const cream = 0xfff1bf,
  red = 0xd92034,
  gold = 0xffb328,
  honey = 0xffdb60,
  ink = 0x452447
// Build a diorama in a single material. Separate motion attributes keep
// the lanterns and pennants alive without a draw for each paper scale.
export class Paper {
  private points: Float32Array
  private rgb: Float32Array
  private motions: Float32Array
  private indices: Uint32Array
  private vertices = 0
  private used = 0
  private origin: V = [0, 0, 0]
  private scale = 1
  private dir = 1
  private yaw = 0
  private phase = 0
  private type = 0
  private value = 0
  private depth = 0
  private sn = 0
  private cs = 1
  constructor(
    public low: boolean,
    readonly s: Season,
    readonly rand: () => number,
    capacity = low ? 3072 : 24576,
  ) {
    this.points = new Float32Array(capacity * 3)
    this.rgb = new Float32Array(capacity * 3)
    this.motions = new Float32Array(capacity * 4)
    this.indices = new Uint32Array(capacity * 3)
  }
  refine(f: () => void) {
    const before = this.low
    this.low = false
    try {
      f()
    } finally {
      this.low = before
    }
  }
  get faces() {
    return this.used / 3
  }
  // A single contiguous buffer per stream. Large panoramas expand only
  // while being built. No temporary coordinate or colour arrays per vertex.
  private morePoints() {
    const expand = (old: Float32Array) => {
      const next = new Float32Array(old.length * 2)
      next.set(old)
      return next
    }
    this.points = expand(this.points)
    this.rgb = expand(this.rgb)
    this.motions = expand(this.motions)
  }
  cluster(x: number, y: number, z: number, scale: number, fn: () => void, sign = 1, yaw = 0, travel = 0) {
    const { origin, dir } = this,
      lastScale = this.scale,
      a = this.yaw,
      depth = this.depth
    this.origin = this.place(x, y, z)
    this.scale *= scale
    this.dir *= sign
    this.yaw += yaw
    this.sn = sin(this.yaw)
    this.cs = cos(this.yaw)
    if (travel) this.depth = travel
    fn()
    this.origin = origin
    this.scale = lastScale
    this.dir = dir
    this.yaw = a
    this.sn = sin(a)
    this.cs = cos(a)
    this.depth = depth
  }
  fx(type: number, phase: number, value: number, fn: () => void) {
    const t = this.type,
      v = this.value,
      p = this.phase
    this.type = type
    this.phase = phase
    this.value = value
    fn()
    this.type = t
    this.phase = p
    this.value = v
  }
  private place(x: number, y: number, z: number): V {
    const s = this.scale
    return [
      this.origin[0] + (x * this.dir * this.cs + z * this.sn) * s,
      this.origin[1] + y * s,
      this.origin[2] + (z * this.cs - x * this.dir * this.sn) * s,
    ]
  }
  point(x: number, y: number, z: number, color: number, light = 1) {
    const i = this.vertices++
    const j = i * 3
    if (j === this.points.length) this.morePoints()
    const dx = x * this.dir,
      s = this.scale
    this.points[j] = this.origin[0] + (dx * this.cs + z * this.sn) * s
    this.points[j + 1] = this.origin[1] + y * s
    this.points[j + 2] = this.origin[2] + (z * this.cs - dx * this.sn) * s
    this.rgb[j] = min(1, ((color >> 16) / 255) * light)
    this.rgb[j + 1] = min(1, (((color >> 8) & 255) / 255) * light)
    this.rgb[j + 2] = min(1, ((color & 255) / 255) * light)
    const m = i * 4
    this.motions[m] = this.type
    this.motions[m + 1] = this.phase
    this.motions[m + 2] = this.value
    this.motions[m + 3] = this.depth
    return i
  }
  tri(a: number, b: number, c: number) {
    if (this.used + 3 > this.indices.length) {
      const next = new Uint32Array(this.indices.length * 2)
      next.set(this.indices)
      this.indices = next
    }
    this.indices[this.used++] = a
    this.indices[this.used++] = b
    this.indices[this.used++] = c
  }
  band(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c)
    this.tri(c, d, a)
  }
  quad(a: V, b: V, c: V, d: V, color: number, bright = 1, dark = bright) {
    this.band(
      this.point(a[0], a[1], a[2], color, bright),
      this.point(b[0], b[1], b[2], color, bright),
      this.point(c[0], c[1], c[2], color, dark),
      this.point(d[0], d[1], d[2], color, dark),
    )
  }
  patch(x: number, y: number, z: number, w: number, h: number, c: number, angle = 0) {
    const u = cos(angle) * w * 0.5,
      v = sin(angle) * w * 0.5,
      du = sin(angle) * h * 0.5,
      dv = cos(angle) * h * 0.5
    this.quad(
      [x - u - du, y - v + dv, z],
      [x + u - du, y + v + dv, z],
      [x + u + du, y + v - dv, z],
      [x - u + du, y - v - dv, z],
      c,
      1.03,
      0.94,
    )
  }
  line(a: V, b: V, width: number, c: number) {
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]),
      w = width * 0.5
    const dx = -sin(t) * w,
      dy = cos(t) * w
    this.quad(
      [a[0] + dx, a[1] + dy, a[2]],
      [b[0] + dx, b[1] + dy, b[2]],
      [b[0] - dx, b[1] - dy, b[2]],
      [a[0] - dx, a[1] - dy, a[2]],
      c,
    )
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const l = x - w * 0.5,
      r = x + w * 0.5,
      t = y + h * 0.5,
      b = y - h * 0.5,
      f = z + d * 0.5,
      o = z - d * 0.5
    this.quad([l, t, f], [r, t, f], [r, b, f], [l, b, f], color, 0.93, 1.03)
    this.quad([l, t, o], [r, t, o], [r, t, f], [l, t, f], color, 1.23, 1.11)
    this.quad([l, t, o], [l, t, f], [l, b, f], [l, b, o], color, 0.9, 0.82)
    this.quad([r, t, f], [r, t, o], [r, b, o], [r, b, f], color, 0.71, 0.66)
  }
  disc(x: number, y: number, z: number, rx: number, ry: number, c: number, n = 10) {
    const start = this.vertices
    for (let i = 0; i < n; i++) {
      const t = (i * tau) / n
      this.point(x + sin(t) * rx, y + cos(t) * ry, z, c, 0.95 + 0.07 * cos(t))
      if (i >= 2) this.tri(start, start + i - 1, start + i)
    }
  }
  // Shaped stacks of ellipses describe cliffs, bowls, trees and lantern silk.
  lathe(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    profile: [number, number, number, number][],
    steps: number,
    offset = 0,
  ) {
    const start = this.vertices
    for (let j = 0; j < profile.length; j++) {
      const [dy, r, c, value] = profile[j]
      for (let i = 0; i < steps; i++) {
        const a = (tau * i) / steps + offset
        const p = this.point(
          x + w * r * sin(a),
          y + dy,
          z + d * r * cos(a),
          c,
          value * (1 + 0.106 * cos(a + 0.93)),
        )
        if (j) {
          const q = i === steps - 1 ? start + j * steps : p + 1
          this.band(p, q, q - steps, p - steps)
        }
      }
    }
  }
  puff(x: number, y: number, z: number, w: number, h: number, d: number, color: number, n = 7, rows = 4) {
    const start = this.vertices
    for (let j = 0; j <= rows; j++) {
      const v = (PI * j) / rows - PI / 2,
        s = sin(v),
        u = cos(v)
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n,
          dx = u * sin(a),
          dz = u * cos(a)
        const l = 0.747 + 0.18 * s + 0.145 * Math.max(0, -dx * 0.68 + dz * 0.82 + s * 0.58) + 0.09 * max(0, s)
        const p = this.point(x + w * dx, y + h * s, z + d * dz, color, l)
        if (j === 0) continue
        const q = i === n - 1 ? start + j * n : p + 1
        if (j > 1) this.tri(p, q - n, p - n)
        if (j < rows) this.tri(p, q, q - n)
      }
    }
  }
  lantern(x: number, y: number, z: number, w: number, seed: number, special = false) {
    const { low } = this
    this.cluster(x, y, z, w, () =>
      this.fx(1, seed, 0, () => {
        const col = special ? 0xff9224 : 0xff2e35
        this.patch(0, 0.8, 0, 0.054, 0.52, 0x753622)
        if (!low) {
          this.lathe(
            0,
            0,
            0,
            0.593,
            0.54,
            [
              [0.61, 0.48, red, 0.9],
              [0.409, 0.89, col, 1.09],
              [0, 1, col, 1.14],
              [-0.34, 0.923, 0xff5420, 1.14],
              [-0.605, 0.48, red, 0.94],
            ],
            10,
          )
          for (const v of [-1, 1]) this.box(0, 0.59 * v, 0, 0.68, 0.11, 0.64, gold)
          this.patch(0, -0.92, 0, 0.17, 0.54, 0xffab13)
          this.patch(0.018, -1.23, 0, 0.276, 0.158, 0xf63232)
          this.disc(0, 0, 0.556, 0.245, 0.24, cream, 8)
          this.disc(0.01, -0.01, 0.576, 0.114, 0.11, gold, 7)
          for (const s of [-1, 1]) {
            this.patch(0.345 * s, 0, 0.463, 0.045, 0.87, 0xff9919, s * 0.021)
          }
        } else {
          this.disc(0, 0, 0, 0.606, 0.66, col, 7)
          this.patch(0, 0.57, 0.026, 0.56, 0.127, honey)
          this.patch(0, -0.848, 0, 0.173, 0.496, honey)
        }
      }),
    )
  }
  roof(x: number, y: number, z: number, w: number, color: number) {
    const n = this.low ? 4 : 9
    this.cluster(x, y, z, w, () => {
      for (let side = 0; side < 4; side++) {
        this.cluster(
          0,
          0,
          0,
          1,
          () => {
            const eave = (u: number) => pow(abs(u), 3.55) * 0.136
            function run(h: number, r: number, rise: number, i: number): V {
              const u = (i * 2) / n - 1
              return [u * r, h + eave(u) * rise, r * (1 - 0.095 * abs(u))]
            }
            for (let i = 0; i < n; i++) {
              const l = run(0.024, 1, 1, i),
                r = run(0.024, 1, 1, i + 1)
              const lb = run(-0.083, 0.95, 0.88, i),
                rb = run(-0.083, 0.95, 0.88, i + 1)
              const hi = run(0.304, 0.52, 0.19, i),
                hj = run(0.304, 0.52, 0.19, i + 1)
              const ridge = run(0.024 - 0.036, 1.01, 1.02, i)
              const joist = run(0.024 - 0.036, 1.01, 1.02, i + 1)
              this.quad(l, r, joist, ridge, gold, 1.15, 0.95)
              this.quad(ridge, joist, rb, lb, 0x76273b)
              if (this.low) {
                this.quad(hi, hj, r, l, color, 1.23, 0.81)
              } else {
                const mx = run(0.107, 0.768, 0.49, i),
                  my = run(0.107, 0.768, 0.49, i + 1)
                this.quad(hi, hj, my, mx, color, i % 2 ? 1.31 : 1.22, 0.98)
                this.quad(mx, my, r, l, color, 1.03, i % 2 ? 0.91 : 0.79)
                const lift = (p: V, dx: number): V => [p[0] + dx, p[1] + 0.013, p[2] + 0.01]
                this.quad(lift(hi, 0), lift(hi, 0.013), lift(mx, 0.018), lift(mx, 0), 0x7ae6bb)
                this.quad(lift(mx, 0), lift(mx, 0.018), lift(l, 0.018), lift(l, 0), 0x3db8a9)
              }
            }
          },
          1,
          (side * PI) / 2,
        )
      }
      if (!this.low)
        for (const u of [-1, 1])
          for (const v of [-1, 1]) this.puff(u * 0.985, 0.154, v * 0.911, 0.04, 0.056, 0.04, honey, 6, 3)
    })
  }
  pagoda(x: number, y: number, z: number, w: number, stories: number, turn: number) {
    const { s, low } = this
    this.cluster(
      x,
      y,
      z,
      w,
      () => {
        let dy = 0,
          size = 1
        for (let j = 0; j < stories; j++) {
          const h = 0.672 * size
          this.box(0, dy + h * 0.5, 0, 1.405 * size, h, 1.407 * size, 0xe9593d)
          this.box(0, dy + 0.06 * size, 0, 1.54 * size, 0.125 * size, 1.55 * size, 0xdd253b)
          const columns = low ? 3 : 5
          for (const side of low ? [0] : [0, 1, 3]) {
            this.cluster(
              0,
              dy,
              0,
              size,
              () => {
                for (let i = 0; i < columns; i++) {
                  const x = ((i - (columns - 1) * 0.5) * 1.27) / columns
                  this.patch(x, 0.349, 0.71, 1.09 / columns, 0.398, 0x4a294a)
                  this.fx(2, 0.08 + 0.81 * this.rand(), 0, () => {
                    this.patch(x, 0.322, 0.715, 1.026 / columns, 0.293, 0xffec98)
                  })
                  if (!low) {
                    this.patch(x, 0.367, 0.723, 0.022, 0.323, 0xb4512a)
                    this.patch(x, 0.419, 0.729, 1.15 / columns, 0.028, 0xd16428)
                  }
                }
                if (!low && side === 0) {
                  this.box(0, 0.19, 0.793, 1.71, 0.059, 0.066, gold)
                  for (let h = -4; h <= 4; h++)
                    this.box(h * 0.197, 0.117, 0.776, 0.044, 0.18, 0.043, 0xb8202b)
                }
              },
              1,
              (side * PI) / 2,
            )
          }
          this.roof(0, dy + h, 0, 1.08 * size, s.roof)
          if (!low && j === 0)
            for (const dir of [-1, 1])
              this.lantern(dir * 0.893 * size, dy + 0.443 * size, 1.03 * size, 0.181 * size, j + dir * 1.32)
          dy += h + 0.21 * size
          size *= 0.776
        }
        this.lathe(
          0,
          dy,
          0,
          size * 0.88,
          size * 0.88,
          [
            [0, 0.93, s.roof, 1.09],
            [size * 0.526, 0.087, s.roof, 1.14],
            [size * 0.61, 0, gold, 1.18],
          ],
          low ? 4 : 8,
          PI * 0.25,
        )
        this.puff(
          0,
          dy + 0.645 * size,
          0,
          0.092 * size,
          0.173 * size,
          0.092 * size,
          gold,
          low ? 4 : 6,
          low ? 2 : 4,
        )
      },
      1,
      turn,
    )
  }
  blossom(x: number, y: number, z: number, r: number, season = this.s.index) {
    const { s, low } = this
    this.cluster(x, y, z, r, () => {
      this.box(0, 0.32, 0, 0.156, 0.86, 0.15, 0x823331)
      for (let i = 0; i < (low ? 3 : 7); i++) {
        const a = i * 2.4,
          dist = i === 0 ? 0 : 0.416 + i * 0.022,
          dx = sin(a) * dist,
          dy = 0.81 + (i === 0 ? 0.41 : this.rand() * 0.196),
          dz = cos(a) * dist
        const m = 0.47 + this.rand() * 0.173
        if (season === 3) {
          this.lathe(
            dx,
            dy,
            dz,
            m,
            m,
            [
              [-0.376, 1, s.roof, 0.93],
              [-0.233, 0.967, 0xd3ebff, 1],
              [0.45, 0.05, 0xfffdf1, 1.03],
            ],
            low ? 5 : 8,
          )
        } else {
          this.puff(
            dx,
            dy,
            dz,
            m,
            m * (season === 2 ? 1.07 : 0.89),
            m,
            i % 3 ? s.leaves : s.bloom,
            low ? 5 : 8,
            low ? 2 : 4,
          )
          if (!low && i % 2 === 0)
            this.puff(
              dx - 0.084,
              dy + 0.23,
              dz + 0.32,
              m * 0.63,
              m * 0.53,
              m * 0.41,
              season === 1 ? 0xd2f552 : s.bloom,
              6,
              3,
            )
        }
      }
    })
  }
  cloud(x: number, y: number, z: number, r: number, c: number) {
    this.cluster(x, y, z, r, () => {
      this.puff(0, 0, 0, 1.32, 0.315, 0.61, c, this.low ? 6 : 10, this.low ? 2 : 4)
      this.puff(-0.44, 0.217, 0.037, 0.48, 0.479, 0.49, c, this.low ? 5 : 8, this.low ? 2 : 4)
      this.puff(0.219, 0.23, 0, 0.621, 0.65, 0.577, c, this.low ? 5 : 8, this.low ? 2 : 4)
    })
  }
  island(x: number, y: number, z: number, w: number, index: number, stories: number, move = 0) {
    const { s, low } = this
    this.cluster(
      x,
      y,
      z,
      w,
      () => {
        this.lathe(
          0,
          0,
          0,
          1,
          0.825,
          [
            [0.084, 0, 0x89d04f, 1.11],
            [0.026, 1, s.index === 3 ? 0xf0fcff : 0x59c688, 1.03],
            [-0.17, 0.946, 0x389d84, 1],
            [-0.24, 0.824, 0xa26966, 1],
            [-0.762, 0.618, 0x806497, 0.91],
            [-1.3, 0.205, 0x455590, 0.92],
            [-1.42, 0.01, 0x315482, 0.8],
          ],
          low ? 7 : 13,
          index,
        )
        const special = move ? index === 1 || index === 4 : index === 3 || index === 0
        if (special) this.cluster(0, 0.05, 0, 0.875, () => floatGarden(this))
        else if (stories > 0) this.pagoda(0.077, 0.06, 0, 0.545, stories, index % 2 ? 0.28 : -0.23)
        for (let i = -1; i <= 1; i += 2) this.blossom(i * 0.665, 0.036, 0.18, 0.363 + this.rand() * 0.083)
        const xc = index % 2 ? 0.28 : -0.16
        const ribbon = (x: number, width: number, c: number, fx: number) => {
          this.fx(fx, index, 0.4, () => {
            this.quad(
              [x, 0.068, 0.76],
              [x + width, 0.068, 0.79],
              [x + width * 1.38, -2.13, 0.935],
              [x - 0.044, -2.13, 0.924],
              c,
              1.21,
              0.84,
            )
          })
        }
        ribbon(xc, 0.224, 0x59dcff, 3)
        ribbon(xc + 0.017, 0.047, 0xcafffb, 3)
        if (!low) {
          ribbon(xc + 0.17, 0.019, cream, 3)
          this.cloud(-0.44, -0.693, 0.49, 0.704, s.night ? 0x8d8fda : 0xdffffe)
          this.cloud(0.61, -0.857, 0.41, 0.56, s.night ? 0x9699dd : 0xf5feff)
        }
      },
      1,
      0,
      move,
    )
  }
  // The lantern is a ribbed ellipsoid with overlapping lacquer scales, carved
  // fins, string lights, jade eye settings and a silhouette inspired by a koi.
  carp(x: number, y: number, z: number, w: number, dir: number, phase: number, travel = 0) {
    const { low } = this
    this.cluster(
      x,
      y,
      z,
      w,
      () => {
        this.fx(4, phase, 0, () => {
          this.puff(0, 0, 0, 0.985, 0.697, 0.566, 0xff6623, low ? 10 : 24, low ? 6 : 13)
          this.puff(-0.187, -0.174, 0.013, 0.828, 0.552, 0.559, 0xffe1a5, low ? 9 : 21, low ? 4 : 11)
          this.puff(-0.448, 0.033, 0.009, 0.667, 0.677, 0.604, 0xff762d, low ? 9 : 20, low ? 5 : 12)
          for (const v of low ? [1] : [1, -1]) {
            this.disc(-0.608, 0.082, v * 0.618, 0.246, 0.248, ink, low ? 8 : 18)
            this.disc(-0.608, 0.082, v * 0.627, 0.218, 0.219, 0xffea96, low ? 8 : 18)
            this.disc(-0.631, 0.092, v * 0.634, 0.158, 0.171, ink, low ? 6 : 17)
            this.disc(-0.682, 0.166, v * 0.644, 0.062, 0.059, 0xfffbf0, 7)
            this.disc(-0.399, -0.13, v * 0.616, 0.105, 0.066, 0xff4860, 7)
            if (!low)
              for (const q of [-1, 1])
                this.line(
                  [-0.407 + 0.047 * q, -0.156, v * 0.626],
                  [-0.383 + 0.047 * q, -0.092, v * 0.626],
                  0.009,
                  cream,
                )
          }
          this.puff(-1.06, -0.108, 0, 0.142, 0.102, 0.25, 0xff3544, low ? 5 : 11, low ? 3 : 6)
          this.puff(-1.04, -0.194, 0, 0.105, 0.088, 0.211, red, low ? 5 : 8, low ? 3 : 5)
          const arc = (
            u: number,
            rad: number,
            h: number,
            from: number,
            to: number,
            shade: number,
            zx: number,
          ) => {
            const max = low ? 6 : 12
            let p: V | undefined
            for (let i = 0; i <= max; i++) {
              const a = from + ((to - from) * i) / max
              const x = u + rad * cos(a),
                yy = h + rad * sin(a)
              const q: V = [x, yy, zx + 0.56 * sqrt(max0(1 - x * x - (yy * yy) / 0.51))]
              if (p) this.line(p, q, 0.024, shade)
              p = q
            }
          }
          for (let j = 0; j < (low ? 1 : 3); j++)
            for (let i = 0; i < 3; i++)
              arc(
                0.116 + 0.25 * i + (j % 2) * 0.07,
                0.145,
                0.009 + (j - 1) * 0.182,
                -1.33,
                1.33,
                0xffce49,
                0.045,
              )
          for (let k = 0; k < (low ? 2 : 5); k++) {
            const u = 0.141 * k + 0.19
            this.line(
              [u, 0.54, 0.038],
              [u + 0.24, 0.914 - 0.066 * k, 0.041],
              0.226 - 0.032 * k,
              k % 2 ? 0xf74b1c : 0xff8a14,
            )
          }
          // A tiny crooked crown with raised gold beads echoes the original cat.
          this.patch(-0.469, 0.687, 0, 0.512, 0.094, honey, -0.113)
          for (let j = -1; j <= 1; j++) {
            const xx = -0.484 + j * 0.25,
              dy = j === 0 ? 1.015 : 0.915 - j * 0.024
            this.tri(
              this.point(xx - 0.173, 0.653, 0.019, gold),
              this.point(xx + 0.165, 0.651, 0.017, gold),
              this.point(xx - 0.043, dy, 0.02, honey),
            )
            this.disc(xx - 0.043, dy, 0.024, 0.065, 0.065, 0xfff188, low ? 5 : 9)
          }
          this.disc(-0.488, 0.73, 0.038, 0.07, 0.072, 0x1ac9ca, 7)
          for (const a of [-1, 1]) {
            this.line([a * 0.45, -0.469, 0], [a * 0.283, -0.95, 0], 0.021, 0x853743)
          }
          this.patch(0, -0.971, 0, 0.688, 0.15, 0xa73231)
          this.patch(0, -0.91, 0.02, 0.815, 0.058, 0xffda54)
          if (!low)
            for (const value of [-1, 0, 1]) this.patch(value * 0.191, -1.121, 0, 0.045, 0.24, 0xf84942)
          this.puff(0.874, 0, 0.005, 0.155, 0.269, 0.193, 0xf83832, low ? 5 : 9, low ? 2 : 5)
        })
        // Soft cloth with two independent tail lobes, animated in the vertex pass.
        for (let s of [-1, 1]) {
          const n = low ? 5 : 11
          let last = -1
          for (let i = 0; i <= n; i++) {
            const r = i / n
            this.fx(4, phase, r, () => {
              const envelope = 0.37 * pow(max(0, sin(r * PI)), 0.79) + 0.015
              const x = 0.771 + 0.857 * r,
                y = r * r * 0.54 + 0.17 * r + 0.064
              const left = this.point(x + 0.179 * envelope, s * (y - envelope * 0.72), 0.026, 0xff3035, 1)
              this.point(x, s * y, 0.16 * sin(r * PI), i % 3 ? 0xffae27 : honey)
              this.point(x - 0.116 * envelope, s * (y + 0.731 * envelope), 0.018, 0xff3c2f)
              if (i) for (let b = 0; b < 2; b++) this.band(last + b, last + b + 1, left + b + 1, left + b)
              last = left
            })
          }
        }
        this.fx(4, phase, 0.31, () => {
          this.puff(0.105, -0.223, 0.583, 0.33, 0.152, 0.103, 0xff353e, low ? 6 : 12, low ? 3 : 5)
          if (!low)
            for (let k = 0; k < 3; k++)
              this.line([-0.13, -0.192, 0.68], [0.334, -0.186 - k * 0.059, 0.675], 0.024, 0xffc919)
        })
      },
      dir,
      0.18 * dir,
      travel,
    )
  }
  geo() {
    const geo = new T.BufferGeometry()
    const attribute = (a: Float32Array, stride: number) => {
      const used = this.vertices * stride
      return new T.BufferAttribute(used < a.length * 0.82 ? a.slice(0, used) : a.subarray(0, used), stride)
    }
    geo.setAttribute('position', attribute(this.points, 3))
    geo.setAttribute('color', attribute(this.rgb, 3))
    geo.setAttribute('thread', attribute(this.motions, 4))
    const index = this.indices.subarray(0, this.used)
    geo.setIndex(new T.BufferAttribute(this.vertices > 65535 ? index.slice() : new Uint16Array(index), 1))
    return geo
  }
}
const max0 = (x: number) => Math.max(0, x)
const sqrt = Math.sqrt
