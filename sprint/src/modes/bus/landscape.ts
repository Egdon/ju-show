import { harborColor, harborDepth } from './grade'
import * as T from 'three'
import { PI } from './space'
import type { Season } from '../../core/config'
import { hex } from './street'

// Baked lighting lets every roadside prop share one static draw. The road
// remains a flat occlusion-free hit surface. Foliage never hides a car.
export function landscape(
  low: boolean,
  ground: (x: number, y: number, z: number, p: T.Vector3) => T.Vector3,
  art: Season,
  medium = false,
  stretch = 1,
) {
  // Every side of a four-corner patch is consumed before the next patch.
  // Reuse its corners and stream lit vertices directly to GPU-ready arrays.
  let depth = 0
  const corners = Array.from({ length: 4 }, () => new T.Vector3())
  const hues = new Map<string, T.Color>()
  let nextCorner = 0,
    used = 0
  let vertices = new Float32Array((low ? 1350 : medium ? 2850 : 3900) * 9),
    colors = new Float32Array(vertices.length)
  function write(p: T.Vector3) {
    if (used === vertices.length) {
      const next = new Float32Array(used * 2),
        more = new Float32Array(used * 2)
      next.set(vertices)
      more.set(colors)
      vertices = next
      colors = more
    }
    p.toArray(vertices, used)
    base.toArray(colors, used)
    used += 3
  }
  const origin = new T.Vector3(),
    unit = new T.Vector3(),
    base = new T.Color()
  const sun = new T.Vector3(-0.63, 0.87, 0.43).normalize()
  const edge = new T.Vector3(),
    normal = new T.Vector3()
  function triangle(a: T.Vector3, b: T.Vector3, c: T.Vector3, hue: string, ambient = 0.52) {
    normal.subVectors(b, a).cross(edge.subVectors(c, a)).normalize()
    const light = ambient + 0.72 * Math.max(0, normal.dot(sun)) + 0.12 * normal.y
    let rgb = hues.get(hue)
    if (!rgb) {
      rgb = new T.Color(hue)
      hues.set(hue, rgb)
    }
    base.copy(rgb).multiplyScalar(light)
    if (depth) harborColor(base, depth, art.night)
    write(a)
    write(b)
    write(c)
  }
  function local(x: number, y: number, scaleFactor = 1) {
    depth = y < 375 ? harborDepth(y) : 0
    ground(x, y, 0, origin)
    const scale = ground(x + 1, y, 0, unit).distanceTo(origin) * scaleFactor
    // A roof is emitted after its pillars. Keep its own origin while
    // successive pedestal calls reuse the projection scratch vector.
    const ox = origin.x,
      oz = origin.z
    return (a: number, h: number, b: number) =>
      corners[nextCorner++ & 3].set(ox + a * scale, h * scale, oz + b * scale)
  }
  type Ring = [number, number, string]
  function pedestal(x: number, y: number, r: number, n: number, rings: Ring[], ratio = 1, twist = 0.08) {
    const v = local(x, y)
    const ring = (j: number, i: number) => {
      const [h, w] = rings[j]
      const a = (i * 2 * PI) / n + twist
      return v(Math.sin(a) * w * r, h * r, Math.cos(a) * w * r * ratio)
    }
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < n; i++) {
        const a = ring(j - 1, i),
          b = ring(j - 1, i + 1),
          c = ring(j, i + 1),
          d = ring(j, i)
        const hue = rings[j][2]
        triangle(a, b, c, hue)
        if (rings[j][1]) triangle(a, c, d, hue)
      }
  }
  function tree(x: number, y: number, r: number, shadow = false, index = 0) {
    const n = low || medium ? 6 : 10,
      h = index % 2 ? hex(art.leaves) : hex(art.index === 1 ? 0x34ad65 : art.bloom),
      top = hex(art.index === 1 ? 0x98e168 : art.bloom)
    if (shadow) {
      pedestal(
        x + r * 0.2,
        y + 4,
        r,
        n,
        [
          [0, 1.08, ''],
          [0, 0, '#408e79'],
        ],
        0.78,
      )
      if (!low)
        pedestal(x, y, r, 6, [
          [0, 0.22, ''],
          [1.28, 0.18, '#956b4b'],
        ])
    }
    const d = shadow ? 0.37 : 0
    pedestal(
      x,
      y,
      r,
      n,
      low
        ? [
            [0.1 + d, 0.54, ''],
            [0.71 + d, 1, '#218660'],
            [1.37 + d, 0.67, h],
            [1.61 + d, 0, top],
          ]
        : [
            [0.08 + d, 0.53, ''],
            [0.52 + d, 0.91, '#236748'],
            [0.82 + d, 1, '#26a261'],
            [1.28 + d, 0.82, h],
            [1.54 + d, 0.43, top],
            [1.59 + d, 0, top],
          ],
      0.94,
      x - y,
    )
  }
  function pavilion(x: number, y: number, size: number) {
    const v = local(x, y, size)
    for (const side of [-1, 1]) {
      pedestal(x + side * 22 * size, y, 4 * size, low ? 4 : medium ? 5 : 7, [
        [0, 1.38, ''],
        [2, 1.38, '#954026'],
        [2.5, 1.12, '#ffc34a'],
        [9.7, 1.07, '#de4530'],
        [10, 1.25, '#ffdf83'],
      ])
    }
    // Upturned eaves, glazed tile caps and a warm, recessed fascia.
    const tile = hex(art.roof)
    const count = low ? 8 : medium ? 10 : 18
    function roof(u: number, j: number, d: number) {
      const lip = Math.pow(Math.abs(u), 3)
      if (j === 0) return v(u * 46, 34 + lip * 14, d * 22)
      if (j === 1) return v(u * 49, 40 + lip * 14, d * 24)
      if (j === 2) return v(u * 48, 44 + lip * 14, d * 23)
      if (j === 3) return v(u * 36, 53 + lip * 8, d * 8)
      if (j === 4) return v(u * 32, 65 + lip * 5, d * 3)
      return v(u * 33, 69 + lip * 6, 0)
    }
    for (let i = 0; i < count; i++)
      for (const side of [-1, 1])
        for (let j = 0; j < 5; j++) {
          const u = (2 * i) / count - 1,
            w = u + 2 / count
          const a = roof(u, j, side),
            b = roof(w, j, side),
            c = roof(w, j + 1, side),
            d = roof(u, j + 1, side)
          const color =
            j === 0 ? '#8f3025' : j === 1 || j === 4 ? '#ffd45b' : art.night && j === 3 ? '#d1e7fc' : tile
          triangle(a, b, c, color, i % 2 ? 0.71 : 0.89)
          triangle(a, c, d, color, i % 2 ? 0.71 : 0.89)
        }
    pedestal(x, y, 6 * size, low ? 6 : medium ? 7 : 9, [
      [10, 0.65, ''],
      [11.7, 1.12, '#e98d22'],
      [13.6, 0.18, '#ffe78c'],
    ])
    for (const side of [-1, 1]) {
      pedestal(x + side * 33 * size, y + 19 * size, 7 * size, low ? 5 : medium ? 6 : 9, [
        [0.9, 0.44, ''],
        [1.4, 0.84, '#ec9915'],
        [2.6, 1.2, '#f8392c'],
        [3.7, 0.85, '#ff6535'],
        [4, 0.36, '#ffd557'],
      ])
    }
  }
  for (const s of [-1, 1]) {
    const at = (x: number) => (s < 0 ? x : 720 - x)
    for (const [i, [x, y, r]] of [
      [11, 128, 30],
      [50, 123, 25],
      [82, 118, 18],
      [2, 331, 30],
      [108, 353, 21],
      [95, 348, 20],
      [117, 356, 14],
      [184, 240, 17],
      [213, 248, 14],
      [239, 258, 12],
    ].entries()) {
      if (low && (i === 2 || i === 6 || i === 9)) continue
      if (s > 0 && i >= 7) continue
      if (s > 0 && i >= 3) {
        // Move the waterfront grove onto the inner island with its roof,
        // leaving a dedicated stretch of open water for the lantern.
        tree([562, 467, 478, 573][i - 3], [232, 255, 251, 227][i - 3], (r * 0.51) / stretch, i === 3, i)
      } else tree(at(x), y, r, i === 0 || i === 3 || i === 7, i)
    }
    if (s < 0) pavilion(56, 347, 1 / Math.sqrt(stretch))
    else pavilion(520, 246, 0.59 / stretch)
    // Miniature traffic cones sit on the outside service curb.
    for (const y of [629, 1008]) {
      pedestal(
        at(15),
        y,
        16,
        4,
        [
          [0, 1.32, ''],
          [0.35, 1.32, '#a93922'],
          [0.41, 1.24, '#ff6231'],
          [0.41, 0, '#ff8044'],
        ],
        1,
        0.79,
      )
      pedestal(at(15), y, 15, low ? 6 : medium ? 7 : 10, [
        [0.44, 0.8, ''],
        [1.11, 0.57, '#ff5b23'],
        [1.65, 0.39, '#fff6d9'],
        [2.2, 0.19, '#ff661c'],
        [2.21, 0, '#fff0aa'],
      ])
    }
    if (!low) {
      for (const y of [702, 815, 929]) {
        pedestal(at(15), y, 10, 8, [
          [0, 1, ''],
          [0.7, 0.98, '#394f69'],
          [0.94, 0.73, '#f7bb52'],
          [1.14, 0, '#fff8a7'],
        ])
      }
      for (const [x, y] of [
        [12, 135],
        [48, 129],
        [96, 346],
      ]) {
        for (let j = 0; j < 3; j++)
          pedestal(
            s > 0 && y > 300 ? 467 + j * 7 : at(x + j * 7),
            (s > 0 && y > 300 ? 248 : y) - (j % 2) * 8,
            s > 0 && y > 300 ? 2.6 : 5,
            6,
            [
              [4, 0.67, ''],
              [4.7, 1, hex(art.bloom)],
              [5.1, 0, '#fff0a9'],
            ],
          )
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(vertices.subarray(0, used), 3))
  g.setAttribute('color', new T.BufferAttribute(colors.subarray(0, used), 3))
  return g
}
