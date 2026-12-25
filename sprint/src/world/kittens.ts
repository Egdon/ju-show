import * as T from 'three'
export type Detail = 'near' | 'far' | 'tiny'

// For stand-alone meshes only. Pack the body joint and dye mask alongside
// the fixed pigment, leaving five of WebGL 1's eight attributes for instances.
export function packKitten(g: T.BufferGeometry) {
  const { color, bodyPart, fur } = g.attributes
  const rgba = new T.BufferAttribute(new Float32Array(4 * color.count), 4)
  for (let i = 0; i < color.count; i++)
    rgba.setXYZW(i, color.getX(i), color.getY(i), color.getZ(i), 2 * bodyPart.getX(i) + fur.getX(i))
  g.setAttribute('color', rgba)
  g.deleteAttribute('bodyPart')
  g.deleteAttribute('fur')
  return g
}

type P = [number, number, number]
const { PI, sin, cos, sqrt } = Math
const butter = 0xfff0d7,
  orange = 0xff8830,
  copper = 0xc34817,
  pink = 0xff8092,
  black = 0x210f29,
  ruby = 0xe92440
const tau = PI * 2
// A dedicated subpixel silhouette. Matches the cheeks, forehead tufts and
// curled tail of mascot.blend even where the full rig costs too much.
export function kitten(detail: Detail, paintable = false) {
  const big = detail === 'near',
    tiny = detail === 'tiny'
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    fur: number[] = [],
    indices: number[] = []
  const groups: number[] = []
  const tint = new T.Color(),
    n = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    d = new T.Vector3()
  let group = 0
  function dot(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number, shade = 1) {
    const i = positions.length / 3
    positions.push(x, y, z)
    n.set(nx, ny, nz).normalize()
    normals.push(n.x, n.y, n.z)
    const coat = c === orange
    tint.setHex(paintable && coat ? 0xffffff : c)
    if (!(paintable && coat)) tint.multiplyScalar(shade)
    colors.push(tint.r, tint.g, tint.b)
    fur.push(coat ? 1 : 0)
    groups.push(group)
    return i
  }
  function tri(i: number, j: number, k: number) {
    const read = (v: T.Vector3, idx: number) => v.fromArray(positions, idx * 3)
    read(a, i)
    read(b, j).sub(a)
    read(d, k).sub(a)
    n.fromArray(normals, i * 3)
    n.x += normals[j * 3] + normals[k * 3]
    n.y += normals[j * 3 + 1] + normals[k * 3 + 1]
    n.z += normals[j * 3 + 2] + normals[k * 3 + 2]
    if (b.cross(d).dot(n) < 0) indices.push(i, k, j)
    else indices.push(i, j, k)
  }
  function join(p: number[], q: number[]) {
    const count = Math.max(p.length, q.length)
    for (let i = 0; i < count; i++) {
      const u = p[i % p.length],
        v = q[i % q.length],
        w = p[(i + 1) % p.length],
        z = q[(i + 1) % q.length]
      if (p.length > 1) tri(u, w, v)
      if (q.length > 1) tri(v, w, z)
    }
  }
  const hy = 0.673,
    rz = 0.356,
    cz = 0.048,
    ry = 0.325,
    rx = 0.445
  function form(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    r: number,
    c: number,
    sides: number,
    rows: number,
    face = false,
  ) {
    let last = [dot(x, y - h, z, 0, -1, 0, c, 0.79)]
    for (let j = 1; j < rows; j++) {
      const lat = -PI * 0.5 + (j * PI) / rows,
        ny = face && tiny ? 0.5 * Math.sign(lat) : sin(lat),
        f = face ? (1 - Math.abs(ny) ** 2.42) ** 0.43 : cos(lat),
        ring: number[] = []
      for (let i = 0; i < sides; i++) {
        const ang = (i * tau) / sides,
          ux = f * sin(ang),
          uz = f * cos(ang)
        const color = face && ny < -0.35 && uz > 0.1 ? butter : c
        ring.push(
          dot(
            x + ux * w * (face ? 1 - 0.083 * ny : 1),
            y + ny * h,
            z + uz * r,
            ux / w,
            (ny + (face ? 0.048 : 0)) / h,
            uz / r,
            color,
            0.91 + 0.11 * ny,
          ),
        )
      }
      join(last, ring)
      last = ring
    }
    join(last, [dot(x, y + h, z, 0, 1, 0, c, 1.05)])
  }
  function patch(x: number, y: number, z: number, w: number, h: number, c: number, sides: number, tilt = 0) {
    const center = dot(x, y, z + 0.009, 0, 0.03, 1, c)
    const ids = []
    for (let j = 0; j < sides; j++) {
      const angle = (tau * j) / sides,
        ux = sin(angle),
        uy = cos(angle)
      ids.push(dot(x + ux * w, y + uy * h, z - tilt * ux * w, 0.39 * ux, 0.42 * uy, 1, c))
    }
    join([center], ids)
  }
  group = 1
  form(0, hy, cz, rx, ry, rz, orange, big ? 16 : tiny ? 6 : 10, big ? 8 : tiny ? 3 : 5, true)
  // Fur accents follow the curvature on both sides of the head. Orthographic
  // games see the ears from above while the runner sees the nape.
  function stripe(offset: number, sign: number, height: number) {
    let left = -1,
      right = -1
    const steps = 3
    for (let i = 0; i <= steps; i++) {
      const v = i / steps,
        angle = 0.19 + v * height
      const side = (1 - v * 0.84) * 0.085
      const p = (x: number) => {
        const r = sqrt(1 - x * x),
          yy = cos(angle) * r,
          f = (1 - yy ** 2.42) ** 0.43,
          zz = sign * sqrt(Math.max(0, f * f - x * x))
        return dot(x * rx * (1 - 0.083 * yy), hy + yy * ry * 1.018, cz + zz * rz * 1.034, x, yy, zz, copper)
      }
      const l = p(offset - side),
        r = p(offset + side)
      if (i) {
        tri(left, right, r)
        tri(left, r, l)
      }
      left = l
      right = r
    }
  }
  if (!tiny)
    for (const sign of [-1, 1])
      for (const offset of [-0.246, 0, 0.246]) stripe(offset, sign, offset ? 0.528 : 0.723)
  // The smallest crowd remains fully three-dimensional. Its eyes and inner
  // ears use convex fans so a 260-rider queue still fits the medium budget.
  function ear(s: number) {
    if (tiny) {
      const tip = dot(0.378 * s, 1.192, -0.029, s * 0.27, 1, 0.1, orange)
      const inner = dot(0.107 * s, 0.852, 0.143, -0.42 * s, 0.36, 1, orange)
      const outer = dot(0.43 * s, 0.731, 0.149, s, 0.05, 1, orange)
      const back = dot(0.32 * s, 0.713, -0.169, s * 0.5, 0.42, -1, orange)
      tri(inner, tip, outer)
      tri(outer, tip, back)
      tri(back, tip, inner)
      tri(
        dot(0.351 * s, 1.112, 0.032, s * 0.2, 0.48, 1, pink),
        dot(0.209 * s, 0.846, 0.161, 0, 0.3, 1, pink),
        dot(0.399 * s, 0.813, 0.152, s * 0.4, 0.21, 1, pink),
      )
      return
    }
    const rows = big ? 4 : 3,
      sides = big ? 6 : 5
    let last: number[] = []
    for (let j = 0; j < rows; j++) {
      const t = 1 - (1 - j / rows) ** 1.55,
        ring = []
      const r = Math.sqrt(1 - t) * (1 - 0.24 * t)
      for (let i = 0; i < sides; i++) {
        const x = sin((i * tau) / sides),
          z = cos((i * tau) / sides)
        ring.push(
          dot(
            s * (0.254 + 0.101 * t + 0.172 * r * x),
            0.747 + 0.438 * t,
            0.032 - 0.063 * t + 0.184 * r * z,
            s * x,
            0.29 + 0.29 * t - 0.16 * x,
            z,
            orange,
            0.85 + 0.2 * t,
          ),
        )
      }
      if (j) join(last, ring)
      last = ring
    }
    join(last, [dot(0.355 * s, 1.185, -0.031, s * 0.23, 1, 0, orange)])
    const points = [
      [0.211, 0.889, 0.163],
      [0.28, 1.027, 0.103],
      [0.336, 1.113, 0.054],
      [0.373, 1.072, 0.076],
      [0.387, 0.875, 0.133],
      [0.343, 0.847, 0.165],
    ]
    const rim = points.map(([x, y, z]) => dot(s * x, y, z, s * (x - 0.305) * 4, 0.3, 1, pink))
    join([dot(0.316 * s, 0.949, 0.152, 0, 0.23, 1, 0xff9d9f)], rim)
  }
  for (const s of [-1, 1]) {
    ear(s)
    if (tiny) {
      const x = 0.173 * s
      const top = dot(x, 0.765, 0.391, 0, 0.4, 1, black)
      const a = dot(x - 0.069, 0.69, 0.391 + s * 0.024, -0.35, 0.1, 1, black)
      const b = dot(x + 0.069, 0.69, 0.391 - s * 0.024, 0.35, 0.1, 1, black)
      tri(top, a, b)
      tri(a, b, dot(x, 0.59, 0.394, 0, -0.32, 1, black))
      tri(
        dot(x - 0.009, 0.73, 0.422, 0, 0, 1, 0xffffff),
        dot(x - 0.043, 0.688, 0.422, 0, 0, 1, 0xffffff),
        dot(x + 0.01, 0.694, 0.422, 0, 0, 1, 0xffffff),
      )
      continue
    }
    if (big) form(0.172 * s, 0.672, 0.379, 0.08, 0.098, 0.047, black, 9, 3)
    else patch(0.173 * s, 0.672, 0.386, 0.079, 0.093, black, 8, s * 0.32)
    patch(0.172 * s - 0.021, 0.712, big ? 0.423 : 0.407, 0.024, 0.026, 0xffffff, big ? 6 : 3)
    if (big) patch(0.172 * s + 0.025, 0.651, 0.424, 0.01, 0.012, 0xffede7, 4)
    patch(0.299 * s, 0.588, 0.329, 0.058, 0.032, pink, big ? 7 : 4, s * 0.62)
    // Twin cream cheek pads and a tiny central cocoa nose.
    if (big) form(0.073 * s, 0.554, 0.374, 0.108, 0.065, 0.059, butter, 7, 3)
    else patch(0.076 * s, 0.552, 0.396, 0.107, 0.061, butter, 6, 0.13 * s)
  }
  if (tiny) {
    const l = dot(-0.18, 0.565, 0.383, -0.4, 0, 1, butter),
      r = dot(0.18, 0.565, 0.383, 0.4, 0, 1, butter)
    tri(l, r, dot(0, 0.451, 0.357, 0, -0.43, 1, butter))
    tri(l, r, dot(0, 0.632, 0.416, 0, 0.27, 1, butter))
    tri(
      dot(-0.047, 0.62, 0.428, 0, 0.3, 1, black),
      dot(0.047, 0.62, 0.428, 0, 0.3, 1, black),
      dot(0, 0.573, 0.429, 0, -0.3, 1, black),
    )
  } else patch(0, 0.602, big ? 0.432 : 0.422, 0.037, 0.026, black, big ? 7 : 4)
  group = 0
  form(
    0,
    tiny ? 0.227 : 0.289,
    -0.021,
    0.274,
    tiny ? 0.213 : 0.258,
    0.245,
    orange,
    big ? 8 : tiny ? 4 : 6,
    big ? 4 : tiny ? 2 : 3,
  )
  if (big) form(0, 0.244, 0.166, 0.162, 0.146, 0.124, butter, 8, 3)
  if (!tiny) form(0, 0.391, -0.001, 0.275, 0.055, 0.274, ruby, big ? 10 : 6, 2)
  if (big) patch(0, 0.356, 0.296, 0.045, 0.051, 0xffd441, 7)
  for (const s of [-1, 1]) {
    group = s === 1 ? 2 : 3
    if (!tiny) form(0.134 * s, 0.101, -0.026 * s, 0.135, 0.101, 0.16, butter, big ? 6 : 5, big ? 3 : 2)
    else {
      const a = dot(0.092 * s, 0, 0.009, -s * 0.3, -1, 0, butter),
        b = dot(0.225 * s, 0.131, 0.029, s, 0.52, 0.08, butter),
        c = dot(0.071 * s, 0.192, -0.125, 0, 0.56, -1, butter),
        d = dot(0.065 * s, 0.181, 0.151, -0.24 * s, 0.56, 1, butter)
      tri(a, b, c)
      tri(a, b, d)
      tri(c, b, d)
    }
    if (!tiny) {
      group = s === 1 ? 4 : 5
      form(0.255 * s, 0.283, 0.065 * s, 0.095, 0.106, 0.106, butter, big ? 6 : 4, big ? 3 : 2)
    }
  }
  group = 6
  if (tiny) {
    const root = dot(0.049, 0.228, -0.064, -0.5, 0, 0.5, orange)
    const curl = [
      dot(0.322, 0.178, -0.297, 0.12, -1, -0.42, orange),
      dot(0.299, 0.292, -0.119, 0.23, 0.23, 1, orange),
      dot(0.241, 0.317, -0.312, -0.4, 0.6, -0.48, copper),
    ]
    join([root], curl)
    join(curl, [dot(0.427, 0.469, -0.264, 0.8, 0.54, -0.3, butter)])
    group = 1
    tri(
      dot(-0.057, 0.99, -0.021, 0, 1, -0.11, copper),
      dot(0.057, 0.99, -0.021, 0, 1, -0.11, copper),
      dot(0, 0.795, -0.312, 0, 0.25, -1, copper),
    )
  } else {
    const points: P[] = [
      [0.087, 0.183, -0.102],
      [0.237, 0.208, -0.298],
      [0.372, 0.264, -0.334],
      [0.431, 0.377, -0.27],
      [0.398, 0.459, -0.204],
    ]
    if (!big) points.splice(2, 1)
    let last: number[] = []
    const sides = big ? 6 : 4
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i]
      const pre = points[Math.max(0, i - 1)],
        post = points[Math.min(points.length - 1, i + 1)]
      const theta = Math.atan2(post[1] - pre[1], post[0] - pre[0])
      const current = []
      for (let j = 0; j < sides; j++) {
        const ax = cos((j * tau) / sides),
          az = sin((j * tau) / sides)
        current.push(
          dot(
            x - sin(theta) * ax * 0.071,
            y + cos(theta) * ax * 0.071,
            z + az * 0.071,
            -sin(theta) * ax,
            cos(theta) * ax,
            az,
            i === points.length - 1 ? butter : i === 2 ? copper : orange,
          ),
        )
      }
      if (i) join(last, current)
      last = current
    }
    join(last, [dot(0.372, 0.503, -0.18, -0.34, 0.8, 0.22, butter)])
  }
  const g = new T.BufferGeometry()
  const attr = (id: string, data: number[], size = 3) =>
    g.setAttribute(id, new T.Float32BufferAttribute(data, size))
  attr('position', positions)
  attr('normal', normals)
  attr('color', colors)
  attr('fur', fur, 1)
  attr('bodyPart', groups, 1)
  g.setIndex(indices)
  g.computeBoundingBox()
  const box = g.boundingBox!,
    h = box.max.y - box.min.y
  g.translate(0, -box.min.y, 0).scale(1 / h, 1 / h, 1 / h)
  g.name = 'Mochi kitten ' + detail
  return g
}
