import * as T from 'three'
import type { Breed } from './level'

// A shared three-ring die. The back, octagonal skirt and polished front
// lip cost 44 triangles in total, including both caps. UVs follow the face.
export function bevel() {
  const out = new T.BufferGeometry()
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const edge = [
    [1, 0.71],
    [0.71, 1],
    [-0.71, 1],
    [-1, 0.71],
    [-1, -0.71],
    [-0.71, -1],
    [0.71, -1],
    [1, -0.71],
  ]
  for (const [r, z, nz] of [
    [0.94, -1, -0.45],
    [1, 0.59, 0.22],
    [0.85, 1, 1],
  ]) {
    for (const [x, y] of edge) {
      positions.push((x * r) / 2, (y * r) / 2, z / 2)
      const v = nz === 1 ? 0 : 1
      const n = new T.Vector3(
        Math.sign(x) * (Math.abs(x) - 0.47) * v,
        Math.sign(y) * (Math.abs(y) - 0.47) * v,
        nz,
      )
      normals.push(...n.normalize().toArray())
      uv.push(0.5 + (x * r) / 2, 0.5 + (y * r) / 2)
    }
  }
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    for (const k of [0, 8]) index.push(k + i, k + j, k + i + 8, k + j, k + j + 8, k + i + 8)
    if (i > 0 && i < 7) index.push(0, j, i, 16, i + 16, j + 16)
  }
  out.setIndex(index)
  out.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  out.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return out
}

// Combine keyed, vertex-painted components at fixture construction time.
// All motion is on the finished mesh, including both levels of instancing.
export class Die {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly partIds: number[] = []
  private hasParts = false
  private readonly indices: number[] = []
  private readonly tint = new T.Color()
  private readonly vector = new T.Vector3()
  private readonly rotation = new T.Euler()
  private readonly dies = {
    plate: bevel(),
    ball: new T.SphereGeometry(0.5, 8, 5),
    round: new T.SphereGeometry(0.5, 6, 4),
    fin: new T.OctahedronGeometry(0.5),
    box: new T.BoxGeometry(),
    fang: new T.ConeGeometry(0.5, 1, 5),
    disc: new T.CylinderGeometry(0.5, 0.5, 1, 12).rotateX(Math.PI / 2),
  }
  part(
    kind: keyof Die['dies'],
    paint: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    roll = 0,
    pitch = 0,
    power = 1,
    partId = 0,
  ) {
    if (partId !== 0) this.hasParts = true
    const g = this.dies[kind]
    const base = this.position.length / 3
    const { position, normal } = g.attributes
    const v = this.vector,
      c = this.tint.setHex(paint).multiplyScalar(power)
    const rotation = this.rotation.set(pitch, 0, roll, 'ZXY')
    for (let i = 0; i < position.count; i++) {
      v.set(position.getX(i) * width, position.getY(i) * height, position.getZ(i) * depth).applyEuler(
        rotation,
      )
      this.position.push(x + v.x, y + v.y, z + v.z)
      v.set(normal.getX(i) / width, normal.getY(i) / height, normal.getZ(i) / depth)
        .applyEuler(rotation)
        .normalize()
      this.normal.push(v.x, v.y, v.z)
      const occlusion = 0.89 + 0.13 * v.y + 0.07 * v.z
      this.color.push(c.r * occlusion, c.g * occlusion, c.b * occlusion)
      this.partIds.push(partId)
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++)
      this.indices.push(base + (g.index?.getX(i) ?? i))
    return this
  }
  finish() {
    for (const source of Object.values(this.dies)) source.dispose()
    const out = new T.BufferGeometry()
    out.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    out.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    out.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    if (this.hasParts) out.setAttribute('partId', new T.Float32BufferAttribute(this.partIds, 1))
    out.setIndex(this.indices)
    return out
  }
}

export const coats = { rat: 0xe52546, shield: 0x199ca7, puff: 0x9856ff, dash: 0xff931a }
export function minion(breed: Breed) {
  const b = new Die(),
    color = coats[breed],
    ink = 0x13213b
  const shield = breed === 'shield',
    puff = breed === 'puff',
    dash = breed === 'dash'
  if (shield) {
    b.part('plate', 0x204458, 0, 0.51, 0, 1.01, 0.93, 0.74)
    b.part('plate', color, 0, 0.36, 0.38, 1.18, 0.62, 0.21)
    b.part('fin', 0x95fcff, 0, 0.34, 0.5, 0.22, 0.39, 0.08)
  } else if (puff) {
    b.part('ball', color, 0, 0.42, 0, 1.13, 0.84, 0.86)
    b.part('round', 0xe689ff, -0.07, 0.83, -0.03, 0.38, 0.41, 0.35)
  } else {
    b.part('round', color, 0, 0.49, 0, 0.93, 0.89, dash ? 1.11 : 0.82)
    b.part('fin', dash ? 0xffdf43 : 0xff9395, 0, 0.51, dash ? 0.54 : 0.42, 0.25, 0.19, 0.21)
  }
  const face = puff ? 0.48 : shield ? 0.78 : 0.68
  const depth = dash ? 0.445 : 0.36
  b.part('box', ink, 0, face, depth, 0.71, 0.25, 0.12, 0, -0.26)
  for (const s of [-1, 1]) {
    if (dash) b.part('fin', 0xffca25, 0.34 * s, 0.78, -0.21, 0.41, 0.54, 1.19, -0.42 * s, -0.55)
    if (breed === 'rat') b.part('round', 0xb00d38, 0.355 * s, 0.88, -0.085, 0.4, 0.37, 0.29)
    b.part(
      'fin',
      shield ? 0x56ffff : 0xfff6b9,
      s * 0.178,
      face + 0.017,
      depth + 0.069,
      0.246,
      0.124,
      0.09,
      0.29 * s,
      0,
      2.4,
    )
    b.part('fin', puff ? 0xd595ff : ink, s * 0.22, 0.1, 0.057 * s, 0.31, 0.2, 0.4)
  }
  return b.finish()
}
