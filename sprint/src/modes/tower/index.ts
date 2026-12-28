import { retryLayout } from '../../core/config'
import type { PowerAdvice, NearMiss } from '../../core/types'
import type { Canvas, Context, Mode, Point, Power, Stage, Status } from '../../core/types'
import { Spring } from '../../core/spring'
import {
  bit,
  canEat,
  eat,
  foe,
  generate,
  powerCap,
  powerText,
  rank,
  reachable,
  solve,
  type MapSpec,
  type Room,
} from './levels'
import { paintLite } from './paint'
import { towerScene } from './scene'
export { verify } from './levels'

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const pan = (x: number) => clamp(x / 720) * 2 - 1
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const boost = -1
const bypass = 32
const limit = 64
export const flattenDuration = 0.22
type DrawPoint = Point & { z: number; size: number }
export type Strike = {
  time: number
  from: DrawPoint
  to: number
  prev: number
  route: number[]
  before: number
  after: number
  impact: number
  type: 'slash' | 'fail' | 'finish' | 'return' | 'boost' | 'thunder'
  fired: boolean
  evolved: boolean
}

type State = { at: number; mask: number; power: number }
type Save = {
  v: 2
  layout: 3
  level: number
  seed: number
  channel: Context['level']['channel']
  events: number[]
  revived: boolean
}

function strongestGuard(spec: MapSpec, mask: number) {
  let best: Room | undefined
  for (const r of spec.rooms) {
    if (reachable(r, mask) && foe(r) && r.type !== 'boss' && (!best || best.value < r.value)) best = r
  }
  return best
}

function replay(spec: MapSpec, initial: number, events: number[]) {
  const s: State = { at: 0, power: initial, mask: 1 }
  if (events.length > limit) return
  for (const event of events) {
    if (!Number.isSafeInteger(event) || event < -1 || event >= bypass * 2) return
    if (event === boost) {
      if (s.power >= powerCap) return
      s.power = Math.min(powerCap, 2 * s.power)
      continue
    }
    const forced = event >= bypass
    const id = forced ? event - bypass : event,
      node = spec.rooms[id]
    if (!node || id === spec.boss || !reachable(node, s.mask)) return
    if (forced ? strongestGuard(spec, s.mask)?.id !== id : !canEat(s.power, node)) return
    s.mask |= bit(id)
    s.power = eat(s.power, node)
    s.at = id
  }
  return s
}

// The frontier may include rooms several ledges away from the last tap.
// Trace the shortest path through occupied rooms so a dash and its light
// trail follow real stairs and arches. No inaccessible node is traversed.
function approach(spec: MapSpec, s: State, target: number) {
  if (s.at === target) return [target]
  const parent = new Int8Array(spec.rooms.length).fill(-1)
  const open = [s.at]
  parent[s.at] = s.at
  for (let i = 0; i < open.length; i++) {
    const at = open[i],
      links = spec.rooms[at].neighbors
    if (links & bit(target)) {
      const route = [target]
      for (let v = at; v !== s.at; v = parent[v]) route.push(v)
      route.push(s.at)
      return route.reverse()
    }
    for (const next of spec.rooms) {
      if (!(links & bit(next.id) & s.mask) || parent[next.id] >= 0) continue
      open.push(next.id)
      parent[next.id] = at
    }
  }
  throw Error('Tower frontier is disconnected')
}

export class Tower implements Mode {
  readonly map: MapSpec
  readonly initial: number
  state: State
  private events: number[] = []
  status: Status = 'playing'
  time = 0
  shot?: Strike
  trails: Strike[] = []
  private dragging = false
  hover = -1
  blocked = -1
  blockedAt = -10
  touchedAt = -1
  private equippedAt = -10
  private lastCombo = -10
  private streak = 0
  private nextPilot = 0.47
  private dead = false
  private revived = false
  private lossCause = -1
  readonly squash = new Spring()
  readonly shine = new Spring()
  readonly camera = new Spring()
  private entry = new Spring(0.05)
  private numberSpring = new Spring()
  constructor(readonly ctx: Context) {
    // The scene may be captured before its first update. Pre-roll the
    // spring by 50 ms so the silhouettes are already visible in that frame.
    for (let i = 0; i < 3; i++) this.entry.step(1, 1 / 60, 'rockBounce')
    this.map = layoutFor(ctx.level)
    const buff = Number.isFinite(ctx.buff) ? Math.min(0.1, Math.max(0, ctx.buff)) : 0
    this.initial = Math.round(this.map.initial * (1 + buff))
    this.state = { at: 0, power: this.initial, mask: 1 }
    const saved = ctx.saved as Partial<Save> | undefined
    if (
      saved?.v === 2 &&
      (saved.layout === undefined || saved.layout === 3) &&
      saved.level === ctx.level.index &&
      saved.seed === ctx.level.seed &&
      saved.channel === ctx.level.channel &&
      typeof saved.revived === 'boolean' &&
      Array.isArray(saved.events)
    ) {
      let events = saved.events
      let state = replay(this.map, this.initial, events)
      // Older checkpoints used a weaker upper guard. Keep the legal
      // approach to the new crossing, never credit
      // an unvisited multiplier or an inaccessible victory.
      if (
        !state &&
        saved.layout === undefined &&
        saved.level === 2 &&
        saved.channel !== 'daily' &&
        events.length <= limit
      ) {
        const oldTurn = events.findIndex((id) => id === 11 || id === 11 + bypass)
        if (oldTurn > 0 && events[oldTurn - 1] === 9 && !events.slice(0, oldTurn).includes(10)) {
          events = events.slice(0, oldTurn)
          state = replay(this.map, this.initial, events)
        }
      }
      if (state) {
        this.ctx.restored = true
        this.state = state
        this.events = events.slice()
        this.revived = saved.revived
      }
    }
  }
  get score() {
    return this.state.power
  }
  get progress() {
    if (this.status === 'won') return 1
    const rooms = this.map.rooms
    const taken = rooms.reduce((n, r) => n + Number(this.cleared(r.id)), 0) - 1
    if (taken === 0 && this.score === this.initial) return 0
    const progress = Math.min(1, this.score / rooms[this.map.boss].value)
    return Math.min(0.995, (0.68 * taken) / (rooms.length - 1) + 0.32 * progress)
  }
  get ready() {
    return (
      !this.dead && this.status === 'playing' && this.shot?.type !== 'fail' && this.shot?.type !== 'finish'
    )
  }
  get tier() {
    return rank(this.map, this.score)
  }
  get jumpAge() {
    return this.shot ? this.time - this.shot.time : 1e3
  }
  get contactAge() {
    return this.jumpAge - (this.shot?.impact ?? 0)
  }
  get poseTier() {
    const a = this.shot
    return a && this.contactAge < 0 ? rank(this.map, a.before) : this.tier
  }
  get evolveTime() {
    return this.time - this.equippedAt
  }
  get equipPulse() {
    if (this.ctx.reduce || !this.poseTier) return 0
    const age = this.evolveTime
    return 1 - smooth((age - 0.045) / 0.56)
  }
  // The shell's JuiceController already removes hitstop from update(dt).
  // All local poses consume that effective delta verbatim.
  get flattened() {
    const age = this.bounceTime
    if (this.ctx.reduce || age < 0 || age >= flattenDuration) return 0
    return (1 - (0.08 * age) / flattenDuration) * (1 - smooth((age - 0.144) / (flattenDuration - 0.144)))
  }
  get swat() {
    const age = this.bounceTime
    if (this.ctx.reduce || age < -0.085 || age >= 0.284) return 0
    return smooth((age + 0.085) / 0.104) * (1 - smooth((age - 0.035) / 0.249))
  }
  swatOffset(r: Room) {
    const a = this.shot
    const amount = a?.to === r.id ? this.swat : 0
    if (!amount || !a) return { x: 0, y: 0 }
    const prev = this.map.rooms[a.prev],
      dx = prev.x - r.x,
      dy = prev.y - r.y
    const reach = amount * Math.min(0.17, (r.size * 0.31) / Math.max(1, Math.hypot(dx, dy)))
    return { x: dx * reach, y: dy * reach }
  }
  get finishTime() {
    return this.shot?.type === 'finish' ? this.contactAge : -1e3
  }
  get bounceTime() {
    return this.shot?.type === 'fail' ? this.contactAge : -1e3
  }
  /** Boss finisher visual clock: 0.3× for the first 160ms, then realtime. */
  get actionAge() {
    const t = this.contactAge
    if (t < 0 || this.ctx.reduce || this.shot?.type !== 'finish') return t
    return Math.min(t, 0.16) * 0.3 + Math.max(0, t - 0.16)
  }
  get dramatic() {
    return this.finishTime >= 0 ? smooth((this.actionAge - 0.035) / 0.48) : 0
  }
  get timeScale() {
    return this.ctx.reduce ? 0 : this.time
  }
  get reveal() {
    return this.ctx.reduce ? 1 : Math.max(0.94, Math.min(1.075, this.entry.x))
  }
  get teaser() {
    if (this.ctx.reduce || this.touchedAt >= 0 || this.shot || this.state.at !== 0) return 0
    const cycle = this.time % 5.6
    return 1 - smooth((cycle - 0.8) / 0.69)
  }
  get nudge() {
    if (!this.ready || this.dragging || this.hover >= 0) return -1
    if (this.map.towers > 1 && this.time - Math.max(this.touchedAt, this.shot?.time ?? 0) < 5.8) return -1
    // Only point to a locally available pickup, never reveal a solution.
    let additive = -1,
      relic = -1
    for (const r of this.map.rooms) {
      if (!this.live(r) || !canEat(this.score, r) || r.type === 'mist') continue
      if (r.type === 'boss') return r.id
      if (r.type === 'relic') {
        if (relic < 0) relic = r.id
      } else if (additive < 0) additive = r.id
    }
    return additive >= 0 ? additive : relic
  }
  get riskyHover() {
    const r = this.map.rooms[this.hover]
    return !!r && this.live(r) && (r.type === 'mist' || !canEat(this.score, r))
  }
  get displayed() {
    const a = this.shot
    if (!a || this.ctx.reduce) return this.score
    return Math.round(mix(a.before, a.after, smooth(this.contactAge / 0.148)))
  }
  get numberSize() {
    return this.ctx.reduce ? 1 : 1 + Math.min(0.54, Math.max(-0.16, this.numberSpring.x))
  }
  cleared(id: number) {
    return (this.state.mask & bit(id)) !== 0
  }
  live(r: Room) {
    return reachable(r, this.state.mask)
  }
  movingAt(r: Room) {
    const a = this.shot
    return a?.to === r.id && a.type !== 'boost' && a.type !== 'return' && this.contactAge < 0
  }
  // Visual movement is derived from a short history. It does not reserve
  // input: if a second room is tapped, the next leap starts at the pose here.
  hero(): DrawPoint {
    const a = this.shot,
      rooms = this.map.rooms
    const here = rooms[this.state.at]
    if (!a) return here
    const t = Math.max(0, this.jumpAge)
    const h = rooms[a.to],
      reduced = this.ctx.reduce
    let u = smooth(t / a.impact),
      air = Math.sin(u * Math.PI)
    const returning = a.type === 'fail' && this.contactAge >= 0
    if (returning) {
      const v = smooth(clamp(this.contactAge / 0.53) ** 1.55)
      if (v === 1) return here
      u = 1 - v
      air = Math.sin(v * Math.PI) * 1.68
    }
    // Stop at the lip of a defended ledge. The attacking monster lunges
    // toward the same contact point while the cat flattens and recoils.
    if (a.type === 'fail' && !reduced) {
      const prev = rooms[a.prev]
      u *= 1 - Math.min(0.23, (h.size * 0.53) / Math.max(1, Math.hypot(h.x - prev.x, h.y - prev.y)))
    }
    if (reduced) air = 0
    // A failed follow-up can interrupt a successful leap before it lands.
    // Bounce back to the last claimed floor, never an in-flight position.
    const from = returning ? rooms[a.prev] : a.from
    if (a.route.length > 2 && !reduced && this.contactAge < 0 && a.type !== 'fail') {
      const progress = u * (a.route.length - 1),
        i = Math.min(a.route.length - 2, Math.floor(progress))
      const left = i === 0 ? a.from : rooms[a.route[i]],
        right = rooms[a.route[i + 1]]
      const ratio = progress - i
      return {
        x: mix(left.x, right.x, ratio),
        y: mix(left.y, right.y, ratio) - 43 * air,
        z: mix(left.z, right.z, ratio) + air * 132,
        size: mix(left.size, right.size, ratio),
      }
    }
    const j = this.dramatic
    return {
      x: mix(mix(from.x, h.x, u), 360, j),
      y: mix(mix(from.y, h.y, u) - air * 48, 774, j),
      z: mix(mix(from.z, h.z, u) + air * 132 + this.flattened * 93, 418, j),
      size: mix(mix(from.size, Math.max(h.size * 0.945, 82), u), 294, j),
    }
  }
  pointFor(r: Room): Point {
    return { x: r.x, y: r.y - r.size * 0.43 }
  }
  pick(p: Point) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.y < 111 || p.y > 1066 || p.x < 2 || p.x > 718)
      return -1
    // 18%–22% hot-zone: accept radius uses pad² ≈ 1.44 for +20%.
    const pad = this.dragging ? 1.46 : 1.4
    let best = pad,
      id = -1
    for (const r of this.map.rooms) {
      const cx = r.x,
        cy = r.y - r.size * 0.48
      const rx = Math.min(r.width * 0.56, 178),
        ry = Math.min(r.size * 0.78, 130)
      const value = ((cx - p.x) / rx) ** 2 + ((cy - p.y) / ry) ** 2
      // Prefer live frontier rooms when pads overlap after expansion.
      const rank = value + (this.live(r) ? 0 : 0.08)
      if (rank < best) {
        best = rank
        id = r.id
      }
    }
    return id
  }
  down(p: Point) {
    if (!this.ready) return
    this.touchedAt = this.time
    const id = this.pick(p)
    this.dragging = id < 0 || this.cleared(id)
    if (this.dragging) {
      this.hover = -1
      return
    }
    this.attack(id)
  }
  move(p: Point) {
    if (!this.ready || !this.dragging) return
    const hit = this.pick(p)
    const id = hit >= 0 && !this.cleared(hit) ? hit : -1
    if (id !== this.hover && this.riskyHover) this.ctx.fx.danger(0)
    if (id !== this.hover && id >= 0) this.ctx.fx.sound('ui_tap_crisp', 0, pan(this.map.rooms[id].x))
    this.hover = id
    // Drag commits on release so cancel / risky preview stay intact.
    // Tap-on-room already 0ms-commits in down(); hot-zone pad covers fluency.
  }
  up(p: Point) {
    if (!this.dragging) return
    const id = this.pick(p)
    this.cancel()
    if (this.ready && id >= 0 && !this.cleared(id)) this.attack(id)
  }
  cancel() {
    this.dragging = false
    this.hover = -1
    this.ctx.fx.danger(0)
  }
  private visual(type: Strike['type'], next: State, r: Room) {
    const prior = this.shot
    if (prior && !prior.fired) {
      if (type === 'return' && prior.type === 'fail') this.trails.pop()
      else this.fire(prior)
    }
    const old = this.state
    const route = approach(this.map, old, r.id)
    const reach = Math.hypot(this.map.rooms[old.at].x - r.x, this.map.rooms[old.at].y - r.y)
    const impact =
      type === 'boost'
        ? 0.033
        : type === 'finish'
          ? 0.148
          : type === 'return'
            ? 0.13
            : Math.min(0.17, 0.033 + reach * 0.00011 + Math.max(0, route.length - 2) * 0.014)
    const action: Strike = {
      type,
      from: this.hero(),
      to: r.id,
      prev: old.at,
      route,
      time: this.time,
      impact,
      before: old.power,
      after: next.power,
      fired: false,
      evolved:
        old.power !== next.power &&
        rank(this.map, old.power) < rank(this.map, next.power) &&
        type !== 'finish' &&
        type !== 'return',
    }
    this.shot = action
    this.trails.push(action)
    if (this.trails.length > 6) this.trails.shift()
    this.state = next
    if (rank(this.map, next.power) < rank(this.map, old.power)) this.equippedAt = -10
    this.blocked = -1
    this.cancel()
    if (!this.ctx.reduce) this.squash.kick(-8.2)
    this.ctx.fx.sound('ui_tap_crisp', 0, pan(r.x))
  }
  private attack(id: number, forced = false) {
    const r = this.map.rooms[id]
    if (!r || this.cleared(id) || !this.ready) return false
    if (!this.live(r)) {
      this.blocked = id
      this.blockedAt = this.time
      this.ctx.fx.sound('ui_tap_crisp', 0, pan(r.x))
      this.ctx.fx.hit(r.x, r.y - r.size * 0.4, 1, '#99d7ff')
      return false
    }
    const s = this.state
    if (!forced && !canEat(s.power, r)) {
      this.lossCause = r.id
      this.visual('fail', s, r)
      return true
    }
    const finish = r.id === this.map.boss
    if (!finish) this.events.push(id + (forced ? bypass : 0))
    const next = { at: id, mask: s.mask | bit(id), power: eat(s.power, r) }
    this.visual(finish ? 'finish' : forced ? 'thunder' : 'slash', next, r)
    return true
  }
  private fire(a: Strike) {
    if (a.fired) return
    a.fired = true
    const r = this.map.rooms[a.to]
    const { fx, copy } = this.ctx
    const x = r.x,
      y = Math.max(182, r.y - r.size * 0.58)
    // Keep the power roll readable. Floats originate in the gap beside the
    // target instead of competing with its overhead counter.
    const side = x > 360 ? -1 : 1
    const flank = x + side * (this.map.towers === 1 ? 192 : this.map.towers === 2 ? 149 : 112)
    const floating = Math.min(633, Math.max(87, x + side * (this.map.towers === 1 ? 129 : 103)))
    if (a.type === 'return') {
      fx.hit(x, y, 1, '#67f7ff')
      fx.sound('cat_smirk_heh', 0, pan(x))
      return
    }
    if (a.type === 'fail') {
      this.lastCombo = -10
      fx.sound('tower_slap_bounce', 0, pan(x))
      fx.sound('cat_panic_yowl', 0, pan(x))
      fx.hit(x, y, 3, '#ff2946')
      fx.pop(flank, Math.max(242, y), copy.milestonePops.slapBounce, '#ffcc6c')
      if (!this.ctx.reduce) this.squash.kick(-25)
      return
    }
    if (r.type === 'mist') this.lastCombo = -10
    if (a.type !== 'boost' && r.type !== 'mist') {
      this.streak = this.time - this.lastCombo < 2.2 ? this.streak + 1 : 1
      this.lastCombo = this.time
      fx.combo?.(this.streak, flank, Math.max(220, y - 34))
      if (foe(r) && a.evolved) fx.crit?.(flank, Math.max(246, y + 7))
    }
    const big = a.evolved || a.type === 'finish' || a.type === 'thunder'
    if (a.type === 'finish') {
      fx.sound('tower_evolve_god', this.streak, pan(x))
      fx.sound('coin_shower_burst', 0, pan(x))
      fx.sound('cat_jackpot_purr', 0, pan(x))
      fx.pop(360, 284, copy.milestonePops.bossSlay, '#ffe02f')
    } else if (a.evolved) {
      this.equippedAt = this.time
      if (rank(this.map, a.before) === 0) fx.sound('cat_charge_miao', 0, pan(x))
      fx.sound('tower_evolve_god', this.streak, pan(x))
      const word = copy.milestonePops['evolve' + rank(this.map, a.after)]
      fx.pop(flank, Math.max(248, y + 5), word, '#ffd343')
    } else if (a.type !== 'boost') {
      fx.sound(
        foe(r) ? 'tower_slash_kill' : r.type === 'mist' ? 'cat_angry_hiss' : 'coin_rollup_tick',
        this.streak,
        pan(x),
      )
      const sign = a.after - a.before
      fx.pop(
        floating,
        Math.max(232, y + 17),
        (sign >= 0 ? '+' : '−') + powerText(Math.abs(sign)),
        sign >= 0 ? '#94ffdf' : '#ff70ca',
      )
    }
    if (foe(r) && a.evolved) fx.sound('tower_slash_kill', 0, pan(x))
    // Spec stops: slash 42ms / evolve 55ms / finish 60ms (override juice defaults).
    const stop = a.type === 'finish' ? 0.06 : a.evolved ? 0.055 : 0.042
    fx.hit(x, y, big ? 3 : 2, big ? '#ffde35' : '#78edff', stop)
    if (a.type === 'finish') fx.rush?.(true)
    if (!this.ctx.reduce) {
      this.squash.kick(big ? 19 : 11)
      this.numberSpring.kick(big ? 27 : 24)
      this.shine.kick(big ? 26 : 13)
      this.camera.kick(big ? 6.4 : 1.8)
    }
  }
  update(dt: number) {
    if (this.dead || !Number.isFinite(dt) || dt <= 0) return
    this.time += dt
    this.entry.step(1, dt, 'rockBounce')
    this.squash.step(0, dt, 'charSquash')
    this.shine.step(0, dt, 'rockBounce')
    this.numberSpring.step(0, dt, 'uiBtnPress')
    this.camera.step(0, dt, 'camFovKick')
    if (this.status !== 'playing') return
    const a = this.shot
    if (a && !a.fired && this.contactAge >= 0) this.fire(a)
    if (this.riskyHover) this.ctx.fx.danger(0.79)
    else if (a?.type === 'fail') this.ctx.fx.danger(this.bounceTime < 0.38 ? 0.97 : 0)
    if (this.finishTime >= 1.46) this.status = 'won'
    if (this.bounceTime >= 0.67) this.status = 'lost'
    while (this.trails.length && this.time - this.trails[0].time > 0.97) this.trails.shift()
    if (this.blocked >= 0 && this.time - this.blockedAt > 0.36) this.blocked = -1
  }
  private strongest() {
    return strongestGuard(this.map, this.state.mask)
  }
  suggestPowerUp(): PowerAdvice | null {
    if (this.dead || this.status !== 'playing' || this.shot?.type === 'finish') return null
    const hint = this.ctx.copy.assist
    if (
      this.shot?.type === 'fail' ||
      (this.shot?.type === 'slash' && this.map.rooms[this.shot.to].type === 'mist')
    ) {
      if (this.canUse('smash')) return { slot: 'smash', badge: hint.undo }
    }
    if (!this.ready) return null
    const hovered = this.map.rooms[this.hover]
    const focused = hovered && this.live(hovered) && !canEat(this.score, hovered)
    let weakest: Room | undefined
    let alternative = false
    for (const r of this.map.rooms) {
      if (!this.live(r) || r.type === 'mist') continue
      if (canEat(this.score, r)) {
        alternative = true
        continue
      }
      if (!weakest || r.value < weakest.value) weakest = r
    }
    if (!focused && (!weakest || alternative)) return null
    const target = focused ? hovered : weakest!
    if (this.score * 2 < target.value && target.type !== 'boss' && this.canUse('break'))
      return { slot: 'break', badge: hint.strike }
    if (this.canUse('magnet')) return { slot: 'magnet', badge: hint.boost }
    return null
  }
  nearMissMeta(): NearMiss {
    const r = this.map.rooms[this.lossCause] ?? this.map.rooms[this.map.boss]
    const fail = this.ctx.copy.fail
    const reason = r.type === 'boss' ? fail.boss : r.type === 'armor' ? fail.armor : fail.guard
    return { left: Math.max(0, r.value - this.score), reason }
  }
  canUse(p: Power) {
    if (this.dead || this.status !== 'playing' || this.shot?.type === 'finish') return false
    if (p === 'smash') return this.shot?.type === 'fail' || this.events.some((i) => i !== boost)
    if (!this.ready || this.events.length >= limit - this.map.rooms.length) return false
    return p === 'break' ? !!this.strongest() : p === 'magnet' && this.state.power < powerCap
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    if (p === 'break') return this.attack(this.strongest()!.id, true)
    if (p === 'magnet') {
      this.events.push(boost)
      this.visual(
        'boost',
        { ...this.state, power: Math.min(this.state.power * 2, powerCap) },
        this.map.rooms[this.state.at],
      )
    } else {
      if (this.shot?.type !== 'fail') {
        const steps = this.events.slice()
        let i = steps.length - 1
        while (steps[i] === boost) i--
        steps.splice(i, 1)
        const prev = replay(this.map, this.initial, steps)
        if (!prev) return false
        this.events = steps
        this.visual('return', prev, this.map.rooms[prev.at])
      } else {
        this.visual('return', this.state, this.map.rooms[this.state.at])
      }
    }
    this.lossCause = -1
    return true
  }
  revive() {
    if (this.status !== 'lost' || this.dead || this.revived || this.lossCause < 0) return false
    this.revived = true
    while (this.events.length && !solve(this.map, this.state.mask, this.score * 2)) {
      this.events.pop()
      this.state = replay(this.map, this.initial, this.events)!
    }
    this.status = 'playing'
    this.lossCause = -1
    this.shot = undefined
    this.trails = []
    this.squash.reset(0)
    this.numberSpring.reset(0)
    this.camera.reset(0)
    this.shine.reset(0)
    if (this.state.power < powerCap && this.events.length < limit - this.map.rooms.length) {
      this.events.push(boost)
      this.visual(
        'boost',
        { ...this.state, power: Math.min(this.score * 2, powerCap) },
        this.map.rooms[this.state.at],
      )
    }
    return true
  }
  save(): Save {
    return {
      v: 2,
      layout: 3,
      level: this.ctx.level.index,
      seed: this.ctx.level.seed,
      channel: this.ctx.level.channel,
      events: this.events.slice(),
      revived: this.revived,
    }
  }
  mount(k: Stage) {
    return towerScene(k, this)
  }
  lite(c: Canvas, t: number) {
    paintLite(c, this)
  }
  pilot() {
    if (!this.ready || this.time < this.nextPilot) return
    const moves = solve(this.map, this.state.mask, this.score)
    if (!moves?.length) return
    const to = this.map.rooms[moves[0]],
      p = this.pointFor(to)
    this.down(p)
    this.up(p)
    this.nextPilot = this.time + (this.map.rooms.length === 5 ? 1.72 : 0.69)
  }
  dispose() {
    this.dead = true
    this.cancel()
    this.trails = []
  }
}
export function create(ctx: Context): Mode {
  return new Tower(ctx)
}

const layoutFor = retryLayout(generate)
