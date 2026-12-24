import type { Point } from './types'
import { Spring } from './spring'
const { abs, min, max, PI, round } = Math
const tau = 2 * PI
// The home character behaves like a turntable. A swipe owns its pointer until
// release so a finger that passes over Play or the gift never triggers it.
export class Turntable {
  private origin?: Point
  private target = 0
  private offset = 0
  private vertical = 0
  private distance = 320
  private yaw = new Spring()
  private pitch = new Spring()
  private previous = 0
  private sampleAt = 0
  private velocity = 0
  moved = false
  get angle() {
    return this.yaw.x
  }
  get nod() {
    return this.pitch.x
  }
  get active() {
    return !!this.origin
  }
  down(pt: Point, now: number, width: number) {
    this.origin = { x: pt.x, y: pt.y }
    this.moved = false
    this.target = this.offset = this.yaw.x
    this.vertical = this.pitch.x
    this.distance = Math.max(240, width * 0.95)
    this.sampleAt = now
    this.previous = pt.x
    this.velocity = 0
  }
  move(pt: Point, now: number) {
    const from = this.origin
    if (!from || !Number.isFinite(pt.x + pt.y)) return false
    const dx = pt.x - from.x,
      dy = pt.y - from.y
    if (!this.moved && abs(dx) + abs(dy) < 12) return false
    const first = !this.moved
    this.moved = true
    const time = max(0.016, now - this.sampleAt)
    if (pt.x !== this.previous) {
      const speed = ((pt.x - this.previous) * tau) / this.distance / time
      this.velocity = max(-7, min(7, 0.47 * this.velocity + 0.53 * speed))
      this.sampleAt = now
      this.previous = pt.x
    }
    this.target = this.offset + (dx * tau) / this.distance
    this.vertical = max(-0.41, min(0.39, dy * 0.0031))
    return first
  }
  up(now: number, reduce = false) {
    if (!this.origin) return false
    this.origin = undefined
    const flick = now - this.sampleAt < 0.134 ? this.velocity : 0
    this.target = round((this.yaw.x + (reduce ? 0 : flick * 0.16)) / tau) * tau
    this.vertical = 0
    if (!reduce && this.moved) this.yaw.kick(flick * 0.46)
    if (reduce) {
      this.yaw.reset(this.target)
      this.pitch.reset(0)
    }
    return this.moved
  }
  cancel() {
    this.origin = undefined
    this.moved = false
    this.target = round(this.yaw.x / tau) * tau
    this.vertical = 0
  }
  step(dt: number, reduce = false) {
    if (reduce) {
      this.yaw.reset(this.target)
      this.pitch.reset(this.vertical)
      return
    }
    const chase = this.active ? 'uiBtnPress' : 'camFollow'
    this.yaw.step(this.target, dt, chase)
    this.pitch.step(this.vertical, dt, 'camFollow')
    if (!this.active && abs(this.yaw.x - this.target) < 0.002 && abs(this.yaw.v) < 0.025) {
      this.yaw.reset(0)
      this.target = 0
    }
  }
}
export function lobbyLayout(width: number) {
  const wide = width >= 1384
  return {
    wide,
    shift: wide ? min(450, width * 0.233) : 0,
    right: wide ? min(414, width * 0.237) : 0,
    zoom: wide ? min(1.61, width / 1088) : 1,
  }
}
