import type { Check, Context, Level, Mode, Point, Power, Stage, Status } from '../../core/types'
import { mockCtx } from '../../core/config'
import { Spring } from '../../core/spring'
import { clamp, GateShooterGenerator, laneAt, type Target } from './level'
import { mount, lite } from './stage'

export type Shatter = {
  t: number
  x: number
  z: number
  kind: Target['kind'] | 'flash' | 'cats' | 'thunder'
  seed: number
  loss?: boolean
}
type Shot = { start: number; id: number; lane: number; tier: number; end: number; target: number }
export class Stampede implements Mode {
  status: Status = 'playing'
  readonly track: GateShooterGenerator
  time = 0
  clock = 0
  elapsed = 0
  cats = 2
  earned = 0
  lost = 0
  peak = 2
  combo = 0
  weapon = 0
  mult = 1
  lastCombo = -9
  lastUp = -9
  lastLoss = -9
  lastTier = -9
  lastBlast = -9
  lastFire = -1
  lastBoss = -9
  lastHit = -1
  shield = 0
  rapid = 0
  stun = 0
  phase: 'road' | 'boss' | 'bonus' = 'road'
  steer = new Spring()
  target = 0
  start?: Point
  origin = 0
  started = false
  revived = false
  shatters: Shatter[] = []
  shots: Shot[] = []
  next = 0
  totalShot = 0
  focus?: Target
  comboPeak = 0
  targetPoint?: (a: Target) => Point
  private index = 0
  casts = 0
  strikeLane = 0
  warningAt = -1
  lastStrike = -9
  armorHit = -9
  get warning() {
    return this.phase === 'boss' && this.warningAt >= 0 && this.stun <= 0
  }
  get strikeTime() {
    return this.track.tutorial ? 1.15 : 0.92
  }
  get strength() {
    return this.track.tutorial ? 0 : Math.min(0.73, 0.45 + this.ctx.level.difficulty * 0.23)
  }
  get charged() {
    return this.strength > 0 && this.hp > this.track.boss.max * this.strength
  }
  private attackBeat() {
    if (this.stun > 0) return
    if (this.warningAt < 0) {
      if (this.time - this.track.bossStart < 0.38 + this.casts * 1.79) return
      this.warningAt = this.time
      this.strikeLane = Math.round(this.x)
      this.ctx.fx.sound('cat_angry_hiss')
      return
    }
    if (this.time - this.warningAt < this.strikeTime) return
    this.warningAt = -1
    this.casts++
    this.lastStrike = this.clock
    const x = 360 + this.strikeLane * 184
    if (Math.abs(this.x - this.strikeLane) < 0.475 && this.shield <= 0) {
      this.hurt(Math.ceil(this.cats * 0.26 + 3))
    } else {
      this.earned += 15
      this.ctx.fx.sound('combo_chime_c5', 9)
      this.ctx.fx.pop(360 + this.x * 177, 614, '+15', '#ffef31')
    }
    this.ctx.fx.hit(x, 818, 2, '#ff4536')
  }
  constructor(readonly ctx: Context) {
    this.track = new GateShooterGenerator(ctx.level)
    if (ctx.level.index > 2) this.cats = this.peak = 3
    if (ctx.level.channel !== 'daily') this.cats = this.peak = this.cats + Math.floor((ctx.barracks || 0) / 2)
    this.restore(ctx.saved)
  }
  get tier() {
    return Math.min(3, this.weapon + (this.rapid > 0 ? 2 : 0))
  }
  get x() {
    return clamp(this.steer.x, -1.13, 1.13)
  }
  get hp() {
    return Math.max(0, this.track.boss.hp)
  }
  get progress() {
    return this.status === 'won' ? 1 : clamp(this.time / this.track.duration, 0, 0.999)
  }
  get score() {
    return (this.earned + this.cats + this.comboPeak * 3) * this.mult
  }
  get bonus() {
    return this.mult * 5
  }
  get badge() {
    return String(this.cats)
  }
  down(p: Point) {
    if (this.status !== 'playing') return
    if (!this.started) this.ctx.fx.sound('cat_charge_miao')
    this.started = true
    this.start = { ...p }
    this.origin = this.x
  }
  move(p: Point) {
    if (this.start) this.target = clamp(this.origin + (p.x - this.start.x) / 178, -1.08, 1.08)
  }
  up(p: Point) {
    this.move(p)
    this.cancel()
  }
  cancel() {
    this.start = undefined
  }
  pilot() {
    if (!this.started) this.down({ x: 360, y: 780 })
    const t = this.time,
      tutorial = this.track.tutorial
    let aim = 0
    for (const a of this.track.rows) {
      if (a.done || a.at < t || a.born > t || a.kind === 'wall' || a.kind === 'boss') continue
      const gap = a.at - t
      if (a.kind === 'gate') {
        if (a.lane === 0 && a.at > 1) continue
        if (a.value === 28) continue
        aim = laneAt(a, t)
      } else if (a.kind === 'box') {
        if (a.tier <= this.weapon) continue
        aim = a.lane
      } else if (gap < 1.18 || tutorial) aim = 0
      else continue
      break
    }
    const box = this.track.rows.find(
      (a) => a.kind === 'box' && !a.done && a.tier > this.weapon && a.at >= t && a.at - t < 1.65,
    )
    if (box && t > 0.93) aim = box.lane
    if (this.warning) aim = this.strikeLane === 0 ? 1 : 0
    this.drive(aim)
  }
  drive(aim: number) {
    if (!this.start) this.down({ x: 360, y: 810 })
    if (this.start) this.move({ x: this.start.x + (aim - this.origin) * 178, y: this.start.y })
  }
  private effect(kind: Shatter['kind'], x: number, z = 0, loss = false) {
    this.shatters.push({ t: this.clock, kind, x, z, seed: this.index++, loss })
    if (this.shatters.length > 42) this.shatters.shift()
  }
  private impact(a: Target, amount: number, quiet = false) {
    const { fx, copy } = this.ctx
    const point = this.targetPoint?.(a)
    const x = clamp(point?.x ?? 360 + laneAt(a, this.time) * 167, 63, 657),
      y = clamp(point?.y ?? 790 - (a.at - this.time) * 175, 157, 827)
    const last = a.hp
    if (last <= 0 || a.done) return
    // Red shields belong to a fixed reserve visible behind the front row.
    // They collide on the bridge even when the player clears the front ranks.
    if (!quiet && a.kind === 'crowd') {
      const reserve = Math.round(a.max * (this.track.tutorial ? 0.45 : 0.26))
      if (last <= reserve) return
      amount = Math.min(last - reserve, amount)
    }
    a.hit = this.clock
    a.hp = Math.max(0, a.hp - amount)
    if (
      a.kind === 'boss' &&
      this.strength > 0 &&
      last > a.max * this.strength &&
      a.hp <= a.max * this.strength
    ) {
      this.armorHit = this.clock
      fx.sound('gate_crate_smash', 12)
      fx.hit(360, 392, 3, '#85eaff')
      this.effect('flash', 0, -2.7)
    }
    if (a.kind === 'crowd' && Math.floor(last / 3) > Math.floor(a.hp / 3))
      this.effect('flash', laneAt(a, this.time), -Math.min(14, (a.at - this.time) * 6))
    if (a.hp > 0) {
      if (!quiet && this.clock - this.lastHit > 0.126) {
        fx.hit(x, y, 1, a.kind === 'gate' ? '#41dcff' : '#fff4aa')
        this.lastHit = this.clock
      }
      return
    }
    if (a.kind === 'gate') {
      this.effect('flash', a.lane, -(a.at - this.time) * 5.9)
      fx.hit(x, y, 2, '#28f6ff')
      fx.sound('gate_pass_chord', ++this.combo)
      fx.pop(x, y - 64, copy.milestonePops.gateTurnBlue, '#5feeff')
      this.lastCombo = this.clock
      return
    }
    a.done = true
    this.effect(a.kind, a.lane, a.kind === 'boss' ? -3 : -(a.at - this.time) * 5.75)
    if (a.kind === 'box') {
      this.weapon = Math.min(3, Math.max(a.tier, this.weapon + 1))
      this.lastTier = this.clock
      fx.sound('gate_crate_smash')
      fx.hit(x, y, 3, '#ffd12d')
      fx.pop(360, 602, copy.milestonePops['weaponTier' + this.weapon], '#ffe51f')
      fx.sound('cat_smirk_heh')
    } else if (a.kind === 'boss') {
      this.phase = 'bonus'
      this.lastBoss = this.clock
      this.target = 0
      this.time = this.track.deadline
      fx.sound('coin_shower_burst', 10)
      fx.sound('cat_jackpot_purr')
      fx.hit(360, 412, 3, '#ffcd0e')
      fx.danger(0)
      this.earned += Math.round(a.max / 3)
    } else {
      this.earned += a.value
      if (!quiet) {
        fx.sound('gate_crate_smash', Math.min(18, this.combo + 1))
        fx.hit(x, y, a.kind === 'elite' ? 3 : 2, '#ffbc29')
      }
    }
  }
  private fire() {
    const { rows } = this.track,
      t = this.time,
      tier = this.tier
    const wide = tier === 3 ? 0.67 : tier === 2 ? 0.576 : 0.503
    let pick: Target | undefined, alt: Target | undefined
    for (const a of rows) {
      if (a.done || a.born > t || a.at < t || a.hp <= 0 || a.kind === 'wall') continue
      const gap = a.at - t
      if (a.kind === 'boss') {
        pick = a
        break
      }
      if (gap > 2.35) continue
      if (a.kind === 'crowd' && a.hp <= Math.round(a.max * (this.track.tutorial ? 0.45 : 0.26))) continue
      if (Math.abs(laneAt(a, t) - this.x) < wide) {
        pick = a
        break
      }
      if (a.kind === 'box' && this.track.tutorial && this.weapon === 0 && gap < 1.13) alt = a
      if (a.kind === 'crowd' || a.kind === 'elite') alt ??= a
      if (this.track.tutorial && a.kind === 'box' && gap < 0.87 && !alt) alt = a
    }
    const a = (this.focus = pick ?? alt)
    const x = this.x
    this.totalShot++
    this.lastFire = this.clock
    this.shots.push({
      start: this.clock,
      id: this.totalShot,
      lane: x,
      tier,
      end: a ? laneAt(a, t) : x,
      target: a?.id ?? -1,
    })
    this.ctx.fx.sound('gate_shoot_pop', tier)
    if (!a) return
    const pop = Math.min(134, this.cats)
    const strength = (1.05 + Math.pow(pop, 0.69) * 0.207) * [1, 1.52, 1.99, 2.79][tier]
    const precision = pick ? 1 : this.track.tutorial ? 0.93 : 0.29
    const damage =
      a.kind === 'gate'
        ? 1.3 + tier * 0.95
        : strength *
          precision *
          (1 + this.ctx.buff) *
          (a.kind === 'boss' && this.track.tutorial ? 0.48 : a.kind === 'box' && a.tier > 1 ? 1.82 : 1)
    this.impact(a, damage)
  }
  private pass(a: Target) {
    const { fx } = this.ctx
    if (a.done) return
    a.done = true
    const lx = laneAt(a, this.time)
    if (a.kind === 'gate') {
      if (Math.abs(lx - this.x) > 0.528) return
      if (a.hp > 0) {
        this.hurt(Math.max(1, Math.ceil(a.hp)))
        return
      }
      this.lastCombo = this.lastUp = this.clock
      this.combo++
      this.comboPeak = Math.max(this.comboPeak, this.combo)
      const gain = a.multi ? this.cats * (a.value - 1) : a.value
      this.earned += Math.max(0, this.cats + gain - 999)
      this.cats = Math.min(999, this.cats + gain)
      this.peak = Math.max(this.peak, this.cats)
      this.earned += a.value
      this.effect('gate', lx)
      fx.hit(360 + 180 * lx, 766, 2, '#28eaff')
      fx.pop(360 + 148 * lx, 640, a.multi ? '×' + a.value : '+' + gain, a.multi ? '#ffeb08' : '#5afafd')
      fx.sound('gate_pass_chord', this.combo)
    } else if (a.kind === 'crowd' || a.kind === 'elite') {
      const damage = Math.ceil((a.hp / a.max) * a.value)
      this.effect(a.kind, this.x)
      this.hurt(damage)
    } else if (a.kind === 'boss') {
      if (a.hp <= 0) return
      const resistance = Math.ceil(a.hp / (this.track.tutorial ? 64 : 1.16))
      a.done = false
      if (this.shield > 0 || this.cats > resistance || this.track.tutorial) {
        this.hurt(resistance)
        this.impact(a, a.hp)
      } else this.hurt(this.cats, true)
    } else if (a.kind === 'wall') {
      this.mult = a.value
      this.effect('wall', 0)
      fx.sound('gate_crate_smash', a.value + 3)
      fx.hit(360, 700, a.value >= 5 ? 3 : 2, '#fff10d')
      fx.pop(a.value === 2 || a.value === 5 ? 117 : 603, 832, '×' + a.value, '#fff225')
      if (a.value === 10) fx.sound('coin_shower_burst')
    }
  }
  private hurt(amount: number, fatal = false) {
    if (this.shield > 0 || amount <= 0) return
    if (this.track.tutorial && !fatal) amount = Math.min(amount, this.cats - 1)
    if (amount <= 0) return
    this.lastLoss = this.clock
    this.combo = 0
    this.lost += Math.min(this.cats, amount)
    this.cats = Math.max(0, this.cats - amount)
    this.effect('cats', this.x, 0, true)
    this.ctx.fx.sound('cat_angry_hiss')
    this.ctx.fx.hit(360, 847, 3, '#ff2548')
    this.ctx.fx.pop(360 + 112 * this.x, 747, '−' + amount, '#ff4040')
    if (!this.cats) {
      this.status = 'lost'
      this.cancel()
      this.ctx.fx.danger(0)
    }
  }
  update(dt: number) {
    if (this.status !== 'playing') return
    this.clock += dt
    if (!this.started) return
    this.elapsed += dt
    if (this.phase === 'bonus' && this.clock - this.lastBoss < 0.18) dt *= 0.25
    if (this.stun > 0) {
      this.stun -= dt
    } else this.time += dt
    this.shield = Math.max(0, this.shield - dt)
    this.rapid = Math.max(0, this.rapid - dt)
    this.steer.step(this.phase === 'bonus' ? 0 : this.target, dt, 'crowdBoids')
    if (this.clock - this.lastCombo > 1.36) this.combo = 0
    while (this.shatters.length && this.clock - this.shatters[0].t > 1.14) this.shatters.shift()
    while (this.shots.length && this.clock - this.shots[0].start > 0.315) this.shots.shift()
    if (this.phase === 'road' && this.time >= this.track.bossStart) {
      this.phase = 'boss'
      this.ctx.fx.sound('cat_panic_yowl')
      this.ctx.fx.pop(360, 387, this.ctx.copy.milestonePops.bossIncoming, '#ff7664')
    }
    if (this.phase === 'boss') {
      this.attackBeat()
      if ((this.status as Status) !== 'playing') return
    }
    if (this.phase !== 'bonus') {
      this.next -= dt
      if (this.next <= 0) {
        this.next += [0.135, 0.107, 0.088, 0.073][this.tier] / (this.rapid > 0 ? 1.8 : 1)
        this.fire()
      }
    }
    for (const a of this.track.rows) {
      if (a.at > this.time + 1e-5) break
      if (!a.done) this.pass(a)
      if ((this.status as Status) !== 'playing') return
    }
    if (this.phase === 'boss') this.ctx.fx.danger(clamp(1 - (this.track.deadline - this.time) / 5, 0, 1))
    if (this.time >= this.track.duration) {
      this.status = 'won'
      this.cancel()
    }
  }
  canUse(p: Power) {
    return (
      this.status === 'playing' &&
      this.phase !== 'bonus' &&
      (p === 'break'
        ? this.rapid <= 0.02
        : p === 'magnet'
          ? this.shield < 1
          : this.clock - this.lastBlast > 1.1)
    )
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    this.started = true
    if (p === 'break') {
      this.rapid = 15
      this.lastTier = this.clock
    } else if (p === 'magnet') {
      this.cats = Math.min(999, this.cats + 30)
      this.peak = Math.max(this.peak, this.cats)
      this.lastUp = this.clock
      this.shield = 2.5
      this.effect('cats', this.x)
    } else {
      this.lastBlast = this.clock
      this.effect('thunder', 0)
      for (const a of this.track.rows)
        if (!a.done && a.born <= this.time && a.at > this.time) {
          if (a.kind === 'crowd' || a.kind === 'elite') this.impact(a, a.hp, true)
          else if (a.kind === 'boss') {
            this.stun = 2
            this.impact(a, 0.35 * a.max, true)
          }
        }
    }
    return true
  }
  revive() {
    if (this.status !== 'lost' || this.revived) return false
    this.status = 'playing'
    this.revived = true
    this.cats = 44
    this.shield = 2.5
    this.weapon = Math.max(this.weapon, 2)
    this.next = 0
    this.lastUp = this.clock
    this.effect('cats', this.x)
    this.warningAt = -1
    if (this.phase === 'boss') this.time = Math.max(this.track.bossStart, this.track.deadline - 3.36)
    return true
  }
  save() {
    const {
      time,
      clock,
      elapsed,
      cats,
      peak,
      lost,
      earned,
      weapon,
      phase,
      started,
      revived,
      mult,
      shield,
      rapid,
      stun,
      target,
      comboPeak,
    } = this
    return {
      seed: this.ctx.level.seed,
      casts: this.casts,
      warningAt: this.warningAt,
      strikeLane: this.strikeLane,
      time,
      clock,
      elapsed,
      cats,
      peak,
      lost,
      earned,
      weapon,
      phase,
      started,
      revived,
      mult,
      shield,
      rapid,
      stun,
      target,
      comboPeak,
      rows: this.track.rows.map((a) => (a.done ? -1 : a.hp)),
    }
  }
  private restore(data: any) {
    if (
      !data ||
      data.seed !== this.ctx.level.seed ||
      !Array.isArray(data.rows) ||
      data.rows.length !== this.track.rows.length
    )
      return
    const keys = [
      'time',
      'clock',
      'elapsed',
      'cats',
      'peak',
      'lost',
      'earned',
      'weapon',
      'mult',
      'shield',
      'rapid',
      'stun',
      'target',
      'comboPeak',
    ] as const
    if (
      !keys.every((k) => Number.isFinite(data[k])) ||
      !data.rows.every(Number.isFinite) ||
      data.time < 0 ||
      data.time >= this.track.duration ||
      data.cats <= 0 ||
      data.cats > 999 ||
      !Number.isInteger(data.weapon) ||
      data.weapon < 0 ||
      data.weapon > 3 ||
      !['bonus', 'boss', 'road'].includes(data.phase)
    )
      return
    for (const k of keys) this[k] = data[k]
    if (Number.isInteger(data.casts) && data.casts >= 0 && data.casts <= 5) this.casts = data.casts
    if (Number.isFinite(data.warningAt) && data.warningAt >= 0 && data.warningAt <= this.time)
      this.warningAt = data.warningAt
    if (Number.isInteger(data.strikeLane) && Math.abs(data.strikeLane) <= 1) this.strikeLane = data.strikeLane
    this.phase = data.phase
    this.started = !!data.started
    this.revived = !!data.revived
    this.steer.reset(this.target)
    this.track.rows.forEach((a, i) => {
      a.done = data.rows[i] < 0
      a.hp = clamp(data.rows[i], 0, a.max)
    })
  }
  mount(k: Stage) {
    return mount(this, k)
  }
  lite(c: CanvasRenderingContext2D, t: number) {
    lite(this, c, t)
  }
}
export const create = (ctx: Context) => new Stampede(ctx)
export function solve(level: Level, hz = 30, aim = true) {
  const sim = new Stampede({ ...mockCtx('gate', level.index), level })
  if (!aim) sim.down({ x: 360, y: 842 })
  let steps = 0
  while (sim.status === 'playing' && ++steps < hz * (sim.track.duration + 2)) {
    if (aim) sim.pilot()
    sim.update(1 / hz)
  }
  return sim
}
export function verify(level: Level): Check {
  const m = solve(level)
  return {
    ok: m.status === 'won',
    steps: m.totalShot,
    size: m.track.load,
    reason: m.status === 'won' ? undefined : m.phase + ' ' + m.time.toFixed(2),
  }
}
