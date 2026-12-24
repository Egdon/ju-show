import * as T from 'three'
import type { Kit } from './kit'
import { Spring } from '../core/spring'
import type { Game } from '../game'
import { landmarks } from '../core/save'
import { unlockAt } from '../meta/cat-city'
import { fish, paw } from '../controls'
import { image, line, star, text, type Ctx } from '../paint'

const dyes = [0xff5268, 0x22d47b, 0x29a8ff, 0xff7a29, 0xffb800, 0x38bdf8]
const { sin, cos, PI } = Math
export const citySpots = Array.from({ length: 6 }, (_, i) => ({
  x: 148 + (i % 3) * 212,
  y: 412 + Math.floor(i / 3) * 306,
}))
export function district(k: Kit, g: Game) {
  const low = k.quality === 'low'
  const top = new T.Group()
  k.group.add(top)
  const ornaments = new T.Group()
  const shopFronts = citySpots.map((p, i) => {
    const row = new T.Group(),
      block = dyes[i],
      on = g.save.campaignClearedMax >= unlockAt[i]
    const set = (m: T.Mesh, x: number, y: number, z: number) => {
      m.position.set(x, y, z)
      row.add(m)
      return m
    }
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, r = 0) =>
      set(k.box(w, h, d, c, low ? 0 : r), x, y, z)
    const tier = (
      r1: number,
      r2: number,
      h: number,
      c: number,
      x: number,
      y: number,
      z: number,
      sides = low ? 10 : 18,
    ) => set(new T.Mesh(new T.CylinderGeometry(r1, r2, h, sides), k.mat(c)), x, y, z)
    const tower = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      face: number,
      angle = 0,
    ) => {
      const unit = new T.Mesh(
        k.geometry('prop_cottage_house', low),
        new T.MeshPhongMaterial({ vertexColors: true, color: face }),
      )
      unit.scale.set(sx, sy, sz)
      unit.rotation.y = angle
      return set(unit, x, y, z)
    }
    // Soft cloud puffs seat each blind-box miniature shop diorama cleanly.
    for (let j = 0; j < 8; j++) {
      const a = j * PI * 0.25,
        r = 22 + 7 * (1 + cos(j * 2.4 + i))
      set(
        new T.Mesh(
          new T.SphereGeometry(1, low ? 6 : 9, low ? 3 : 5).scale(r * 1.38, r * 0.65, r),
          k.mat(j % 2 === 0 ? 0xd8f0ff : 0xffffff),
        ),
        sin(a) * 78,
        -35 + 5 * sin(a + i),
        cos(a) * 73,
      )
    }
    // Crisp modern porcelain & brushed-gold miniature toy display plinths
    tier(97, 83, 36, 0xe2ebf6, 0, -27, 0, 24)
    tier(97, 97, 9, 0xf4cd6c, 0, -12, 0, 24)
    tier(95, 99, 14, block, 0, -2, 0, 24)
    tier(91, 95, 6, i === 2 ? 0x38bdf8 : 0xf8fafd, 0, 7, 0, 24)
    const slate = 0x334155,
      cream = 0xfff4d6,
      cel = 0xbae6fd
    if (i === 0) {
      tower(0, 8, -10, 114, 109, 103, 0xffd7ad)
      box(0, 89, 40, 131, 27, 13, 0xe63950, 6)
      for (let n = -3; n < 4; n++) {
        const a = n % 2 ? cream : 0xff5268
        box(n * 19, 62, 54, 19, 9, 39, a, 2).rotation.x = 0.31
        box(n * 19, 51, 72, 19, 15, 7, a, 4)
      }
      box(0, 31, 63, 123, 14, 24, 0xf59e0b, 4)
      for (const s of [-1, 1]) {
        box(s * 57, 36, 59, 8, 49, 9, 0x92400e)
        box(s * 71, 29, 0, 26, 40, 36, 0xffc426, 6)
      }
    } else if (i === 1) {
      tower(0, 9, -8, 102, 100, 107, 0xbbf7d0)
      box(0, 55, 49, 134, 79, 18, slate, 9)
      for (let s = -1; s <= 1; s++) box(s * 44, 50, 59, 39, 55, 5, s ? 0x10b981 : 0xfde047, 2)
      box(0, 88, 59, 136, 12, 21, block, 3)
      box(0, 118, 0, 140, 8, 12, 0xf8fafc, 4)
      for (const s of [-1, 1]) {
        for (const j of [0, 1])
          tier(j ? 16 : 27, j ? 16 : 27, 14, j ? 0x34d399 : 0x334155, s * (52 + j * 13), 118, 0).rotation.z =
            PI * 0.5
        box(s * 64, 52, 35, 12, 94, 30, 0x475569)
      }
    } else if (i === 2) {
      tier(78, 65, 30, 0xf1f5f9, 0, 20, 0, 20)
      tier(76, 76, 9, 0x0ea5e9, 0, 38, 0, 20)
      tier(22, 39, 45, 0x94a3b8, 0, 48, 0)
      tier(54, 26, 20, 0xffd24c, 0, 73, 0)
      tier(48, 48, 7, cel, 0, 86, 0)
      tier(14, 20, 20, 0x38bdf8, 0, 99, 0)
      const token = set(new T.Mesh(k.geometry('prop_coin_star', true), k.mat(0xffdf41)), 0, 101, 0)
      token.scale.setScalar(46)
      for (let u = 0; u < 8; u++) {
        const a = u * 0.785
        tier(4, 7, 33, cel, sin(a) * 45, 62, cos(a) * 45).rotation.z = -0.22 * sin(a)
      }
    } else if (i === 3) {
      tower(0, 9, -9, 136, 113, 109, 0xffedd5)
      box(0, 53, 45, 123, 79, 14, slate, 7)
      for (let n = 0; n < 4; n++) box(0, 71 - n * 11, 56, 106, 9, 11, n % 2 ? 0x94a3b8 : 0x64748b)
      for (const s of [-1, 1]) box(57 * s, 44, 59, 11, 72, 14, 0xf97316, 3)
      box(0, 91, 50, 138, 24, 29, 0xff5268, 6)
      box(0, 18, 69, 93, 5, 43, 0xfbbf24)
      for (let n = -3; n <= 3; n++) box(n * 11, 17, 75, 6, 6, 31, slate).rotation.y = 0.16
    } else if (i === 4) {
      tower(0, 9, -11, 95, 112, 104, 0xfff8dc)
      for (const s of [-1, 1]) {
        tower(54 * s, 8, 23, 41, 75, 53, 0xffe49e)
        tier(0, 29, 43, 0xff6b52, s * 54, 99, 23, 6)
        tier(6, 6, 11, 0xffcf33, s * 54, 123, 23, 6)
      }
      for (const j of [0, 1, 2])
        box(0, 17 - j * 5, 45 + j * 13, 59 + 14 * j, 9, 26, j % 2 ? 0xff5268 : 0xfde047)
      tier(12, 55, 47, 0x0ea5e9, 0, 129, -6, 6)
      tier(7, 7, 19, 0xffcf33, 0, 155, -6, 6)
    } else {
      tower(0, 9, -12, 108, 84, 99, 0xe0f2fe)
      for (const s of [-1, 1]) {
        box(42 * s, 86, 22, 9, 136, 17, 0x0ea5e9, 4).rotation.z = s * 0.125
        box(42 * s, 82, 37, 6, 90, 6, 0xbae6fd)
      }
      box(0, 113, 24, 128, 73, 16, 0xff5268, 8)
      box(0, 113, 35, 116, 60, 11, 0x1e293b, 6)
      for (const s of [-1, 1])
        for (let n = -3; n < 4; n++) box(17 * n, 113 + s * 30, 44, 8, 5, 6, n % 2 ? 0xfde047 : cel, 1)
      box(0, 155, 23, 4, 38, 5, 0xf8fafc)
      box(0, 166, 23, 11, 11, 11, 0xff4760, 2)
    }
    k.batch(row)
    row.traverse((m) => {
      if (m instanceof T.Mesh) {
        const mat = m.material as T.MeshPhongMaterial
        mat.color.setHex(on ? 0xffffff : 0x94a3b8)
        mat.emissive.setHex(on ? 0x121216 : 0x0f172a)
      }
    })
    top.add(row)
    return row
  })
  const caps = new T.InstancedMesh(k.geometry('prop_crown_imperial', true), k.mat(0xffc718, 'gold'), 6)
  const water = new T.InstancedMesh(
    new T.OctahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0x7dd3fc, toneMapped: false }),
    28,
  )
  caps.frustumCulled = water.frustumCulled = false
  top.add(caps, water, ornaments)
  const scratch = new T.Object3D(),
    swells = citySpots.map(() => new Spring(1))
  let seen = g.unlocked
  return {
    sync(time: number, dt: number) {
      const t = g.options.reduce ? 1 : time
      if (g.unlocked !== seen) {
        swells[g.selected].reset(0.45)
        seen = g.unlocked
      }
      for (const [i, p] of citySpots.entries()) {
        const selected = g.selected === i
        const height = g.save.city.levels[landmarks[i]]
        const s = swells[i].step((selected ? 1.03 : 0.91) * (1 + height * 0.006), dt, 'rockBounce')
        const obj = shopFronts[i]
        obj.scale.setScalar(s)
        obj.position.set((p.x - 360) * k.stretch, 640 - p.y + sin(i + t * 1.83) * 3, 0)
        obj.rotation.set(0.18, ((i % 3) - 1) * -0.157 + 0.13 * sin(i + t * 1.47), 0)
        scratch.position.copy(obj.position)
        scratch.position.y += s * [126, 145, 159, 129, 151, 171][i] + sin(4 * t) * 6
        scratch.position.x += i === 1 || i === 4 ? 52 : 0
        scratch.position.z = 25
        scratch.rotation.set(0.19, t * 1.48, -0.13)
        scratch.scale.setScalar(height ? 34 : 0.001)
        scratch.updateMatrix()
        caps.setMatrixAt(i, scratch.matrix)
      }
      const basin = shopFronts[2]
      for (let i = 0; i < 28; i++) {
        const a = i * 2.4 + t * 0.26,
          p = (t * 1.2 + i * 0.313) % 1,
          r = p * 50
        scratch.position.copy(basin.position)
        scratch.position.x += sin(a) * r
        scratch.position.z += cos(a) * r
        scratch.position.y += 91 + Math.sin(p * PI) * 48 - p * 58
        scratch.rotation.set(0.24, 0, cos(a) * p)
        scratch.scale.set(3.5, 6.5, 3.5)
        scratch.updateMatrix()
        water.setMatrixAt(i, scratch.matrix)
      }
      caps.instanceMatrix.needsUpdate = water.instanceMatrix.needsUpdate = true
    },
  }
}
export function signs(c: Ctx, g: Game) {
  const t = g.options.reduce ? 1 : g.now
  for (const [i, p] of citySpots.entries()) {
    const x = p.x,
      y = p.y - 122
    if (i === 0) fish(c, x, y, 22)
    if (i === 3) text(c, 'P', x, y + 15, 36, 'white', '#08488a', 3)
    if (i === 5) paw(c, x, y, 22, '#fde047')
    if (i === g.selected) {
      const lift = y - 48 + 7 * sin(5 * t)
      star(c, x - 73, y, 11, '#fff9cc', 4, t)
      star(c, x + 68, y - 21, 13, '#ffb800', 4, -t)
      for (let j = 0; j < 2; j++) {
        for (const s of [-1, 1])
          line(c, x + s * 14, lift - 10 - 12 * j, x, lift - 12 * j, j ? '#fff' : '#ffb800', 6.5)
      }
      if (g.age - g.townTime < 0.77) image(c, 'vfx_light_beam_cone', x, p.y - 76, 165, 217, 0, 0.51)
    }
  }
}
