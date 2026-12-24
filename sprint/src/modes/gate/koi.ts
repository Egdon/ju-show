import * as T from 'three'

// Festival koi shaped like the procession lanterns. The nose points down,
// with a forked tail, enamel bands, paired fins, white eyes and pupils.
// One 96-face mesh is instanced for the entire volley on every tier.
export function fireKoi(rocket = false) {
  type P = [number, number, number]
  const points: number[] = [],
    colors: number[] = []
  const tint = new T.Color()
  function face(a: P, b: P, c: P, paint: number) {
    points.push(...a, ...b, ...c)
    tint.setHex(paint)
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b)
  }
  const ring = (h: number, r: number) =>
    Array.from({ length: 8 }, (_, i): P => {
      const theta = (i * Math.PI) / 4
      return [Math.sin(theta) * r, h, Math.cos(theta) * r * 0.79]
    })
  const bands = rocket
    ? [0, 0xff9312, 0xffc72e, 0xfffaac, 0x294665, 0xf5a011]
    : [0, 0xffd731, 0xff7813, 0xfff6ad, 0x0edbb8, 0xff451f]
  const loops = rocket
    ? [
        ring(-0.79, 0),
        ring(-0.61, 0.282),
        ring(-0.27, 0.381),
        ring(0.06, 0.366),
        ring(0.16, 0.34),
        ring(0.53, 0.217),
      ]
    : [
        ring(-0.68, 0),
        ring(-0.52, 0.31),
        ring(-0.17, 0.385),
        ring(-0.055, 0.38),
        ring(0.12, 0.317),
        ring(0.46, 0.081),
      ]
  for (let j = 1; j < loops.length; j++) {
    const a = loops[j - 1],
      b = loops[j]
    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8
      const color = bands[j]
      if (j !== 1) face(a[i], a[next], b[i], color)
      face(a[next], b[next], b[i], color)
    }
  }
  const body = points.length / 3
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, z: number): P => [s * x, y, z]
    const wing = (a: P, b: P, c: P, shade: number) => {
      face(a, b, c, shade)
      face(a, c, b, shade)
    }
    if (rocket) {
      wing(p(0.23, -0.22, 0.08), p(0.72, 0.41, 0), p(0.23, 0.22, 0.13), 0xff9d07)
      wing(p(0.23, 0.22, 0.13), p(0.72, 0.41, 0), p(0.46, 0.46, 0.04), 0xffe674)
      wing(p(0.09, 0.27, 0.14), p(0.41, 0.85, 0.07), p(0, 0.66, 0.05), 0xffdb25)
      wing(p(0.09, 0.27, 0.14), p(0.39, 0.51, 0.1), p(0.41, 0.85, 0.07), 0xff7c0d)
    } else {
      wing(p(0.24, -0.07, 0.1), p(0.7, 0.31, 0.05), p(0.23, 0.24, 0.14), 0xffbe20)
      wing(p(0.23, 0.24, 0.14), p(0.7, 0.31, 0.05), p(0.48, 0.39, 0.04), 0xe93817)
      wing(p(0, 0.32, 0.04), p(0.417, 0.85, 0.069), p(0, 0.633, -0.051), 0xffc225)
      wing(p(0, 0.32, 0.04), p(0.315, 0.49, 0.01), p(0.417, 0.85, 0.069), 0xe9232f)
    }
    const eye = (h: number, r: number, z: number, color: number) => {
      const a = p(0.175 - r, h, z),
        b = p(0.175, h - r, z),
        c = p(0.175 + r, h, z),
        d = p(0.175, h + r, z)
      if (s === 1) {
        face(a, b, c, color)
        face(a, c, d, color)
      } else {
        face(a, c, b, color)
        face(a, d, c, color)
      }
    }
    eye(-0.34, 0.146, 0.293, rocket ? 0x1b2945 : 0xfffeef)
    eye(-0.371, 0.077, 0.298, rocket ? 0x6ffcff : 0x22142d)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  // Share a smooth lathed highlight across the ring seams, but retain
  // faceted foil fins and the sharp outline of the optical sensors.
  if (rocket) {
    const n = g.getAttribute('normal')
    const v = new T.Vector3()
    for (let j = 0; j < body; j++) {
      const x = points[j * 3],
        y = points[j * 3 + 1],
        z = points[j * 3 + 2]
      const slope = y < -0.73 ? -1 : y < -0.5 ? -0.22 : y < 0 ? -0.046 : 0.11
      v.set(x, slope, z / 0.79 ** 2).normalize()
      n.setXYZ(j, v.x, v.y, v.z)
    }
  }
  return g
}
