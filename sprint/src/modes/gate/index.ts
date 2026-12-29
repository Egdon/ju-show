import type {
  Check,
  Context,
  Level,
  Mode,
  NearMiss,
  Point,
  Power,
  PowerAdvice,
  Stage,
  Status,
} from '../../core/types'
import { mix, mockCtx } from '../../core/config'
import { LaneSpring } from '../../core/spring'
import { Arsenal } from './cards'
import { Captain, type CaptainHit } from './royal'
import { Loadout } from './loadout'
import {
  clamp,
  coreLane,
  GateShooterGenerator,
  hostile,
  laneAt,
  worldZ,
  type Breed,
  type Target,
} from './level'
import { mount, lite } from './stage'

export type Shatter = {
  t: number
  x: number
  z: number
  kind: Target['kind'] | 'flash' | 'cats' | 'thunder' | 'ruby' | 'core' | 'burst' | 'ice' | 'arc'
  seed: number
  loss?: boolean
  breed?: Breed
}
export type Impact = {
  t: number
  id: number
  tier: number
  x: number
  y: number
  z: number
  breed?: Breed
}
export type Bolt = {
  start: number
  id: number
  lane: number
  tier: number
  end: number
  target: number
  flight: number
  amount: number
  core: number
  linked: boolean
  critical: boolean
  support: boolean
}
type Ball = { start: number; origin: number; lane: number; z: number; life: number }
type Phase = 'road' | 'boss' | 'bonus' | 'draft'
export type Choice = number | 'reroll' | 'all' | 'bank'
const maxLane = 1.08,
  gain = 1.32 / 178
const records = [
  'time',
  'clock',
  'elapsed',
  'cats',
  'peak',
  'lost',
  'earned',
  'mult',
  'shield',
  'rapid',
  'stun',
  'target',
  'comboPeak',
  'next',
  'totalShot',
  'combo',
  'lastCombo',
  'casts',
  'strikeLane',
  'warningAt',
  'slow',
  'volley',
  'lastBoss',
  'lastEscape',
  'lastCore',
  'lastCounter',
  'lastPhase',
  'counterLane',
  'lastStrike',
  'lastBlast',
  'lastTier',
  'lastUp',
  'lastLoss',
  'lastFire',
  'lastHit',
  'escapeTo',
  'lastLink',
  'sparks',
  'overdrive',
] as const
export class Stampede implements Mode {
  status: Status = 'playing'
  phase: Phase = 'road'
  readonly captain: Captain
  readonly deck: Arsenal
  readonly arsenal = new Loadout()
  readonly steer = new LaneSpring()
  track: GateShooterGenerator
  wave = 1
  clock = 0
  time = 0
  elapsed = 0
  cats = 2
  peak = 2
  earned = 0
  lost = 0
  mult = 1
  started = false
  revived = false
  target = 0
  start?: Point
  private downAt = 0
  private lastX = 0
  private dragged = false
  combo = 0
  comboPeak = 0
  lastCombo = -9
  lastUp = -9
  lastLoss = -9
  lastTier = -9
  lastBlast = -9
  lastFire = -9
  lastBoss = -9
  lastHit = -9
  lastLink = -9
  lastEscape = -9
  lastPhase = -9
  lastCore = -9
  lastCounter = -9
  lastStrike = -9
  counterLane = 0
  slow = 0
  shield = 0
  rapid = 0
  overdrive = 0
  stun = 0
  shatters: Shatter[] = []
  // Short-lived visuals use the simulation clock and never enter a checkpoint.
  readonly impacts: Impact[] = []
  private impactSlot = 0
  private lastCall = -9
  shots: Bolt[] = []
  balls: Ball[] = []
  totalShot = 0
  next = 0
  volley = 0
  sparks = 0
  focus?: Target
  targetPoint?: (a: Target) => Point
  private index = 0
  cores: number[]
  enraged = false
  casts = 0
  strikeLane = 0
  warningAt = -1
  private inDanger = false
  escapeTo = -coreLane
  wallBlocked = false
  constructor(readonly ctx: Context) {
    this.track = new GateShooterGenerator(ctx.level)
    this.captain = new Captain(ctx)
    this.deck = new Arsenal(ctx.level.seed)
    this.cats = this.peak = (ctx.level.index > 2 ? 3 : 2) + this.captain.stats.extraCats
    this.cores = [this.track.coreHP, this.track.coreHP]
    this.restore(ctx.saved)
  }
  get weapon() {
    return this.arsenal.primary
  }
  get accelerate() {
    return this.phase === 'bonus' || (this.phase === 'boss' && this.enraged)
  }
  get charge() {
    return this.captain.charge
  }
  get ultCooldown() {
    return this.captain.remaining
  }
  get rank() {
    return this.captain.rank(this.cats, this.deck.buff.rank)
  }
  get tier() {
    return Math.min(3, this.weapon + (this.rapid > 0 ? 2 : 0))
  }
  get lanes() {
    return Math.min(
      9,
      1 +
        Math.floor(Math.sqrt(Math.max(0, this.cats - 1)) * 0.7) +
        this.captain.columns +
        this.deck.buff.columns,
    )
  }
  get x() {
    return this.steer.x
  }
  get hp() {
    return this.track.boss.hp
  }
  get draft() {
    return this.phase === 'draft' && this.status === 'playing' ? this.deck : undefined
  }
  get progress() {
    return this.status === 'won' ? 1 : clamp(this.time / this.track.duration, 0, 0.999)
  }
  get score() {
    return Math.round((this.earned + this.cats + this.comboPeak * 3) * this.mult)
  }
  get bonus() {
    return this.mult * 5
  }
  get badge() {
    return String(this.cats)
  }
  get warning() {
    return this.phase === 'boss' && this.warningAt >= 0
  }
  get strikeTime() {
    return (this.track.tutorial ? 1.22 : 1.02) - (this.enraged ? 0.16 : 0)
  }
  get charged() {
    return this.cores[0] > 0 || this.cores[1] > 0
  }
  get safeLane() {
    return this.escapeTo
  }
  get dangerLane() {
    return Math.abs(this.x - this.strikeLane) < 0.475
  }
  get preferredCore() {
    const n = this.x < 0 ? 0 : 1
    return this.cores[n] > 0 ? n : 1 - n
  }
  // Sibling curtains share a crossing plane. Use a single geometric
  // choice for the preview and the collision, with stable order on a tie.
  private doorway(first: Target, consume: boolean) {
    let pick: Target | undefined,
      best = 0.528
    const rows = this.track.rows
    for (let i = first.id; i < rows.length && rows[i].at === first.at; i++) {
      const a = rows[i]
      if (a.kind !== 'gate' || a.done) continue
      if (consume) a.done = true
      const gap = Math.abs(laneAt(a, this.time) - this.x)
      if (gap < best || (!pick && gap === best)) {
        pick = a
        best = gap
      }
    }
    return pick
  }
  get preview() {
    if (this.phase !== 'road') return
    let seen = -1
    for (const row of this.track.rows) {
      if (row.at - this.time >= 1.1) break
      if (row.done || row.kind !== 'gate' || row.at === seen) continue
      seen = row.at
      const a = this.doorway(row, false)
      if (!a) continue
      if (a.door !== 'cats') return
      return a.hp > 0
        ? this.captain.armor || this.shield > a.at - this.time
          ? this.cats
          : Math.max(0, this.cats - Math.ceil(a.hp * (1 - this.deck.buff.shield)))
        : Math.min(999, a.multi ? this.cats * a.value : this.cats + a.value)
    }
  }
  suggestPowerUp(): PowerAdvice | null {
    if (this.status !== 'playing' || this.phase === 'bonus' || this.draft) return null
    const hint = this.ctx.copy.assist
    if ((this.warning || this.phase === 'boss') && this.canUse('smash'))
      return { slot: 'smash', badge: hint.boss }
    if (((this.cats < 8 && this.time > 2) || this.captain.hpFraction < 0.4) && this.canUse('magnet'))
      return { slot: 'magnet', badge: hint.squad }
    if ((this.progress >= 0.69 || this.phase === 'boss') && this.canUse('break'))
      return { slot: 'break', badge: hint.damage }
    return null
  }
  nearMissMeta(): NearMiss {
    const fail = this.ctx.copy.fail,
      reason = fail[this.captain.reason]
    if (this.phase === 'boss') return { left: Math.ceil(this.hp), reason }
    const remaining = new Set(
      this.track.rows.filter((a) => a.kind === 'gate' && !a.done && a.at > this.time).map((a) => a.at),
    )
    return { left: remaining.size, reason, template: fail.road }
  }
  down(p: Point) {
    if (this.status !== 'playing' || this.draft) return
    if (!this.started) this.ctx.fx.sound('cat_charge_miao')
    this.started = true
    this.start = { ...p }
    this.downAt = this.clock
    this.lastX = p.x
    this.dragged = false
  }
  move(p: Point) {
    if (!this.start) return
    this.dragged ||= Math.hypot(p.x - this.start.x, p.y - this.start.y) > 12
    this.target = clamp(this.target + (p.x - this.lastX) * gain, -maxLane, maxLane)
    this.lastX = p.x
  }
  up(p: Point) {
    if (!this.start) return
    this.move(p)
    if (!this.dragged && this.clock - this.downAt < 0.24) {
      let aim = clamp(Math.round((p.x - 360) / 198), -1, 1),
        best = 1
      for (const a of this.track.rows) {
        if (a.done || a.born > this.time || a.kind !== 'gate') continue
        const point = this.targetPoint?.(a)
        if (!point) continue
        const d = Math.hypot((p.x - point.x) / 90, (p.y - point.y) / 65)
        if (d < best) {
          best = d
          aim = laneAt(a, a.at)
        }
      }
      this.target = clamp(aim, -maxLane, maxLane)
    }
    this.cancel()
  }
  cancel() {
    this.start = undefined
  }
  // The recording driver is limited to actual finger positions. A bank is
  // available to every player after any wave, including the very first.
  pilot() {
    if (this.draft) {
      this.choose('bank')
      return
    }
    if (!this.started) this.down({ x: 360, y: 780 })
    if (this.phase === 'boss') {
      const core = this.preferredCore
      const aim = !this.casts && this.lastBlast < 0 ? 0 : this.charged ? (core ? coreLane : -coreLane) : 0
      this.drive(
        this.warning
          ? this.time - this.warningAt > this.strikeTime - 0.29
            ? this.safeLane
            : this.strikeLane
          : aim,
      )
      return
    }
    let aim = 0
    for (const a of this.track.rows) {
      if (a.done || a.at < this.time || a.born > this.time || a.kind === 'wall' || a.kind === 'boss')
        continue
      if (a.kind === 'gate') {
        aim = laneAt(a, this.time)
      } else if (a.kind === 'box') aim = a.lane
      else if (a.kind === 'barrier') {
        if (a.at - this.time > 0.28) continue
        aim = this.x < 0 ? -1 : 1
      } else {
        if (a.at - this.time > 1.63) continue
        aim = a.breed === 'shield' ? 0.44 : 0
        const barrier = this.track.rows.find(
          (b) => b.kind === 'barrier' && !b.done && b.at >= this.time && b.at - this.time < 0.34,
        )
        if (barrier) aim = this.x < 0 ? -1 : 1
      }
      break
    }
    this.drive(aim)
  }
  drive(aim: number) {
    if (!this.start) this.down({ x: 360, y: 810 })
    if (this.start) this.move({ x: this.lastX + (aim - this.target) / gain, y: this.start.y })
  }
  private effect(kind: Shatter['kind'], x: number, z = 0, loss = false, breed?: Breed) {
    this.shatters.push({ t: this.clock, kind, x, z, seed: this.index++, loss, breed })
    if (this.shatters.length > 36) this.shatters.shift()
  }
  private pop(label: string, color: string, priority = false) {
    if (!label || this.clock - this.lastCall < (priority ? 0.38 : 0.76)) return
    this.lastCall = this.clock
    this.ctx.fx.pop(this.x > 0 ? 218 : 502, 950, label, color)
  }
  private promote(tier: number, crate = false) {
    const previous = this.weapon
    // The final plasma gate is a deliberate evolution. Ordinary gates still
    // add a secondary gun, and a duplicate never demotes the active one.
    this.arsenal.primaryDrop(tier, crate || tier === 3)
    if (this.weapon <= previous) return
    this.lastTier = this.clock
    this.pop(this.ctx.copy.battle.first[this.weapon], '#ffe659')
  }
  private feed(value: number) {
    this.captain.feed(value * (1 + this.deck.buff.energy))
  }
  private addCats(n: number) {
    const rank = this.rank
    this.earned += Math.max(0, this.cats + n - 999)
    this.cats = Math.min(999, this.cats + n)
    this.peak = Math.max(this.peak, this.cats)
    this.lastUp = this.clock
    if (this.rank > rank) this.lastTier = this.clock
  }
  private harm(amount: number, type: CaptainHit = 'swarm') {
    if (this.shield > 0 || amount <= 0 || this.status !== 'playing') return
    const hp = this.captain.hp
    let loss = this.captain.take(Math.ceil(amount * (1 - this.deck.buff.shield)), type)
    if (!this.captain.hp) loss = this.cats
    if (!loss && hp === this.captain.hp) return
    this.lastLoss = this.clock
    this.combo = 0
    this.lost += Math.min(this.cats, loss)
    this.cats = Math.max(0, this.cats - loss)
    if (loss > 0) this.effect('cats', this.x, 0, true)
    const { fx } = this.ctx
    fx.sound('cat_angry_hiss')
    fx.hit(360 + 152 * this.x, 847, 3, '#ff2548', 0)
    if (this.cats === 0) {
      this.status = 'lost'
      this.cancel()
      fx.danger(0)
    }
  }
  private arrive(a: Target) {
    a.done = true
    const { fx } = this.ctx
    const lane = laneAt(a, this.time),
      aligned = Math.abs(lane - this.x)
    if (a.kind === 'gate') {
      if (a.hp > 0) {
        this.harm(a.hp, 'red')
        return
      }
      this.lastCombo = this.lastUp = this.clock
      this.comboPeak = Math.max(this.comboPeak, ++this.combo)
      this.feed(0.041 + (aligned < 0.22 ? 0.011 : 0))
      const value = a.value
      if (a.door === 'cats') this.addCats(a.multi ? this.cats * (value - 1) : value)
      else if (a.door === 'energy') this.feed(value * 0.01)
      else if (a.door === 'armor') this.captain.armor = Math.min(12, this.captain.armor + value)
      else if (a.door === 'primary') this.promote(value)
      else if (a.door === 'aux') this.arsenal.auxiliary = value - 1
      else if (a.door === 'element') this.arsenal.rune = value - 1
      this.earned += value
      this.effect('gate', lane)
      fx.hit(360 + 180 * lane, 766, 2, '#28eaff', 0)
      fx.sound('gate_pass_chord', this.combo, lane * 0.82)
    } else if (a.kind === 'barrier') {
      if (aligned < 0.535) this.harm(a.value, 'barrier')
    } else if (hostile(a)) {
      this.effect(a.kind, lane, 0, true, a.breed)
      if (a.split && Math.abs(this.x) < 0.29) return
      this.harm(Math.ceil((a.hp / a.max) * a.value))
    } else if (a.kind === 'wall') {
      if (this.wallBlocked) return
      if (this.cats <= a.tier) {
        this.wallBlocked = true
        return
      }
      this.cats -= a.tier
      this.mult = a.value
      this.effect('wall', 0, worldZ(a, a.at))
      fx.sound('gate_crate_smash', a.value + 3)
      fx.hit(360, 700, a.value >= 5 ? 3 : 2, '#fff10d', 0.028)
      if (a.value === 10) fx.sound('coin_shower_burst')
    } else if (a.kind === 'boss') {
      // Reaching the end with a standing boss is a real loss. No forced
      // kill in the tutorial and no elite-health reservation.
      a.done = false
      this.captain.reason = 'limit'
      this.status = 'lost'
      this.cancel()
      fx.danger(0)
    }
  }
  doorLabel(a: Target) {
    if (a.hp > 0) return '−' + Math.ceil(a.hp)
    if (a.kind === 'wall' || a.multi) return '×' + a.value
    const b = this.ctx.copy.battle
    switch (a.door) {
      case 'primary':
        return b.first[a.value]
      case 'aux':
        return b.side[a.value - 1]
      case 'element':
        return b.element[a.value - 1]
      case 'energy':
        return '+' + a.value + '%'
      case 'armor':
        return b.ward + '+' + a.value
      default:
        return '+' + a.value
    }
  }
  private box(a: Target) {
    const { fx } = this.ctx
    if (this.captain.hpFraction < 0.76) this.captain.repair()
    else this.promote(a.tier, true)
    this.feed(0.046)
    fx.sound('gate_crate_smash', 0, a.lane * 0.82)
    fx.sound('cat_smirk_heh')
  }
  private damage(a: Target, amount: number, quiet = false) {
    const { fx } = this.ctx
    if (a.done || a.hp <= 0 || amount <= 0) return
    const pos = this.targetPoint?.(a),
      lane = laneAt(a, this.time)
    const x = clamp(pos?.x ?? 360 + lane * 167, 63, 657),
      y = clamp(pos?.y ?? 790 - (a.at - this.time) * 175, 157, 827)
    a.hit = this.clock
    // A sustained volley ripples through the front ranks instead of
    // whitening every opponent together. A fresh reaction gets 65 ms.
    if (!this.warning && (a.kind === 'crowd' || this.clock - a.reaction >= 0.36)) {
      a.reaction = this.clock
      a.rowHit = (a.rowHit + 1) % 3
    }
    const before = a.hp
    a.hp = Math.max(0, a.hp - amount)
    if (a.kind === 'gate') {
      const quarter = (v: number) => Math.min(4, Math.floor((1 - v / a.max) * 4 + 1e-7))
      for (let step = quarter(before) + 1; step <= quarter(a.hp); step++)
        fx.sound('seal_tick', step, lane * 0.8)
    }
    if (a.hp > 0) {
      if (!quiet && this.clock - this.lastHit > 0.12) {
        fx.hit(x, y, 1, a.kind === 'gate' ? '#41dcff' : '#fff4aa')
        this.lastHit = this.clock
      }
      if (a.breed === 'puff' && !a.split && a.hp <= a.max * 0.54) {
        a.split = true
        this.effect('flash', lane, worldZ(a, this.time))
      }
      return
    }
    if (a.kind === 'gate') {
      this.effect('ruby', lane, worldZ(a, this.time))
      fx.hit(x, y, 2, '#28f6ff', 0.028)
      fx.sound('gate_pass_chord', this.combo + 1, lane * 0.8)
      return
    }
    a.done = true
    this.effect(a.kind, lane, worldZ(a, this.time), false, a.breed)
    if (a.kind === 'box') {
      this.box(a)
      fx.hit(x, y, 3, '#ffd12d', 0.028)
    } else if (a.kind === 'boss') {
      this.lastBoss = this.clock
      this.phase = 'bonus'
      this.warningAt = -1
      this.target = 0
      this.time = this.track.deadline
      this.stun = 0
      this.balls.length = this.shots.length = 0
      fx.sound('coin_shower_burst', 10)
      fx.sound('cat_jackpot_purr')
      fx.hit(x, y, 3, '#ffcd0e', 0)
      fx.danger(0)
      this.earned += Math.round(a.max / 3)
    } else {
      this.feed(0.096)
      this.earned += a.value
      if (!quiet) {
        fx.sound('gate_crate_smash', Math.min(18, this.combo + 1), lane * 0.8)
        fx.hit(x, y, a.kind === 'elite' ? 3 : 2, '#ffbc29', 0)
      }
    }
  }
  private crack(index: number, amount: number) {
    if (this.cores[index] <= 0) return
    this.cores[index] = Math.max(0, this.cores[index] - amount)
    const boss = this.track.boss
    if (this.cores[index]) return
    boss.hit = this.clock
    const { fx, copy } = this.ctx
    // Clock time stops with simulation. The first render contains only the
    // converging sparks. A flash and FOV kick follow the 55 ms hold.
    this.lastCore = this.clock
    this.stun = 0.36
    this.warningAt = -1
    this.effect('core', index ? coreLane : -coreLane, worldZ(boss, this.time) + 0.48)
    fx.freeze?.(0.055)
    fx.sound('gate_crate_smash', 12, index ? 0.67 : -0.67)
    this.pop(copy.battle.shell, '#ffe24d', true)
    this.feed(0.055)
  }
  private strikeBoss(index: number, amount: number, origin: number) {
    if (this.phase !== 'boss' || this.stun > 0) return
    const boss = this.track.boss
    if (index >= 0 && this.cores[index]) {
      const onAxis = Math.abs(origin - (index ? coreLane : -coreLane)) < 0.315
      this.crack(index, amount * (onAxis ? 1.47 : 0.36))
      return
    }
    const damage = this.charged ? amount * 0.256 : amount
    if (!this.enraged && boss.hp - damage <= boss.max * 0.5) {
      this.damage(boss, boss.hp - boss.max * 0.5)
      this.enraged = true
      this.lastPhase = this.clock
      this.stun = 0.42
      this.warningAt = -1
      this.ctx.fx.hit(360, 375, 3, '#ff7191', 0)
      this.pop(this.ctx.copy.battle.phase, '#ff7361')
      this.ctx.fx.sound('cat_angry_hiss')
    } else this.damage(boss, damage)
  }
  private attackBeat() {
    if (this.stun > 0) return
    if (this.warningAt < 0) {
      const period = this.enraged ? 1.7 : 2.05
      if (
        this.time - this.track.bossStart < 0.33 ||
        this.clock - Math.max(this.lastStrike, this.lastBlast, this.lastPhase, this.lastCore) <
          Math.max(0.42, period - this.strikeTime)
      )
        return
      this.warningAt = this.time
      this.strikeLane = Math.round(this.x)
      // Pin the escape target until the strike lands. Damaging one core
      // midway through a dodge cannot reverse the arrow under the thumb.
      this.escapeTo =
        this.strikeLane === 0
          ? this.cores[1] > this.cores[0]
            ? coreLane
            : -coreLane
          : -Math.sign(this.strikeLane) * coreLane
      this.inDanger = this.dangerLane
      this.ctx.fx.sound('cat_angry_hiss')
      return
    }
    const left = this.strikeTime - (this.time - this.warningAt)
    if (
      this.inDanger &&
      !this.dangerLane &&
      left <= 0.45 &&
      left >= -1 / 30 &&
      this.clock - this.lastEscape > this.strikeTime
    ) {
      this.slow = 0.17
      this.lastEscape = this.clock
    }
    this.inDanger = this.dangerLane
    if (left > 1e-6) return
    this.warningAt = -1
    this.casts++
    this.lastStrike = this.clock
    if (this.dangerLane) {
      this.harm(this.enraged ? 38 : 32, 'boss')
    } else {
      const { fx, copy } = this.ctx
      const core = this.preferredCore
      this.lastCounter = this.clock
      this.counterLane = this.charged ? (core ? coreLane : -coreLane) : 0
      this.earned += 15
      fx.sound('combo_chime_c5', 9)
      if (this.charged) this.crack(core, this.track.coreHP * 0.18)
      else this.strikeBoss(-1, this.track.boss.max * 0.085, this.x)
      if (this.phase === 'boss')
        this.pop(this.clock - this.lastEscape < 0.53 ? copy.battle.late : copy.battle.retort, '#6bfffd')
    }
    this.ctx.fx.hit(360 + this.strikeLane * 184, 818, 2, '#ff4536', 0)
  }
  private select() {
    let other: Target | undefined
    if (this.phase === 'boss') return this.track.boss
    for (const a of this.track.rows) {
      const gap = a.at - this.time
      if (gap > 2.33) break
      if (a.done || gap < 0 || a.born > this.time || a.hp <= 0 || a.kind === 'boss') continue
      if (Math.abs(laneAt(a, this.time) - this.x) < 0.505 + 0.05 * this.tier) return a
      if (hostile(a)) other ??= a
    }
    return other
  }
  private volleyBolt(a: Target | undefined, tier: number, linked: boolean, support: boolean) {
    const buff = this.deck.buff,
      x = this.x,
      amount = Math.min(144, this.cats)
    const focused = !a || a.kind === 'boss' || Math.abs(laneAt(a, this.time) - x) < 0.66
    const core = a?.kind === 'boss' && this.charged && Math.abs(x) > 0.29 ? this.preferredCore : -1
    const target = core !== -1 ? (core ? coreLane : -coreLane) : a ? laneAt(a, this.time) : x
    const travel = a ? clamp(Math.abs(worldZ(a, this.time)) / 58, 0.044, 0.247) : 0.3
    const critical = mix(this.totalShot ^ this.ctx.level.seed) / 4294967296 < buff.crit
    const base = (1.13 + Math.pow(amount, 0.7) * 0.199) * [1, 1.55, 2.06, 3.16][tier]
    const bonus =
      (1 + this.ctx.buff) *
      this.captain.stats.damage *
      (1 + 0.09 * (this.captain.columns + buff.columns)) *
      (1 + 0.011 * Math.min(34, this.rank)) *
      (1 + buff.damage + 0.06 * this.arsenal.boost) *
      (1 + 0.08 * buff.element)
    const special = support ? [0.43, 0.61, 0.54][this.arsenal.auxiliary] : linked ? 0.81 : 1
    const power =
      a?.kind === 'gate'
        ? 1.05 + 0.69 * tier + Math.sqrt(amount) * 0.36
        : base * (a?.kind === 'boss' ? 1 + buff.boss : a?.kind === 'box' ? 1.35 : 1)
    this.shots.push({
      start: this.clock,
      id: ++this.totalShot,
      lane: x,
      tier,
      end: target,
      target: a?.id ?? -1,
      amount: power * bonus * special * (critical ? 2 : 1) * (focused ? 1 : 0.26),
      flight: travel,
      core,
      linked,
      support,
      critical,
    })
  }
  private fire() {
    const a = (this.focus = this.select()),
      kit = this.arsenal
    this.lastFire = this.clock
    this.volley++
    this.volleyBolt(a, this.tier, false, false)
    const companion = kit.extra(this.volley)
    if (companion >= 0) {
      this.volleyBolt(a, companion, true, false)
      this.lastLink = this.clock
    }
    if (kit.auxiliary >= 0 && this.volley % [3, 4, 5][kit.auxiliary] === 0) {
      const second =
        kit.auxiliary === 2
          ? this.track.rows.find(
              (b) => hostile(b) && !b.done && b.born <= this.time && b !== a && b.at - this.time < 2.8,
            )
          : undefined
      this.volleyBolt(second ?? a, [3, 1, 2][kit.auxiliary], false, true)
    }
    this.ctx.fx.sound('gate_shoot_pop', this.tier, this.x * 0.72)
  }
  private land(shot: Bolt) {
    const a = this.track.rows[shot.target]
    if (!a || a.done || a.hp <= 0) return
    const element = this.arsenal.resonance
    let amount = shot.amount
    if (a.kind === 'boss' && this.stun > 0) return
    const slot = this.impactSlot++ % 16
    const impact = (this.impacts[slot] ??= { t: 0, id: 0, tier: 0, x: 0, y: 0, z: 0 })
    impact.t = this.clock
    impact.id = shot.id
    impact.tier = shot.tier
    impact.x = shot.end
    impact.y = a.kind === 'boss' ? 1.93 : a.kind === 'box' ? 0.86 : 0.52
    impact.z = worldZ(a, this.time) + (a.kind === 'boss' ? 0.55 : 0.12)
    impact.breed = a.kind === 'crowd' ? a.breed : undefined
    if (a.breed === 'shield' && Math.abs(shot.lane - a.lane) < 0.32 && a.chill <= 0) amount *= 0.34
    if (a.chill > 0) amount *= 1.31
    if (a.split && Math.abs(shot.lane - a.lane) < 0.29) amount *= 0.58
    if (shot.support && shot.tier === 1) a.chill = 0.52
    // A linked extra keeps the personality of its source. The initial fish
    // bead feeds the big button, ice opens shields, sparks jump between foes
    // and the ember splashes the same group.
    if (shot.linked && hostile(a)) {
      if (shot.tier === 0) this.feed(0.016)
      if (shot.tier === 1) a.chill = 0.48
      if (shot.tier === 2) {
        const next = this.track.rows.find(
          (b) => hostile(b) && b !== a && !b.done && b.born <= this.time && b.at - this.time < 2.9,
        )
        if (next) this.damage(next, amount * 0.49, true)
      }
      if (shot.tier === 3) amount *= 1.19
    }
    if (element >= 0 && ++this.sparks % 4 === 0) {
      const spike = 1 + this.deck.buff.element
      this.effect((['burst', 'ice', 'arc'] as const)[element], shot.end, worldZ(a, this.time))
      if (element === 1) a.chill = 1.18 * spike
      if (element === 0 || element === 2) {
        const others = this.track.rows.filter(
          (b) => b !== a && hostile(b) && !b.done && b.born <= this.time && b.at - this.time < 2.9,
        )
        for (const b of others.slice(0, element === 0 ? 1 : 3)) this.damage(b, amount * spike * 0.86, true)
      }
      amount *= 1 + spike * [1.55, 0.56, 0.93][element]
    }
    if (shot.tier === 3 && !shot.linked && !shot.support && hostile(a)) {
      const next = this.track.rows.find(
        (b) =>
          b.at > a.at &&
          hostile(b) &&
          !b.done &&
          b.born <= this.time &&
          Math.abs(laneAt(b, this.time) - shot.end) < 0.54,
      )
      if (next) this.damage(next, amount * 0.55, true)
    }
    if (a.kind === 'boss') this.strikeBoss(shot.core, amount, shot.lane)
    else this.damage(a, amount)
  }
  private stepFlight(dt: number) {
    for (let i = 0; i < this.shots.length; ) {
      const s = this.shots[i]
      if (this.clock - s.start < s.flight) {
        i++
        continue
      }
      this.shots.splice(i, 1)
      this.land(s)
    }
    for (const a of this.track.rows) {
      const gap = a.at - this.time
      if (gap > 2.4) break
      if (a.done || gap < 0 || a.born > this.time) continue
      if (a.chill > 0) a.chill = Math.max(0, a.chill - dt)
      if (a.kind === 'gate' && a.hp > 0 && gap <= 1.34) {
        // A steady finger lends a little help at short range. The seal
        // still takes the damage carried by every actual arriving bolt.
        const steady = Math.abs(this.steer.v) < 0.65 && Math.abs(this.x - laneAt(a, this.time)) < 0.42
        a.focus = steady ? a.focus + dt : 0
        if (a.focus > 0.28) this.damage(a, dt * a.max * 0.88, true)
      }
      if (!a.fired && (a.kind === 'elite' || a.breed === 'dash') && gap <= 1.4 && a.chill <= 0) {
        a.fired = true
        this.balls.push({
          start: this.clock,
          origin: a.lane,
          lane: this.x,
          z: worldZ(a, this.time),
          life: 0.91,
        })
      }
    }
    for (let j = this.balls.length - 1; j >= 0; j--) {
      const b = this.balls[j]
      if (this.clock - b.start < b.life) continue
      this.balls.splice(j, 1)
      if (Math.abs(b.lane - this.x) < 0.29) this.harm(13)
    }
  }
  update(raw: number) {
    if (this.status !== 'playing' || this.draft || raw <= 0) return
    const dt = raw - 0.36 * Math.min(raw, this.slow)
    this.slow = Math.max(0, this.slow - raw)
    const before = this.clock
    this.clock += dt
    this.captain.step(dt)
    if (!this.started) return
    this.elapsed += raw
    const wasStunned = this.stun > 0
    this.time += Math.max(0, dt - this.stun)
    this.stun = Math.max(0, this.stun - dt)
    if (!this.ctx.reduce && this.lastCore >= before - 1e-7 && this.lastCore <= before)
      this.ctx.fx.rush?.(true)
    this.shield = Math.max(0, this.shield - dt)
    this.rapid = Math.max(0, this.rapid - dt)
    this.overdrive = Math.max(0, this.overdrive - dt)
    this.steer.step(this.phase === 'bonus' ? 0 : this.target, dt)
    if (this.clock - this.lastCombo > 1.54) this.combo = 0
    while (this.shatters.length && this.clock - this.shatters[0].t > 1.2) this.shatters.shift()
    if (this.phase === 'road' && this.time >= this.track.bossStart) {
      this.phase = 'boss'
      this.ctx.fx.sound('cat_panic_yowl')
    }
    if (this.phase === 'boss') this.attackBeat()
    if (this.status !== 'playing') return
    if (this.phase !== 'bonus') {
      this.stepFlight(dt)
      if (this.status !== 'playing') return
      if (!wasStunned && this.stun <= 0 && !this.track.boss.done) {
        this.next -= dt
        if (this.next <= 0) {
          const speed =
            (this.rapid > 0 ? 1.8 : 1) * (this.overdrive > 0 ? 1.28 : 1) * (1 + this.deck.buff.rate)
          this.next += Math.max(1 / 30, [0.137, 0.111, 0.074, 0.096][this.tier] / speed)
          this.fire()
        }
      }
    }
    for (const a of this.track.rows) {
      if (a.at > this.time + 1e-5) break
      if (a.done) continue
      const chosen = a.kind === 'gate' ? this.doorway(a, true) : a
      if (chosen) this.arrive(chosen)
      if (this.status !== 'playing') return
    }
    const danger =
      this.phase === 'bonus'
        ? 0
        : Math.max(
            this.captain.hpFraction < 0.36 ? 0.92 : 0,
            this.warning && this.dangerLane ? 0.78 : 0,
            this.phase === 'boss' ? clamp(1 - (this.track.deadline - this.time) / 5, 0, 1) : 0,
          )
    this.ctx.fx.danger(danger)
    if (this.time >= this.track.duration) {
      this.cancel()
      if (this.track.endless) {
        this.deck.offer(this.wave, this.captain.hpFraction)
        this.phase = 'draft'
        this.time = this.track.duration
      } else this.status = 'won'
    }
  }
  choose(choice: Choice) {
    if (!this.draft) return false
    if (choice === 'bank') {
      this.status = 'won'
      this.phase = 'bonus'
      return true
    }
    const loot = this.deck.apply(choice, this.captain.hpFraction)
    if (!loot) return false
    if (choice === 'reroll') return true
    this.track = new GateShooterGenerator(this.ctx.level, ++this.wave)
    this.cancel()
    this.cores = [this.track.coreHP, this.track.coreHP]
    this.captain.hp = Math.min(this.captain.stats.maxHp, this.captain.hp + loot.heal)
    this.captain.armor = Math.min(12, this.captain.armor + loot.armor)
    this.captain.feed(loot.charge)
    this.earned += this.mult * 50
    this.cats = Math.min(this.cats, Math.max(24, Math.min(72, Math.round(this.cats * 0.45))))
    this.addCats(loot.cats)
    this.time = this.next = this.casts = this.stun = this.slow = 0
    this.enraged = this.wallBlocked = this.inDanger = false
    this.steer.reset(0)
    this.mult = 1
    this.target = 0
    this.phase = 'road'
    this.shatters.length = this.balls.length = this.shots.length = this.impacts.length = 0
    this.impactSlot = 0
    this.focus = undefined
    this.warningAt = -1
    return true
  }
  canUse(p: Power) {
    return (
      this.status === 'playing' &&
      this.phase !== 'bonus' &&
      !this.draft &&
      (p === 'break' ? this.rapid <= 0.02 : p === 'magnet' ? this.shield < 1 : this.ultCooldown <= 0)
    )
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    this.started = true
    if (p === 'break') {
      this.rapid = 15
      this.lastTier = this.clock
    } else if (p === 'magnet') {
      this.addCats(30)
      this.shield = 2.5
      this.effect('cats', this.x)
    } else {
      this.lastBlast = this.clock
      this.warningAt = -1
      this.overdrive = 3.3
      this.balls.length = 0
      this.effect('thunder', 0)
      this.ctx.fx.rush?.(true)
      for (const a of this.track.rows) {
        if (a.done || a.born > this.time || a.at <= this.time) continue
        if (hostile(a)) this.damage(a, a.hp, true)
        if (a.kind === 'barrier') {
          a.done = true
          this.effect('ruby', a.lane, worldZ(a, this.time))
        }
      }
      if (this.phase === 'boss') {
        if (this.charged) for (let i = 0; i < 2; i++) this.crack(i, this.track.coreHP * 0.25)
        else this.strikeBoss(-1, this.track.boss.max * 0.25, this.x)
      }
      this.captain.launch(15)
    }
    return true
  }
  revive() {
    if (this.status !== 'lost' || this.revived) return false
    this.status = 'playing'
    this.revived = true
    this.cats = Math.max(44, this.cats)
    this.peak = Math.max(this.peak, this.cats)
    this.captain.hp = this.captain.stats.maxHp
    this.shield = 2.5
    if (this.weapon < 2) this.arsenal.primaryDrop(2, true)
    this.next = 0
    this.lastUp = this.clock
    this.effect('cats', this.x)
    this.warningAt = -1
    if (this.phase === 'boss') {
      this.time = Math.min(this.time, this.track.deadline - 6.3)
      this.rapid = 6.3
    }
    return true
  }
  save() {
    return {
      format: 22,
      seed: this.ctx.level.seed,
      wave: this.wave,
      phase: this.phase,
      state: Object.fromEntries(records.map((k) => [k, this[k]])),
      captain: this.captain.save(),
      deck: this.deck.save(),
      armory: this.arsenal.save(),
      started: this.started,
      revived: this.revived,
      enraged: this.enraged,
      wallBlocked: this.wallBlocked,
      steering: [this.x, this.steer.v],
      cores: this.cores.slice(),
      shots: this.shots.map((s) => ({ ...s })),
      balls: this.balls.map((s) => ({ ...s })),
      rows: this.track.rows.map((a) => [a.hp, +a.done, a.focus, +a.split, +a.fired, a.chill]),
    }
  }
  private restore(data: any) {
    // v2.1 rows have incompatible timing and IDs. Restart that track without
    // ever interpreting a past row as a redeemed 2.2 card or gate.
    const valid = (arr: unknown, n: number) =>
      Array.isArray(arr) && arr.length === n && arr.every(Number.isFinite)
    if (
      !data ||
      data.format !== 22 ||
      data.seed !== this.ctx.level.seed ||
      !data.state ||
      !records.every((k) => Number.isFinite(data.state[k])) ||
      !Number.isInteger(data.wave) ||
      data.wave < 1 ||
      data.wave > 1e6 ||
      (!this.track.endless && data.wave !== 1) ||
      !valid(data.steering, 2) ||
      Math.abs(data.steering[0]) > maxLane + 0.001 ||
      !valid(data.cores, 2) ||
      !Array.isArray(data.rows) ||
      !Array.isArray(data.shots) ||
      data.shots.length > 48 ||
      !Array.isArray(data.balls) ||
      data.balls.length > 8 ||
      !['road', 'boss', 'bonus', 'draft'].includes(data.phase) ||
      (data.phase === 'draft' && !this.track.endless)
    )
      return
    const track = new GateShooterGenerator(this.ctx.level, data.wave),
      st = data.state
    if (
      data.rows.length !== track.rows.length ||
      !data.rows.every((row: unknown) => valid(row, 6)) ||
      st.time < 0 ||
      st.time > track.duration ||
      !Number.isInteger(st.cats) ||
      ![1, 2, 3, 5, 10].includes(st.mult) ||
      !Number.isFinite(data.captain?.hp) ||
      data.captain.hp <= 0 ||
      ![data.captain?.armor, data.captain?.charge, data.captain?.remaining].every(Number.isFinite) ||
      (data.phase === 'draft' && st.time !== track.duration) ||
      (data.phase === 'road' && st.time >= track.bossStart) ||
      (data.phase === 'boss' && (st.time < track.bossStart || st.time > track.deadline)) ||
      ((data.phase === 'draft' || data.phase === 'bonus') && st.time < track.deadline) ||
      st.cats < 1 ||
      st.cats > 999 ||
      Math.abs(st.target) > maxLane + 0.001 ||
      !data.cores.every((n: number) => n >= 0 && n <= track.coreHP) ||
      !data.shots.every(
        (s: Bolt) =>
          s &&
          [s.start, s.id, s.lane, s.tier, s.end, s.target, s.flight, s.amount, s.core].every(
            Number.isFinite,
          ) &&
          s.target >= -1 &&
          s.target < track.rows.length &&
          s.tier >= 0 &&
          s.tier <= 3 &&
          s.core >= -1 &&
          s.core <= 1,
      ) ||
      !data.balls.every((s: Ball) => s && [s.start, s.origin, s.lane, s.z, s.life].every(Number.isFinite))
    )
      return
    const deck = new Arsenal(this.ctx.level.seed)
    if (!deck.restore(data.deck)) return
    const record = deck.save()
    const expected = data.phase === 'draft' ? data.wave : data.wave > 1 ? data.wave - 1 : -1
    if (record.wave !== expected || record.seed !== this.ctx.level.seed) return
    if ((data.phase === 'draft') !== !!deck.cards.length || !this.arsenal.restore(data.armory)) return
    this.deck.restore(record)
    this.captain.restore(data.captain)
    this.ctx.restored = true
    this.wave = data.wave
    this.track = track
    this.phase = data.phase
    for (const k of records) this[k] = st[k]
    this.started = !!data.started
    this.revived = !!data.revived
    this.enraged = !!data.enraged
    this.wallBlocked = !!data.wallBlocked
    this.steer.reset(data.steering[0], data.steering[1])
    this.inDanger = this.dangerLane
    this.cores = data.cores.slice()
    this.shots = data.shots.map((s: Bolt) => ({ ...s }))
    this.balls = data.balls.map((s: Ball) => ({ ...s }))
    track.rows.forEach((a, i) => {
      const [hp, done, focus, split, fired, chill] = data.rows[i]
      a.hp = clamp(hp, 0, a.max)
      a.done = !!done
      a.focus = focus
      a.split = !!split
      a.fired = !!fired
      a.chill = chill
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
  while (sim.status === 'playing' && ++steps < hz * (sim.track.duration + 5)) {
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
