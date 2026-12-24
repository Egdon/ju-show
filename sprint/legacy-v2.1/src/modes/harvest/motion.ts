import { clamp, pi, stackLimit, tau, type Material, type Mote, type Valley } from './sim'

// Each chapter has a cool frosted base. The first hearth exposes the
// market paving, its local waterways, and a distinct crown of foliage.
export const terrains = [
  {
    field: 0xffefea,
    frost: 0xb3c5e8,
    fringe: 0x25bebd,
    camp: 0xc78045,
    rock: 0x73869a,
    stripe: 0x058787,
    sky: 0xfff3d8,
    leaves: 0xff89af,
  },
  {
    field: 0xe9fff1,
    frost: 0x71d7d0,
    fringe: 0x168abb,
    camp: 0xba7240,
    rock: 0x457e94,
    stripe: 0x12609a,
    sky: 0xc0ffff,
    leaves: 0x8fe84f,
  },
  {
    field: 0xffe1be,
    frost: 0xf59d6e,
    fringe: 0x6552a0,
    camp: 0xab4d34,
    rock: 0x744876,
    stripe: 0x315582,
    sky: 0xffb269,
    leaves: 0xff7e1c,
  },
  {
    field: 0xd5ecff,
    frost: 0x779bd2,
    fringe: 0x293470,
    camp: 0xa75b37,
    rock: 0x404988,
    stripe: 0x343075,
    sky: 0xa9b9ee,
    leaves: 0xf0faff,
  },
]
export const css = (n: number) => '#' + n.toString(16).padStart(6, '0')
export const grantColor = ['#e57a1e', '#ff163f', '#08e46d']
export const ramp = (t: number) => 1 - (1 - clamp(t)) ** 3
export const popScale = (secs: number) => {
  const t = clamp(secs / 0.39)
  return t >= 1 ? 1 : Math.max(0.001, 1 - Math.cos(t * 9.5) * (1 - t) ** 3)
}
export function radius(s: Valley) {
  if (!s.lit) return 0
  let target = Math.min(s.heat, 18 * (s.clock - s.lit))
  if (s.expand) {
    const i = s.plan.pads.findIndex((p) => p.kind === 'expand')
    target = Math.min(target, 5.57 + 18 * (s.clock - s.builtAt[i]))
  }
  return s.end === 'won' ? target + 18 * s.ending : target
}
export function saleBounce(s: Valley) {
  return Math.max(0, 1 - 6 * (s.clock - s.lastCash))
}
export function running(s: Valley) {
  return Math.min(1, Math.hypot(s.velocity.x, s.velocity.z) / 2)
}
export type Visual = {
  x: number
  y: number
  z: number
  yaw: number
  tilt: number
  scale: number
  kind: Material
}
export const visual = (): Visual => ({ x: 0, y: 0, z: 0, yaw: 0, tilt: 0, scale: 1, kind: 0 })
const layerX = new Float32Array(stackLimit)
const layerZ = new Float32Array(stackLimit)
for (let i = 0; i < stackLimit; i++) {
  layerX[i] = 0.015 * i ** 1.35
  layerZ[i] = 0.0045 * i ** 1.2
}
export function stack(s: Valley, i: number, time: number, pt: Visual) {
  const n = s.stackCount
  const bags = Math.min(n, s.pack.length)
  const k = s.reduced ? 0.22 : 1
  const x = -k * (layerX[i] * (s.velocity.x - s.swayX.x) + layerZ[i] * s.velocity.x)
  const z = -k * (layerX[i] * (s.velocity.z - s.swayZ.x) + layerZ[i] * s.velocity.z)
  const e = 1 / Math.max(1, Math.hypot(x, z) / 1.7)
  const age = s.clock - Math.max(s.lastGather, s.lastCash)
  const wave = age - 0.008 * (n - 1 - i)
  const lift = wave >= 0 && wave < 0.24 ? 0.052 * Math.sin(28 * wave) * (1 - wave / 0.24) : 0
  pt.x =
    s.pos.x +
    1.13 +
    x * e +
    0.032 * Math.sin(time * 6 - i * 0.31) +
    Math.sin(time * 2.8 + i * 0.055) * 0.0068 * i
  pt.z = s.pos.z - 0.68 + z * e - 0.004 * i
  pt.y = s.lift + 1.39 + i * 0.219 + lift + 0.038 * Math.sin(time * 12) * running(s)
  pt.yaw = 0.109 * Math.sin(i * 1.75) + 0.18 * Math.sin(time * 2) + 0.19
  pt.tilt = -Math.atan2(x * e, Math.max(1, i * 0.22))
  pt.kind = i >= n - bags ? s.pack[i - (n - bags)] : 2
  pt.scale = i >= n - 1 && age < 0.18 && !s.reduced ? 0.54 + 0.65 * popScale(age * 2.3) : 1
}
export function axe(s: Valley, i: number, time: number, pt: Visual) {
  const n = s.axeCount
  const b = s.spin
  const phi = b + (i * tau) / n
  const dx = Math.cos(phi),
    dz = Math.sin(phi)
  const rad = s.radius - 0.58 + 0.045 * Math.cos(phi * 3)
  pt.x = s.pos.x + dx * rad
  pt.z = s.pos.z + dz * rad
  pt.y = s.lift * 0.61 + 0.91 + 0.13 * Math.cos(phi * 2) + 0.14 * Math.sin(time * 10)
  pt.scale = 1.16 - 0.017 * n
  pt.tilt = 0.69 + 0.2 * Math.cos(phi * 2)
  pt.yaw = pi / 2 - phi
}
export function projectile(s: Valley, f: Mote, p: Visual) {
  const t = clamp(f.age / f.life)
  const fly = f.path === 'collect' || f.path === 'cash'
  const h = fly ? t * t : t
  const curve = 4 * t * (1 - t)
  p.kind = f.kind
  p.x = f.x + ((fly ? s.pos.x + 1.13 : f.toX) - f.x) * h + f.vx * curve
  p.z = f.z + ((fly ? s.pos.z - 0.68 : f.toZ) - f.z) * h + f.vz * curve
  p.y = f.y + (f.toY + (fly ? s.lift : 0) - f.y) * h + f.vy * curve
  p.yaw = t * 5
  p.tilt = Math.sin(7 * t) * 0.72
  p.scale = f.path === 'shot' ? 0.32 : f.path === 'puff' ? (1 - t) * 0.6 : 0.58 + 0.27 * curve
}
