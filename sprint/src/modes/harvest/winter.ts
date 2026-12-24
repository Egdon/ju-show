import * as T from 'three'
import { seasonPalette } from '../../core/config'
import { Fabric, type V } from './craft'
import { pi, tau } from './sim'

// The source birch supplies a common trunk and irregular branch placement.
// The distant model has no intact trunk. Its silhouette is sampled as a
// compact ring and the same branch landmarks drive the low-detail canopy.
function birch(g: Fabric, base: T.BufferGeometry, low: boolean, theme: number) {
  const pos = base.getAttribute('position')
  let side = 0,
    back = 0
  for (let i = 0; i < pos.count; i++) {
    side = Math.max(side, Math.abs(pos.getX(i)))
    back = Math.max(back, Math.abs(pos.getZ(i)))
  }
  // The full model has a dense second canopy enclosed by the seasonal
  // foliage. Trace the visible stem and supporting branches instead.
  const size = Math.min(0.06, 0.038 + side * 0.062)
  if (low)
    g.lathe(0, 0, 0, 3, [
      [0, size, size, 0x713124],
      [0.52, size * 0.74, size * 0.74, 0xb95f2c],
    ])
  else {
    g.lathe(0, 0, 0, 6, [
      [0, size * 1.21, size * 1.17, 0x58242d],
      [0.19, size, size, 0x963d23],
      [0.49, size * 0.63, size * 0.61, 0xd98042],
    ])
    for (const sign of [-1, 1]) {
      const a = g.vertex([0, 0.22, 0.018], 0x7a3924),
        b = g.vertex([0, 0.308, -0.034], 0xb85529)
      const c = g.vertex([sign * side * 0.55, 0.45, -0.052], 0xda8048)
      const d = g.vertex([sign * side * 0.626, 0.437, 0.015], 0xbb5e36)
      g.face(a, b, c, d)
    }
  }
  return Math.min(1.035, 0.8 + side * 0.42 + back * 0.23)
}

function wreath(
  g: Fabric,
  base: number,
  top: number,
  diameter: number,
  h: number,
  rise: number,
  n: number,
  turn: number,
  fold: number = 0,
) {
  const m = g.vertex([0.018, h + rise, 0], top, 1.18)
  const ring: number[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * tau + turn
    const f = i % 2
    const d = diameter * (1 - fold * f + 0.037 * Math.sin(i * 6.55 + turn))
    ring.push(
      g.vertex([d * Math.cos(a), h + f * 0.043, d * Math.sin(a)], base, 0.8 + 0.18 * Math.sin(a) + 0.2 * f),
    )
  }
  for (let i = 0; i < n; i++) g.triangle(m, ring[(i + 1) % n], ring[i])
}
function petal(
  g: Fabric,
  stem: V,
  a: number,
  radius: number,
  lift: number,
  w: number,
  base: number,
  edge: number,
) {
  const [x, y, z] = stem
  const u = Math.cos(a),
    v = Math.sin(a)
  const l = radius * 0.6
  const tip = g.vertex([x + u * radius, y + lift, z + v * radius], edge)
  const center = g.vertex(stem, base)
  const rib = g.vertex([x + u * l, y + lift * 0.4 + 0.016, z + v * l], edge)
  for (const side of [-1, 1]) {
    const r = g.vertex([x + u * l - v * w * side, y + lift * 0.65, z + v * l + u * w * side], base)
    if (side === 1) {
      g.triangle(center, r, rib)
      g.triangle(rib, r, tip)
    } else {
      g.triangle(center, rib, r)
      g.triangle(rib, tip, r)
    }
  }
}
// At phone scale a single shaped shell keeps the orchard's contour and
// bright tips without overlapping closed spheres under every blossom.
function smallTree(g: Fabric, h: number, theme: number) {
  if (theme === 0) {
    const rings: number[][] = [[g.vertex([0, 0.265, 0], 0x9e2850)]]
    for (const [height, radius, color] of [
      [0.49, 0.362, 0xe03872],
      [0.722, 0.254, 0xff9fb1],
    ]) {
      const ring: number[] = []
      for (let i = 0; i < 8; i++) {
        const a = (tau * i) / 8 + 0.19
        const d = h * radius * (i % 2 ? 0.81 : 1)
        ring.push(
          g.vertex(
            [d * Math.cos(a), height + 0.067 * Math.cos(a * 3), d * Math.sin(a)],
            color,
            0.86 + 0.19 * (i % 2),
          ),
        )
      }
      rings.push(ring)
    }
    rings.push([g.vertex([0, 0.976, 0.048], 0xffd7c8)])
    g.sections(rings)
    for (const offset of [-0.127, 0.159]) {
      g.triangle(
        g.vertex([offset - 0.068, 0.824, 0.116], 0xffca68),
        g.vertex([offset, 0.919, 0.066], 0xffffcc),
        g.vertex([offset + 0.048, 0.84, 0.165], 0xffec97),
      )
    }
  } else if (theme === 1) {
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6
      for (let j = 0; j < 2; j++) {
        const turn = a + j * 0.32,
          u = Math.cos(turn),
          v = Math.sin(turn)
        const d = h * (j ? 0.236 : 0.39),
          y = j ? 0.51 : 0.354,
          top = j ? 0.721 : 0.527 + 0.1 * Math.cos(i * 2)
        const stem = g.vertex([0, y, 0], j ? 0x0d9f6b : 0x065e54)
        const curl = g.vertex([u * d, top, v * d], j ? 0xbfe649 : 0x63c423)
        const left = g.vertex(
          [u * d * 0.5 - v * 0.13, top - 0.044, v * d * 0.5 + u * 0.13],
          j ? 0x43bf58 : 0x118656,
        )
        const right = g.vertex(
          [u * d * 0.5 + v * 0.13, top - 0.044, v * d * 0.5 - u * 0.13],
          j ? 0x7eca46 : 0x1b9f64,
        )
        g.triangle(stem, left, curl)
        g.triangle(stem, curl, right)
      }
    }
    g.lathe(0, 0, 0, 5, [
      [0.538, 0, 0, 0xc32558],
      [0.767, 0.146, 0.146, 0xff4c88],
      [0.928, 0, 0, 0xffdb6a],
    ])
  } else if (theme === 2) {
    wreath(g, 0xad221c, 0xff712e, h * 0.385, 0.258, 0.39, 10, 0.18, 0.29)
    wreath(g, 0xe32b19, 0xffac27, h * 0.305, 0.465, 0.34, 10, 0.49, 0.29)
    wreath(g, 0xff6a1c, 0xffed74, h * 0.211, 0.69, 0.27, 10, 0.26, 0.29)
  } else {
    wreath(g, 0x135469, 0x66aacf, 0.347 * h, 0.15, 0.53, 6, 0.23, 0.15)
    wreath(g, 0xd7f6ff, 0xf2fcff, 0.307 * h, 0.252, 0.453, 6, 0.24, 0.17)
    wreath(g, 0x18345f, 0x519ada, 0.273 * h, 0.421, 0.557, 6, 1.12, 0.14)
    wreath(g, 0xcceaff, 0xf8ffff, 0.221 * h, 0.536, 0.485, 6, 1.13, 0.14)
  }
  return g.seal()
}
export function fir(base: T.BufferGeometry, low: boolean, theme: number, compact = false) {
  const g = new Fabric()
  const h = birch(g, base, low, theme)
  if (compact) return smallTree(g, h, theme)
  const art = seasonPalette[theme]
  if (theme === 0) {
    // Pillow-like, overlapping clouds of peach blossom with cream tips.
    const lobes = low ? 3 : 5
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * tau + 0.19
      const d = low ? 0.145 : 0.17
      const cherry = i % 2 === 0
      g.puff(
        d * Math.cos(a),
        0.51 + 0.06 * Math.cos(i * 2.1),
        d * Math.sin(a),
        0.219 * h,
        0.216,
        0.21 * h,
        cherry ? 0xd52d64 : 0xbf2256,
        cherry ? art.leaves : 0xff7095,
        low ? 5 : 8,
        low ? 1 : 3,
      )
    }
    g.puff(0.004, 0.747, 0, 0.272 * h, 0.22, 0.249 * h, 0xf45485, art.bloom, low ? 6 : 10, low ? 2 : 4)
    const buds = low ? 3 : 8
    for (let i = 0; i < buds; i++) {
      const a = (i * tau) / buds + 0.61
      const d = i % 2 === 0 ? 0.172 : 0.228
      g.puff(
        d * Math.cos(a),
        0.849 - (i % 2) * 0.064,
        d * Math.sin(a),
        0.048,
        0.054,
        0.052,
        0xffdc71,
        0xfffbcc,
        low ? 3 : 5,
        1,
      )
    }
  } else if (theme === 1) {
    // Giant lotus leaves curl upwards around a gold-tipped pink flower.
    const n = low ? 7 : 11
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n
      petal(
        g,
        [0, 0.355, 0],
        a,
        h * (0.386 - 0.04 * (i % 2)),
        0.16 + 0.11 * Math.sin(1.75 * i),
        0.154,
        0x08685b,
        i % 2 ? 0x23a864 : 0x93d722,
      )
      petal(g, [0, 0.476, 0], a + 0.25, 0.244 * h, 0.24 + 0.048 * Math.cos(i), 0.109, 0x0a9663, 0xc7ec4e)
    }
    for (let i = 0; i < (low ? 4 : 7); i++) {
      petal(g, [0, 0.62, 0], (i * tau) / (low ? 4 : 7), 0.136, 0.22, 0.082, 0xd22566, 0xff9fab)
    }
    g.puff(0, 0.838, 0, 0.076, 0.057, 0.076, 0xff9b11, 0xffec59, low ? 4 : 7, 1)
  } else if (theme === 2) {
    // Overlapping five-point maple fans, wider at the shoulder than a fir.
    const n = low ? 10 : 16
    wreath(g, 0xa42827, 0xff4a11, h * 0.38, 0.242, 0.39, n, 0.18, 0.31)
    wreath(g, 0xe82c19, 0xffbb27, h * 0.347, 0.328, 0.38, n, 0.32, 0.32)
    wreath(g, 0xbd291f, 0xff6012, h * 0.287, 0.545, 0.26, n, 0.05, 0.25)
    wreath(g, 0xfe5510, 0xffd545, h * 0.284, 0.595, 0.277, n, 0.15, 0.21)
    wreath(g, 0xff9215, 0xffed74, h * 0.166, 0.791, 0.171, n, 0.44, 0.34)
    g.puff(-0.098, 0.586, 0.19, 0.071, 0.09, 0.071, 0xf33819, 0xffde3b, low ? 4 : 7, 1)
  } else {
    const n = low ? 8 : 14
    wreath(g, 0x135469, 0x66aacf, 0.347 * h, 0.15, 0.53, n, 0.23, 0.15)
    wreath(g, 0xd7f6ff, 0xf2fcff, 0.307 * h, 0.252, 0.453, n, 0.24, 0.17)
    if (!low) {
      wreath(g, 0x105069, 0x72b7cd, 0.273, 0.377, 0.464, n, 0.91, 0.16)
      wreath(g, 0xc0ebff, 0xfbfeff, 0.242, 0.442, 0.409, n, 0.92, 0.14)
    }
    const hr = low ? 0.421 : 0.535,
      top = low ? 0.536 : 0.626
    wreath(g, 0x18345f, 0x519ada, (low ? 0.273 : 0.222) * h, hr, 0.978 - hr, n, 1.12, 0.14)
    wreath(g, 0xcceaff, 0xf8ffff, (low ? 0.221 : 0.184) * h, top, 1.021 - top, n, 1.13, 0.14)
  }
  return g.seal()
}

// The valley ends in separate islets. Their sheer turquoise sides and
// cascading white foam remain distant enough to leave harvesting space.
export function ridge(theme: number, crag: number, snow: number, medium = false) {
  const art = seasonPalette[theme]
  const g = new Fabric()
  const edges = medium ? 5 : 8
  for (let side = 0; side < 4; side++) {
    const a = (side * pi) / 2,
      dx = Math.cos(a),
      dz = Math.sin(a)
    for (let j = -4; j <= 4; j++) {
      const r = 17.8 + 0.9 * Math.cos(j * 2.8 + side)
      const x = r * dx + 4.11 * j * dz,
        z = r * dz - 4.11 * j * dx
      const h = 1.41 + 0.47 * Math.sin(5.83 * j + side)
      const w = 2.42 + 0.48 * Math.cos(j * 3.17)
      if (art.night) {
        const peak = h * 2.79
        g.lathe(
          x,
          0,
          z,
          edges,
          [
            [-0.16, w * 1.44, w * 1.31, crag],
            [peak * 0.46, w, w, art.water],
            [peak * 0.6, w * 1.05, w * 1.04, art.leaves],
            [peak, 0, 0, snow],
          ],
          j * 0.4,
        )
      } else {
        g.lathe(
          x,
          0,
          z,
          edges,
          [
            [-0.38, w * 0.64, w * 0.64, crag],
            [h * 0.74, w, w, 0x437387],
            [h * 0.82, w * 1.04, w * 1.04, 0x398e72],
            [h, w * 0.86, w * 0.86, art.leaves],
            [h + 0.48, 0, 0, art.bloom],
          ],
          j,
        )
        if (j % 2 === 0) {
          for (let b = 0; b < 3; b++) {
            const t = j * 11 + b * 1.62
            const u = x + 0.87 * Math.cos(t),
              v = z + 0.87 * Math.sin(t)
            const m = 0.93 + 0.44 * Math.cos(b * 1.34)
            g.lathe(u, h, v, 4, [
              [0, 0.14, 0.14, 0x612f32],
              [m, 0.12, 0.12, 0xbf6747],
            ])
            g.puff(
              u,
              h + m,
              v,
              1.04,
              0.77,
              0.97,
              art.leaves,
              theme === 1 ? 0xccef57 : art.bloom,
              medium ? 5 : 6,
              medium ? 1 : 2,
            )
          }
        }
        for (let n = -1; n <= 1; n++) {
          const d = w * (1.079 - 0.023 * Math.abs(n))
          const u = x - d * dx + n * 0.36 * dz,
            v = z - d * dz - n * 0.36 * dx
          const col = n === 0 ? 0x6ceef6 : 0x14bad7
          g.quad(
            [u - 0.21 * dz - 0.46 * dx, 0, v + 0.21 * dx - 0.46 * dz],
            [u - 0.21 * dz, h * 0.875, v + 0.21 * dx],
            [u + 0.21 * dz, h * 0.875, v - 0.21 * dx],
            [u + 0.21 * dz - 0.46 * dx, 0, v - 0.21 * dx - 0.46 * dz],
            col,
            0xb2fcff,
          )
          g.puff(u - 0.55 * dx, 0.1, v - 0.55 * dz, 0.43, 0.19, 0.43, art.water, 0xf7ffff, medium ? 3 : 5, 1)
        }
      }
    }
  }
  return new T.Mesh(g.seal(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
}
