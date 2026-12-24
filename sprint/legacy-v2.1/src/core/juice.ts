import { CameraTraumaShaker } from './spring'
import { rng } from './config'
import type { FX, Point, Canvas, Quality } from './types'
import { disc, image, ink, line, star, text, viralText } from '../paint'
const { sin, cos, PI, max, min } = Math
export const levels = {
  1: { shake: 0, stop: 0, count: 3, duration: 0.16, scale: 38, life: 0.3 },
  2: { shake: 0.24, stop: 0.028, count: 12, duration: 0.295, scale: 101, life: 0.48 },
  3: { shake: 0.69, stop: 0.058, count: 28, duration: 0.39, scale: 189, life: 0.73 },
} as const
export function powerPulse(progress: number) {
  return progress >= 0.72 && progress <= 0.85
}
export class ZeroConfirmInputBus {
  private buffered?: { p: Point; at: number; end?: Point }
  down(p: Point, at: number, apply?: (p: Point) => void) {
    if (apply) {
      this.buffered = undefined
      apply(p)
    } else this.buffered = { p: { ...p }, at }
  }
  release(p: Point) {
    if (this.buffered) this.buffered.end = { ...p }
  }
  flush(now: number, apply: (p: Point) => void, end: (p: Point) => void) {
    const event = this.buffered
    this.clear()
    if (!event || now - event.at > 120 || now - event.at < 0) return false
    apply(event.p)
    if (event.end) end(event.end)
    return true
  }
  clear() {
    this.buffered = undefined
  }
}
type Particle = {
  x: number
  y: number
  v: number
  u: number
  drift: number
  size: number
  age: number
  life: number
  tint: string
  shape: number
}
type Impact = { x: number; y: number; age: number; level: 1 | 2 | 3; paint: string }
type Pop = { x: number; y: number; caption: string; age: number; color: string }
export class JuiceController implements FX {
  private shake = new CameraTraumaShaker()
  private atoms: Particle[] = []
  private circles: Impact[] = []
  private labels: Pop[] = []
  private random = rng(80078)
  private accumulated = 0
  private lastHit = -1
  private lastStop = -1
  private lastBuzz = -1
  private silentAt = -1
  private flash = 0
  private impulse = 0
  dangerLevel = 0
  stop = 0
  get offset() {
    return this.shake.outOffset
  }
  get pending() {
    return this.labels.length + this.atoms.length + this.circles.length
  }
  constructor(
    readonly sink: {
      sound: (id: string, combo?: number) => void
      buzz: (tier: 1 | 2 | 3) => void
      danger: (n: number) => void
      reduce: () => boolean
      quality: () => Quality
      silent: () => boolean
    },
  ) {}
  sound(name: string, combo = 0) {
    this.sink.sound(name, combo)
    if (this.sink.silent() && this.accumulated - this.silentAt > 0.41 && combo >= 2) {
      this.silentAt = this.accumulated
      this.pop(569, 268, '×' + combo, '#ffe02b')
    }
  }
  danger(value: number) {
    this.dangerLevel = min(1, max(0, value))
    this.sink.danger(this.dangerLevel)
  }
  hit(x: number, y: number, tier: 1 | 2 | 3, paint = '#ffdc1e') {
    const cfg = levels[tier],
      reduce = this.sink.reduce(),
      low = this.sink.quality() === 'low',
      r = this.random
    const now = this.accumulated
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (now - this.lastHit < 0.032 && tier === 1) return
    this.lastHit = now
    if (!reduce && tier !== 1 && now - this.lastStop > (tier === 3 ? 0.11 : 0.16)) {
      this.shake.add(cfg.shake, (360 - x) / 360, (640 - y) / 640)
      this.lastStop = now
      this.stop = max(this.stop, cfg.stop)
      if (tier === 3) {
        this.flash = 0.12
        this.impulse = 0.29
      }
    }
    if (now - this.lastBuzz > [0, 0.24, 0.135, 0.105][tier]) {
      this.lastBuzz = now
      this.sink.buzz(tier)
    }
    const count = Math.ceil(cfg.count * (reduce ? 0.23 : low ? 0.56 : 1))
    if (this.circles.length > 9) this.circles.shift()
    this.circles.push({ x, y, level: tier, paint, age: 0 })
    for (let i = 0; i < count; i++) {
      const a = (2 * PI * (i + r() * 0.93)) / count,
        vel = (r() * 0.92 + 0.45) * tier * (reduce ? 74 : 294)
      if (this.atoms.length >= (low ? 54 : 140)) this.atoms.shift()
      this.atoms.push({
        x,
        y,
        v: cos(a) * vel,
        u: sin(a) * vel - vel * 0.39,
        age: 0,
        life: cfg.life * (0.66 + r() * 0.56),
        drift: r() * 10 - 5,
        shape: Math.floor(r() * 5),
        size: (3 + 7 * r()) * tier * 0.78,
        tint: i % 4 === 0 ? '#fffdf4' : i % 3 === 0 ? '#ffec4a' : paint,
      })
    }
  }
  pop(x: number, y: number, caption: string | number, color = '#ffd021', anchor = 360) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !caption) return
    const s = String(caption)
    const han = /[\u3400-\u9fff]/.test(s)
    if (han) this.labels = this.labels.filter((p) => !/[\u3400-\u9fff]/.test(p.caption))
    if (this.labels.length >= 5) this.labels.shift()
    this.labels.push({
      x: anchor - 360 + max(han ? 169 : 66, min(han ? 551 : 654, x - anchor + 360)),
      y: max(216, min(1023, y)),
      age: 0,
      color,
      caption: s,
    })
  }
  reset() {
    this.labels.length = this.circles.length = this.atoms.length = 0
    this.flash = this.stop = this.impulse = 0
    this.shake.trauma = 0
    this.shake.update(0)
    this.danger(0)
  }
  tick(dt: number) {
    this.accumulated += dt
    this.flash = max(0, this.flash - dt)
    this.impulse = max(0, this.impulse - dt)
    this.shake.update(dt, 16, 0.027, 3.2)
    for (let i = this.atoms.length - 1; i >= 0; i--) {
      const a = this.atoms[i]
      a.age += dt
      if (a.age >= a.life) {
        this.atoms.splice(i, 1)
        continue
      }
      a.x += a.v * dt
      a.y += a.u * dt
      a.u += 987 * dt
      a.v *= 1 - 0.92 * dt
    }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const p = this.labels[i]
      if ((p.age += dt) > 0.825) this.labels.splice(i, 1)
    }
    for (let i = this.circles.length - 1; i >= 0; i--) {
      const p = this.circles[i]
      if ((p.age += dt) >= levels[p.level].duration) this.circles.splice(i, 1)
    }
    const held = min(this.stop, dt)
    this.stop -= held
    return dt - held
  }
  draw(c: Canvas, wholeWidth = 720, wholeHeight = 1280) {
    const reduce = this.sink.reduce()
    if (!reduce && this.dangerLevel > 0.62) {
      const glow = c.createLinearGradient(0, 0, 720, 0)
      glow.addColorStop(0, '#ef0e2d')
      glow.addColorStop(0.105, '#f80d2400')
      glow.addColorStop(0.895, '#f80d2400')
      glow.addColorStop(1, '#ef0e2d')
      c.globalAlpha = (0.32 + 0.173 * sin(this.accumulated * 12)) * this.dangerLevel
      c.fillStyle = glow
      c.fillRect(0, 640 - wholeHeight * 0.5, 720, wholeHeight)
      c.globalAlpha = 1
    }
    if (this.flash > 0 && !reduce) {
      c.globalAlpha = this.flash * 1.18
      c.fillStyle = '#fffed9'
      c.fillRect(360 - wholeWidth / 2, 640 - wholeHeight / 2, wholeWidth, wholeHeight)
      c.globalAlpha = 1
    }
    if (this.impulse > 0 && !reduce) {
      for (let i = 0; i < 24; i++) {
        const a = (PI * i) / 12 + sin(i * 356) * 0.057,
          x = sin(a) * 516,
          y = cos(a) * 846
        const step = 0.73 + 0.044 * sin(i * 21) + 0.52 * (0.29 - this.impulse)
        c.globalAlpha = this.impulse * 1.78
        line(c, 360 + x, 640 + y, 360 + x * step, 640 + y * step, '#fffdeb', 3 + (i % 3) * 2)
      }
      c.globalAlpha = 1
    }
    for (const m of this.circles) {
      const cfg = levels[m.level],
        s = m.age / cfg.duration,
        size = cfg.scale * (0.43 + 1.59 * sqrt01(s))
      c.save()
      c.globalAlpha = 1 - s
      if (m.level > 1 && !reduce) {
        image(c, 'vfx_ring_shockwave', m.x, m.y, size * 1.66, undefined, s * 1.3, 0.81)
        c.beginPath()
        c.arc(m.x, m.y, size * 0.62, 0, PI * 2)
        c.lineWidth = 1 + (1 - s) * 7
        c.strokeStyle = m.paint
        c.stroke()
      }
      image(
        c,
        m.level === 1 ? 'vfx_star_4pt_sharp' : 'vfx_flare_core_glow',
        m.x,
        m.y,
        size * (1.58 - s),
        undefined,
        s * 0.61,
        0.91,
      )
      c.restore()
    }
    for (const a of this.atoms) {
      const t = a.age / a.life,
        size = a.size * (1 - t * 0.66)
      c.globalAlpha = min(1, (1 - t) * 2.72)
      if (a.shape === 0) star(c, a.x, a.y, size * 1.67, a.tint, 4, a.drift * t)
      else if (a.shape === 1) disc(c, a.x, a.y, size * 0.61, a.tint)
      else if (a.shape === 2) image(c, 'vfx_star_4pt_sharp', a.x, a.y, size * 3.4, undefined, t * 3)
      else
        line(
          c,
          a.x,
          a.y,
          a.x + size * cos(t * 14 + a.drift),
          a.y - size * sin(t * 14 + a.drift),
          a.tint,
          size * 0.46,
        )
    }
    c.globalAlpha = 1
    for (const p of this.labels) {
      const age = p.age,
        life = age / 0.825
      const scale = reduce
        ? 1
        : 0.88 + 0.33 * sin(min(0.28, age) * 11.2) + 0.12 * cos(22 * age) * Math.exp(-age * 5)
      const large = /[\u3400-\u9fff]/.test(p.caption)
      c.save()
      c.globalAlpha = min(1, (1 - life) * 3.45)
      c.translate(p.x, p.y - 36 - (reduce ? 29 : 121) * life)
      c.rotate(-0.091 * (reduce ? 0 : 1))
      c.scale(scale, scale)
      if (large) viralText(c, p.caption, 0, 0, 49, '#fffffa', p.color, 320)
      else text(c, p.caption, 0, 0, 62, p.color, ink, 6, 226)
      c.restore()
    }
  }
}
function sqrt01(t: number) {
  return Math.sqrt(max(t, 0))
}
