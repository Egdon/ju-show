import { clamp, pi, stackLimit, tau, type Material, type Mote, type Valley } from './sim'

// Each chapter has a cool frosted base. The first hearth exposes the
// market paving, its local waterways, and a distinct crown of foliage.
export const terrains = [
  {
    field: 0xcfeaff,
    frost: 0x8fbadd,
    fringe: 0x25bebd,
    camp: 0xbb6d35,
    rock: 0x73869a,
    stripe: 0x058787,
    sky: 0xfff3d8,
    leaves: 0xff89af,
  },
  {
    field: 0xc6f1ff,
    frost: 0x77bfd2,
    fringe: 0x168abb,
    camp: 0xb86933,
    rock: 0x457e94,
    stripe: 0x12609a,
    sky: 0xc0ffff,
    leaves: 0x8fe84f,
  },
  {
    field: 0xcbddf9,
    frost: 0x8096cd,
    fringe: 0x6552a0,
    camp: 0xa5502a,
    rock: 0x744876,
    stripe: 0x315582,
    sky: 0xffb269,
    leaves: 0xff7e1c,
  },
  {
    field: 0xc0dcff,
    frost: 0x7395ca,
    fringe: 0x293470,
    camp: 0xac542d,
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
/** Anisotropic build overshoot: (1.35, 0.65) → (0.88, 1.18) → (1, 1). */
export function buildSquash(secs: number) {
  const t = clamp(secs / 0.32)
  if (t >= 1) return { sx: 1, sy: 1, y: 0 }
  if (t < 0.28) {
    const u = t / 0.28
    return {
      sx: 1.35 - 0.47 * u,
      sy: 0.65 + 0.53 * u,
      y: -0.55 * (1 - u),
    }
  }
  const u = (t - 0.28) / 0.72
  const bounce = Math.sin(u * Math.PI)
  return {
    sx: 0.88 + 0.12 * u + 0.04 * bounce,
    sy: 1.18 - 0.18 * u - 0.06 * bounce,
    y: 0,
  }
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
  // Spec whip: δ_i = -0.018 i^1.35 (v-u) - 0.006 i^1.2 v, clamp 1.8m, Δy 0.22
  layerX[i] = 0.018 * i ** 1.35
  layerZ[i] = 0.006 * i ** 1.2
}
export function stack(s: Valley, i: number, time: number, pt: Visual) {
  const n = s.stackCount
  const bags = Math.min(n, s.pack.length)
  const k = s.reduced ? 0.22 : 1
  const x = -k * (layerX[i] * (s.velocity.x - s.swayX.x) + layerZ[i] * s.velocity.x)
  const z = -k * (layerX[i] * (s.velocity.z - s.swayZ.x) + layerZ[i] * s.velocity.z)
  const e = 1 / Math.max(1, Math.hypot(x, z) / 1.8)
  const age = s.clock - Math.max(s.lastGather, s.lastCash)
  const wave = age - 0.008 * (n - 1 - i)
  const lift = wave >= 0 && wave < 0.24 ? 0.052 * Math.sin(28 * wave) * (1 - wave / 0.24) : 0
  // Compress wave travels down the column as a soft squash (not just a Y bob).
  const squash = wave >= 0 && wave < 0.24 ? 1 - 0.12 * Math.sin(Math.PI * (wave / 0.24)) : 1
  pt.x =
    s.pos.x +
    1.13 +
    x * e +
    0.032 * Math.sin(time * 6 - i * 0.31) +
    Math.sin(time * 2.8 + i * 0.055) * 0.0068 * i
  pt.z = s.pos.z - 0.68 + z * e - 0.004 * i
  pt.y = s.lift + 1.39 + i * 0.22 + lift + 0.038 * Math.sin(time * 12) * running(s)
  // A cash-out can add over ten layers between two camera frames.
  // Bend only the projecting tip towards the camera until the spring
  // catches up. Reserve a strip for every layer instead of flattening
  // the whole pile into the same row at the top of the screen.
  if (i >= 12) {
    const { pitch, focus, stretch, distance } = s.view
    const sn = Math.sin(pitch),
      cs = Math.cos(pitch),
      d = distance / s.zoom.x
    const y = pt.y + 0.32,
      headroom = (640 - 210 - 4.5 * (n - i - 1)) / focus
    const z = (y * cs - headroom * (d - y * sn)) / (sn - headroom * cs)
    pt.z = Math.max(pt.z, s.cameraZ.x + z + 0.4)
    const half = ((360 * stretch - 9) * (d - y * sn - (pt.z - s.cameraZ.x + 0.4) * cs)) / focus - 0.86
    pt.x = clamp(pt.x, s.cameraX.x - half, s.cameraX.x + half)
  }
  pt.yaw = 0.109 * Math.sin(i * 1.75) + 0.18 * Math.sin(time * 2) + 0.19
  pt.tilt = -Math.atan2(x * e, Math.max(1, i * 0.22))
  pt.kind = i >= n - bags ? s.pack[i - (n - bags)] : 2
  // Top block: 0.2 → 1.22 → 1.0 over ~160ms.
  if (i >= n - 1 && age < 0.16 && !s.reduced) {
    const u = age / 0.16
    pt.scale = u < 0.35 ? 0.2 + (1.22 - 0.2) * (u / 0.35) : 1.22 - 0.22 * ((u - 0.35) / 0.65)
  } else pt.scale = squash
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

// Clip a passing trail against the same projected ellipse as the coin pass.
// Checking the closest point on the segment also catches long turret shots
// that cross the face with both endpoints well outside it.
const eyes = { x: 0, y: 0 }
export function actorOpacity(s: Valley, x: number, y: number, endX = x, endY = y) {
  s.project(s.pos.x, s.pos.z - 0.25, s.lift + 1.82, eyes)
  const r = 91 * s.zoom.x
  const u = ((x - eyes.x) * s.view.stretch) / r,
    v = (y - eyes.y) / (r * 0.95)
  const dx = ((endX - x) * s.view.stretch) / r,
    dy = (endY - y) / (r * 0.95)
  const t = clamp(-(u * dx + v * dy) / Math.max(1e-6, dx * dx + dy * dy))
  const q = (u + t * dx) ** 2 + (v + t * dy) ** 2
  return 0.12 + 0.88 * clamp((q - 1) * 1.24)
}
