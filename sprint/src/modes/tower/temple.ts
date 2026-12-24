import * as T from 'three'
import type { Level, Stage } from '../../core/types'
import { seasonFor } from '../../core/config'
import { Brush, cloudMarket } from './market'
import type { MapSpec, Room } from './levels'
import { bit } from './levels'

type Vertex = T.Vector3
type Tint = number
const PI = Math.PI,
  { sin, cos } = Math
const palettes = [
  // seasonal ink haze, stone, trim, undercroft, inlaid celadon, lip, shadow
  [0x19314f, 0x154352, 0x276b78, 0x193348, 0x84c8aa, 0x78ffe1, 0x0c2b46],
  [0x102f50, 0x0f435e, 0x21667d, 0x0b2940, 0x8bcfaa, 0x54f6e5, 0x072943],
  [0x231a37, 0x263959, 0x1f526b, 0x321a39, 0x82a7b6, 0x7bffe0, 0x152b46],
  [0x131439, 0x233264, 0x245581, 0x111731, 0x8eb8d6, 0x60dcee, 0x1d2658],
] as const
const gold = 0xd58131,
  gleam = 0xffd65b
const bevelX = [-0.73, 0.73, 1, 1, 0.73, -0.73, -1, -1]
const bevelZ = [-1, -1, -0.53, 0.53, 1, 1, 0.53, -0.53]

// Each layer of architecture is combined into one draw per material.
// Geometry here is only the walkable architecture and the backdrop.
// Actors, gear, treasure and boss read from the packed GLB asset library.
class Masonry extends Brush {
  triangle(a: Vertex, b: Vertex, c: Vertex, color: Tint, rim = color) {
    this.tri(a, b, c, color, rim)
  }
  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: Tint) {
    this.strip(a, b, c, d, color)
  }
  column(a: Vertex, b: Vertex, r: number, col: Tint, sides = 5, tip = r) {
    const forward = this.point().subVectors(b, a).normalize()
    const tangent = this.point(0, 1, 0).cross(forward)
    if (tangent.lengthSq() < 0.01) tangent.set(1, 0, 0)
    tangent.normalize()
    const ortho = this.point().crossVectors(forward, tangent)
    const bot = this.point().copy(a).addScaledVector(tangent, r)
    const hi = this.point().copy(b).addScaledVector(tangent, tip)
    const dir = this.point(),
      x = this.point(),
      y = this.point()
    for (let i = 1; i <= sides; i++) {
      const angle = (i * 2 * PI) / sides
      dir.copy(tangent).multiplyScalar(cos(angle)).addScaledVector(ortho, sin(angle))
      x.copy(a).addScaledVector(dir, r)
      y.copy(b).addScaledVector(dir, tip)
      this.quad(bot, x, y, hi, col)
      this.triangle(hi, y, b, col)
      bot.copy(x)
      hi.copy(y)
    }
  }
  gemstone(p: Vertex, r: number, h: number, col: Tint) {
    // A closed octahedron gives the same four-sided pendant silhouette
    // without the two concealed end caps previously inside every stone.
    const a = this.point(p.x, p.y - h * 0.42, p.z),
      b = this.point(p.x, p.y + h * 0.6, p.z)
    const base = [this.point().copy(p), this.point().copy(p), this.point().copy(p), this.point().copy(p)]
    base[0].x += r
    base[1].z += r
    base[2].x -= r
    base[3].z -= r
    for (let j = 0; j < 4; j++) {
      this.triangle(a, base[j], base[(j + 1) % 4], col)
      this.triangle(b, base[(j + 1) % 4], base[j], col)
    }
  }
  static mount(k: Stage, lit: boolean, g: T.BufferGeometry) {
    const m = lit
      ? new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, toneMapped: false })
      : new T.MeshPhongMaterial({ side: T.DoubleSide, vertexColors: true, shininess: 17, specular: 0x23243a })
    const mesh = new T.Mesh(g, m)
    mesh.name = lit ? 'tower:inlays' : 'tower:temple'
    k.group.add(mesh)
    return mesh
  }
}

export type Pedestal = {
  p: Vertex
  unit: number
  r: Room
  span: number
  depth: number
  peak: number
  yaw: number
}
export function temple(k: Stage, spec: MapSpec, level: Level) {
  const art = seasonFor(level)
  const [haze, cliff, stone, shadow, slate, aqua, dark] = palettes[art.index]
  const low = k.quality === 'low'
  const projected = new T.Vector3()
  const wide = k.stretch
  const angle = (17 * PI) / 180,
    distance = 2000
  k.angle(17, 30, distance)
  k.scene.background = new T.Color(haze)
  // The pedestal geometry lies within 40 m (100 design units per metre).
  // Its largest linear fog blend is below 0.14; foreground signals stay vivid.
  // The much deeper lantern market has its own baked atmospheric falloff.
  k.scene.fog = new T.Fog(haze, 2400, 9500)
  const pedestals = spec.rooms.map((r) => {
    const p = k.point(r.x, r.y, r.z)
    const unit = -projected.copy(p).applyMatrix4(k.camera.matrixWorldInverse).z / distance
    const peak = k.project(projected.set(p.x, p.y + unit * 100, p.z))
    const loss = Math.max(0.55, (r.y - peak.y) / 100)
    const span = r.width * unit * wide
    const depth = unit * Math.min(r.size * (spec.levels > 5 ? 0.98 : 1.05), r.width * 0.6)
    const yaw = angle + ((r.lane + r.floor) % 2 ? -0.12 : 0.12)
    return { p, unit, r, span, depth, peak: unit / loss, yaw }
  })
  const sky = (x: number, y: number, z = -1380) => k.point(x, y, z)
  const market = cloudMarket(k, spec, level)
  // A red eclipse marks the final ledge. The seal is physically behind the
  // boss, so even a large screen-filling finish can pass in front of it.
  const boss = spec.rooms[spec.boss]
  const bx = boss.x,
    by = boss.y - boss.size * 0.46,
    br = Math.min(boss.width * 0.402, boss.size * 0.735)
  const seal = (a: number, r: number, z = -752) => sky(bx + (sin(a) * br * r) / wide, by - cos(a) * br * r, z)
  const pupil = seal(0, 0)
  function eclipse() {
    const gate = new Masonry(960)
    for (let i = 0; i < 48; i++) {
      const a = (i * PI) / 24,
        b = ((i + 1) * PI) / 24
      const ring = (left: number, right: number, tint: Tint) =>
        gate.quad(seal(a, left), seal(a, right), seal(b, right), seal(b, left), tint)
      gate.triangle(pupil, seal(a, 0.89), seal(b, 0.89), 0xac153b, 0x570e35)
      ring(0.89, 0.945, 0xff244c)
      ring(0.945, 1.04, 0x50142f)
      ring(1.04, 1.07, 0xd64943)
      if (i % 4 !== 0) ring(1.12, 1.151, 0xff6247)
      if (i % 3 === 0) {
        const high = i % 6 === 0
        gate.triangle(
          seal(a, high ? 1.34 : 1.245),
          seal(a - 0.057, 1.144),
          seal(a + 0.057, 1.144),
          high ? 0xffbe48 : 0xff2f5e,
        )
        gate.triangle(seal(a, 1), seal(a - 0.054, 0.929), seal(a + 0.054, 0.929), 0xffd27b)
      }
    }
    return gate.build().translate(-pupil.x, -pupil.y, -pupil.z)
  }
  const version = [k.width, k.height, wide, bx, by, br].join('/')
  const sealGeometry = k.fixture?.('tower:eclipse', version, eclipse) ?? eclipse()
  type Path = { from: number; end: number; mask: number; start: number }
  type Inlays = { paths: Path[]; buffers: ReturnType<Brush['buffers']> }
  // One slot per permanent fixture, not one per level. The mesh and
  // inlay source arrays are immutable across retries. A new board only
  // copies the colors that highlight its own captured rooms and bridges.
  function buildTemple() {
    const paths: Path[] = []
    const main = new Masonry(2240 + spec.rooms.length * (low ? 213 : 334)),
      lights = new Masonry(1024 + spec.rooms.length * (low ? 76 : 188))
    // Deck outlines and vertical shifts are construction-only temporaries.
    // The largest deck needs ten rings, and no more than four raised points
    // are read simultaneously.
    const rings = Array.from({ length: 10 }, () => Array.from({ length: 8 }, () => new T.Vector3()))
    const raised = Array.from({ length: 4 }, () => new T.Vector3())
    let offset = 0
    const top = (p: Vertex, h: number) => raised[offset++ % raised.length].set(p.x, p.y + h, p.z)
    const scaleY = spec.levels === 5 ? 1 : 0.86

    function deck({ r, p, span, depth, unit, yaw }: Pedestal) {
      const corner = (x: number, h: number, z: number, out = main.point()) =>
        out.set(
          p.x + (x * span * cos(yaw) + z * depth * sin(yaw)) * 0.5,
          p.y + h * unit * scaleY,
          p.z + (-x * span * sin(yaw) + z * depth * cos(yaw)) * 0.5,
        )
      // Chamfered stone with stacked bevels. The glowing lip does not move,
      // making a stable landing plane readable amid the absorption particles.
      let nextRing = 0
      const ring = (mul: number, y: number) => {
        const vertices = rings[nextRing++]
        for (let i = 0; i < 8; i++) corner(bevelX[i] * mul, y, bevelZ[i] * mul, vertices[i])
        return vertices
      }
      // The fixed camera never sees the rear wall under the ledge. Preserve
      // the full top and both side bevels, author only exposed wall faces.
      const band = (s: Masonry, a: Vertex[], b: Vertex[], tint: number, underside = false) => {
        for (let i = underside ? 2 : 0; i < (underside ? 7 : 8); i++)
          s.quad(a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i], tint)
      }
      const color =
        r.type === 'boss' ? 0xff2f58 : r.type === 'mist' ? 0xdc52ff : r.type === 'relic' ? gleam : aqua
      const foundation = ring(0.73, -66)
      const foot = ring(0.89, -37)
      const accent = ring(0.92, -30)
      const wall = ring(1, -21)
      const ledge = ring(1, -7)
      const lip = ring(0.98, -3.2)
      const rim = ring(0.96, 0)
      const inset = ring(0.83, 0)
      band(main, foundation, foot, shadow, true)
      band(main, foot, accent, r.type === 'boss' ? 0xce3540 : gold, true)
      band(main, accent, wall, dark, true)
      band(main, wall, ledge, stone, true)
      const from = lights.count
      band(lights, ledge, lip, color)
      paths.push({ from, end: lights.count, mask: bit(r.id), start: color })
      band(main, lip, rim, slate)
      band(main, rim, inset, slate)
      for (let i = 0; i < 8; i++)
        main.triangle(p, inset[i], inset[(i + 1) % 8], r.type === 'boss' ? 0x571c3b : cliff)
      if (!low) {
        band(lights, ring(0.69, 0.9), ring(0.68, 0.9), color)
        for (const dir of [-1, 1]) {
          const pt = corner(0.74 * dir, -11, 1.02)
          main.column(top(pt, -18 * unit), top(pt, 16 * unit), 6 * unit, gold, 4)
          lights.gemstone(top(pt, 6 * unit), 4 * unit, 12 * unit, gleam)
        }
        for (const j of [-2, -1, 1, 2]) {
          const pt = corner(j * 0.24, -18, 1.025)
          lights.quad(top(pt, -3 * unit), pt, top(pt, 3 * unit), corner(j * 0.24 + 0.042, -18, 1.025), color)
        }
      }
      const center = corner(0, -26, 1)
      lights.gemstone(center, 9 * unit, 24 * unit, color)
      // Curved, lacquered eaves, like the roofs below. Small snow ridges
      // accumulate on the winter ledges. Neither extends into touch space.
      if (!low || spec.towers === 1)
        for (const dir of [-1, 1]) {
          const front = (u: number, h: number) => corner(dir * u, h - 32 + 18 * u ** 5, 1.01 - 0.45 * u ** 5)
          const n = low ? 4 : 7
          for (let i = 0; i < n; i++) {
            const u = i / n,
              v = (i + 1) / n
            main.quad(front(u, -1), front(v, -1), front(v, -10), front(u, -10), art.roof)
            lights.quad(front(u, 2.7), front(v, 2.7), front(v, 0), front(u, 0), art.night ? art.bloom : gleam)
          }
        }
      // Long buttresses are set behind the play plane, leaving stairs open.
      const b = corner(0, -54, -0.54)
      const drop = corner(0, spec.towers === 1 ? -145 : -104, -1.09, new T.Vector3())
      main.column(drop, b, span * 0.096, dark, 6, span * 0.235)
      if (spec.towers === 1) {
        main.column(top(drop, -16 * unit), drop, span * 0.061, gold, 6, span * 0.099)
        lights.gemstone(top(drop, -17 * unit), 9 * unit, 31 * unit, gleam)
        const bead = top(drop, -35 * unit)
        lights.column(top(bead, -23 * unit), bead, 4 * unit, art.accent, 5, 7 * unit)
      }
    }
    for (const d of pedestals) deck(d)

    function stairs(a: Pedestal, b: Pedestal) {
      const path = b.p.clone().sub(a.p)
      const normal = new T.Vector3(path.z, 0, -path.x).normalize()
      const width = Math.min(37, 31 * (a.unit + b.unit) * 0.5) * Math.sqrt(wide)
      const length = path.length()
      const flank = (t: number, offset: number, h: number) => {
        const center = main
          .point()
          .copy(a.p)
          .addScaledVector(path, t)
          .addScaledVector(normal, offset * width)
        center.y += h
        return center
      }
      if (spec.towers === 2 && a.r.lane !== b.r.lane) {
        // Cross-tower edges are raised, lacquered bridges with a lit rim.
        // An edge exists iff the same two rooms are neighbors in the graph.
        const lift = (a.unit + b.unit) * 0.5
        const arch = (t: number, side: number, h = 0) =>
          flank(t, side * 0.78, (17 * sin(t * PI) ** 3 - 3 + h) * lift)
        const n = low ? 7 : 11
        const from = lights.count
        const wood = 0xb43929
        for (let i = 0; i < n; i++) {
          const l = 0.24 + (i * 0.52) / n,
            r = 0.24 + ((i + 1) * 0.52) / n
          main.quad(arch(l, -1), arch(l, 1), arch(r, 1), arch(r, -1), i % 2 ? 0xffbc50 : 0xec8123)
          for (const side of [-1, 1]) {
            main.quad(arch(l, side), arch(r, side), arch(r, side, -13), arch(l, side, -13), wood)
            lights.quad(arch(l, side, 8), arch(r, side, 8), arch(r, side, 5), arch(l, side, 5), aqua)
          }
        }
        for (const t of [0.36, 0.5, 0.64])
          for (const side of [-1, 1]) main.column(arch(t, side, -9), arch(t, side, 12), 2.6 * lift, wood, 4)
        paths.push({ from, end: lights.count, mask: bit(a.r.id) | bit(b.r.id), start: aqua })
        return
      }
      const n = Math.min(low ? 7 : 12, Math.max(4, Math.round(length / 33)))
      for (let i = 0; i < n; i++) {
        const l = i / n,
          u = (i + 1) / n
        const stepY = -4
        const fore = flank(l, -1, stepY),
          aft = flank(l, 1, stepY)
        const back = flank(u, 1, stepY),
          far = flank(u, -1, stepY)
        const rise = back.y - fore.y
        const endL = top(far, -rise),
          endR = top(back, -rise)
        main.quad(fore, aft, endR, endL, i % 2 ? slate : stone)
        if (Math.abs(rise) > 0.1) main.quad(endL, endR, back, far, dark)
      }
      for (const dir of [-1, 1]) {
        const a1 = flank(0.04, dir, -4),
          b1 = flank(0.96, dir, -4)
        main.quad(a1, b1, top(b1, -15), top(a1, -15), shadow)
        const from = lights.count
        lights.quad(a1, b1, top(b1, -3.5), top(a1, -3.5), aqua)
        paths.push({ from, end: lights.count, mask: bit(a.r.id) | bit(b.r.id), start: aqua })
        if (spec.towers === 1) {
          const rail = (t: number) => flank(t, dir, 9 + sin(t * PI) * 9)
          for (let i = 1; i <= 5; i++) {
            const t = i / 7
            main.column(flank(t, dir, -1), rail(t), 2.8, 0xb83038, 4)
            lights.quad(rail(t), rail(t + 1 / 7), top(rail(t + 1 / 7), -3), top(rail(t), -3), 0xffb538)
          }
        }
      }
    }
    for (const a of pedestals)
      for (const b of pedestals) {
        if (a.r.id < b.r.id && a.r.neighbors & bit(b.r.id)) stairs(a, b)
      }
    if (spec.towers === 1)
      for (const dir of [-1, 1]) {
        // Short split pennants frame the arch without covering the stairways.
        const pen = (x: number, y: number, z = -735) => sky(bx + (dir * br * x) / wide, by + br * y, z)
        main.column(pen(0.73, -0.71), pen(1.35, -0.71), 5, gold, 5)
        lights.quad(pen(0.98, -0.68), pen(1.27, -0.68), pen(1.31, 0.42), pen(1.01, 0.52), 0xb91237)
        lights.triangle(pen(1.31, 0.42), pen(1.3, 0.65), pen(1.16, 0.46), 0xe92844)
        lights.triangle(pen(1.16, 0.46), pen(1.04, 0.72), pen(1.01, 0.52), 0xc02138)
        lights.quad(
          pen(1.03, -0.62, -727),
          pen(1.25, -0.62, -727),
          pen(1.25, -0.57, -727),
          pen(1.03, -0.57, -727),
          gleam,
        )
        lights.gemstone(pen(1.17, -0.28, -713), 13, 53, gleam)
      }
    const shell = main.build()
    shell.computeVertexNormals()
    shell.userData.inlays = { paths, buffers: lights.buffers() } satisfies Inlays
    return shell
  }
  const layout = [
    k.width,
    k.height,
    wide,
    low,
    art.index,
    level.index,
    level.seed,
    level.channel,
    level.beat,
    level.difficulty,
  ].join('/')
  const shell = k.fixture?.('tower:temple', layout, buildTemple) ?? buildTemple()
  const { paths, buffers } = shell.userData.inlays as Inlays
  Masonry.mount(k, false, shell)
  const tracks = Masonry.mount(k, true, Brush.mesh(buffers, true))
  const trailColors = tracks.geometry.getAttribute('color')
  const inlay = new T.Color()
  let prior = -1
  function lightPath(mask: number) {
    if (prior === mask) return
    for (const path of paths) {
      if (prior !== -1 && ((prior ^ mask) & path.mask) === 0) continue
      const full = (mask & path.mask) === path.mask
      inlay.setHex(full ? 0xffc52a : path.start)
      for (let i = path.from; i < path.end; i++) trailColors.setXYZ(i, inlay.r, inlay.g, inlay.b)
    }
    prior = mask
    trailColors.needsUpdate = true
  }
  const portal = Masonry.mount(k, true, sealGeometry)
  portal.name = 'tower:eclipse'
  portal.position.copy(pupil)
  return { ground: pedestals, portal, market, lightPath }
}
