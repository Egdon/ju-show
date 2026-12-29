import type { Guard } from './types'
import { CameraTraumaShaker } from './spring'
import { rng } from './config'
import { dict, number } from './copy'
import { INPUT_BUFFER_MS } from './input'
import type { FX, Point, Canvas, Quality, Power, PowerAdvice } from './types'
import { disc, image, ink, line, star, text, viralText, hanCount, transientLimit } from '../paint'
const { sin, cos, PI, max, min } = Math
declare const PRODUCTION_BUILD: boolean
function isProduction() {
  return typeof PRODUCTION_BUILD !== 'undefined' && Boolean(PRODUCTION_BUILD)
}
export const levels = {
  1: { shake: 0, stop: 0, count: 3, duration: 0.16, scale: 38, life: 0.3 },
  2: { shake: 0.24, stop: 0.028, count: 12, duration: 0.295, scale: 101, life: 0.48 },
  3: { shake: 0.69, stop: 0.058, count: 28, duration: 0.39, scale: 189, life: 0.73 },
} as const
export function powerPulse(
  progress: number,
  recommendation: PowerAdvice | null,
  slot: Power,
  actionable: boolean,
) {
  return actionable && recommendation?.slot === slot && progress >= 0 && progress < 1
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
    if (!event || now - event.at > INPUT_BUFFER_MS || now - event.at < 0) return false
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
type Pop = { x: number; y: number; caption: string; age: number; color: string; han: number; repeats: number }
const labelDuration = 0.825
export function visibilityAt(area: Guard | undefined, x: number, y: number, extra = 0) {
  if (!area) return 1
  const u = (x - area.x) / (area.rx + extra),
    v = (y - area.y) / (area.ry + extra)
  if (u * u + v * v <= 1) return 0.1
  if (
    area.halfW > 0 &&
    Math.abs(x - area.laneX) <= area.halfW + extra &&
    Math.abs(y - area.laneY) <= area.halfH + extra
  )
    return 0.1
  return 1
}
export class JuiceController implements FX {
  warning = false
  private shake = new CameraTraumaShaker()
  private atoms: Particle[] = []
  private circles: Impact[] = []
  private labels: Pop[] = []
  private waiting: Pop[] = []
  private liveCombo?: Pop
  private lastCombo = 0
  private lastComboAt = -Infinity
  private lastCritAt = -Infinity
  private critIndex = 0
  private random = rng(80078)
  private accumulated = 0
  private lastHit = -1
  private lastStop = -1
  private lastBuzz = -1
  private flash = 0
  private impulse = 0
  dangerLevel = 0
  stop = 0
  get offset() {
    return this.shake.outOffset
  }
  get pending() {
    return this.waiting.length + this.labels.length + this.atoms.length + this.circles.length
  }
  constructor(
    readonly sink: {
      sound: (id: string, combo?: number, pan?: number) => void
      buzz: (tier: 1 | 2 | 3) => void
      danger: (n: number) => void
      reduce: () => boolean
      quality: () => Quality
      silent: () => boolean
    },
  ) {}
  sound(name: string, combo = 0, pan = 0) {
    this.sink.sound(name, combo, pan)
  }
  // Modes supply actual streak sizes. Sound pitch steps, payouts and
  // incoming damage are not evidence of a combo or a critical strike.
  combo(count: number, x = 526, y = 346) {
    if (!Number.isSafeInteger(count) || count < 0) return
    const prev = count < this.lastCombo || this.accumulated - this.lastComboAt > 1.8 ? 0 : this.lastCombo
    if (!prev) this.liveCombo = undefined
    this.lastCombo = count
    this.lastComboAt = this.accumulated
    for (let i = dict.comboLadder.length - 1; i >= 0; i--) {
      const step = dict.comboLadder[i]
      if (count < step.min) continue
      if (prev >= step.min) return
      const caption = number(step.text, count)
      const tint = ['', '#ffe047', '#ffa81a', '#ff5c6c'][step.tier]
      const current = this.liveCombo
      // A streak is one live counter. Advance its text in place through
      // rising thresholds instead of announcing earlier milestones late.
      if (current) {
        const han = hanCount(caption)
        const others = this.labels.reduce((n, p) => n + (p === current ? 0 : p.han), 0)
        if (
          han <= transientLimit &&
          (this.waiting.includes(current) ||
            (this.labels.includes(current) && han + others <= transientLimit))
        ) {
          current.caption = caption
          current.han = han
          current.color = tint
          current.repeats = 1
          current.age = min(current.age, 0.25)
          return
        }
      }
      this.liveCombo = this.enqueue(x, y, caption, tint, 360)
      return
    }
  }
  crit(x: number, y: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || this.accumulated - this.lastCritAt < labelDuration)
      return
    this.lastCritAt = this.accumulated
    this.pop(x, y, dict.critPops[this.critIndex++ % dict.critPops.length], '#ff8c2e')
  }
  danger(value: number) {
    this.dangerLevel = min(1, max(0, value))
    this.sink.danger(this.dangerLevel)
  }
  freeze(seconds: number) {
    if (!this.sink.reduce()) this.stop = max(this.stop, seconds)
  }
  rush(flash = false) {
    if (this.sink.reduce()) return
    this.impulse = 0.29
    if (flash) this.flash = 0.12
  }
  hit(x: number, y: number, tier: 1 | 2 | 3, paint = '#ffcf24', stop?: number) {
    const cfg = levels[tier],
      reduce = this.sink.reduce(),
      low = this.sink.quality() === 'low',
      r = this.random
    const now = this.accumulated
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (now - this.lastHit < 0.032 && tier === 1) return
    this.lastHit = now
    if (stop !== undefined) this.freeze(stop)
    if (!reduce && tier !== 1 && now - this.lastStop > (tier === 3 ? 0.11 : 0.16)) {
      this.shake.add(cfg.shake, (360 - x) / 360, (640 - y) / 640)
      this.lastStop = now
      this.stop = max(this.stop, stop ?? cfg.stop)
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
        tint: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? '#ffe552' : paint,
      })
    }
  }
  pop(x: number, y: number, caption: string | number, color = '#ffcf24', anchor = 360) {
    this.enqueue(x, y, caption, color, anchor)
  }
  private enqueue(x: number, y: number, caption: string | number, color: string, anchor: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || caption === '') return
    const s = String(caption),
      han = hanCount(s)
    if (han > transientLimit) {
      const msg = 'Transient HUD Han overflow ' + han + '/' + transientLimit + ' ' + s
      if (!isProduction()) throw new RangeError(msg)
      console.warn(msg)
      return
    }
    const p: Pop = {
      x: anchor - 360 + max(han ? 209 : 66, min(han ? 511 : 654, x - anchor + 360)),
      y: max(han ? 305 : 216, min(1000, y)),
      age: 0,
      color,
      caption: s,
      han,
      repeats: 1,
    }
    if (!han) {
      // Fan overlapping numeric pops cleanly so score/damage digits never pile on identical pixels.
      const lift = this.sink.reduce() ? 29 : 121
      for (let attempt = 0; attempt < 6; attempt++) {
        const hit = this.labels.some((o) => {
          if (o.han) return false
          const oy = o.y - (lift * o.age) / labelDuration
          return Math.abs(o.x - p.x) < 76 && Math.abs(oy - p.y) < 42
        })
        if (!hit) break
        p.y = max(216, p.y - 44)
        p.x = max(72, min(648, p.x + (attempt % 2 ? 32 : -32)))
      }
      this.labels.push(p)
      return
    }
    // Several buses can fill together. Report the multiplicity on the
    // visible caption instead of replaying the same event seconds later.
    const match = (v: Pop) => v.caption === s
    const duplicate = this.waiting.find(match) ?? this.labels.find(match)
    if (duplicate) {
      if (!s.includes('×')) duplicate.repeats++
      if (!this.waiting.length) duplicate.age = min(duplicate.age, 0.32)
      return duplicate
    }
    this.waiting.push(p)
    this.schedule()
    return p
  }
  // A queued caption starts its lifetime when it can be read. Simultaneous
  // messages use separate lanes. Neither a new caption nor a score burst
  // can evict an earlier one before its animation finishes.
  private schedule() {
    if (!this.waiting.length) return
    const active = this.labels.filter((v) => v.han > 0)
    let used = active.reduce((sum, v) => sum + v.han, 0)
    while (this.waiting.length && active.length < 2) {
      const next = this.waiting[0]
      if (next.han + used > transientLimit) break
      const other = active[0]
      if (other && Math.abs(next.x - other.x) < 380) {
        const at = other.y - ((this.sink.reduce() ? 29 : 121) * other.age) / labelDuration
        if (Math.abs(next.y - at) < 132) next.y = at < 760 ? at + 134 : max(295, at - 134)
      }
      this.waiting.shift()
      used += next.han
      active.push(next)
      this.labels.push(next)
    }
  }
  reset() {
    this.waiting.length = this.labels.length = this.circles.length = this.atoms.length = 0
    this.liveCombo = undefined
    this.lastCombo = this.critIndex = 0
    this.lastComboAt = this.lastCritAt = -Infinity
    this.flash = this.stop = this.impulse = 0
    this.shake.trauma = 0
    this.shake.update(0)
    this.warning = false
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
    const pace = 1 + min(2, this.waiting.length) * 0.35
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const p = this.labels[i]
      if (this.warning) continue
      if ((p.age += p.han ? dt * pace : dt) >= labelDuration) this.labels.splice(i, 1)
    }
    if (!this.warning) this.schedule()
    for (let i = this.circles.length - 1; i >= 0; i--) {
      const p = this.circles[i]
      if ((p.age += dt) >= levels[p.level].duration) this.circles.splice(i, 1)
    }
    const held = min(this.stop, dt)
    this.stop -= held
    return dt - held
  }
  draw(c: Canvas, wholeWidth = 720, wholeHeight = 1280, guard?: Guard) {
    const reduce = this.sink.reduce()
    if (!reduce && this.dangerLevel > 0.62) {
      const glow = c.createLinearGradient(0, 0, 720, 0)
      glow.addColorStop(0, '#f43f5e')
      glow.addColorStop(0.105, '#f43f5e00')
      glow.addColorStop(0.895, '#f43f5e00')
      glow.addColorStop(1, '#f43f5e')
      c.globalAlpha = (0.3 + 0.16 * sin(this.accumulated * 12)) * this.dangerLevel
      c.fillStyle = glow
      c.fillRect(0, 640 - wholeHeight * 0.5, 720, wholeHeight)
      c.globalAlpha = 1
    }
    if (!this.warning && this.flash > 0 && !reduce) {
      c.globalAlpha = this.flash * 1.15
      c.fillStyle = '#fffef2'
      c.fillRect(360 - wholeWidth / 2, 640 - wholeHeight / 2, wholeWidth, wholeHeight)
      c.globalAlpha = 1
    }
    if (!this.warning && this.impulse > 0 && !reduce) {
      for (let i = 0; i < 24; i++) {
        const a = (PI * i) / 12 + sin(i * 356) * 0.057,
          x = sin(a) * 516,
          y = cos(a) * 846
        const step = 0.73 + 0.044 * sin(i * 21) + 0.52 * (0.29 - this.impulse)
        c.globalAlpha = this.impulse * 1.72
        line(c, 360 + x, 640 + y, 360 + x * step, 640 + y * step, '#ffffff', 3 + (i % 3) * 1.8)
      }
      c.globalAlpha = 1
    }
    if (!this.warning)
      for (const m of this.circles) {
        const cfg = levels[m.level],
          s = m.age / cfg.duration,
          size = cfg.scale * (0.43 + 1.59 * sqrt01(s))
        c.save()
        c.globalAlpha = (1 - s) * visibilityAt(guard, m.x, m.y, size * 0.66)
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
      c.globalAlpha = min(1, (1 - t) * 2.72) * visibilityAt(guard, a.x, a.y, size)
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
    if (!this.warning)
      for (const p of this.labels) {
        const age = p.age,
          life = age / labelDuration
        const scale = reduce
          ? 1
          : 0.9 + 0.28 * sin(min(0.26, age) * 11.8) + 0.1 * cos(20 * age) * Math.exp(-age * 5.2)
        const large = p.han > 0
        c.save()
        c.globalAlpha = min(1, (1 - life) * 3.45)
        c.translate(p.x, p.y - 36 - (reduce ? 29 : 121) * life)
        c.rotate(-0.04 * (reduce ? 0 : 1))
        c.scale(scale, scale)
        if (large)
          viralText(
            c,
            p.repeats > 1 && !p.caption.includes('×') ? p.caption + ' ×' + p.repeats : p.caption,
            0,
            0,
            46,
            '#ffffff',
            p.color,
            305,
            ink,
          )
        else text(c, p.caption, 0, 0, 56, p.color, ink, 5, 226)
        c.restore()
      }
  }
}
function sqrt01(t: number) {
  return Math.sqrt(max(t, 0))
}
