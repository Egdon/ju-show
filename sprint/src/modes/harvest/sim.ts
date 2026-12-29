import { retryLayout } from '../../core/config'
import type { PowerAdvice, NearMiss } from '../../core/types'
import type { Context, Level, Point, Power, Status } from '../../core/types'
import { rng, seasonFor } from '../../core/config'
import { Spring } from '../../core/spring'

export type Spot = { x: number; z: number }
export type Material = 0 | 1 | 2 // logs, food, bank notes
export type Kind = 'hearth' | 'axe' | 'tower' | 'helper' | 'bag' | 'expand'
export type Pad = Spot & { kind: Kind; cost: number; requires: number; upgrade: number }
export type Grove = Spot & { size: number; drops: number; meat: boolean; bark: number }
export type Rat = Spot & {
  health: number
  max: number
  speed: number
  phase: number
  hit: number
  death: number
  boss: boolean
  variant: number
}
export type Mote = Spot & {
  y: number
  vx: number
  vz: number
  vy: number
  age: number
  life: number
  kind: Material
  toX: number
  toZ: number
  toY: number
  path: 'cut' | 'sell' | 'collect' | 'pay' | 'shot' | 'cash' | 'puff'
}
export type Pickup = Spot & { age: number; kind: Material }
export type Worker = Spot & { target: number; load: number; pause: number }
type Wave = { threshold: number; count: number }
export type Plan = {
  theme: number
  turret: 'base' | 'ice' | 'chain' | 'mint'
  start: number
  bag: number
  price: number
  time: number
  count: number
  hp: number
  pace: number
  pads: Pad[]
  forest: Grove[]
  waves: Wave[]
  bossHealth: number
  guards: number
  cost: number
}
export const shop = { x: 0, z: 3.6 }
export const start = { x: 2.58, z: 5.03 }
export const clamp = (t: number, min = 0, max = 1) => Math.max(min, Math.min(max, t))
export const dist2 = (a: Spot, b: Spot) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2
export const padReach = 1.28
export const shopReach = 1.72
export const pi = Math.PI
export const tau = 2 * pi
export const stackLimit = 45
const half = 12
const noteRate = 0.035
const stepRate = 0.045

// The same graph drives simulation, previews, checkpoint checks and the pilot.
// Resources grow back without any spending. Every construction has a path
// back to the free forest; building order and partial payments are permanent.
export function generate(level: Level): Plan {
  const n = level.index
  const r = rng(level.seed ^ Math.imul(n, 31861))
  const campaign = level.channel === 'campaign'
  const intro = n === 1 && !campaign && level.beat !== 'carnival'
  const hard = !campaign && n === 2
  const theme = seasonFor(level).index
  const turret = n < 10 ? 'base' : (['ice', 'chain', 'mint'] as const)[Math.floor(n / 10 - 1) % 3]
  const difficulty = clamp(level.difficulty)
  const econ = Math.min(200, n) - 1
  const scale = 1 + 0.18 * econ + 0.008 * econ * econ
  const price = Math.round(5 * scale)
  const bag = 18 + Math.min(18, n <= 3 ? (n - 1) * 2 : Math.floor((n + 1) / 3) * 2)
  const mirror = r() > 0.5 ? 1 : -1
  const pads: Pad[] = []
  const twist = n <= 3 ? 0 : (r() - 0.5) * 0.28
  const spread = n <= 3 ? 1 : 0.96 + r() * 0.12
  function pad(kind: Kind, x: number, z: number, cost: number, upgrade = 1, requires = pads.length - 1) {
    const u = spread * x * mirror
    pads.push({
      kind,
      x: u * Math.cos(twist) - z * Math.sin(twist),
      z: u * Math.sin(twist) + z * Math.cos(twist),
      cost,
      upgrade,
      requires,
    })
  }
  const initial = n <= 3 ? 50 : Math.round(price * 10)
  const factor = campaign ? 1.18 - 0.14 * clamp((n - 8) / 23) : 1.09
  const cost = (trips: number, cap = bag) =>
    Math.max(
      50,
      Math.floor(
        (Math.min(2.1, (trips + difficulty * 0.085 + (0.1 * r() - 0.05)) * factor) * price * cap) / 5,
      ) * 5,
    )
  pad('hearth', 0, 0, initial)
  pad('axe', 3.22, 1.72, n === 1 ? 80 : cost(0.92), 4)
  if (intro) {
    pad('tower', -3.26, -3.55, 120)
    pad('axe', 3.81, -1.2, 160, 8)
    pad('axe', 3.22, 1.72, 200, 12)
  } else {
    pad('helper', -3.22, 1.72, hard ? 100 : cost(0.99), 1, 0)
    pad('tower', -3.26, -3.55, hard ? 175 : cost(1.22), 1, 1)
    pad('bag', -3.47, -0.78, hard ? 180 : cost(1.24), bag + 16, 2)
    pad('axe', 3.57, -1.15, hard ? 190 : cost(1.56), 8, 3)
    pad('tower', 3.26, -3.55, hard ? 175 : cost(1.62), 2, 5)
    pad('expand', 0, -3.83, hard ? 300 : cost(1.32, bag + 16), 15, 4)
    pad('axe', 3.22, 1.72, hard ? 400 : cost(1.5, bag + 16), 12, 6)
  }
  const forest: Grove[] = []
  function plant(x: number, z: number, outer: boolean) {
    const meat = outer && r() < 0.38
    forest.push({
      x: x + (r() - 0.5) * 0.55,
      z: z + (r() - 0.5) * 0.56,
      size: 0.88 + 0.28 * r(),
      drops: meat ? 5 : 3 + (r() > 0.43 ? 1 : 0),
      meat,
      bark: outer ? 2 : 1,
    })
  }
  for (const side of [-1, 1])
    for (let l = 0; l < 4; l++)
      for (let a = 0; a < 9; a++) {
        plant(side * (5.35 + l * 1.91), -5.2 + a * 1.63, l > 1)
      }
  for (let l = 0; l < 3; l++) for (let a = 0; a < 7; a++) plant((a - 3) * 1.67, -6.67 - l * 1.81, l > 1)
  for (let a = 0; a < 7; a++) plant((a - 3) * 1.51, 8.19 + Math.sin(a) * 0.72, false)
  const unit = 5 + Math.floor(difficulty * 9)
  const waves: Wave[] = intro
    ? [
        { threshold: 2, count: 5 },
        { threshold: 4, count: 6 },
      ]
    : hard
      ? [
          { threshold: 3, count: 12 },
          { threshold: 5, count: 18 },
          { threshold: 7, count: 25 },
        ]
      : [
          { threshold: 3, count: unit },
          { threshold: 5, count: unit + 4 },
          { threshold: 7, count: unit + 7 },
        ]
  const guards = intro ? 7 : hard ? 17 : campaign ? 11 : 7 + Math.round(difficulty * 4)
  const count = waves.reduce((sum, w) => sum + w.count, guards * 2)
  const time = level.seconds > 30 ? level.seconds : intro ? 62 : hard ? 108 : 92 + Math.round(difficulty * 16)
  const bossHealth = intro ? 800 : hard ? 3200 : Math.round(1750 + 900 * difficulty + 52 * r())
  return {
    theme,
    turret,
    start: initial + (hard ? 0 : n === 3 ? 10 : (10 * price) / 5),
    bag,
    price,
    time,
    count,
    hp: 100,
    pace: (intro ? 3.04 : hard ? 3.03 : 3.43 + Math.min(1, n / 34) * 0.54) + 0.08 * r(),
    pads,
    forest,
    waves,
    bossHealth,
    guards,
    cost: pads.reduce((total, p) => total + p.cost, 0),
  }
}

function makeWorker(): Worker {
  return { x: 0, z: shop.z, target: -1, load: 0, pause: 0 }
}
function makeMote(): Mote {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    age: 0,
    life: 0,
    kind: 0,
    toX: 0,
    toZ: 0,
    toY: 0,
    path: 'cut',
  }
}
const finite = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const validSpot = (v: Spot) => v && finite(v.x, -20, 20) && finite(v.z, -20, 20)

export class Valley {
  readonly plan: Plan
  readonly pantry: number
  readonly pos: Spot = { ...start }
  readonly velocity: Spot = { x: 0, z: 0 }
  readonly paid: number[] = []
  readonly builtAt: number[] = []
  readonly trees: number[] = [] // zero while intact, seconds to next growth otherwise
  readonly marked: number[] = []
  readonly strikes: number[] = []
  readonly rats: Rat[] = []
  readonly supplies: Pickup[] = []
  readonly pack: Material[] = []
  readonly sparks: Mote[] = []
  readonly helpers: Worker[] = Array.from({ length: 5 }, makeWorker)
  readonly turrets = [-1, -1]
  readonly cooldowns = [0, 0]
  readonly cameraX = new Spring(0)
  readonly cameraZ = new Spring(start.z * 0.8 - 1.13)
  readonly swayX = new Spring(0)
  readonly swayZ = new Spring(0)
  readonly zoom = new Spring(1)
  readonly swell = new Spring(0)
  readonly badgePoint = { x: 0, y: 0 }
  readonly joystick = { x: 0, y: 0, u: 0, v: 0, held: false, drag: false }
  readonly view = { stretch: 1, pitch: 0.785, focus: 1270, distance: 21.83 }
  readonly next = { x: 0, z: 0, kind: 'pad' as 'pad' | 'shop' | 'tree' | 'boss', index: 0 }
  readonly target: Spot = { x: 0, z: 0 }
  readonly cashBox: Spot = { x: 0.68, z: 3.68 }
  clock = 0
  active = false
  revived = false
  auto = false
  heading = 0
  spin = 0
  cash = 0
  collected = 0
  delivered = 0
  kills = 0
  maxCarried = 0
  hp = 100
  reserveTime = 0
  deadline = 0
  lit = 0
  finished = 0
  wave = 0
  axePower = 0
  private trialGranted = false
  helperPower = 0
  charge = 0
  rainAt = -64
  readonly rainSpots: Spot[] = []
  axes = 2
  capacity = 18
  workers = 0
  expand = false
  lastPaid = -20
  lastGather = -20
  lastCash = -20
  lastAxe = -20
  lastHit = -20
  lastFall = -20
  leapAt = -20
  leapX = 0
  leapZ = 0
  chain = 0
  salesChain = 0
  waveAt = -20
  lastPad = 0
  magnetAt = -20
  lift = 0
  remainingCost = 0
  end: 'won' | 'lost' | null = null
  ending = 0
  status: Status = 'playing'
  private saleAmount = 0
  private rngIndex = 0
  private poolIndex = 0
  private prevDanger = 0
  private guideTimer = 0
  private hitClock = 0
  private lastFoley = -20
  private lastCutCue = -20
  private cutStep = 0
  private lastSellSound = -20
  private payClock = 0
  private meterClock = 0
  private warnFull = false
  private movement: { x: number; z: number } = { x: 0, z: 0 }
  private maxMotes = 0
  constructor(
    readonly ctx: Context,
    readonly simulate = false,
  ) {
    this.plan = layoutFor(ctx.level)
    const level = ctx.kitchen ?? 0
    this.pantry =
      ctx.level.channel === 'daily' || !Number.isFinite(level) ? 0 : 2 * clamp(Math.trunc(level), 0, 10)
    this.charge = ctx.level.channel === 'daily' ? 0 : clamp(ctx.boosts?.charge ?? 0)
    this.cash = this.plan.start
    this.capacity = this.plan.bag + this.pantry
    this.deadline = ctx.level.seconds > 0 ? ctx.level.seconds : Math.ceil(this.plan.time * 1.35)
    this.syncMotePool()
    for (const g of this.plan.forest) {
      this.trees.push(0)
      this.marked.push(g.bark)
      this.strikes.push(-10)
    }
    for (const _p of this.plan.pads) {
      this.paid.push(0)
      this.builtAt.push(-1)
    }
    this.remainingCost = this.plan.cost
    this.restore(ctx.saved)
    this.zoom.reset(this.targetZoom)
    this.cameraX.reset(this.pos.x * 0.82)
    this.lift = this.aboveRoofs()
    this.cameraZ.reset(this.followZ)
    this.refreshGuide()
  }
  private get targetZoom() {
    return this.stackCount > 24 ? 0.72 : this.boss ? 0.84 : this.lit ? 0.962 : 1.09
  }
  private get followZ() {
    const tall = clamp((this.stackCount - 24) / 21)
    return this.pos.z * (0.8 + 0.2 * tall) - 1.13 - tall * (4.48 + 0.94 * this.lift)
  }
  get ultCooldown() {
    const mult = this.ctx.level.channel === 'daily' ? 1 : clamp(this.ctx.boosts?.cooldown ?? 1, 0.7, 1)
    const left = 18 * mult - (this.clock - this.rainAt)
    return left > 1e-7 ? left : 0
  }
  get shield() {
    const left = 5 - (this.clock - this.rainAt)
    return left > 1e-7 ? left : 0
  }
  private earn(points: number) {
    this.charge = clamp(this.charge + points / 64)
  }
  get axeCount() {
    return this.axePower > 0 ? 12 : this.axes
  }
  get limit() {
    return this.capacity * (this.helperPower > 0 ? 2 : 1)
  }
  get staff() {
    return this.workers + (this.helperPower > 0 ? 4 : 0)
  }
  get towers() {
    return Number(this.turrets[0] >= 0) + Number(this.turrets[1] >= 0)
  }
  get boss() {
    return this.finished === this.plan.pads.length ? this.rats.find((r) => r.boss) : undefined
  }
  get guarded() {
    return this.finished === this.plan.pads.length && this.rats.some((r) => !r.boss && r.health > 0)
  }
  get jump() {
    return clamp((this.clock - this.leapAt) / 0.63)
  }
  get timeLeft() {
    return Math.max(0, this.deadline - this.clock)
  }
  get progress() {
    if (this.status === 'won') return 1
    const build = (1 - this.remainingCost / this.plan.cost) * 0.78
    const boss = this.boss
    return clamp(build + (boss ? 0.22 * (1 - boss.health / boss.max) : 0))
  }
  get score() {
    return Math.round(
      this.delivered + this.kills * this.plan.price * 3 + (this.status === 'won' ? this.plan.price * 100 : 0),
    )
  }
  get bankNotes() {
    return this.cash && this.remainingCost ? Math.min(37, Math.ceil((8 * this.cash) / this.plan.start)) : 0
  }
  get stackCount() {
    return Math.min(stackLimit, this.pack.length + this.bankNotes)
  }
  get buffSales() {
    return this.helperPower > 0 ? 2 : 1
  }
  get radius() {
    return 1.76 + this.axeCount * 0.124
  }
  get heat() {
    return this.lit ? (this.expand ? 8.4 : 5.57) : 0
  }
  get reduced() {
    return this.ctx.reduce
  }
  get speed() {
    return this.plan.pace * (1 + this.ctx.buff) * (this.axePower > 0 ? 1.3 : 1)
  }
  price(item: Material) {
    return this.plan.price * (item === 1 ? 2 : 1) * this.buffSales
  }
  private random() {
    let seed = (this.ctx.level.seed + Math.imul(++this.rngIndex, 0x9e3779b9)) >>> 0
    seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b)
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296
  }
  available(i: number) {
    const p = this.plan.pads[i]
    if (!p || this.builtAt[i] >= 0) return false
    if (p.requires >= 0 && this.builtAt[p.requires] < 0) return false
    if (p.upgrade === 12 && p.kind === 'axe' && this.finished < this.plan.pads.length - 1) return false
    return true
  }
  outstanding(i: number) {
    return this.plan.pads[i].cost - this.paid[i]
  }
  private moteCap() {
    return this.simulate ? 0 : this.ctx.quality === 'low' ? 48 : 120
  }
  private syncMotePool() {
    const cap = this.moteCap()
    if (cap === this.maxMotes) return
    this.maxMotes = cap
    while (this.sparks.length < cap) this.sparks.push(makeMote())
    if (this.sparks.length > cap) {
      this.sparks.length = cap
      if (cap > 0) this.poolIndex %= cap
    }
  }
  private flight(
    path: Mote['path'],
    spot: Spot,
    y: number,
    to: Spot,
    toY: number,
    kind: Material,
    life: number,
    velocity = 0.34,
  ) {
    if (this.simulate || this.reduced) return
    this.syncMotePool()
    if (!this.maxMotes) return
    const f = this.sparks[this.poolIndex++ % this.maxMotes]
    const a = this.random() * tau
    f.path = path
    f.x = spot.x
    f.z = spot.z
    f.y = y
    f.age = 0
    f.life = life
    f.kind = kind
    f.toX = to.x
    f.toY = toY
    f.toZ = to.z
    f.vx = Math.cos(a) * velocity
    f.vz = Math.sin(a) * velocity
    f.vy = path === 'shot' ? 0.4 : velocity * (0.9 + this.random())
  }
  project(x: number, z: number, h = 0, to = this.badgePoint): Point {
    const { distance, focus, pitch, stretch } = this.view
    const dx = x - this.cameraX.x,
      dz = z - this.cameraZ.x
    const m = focus / (distance / this.zoom.x - h * Math.sin(pitch) - dz * Math.cos(pitch))
    to.x = 360 + (dx * m) / stretch
    to.y = 640 + (dz * Math.sin(pitch) - h * Math.cos(pitch)) * m
    return to
  }
  private surface(p: Point, o: Spot) {
    const { distance, focus, pitch, stretch } = this.view
    const z =
      ((p.y - 640) * (distance / this.zoom.x)) / (focus * Math.sin(pitch) + (p.y - 640) * Math.cos(pitch))
    o.x = clamp(
      this.cameraX.x + ((p.x - 360) * stretch * (distance / this.zoom.x - z * Math.cos(pitch))) / focus,
      -half,
      half,
    )
    o.z = clamp(this.cameraZ.x + z, -half, half)
    return o
  }
  private pan(at: Spot) {
    if (this.simulate) return 0
    const x = this.project(at.x, at.z, 0.95).x
    return Number.isFinite(x) ? clamp((x - 360) / 360, -1, 1) : 0
  }
  private cutCue(at: Spot, base = 1) {
    this.cutStep = this.clock - this.lastCutCue < 0.5 ? Math.min(12, Math.max(base, this.cutStep + 1)) : base
    this.lastCutCue = this.clock
    this.ctx.fx.sound('harvest_whirl_cut', this.cutStep, this.pan(at))
  }
  private hit(spot: Spot, tier: 1 | 2 | 3, color: string, pop?: string | number, stop?: number) {
    if (this.simulate) return
    const p = this.project(spot.x, spot.z, 0.95)
    if (p.x < -36 || p.x > 756 || p.y < 100 || p.y > 1098) return
    this.ctx.fx.hit(p.x, p.y, tier, color, stop)
    if (pop !== undefined) this.ctx.fx.pop(clamp(p.x, 96, 624), clamp(p.y - 80, 220, 960), pop, color)
  }
  down(p: Point) {
    if (this.end || this.joystick.held || !finite(p.x, -5000, 5000) || !finite(p.y, -5000, 5000)) return
    this.active = true
    this.auto = false
    this.movement.x = this.movement.z = 0
    const j = this.joystick
    j.x = p.x
    j.y = p.y
    j.u = j.v = 0
    j.drag = false
    j.held = true
  }
  move(p: Point) {
    const j = this.joystick
    if (this.end || !j.held || !finite(p.x, -5000, 5000) || !finite(p.y, -5000, 5000)) return
    let dx = (p.x - j.x) * this.view.stretch,
      dz = p.y - j.y
    const dist = Math.hypot(dx, dz)
    // Shared tap slop (12px) — anything shorter stays a light tap-to-walk.
    if (!j.drag && dist < 12) return
    j.drag = true
    const stick = 95
    if (dist > stick) {
      j.x += (dx - (dx * stick) / dist) / this.view.stretch
      j.y += dz - (dz * stick) / dist
      dx *= stick / dist
      dz *= stick / dist
    }
    j.u = dx
    j.v = dz
    dz /= Math.sin(this.view.pitch)
    // Deadzone remap keeps the outer ring at full speed and kills 1px jitter.
    const reach = Math.hypot(dx, dz)
    const dead = 6
    const live = Math.max(0, reach - dead)
    const scale = live <= 0 ? 0 : live / ((stick - dead) * Math.max(1e-6, reach))
    this.movement.x = dx * scale
    this.movement.z = dz * scale
  }
  up(p: Point) {
    const j = this.joystick
    if (!j.held) return
    this.move(p)
    const tap = !j.drag && finite(p.x, -5000, 5000) && finite(p.y, -5000, 5000)
    this.cancel()
    if (!tap || this.end) return
    this.surface(p, this.target)
    let best = 88
    const accept = (q: Spot, offset: number) => {
      const pp = this.project(q.x, q.z, offset)
      const d = Math.hypot((p.x - pp.x) * this.view.stretch, p.y - pp.y)
      if (d < best) {
        this.target.x = q.x
        this.target.z = q.z
        best = d
      }
    }
    for (let i = 0; i < this.plan.pads.length; i++) if (this.available(i)) accept(this.plan.pads[i], 0.45)
    if (this.lit) accept(shop, 0.3)
    accept(this.next, 0.4)
    this.auto = true
  }
  cancel() {
    this.joystick.held = this.joystick.drag = this.auto = false
    this.joystick.u = this.joystick.v = 0
    this.movement.x = this.movement.z = this.velocity.x = this.velocity.z = 0
  }
  private moveHero(dt: number) {
    if (this.auto) {
      const dx = this.target.x - this.pos.x,
        dz = this.target.z - this.pos.z
      const delta = Math.hypot(dx, dz)
      if (delta < 0.06) {
        this.cancel()
        return
      }
      this.movement.x = dx / Math.max(0.48, delta)
      this.movement.z = dz / Math.max(0.48, delta)
    }
    const vx = this.movement.x * this.speed,
      vz = this.movement.z * this.speed
    this.velocity.x = vx
    this.velocity.z = vz
    this.pos.x = clamp(this.pos.x + vx * dt, -half, half)
    this.pos.z = clamp(this.pos.z + vz * dt, -half, half)
    if (vx * vx + vz * vz > 0.06) {
      const target = Math.atan2(vx, vz)
      const delta = target - this.heading
      this.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 23))
    }
  }
  private chopTree(i: number) {
    const tree = this.plan.forest[i]
    this.strikes[i] = this.clock
    // Bark chips still flash, juice and foley — only the killing blow drops loot.
    if (this.clock - this.lastFoley > 0.05) {
      this.cutCue(tree)
      this.lastFoley = this.clock
      this.hit(tree, 1, '#FFCC48')
    }
    if (--this.marked[i] > 0) return
    this.marked[i] = tree.bark
    this.trees[i] = 5.25 + 0.43 * (i % 7)
    const kind: Material = tree.meat ? 1 : 0
    for (let k = 0; k < tree.drops; k++) this.drop(tree, kind, k)
  }
  private drop(at: Spot, kind: Material, k: number) {
    if (this.supplies.length >= 54) return
    const a = this.clock * 17 + 2.29 * k
    const q = { x: at.x + 0.55 * Math.cos(a), z: at.z + 0.55 * Math.sin(a), kind, age: 0 }
    this.supplies.push(q)
    this.flight('cut', at, 0.7, q, 0.15, kind, 0.25, 0.91)
  }
  private harvest(dt: number) {
    const trees = this.plan.forest
    const chopping = this.clock - this.lastAxe >= 0.226 - this.axeCount * 0.012
    const canChop =
      chopping && this.pack.length < this.limit && this.supplies.length < this.limit - this.pack.length + 9
    const reach = this.radius ** 2
    for (let i = 0; i < trees.length; i++) {
      if (this.trees[i] > 0) this.trees[i] = Math.max(0, this.trees[i] - dt)
      if (!canChop || this.trees[i] > 0) continue
      if (dist2(trees[i], this.pos) < reach) this.chopTree(i)
    }
    if (chopping) this.lastAxe = this.clock
    let best = -1,
      dd = 3.2 * 3.2
    for (let i = this.supplies.length - 1; i >= 0; i--) {
      const item = this.supplies[i]
      item.age += dt
      if (item.age > 5.5) {
        if (best === this.supplies.length - 1) best = i
        this.supplies[i] = this.supplies[this.supplies.length - 1]
        this.supplies.pop()
        continue
      }
      const d = dist2(item, this.pos)
      if (d <= dd && item.age >= 0.24) {
        best = i
        dd = d
      }
    }
    this.meterClock = best < 0 ? stepRate : Math.min(0.081, this.meterClock + dt)
    if (best >= 0 && this.pack.length < this.limit && this.meterClock >= stepRate) {
      const item = this.supplies[best]
      this.supplies[best] = this.supplies[this.supplies.length - 1]
      this.supplies.pop()
      this.pack.push(item.kind)
      this.maxCarried = Math.max(this.maxCarried, this.pack.length)
      this.collected++
      this.chain = this.clock - this.lastGather < 0.37 ? this.chain + 1 : 1
      this.ctx.fx.sound('harvest_stack_suck', this.chain, this.pan(item))
      if (!this.simulate && this.ctx.fx.combo) {
        const spot = this.project(this.pos.x, this.pos.z, 1.45)
        this.ctx.fx.combo(this.chain, spot.x, spot.y - 55)
      }
      this.lastGather = this.clock
      this.flight('collect', item, 0.19, this.pos, 1.45 + this.stackCount * 0.219, item.kind, 0.17, 0.38)
      this.meterClock -= stepRate
      this.swell.kick(2.46)
      if (this.pack.length >= this.limit && !this.warnFull) {
        this.warnFull = true
        this.ctx.fx.sound('combo_chime_c5', 12, this.pan(this.pos))
        // Tier 1 keeps MAX as a bubble — never hitch the stick with a freeze.
        this.hit(this.pos, 1, '#BBFF49')
      }
    }
  }
  private deposit(dt: number) {
    if (!this.pack.length || dist2(shop, this.pos) > shopReach ** 2) return
    this.reserveTime += dt
    while (this.reserveTime >= stepRate && this.pack.length) {
      const item = this.pack.pop()!
      const value = this.price(item)
      this.cash += value
      this.delivered += value
      this.earn(item === 1 ? 2 : 1)
      this.warnFull = false
      this.salesChain = this.clock - this.lastCash < 0.4 ? this.salesChain + 1 : 1
      this.saleAmount = this.salesChain === 1 ? value : this.saleAmount + value
      this.lastCash = this.clock
      this.flight('sell', this.pos, 1.34 + this.stackCount * 0.219, this.cashBox, 1.2, item, 0.19, 0.52)
      this.flight('cash', this.cashBox, 1.2, this.pos, 1.45 + this.stackCount * 0.219, 2, 0.26, 0.65)
      this.reserveTime -= stepRate
      if (this.clock - this.lastSellSound >= 0.036) {
        this.ctx.fx.sound('coin_rollup_tick', this.salesChain, this.pan(this.cashBox))
        this.lastSellSound = this.clock
      }
      if (!this.pack.length) {
        this.hit(shop, 2, '#4AFF90', '+$' + this.saleAmount)
        this.reserveTime = 0
      }
    }
  }
  private pay(dt: number) {
    this.payClock = Math.min(0.061, this.payClock + dt)
    if (!this.cash || this.payClock < noteRate) return
    const p = this.plan.pads
    for (let i = 0; i < p.length; i++) {
      const pad = p[i]
      if (!this.available(i) || dist2(pad, this.pos) > padReach * padReach) continue
      const charge = Math.min(this.outstanding(i), this.cash, Math.ceil(pad.cost / (i === 0 ? 8 : 13)))
      this.cash -= charge
      this.paid[i] += charge
      this.remainingCost -= charge
      this.lastPaid = this.clock
      this.payClock -= noteRate
      this.flight('pay', this.pos, Math.min(6.2, 1.64 + this.stackCount * 0.219), pad, 0.14, 2, 0.16, 0.55)
      this.ctx.fx.sound('coin_rollup_tick', 1 + Math.floor((this.paid[i] / pad.cost) * 12), this.pan(pad))
      if (this.paid[i] >= pad.cost) this.construct(i)
      return
    }
  }
  private construct(i: number) {
    const pad = this.plan.pads[i]
    this.builtAt[i] = this.clock
    this.lastPad = i
    this.finished++
    let message: string | undefined
    const pops = this.ctx.copy?.milestonePops || {}
    if (pad.kind === 'hearth') {
      this.lit = this.clock
      message = pops.furnaceLit
    } else if (pad.kind === 'axe') {
      this.axes = pad.upgrade
      message = pops['axes' + this.axes]
      if (
        this.axes === 4 &&
        this.ctx.level.stage === 5 &&
        this.ctx.level.channel === 'campaign' &&
        this.axePower < 15
      ) {
        this.trialGranted = true
        this.axePower = 15
      }
    } else if (pad.kind === 'tower') {
      this.turrets[pad.upgrade - 1] = i
      message = pops.turretBuilt
    } else if (pad.kind === 'helper') this.workers = 1
    else if (pad.kind === 'bag') {
      this.capacity = pad.upgrade + this.pantry
      message = '+' + this.capacity
    } else if (pad.kind === 'expand') this.expand = true
    this.ctx.fx.sound('harvest_build_pop', this.finished, this.pan(pad))
    // Spec pad climax: 40ms hitstop + gold flash; keep tier-3 particles/shake.
    this.hit(pad, 3, '#FFD13E', message, 0.04)
    for (let n = 0; n < 10; n++) this.flight('puff', pad, 0.2, pad, 0.1, 2, 0.57, 1.33)
    if (this.wave < this.plan.waves.length && this.finished >= this.plan.waves[this.wave].threshold) {
      this.spawn(this.plan.waves[this.wave].count, false)
      this.wave++
    }
    if (this.finished >= this.plan.pads.length) {
      // On the last blueprint the entire camp turns to defence. Clear the
      // tall delivery stack before the showdown so the King is never hidden.
      for (const kind of this.pack) {
        this.delivered += this.price(kind)
        this.earn(kind === 1 ? 2 : 1)
        this.cash += this.price(kind)
      }
      this.pack.length = this.supplies.length = 0
      this.spawn(1, true)
      this.spawn(this.plan.guards, false, true)
    }
    this.refreshGuide()
  }
  private labor(dt: number) {
    const staff = this.staff
    for (let i = 0; i < staff; i++) {
      const worker = this.helpers[i]
      worker.pause -= dt
      if (worker.pause > 0) continue
      const side = i % 2 ? 1 : -1
      const toX = worker.load ? 0 : side * (5.8 + i * 0.33)
      const toZ = worker.load ? shop.z : 2.97 - i * 1.08
      const dx = toX - worker.x,
        dz = toZ - worker.z
      const distance = Math.hypot(dx, dz)
      if (distance > 0.34) {
        const speed = (dt * (3.01 + i * 0.03)) / distance
        worker.x += dx * speed
        worker.z += dz * speed
        continue
      }
      if (worker.load) {
        const gain = this.plan.price * worker.load * this.buffSales
        this.cash += gain
        this.delivered += gain
        this.earn(worker.load * 0.25)
        this.flight('cash', worker, 0.7, this.pos, 1.5 + this.stackCount * 0.2, 2, 0.41, 1.53)
        this.ctx.fx.sound('coin_rollup_tick', 5 + i, this.pan(worker))
        worker.load = 0
      } else {
        worker.load = this.helperPower > 0 ? 6 : 4
        this.flight('cut', worker, 1, worker, 0.55, 0, 0.45, 0.65)
      }
      worker.pause = 0.25
    }
  }
  private spawn(n: number, boss: boolean, guard = false) {
    for (let i = 0; i < n; i++) {
      const a =
        (i / n - 0.5) * (guard ? tau : 1.64) +
        Math.cos(this.ctx.level.seed % 317) * 0.15 +
        (guard ? this.clock * 0.27 : 0)
      const radius = boss ? 9.3 : guard ? 10.48 + 0.54 * (i % 3) : 10.25 + 1.5 * (i % 3)
      const hp = boss
        ? this.plan.bossHealth
        : guard
          ? (this.plan.pads.length === 5 || this.plan.guards === 17 ? 90 : 46) +
            Math.round(this.ctx.level.difficulty * 19)
          : 14 + this.wave * 8 + Math.round(this.ctx.level.difficulty * 10)
      this.rats.push({
        x: Math.sin(a) * radius,
        z: -Math.cos(a) * radius,
        health: hp,
        max: hp,
        phase: i * 0.87,
        hit: -1,
        death: -1,
        speed: boss ? 1.39 : guard ? 1.61 + 0.19 * (i % 4) : 1.51 + 0.14 * (i % 5),
        boss,
        variant: boss ? 3 : i % 3,
      })
    }
    this.waveAt = this.clock
    if (!boss && !this.simulate && this.ctx.ui.harvestGun)
      this.ctx.fx.pop(360, 238, this.ctx.ui.harvestGun, '#fff08c')
    this.ctx.fx.sound(boss ? 'cat_angry_hiss' : 'cat_charge_miao')
  }
  private hurt(r: Rat, value: number) {
    if (r.health <= 0 || (r.boss && this.guarded)) return
    const before = r.health
    r.health = Math.max(0, r.health - value)
    r.hit = this.clock
    if (r.boss && before > r.max * 0.5 && r.health <= r.max * 0.5) {
      // The crown ricochets across the camp and summons a second bodyguard
      // ring. Towers retarget the ring, so a route is always available.
      this.leapAt = this.clock
      this.leapX = r.x
      this.leapZ = r.z
      this.spawn(this.plan.guards, false, true)
      this.hit(r, 3, '#ff6343')
    }
    if (r.health > 0) return
    r.death = this.clock
    this.kills++
    this.earn(4)
    this.flight('puff', r, 0.7, r, 0.16, 1, 0.53, 1.25)
    if (r.boss) {
      this.endRound('won')
      return
    }
    if (this.remainingCost) {
      for (let i = 0; i < 3; i++) this.drop(r, 1, i)
      if (this.plan.turret === 'mint' && this.towers > 0) {
        const bonus = this.plan.price
        this.cash += bonus
        this.delivered += bonus
        this.flight('cash', r, 0.82, this.pos, 1.34, 2, 0.31, 0.86)
      }
    }
    if (this.lastFall + 0.17 < this.clock) {
      this.hit(r, 1, '#FFFF86')
      this.cutCue(r, 5)
      this.lastFall = this.clock
    }
  }
  towerTarget(i: number) {
    if (this.turrets[i] < 0) return
    const tower = this.plan.pads[this.turrets[i]]
    let chosen: Rat | undefined,
      close = Infinity
    for (const rat of this.rats) {
      if (!rat.health || dist2(rat, tower) > 100 || (rat.boss && this.guarded)) continue
      const rank = rat.x * rat.x + rat.z * rat.z - (rat.boss ? 70 : 0)
      if (rank < close) {
        chosen = rat
        close = rank
      }
    }
    return chosen
  }
  private defend(dt: number) {
    this.hitClock -= dt
    const strike = this.hitClock <= 0
    if (strike) this.hitClock = 0.17
    let harm = 0
    for (let i = this.rats.length - 1; i >= 0; i--) {
      const rat = this.rats[i]
      if (rat.health <= 0) {
        if (this.clock - rat.death > 0.4) {
          this.rats[i] = this.rats[this.rats.length - 1]
          this.rats.pop()
        }
        continue
      }
      if (rat.boss && this.jump < 1) {
        const t = this.jump
        rat.x = this.leapX + (this.leapX > 0 ? -6.4 - this.leapX : 6.4 - this.leapX) * t
        rat.z = this.leapZ + (-6.9 - this.leapZ) * t
        continue
      }
      if (rat.boss) {
        // The King is a solid moving obstacle. The player can skate around
        // either shoulder while remaining inside the 12-axe attack radius.
        const d = Math.sqrt(dist2(this.pos, rat))
        if (d < 3.38) {
          const a = Math.atan2(this.pos.x - rat.x, this.pos.z - rat.z)
          this.pos.x = clamp(rat.x + 3.38 * Math.sin(a), -half, half)
          this.pos.z = clamp(rat.z + 3.38 * Math.cos(a), -half, half)
        }
        if (this.guarded) continue
      }
      const r = Math.hypot(rat.x, rat.z)
      const radius = rat.boss ? 2.25 : 1.17
      if (r > radius) {
        const frost =
          this.plan.turret === 'ice' &&
          !rat.boss &&
          this.turrets.some((i) => i >= 0 && dist2(rat, this.plan.pads[i]) < 16)
        const mag = (rat.speed * (frost ? 0.62 : 1) * dt) / r
        rat.x -= rat.x * mag
        rat.z -= rat.z * mag
      } else harm += rat.boss ? 7.4 : 2
      if (strike && dist2(this.pos, rat) < (this.radius + (rat.boss ? 1.54 : 0.32)) ** 2) {
        this.hurt(rat, Math.round(6 + this.axeCount * 1.79))
        if (rat.boss && rat.health > 0) {
          this.cutCue(rat, 8)
          this.hit(rat, 1, '#ffce3a')
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      if (this.turrets[i] < 0) continue
      this.cooldowns[i] -= dt
      if (this.cooldowns[i] > 0) continue
      const tower = this.plan.pads[this.turrets[i]]
      const chosen = this.towerTarget(i)
      if (!chosen) continue
      this.cooldowns[i] = 0.27
      this.flight('shot', tower, 1.7, chosen, chosen.boss ? 1.75 : 0.6, 2, 0.19, 0.2)
      if (chosen.boss) this.hurt(chosen, 10)
      else {
        this.hurt(chosen, 34)
        let links = this.plan.turret === 'chain' ? 3 : 0
        for (const rat of this.rats) {
          if (rat === chosen || rat.boss || rat.health <= 0) continue
          const d = dist2(chosen, rat)
          if (d < 1.12) this.hurt(rat, 19)
          else if (d < 8.4 && links > 0) {
            this.flight('shot', chosen, 0.63, rat, 0.63, 2, 0.14, 0.1)
            this.hurt(rat, 14)
            links--
          }
        }
      }
    }
    if (this.end) return
    if (harm > 0 && this.shield <= 0) {
      this.hp = Math.max(0, this.hp - Math.min(15, harm) * dt)
      if (this.clock - this.lastHit > 0.72) {
        this.lastHit = this.clock
        this.hit(this.plan.pads[0], 2, '#ff5453')
      }
    } else if (this.lit && this.pos.x ** 2 + this.pos.z ** 2 < this.heat ** 2)
      this.hp = Math.min(100, this.hp + dt * 35)
    if (this.hp <= 0 || this.timeLeft <= 0) this.endRound('lost')
  }
  private endRound(status: 'won' | 'lost') {
    if (this.end) return
    this.end = status
    this.cancel()
    this.ending = 0
    this.ctx.fx.danger(0)
    this.hit(this.pos, 3, status === 'won' ? '#FFE264' : '#FF495D')
    this.ctx.fx.sound(status === 'won' ? 'coin_shower_burst' : 'cat_panic_yowl')
    if (status === 'won')
      for (let i = 0; i < 30; i++) this.flight('puff', this.pos, 1.61, this.pos, 0.5, 2, 1.12, 3.42)
  }
  revive() {
    if (this.status !== 'lost' || this.revived) return false
    this.revived = true
    this.trialGranted = false
    this.status = 'playing'
    this.end = null
    this.ending = 0
    this.hp = 100
    this.deadline = Math.max(this.clock + 65, this.deadline + 30)
    this.pos.x = 0
    this.pos.z = 2.3
    this.cameraX.reset(0)
    this.cameraZ.reset(0.71)
    this.prevDanger = 0
    this.leapAt = -20
    this.axePower = Math.max(15, this.axePower)
    for (const r of this.rats) {
      if (!r.health) continue
      const d = Math.max(0.1, Math.hypot(r.x, r.z))
      const s = Math.max(1, 9 / d)
      r.x *= s
      r.z *= s
    }
    this.refreshGuide()
    this.hit(this.pos, 3, '#ffe65d')
    return true
  }
  // A free trial begins when the four-axe pad is actually built, never at
  // level entry. Reopening a checkpoint must not restart its countdown.
  get trialRemaining() {
    return this.trialGranted && !this.end ? this.axePower : 0
  }
  get trialOffer() {
    return this.trialGranted && !this.end && this.axePower <= 0 && this.axes < 12 && this.canUse('break')
  }
  suggestPowerUp(): PowerAdvice | null {
    if (this.end || this.status !== 'playing' || !this.active) return null
    const hint = this.ctx.copy.assist
    if (this.trialOffer) return { slot: 'break', badge: hint.trial }
    const attack = this.hp < 45 && this.rats.some((r) => r.health > 0)
    const rushed = this.timeLeft <= 0.35 * this.deadline
    if ((attack || rushed) && this.canUse('break'))
      return { slot: 'break', badge: attack ? hint.home : hint.time }
    if (this.canUse('magnet') && (this.pack.length >= this.limit || rushed))
      return { slot: 'magnet', badge: hint.cash }
    if (rushed && this.canUse('smash')) return { slot: 'smash', badge: hint.staff }
    return null
  }
  nearMissMeta(): NearMiss {
    const boss = this.boss,
      fail = this.ctx.copy.fail
    const reason = this.hp <= 0 ? fail.camp : boss ? fail.boss : fail.timeout
    if (boss) return { left: Math.ceil(boss.health), reason }
    return { left: this.plan.pads.length - this.finished, reason, template: fail.building }
  }
  canUse(p: Power) {
    if (this.end) return false
    if (p === 'break') return this.axePower < 0.1
    if (p === 'smash') return this.ultCooldown === 0
    return (
      p === 'magnet' &&
      !!this.lit &&
      this.remainingCost > 0 &&
      (this.supplies.length > 0 || this.pack.length > 0)
    )
  }
  // The host grants a cast from energy, inventory or an earned reward.
  // Defeat existing guards before testing the king's shield. A fresh
  // second guard wave summoned by this hit remains a genuine encounter.
  private rain() {
    this.rainAt = this.clock
    this.helperPower = 45
    this.rainSpots.length = 0
    const king = this.boss
    if (king) this.rainSpots.push({ x: king.x, z: king.z })
    for (const r of this.rats) {
      if (r.boss || !r.health) continue
      if (this.rainSpots.length < 18) this.rainSpots.push({ x: r.x, z: r.z })
      this.hurt(r, r.health)
    }
    if (king) this.hurt(king, Math.ceil(king.max * 0.25))
    // A chain reaction cannot refund its own cost.
    this.charge = 0
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    this.active = true
    if (p === 'break') {
      this.trialGranted = false
      this.axePower = 30
    } else if (p === 'smash') this.rain()
    else {
      let amount = 0
      for (const q of this.supplies) {
        amount += this.price(q.kind)
        this.flight('collect', q, 0.25, this.pos, 1.6, q.kind, 0.46, 1.54)
      }
      for (const kind of this.pack) amount += this.price(kind)
      this.supplies.length = this.pack.length = 0
      this.cash += amount
      this.delivered += amount
      this.earn(amount / (this.plan.price * this.buffSales))
      this.magnetAt = this.lastCash = this.clock
      this.ctx.fx.sound('coin_shower_burst')
      this.warnFull = false
      this.hit(this.pos, 3, '#BBFF33', '+$' + amount)
    }
    this.refreshGuide()
    return true
  }

  // The guide suggests the shortest useful trip but never gates movement.
  // An operator can pay whichever available foundation they reach first.
  private refreshGuide() {
    const boss = this.boss
    const q = this.next
    if (boss && boss.health > 0) {
      q.x = boss.x
      q.z = boss.z
      q.kind = 'boss'
      q.index = -1
      let closest = Infinity
      for (let j = 0; j < this.rats.length; j++) {
        const r = this.rats[j]
        if (r.boss || !r.health) continue
        const d = dist2(this.pos, r) + 0.6 * (r.x * r.x + r.z * r.z)
        if (d < closest) {
          q.x = r.x
          q.z = r.z
          q.index = j
          closest = d
        }
      }
      return
    }
    if (this.rats.length && this.hp < 68) {
      const pest = this.rats.find((r) => r.health > 0 && r.x * r.x + r.z * r.z < 12)
      if (pest) {
        q.x = 0
        q.z = -0.6
        q.kind = 'boss'
        q.index = -1
        return
      }
    }
    let best = -1,
      deficit = Infinity
    for (let i = 0; i < this.plan.pads.length; i++)
      if (this.available(i)) {
        const need = this.outstanding(i)
        if (need < deficit) {
          best = i
          deficit = need
        }
      }
    if (best < 0) {
      q.x = 0
      q.z = 0
      q.kind = 'pad'
      q.index = 0
      return
    }
    const pad = this.plan.pads[best]
    q.index = best
    if (!this.lit || this.cash >= deficit || (this.cash > 0 && this.lastPaid > this.clock - 0.15)) {
      q.kind = 'pad'
      q.x = pad.x
      q.z = pad.z
      return
    }
    const total = this.pack.reduce((sum, n) => sum + this.price(n), this.cash)
    if (
      this.pack.length > 0 &&
      (total >= deficit || this.pack.length >= this.limit || dist2(shop, this.pos) < shopReach ** 2)
    ) {
      q.kind = 'shop'
      q.x = shop.x
      q.z = shop.z
      return
    }
    let closest = Infinity
    q.x = 0
    q.z = 7.9
    q.kind = 'tree'
    for (let i = 0; i < this.plan.forest.length; i++) {
      const tree = this.plan.forest[i]
      const d = dist2(tree, this.pos) + Math.max(0, this.trees[i]) ** 2 * 7 + (tree.meat ? 0.4 : 0)
      if (d < closest) {
        q.x = tree.x
        q.z = tree.z
        q.index = i
        closest = d
      }
    }
    for (const item of this.supplies) {
      const d = dist2(this.pos, item)
      if (d < Math.min(closest, 5)) {
        q.x = item.x
        q.z = item.z
        q.index = -1
        closest = d
      }
    }
  }
  pilot() {
    if (this.end) return
    const j = this.joystick
    if (!j.held) this.down({ x: 145, y: 920 })
    const dx = this.next.x - this.pos.x,
      dz = this.next.z - this.pos.z
    const d = Math.hypot(dx, dz)
    const threshold =
      this.next.kind === 'boss' && this.boss && this.next.index < 0
        ? 3.6
        : this.next.kind === 'boss'
          ? 0.92
          : this.next.kind === 'tree'
            ? 0.15
            : 0.42
    // Stick clamp is 95px; pilot deflection still maps to full analog speed.
    const scale = d < threshold ? 0 : 95 / d
    this.move({ x: j.x + (dx * scale) / this.view.stretch, y: j.y + dz * scale * Math.sin(this.view.pitch) })
  }
  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0 || this.status !== 'playing') return
    if (!this.simulate) this.syncMotePool()
    if (!this.active) {
      this.spin = (this.spin + dt * 4.7) % tau
      return
    }
    for (let left = dt; left > 1e-7 && this.status === 'playing'; left -= 1 / 30)
      this.tick(Math.min(left, 1 / 30))
  }
  // A cat runs *over* a freshly built roof instead of clipping through it.
  // The arc is visual only, and never postpones a payment or a hit.
  private aboveRoofs() {
    if (!this.lit) return 0
    let y = 0
    const power = this.reduced ? 0 : 1
    for (let i = 0; i < this.plan.pads.length; i++) {
      if (this.builtAt[i] < 0) continue
      const p = this.plan.pads[i]
      const age = this.clock + this.ending - this.builtAt[i]
      if (age < 0.58) y = Math.max(y, Math.sin((age * pi) / 0.58) * power * 1.79)
      if (p.kind === 'axe') continue
      const d = dist2(this.pos, p)
      if (d > 4.5) continue
      const size = p.kind === 'tower' ? 2.15 : p.kind === 'hearth' ? 1.66 : 1.84
      const h = clamp((2.13 - Math.sqrt(d)) / 1.36)
      y = Math.max(y, size * h * h * (3 - 2 * h) * clamp(age * 5))
    }
    const dx = Math.max(0, Math.abs(this.pos.x - 1.77) - 0.74)
    const dz = Math.abs(this.pos.z - 5.3)
    const h = clamp((1.78 - Math.hypot(dx, dz)) / 1.39)
    return Math.max(y, h * h * (3 - 2 * h) * 2.14)
  }
  private tick(dt: number) {
    if (!this.simulate) for (const f of this.sparks) if (f.age < f.life) f.age += dt
    if (this.end) {
      this.ending += dt
      if (this.ending >= (this.reduced ? 0.45 : this.end === 'won' ? 1.65 : 1.1)) this.status = this.end
    } else {
      this.clock += dt
      this.axePower = this.axePower <= dt + 1e-9 ? 0 : this.axePower - dt
      this.helperPower = Math.max(0, this.helperPower - dt)
      this.moveHero(dt)
      if (this.lit && this.remainingCost) {
        this.harvest(dt)
        this.labor(dt)
        this.deposit(dt)
      }
      this.pay(dt)
      this.defend(dt)
      this.guideTimer -= dt
      if (this.guideTimer <= 0 && !this.end) {
        this.refreshGuide()
        this.guideTimer = 0.1
        const danger = Math.max(clamp(1 - this.hp / 58), clamp(1 - this.timeLeft / 17))
        if (Math.abs(danger - this.prevDanger) > 0.03 || (danger === 0 && this.prevDanger > 0)) {
          this.ctx.fx.danger(danger)
          this.prevDanger = danger
        }
      }
    }
    if (this.simulate) return
    this.lift = this.aboveRoofs()
    this.spin = (this.spin + dt * (4.1 + 0.3 * this.axeCount)) % tau
    this.swayX.step(this.velocity.x, dt, 'stackSway')
    this.swayZ.step(this.velocity.z, dt, 'stackSway')
    this.swell.step(0, dt, 'charSquash')
    this.cameraX.step(this.pos.x * 0.82, dt, 'camFollow')
    this.cameraZ.step(this.followZ, dt, 'camFollow')
    const cinematic = this.end === 'won' && !this.reduced
    const zoom = cinematic ? 1 + clamp(this.ending * 0.91) * 0.2 : this.targetZoom
    this.zoom.step(zoom, dt, 'camFollow')
  }
  save() {
    return {
      v: 2,
      index: this.ctx.level.index,
      seed: this.ctx.level.seed,
      cost: this.plan.cost,
      elapsed: this.clock,
      pos: { ...this.pos },
      cash: this.cash,
      hp: this.hp,
      deadline: this.deadline,
      end: this.end,
      ending: this.ending,
      paid: this.paid.slice(),
      builtAt: this.builtAt.slice(),
      trees: this.trees.slice(),
      marked: this.marked.slice(),
      pack: this.pack.slice(),
      supplies: this.supplies.map((q) => ({ ...q })),
      rats: this.rats.map((q) => ({ ...q })),
      helpers: this.helpers.map((q) => ({ ...q })),
      cooldowns: this.cooldowns.slice(),
      waveAt: this.waveAt,
      leap: [this.leapAt, this.leapX, this.leapZ],
      upgrades: [this.axePower, this.helperPower],
      rain: [this.charge, this.rainAt],
      trialGranted: this.trialGranted,
      tally: [this.delivered, this.kills, this.collected, this.maxCarried],
      rng: this.rngIndex,
      rot: this.heading,
      active: this.active,
      revived: this.revived,
    }
  }
  private restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const s = raw as ReturnType<Valley['save']>
    const cfg = this.plan
    if (
      s.v !== 2 ||
      s.seed !== this.ctx.level.seed ||
      s.index !== this.ctx.level.index ||
      s.cost !== cfg.cost
    )
      return
    if (s.end !== null && s.end !== 'won' && s.end !== 'lost') return
    if (!finite(s.ending, 0, 2) || (s.end === null && s.ending !== 0)) return
    if (
      !finite(s.elapsed, 0, 1800) ||
      !finite(s.deadline, s.elapsed - 0.034, 1920) ||
      !finite(s.hp, 0, 100) ||
      !validSpot(s.pos) ||
      !Number.isSafeInteger(s.cash) ||
      !finite(s.cash, 0, 1e8) ||
      !finite(s.rot, -1e5, 1e5) ||
      !finite(s.waveAt, -21, s.elapsed) ||
      !finite(s.rng, 0, 1e7)
    )
      return
    if (
      typeof s.active !== 'boolean' ||
      typeof s.revived !== 'boolean' ||
      !Array.isArray(s.pack) ||
      s.pack.length > (cfg.bag + 16 + this.pantry) * 2 ||
      s.pack.some((q) => q !== 0 && q !== 1)
    )
      return
    if (
      !Array.isArray(s.supplies) ||
      s.supplies.length > 54 ||
      s.supplies.some((q) => !validSpot(q) || !finite(q.age, 0, 5.5) || (q.kind !== 0 && q.kind !== 1))
    )
      return
    if (
      !Array.isArray(s.rats) ||
      s.rats.length > 100 ||
      s.rats.some(
        (q) =>
          !validSpot(q) ||
          !finite(q.max, 1, cfg.bossHealth) ||
          !finite(q.health, 0, q.max) ||
          !finite(q.phase, 0, 90) ||
          !finite(q.hit, -1, s.elapsed) ||
          !finite(q.death, -1, s.elapsed) ||
          !finite(q.speed, 0.5, 4) ||
          typeof q.boss !== 'boolean' ||
          !finite(q.variant, 0, 3),
      )
    )
      return
    if (
      !Array.isArray(s.helpers) ||
      s.helpers.length !== this.helpers.length ||
      s.helpers.some((q) => !validSpot(q) || !finite(q.pause, -1800, 1) || !finite(q.load, 0, 9))
    )
      return
    const validArray = (a: number[], size: number, lo: number, hi: number) =>
      Array.isArray(a) && a.length === size && a.every((n) => finite(n, lo, hi))
    if (
      !validArray(s.leap, 3, -20, Math.max(20, s.elapsed)) ||
      !finite(s.leap[0], -20, s.elapsed) ||
      !finite(s.leap[1], -20, 20) ||
      !finite(s.leap[2], -20, 20) ||
      !validArray(s.tally, 4, 0, 1e8) ||
      !validArray(s.upgrades, 2, 0, 45) ||
      !validArray(s.trees, this.trees.length, 0, 8) ||
      !validArray(s.marked, this.trees.length, 1, 2) ||
      !validArray(s.paid, this.paid.length, 0, 1e7) ||
      !validArray(s.builtAt, this.paid.length, -1, s.elapsed) ||
      !validArray(s.cooldowns, 2, -1801, 1)
    )
      return
    if (
      s.rain !== undefined &&
      (!Array.isArray(s.rain) ||
        s.rain.length !== 2 ||
        !finite(s.rain[0], 0, 1) ||
        !finite(s.rain[1], -64, s.elapsed))
    )
      return
    if (!s.tally.every(Number.isSafeInteger) || !s.marked.every(Number.isInteger)) return
    if (s.cash !== cfg.start + s.tally[0] - s.paid.reduce((total, n) => total + n, 0)) return
    let finished = 0
    for (let i = 0; i < cfg.pads.length; i++) {
      const pad = cfg.pads[i],
        pay = s.paid[i]
      if (!Number.isInteger(pay) || pay > pad.cost || s.builtAt[i] >= 0 !== (pay === pad.cost)) return
      if (pay > 0 && pad.requires >= 0 && s.builtAt[pad.requires] < 0) return
      if (pay === pad.cost) finished++
    }
    const expired = s.hp === 0 || s.elapsed >= s.deadline
    if (s.end !== 'won' && expired !== (s.end === 'lost')) return
    if (s.end && !s.active) return
    if (s.paid[s.paid.length - 1] > 0 && s.builtAt.slice(0, -1).some((v) => v < 0)) return
    const bosses = s.rats.filter((q) => q.boss)
    if (bosses.length !== (finished === cfg.pads.length ? 1 : 0)) return
    if ((s.end === 'won') !== (bosses.length === 1 && bosses[0].health === 0)) return
    this.ctx.restored = true
    this.clock = s.elapsed
    this.cash = s.cash
    this.hp = s.hp
    this.deadline = s.deadline
    this.pos.x = clamp(s.pos.x, -half, half)
    this.pos.z = clamp(s.pos.z, -half, half)
    this.active = s.active
    this.revived = s.revived
    this.heading = s.rot
    this.rngIndex = s.rng
    this.finished = finished
    this.end = s.end
    this.ending = s.ending
    this.waveAt = s.waveAt
    ;[this.leapAt, this.leapX, this.leapZ] = s.leap
    this.wave = cfg.waves.filter((w) => w.threshold <= finished).length
    this.pack.push(...s.pack)
    this.rats.push(...s.rats.map((r) => ({ ...r })))
    this.supplies.push(...s.supplies.map((q) => ({ ...q })))
    this.helpers.splice(0, this.helpers.length, ...s.helpers.map((q) => ({ ...q })))
    ;[this.axePower, this.helperPower] = s.upgrades
    if (s.rain) [this.charge, this.rainAt] = s.rain
    this.trialGranted =
      s.trialGranted === true &&
      this.ctx.level.channel === 'campaign' &&
      this.ctx.level.stage === 5 &&
      s.builtAt[1] >= 0 &&
      this.axePower <= 15
    ;[this.delivered, this.kills, this.collected, this.maxCarried] = s.tally
    this.cooldowns.splice(0, 2, ...s.cooldowns)
    this.trees.splice(0, this.trees.length, ...s.trees)
    this.marked.splice(0, this.marked.length, ...s.marked)
    for (let i = 0; i < this.paid.length; i++) {
      this.paid[i] = s.paid[i]
      this.builtAt[i] = s.builtAt[i]
      this.remainingCost -= s.paid[i]
      if (s.builtAt[i] < 0) continue
      if (s.builtAt[i] >= s.builtAt[this.lastPad]) this.lastPad = i
      const p = cfg.pads[i]
      if (p.kind === 'hearth') this.lit = s.builtAt[i]
      if (p.kind === 'axe') this.axes = Math.max(this.axes, p.upgrade)
      if (p.kind === 'tower') this.turrets[p.upgrade - 1] = i
      if (p.kind === 'helper') this.workers = 1
      if (p.kind === 'bag') this.capacity = p.upgrade + this.pantry
      if (p.kind === 'expand') this.expand = true
    }
  }
}

const layoutFor = retryLayout(generate)
