import { retryLayout } from '../../core/config'
import type { PowerAdvice, NearMiss } from '../../core/types'
import type { Context, Mode, Point, Power, Status, Stage, Canvas } from '../../core/types'
import { Spring } from '../../core/spring'
import { colors, generate, type City, type Car } from './level'
import {
  pad,
  CrowdLayout,
  type Pad,
  bayX,
  dockY,
  clamp,
  type Seat,
  driveTime,
  jumpTime,
  exitTime,
} from './space'
import { mount, drawLite } from './view'
import { planDrive, type DrivePath } from './motion'
export { verify } from './level'

export { driveTime, jumpTime, exitTime } from './space'
export type Phase = 'lot' | 'moving' | 'docked' | 'leaving' | 'gone'
export interface Ride {
  car: Car
  pad: Pad
  route?: DrivePath
  seats: number
  slot: number
  phase: Phase
  arrival: number
  launched: number
  bumped: number
  flash: number
  filled: number
  exit: number
  reveal: number
  thaw: number
  order: number
  inAir: number
  tow: boolean
  pitch: Spring
}
export interface Rider extends Seat {
  at: number
  color: number
  car: number
  angle: number
}
type Checkpoint = {
  key: string
  v: 1
  queue: number[]
  cursor: number
  slots: number[]
  left: number[]
  order: number[]
}

const pan = (x: number) => clamp((x - 360) / 360, -1, 1)

export class Bus implements Mode {
  readonly city: City
  readonly rides: Ride[]
  readonly layout: CrowdLayout
  readonly queue: number[]
  slots = [-1, -1, -1, -1, -1]
  cursor = 0
  flight: Rider[] = []
  clock = 0
  readonly flow = new Spring()
  status: Status = 'playing'
  streak = 0
  waiting = 0
  happy = -100
  anger = -100
  warning = -100
  blasted = -100
  private launched = 0
  private lastDrift = -100
  private lastSeat = -100
  private lostAt = -1
  private winAt = -1
  private nextTap = 0.33
  private lastLag = -100
  private orderPos = 0
  private lift = -100
  private lastBlocked = -1
  private danger = 0

  constructor(readonly ctx: Context) {
    const city = (this.city = layoutFor(ctx.level))
    this.queue = city.queue.slice()
    this.layout = new CrowdLayout(this.queue.length)
    this.rides = city.cars.map((car) => ({
      car,
      pad: pad(city, city.tiles[car.tile]),
      seats: car.seats,
      slot: -1,
      phase: 'lot',
      arrival: -100,
      launched: -100,
      bumped: -100,
      flash: -100,
      filled: -100,
      reveal: -100,
      thaw: -100,
      exit: -100,
      order: 0,
      tow: false,
      inAir: 0,
      pitch: new Spring(),
    }))
    this.restore(ctx.saved)
  }
  get score() {
    return this.cursor - this.flight.length
  }
  get progress() {
    return this.score / this.queue.length
  }
  get head() {
    return this.queue[this.cursor]
  }
  get done() {
    return this.winAt >= 0
  }
  get capacity() {
    return this.slots.length
  }
  get free() {
    let n = 0
    for (const x of this.slots) if (x < 0) n++
    return n
  }
  get queueOffset() {
    return this.ctx.reduce ? this.cursor : clamp(this.flow.x, Math.max(0, this.cursor - 5), this.cursor)
  }
  get lockedAt() {
    return this.lift
  }
  get statusDanger() {
    return this.danger
  }
  get rank() {
    return this.orderPos
  }
  mount(k: Stage) {
    return mount(this, k)
  }
  lite(c: Canvas, time: number) {
    drawLite(this, c, time)
  }
  visible(r: Ride) {
    const { car } = r,
      t = this.city.tiles[car.tile]
    return r.phase === 'lot' && (!car.depth || this.rides[t.stack[car.depth - 1]].phase !== 'lot')
  }
  ice(c: Car) {
    let n = 0
    for (const id of c.ice) if (this.rides[id].phase === 'lot') n++
    return n
  }
  blocker(r: Ride): Ride | undefined {
    for (const id of r.car.ice) if (this.rides[id].phase === 'lot') return this.rides[id]
    for (const id of r.car.blocks) if (this.rides[id].phase === 'lot') return this.rides[id]
    return undefined
  }
  available(r: Ride) {
    return this.visible(r) && !this.blocker(r)
  }
  get suggested(): Ride | undefined {
    const first = this.head
    let next: Ride | undefined
    for (const id of this.city.order) {
      const r = this.rides[id]
      if (!this.available(r)) continue
      if (r.car.color === first && !r.car.mystery) return r
      next ??= r
    }
    return next
  }
  pick({ x, y }: Point) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    // Shared 18%–22% hot-zone band (HIT_PAD = 1.20).
    const pad = 1.2
    let distance = pad,
      winner: Ride | undefined
    for (const r of this.rides)
      if (this.visible(r)) {
        const p = r.pad
        const d = Math.max(Math.abs(x - p.x) / (p.w * 0.5), Math.abs(y - p.y) / (p.h * 0.5))
        // Prefer a free exit when two pads overlap under the expanded touch.
        if (d >= pad) continue
        const rank = this.blocker(r) ? d : d - 0.22
        if (rank < distance) {
          distance = rank
          winner = r
        }
      }
    return winner
  }
  // A pointerdown is the whole action. Slots and cell occupancy are
  // reserved synchronously, so up/cancel cannot double-commit a dispatch.
  down(p: Point): void {
    if (this.status !== 'playing' || this.done) return
    const r = this.pick(p)
    if (!r) return
    const obstruction = this.blocker(r)
    if (obstruction) {
      this.anger = r.bumped = obstruction.flash = this.clock
      for (const id of r.car.ice) if (this.rides[id].phase === 'lot') this.rides[id].flash = this.clock
      this.lastBlocked = r.car.id
      this.ctx.fx.sound('bus_blocked_bonk', 0, pan(r.pad.x))
      this.ctx.fx.hit(r.pad.x, r.pad.y, 1, '#ff4050')
      if (this.clock - this.lastLag > 0.75) {
        this.ctx.fx.pop(r.pad.x, r.pad.y - 21, this.ctx.copy.milestonePops.blockedHonk, '#ffbd77')
        this.lastLag = this.clock
      }
      return
    }
    if (!this.dispatch(r, false)) {
      this.anger = this.clock
      this.ctx.fx.sound('bus_blocked_bonk', 0, pan(r.pad.x))
    }
  }
  move(_p: Point) {}
  up(_p: Point) {}
  cancel() {}
  private dispatch(r: Ride, tow: boolean) {
    const slot = this.slots.indexOf(-1)
    if (slot < 0 || !this.visible(r)) return false
    this.slots[slot] = r.car.id
    r.launched = this.clock
    r.order = ++this.launched
    r.tow = tow
    r.phase = 'moving'
    r.slot = slot
    if (!tow) r.route = planDrive(r.pad, slot)
    this.nextTap = Math.max(this.nextTap, this.clock + 0.09)
    const next = this.city.tiles[r.car.tile].stack[r.car.depth + 1]
    if (next !== undefined) this.rides[next].reveal = this.clock
    this.ctx.fx.sound('ui_tap_crisp', 0, pan(r.pad.x))
    if (r.order === 1) this.ctx.fx.sound('cat_charge_miao', 0, pan(r.pad.x))
    this.ctx.fx.hit(r.pad.x, r.pad.y, 1, colors[r.car.color])
    if (r.car.mystery)
      this.ctx.fx.pop(r.pad.x, r.pad.y, this.ctx.copy.milestonePops.mysteryReveal, colors[r.car.color])
    for (const affected of this.rides) {
      if (affected.phase === 'lot' && affected.car.ice.includes(r.car.id) && this.ice(affected.car) === 0) {
        affected.thaw = this.clock
        this.ctx.fx.hit(affected.pad.x, affected.pad.y, 2, '#affbff')
        this.ctx.fx.pop(affected.pad.x, affected.pad.y, this.ctx.copy.milestonePops.iceBreak)
      }
    }
    while (
      this.orderPos < this.city.order.length &&
      this.rides[this.city.order[this.orderPos]].phase !== 'lot'
    )
      this.orderPos++
    return true
  }
  private docked(color: number, includeMoving = false) {
    let winner: Ride | undefined
    for (const id of this.slots) {
      if (id < 0) continue
      const r = this.rides[id]
      if (r.seats === 0 || r.car.color !== color || (!includeMoving && r.phase !== 'docked')) continue
      if (!winner || r.order < winner.order) winner = r
    }
    return winner
  }
  private board(r: Ride) {
    const c = this.cursor++
    const flight: Rider = {
      at: this.clock,
      car: r.car.id,
      color: r.car.color,
      x: 0,
      y: 0,
      heading: 0,
      size: 1,
      angle: ((c % 3) - 1) * 0.25,
    }
    this.layout.place(flight, c, this.queueOffset, this.ctx.reduce ? 0 : this.clock)
    this.flight.push(flight)
    r.inAir++
    r.seats--
  }
  private land(r: Ride) {
    r.inAir--
    r.filled = this.clock
    this.streak = this.clock - this.lastSeat < 0.33 ? this.streak + 1 : 1
    this.lastSeat = this.clock
    this.ctx.fx.sound('combo_chime_c5', this.streak, pan(bayX[r.slot]))
    // Start floating feedback below the docking bays so the 157px rise clears the conductor bubble at (360, 273).
    this.ctx.fx.combo?.(this.streak, bayX[r.slot], dockY + 92)
    if (r.seats || r.inAir) return
    this.slots[r.slot] = -1
    r.phase = 'leaving'
    this.happy = r.exit = this.clock
    this.ctx.fx.hit(bayX[r.slot], dockY, 2, colors[r.car.color])
    // Only the horn cools down. Every rider and departure still gets its
    // own contact, score, screen feedback and engine animation.
    if (this.clock - this.lastDrift >= 1.2) {
      this.lastDrift = this.clock
      this.ctx.fx.sound('bus_full_drift', 0, pan(bayX[r.slot]))
    }
    if (this.streak >= 8 || this.free === 1)
      this.ctx.fx.pop(bayX[r.slot], dockY + 114, this.ctx.copy.milestonePops.busFull, '#ffe457')
  }
  private updateOnce(dt: number) {
    this.clock += dt
    const f = this.ctx.fx
    let pending = false
    for (const r of this.rides) {
      if (r.phase === 'moving') {
        if (this.clock - r.launched >= (r.tow ? 0.37 : driveTime)) {
          r.phase = 'docked'
          r.route = undefined
          r.arrival = this.clock
          if (!this.ctx.reduce) r.pitch.kick(6)
          f.sound('bus_tire_park', 0, pan(bayX[r.slot]))
          f.hit(bayX[r.slot], dockY, 1, colors[r.car.color])
        } else pending = true
      }
      if (r.phase === 'docked' && this.clock - r.arrival < 0.75) r.pitch.step(0, dt, 'busBrakePitch')
      if (r.phase === 'leaving') {
        if (this.clock - r.exit >= exitTime) r.phase = 'gone'
        else pending = true
      }
    }
    for (let j = this.flight.length - 1; j >= 0; j--) {
      const flyer = this.flight[j]
      if (this.clock - flyer.at >= jumpTime) {
        this.flight.splice(j, 1)
        this.land(this.rides[flyer.car])
      }
    }
    // Steady 45ms boarding clock — no leftover-accumulator jitter.
    const period = 0.045 / (1 + this.ctx.buff)
    if (this.cursor < this.queue.length) {
      const car = this.docked(this.head)
      if (car) {
        this.waiting += dt
        while (this.waiting >= period && this.cursor < this.queue.length && this.docked(this.head)) {
          this.board(this.docked(this.head)!)
          this.waiting -= period
        }
      } else this.waiting = 0
    }
    this.flow.step(this.cursor, dt, 'crowdBoids')
    if (this.cursor === this.queue.length) {
      if (!this.flight.length && !pending && !this.rides.some((r) => r.phase === 'leaving')) {
        if (this.winAt < 0) {
          this.winAt = this.clock
          f.hit(360, 429, 3, '#ffe647')
          f.sound('cat_jackpot_purr')
        }
        if (this.clock - this.winAt > 0.42) this.status = 'won'
      }
      return
    }
    const jam = this.free === 0 && !pending && !this.flight.length && !this.docked(this.head, true)
    if (jam) {
      if (this.lostAt < 0) {
        this.anger = this.lostAt = this.clock
        f.sound('bus_blocked_bonk')
        f.sound('cat_angry_hiss')
      }
      if (this.clock - this.lostAt > 0.76) this.status = 'lost'
    } else this.lostAt = -1
    const danger = jam ? 1 : this.free <= 1 && !this.docked(this.head, true) ? 0.72 : 0
    if (danger !== this.danger) {
      if (danger > this.danger && this.warning < 0) {
        this.warning = this.clock
        f.pop(360, dockY + 96, this.ctx.copy.crisisShouts[jam ? 2 : 0], '#ffce61')
      }
      f.danger(danger)
      this.danger = danger
    }
  }
  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    let budget = Math.min(30, dt)
    while (budget > 1e-8 && this.status === 'playing') {
      const step = Math.min(budget, 1 / 60)
      this.updateOnce(step)
      budget -= step
    }
  }
  private nextTow() {
    if (!this.free) return
    const last = this.rides[this.lastBlocked]
    if (last && this.visible(last) && this.blocker(last)) return last
    let best: Ride | undefined
    for (const r of this.rides)
      if (this.visible(r) && this.blocker(r)) {
        if (
          !best ||
          (r.car.color === this.head && best.car.color !== this.head) ||
          (r.car.color === best.car.color && r.seats > best.seats)
        )
          best = r
      }
    return best
  }
  private reorder(limit: number, commit: boolean) {
    const seats = [0, 0, 0, 0, 0, 0]
    for (const id of this.slots)
      if (id >= 0) {
        const r = this.rides[id]
        seats[r.car.color] += r.seats
      }
    const n = Math.min(this.cursor + limit, this.queue.length)
    const priority: number[] = [],
      reserve: number[] = []
    let changed = false
    for (let i = this.cursor; i < n; i++) {
      const color = this.queue[i]
      if (seats[color] > 0) {
        if (reserve.length) changed = true
        seats[color]--
        priority.push(color)
      } else reserve.push(color)
    }
    if (changed && commit) {
      this.queue.splice(this.cursor, n - this.cursor, ...priority, ...reserve)
      this.blasted = this.clock
      this.ctx.fx.hit(360, 285, 2, '#7deeff')
    }
    return changed
  }
  suggestPowerUp(): PowerAdvice | null {
    if (this.status !== 'playing' || this.done || this.cursor === this.queue.length) return null
    const hints = this.ctx.copy.assist
    // Do not advertise a rescue while the head is already boarding or
    // its car is crossing the lot. Never leak the paint of a mystery car.
    if (this.docked(this.head, true)) return null
    if (this.free === 1 && this.canUse('break')) return { slot: 'break', badge: hints.bay }
    if (this.free <= 1) {
      if (this.canUse('magnet')) return { slot: 'magnet', badge: hints.unstick }
      if (this.canUse('break')) return { slot: 'break', badge: hints.bay }
    }
    if (!this.free) return null
    const stuck = this.rides[this.lastBlocked]
    if (stuck && this.visible(stuck) && this.blocker(stuck) && this.nextTow() === stuck)
      return { slot: 'smash', badge: hints.tow }
    return null
  }
  nearMissMeta(): NearMiss {
    // The result sentence refers to dispatched cars, while in-play
    // progress counts boarded passengers. Include the garage reserves.
    const left = this.rides.reduce((n, r) => n + Number(r.phase === 'lot'), 0)
    return {
      left,
      pct: Math.floor((100 * (this.rides.length - left)) / this.rides.length),
      reason: this.ctx.copy.fail.blocked,
    }
  }
  canUse(p: Power) {
    if (this.status !== 'playing' || this.done || this.cursor === this.queue.length) return false
    if (p === 'break') return this.capacity < 7
    if (p === 'magnet') return this.reorder(20, false)
    return !!this.nextTow()
  }
  use(p: Power) {
    if (!this.canUse(p)) return false
    if (p === 'break') {
      this.slots.push(-1)
      this.lift = this.clock
      this.ctx.fx.hit(bayX[this.capacity - 1], dockY, 2, '#ffe362')
      return true
    }
    if (p === 'magnet') return this.reorder(20, true)
    return this.dispatch(this.nextTow()!, true)
  }
  revive() {
    if (this.status !== 'lost') return false
    // Occupied seats and each color's count are conserved. Only the service
    // order changes, so no jump can be replayed or a parked car lost.
    if (!this.reorder(this.queue.length, true)) return false
    this.status = 'playing'
    this.lostAt = -1
    this.danger = 0
    this.ctx.fx.danger(0)
    return true
  }
  save(): Checkpoint {
    const left = this.rides.map((r) => r.seats)
    return {
      key: this.city.key,
      v: 1,
      queue: this.queue.slice(),
      cursor: this.cursor,
      slots: this.slots.map((id) => (id >= 0 && left[id] > 0 ? id : -1)),
      left,
      order: this.rides.map((r) => r.order),
    }
  }
  private restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const o = raw as Checkpoint,
      n = this.rides.length
    const ints = (a: unknown[], len: number, lo: number, hi: number) =>
      Array.isArray(a) &&
      a.length === len &&
      a.every((x) => Number.isInteger(x) && Number(x) >= lo && Number(x) <= hi)
    if (
      o.v !== 1 ||
      o.key !== this.city.key ||
      !Number.isInteger(o.cursor) ||
      o.cursor < 0 ||
      o.cursor > this.queue.length ||
      !ints(o.queue, this.queue.length, 0, this.city.colors - 1) ||
      !ints(o.left, n, 0, 24) ||
      !ints(o.order, n, 0, n) ||
      !Array.isArray(o.slots) ||
      o.slots.length < 5 ||
      o.slots.length > 7 ||
      !ints(o.slots, o.slots.length, -1, n - 1)
    )
      return
    const used = o.slots.filter((id) => id >= 0)
    const dispatched = o.order.filter((v) => v > 0)
    if (
      new Set(used).size !== used.length ||
      new Set(dispatched).size !== dispatched.length ||
      dispatched.some((v) => v > dispatched.length)
    )
      return
    const expected = [0, 0, 0, 0, 0, 0],
      served = expected.slice()
    for (const r of this.rides) {
      const { id, color, seats } = r.car,
        free = o.left[id],
        ord = o.order[id],
        onDeck = used.includes(id)
      if (free > seats || (ord === 0 && (onDeck || free !== seats)) || (ord > 0 && Boolean(free) !== onDeck))
        return
      const stack = this.city.tiles[r.car.tile].stack
      if (
        ord &&
        r.car.depth &&
        (o.order[stack[r.car.depth - 1]] === 0 || o.order[stack[r.car.depth - 1]] >= ord)
      )
        return
      expected[color] += free
      served[color] += seats - free
    }
    o.queue.forEach((c, i) => {
      ;(i >= o.cursor ? expected : served)[c]--
    })
    if (expected.some((x) => x !== 0) || served.some((x) => x !== 0)) return
    this.ctx.restored = true
    this.slots = o.slots.slice()
    this.queue.splice(0, this.queue.length, ...o.queue)
    this.cursor = o.cursor
    this.flow.x = o.cursor
    this.launched = dispatched.length
    for (const r of this.rides) {
      const id = r.car.id
      r.seats = o.left[id]
      r.slot = this.slots.indexOf(id)
      r.order = o.order[id]
      r.phase = !r.order ? 'lot' : r.slot < 0 ? 'gone' : 'docked'
    }
    while (
      this.orderPos < this.city.order.length &&
      this.rides[this.city.order[this.orderPos]].phase !== 'lot'
    )
      this.orderPos++
  }
  pilot() {
    if (this.status !== 'playing' || this.done || !this.free || this.clock < this.nextTap) return
    const r = this.rides[this.city.order[this.orderPos]]
    if (!r || !this.available(r)) return
    this.down(r.pad)
    this.up(r.pad)
    const pace = this.city.cars.length <= 10 ? 1.09 : 0.4
    this.nextTap = this.clock + pace * [0.5, 0.88, 1.29, 0.82, 1.12][this.orderPos % 5]
  }
}

export function create(ctx: Context) {
  return new Bus(ctx)
}

const layoutFor = retryLayout(generate)
