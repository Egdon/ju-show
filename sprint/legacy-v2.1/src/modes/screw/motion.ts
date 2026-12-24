import { Euler, Quaternion, Vector3 } from 'three'
import type { Point } from '../../core/types'
import { Spring } from '../../core/spring'
import { clamp, exposed, intersects, local, type Plan, type State, type Transit } from './level'

export const eye = 1600
export const center = 651
export const boxY = 182
export const rowY = 275
export const boxSpace = (slots: number) => Math.min(212, 679 / slots)
export const boxX = (i: number, slots: number) => 360 + (i - (slots - 1) / 2) * boxSpace(slots)
export const tray = (i: number, slots: number, hole: number) => ({
  x: boxX(i, slots) + (hole - 1) * boxSpace(slots) * 0.262,
  y: boxY + 2,
})
export const pocket = (i: number, cap: number) => ({ x: 360 + (i - (cap - 1) / 2) * 71, y: rowY })
export const headRotation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
export interface Target extends Point {
  id: number
  depth: number
  r: number
  facing: number
  cover: number
}
export interface Flight extends Transit {
  start: Point
  end: Point
  radius: number
  time: number
  torque: Spring
  attitude: Quaternion
  depth: number
}
export interface Drop {
  id: number
  t: number
  smashed: boolean
  pos: Vector3
  q: Quaternion
  velocity: Vector3
  spin: Vector3
  floor: number
  bounced: boolean
}
export interface Seal {
  slot: number
  time: number
  color: number
  serial: number
}
const neutral = new Quaternion()
export function flightPose(f: Flight) {
  const t = clamp((f.time - 0.029) / 0.149, 0, 1),
    u = t * t * (3 - 2 * t)
  const q = f.attitude.clone().slerp(neutral, clamp(u * 1.5, 0, 1))
  const lift = (f.torque.x - 0.1) * (1 - u) * 48
  const push = new Vector3(0, 0, lift).applyQuaternion(q)
  const x =
    f.start.x + (f.end.x - f.start.x) * u + Math.sin(t * Math.PI) * (f.start.x < 360 ? 50 : -50) + push.x
  const y = f.start.y + (f.end.y - f.start.y) * u - 4 * t * (1 - t) * (f.from >= 0 ? 37 : 117) - push.y
  const r =
    (f.radius + (20 - f.radius) * u) * (1 + 0.27 * Math.sin(Math.PI * t) + 0.11 * (f.torque.x - 1) * (1 - t))
  const z = f.depth + push.z + (557 - f.depth) * clamp(u * 2, 0, 1)
  const scale = 1 - z / eye
  const at = new Vector3((x - 360) * scale, (640 - y) * scale, z)
  return { t, x, y, r, q, at, size: r * scale }
}

export function project(v: Vector3) {
  const z = eye / (eye - v.z)
  return { x: 360 + v.x * z, y: 640 - v.y * z }
}

export class Motion {
  yaw = -0.555
  pitch = 0.315
  vy = 0
  vp = 0
  rotation = new Quaternion()
  scale: number
  anchor = new Vector3(0, 640 - center, 0)
  clock = 0
  touched = false
  flash = -1
  flashTime = 0
  intro = 0
  drops: Drop[] = []
  flights: Flight[] = []
  seals: Seal[] = []
  reveal: number[]
  idle = 0
  drag?: Point
  constructor(
    public g: Plan,
    public reduced: boolean,
  ) {
    this.scale = g.scale
    this.reveal = g.plates.map(() => 0)
    this.orient()
  }
  orient() {
    this.rotation.setFromEuler(new Euler(this.pitch, this.yaw, 0, 'XYZ'))
    this.scale = this.g.scale * (1 - 0.1 * clamp((Math.abs(this.pitch) - 0.42) * 2, 0, 1))
  }
  world(v: Vector3) {
    return v.clone().multiplyScalar(this.scale).applyQuaternion(this.rotation).add(this.anchor)
  }
  heads(state: State, includeCovered = false) {
    const out: Target[] = []
    const camera = new Vector3(0, 0, eye)
      .sub(this.anchor)
      .applyQuaternion(this.rotation.clone().invert())
      .multiplyScalar(1 / this.scale)
    const ray = new Vector3()
    for (const pin of this.g.pins) {
      if (state.gone[pin.id]) continue
      const p = this.g.plates[pin.plate]
      ray.subVectors(camera, pin.at).normalize()
      const facing = ray.dot(p.normal)
      if (facing < 0.105) continue
      let cover = pin.blockers.find((i) => state.remain[i]) ?? -1
      if (cover < 0) {
        for (const other of this.g.plates) {
          if (other === p || !state.remain[other.id]) continue
          if (intersects(other, pin.at, ray, -1)) {
            cover = other.id
            break
          }
        }
      }
      if (cover >= 0 && !includeCovered) continue
      const v = this.world(pin.at),
        pos = project(v)
      if (pos.x < 4 || pos.x > 716 || pos.y < 303 || pos.y > 1054) continue
      out.push({
        ...pos,
        id: pin.id,
        depth: v.z,
        r: (pin.radius * this.scale * eye) / (eye - v.z),
        facing,
        cover,
      })
    }
    return out.sort((a, b) => b.depth - a.depth)
  }
  hit(state: State, at: Point) {
    let best: Target | undefined,
      dist = Infinity
    for (const t of this.heads(state, true)) {
      const d = Math.hypot(t.x - at.x, t.y - at.y)
      if (d > Math.max(32, t.r * 1.28)) continue
      const cost = d + (t.cover < 0 ? 0 : 24)
      if (cost < dist) {
        dist = cost
        best = t
      }
    }
    return best
  }
  fall(s: State, id: number, smashed: boolean) {
    const p = this.g.plates[id]
    const q = this.rotation.clone().multiply(p.q),
      pos = this.world(p.at)
    const n = p.normal.clone().applyQuaternion(this.rotation)
    const dir = pos.x >= 0 ? 1 : -1
    const velocity = n.multiplyScalar(383)
    velocity.x += dir * (98 + Math.sin(19 * id) * 60)
    velocity.y += 95
    velocity.z += 70
    this.drops.push({
      id,
      t: 0,
      smashed,
      pos,
      q,
      velocity,
      spin: new Vector3(dir * 3.32, Math.sin(31 + id) * 4.2, -dir * (2.5 + 0.87 * Math.cos(id))),
      floor: 640 - center + this.g.floor * this.scale - 12,
      bounced: false,
    })
    for (const pin of this.g.pins)
      if (pin.blockers.includes(id) && exposed(this.g, s, pin.id)) this.reveal[pin.plate] = 0.31
  }
  animate(dt: number) {
    this.clock += dt
    this.idle += dt
    this.flashTime -= dt
    this.intro = Math.min(1, this.intro + dt * 2.5)
    if (!this.drag) {
      this.yaw += this.vy * dt
      this.pitch = clamp(this.pitch + this.vp * dt, -0.96, 1.135)
      const damp = Math.pow(this.reduced ? 0.66 : 0.88, dt * 60)
      this.vy *= damp
      this.vp *= damp
      this.orient()
    }
    this.reveal.forEach((v, i) => {
      if (v > 0) this.reveal[i] = Math.max(0, v - dt)
    })
    for (const d of this.drops) {
      d.t += dt
      d.velocity.y -= 4620 * dt
      d.pos.addScaledVector(d.velocity, dt)
      d.q.premultiply(new Quaternion().setFromEuler(new Euler(d.spin.x * dt, d.spin.y * dt, d.spin.z * dt)))
      const p = this.g.plates[d.id]
      const vertical = new Vector3(0, 1, 0).applyQuaternion(d.q.clone().invert())
      const support =
        ((Math.abs(vertical.x) * p.w) / 2 + (Math.abs(vertical.y) * p.h) / 2 + Math.abs(vertical.z) * 10) *
        this.scale
      if (!d.bounced && d.t > 0.08 && d.pos.y - support < d.floor && d.velocity.y < 0) {
        d.velocity.y = -d.velocity.y * 0.265
        d.pos.y += Math.min(18, d.floor + support - d.pos.y)
        d.velocity.z += 332
        d.velocity.x *= 1.4
        d.spin.multiplyScalar(-0.68)
        d.bounced = true
      }
    }
    this.drops = this.drops.filter((d) => d.t < (d.smashed ? 0.25 : 0.78))
    for (const f of this.flights) {
      f.time += dt
      if (f.time >= 0) f.torque.step(1, dt, 'screwPopFly')
    }
    this.flights = this.flights.filter((f) => f.time < 0.23)
    for (const c of this.seals) c.time += dt
    this.seals = this.seals.filter((c) => c.time < 0.44)
  }
}

export function platePose(m: Motion, id: number) {
  const p = m.g.plates[id],
    fall = m.drops.find((d) => d.id === id)
  if (fall) {
    const t = fall.t
    return {
      pos: fall.pos,
      q: fall.q,
      s: m.scale * (fall.smashed ? Math.max(0.001, 1 - t * 4) : Math.min(1, Math.max(0.001, (0.78 - t) * 4))),
    }
  }
  const f = m.flash === id && m.flashTime > 0 ? Math.sin(m.flashTime * 85) * 5 : 0
  return { pos: m.world(local(p, f, 0, 0)), q: m.rotation.clone().multiply(p.q), s: m.scale }
}
