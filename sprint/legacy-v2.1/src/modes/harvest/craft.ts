import * as T from 'three'
import { pi, tau } from './sim'

export type V = [number, number, number]

// Per-stage arrays only. They are sealed into one indexed geometry per kit
// once, so the regular scene loop updates just transforms and uniforms.
export class Fabric {
  private readonly vertices: number[] = []
  private readonly colors: number[] = []
  private readonly faces: number[] = []
  private readonly color = new T.Color()
  vertex(p: V, paint: number, value = 1) {
    this.color.set(paint).multiplyScalar(value)
    this.colors.push(this.color.r, this.color.g, this.color.b)
    this.vertices.push(p[0], p[1], p[2])
    return this.vertices.length / 3 - 1
  }
  triangle(a: number, b: number, c: number) {
    this.faces.push(a, b, c)
  }
  face(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, d)
    this.triangle(b, c, d)
  }
  quad(a: V, b: V, c: V, d: V, color: number, end = color) {
    this.face(this.vertex(a, color), this.vertex(b, color), this.vertex(c, end), this.vertex(d, end))
  }
  copy(g: T.BufferGeometry, base: number, transform?: (p: V, t: T.Color) => void) {
    const pos = g.getAttribute('position'),
      colors = g.getAttribute('color')
    const start = this.vertices.length / 3
    for (let i = 0; i < pos.count; i++) {
      const p: V = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const t = this.color
      if (colors) t.setRGB(colors.getX(i), colors.getY(i), colors.getZ(i))
      else t.set(base)
      if (transform) transform(p, t)
      this.vertices.push(p[0], p[1], p[2])
      this.colors.push(t.r, t.g, t.b)
    }
    if (g.index) for (const item of g.index.array) this.faces.push(start + item)
    else for (let i = 0; i < pos.count; i++) this.faces.push(start + i)
  }
  // Cross sections ordered bottom to top, normals face out.
  sections(rings: number[][]) {
    for (let a = 1; a < rings.length; a++) {
      const u = rings[a - 1],
        v = rings[a],
        n = Math.max(u.length, v.length)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        if (u.length === 1) this.triangle(u[0], v[i], v[j])
        else if (v.length === 1) this.triangle(u[i], v[0], u[j])
        else this.face(u[i], v[i], v[j], u[j])
      }
    }
  }
  // A softly shaded variable-section body. Also used for hanging silk
  // lanterns and the overlapping puffs on the seasonal orchard silhouettes.
  lathe(x: number, y: number, z: number, sides: number, rows: [number, number, number, number][], turn = 0) {
    const rings: number[][] = []
    for (let n = 0; n < rows.length; n++) {
      const [h, rx, rz, col] = rows[n]
      const ring: number[] = []
      if (!rx) ring.push(this.vertex([x, y + h, z], col))
      else
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * tau + turn
          ring.push(
            this.vertex(
              [x + rx * Math.cos(a), y + h, z + rz * Math.sin(a)],
              col,
              0.94 + 0.09 * Math.sin(a + 0.2),
            ),
          )
        }
      rings.push(ring)
    }
    this.sections(rings)
  }
  puff(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    base: number,
    top: number,
    sides = 6,
    layers = 2,
  ) {
    const rows: [number, number, number, number][] = [[-ry, 0, 0, base]]
    for (let j = 1; j <= layers; j++) {
      const a = (j / (layers + 1) - 0.5) * pi
      rows.push([ry * Math.sin(a), rx * Math.cos(a), rz * Math.cos(a), j <= layers * 0.5 ? base : top])
    }
    rows.push([ry, 0, 0, top])
    this.lathe(x, y, z, sides, rows)
  }
  plate(points: V[], center: V, paint: number, highlight = paint) {
    const j = this.vertex(center, highlight)
    const ring = points.map((p) => this.vertex(p, paint))
    for (let i = 0; i < ring.length; i++) this.triangle(j, ring[i], ring[(i + 1) % ring.length])
  }
  roof(x: number, y: number, z: number, rx: number, rz: number, h: number, paint: number, low: boolean) {
    // Lee and windward eaves rise at all four corners. The ridge overhangs
    // the countertop. Two warm trim layers make the bends readable at 360px.
    const n = low ? 4 : 8
    for (const side of [-1, 1]) {
      const strips: number[][] = []
      for (let j = 0; j < 5; j++) {
        const row: number[] = []
        const reach = [0, 0.53, 1, 1, 0.94][j]
        const drop = [1, 0.44, 0.22, 0.115, 0][j]
        const tint = [0xffdb79, paint, paint, 0xffc74e, 0x9b3c32][j]
        for (let i = 0; i <= n; i++) {
          const u = ((2 * i) / n - 1) * side
          const peak = 0.42 * u ** 4 * (0.36 + 0.64 * reach)
          row.push(
            this.vertex(
              [x + u * rx * (0.83 + 0.17 * reach), y + h * (drop + peak), z + side * reach * rz],
              tint,
              i % 2 === 0 ? 0.9 : 1.1,
            ),
          )
        }
        strips.push(row)
      }
      for (let j = 1; j < strips.length; j++)
        for (let i = 0; i < n; i++) {
          const u = strips[j - 1],
            v = strips[j]
          this.face(u[i], v[i], v[i + 1], u[i + 1])
        }
      for (const [a, b] of [
        [0, 1],
        [n, 1],
      ]) {
        this.triangle(strips[0][a], strips[4][a], strips[b][a])
        this.triangle(strips[b][a], strips[4][a], strips[2][a])
      }
    }
    for (const side of [-1, 1]) {
      const u = x + side * rx * 0.834
      this.puff(u, y + h * 1.18, z, 0.078 * rx, 0.135 * h, 0.101 * rz, 0xf2701a, 0xffda5f, 4, 1)
    }
  }
  seal() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    return g
  }
}
