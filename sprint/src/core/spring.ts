// Second order integrator and tuned presets from design spec 07.

export interface SpringConfig {
  readonly f: number
  readonly zeta: number
  readonly r: number
}

export const SPRING_PRESETS = {
  uiBtnPress: { f: 6.5, zeta: 0.55, r: 1.2 },

  modalSlam: { f: 4.2, zeta: 0.42, r: 2.0 },

  screwPopFly: { f: 5.0, zeta: 0.58, r: -0.6 },

  busBrakePitch: { f: 4.8, zeta: 0.45, r: 1.8 },

  charSquash: { f: 7.0, zeta: 0.44, r: 1.5 },

  crownFollow: { f: 3.2, zeta: 0.46, r: -0.4 },

  capeTailLag: { f: 2.4, zeta: 0.52, r: -0.7 },

  stackSway: { f: 2.6, zeta: 0.5, r: -0.5 },

  rockBounce: { f: 6.0, zeta: 0.36, r: 1.0 },

  camFollow: { f: 3.0, zeta: 0.92, r: 0.2 },

  camFovKick: { f: 5.2, zeta: 0.55, r: 1.6 },

  crowdBoids: { f: 3.8, zeta: 0.78, r: 0.0 },
} as const satisfies Record<string, SpringConfig>

export type SpringPresetId = keyof typeof SPRING_PRESETS

const PI = Math.PI
const TAU = PI * 2
const MAX_FRAME_DT = 0.05
const TARGET_SUBSTEP = 1 / 60

export class SecondOrderDynamics {
  private w = 0
  private z = 0
  private d = 0
  private k1 = 0
  private k2 = 0
  private k3 = 0

  public xp: number
  public y: number
  public yd: number

  constructor(cfg: SpringConfig, x0 = 0) {
    this.xp = x0
    this.y = x0
    this.yd = 0
    this.configure(cfg)
  }

  public configure(cfg: SpringConfig): void {
    const f = Math.max(0.05, cfg.f)
    const z = Math.max(0.01, cfg.zeta)
    this.w = TAU * f
    this.z = z
    this.d = this.w * Math.sqrt(Math.abs(z * z - 1))
    this.k1 = z / (PI * f)
    this.k2 = 1 / (this.w * this.w)
    this.k3 = (cfg.r * z) / this.w
  }

  public reset(x0: number, vel0 = 0): void {
    this.xp = x0
    this.y = x0
    this.yd = vel0
  }

  public impulse(deltaVel: number): void {
    this.yd += deltaVel
  }

  public update(rawDt: number, x: number, xd?: number): number {
    if (!Number.isFinite(rawDt) || rawDt <= 1e-6) return this.y
    const dt = rawDt > MAX_FRAME_DT ? MAX_FRAME_DT : rawDt

    let targetVel: number
    if (xd !== undefined) {
      targetVel = xd
      this.xp = x
    } else {
      targetVel = (x - this.xp) / dt
      this.xp = x
    }

    const substeps = dt > TARGET_SUBSTEP ? Math.ceil(dt / TARGET_SUBSTEP) : 1
    const T = dt / substeps

    let k1Stable: number
    let k2Stable: number
    if (this.w * T < this.z) {
      k1Stable = this.k1
      const c1 = 0.5 * T * T + 0.5 * T * this.k1
      const c2 = T * this.k1
      k2Stable = this.k2 > c1 ? (this.k2 > c2 ? this.k2 : c2) : c1 > c2 ? c1 : c2
    } else {
      const t1 = Math.exp(-this.z * this.w * T)
      const alpha = 2 * t1 * (this.z <= 1 ? Math.cos(T * this.d) : Math.cosh(T * this.d))
      const beta = t1 * t1
      const denom = 1 + beta - alpha
      const t2 = T / (denom > 1e-7 ? denom : 1e-7)
      k1Stable = (1 - beta) * t2
      k2Stable = T * t2
    }

    const invK2 = 1 / k2Stable
    for (let i = 0; i < substeps; i++) {
      const xSub = i === substeps - 1 ? x : x - targetVel * T * (substeps - 1 - i)
      this.y += T * this.yd
      this.yd += T * (xSub + this.k3 * targetVel - this.y - k1Stable * this.yd) * invK2
    }
    return this.y
  }
}

export class SecondOrderVec3 {
  private readonly sx: SecondOrderDynamics
  private readonly sy: SecondOrderDynamics
  private readonly sz: SecondOrderDynamics
  public readonly value: [number, number, number]

  constructor(cfg: SpringConfig, x0 = 0, y0 = 0, z0 = 0) {
    this.sx = new SecondOrderDynamics(cfg, x0)
    this.sy = new SecondOrderDynamics(cfg, y0)
    this.sz = new SecondOrderDynamics(cfg, z0)
    this.value = [x0, y0, z0]
  }

  public reset(x: number, y: number, z: number): void {
    this.sx.reset(x)
    this.sy.reset(y)
    this.sz.reset(z)
    this.value[0] = x
    this.value[1] = y
    this.value[2] = z
  }

  public impulse(vx: number, vy: number, vz: number): void {
    this.sx.impulse(vx)
    this.sy.impulse(vy)
    this.sz.impulse(vz)
  }

  public update(dt: number, tx: number, ty: number, tz: number): readonly [number, number, number] {
    this.value[0] = this.sx.update(dt, tx)
    this.value[1] = this.sy.update(dt, ty)
    this.value[2] = this.sz.update(dt, tz)
    return this.value
  }
}

export class CameraTraumaShaker {
  public trauma = 0
  private dirX = 0
  private dirY = 0
  private clock = 0
  public readonly outOffset: [number, number, number] = [0, 0, 0]

  public add(amount: number, dx = 0, dy = 0): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount))
    if (dx !== 0 || dy !== 0) {
      this.dirX = dx
      this.dirY = dy
    }
  }

  public update(
    rawDt: number,
    maxPx = 0.35,
    maxRollRad = 0.025,
    decayPerSec = 2.8,
  ): readonly [number, number, number] {
    const dt = Math.min(Math.max(0, rawDt), MAX_FRAME_DT)
    this.clock += dt * 47.0
    this.trauma = Math.max(0, this.trauma - decayPerSec * dt)
    const shake = this.trauma * this.trauma
    if (shake < 1e-4) {
      this.outOffset[0] = 0
      this.outOffset[1] = 0
      this.outOffset[2] = 0
      return this.outOffset
    }
    const nx = Math.sin(this.clock * 1.13) * 0.65 + Math.cos(this.clock * 2.41) * 0.35
    const ny = Math.cos(this.clock * 1.37) * 0.65 + Math.sin(this.clock * 2.19) * 0.35
    const nr = Math.sin(this.clock * 1.79)
    this.outOffset[0] = (nx * 0.7 + this.dirX * 0.3) * maxPx * shake
    this.outOffset[1] = (ny * 0.7 + this.dirY * 0.3) * maxPx * shake
    this.outOffset[2] = nr * maxRollRad * shake
    return this.outOffset
  }
}

export class Spring {
  private integrator: SecondOrderDynamics
  private preset = 'uiBtnPress'
  constructor(start = 0) {
    this.integrator = new SecondOrderDynamics(SPRING_PRESETS.uiBtnPress, start)
  }
  get x() {
    return this.integrator.y
  }
  set x(v: number) {
    this.integrator.reset(v)
  }
  get v() {
    return this.integrator.yd
  }
  set v(velocity: number) {
    this.integrator.yd = velocity
  }
  step(target: number, dt: number, preset = 'uiBtnPress') {
    if (this.preset !== preset) {
      this.preset = preset
      this.integrator.configure(SPRING_PRESETS[preset as SpringPresetId] || SPRING_PRESETS.uiBtnPress)
    }
    return this.integrator.update(dt, target)
  }
  reset(value: number) {
    this.integrator.reset(value)
  }
  kick(velocity: number) {
    this.integrator.impulse(velocity)
  }
}

// Exact solution of a critically damped second order system for a target
// held over one sample. Remove momentum away from a newly reversed target
// and bound the incoming velocity to the non-crossing solution.
export class LaneSpring {
  x = 0
  v = 0
  reset(x: number, velocity = 0) {
    this.x = x
    this.v = velocity
  }
  step(target: number, dt: number) {
    if (dt <= 0) return this.x
    const distance = target - this.x
    if (Math.abs(distance) < 1e-6) {
      this.reset(target)
      return this.x
    }
    const omega = Math.abs(distance) > 0.39 ? 50 : 39
    const incoming = Math.max(0, Math.min(omega, this.v / distance)) * distance
    const slope = omega * distance - incoming
    const fade = Math.exp(-omega * dt)
    this.v = (incoming + omega * slope * dt) * fade
    this.x = target - (distance + slope * dt) * fade
    return this.x
  }
}
