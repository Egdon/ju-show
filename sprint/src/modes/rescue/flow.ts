import { retryLayout, rng } from '../../core/config'
import type { Level, Quality } from '../../core/types'
import { BASE, CHUTE, COLS, COUNT, EDGE, STEP, TOP, pinY } from './grid'

const RIGHT = 720 - EDGE,
  CAP = 138
const LOWER = BASE + 32

export const shelf = (x: number) => 237 - (x - CHUTE) * 0.146
export const countFor = (quality: Quality, total: number) =>
  quality === 'low' ? 140 : quality === 'med' ? 220 : total
export type StonesSave = { size: number; reserve: number; tick: number; data: number[] }

// A two-dimensional Verlet solver, corresponding to the glass channel
// directly behind the front face of the cutaway room. The rocks are real
// colliding bodies. Count only rocks actually crossing the bottom grate.
// The rest pile has no velocity. A retry copies its settled positions,
// never aliases mutable particles, velocities or floor contacts.
export class StoneField {
  private static building: StoneField | undefined
  private static built = false
  private static readonly spec: Level = {
    mode: 'rescue',
    index: 0,
    stage: 0,
    seed: 0,
    channel: 'endless',
    difficulty: 0,
    seconds: 0,
    beat: 'standard',
  }
  private static readonly pile = retryLayout((spec: Level): { x: Float32Array; y: Float32Array } | undefined => {
    if (spec.index <= 0 || !StoneField.building) return undefined
    StoneField.built = true
    return StoneField.building.settle(spec.seed, spec.seconds)
  })
  static clearCache() {
    const s = StoneField.spec
    s.index = 0
    s.stage = 0
    s.seed = 0
    s.seconds = 0
    StoneField.pile(s)
  }
  readonly n: number
  readonly r: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly px: Float32Array
  readonly py: Float32Array
  readonly floor = new Float32Array(COLS)
  private readonly stride: number
  private readonly scale: number
  private readonly head: Int32Array
  private readonly next: Int32Array
  private readonly order: Int32Array
  live: number
  reserve = 0
  falling = 0
  private tick = 0
  private guide = 1
  constructor(
    count: number,
    seed: number,
    restY = pinY(0),
    readonly batches = 1,
  ) {
    this.n = this.live = count
    this.r = Math.sqrt(23100 / count)
    const r = this.r
    this.x = new Float32Array(count)
    this.y = new Float32Array(count)
    this.px = new Float32Array(count)
    this.py = new Float32Array(count)
    this.next = new Int32Array(count)
    this.scale = 1 / (2 * r)
    this.stride = 4 + Math.ceil(720 * this.scale)
    this.head = new Int32Array(this.stride * (4 + Math.ceil(1200 * this.scale)))
    this.order = new Int32Array([
      -this.stride - 1,
      -this.stride,
      -this.stride + 1,
      -1,
      0,
      1,
      this.stride - 1,
      this.stride,
      this.stride + 1,
    ])
    this.floor.fill(restY)
    const s = StoneField.spec
    s.index = count
    s.stage = this.batches
    s.seed = seed
    s.seconds = restY
    StoneField.building = this
    StoneField.built = false
    let cached: { x: Float32Array; y: Float32Array } | undefined
    try {
      cached = StoneField.pile(s)
    } finally {
      StoneField.building = undefined
    }
    if (!StoneField.built) {
      if (cached) {
        this.x.set(cached.x)
        this.y.set(cached.y)
        this.px.set(cached.x)
        this.py.set(cached.y)
      } else {
        this.settle(seed, restY)
      }
    }
    this.reserve = this.n * (this.batches - 1)
  }
  private settle(seed: number, restY: number) {
    const { n: count, r } = this
    const random = rng(seed + 419)
    let i = 0
    for (let row = 0; i < count; row++) {
      const y = restY - r - row * r * 1.784
      for (let x = EDGE + r + (row % 2) * r; x < RIGHT - r && i < count; x += r * 2.015) {
        if (i > count * 0.89 && y > CAP + 2 * r && random() < 0.25) continue
        if (x + r > CHUTE && y + r > shelf(x)) continue
        this.x[i] = Math.max(EDGE + r, Math.min(RIGHT - r, x + r * 0.33 * (random() - 0.5)))
        this.y[i] = Math.max(CAP + r, Math.min(restY - r, y + r * 0.37 * (random() - 0.5)))
        this.px[i] = this.x[i]
        this.py[i] = this.y[i]
        i++
      }
    }
    // Seat the irregular crest on the gate instead of freezing pieces in
    // mid-air when the player has not yet touched the room.
    for (let j = 0; j < 15; j++) this.step()
    this.px.set(this.x)
    this.py.set(this.y)
    this.tick = 0
    this.falling = 0
    return { x: this.x.slice(), y: this.y.slice() }
  }
  get total() {
    return this.n * this.batches
  }
  get drained() {
    return this.total - this.live - this.reserve
  }
  get target() {
    return Math.ceil(this.total * 0.85)
  }

  resetFloor(cells: number[], pins: number) {
    let port = LOWER
    for (let i = 0; i < 3; i++)
      if (pins & (1 << i)) {
        port = pinY(i)
        break
      }
    let depth = -1
    for (let c = 0; c < COLS; c++) {
      let floor = LOWER
      for (let q = c; q < COUNT; q += COLS)
        if (cells[q]) {
          floor = TOP + Math.floor(q / COLS) * STEP
          break
        }
      // The upper bar blocks only the hopper. The two visible lower rails
      // run all the way across: excavating a side path cannot bypass one.
      if (c < 3 || port >= TOP) floor = Math.min(floor, port)
      this.floor[c] = floor
      if (c < 3 && (floor > depth || (floor === depth && c === 1))) {
        this.guide = c
        depth = floor
      }
    }
  }

  step() {
    const { x, y, px, py, head, next, order, r, stride, scale, floor } = this
    const R = 2 * r,
      rr = R * R,
      open = floor[this.guide] >= TOP
    const targetX = EDGE + (this.guide + 0.5) * STEP
    const jiggle = this.tick++ % 24 < 12 ? 0.058 : -0.058
    let n = this.live
    for (let i = 0; i < n;) {
      const u = x[i],
        v = y[i]
      if (v > BASE + r) {
        // Feed the next load through the same chute. Reuse only a slot
        // that actually crossed the grate; no time-based discharge credit.
        if (this.reserve > 0) {
          this.reserve--
          x[i] = px[i] = EDGE + r + (((this.reserve * 17) % 23) / 22) * (CHUTE - EDGE - 2 * r)
          y[i] = CAP + r + (Math.floor(this.reserve / 23) % 3) * r * 1.6
          py[i] = y[i] - r * 0.52
          i++
          continue
        }
        this.live = --n
        x[i] = x[n]
        y[i] = y[n]
        px[i] = px[n]
        py[i] = py[n]
        continue
      }
      const chamber = v < TOP
      let ax = 0
      if (u >= CHUTE - r && v < shelf(u) + 4) ax = -0.43
      else if (chamber && open && v >= 314) {
        const near = floor[Math.min(2, Math.max(0, Math.floor((u - EDGE) / STEP)))]
        if (near <= TOP + r && floor[this.guide] > near)
          ax = Math.max(-0.43, Math.min(0.43, (targetX - u) * 0.008))
        else if (Math.abs(targetX - u) > STEP) ax = Math.sign(targetX - u) * 0.065
      }
      // Jostle particles near the throat, where static arches otherwise form.
      const tremor = open && v > 380 && v < 540 ? jiggle * ((i % 3) - 1) : 0
      const dx = (u - px[i]) * 0.963 + ax + tremor
      const dy = (v - py[i]) * 0.993 + 0.402
      px[i] = u
      py[i] = v
      x[i] = u + Math.max(-r * 0.8, Math.min(r * 0.8, dx))
      y[i] = v + Math.max(-r * 0.78, Math.min(r * 1.6, dy))
      i++
    }
    this.falling = 0
    for (let loop = 0; loop < 2; loop++) {
      head.fill(-1)
      // Each pair is resolved once per iteration. Flip traversal to avoid
      // direction-dependent pile drift. No temporary neighbours or vectors.
      for (let j = 0; j < n; j++) {
        const i = loop ? j : n - 1 - j
        let u = x[i],
          v = y[i]
        const slot = 1 + Math.floor(u * scale) + (Math.floor(v * scale) + 1) * stride
        for (let k = 0; k < 9; k++) {
          for (let q = head[slot + order[k]]; q >= 0; q = next[q]) {
            const dx = u - x[q],
              dy = v - y[q],
              l2 = dx * dx + dy * dy
            if (l2 >= rr) continue
            if (l2 < 0.001) {
              u += 0.45 * r
              x[q] -= 0.45 * r
              continue
            }
            const d = 0.5 * (R / Math.sqrt(l2) - 1),
              a = dx * d,
              b = dy * d
            u += a
            v += b
            x[q] -= a
            y[q] -= b
          }
        }
        x[i] = u
        y[i] = v
        next[i] = head[slot]
        head[slot] = i
      }
      // Resolve boundaries after all pairs in this iteration, including
      // corrections applied to particles that were visited earlier.
      for (let i = 0; i < n; i++) {
        let u = Math.max(EDGE + r, Math.min(RIGHT - r, x[i]))
        let v = Math.max(CAP + r, y[i])
        if (v < TOP + r && u + r > CHUTE) {
          const belowShelf = shelf(u) - r
          if (v > belowShelf) {
            if (py[i] > shelf(px[i]) + r || (px[i] <= CHUTE - r && v > belowShelf + r)) {
              u = CHUTE - r
            } else {
              v = belowShelf
              u = Math.max(EDGE + r, u - 0.35)
            }
          }
        }
        if (v > pinY(0) - r) {
          // Consecutive equal-height columns form one continuous free space.
          // Push against a vertical wall before resolving the floor contact.
          if (v > TOP - r) {
            const old = Math.max(0, Math.min(COLS - 1, Math.floor((px[i] - EDGE) / STEP)))
            const x0 = EDGE + old * STEP
            if (old > 0 && u < x0 + r && v > floor[old - 1] - r && floor[old - 1] < floor[old]) u = x0 + r
            if (old < COLS - 1 && u > x0 + STEP - r && v > floor[old + 1] - r && floor[old + 1] < floor[old])
              u = x0 + STEP - r
          }
          const c = Math.max(0, Math.min(COLS - 1, Math.floor((u - EDGE) / STEP)))
          const limit = floor[c] - r
          if (v > limit) {
            if (loop === 1 && v - py[i] > 2) py[i] = limit + Math.min(1.65, (v - py[i]) * 0.13)
            v = limit
          }
        }
        if (loop === 1 && v > pinY(0) && v - py[i] > 0.15 * r) this.falling++
        x[i] = u
        y[i] = v
      }
    }
  }

  save(): StonesSave {
    const out: number[] = []
    for (let i = 0; i < this.live; i++) out.push(this.x[i], this.y[i], this.px[i], this.py[i])
    return { size: this.n, reserve: this.reserve, tick: this.tick, data: out }
  }
  restore(s: StonesSave): boolean {
    if (
      !s ||
      !Number.isInteger(s.size) ||
      s.size < 1 ||
      s.size > 400 ||
      !Number.isSafeInteger(s.tick) ||
      s.tick < 0 ||
      !Array.isArray(s.data) ||
      s.data.length > 4 * s.size ||
      s.data.length % 4 ||
      !Number.isSafeInteger(s.reserve) ||
      s.reserve < 0 ||
      s.reserve > s.size * (this.batches - 1) ||
      (s.reserve > 0 && s.data.length !== 4 * s.size)
    )
      return false
    for (let i = 0; i < s.data.length; i++) {
      const v = s.data[i]
      if (!Number.isFinite(v) || v < (i % 2 ? CAP : EDGE) || v > (i % 2 ? LOWER : RIGHT)) return false
    }
    this.tick = s.tick
    if (s.size !== this.n) {
      // A different quality tier re-samples only the population. Preserve
      // discharged fraction and restart remaining stones from a safe pile.
      const live = s.data.length / 4
      const total = s.size * this.batches,
        left = live + s.reserve
      const completed = total - left >= Math.ceil(0.85 * total)
      const remaining = Math.round((left / total) * this.total)
      const next = completed
        ? Math.min(this.total - this.target, remaining)
        : Math.max(this.total - this.target + 1, remaining)
      this.live = Math.min(next, this.n)
      this.reserve = next - this.live
      return true
    }
    this.reserve = s.reserve
    this.live = s.data.length / 4
    for (let i = 0; i < this.live; i++) {
      this.x[i] = s.data[4 * i]
      this.y[i] = s.data[4 * i + 1]
      this.px[i] = s.data[4 * i + 2]
      this.py[i] = s.data[4 * i + 3]
    }
    return true
  }
}

export function clearStonePile() {
  StoneField.clearCache()
}
