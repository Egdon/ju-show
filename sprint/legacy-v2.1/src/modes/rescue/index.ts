import type {
  Board,
  Canvas,
  Check,
  Context,
  Level,
  Mode,
  Point,
  Power,
  Stage,
  Status,
} from '../../core/types'
import { seasonFor, type Season } from '../../core/config'
import { Spring } from '../../core/spring'
import {
  apply,
  at,
  clamp,
  COLS,
  COUNT,
  drainBudget,
  EDGE,
  findRoute,
  gems,
  generate,
  mirrored,
  pigment,
  pinX,
  pinY,
  resolve,
  ROWS,
  STEP,
  suggest,
  targetCell,
  toCell,
  TOP,
  WALL,
  X,
  Y,
  CHUTE,
  type Config,
} from './grid'
import { countFor, StoneField, type StonesSave } from './flow'
import { paintLite } from './paint'
import { mountRoom } from './stage'

type Checkpoint = {
  v: number
  seed: number
  cells: number[]
  pins: number
  timer: number
  frost: number
  running: boolean
  revived: boolean
  field: StonesSave
  phase: 'open' | 'escape' | 'trapped'
  elapsed: number
  carry: number
  time: number
  nextTap: number
  since: number
  last: number
  combo: number
  fall: number[]
  speed: number[]
}
export interface Glitter {
  x: number
  y: number
  age: number
  shade: string
  kind: 'tile' | 'pin' | 'burst' | 'rocket' | 'bomb' | 'frost' | 'deny'
}

function requirements(cfg: Config): number[] {
  if (cfg.tutorial) return [0, 0, 0]
  if (cfg.pins === 1) return [cfg.hazard === 'serpent' ? 10 : 0, 0, 0]
  return [0, 8 + (cfg.seed % 6), 21 + ((cfg.seed >>> 8) % 10)]
}

export class Rescue implements Mode {
  readonly art: Season
  readonly cfg: Config
  readonly field: StoneField
  readonly cells: number[]
  readonly lock: number[]
  readonly duration: number
  readonly fall = new Float32Array(COUNT)
  readonly hitAge = new Float32Array(COUNT)
  readonly ySpeed = new Float32Array(COUNT)
  readonly pullAge = [-1, -1, -1]
  readonly ringKick = [new Spring(), new Spring(), new Spring()]
  readonly sparks: Glitter[] = []
  readonly catBounce = new Spring()
  readonly pressureKick = new Spring()
  status: Status = 'playing'
  phase: Checkpoint['phase'] = 'open'
  pins: number
  timer: number
  frost = 0
  time = 0
  elapsed = 0
  running = false
  hint = -1
  since = 0
  combo = 0
  last = -1
  private revived = false
  private carry = 0
  private nextTap = 0.36
  private pulse = 0
  private danger = 0
  private streamVoice = 0
  private flowPulse = 0

  constructor(readonly ctx: Context) {
    this.art = seasonFor(ctx.level)
    this.cfg = generate(ctx.level)
    this.lock = requirements(this.cfg)
    this.cells = this.cfg.cells.slice()
    this.pins = (1 << this.cfg.pins) - 1
    this.duration = this.cfg.duration * (1 + Math.max(0, Math.min(0.1, ctx.buff || 0)))
    this.timer = this.duration
    this.field = new StoneField(
      countFor(ctx.quality, this.cfg.rocks),
      this.cfg.seed,
      this.cfg.tutorial ? TOP : pinY(0),
      this.cfg.batches,
    )
    this.hitAge.fill(1)
    if (ctx.saved) this.restore(ctx.saved as Checkpoint)
    this.field.resetFloor(this.cells, this.gate)
    this.newTip()
  }

  get cleared() {
    let n = 0
    for (let i = 0; i < COUNT; i++) if (!this.cells[i]) n++
    return n
  }
  get score() {
    return this.field.drained
  }
  get progress() {
    const p = this.field.drained / this.field.target
    return this.phase === 'escape' ? 1 : Math.min(0.995, p + (0.24 * (1 - p) * this.cleared) / COUNT)
  }
  get urgency() {
    return this.running && this.phase !== 'escape' && !this.frost
      ? clamp(1 - this.timer / (this.duration * 0.34))
      : 0
  }
  get rushing() {
    return clamp(this.flowPulse * 4)
  }
  // The first rocket blasts open the hopper immediately. Place the tutorial
  // pin lower down so the player sees stones slam onto it before pulling.
  get gate() {
    return this.cfg.tutorial ? this.pins << 2 : this.pins
  }
  pinHeight(i: number) {
    return pinY(this.cfg.tutorial ? 2 : i)
  }
  get frozen() {
    return this.frost > 0
  }
  left(x: number) {
    return mirrored(x, this.cfg.flip)
  }
  get flip() {
    return this.cfg.flip
  }
  get ambient() {
    return this.ctx.reduce ? 0 : this.time
  }
  get active() {
    return this.phase === 'open' && this.status === 'playing'
  }
  get low() {
    return this.ctx.quality === 'low'
  }

  private restore(v: Checkpoint) {
    if (
      !v ||
      v.v !== 2 ||
      v.seed !== this.cfg.seed ||
      !Array.isArray(v.cells) ||
      v.cells.length !== COUNT ||
      v.cells.some((n) => !Number.isInteger(n) || n < 0 || n > 14) ||
      !Number.isInteger(v.pins) ||
      v.pins < 0 ||
      v.pins > this.pins ||
      !Number.isFinite(v.timer) ||
      v.timer < 0 ||
      v.timer > this.duration + 0.01 ||
      !Number.isFinite(v.frost) ||
      v.frost < 0 ||
      v.frost > 12 ||
      !['open', 'escape', 'trapped'].includes(v.phase) ||
      !Number.isFinite(v.elapsed) ||
      v.elapsed < 0 ||
      v.elapsed > 2 ||
      !Number.isFinite(v.carry) ||
      v.carry < 0 ||
      v.carry > 0.017 ||
      typeof v.running !== 'boolean' ||
      typeof v.revived !== 'boolean'
    )
      return
    if (
      ![v.since, v.time, v.nextTap, v.combo].every((n) => Number.isFinite(n) && n >= 0) ||
      !Number.isInteger(v.last) ||
      v.last < -1 ||
      v.last >= COUNT ||
      !Array.isArray(v.fall) ||
      !Array.isArray(v.speed) ||
      v.fall.length !== COUNT ||
      v.speed.length !== COUNT ||
      v.fall.some((n) => !Number.isFinite(n) || n > 0 || n < -STEP * ROWS) ||
      v.speed.some((n) => !Number.isFinite(n) || Math.abs(n) > 5000)
    )
      return
    for (let i = COLS; i < COUNT; i++) if (v.cells[i] === 0 && v.cells[i - COLS] !== 0) return
    if (!v.field || ![140, 220, this.cfg.rocks].includes(v.field.size) || !Array.isArray(v.field.data)) return
    const total = v.field.size * this.cfg.batches
    const completed = total - v.field.reserve - v.field.data.length / 4 >= Math.ceil(total * 0.85)
    if (completed !== (v.phase === 'escape') || (v.phase === 'trapped' && v.timer !== 0)) return
    if (!this.field.restore(v.field)) return
    this.phase = v.phase
    this.elapsed = v.elapsed
    this.cells.splice(0, COUNT, ...v.cells)
    this.pins = v.pins
    this.timer = v.timer
    this.frost = v.frost
    this.running = v.running
    this.revived = v.revived
    this.carry = v.carry
    this.time = v.time
    this.since = v.since
    this.nextTap = v.nextTap
    this.combo = v.combo
    this.last = v.last
    if (!this.ctx.reduce) {
      this.fall.set(v.fall)
      this.ySpeed.set(v.speed)
    }
  }
  save(): Checkpoint {
    return {
      v: 2,
      seed: this.cfg.seed,
      cells: this.cells.slice(),
      pins: this.pins,
      timer: this.timer,
      frost: this.frost,
      running: this.running,
      revived: this.revived,
      field: this.field.save(),
      phase: this.phase,
      elapsed: this.elapsed,
      carry: this.carry,
      time: this.time,
      since: this.since,
      nextTap: this.nextTap,
      last: this.last,
      combo: this.combo,
      fall: Array.from(this.fall),
      speed: Array.from(this.ySpeed),
    }
  }
  private particle(x: number, y: number, shade: string, kind: Glitter['kind']) {
    if (this.ctx.reduce) return
    if (this.sparks.length >= 55) this.sparks.shift()
    this.sparks.push({ x, y, age: 0, shade, kind })
  }
  private word(key: string, x: number, y: number) {
    const s = this.ctx.copy?.milestonePops?.[key]
    if (s) this.ctx.fx.pop(this.left(x), y, s, '#fff489')
  }
  private tapSound(combo: boolean) {
    this.combo = combo && this.since < 1 ? this.combo + 1 : 1
    this.since = 0
    this.ctx.fx.sound('rescue_gem_break', this.combo)
  }
  private newTip() {
    if (!this.active) {
      this.hint = -1
      return
    }
    for (let j = 0; j < this.cfg.pins; j++) {
      if (this.pins & (1 << j) && this.cleared >= this.lock[j] && (!this.cfg.tutorial || this.cleared > 0)) {
        this.hint = COUNT + j
        return
      }
    }
    if (this.cfg.tutorial && this.cleared === 0) {
      this.hint = at(1, 2)
      return
    }
    this.hint = suggest(this.cells)
  }
  private pin(index: number) {
    if (!(this.pins & (1 << index))) return
    const fx = this.ctx.fx
    const y = this.pinHeight(index)
    this.ringKick[index].kick(this.ctx.reduce ? 0 : 25)
    if (this.cleared < this.lock[index]) {
      this.particle(pinX, y, '#ff5549', 'deny')
      fx.sound('ui_tap_crisp')
      this.since = 3
      this.newTip()
      return
    }
    this.running = true
    this.pins ^= 1 << index
    this.field.resetFloor(this.cells, this.gate)
    this.pullAge[index] = 0
    this.tapSound(true)
    this.catBounce.kick(6)
    this.particle(pinX + 54, y, '#ffd13e', 'pin')
    fx.hit(this.left(pinX + 68), y, 2, '#ffce32')
    if (!this.pins) this.word('pinPulled', 175, y - 62)
    this.newTip()
  }
  private burst(i: number, tool?: 'break' | 'smash') {
    const move = resolve(this.cells, i, tool)
    const source = this.cells[i]
    if (!move.hits.length) {
      if (source) {
        this.last = i
        this.particle(X(i), Y(i), '#ff466b', 'deny')
        this.ctx.fx.sound('ui_tap_crisp')
        this.since = 2
      }
      return false
    }
    this.running = true
    this.last = i
    const hit = X(i),
      hy = Y(i) + this.fall[i]
    const fx = this.ctx.fx
    const special = move.kind === 'bomb' || move.kind === 'rocket' || !!tool || move.chained > 0
    const cascade = move.chained >= 2 || move.removed.length >= 18
    const n0 = this.cleared
    const shade = source >= WALL ? '#ffa65e' : gems[pigment(source)]
    for (const q of move.hits) {
      const v = this.cells[q],
        y = Y(q) + this.fall[q]
      this.hitAge[q] = 0
      if (move.removed.includes(q)) {
        this.particle(
          X(q),
          y,
          v >= WALL ? '#de9843' : gems[pigment(v)],
          v > 4 && v < WALL ? (v > 8 ? 'bomb' : 'rocket') : 'tile',
        )
        this.fall[q] = this.ySpeed[q] = 0
      }
    }
    if (tool) this.particle(hit, hy, '#ffd460', 'bomb')
    apply(this.cells, i, move, (from, to) => {
      this.fall[to] = this.ctx.reduce ? 0 : Y(from) - Y(to) + this.fall[from]
      this.ySpeed[to] = Math.max(0, this.ySpeed[from])
      this.hitAge[to] = this.hitAge[from]
      this.fall[from] = this.ySpeed[from] = 0
    })
    this.field.resetFloor(this.cells, this.gate)
    this.tapSound(special || move.removed.length >= 2)
    this.catBounce.kick(cascade ? 10 : special ? 7 : 2.5)
    if (move.made || special || move.hits.length > 4) this.particle(hit, hy, shade, 'burst')
    if (move.made && !special) this.word(move.made > 8 ? 'bombSpawn' : 'rocketSpawn', hit, hy - 35)
    if (cascade) fx.pop(this.left(hit), hy - 32, '×' + move.removed.length, '#fff36e')
    fx.hit(this.left(hit), hy, cascade ? 3 : special ? 2 : 1, shade)
    const n1 = this.cleared
    for (let j = 0; j < this.cfg.pins; j++)
      if (this.pins & (1 << j) && n0 < this.lock[j] && n1 >= this.lock[j]) {
        this.ringKick[j].kick(23)
        this.particle(pinX, this.pinHeight(j), '#ffe011', 'burst')
        fx.sound('coin_rollup_tick')
      }
    this.newTip()
    return true
  }
  down(p: Point) {
    if (!this.active || !Number.isFinite(p.x + p.y)) return
    const x = this.left(p.x)
    for (let j = 0; j < this.cfg.pins; j++)
      if (this.pins & (1 << j)) {
        const dy = Math.abs(this.pinHeight(j) - p.y)
        if ((x >= pinX && x <= CHUTE && dy <= 15) || Math.hypot(x - pinX, dy) <= 38) {
          this.pin(j)
          return
        }
      }
    const c = Math.floor((x - EDGE) / STEP)
    if (c < 0 || c >= COLS || p.y < TOP - 2 || p.y > TOP + ROWS * STEP + 2) return
    // Follow a falling gem by its visible center. A simultaneous second tap
    // can still reach a compacted cell even before its animation has settled.
    let best = -1,
      dist = STEP / 2 + 1
    for (let r = 0; r < ROWS; r++) {
      const k = at(c, r)
      const gap = Math.abs(Y(k) + this.fall[k] - p.y)
      if (this.cells[k] && gap < dist) {
        dist = gap
        best = k
      }
    }
    if (best < 0) best = toCell({ x, y: p.y })
    if (best >= 0) this.burst(best)
  }
  move(_p: Point) {}
  up(_p: Point) {}
  cancel() {}

  canUse(p: Power) {
    return this.active && (p === 'magnet' ? this.frost <= 0 : this.cells.some(Boolean))
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    if (p === 'magnet') {
      this.frost = 12
      this.running = true
      this.particle(547, 364, '#88efff', 'frost')
      this.ctx.fx.hit(this.left(582), 343, 2, '#8bfbff')
      this.since = 0
      return true
    }
    const i = targetCell(this.cells, p, this.last)
    return i >= 0 && this.burst(i, p)
  }
  revive() {
    if (this.status !== 'lost' || this.revived) return false
    this.phase = 'open'
    this.status = 'playing'
    this.elapsed = 0
    this.timer = Math.min(this.duration, Math.max(14, this.duration * 0.55))
    this.frost = 0
    this.revived = true
    this.since = 3
    this.pulse = 0
    this.danger = 0
    this.ctx.fx.danger(0)
    this.newTip()
    return true
  }
  private outcome(won: boolean) {
    this.phase = won ? 'escape' : 'trapped'
    this.elapsed = 0
    this.hint = -1
    const fx = this.ctx.fx
    this.danger = 0
    fx.danger(0)
    fx.hit(this.left(443), 377, 3, won ? '#ffde2b' : '#fa2744')
    this.catBounce.kick(17)
    if (won) {
      fx.sound('coin_shower_burst')
      this.word('doorBurst', 439, 282)
    } else fx.sound('cat_panic_yowl')
  }
  update(dt: number) {
    if (this.status !== 'playing' || !Number.isFinite(dt) || dt <= 0) return
    this.time += dt
    this.since += dt
    this.catBounce.step(0, dt, 'charSquash')
    this.pressureKick.step(0, dt, 'rockBounce')
    for (let i = 0; i < 3; i++) {
      if (this.pullAge[i] >= 0) this.pullAge[i] += dt
      this.ringKick[i].step(0, dt, 'screwPopFly')
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const a = this.sparks[i]
      a.age += dt
      if (a.age > 0.54) this.sparks.splice(i, 1)
    }
    for (let i = 0; i < COUNT; i++) {
      if (this.hitAge[i] < 0.7) this.hitAge[i] += dt
      if (this.fall[i] === 0) continue
      this.ySpeed[i] += dt * 9100
      this.fall[i] += this.ySpeed[i] * dt
      if (this.fall[i] >= 0) {
        if (this.ySpeed[i] > 670) {
          this.fall[i] = -0.12
          this.ySpeed[i] *= -0.16
        } else this.fall[i] = this.ySpeed[i] = 0
      }
    }
    if (this.phase !== 'open') {
      this.elapsed += dt
      if (this.phase === 'escape') {
        this.carry += dt
        while (this.carry >= 1 / 60 - 1e-9) {
          this.carry = Math.max(0, this.carry - 1 / 60)
          if (this.field.live) this.field.step()
        }
        this.flowPulse = Math.max(0, this.flowPulse - dt)
        if (this.elapsed >= 1.48) this.status = 'won'
      }
      if (this.phase === 'trapped' && this.elapsed >= 0.72) this.status = 'lost'
      return
    }
    if (!this.running) return
    const before = this.field.drained
    this.carry += dt
    while (this.carry >= 1 / 60 - 1e-9) {
      this.carry = Math.max(0, this.carry - 1 / 60)
      if (this.frost > 0) this.frost = this.frost <= 1 / 60 + 1e-9 ? 0 : this.frost - 1 / 60
      else this.timer = this.timer <= 1 / 60 + 1e-9 ? 0 : this.timer - 1 / 60
      if (!(this.gate & 1)) this.field.step()
      if (this.field.drained >= this.field.target || !this.timer) {
        this.outcome(this.field.drained >= this.field.target)
        return
      }
    }
    this.streamVoice -= dt
    this.flowPulse = Math.max(0, this.flowPulse - dt)
    if (this.field.drained > before || this.field.falling >= 3) {
      if (this.field.drained > before) this.flowPulse = 0.3
      if (this.streamVoice <= 0) {
        this.ctx.fx.sound('rescue_rock_stream')
        this.streamVoice = 0.91 - 0.31 * clamp(this.field.falling / (this.field.n * 0.15))
      }
    }
    const danger = this.urgency
    if (Math.abs(this.danger - danger) > 0.023 || (danger === 0 && this.danger !== 0)) {
      this.danger = danger
      this.ctx.fx.danger(danger)
    }
    this.pulse -= dt
    if (danger > 0.1 && this.pulse <= 0) {
      this.pulse = 0.8 - danger * 0.52
      if (!this.ctx.reduce) this.pressureKick.kick(6)
    }
  }
  mount(k: Stage): Board {
    return mountRoom(this, k)
  }
  lite(c: Canvas, t: number) {
    paintLite(this, c, t)
  }

  pilot() {
    if (!this.active || this.time < this.nextTap) return
    this.nextTap = this.time + (this.cfg.tutorial ? 0.79 : 0.49)
    if (this.hint < 0) return
    const p =
      this.hint >= COUNT
        ? { x: this.left(pinX + 7), y: this.pinHeight(this.hint - COUNT) }
        : { x: this.left(X(this.hint)), y: Y(this.hint) + this.fall[this.hint] }
    this.down(p)
    this.up(p)
  }
  dispose() {
    this.ctx.fx.danger(0)
  }
}

export function create(ctx: Context): Mode {
  return new Rescue(ctx)
}
export function verify(level: Level): Check {
  const cfg = generate(level),
    route = findRoute(cfg.cells)
  if (!route) return { ok: false, steps: 0, size: COUNT, reason: 'no route' }
  // The board can be completely excavated using just taps. Rate bound
  // reserves six seconds for free fall and pile relaxation after clearing.
  const lock = requirements(cfg)
  // The tutorial's pre-lit rocket opens a six-cell drain in one action.
  const steps = (cfg.tutorial ? 1 : route.steps.length) + cfg.pins
  const limit = drainBudget(steps - cfg.pins, cfg.pins) + 4 * (cfg.batches - 1)
  const ok = limit < cfg.duration && lock.slice(0, cfg.pins).every((v) => v <= COUNT)
  return {
    ok,
    steps,
    size: COUNT + cfg.rocks * cfg.batches + cfg.pins,
    reason: ok ? undefined : 'time margin',
  }
}
