import { retryLayout } from '../../core/config'
import type { PowerAdvice, NearMiss } from '../../core/types'
import { Spring } from '../../core/spring'
import type { Canvas, Check, Context, Level, Mode, Point, Power, Stage, Status } from '../../core/types'
import {
  boxFor,
  candy,
  clamp,
  exposed,
  full,
  generate,
  initial,
  remove,
  type Plan,
  type State,
  type Transit,
} from './level'
import {
  boxX,
  boxY,
  eye,
  flightDuration,
  Motion,
  pocket,
  project,
  tapTolerance,
  tray,
  type Target,
} from './motion'
import { mount } from './stage'
import { lite } from './hud'
import { solve } from './solver'

const pan = (x: number) => clamp((x - 360) / 360, -1, 1)

export function verify(level: Level): Check {
  const g = generate(level)
  const route = solve(g)
  if (!route) return { ok: false, steps: 0, size: g.pins.length, reason: 'No route' }
  const s = initial(g)
  for (const i of route) {
    if (!exposed(g, s, i) || !remove(g, s, i) || full(s)) {
      return { ok: false, steps: s.removed, size: g.pins.length, reason: 'Blocked or tray full' }
    }
  }
  return {
    ok: s.closed * 3 === g.pins.length && s.removed === g.pins.length,
    steps: s.removed,
    size: g.pins.length,
  }
}
export function create(ctx: Context) {
  return new Game(ctx)
}

interface Snapshot {
  v: number
  index: number
  seed: number
  actions: number[]
  yaw: number
  pitch: number
}
export class Game implements Mode {
  readonly g: Plan
  readonly m: Motion
  state: State
  status: Status = 'playing'
  private actionLog: number[] = []
  private revived = false
  private waiting = 0
  private pilotNext = 0.14
  private pilotDrag?: Point
  private pilotTap?: Point
  private autoRoute?: number[]
  private silent = false
  private lastError = -1
  private blockedAt = -10
  private lastWarning = -10
  private lastTap = -10
  private streak = 0

  constructor(readonly ctx: Context) {
    this.g = layoutFor(ctx.level)
    this.state = initial(this.g)
    this.m = new Motion(this.g, ctx.reduce)
    if (ctx.saved) this.restore(ctx.saved as Snapshot)
  }
  get progress() {
    return this.state.removed / this.g.pins.length
  }
  get score() {
    return this.state.removed * 20 + this.state.closed * 85
  }
  get badge() {
    return this.state.removed + '/' + this.g.pins.length
  }
  get active() {
    return this.status === 'playing' && !full(this.state) && this.progress < 1
  }
  targets() {
    return this.m.heads(this.state)
  }
  private transit(t: Transit, start: Point, chain: number) {
    if (this.silent) return
    const { g, m, state: s } = this
    const p = g.pins[t.pin]
    const plate = g.plates[p.plate]
    const end =
      t.box >= 0
        ? tray(t.box, g.slots, t.hole)
        : t.box === -2
          ? { x: 360, y: 270 }
          : pocket(t.hole, s.buffer.length)
    const from = t.from >= 0 ? pocket(t.from, s.buffer.length) : t.from === -2 ? { x: 360, y: 270 } : start
    const delay = t.from === -1 ? 0 : 0.225 + chain * 0.075
    const origin = t.from === -1 ? m.world(p.at) : undefined
    const depth = origin ? origin.z : 450
    const normal = t.from === -1 ? plate.normal.clone().applyQuaternion(m.rotation).normalize() : undefined
    const attitude = m.rotation.clone()
    if (t.from === -1) attitude.multiply(plate.q)
    else attitude.identity()
    m.flights.push({
      ...t,
      start: from,
      end,
      time: -delay,
      radius: t.from === -1 ? (p.radius * m.scale * eye) / (eye - depth) : 19,
      torque: new Spring(),
      attitude,
      depth,
      origin,
      normal,
    })
    if (t.full) m.seals.push({ slot: t.box, time: -delay - flightDuration(t), color: p.color, serial: t.serial })
  }
  private take(id: number, force = false, smash = false) {
    const { g, m, state: s, ctx } = this
    const p = g.pins[id]
    if (!this.active || !p || s.gone[id] || (!force && !exposed(g, s, id))) return false
    const start = project(m.world(p.at))
    let chain = 0
    if (!remove(g, s, id, (t) => this.transit(t, start, t.from === -1 ? 0 : chain++), smash)) return false
    if (this.silent) return true
    this.streak = m.clock - this.lastTap < 0.55 ? this.streak + 1 : 0
    this.lastTap = m.clock
    if (!smash) {
      ctx.fx.sound('screw_ratchet_out', Math.min(12, this.streak + 1), pan(start.x))
      ctx.fx.hit(start.x, start.y, 1, candy[p.color])
    }
    if (!s.remain[p.plate]) {
      m.fall(s, p.plate, smash, id)
      const at = project(m.world(g.plates[p.plate].at))
      ctx.fx.hit(at.x, at.y, smash ? 3 : 2, smash ? '#ffc935' : '#96fbff')
      ctx.fx.sound('screw_plank_fall', Math.min(this.streak, 5), pan(at.x))
      // Keep model uncluttered: emit milestone streak cleanly in upper-right margin only on plate release
      if (!smash) ctx.fx.combo?.(Math.min(3, this.streak + 1), 511, 306)
    }
    if (chain > 1) {
      ctx.fx.sound('cat_smirk_heh', 0, pan(start.x))
      ctx.fx.pop(360, 318, ctx.copy.milestonePops.chainPull, '#fff092')
    }
    const free = s.buffer.filter((b) => b < 0).length
    ctx.fx.danger(free < 2 ? (free === 0 ? 1 : 0.8) : 0)
    if (free === 1 && m.clock - this.lastWarning > 4) {
      this.lastWarning = m.clock
      ctx.fx.sound('cat_panic_yowl')
      ctx.fx.pop(360, 322, ctx.copy.crisisShouts[0], '#ff7184')
    }
    return true
  }
  down(at: Point) {
    if (!this.active) return
    const { m } = this
    m.touched = true
    m.vy = m.vp = m.idle = 0
    m.drag = { ...at }
    m.pressed = m.hit(this.state, at)
  }
  move(at: Point) {
    const m = this.m
    if (!m.drag || !this.active) return
    const dx = at.x - m.drag.x,
      dy = at.y - m.drag.y
    if (m.pressed) {
      // Keep the original down coordinate through finger jitter. Crossing
      // the radius is irreversible, even if the drag returns to its start.
      if (Math.hypot(dx, dy) <= tapTolerance) return
      m.pressed = undefined
    }
    if (!dx && !dy) return
    const yaw = dx * 0.0086,
      pitch = dy * 0.0065
    m.yaw += yaw
    m.pitch = clamp(m.pitch + pitch, -0.96, 1.135)
    m.vy = clamp(yaw * 38, -5.2, 5.2)
    m.vp = clamp(pitch * 38, -2.7, 2.7)
    m.drag = { ...at }
    m.idle = 0
    m.orient()
  }
  up(at: Point) {
    const { m } = this
    if (!m.drag) return
    // Some native touch streams coalesce all moves into the final event.
    this.move(at)
    const hit = m.pressed
    m.pressed = undefined
    m.drag = undefined
    if (!this.active || !hit) return
    if (hit.cover < 0) {
      if (this.take(hit.id)) this.actionLog.push(hit.id)
      return
    }
    if (!this.state.remain[hit.cover]) return
    m.flash = hit.cover
    m.flashTime = 0.14
    this.lastError = hit.cover
    this.blockedAt = m.clock
    this.ctx.fx.hit(hit.x, hit.y, 1, '#ff4666')
    this.ctx.fx.sound('bus_blocked_bonk', 0, pan(hit.x))
    if (m.clock - this.lastWarning > 1.3) {
      this.lastWarning = m.clock
      this.ctx.fx.pop(360, 322, this.ctx.copy.milestonePops.blockedTap, '#fff6cb')
    }
  }
  cancel() {
    this.m.pressed = undefined
    this.m.drag = undefined
    this.m.vy = this.m.vp = 0
    this.pilotDrag = undefined
    this.pilotTap = undefined
  }
  update(dt: number) {
    const { m, ctx } = this
    for (const f of m.flights)
      if (f.from !== -1 && f.time < 0 && f.time + dt >= 0)
        ctx.fx.sound('screw_ratchet_out', Math.min(12, Math.max(this.streak + 1, f.hole + 3)), pan(f.end.x))
    for (const seal of m.seals)
      if (seal.time < 0 && seal.time + dt >= 0) {
        const x = boxX(seal.slot, this.g.slots)
        ctx.fx.sound('screw_box_complete', this.state.closed % 6, pan(x))
        if (seal.serial === 0) ctx.fx.sound('cat_charge_miao', 0, pan(x))
        ctx.fx.hit(x, boxY, 3, '#ffcf39')
      }
    m.animate(dt)
    if (!this.active && this.status === 'playing') {
      this.waiting += dt
      if (full(this.state) && this.waiting >= 0.21) this.status = 'lost'
      if (this.progress === 1 && this.waiting >= 0.92 && m.seals.length === 0) {
        this.status = 'won'
        ctx.fx.sound('cat_jackpot_purr')
      }
    }
  }

  suggestPowerUp(): PowerAdvice | null {
    if (!this.active) return null
    const { buffer, remain } = this.state
    let free = 0
    for (const id of buffer) if (id < 0) free++
    const advice = this.ctx.copy.assist
    if (free === 1) {
      if (this.canUse('break')) return { slot: 'break', badge: advice.socket }
      if (this.canUse('magnet')) return { slot: 'magnet', badge: advice.pull }
    }
    if (
      this.lastError >= 0 &&
      remain[this.lastError] &&
      this.m.clock - this.blockedAt < 2.4 &&
      this.canUse('smash')
    )
      return { slot: 'smash', badge: advice.plate }
    return null
  }
  nearMissMeta(): NearMiss {
    return { left: this.g.pins.length - this.state.removed, reason: this.ctx.copy.fail.full }
  }
  canUse(p: Power) {
    if (!this.active) return false
    if (p === 'break') return this.state.buffer.length < 7
    if (p === 'smash') return this.bestPlate() >= 0
    return this.state.boxes.some((b) => b.serial >= 0)
  }
  private bestPlate() {
    const { state: s, g, m } = this
    if (this.lastError >= 0 && s.remain[this.lastError]) return this.lastError
    let best = -1,
      max = -Infinity
    for (const t of m.heads(s)) {
      const plate = g.pins[t.id].plate
      const unlocks = g.pins.filter((p) => !s.gone[p.id] && p.blockers.includes(plate)).length
      const rank = unlocks * 4 + s.remain[plate] + t.facing
      if (rank > max) {
        max = rank
        best = plate
      }
    }
    return best >= 0 ? best : s.remain.findIndex((n) => n > 0)
  }
  private smash(id: number) {
    if (!this.active || !this.state.remain[id]) return false
    for (const i of this.g.plates[id].pins) if (!this.state.gone[i]) this.take(i, true, true)
    return true
  }
  private magnet() {
    const { state: s, g } = this
    const b = s.boxes.filter((b) => b.serial >= 0).sort((a, b) => b.count - a.count || a.serial - b.serial)[0]
    if (!b || !this.active) return false
    const color = g.queue[b.serial]
    const list = g.pins
      .filter((p) => !s.gone[p.id] && p.color === color)
      .sort((a, b) => Number(exposed(g, s, a.id)) - Number(exposed(g, s, b.id)))
      .slice(0, 3 - b.count)
    for (const p of list) this.take(p.id, true)
    return list.length > 0
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    const { m, state: s } = this
    this.cancel()
    this.autoRoute = undefined
    m.touched = true
    if (p === 'break') {
      s.buffer.push(-1)
      if (!this.silent) {
        this.ctx.fx.hit(pocket(s.buffer.length - 1, s.buffer.length).x, 275, 2, '#fadd4c')
        this.ctx.fx.danger(0)
      }
      this.actionLog.push(-1)
    } else if (p === 'magnet') {
      if (!this.magnet()) return false
      this.actionLog.push(-2)
    } else {
      const id = this.bestPlate()
      if (!this.smash(id)) return false
      this.actionLog.push(-10 - id)
    }
    return true
  }
  revive() {
    if (this.status !== 'lost' || this.revived || !full(this.state)) return false
    const s = this.state
    s.reserve.push(...s.buffer)
    s.buffer.fill(-1)
    this.actionLog.push(-3)
    this.waiting = 0
    this.status = 'playing'
    this.revived = true
    this.autoRoute = undefined
    if (!this.silent) this.ctx.fx.danger(0)
    return true
  }
  save(): Snapshot {
    return {
      v: 3,
      index: this.ctx.level.index,
      seed: this.g.seed,
      actions: [...this.actionLog],
      yaw: this.m.yaw,
      pitch: this.m.pitch,
    }
  }
  private restore(save: Snapshot) {
    if (
      (save.v !== 3 && (save.v !== 2 || this.g.tutorial)) ||
      save.index !== this.ctx.level.index ||
      save.seed !== this.g.seed ||
      !Array.isArray(save.actions) ||
      save.actions.length > this.g.pins.length + 3
    )
      return
    this.silent = true
    let ok = true
    for (const a of save.actions) {
      if (!Number.isSafeInteger(a)) {
        ok = false
        break
      }
      if (a >= 0) ok = this.take(a)
      else if (a === -1) ok = this.use('break')
      else if (a === -2) ok = this.magnet()
      else if (a === -3 && full(this.state)) {
        this.status = 'lost'
        ok = this.revive()
      } else ok = a <= -10 && this.smash(-10 - a)
      if (!ok) break
    }
    this.silent = false
    this.status = 'playing'
    if (!ok) {
      this.state = initial(this.g)
      this.revived = false
      this.actionLog = []
      return
    }
    this.ctx.restored = true
    this.actionLog = [...save.actions]
    this.m.touched = !!this.actionLog.length
    if (Number.isFinite(save.yaw)) this.m.yaw = save.yaw
    if (Number.isFinite(save.pitch)) this.m.pitch = clamp(save.pitch, -0.96, 1.135)
    this.m.orient()
  }
  mount(k: Stage) {
    return mount(this, k)
  }
  lite(c: Canvas, time: number) {
    lite(this, c, time)
  }
  hint(): Target | undefined {
    const t = this.targets(),
      { g, state: s } = this
    if (g.tutorial && !s.closed) {
      const next = g.queue[g.slots]
      const green =
        t.find((h) => h.id === g.route[0]) ??
        t.find((h) => g.pins[h.id].plate === 0 && g.pins[h.id].color === next)
      if (green) return green
      const matching = t.find((h) => g.pins[h.id].color === g.queue[0])
      if (matching) return matching
    }
    return t.find((v) => v.facing > 0.48 && boxFor(g, s, g.pins[v.id].color) >= 0) ?? t[0]
  }
  pilot() {
    const { m, g, state: s } = this
    if (!this.active) return
    if (this.pilotTap) {
      this.up(this.pilotTap)
      this.pilotTap = undefined
      return
    }
    if (m.clock < this.pilotNext) return
    if (!this.autoRoute) this.autoRoute = this.actionLog.length ? (solve(g, s) ?? g.route) : g.route
    const id = this.autoRoute.find((i) => !s.gone[i])
    if (id === undefined) return
    const visible = this.targets()
    const target = visible.find((h) => h.id === id)
    if (target && target.facing > 0.34 && m.hit(s, target)?.id === id) {
      if (this.pilotDrag) {
        this.up(this.pilotDrag)
        this.cancel()
      }
      this.down(target)
      this.pilotTap = target
      this.pilotNext = m.clock + (s.removed < 4 ? 0.185 : 0.314)
      return
    }
    const plate = g.plates[g.pins[id].plate]
    const da = -plate.yaw - m.yaw,
      dp = Math.min(1.1, plate.tilt) - m.pitch
    const angle = Math.atan2(Math.sin(da), Math.cos(da))
    if (!this.pilotDrag) {
      const x = angle > 0 ? 36 : 684
      const attempts = [dp > 0 ? 358 : 928, dp > 0 ? 325 : 995, dp > 0 ? 475 : 840]
      const dx = angle / 0.0086,
        dy = dp / 0.0065
      const pin =
        Math.hypot(dx, dy) > 24
          ? visible.find((h) => h.x + dx > 15 && h.x + dx < 705 && h.y + dy > 311 && h.y + dy < 1040)
          : undefined
      this.pilotDrag = pin
        ? { x: pin.x, y: pin.y }
        : { x, y: attempts.find((y) => !m.hit(s, { x, y })) ?? 312 }
      this.down(this.pilotDrag)
      return
    }
    this.pilotDrag.x += clamp(angle, -0.125, 0.125) / 0.0086
    this.pilotDrag.y += clamp(dp, -0.084, 0.084) / 0.0065
    this.move(this.pilotDrag)
  }
}

const layoutFor = retryLayout(generate)
