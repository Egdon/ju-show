import { Euler, Quaternion, Vector3 } from 'three'
import type { Point } from '../../core/types'
import { Spring } from '../../core/spring'
import { clamp, exposed, intersects, type Plan, type State, type Transit } from './level'

// Locked at 12px by the 4,650-rotation zero-mispull audit (play-audit.ts dist=[12.01,15,...], voices.test.ts +13).
export const tapTolerance = 12
export const pressDepth = 4
export const eye = 1600
export const center = 651
export const boxY = 182
export const rowY = 275
export const unscrewDuration = 0.09
export const modelFlightDuration = 0.224
export const bufferFlightDuration = 0.165
export const flightDuration = (f: Pick<Flight, 'from'>) =>
  f.from === -1 ? modelFlightDuration : bufferFlightDuration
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
  origin?: Vector3
  normal?: Vector3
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
  pivot?: Vector3
  pivotWorld?: Vector3
  released?: boolean
}
export interface Seal {
  slot: number
  time: number
  color: number
  serial: number
}
export interface PlatePose {
  pos: Vector3
  q: Quaternion
  s: number
}
export interface FlightPose {
  t: number
  phase: 'unscrew' | 'fly'
  glint: number
  spinAngle: number
  x: number
  y: number
  r: number
  q: Quaternion
  at: Vector3
  size: number
}
const neutral = new Quaternion()
const defaultNormal = new Vector3(0, 0, 1)
const _euler = new Euler(0, 0, 0, 'XYZ')
const _invQ = new Quaternion()
const _stepQ = new Quaternion()
const _cam = new Vector3()
const _ray = new Vector3()
const _v0 = new Vector3()
const _v1 = new Vector3()
const _v2 = new Vector3()
const _pt: Point = { x: 0, y: 0 }

export function flightPose(f: Flight, out?: FlightPose): FlightPose {
  const fromModel = f.from === -1
  const dur = flightDuration(f)
  const unscrew = fromModel ? unscrewDuration : 0
  const worldNormal = f.normal ?? defaultNormal
  const origin =
    f.origin ??
    _v0.set((f.start.x - 360) * (1 - f.depth / eye), (640 - f.start.y) * (1 - f.depth / eye), f.depth)
  const pullDist = 48

  // Phase 1: Crisp 0.09s helical unscrewing — rapidly spins 2.75 full turns
  // around the local screw axis while backing straight out along plate normal.
  if (fromModel && f.time < unscrew) {
    const h = clamp(f.time / unscrew, 0, 1)
    const ease = 1 - (1 - h) * (1 - h)
    const lift = pullDist * ease
    const at = out
      ? out.at.copy(origin).addScaledVector(worldNormal, lift)
      : origin.clone().addScaledVector(worldNormal, lift)
    const p = project(at, _pt)
    const scale = 1 - at.z / eye
    // Brief bright specular pop right as the shank clears the threads
    const pop = Math.sin(clamp((h - 0.55) / 0.45, 0, 1) * Math.PI)
    const r = ((f.radius * (1 - f.depth / eye)) / Math.max(0.15, scale)) * (1 + 0.16 * pop)
    const spinAngle = ease * Math.PI * 2 * 2.75
    if (out) {
      out.t = 0
      out.phase = 'unscrew'
      out.glint = pop
      out.spinAngle = spinAngle
      out.x = p.x
      out.y = p.y
      out.r = r
      out.q.copy(f.attitude)
      out.size = r * scale
      return out
    }
    return {
      t: 0,
      phase: 'unscrew',
      glint: pop,
      spinAngle,
      x: p.x,
      y: p.y,
      r,
      q: f.attitude.clone(),
      at,
      size: r * scale,
    }
  }

  // Phase 2: Juicy spring-arc flight seamlessly continuing from the extracted point
  const arcLen = Math.max(0.05, dur - unscrew)
  const t = clamp((f.time - unscrew) / arcLen, 0, 1)
  const u = t * t * (3 - 2 * t)
  const startAt = fromModel ? _v1.copy(origin).addScaledVector(worldNormal, pullDist) : origin
  const startPt = fromModel ? project(startAt, _pt) : f.start
  const startDepth = startAt.z
  const startScale = 1 - startDepth / eye
  const startR = fromModel ? (f.radius * (1 - f.depth / eye)) / Math.max(0.15, startScale) : f.radius

  const q = (out ? out.q.copy(f.attitude) : f.attitude.clone()).slerp(neutral, clamp(u * 1.45, 0, 1))
  // C0-continuous spring arc: zero jump at t=0 (end of helical unscrew) and exact landing at t=1
  const arcEnv = Math.sin(t * Math.PI)
  const springKick = arcEnv * (f.torque.x * 26)
  const push = _v2.set(0, 0, springKick).applyQuaternion(q)
  const lateralArc = arcEnv * (startPt.x < 360 ? 44 : -44)
  const x = startPt.x + (f.end.x - startPt.x) * u + lateralArc + push.x
  const y = startPt.y + (f.end.y - startPt.y) * u - 4 * t * (1 - t) * (f.from >= 0 ? 42 : 112) - push.y
  const r = (startR + (20 - startR) * u) * (1 + 0.24 * arcEnv + 0.08 * (f.torque.x - 1) * arcEnv)
  const z = startDepth + push.z + (557 - startDepth) * clamp(u * 1.85, 0, 1)
  const scale = 1 - z / eye
  const at = out
    ? out.at.set((x - 360) * scale, (640 - y) * scale, z)
    : new Vector3((x - 360) * scale, (640 - y) * scale, z)
  const spinAngle = (fromModel ? Math.PI * 2 * 2.75 : 0) + t * Math.PI * 2 * 1.35
  if (out) {
    out.t = t
    out.phase = 'fly'
    out.glint = t < 0.22 ? 1 - t / 0.22 : 0
    out.spinAngle = spinAngle
    out.x = x
    out.y = y
    out.r = r
    out.size = r * scale
    return out
  }
  return {
    t,
    phase: 'fly',
    glint: t < 0.22 ? 1 - t / 0.22 : 0,
    spinAngle,
    x,
    y,
    r,
    q,
    at,
    size: r * scale,
  }
}

export function project(v: Vector3, out?: Point): Point {
  const z = eye / (eye - v.z)
  const x = 360 + v.x * z,
    y = 640 - v.y * z
  if (out) {
    out.x = x
    out.y = y
    return out
  }
  return { x, y }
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
  pressed?: Target
  constructor(
    public g: Plan,
    public reduced: boolean,
  ) {
    this.scale = g.scale
    this.reveal = g.plates.map(() => 0)
    this.orient()
  }
  orient() {
    this.rotation.setFromEuler(_euler.set(this.pitch, this.yaw, 0, 'XYZ'))
    this.scale = this.g.scale * (1 - 0.1 * clamp((Math.abs(this.pitch) - 0.42) * 2, 0, 1))
  }
  world(v: Vector3, out?: Vector3) {
    return (out ? out.copy(v) : v.clone()).multiplyScalar(this.scale).applyQuaternion(this.rotation).add(this.anchor)
  }
  heads(state: State, includeCovered = false) {
    const out: Target[] = []
    _invQ.copy(this.rotation).invert()
    _cam.set(0, 0, eye).sub(this.anchor).applyQuaternion(_invQ).multiplyScalar(1 / this.scale)
    const pins = this.g.pins,
      plates = this.g.plates,
      gone = state.gone,
      remain = state.remain
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i]
      if (gone[pin.id]) continue
      const p = plates[pin.plate]
      _ray.subVectors(_cam, pin.at).normalize()
      const facing = _ray.dot(p.normal)
      if (facing < 0.105) continue
      let cover = -1
      const blockers = pin.blockers
      for (let b = 0; b < blockers.length; b++) {
        const bid = blockers[b]
        if (remain[bid]) {
          cover = bid
          break
        }
      }
      if (cover < 0) {
        for (let j = 0; j < plates.length; j++) {
          const other = plates[j]
          if (other === p || !remain[other.id]) continue
          if (intersects(other, pin.at, _ray, -1)) {
            cover = other.id
            break
          }
        }
      }
      if (cover >= 0 && !includeCovered) continue
      this.world(pin.at, _v0)
      const z = eye / (eye - _v0.z)
      const x = 360 + _v0.x * z,
        y = 640 - _v0.y * z
      if (x < 4 || x > 716 || y < 303 || y > 1054) continue
      out.push({
        x,
        y,
        id: pin.id,
        depth: _v0.z,
        r: (pin.radius * this.scale * eye) / (eye - _v0.z),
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
  fall(s: State, id: number, smashed: boolean, lastPinId?: number) {
    const p = this.g.plates[id]
    const q = this.rotation.clone().multiply(p.q),
      pos = this.world(p.at)
    const n = _v0.copy(p.normal).applyQuaternion(this.rotation).normalize()
    const lastPin = lastPinId !== undefined ? this.g.pins[lastPinId] : undefined
    // Compute real off-center pivot lever arm from plate centroid to last released screw
    const lx = lastPin && lastPin.plate === id ? lastPin.x : (id % 2 ? 1 : -1) * p.w * 0.28
    const ly = lastPin && lastPin.plate === id ? lastPin.y : p.h * 0.22
    const lever = new Vector3(lx, ly, 0).multiplyScalar(this.scale).applyQuaternion(q)
    const leverLen = Math.max(18, lever.length())
    const unitLever = _v1.copy(lever).divideScalar(leverLen)

    // Gravity torque around the last-held corner (r_cm_from_pivot x g)
    // plus unscrew peel-out torque (lever x -normal) gives genuine multi-axis tumble!
    _ray.copy(unitLever).negate()
    _cam.set(0, -1, 0)
    const gravTorque = _v2.crossVectors(_ray, _cam)
    _ray.copy(n).negate()
    const peelTorque = _cam.crossVectors(unitLever, _ray)
    const sideBias = pos.x >= 0 ? 1 : -1
    const spin = new Vector3(
      gravTorque.x * 4.8 + peelTorque.x * 3.1 + sideBias * 1.35,
      gravTorque.y * 3.4 + peelTorque.y * 4.2 + Math.sin(31 + id) * 2.1,
      gravTorque.z * 5.2 + peelTorque.z * 2.7 - sideBias * (1.6 + 0.65 * Math.cos(id)),
    )
    if (smashed) spin.multiplyScalar(1.45)

    // Brief off-center peel push away from the detached corner before gravity pulls down
    const velocity = n.clone().multiplyScalar(smashed ? 440 : 295)
    velocity.x += sideBias * (82 + Math.abs(lx) * 0.45) - unitLever.x * 95
    velocity.y += smashed ? 165 : 72 - unitLever.y * 38
    velocity.z += 78
    this.drops.push({
      id,
      t: 0,
      smashed,
      pos,
      q,
      velocity,
      spin,
      floor: 640 - center + this.g.floor * this.scale - 12,
      bounced: false,
      pivot: lever,
      pivotWorld: pos.clone().add(lever),
      released: smashed,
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
    for (let i = 0; i < this.reveal.length; i++) {
      if (this.reveal[i] > 0) this.reveal[i] = Math.max(0, this.reveal[i] - dt)
    }
    let dw = 0
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i]
      d.t += dt
      _stepQ.setFromEuler(_euler.set(d.spin.x * dt, d.spin.y * dt, d.spin.z * dt, 'XYZ'))
      d.q.premultiply(_stepQ)
      if (!d.released && d.pivot && d.pivotWorld && d.t <= 0.075) {
        // Hold the last-released corner pinned during the 75ms hinge phase so
        // the plate genuinely swings off its final bolt before detaching.
        d.pivot.applyQuaternion(_stepQ)
        d.pos.copy(d.pivotWorld).sub(d.pivot)
      } else {
        if (!d.released && d.pivot) {
          // Inherit tangential release velocity (omega x r_cm_from_pivot) on detach.
          _v1.copy(d.pivot).negate()
          _v2.crossVectors(d.spin, _v1)
          d.velocity.addScaledVector(_v2, 0.55)
          d.released = true
        }
        d.velocity.y -= 4540 * dt
        d.pos.addScaledVector(d.velocity, dt)
      }
      const p = this.g.plates[d.id]
      _invQ.copy(d.q).invert()
      const vertical = _v0.set(0, 1, 0).applyQuaternion(_invQ)
      const support =
        ((Math.abs(vertical.x) * p.w) / 2 + (Math.abs(vertical.y) * p.h) / 2 + Math.abs(vertical.z) * 10) *
        this.scale
      if (!d.bounced && d.t > 0.075 && d.pos.y - support < d.floor && d.velocity.y < 0) {
        d.velocity.y = -d.velocity.y * 0.305
        d.pos.y += Math.min(18, d.floor + support - d.pos.y)
        const outDir = d.pos.x >= 0 ? 1 : -1
        d.velocity.x = d.velocity.x * 1.28 + outDir * 165
        d.velocity.z += 315
        // Floor contact friction kicks the plate into a natural outward cartwheel tumble
        d.spin.set(d.spin.x * 0.72 + 2.6, d.spin.y * 0.7 + outDir * 2.4, d.spin.z * 0.68 - outDir * 3.1)
        d.bounced = true
      }
      if (d.t < (d.smashed ? 0.25 : 0.84)) this.drops[dw++] = d
    }
    this.drops.length = dw
    let fw = 0
    for (let i = 0; i < this.flights.length; i++) {
      const f = this.flights[i]
      f.time += dt
      if (f.time >= 0) f.torque.step(1, dt, 'screwPopFly')
      if (f.time < 0.305) this.flights[fw++] = f
    }
    this.flights.length = fw
    let sw = 0
    for (let i = 0; i < this.seals.length; i++) {
      const c = this.seals[i]
      c.time += dt
      if (c.time < 0.48) this.seals[sw++] = c
    }
    this.seals.length = sw
  }
}

export function platePose(m: Motion, id: number, out?: PlatePose): PlatePose {
  const p = m.g.plates[id]
  let fall: Drop | undefined
  for (let i = 0; i < m.drops.length; i++) {
    if (m.drops[i].id === id) {
      fall = m.drops[i]
      break
    }
  }
  if (fall) {
    const t = fall.t
    const s =
      m.scale * (fall.smashed ? Math.max(0.001, 1 - t * 4) : Math.min(1, Math.max(0.001, (0.84 - t) * 4)))
    if (out) {
      out.pos.copy(fall.pos)
      out.q.copy(fall.q)
      out.s = s
      return out
    }
    return { pos: fall.pos, q: fall.q, s }
  }
  const f = m.flash === id && m.flashTime > 0 ? Math.sin(m.flashTime * 85) * 5 : 0
  _v0.set(f, 0, 0).applyQuaternion(p.q).add(p.at)
  if (out) {
    m.world(_v0, out.pos)
    out.q.copy(m.rotation).multiply(p.q)
    out.s = m.scale
    return out
  }
  return { pos: m.world(_v0), q: m.rotation.clone().multiply(p.q), s: m.scale }
}
