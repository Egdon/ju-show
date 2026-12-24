import type { Point } from '../../core/types'
import type { City, Tile } from './level'

export const garage = { x: 40, y: 592, w: 640, h: 436 }
export const curb = 386,
  dockY = 473
export const bayX = [156, 258, 360, 462, 564, 660, 60]
export const dockAngle = -0.29
export const driveTime = 0.208,
  jumpTime = 0.178,
  exitTime = 0.335
export const PI = Math.PI
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
export const out = (t: number) => 1 - (1 - clamp(t)) ** 3
export const turnAngle = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export interface Pad {
  x: number
  y: number
  w: number
  h: number
  angle: number
  width: number
  length: number
}
export function pad(city: City, t: Tile): Pad {
  const sx = garage.w / city.width,
    sy = garage.h / city.height
  const w = sx * t.w,
    h = sy * t.h
  return {
    x: garage.x + sx * (t.x + t.w / 2),
    y: garage.y + sy * (t.y + t.h / 2),
    w,
    h,
    angle: Math.atan2(t.dx, t.dy),
    width: Math.min((t.dx ? h : w) * 0.87, (t.dx ? w : h) * 0.61),
    length: (t.dx ? w : h) * 0.93,
  }
}

// Parametrized heart parking promenade, sampled by arclength. Entrance and
// exit tips do not overlap even at full occupancy.
const controls = [
  [318, 341, 189, 299, 69, 279, 78, 207],
  [78, 207, 94, 131, 254, 137, 360, 207],
  [360, 207, 466, 137, 626, 131, 642, 207],
  [642, 207, 651, 279, 531, 299, 402, 341],
]
let distance = 0
const line: Array<Point & { s: number }> = []
for (const [i, c] of controls.entries())
  for (let n = i ? 1 : 0; n <= 40; n++) {
    const t = n / 40,
      a = 1 - t
    const f = (j: number) =>
      c[j] * a ** 3 + 3 * t * c[j + 2] * a * a + 3 * t * t * a * c[j + 4] + t ** 3 * c[j + 6]
    const x = f(0),
      y = f(1),
      old = line[line.length - 1]
    if (old) distance += Math.hypot(x - old.x, y - old.y)
    line.push({ x, y, s: distance })
  }
export const trackLength = distance
export interface Seat extends Point {
  heading: number
  size: number
}
export function onTrack(meters: number, lateral: number, to: Seat) {
  const s = clamp(meters, 0, trackLength)
  let lo = 1,
    hi = line.length - 1
  while (hi > lo) {
    const mid = (hi + lo) >> 1
    if (line[mid].s < s) lo = mid + 1
    else hi = mid
  }
  const p = line[lo - 1],
    q = line[lo],
    len = q.s - p.s
  const u = (s - p.s) / len
  const nx = (q.x - p.x) / len,
    ny = (q.y - p.y) / len
  to.x = mix(p.x, q.x, u) - ny * lateral
  to.y = mix(p.y, q.y, u) + nx * lateral
  to.heading = Math.atan2(-nx, -ny)
  return to
}

export function queueLayout(count: number) {
  const lanes = clamp(Math.round(Math.sqrt((78 * count) / trackLength)), 2, 5)
  const step = trackLength / Math.ceil(count / lanes)
  const gap = Math.min(78 / lanes, 0.99 * step)
  return { lanes, step, gap }
}

export class CrowdLayout {
  readonly lanes: number
  readonly step: number
  readonly gap: number
  constructor(count: number) {
    const layout = queueLayout(count)
    this.lanes = layout.lanes
    this.step = layout.step
    this.gap = layout.gap
  }
  // Always move the same lane ahead. A one-cat movement advances the entire
  // queue by a fraction of a row, so there is no sideways popping.
  place(to: Seat, id: number, progress: number, time: number) {
    const lane = id % this.lanes
    const offset = (lane - (this.lanes - 1) * 0.5) * this.gap
    const u = (id - progress + 0.63) / this.lanes
    const along = u * this.step + this.gap * (0.052 * Math.sin(id * 2.7 + time * 5.3))
    onTrack(along, offset, to)
    to.size = this.gap * 1.14
    return to
  }
}

export function slotPoint(slot: number): Point {
  return { x: bayX[slot], y: dockY }
}
