import type { Canvas } from '../../core/types'
import { seasonFor } from '../../core/config'
import { guardianSpot, marketGrade } from './market'
import { disc, image, line, star, text, font, rect } from '../../paint'
import type { Tower } from './index'
import { bit, canEat, foe, rank, powerText, type Room, type MapSpec } from './levels'

const { cos, sin, PI } = Math
const tau = 2 * PI
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ink = '#120d29',
  blue = '#00e5ff',
  red = '#ff4760',
  gold = '#ffe140',
  mint = '#68ffba',
  violet = '#ed81ff'
type Paint = string | CanvasGradient

function oval(c: Canvas, x: number, y: number, w: number, h: number, fill: Paint, stroke?: string, lw = 1) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  c.beginPath()
  c.arc(0, 0, 1, 0, tau)
  c.restore()
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = lw
    c.stroke()
  }
}
function halo(c: Canvas, x: number, y: number, r: number, color: string, alpha: number) {
  if (r < 1 || alpha <= 0) return
  c.save()
  c.globalAlpha *= clamp(alpha)
  const band = c.createRadialGradient(x, y, 0, x, y, r)
  band.addColorStop(0, color)
  band.addColorStop(1, color + '00')
  disc(c, x, y, r, band)
  c.restore()
}
function polygon(c: Canvas, p: number[], fill: Paint, edge?: string, w = 2) {
  c.beginPath()
  c.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  c.closePath()
  c.fillStyle = fill
  c.fill()
  if (edge) {
    c.lineJoin = 'round'
    c.strokeStyle = edge
    c.lineWidth = w
    c.stroke()
  }
}
const WIDTH_CACHE_MAX = 256
const widthCache = new WeakMap<Canvas, Map<string, number>>()
function measureWidth(c: Canvas, face: string, v: string) {
  let cache = widthCache.get(c)
  if (!cache) {
    cache = new Map()
    widthCache.set(c, cache)
  }
  const key = face + '\n' + v
  let w = cache.get(key)
  if (w === undefined) {
    c.font = face
    w = Math.max(1, c.measureText(v).width)
    if (cache.size >= WIDTH_CACHE_MAX) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(key, w)
  }
  return w
}
// Use the actual font metrics. Very long values shrink proportionally,
// so the last digit always stays inside the dark backing.
function number(
  c: Canvas,
  value: string | number,
  x: number,
  y: number,
  size: number,
  width: number,
  color: string,
  important = false,
) {
  const v = String(value),
    padding = Math.max(7, size * 0.19)
  const room = Math.max(16, width - padding * 2 - 4)
  c.save()
  const raw = measureWidth(c, font(size), v)
  const factor = Math.min(1, room / raw)
  const actual = Math.max(10, Math.floor(size * factor))
  const w = Math.min(width, Math.max(raw * factor + 2 * padding, actual * 1.13))
  const h = actual * 1.04 + 3
  const r = Math.min(h * 0.32, 14)
  const edge = color === red ? '#b62449' : color === blue ? '#14cbe3' : color === gold ? '#de9020' : '#9e56d7'
  const left = x - w / 2,
    top = y - h / 2
  rect(c, left, top + 3, w, h, r, '#050719', ink, 3)
  rect(c, left, top, w, h, r, '#100c25', edge, important ? 3 : 2)
  if (important) {
    line(c, left + w * 0.24, top + 1, left + w * 0.76, top + 1, color, 2.7)
    for (const sign of [-1, 1]) {
      const flank = x + w * 0.5 * sign
      polygon(c, [flank, y - 6, flank + 7 * sign, y, flank, y + 6], color, ink, 1.4)
    }
  }
  text(c, v, x, y, actual, color, '#170a21', Math.max(1.2, actual * 0.03), room)
  c.restore()
}
export function powerPlacement(map: MapSpec, r: Room) {
  const single = map.towers === 1,
    dense = map.towers === 3,
    boss = r.type === 'boss'
  const size = single ? (boss ? 58 : 49) : dense ? (boss ? 37 : 34) : boss ? 44 : 39
  const y = boss
    ? Math.max(117 + size * 0.52, r.y - r.size * 1.24)
    : Math.max(145, r.y - r.size * (single ? 1.16 : 1.035))
  // In a full top row, keep outer labels slightly inboard of the seasonal lantern.
  const edge = !boss && r.floor === map.levels - 1 && map.rooms.length % map.towers === 0
  const x = r.x + (edge ? (r.x < 220 ? 24 : r.x > 500 ? -24 : 0) : 0)
  const width = r.width * (single ? 0.79 : dense ? 0.8 : 0.84)
  return { x, size, y, width }
}
const label = (r: Room) =>
  (r.type === 'relic' ? '×' : r.type === 'cache' ? '+' : r.type === 'mist' ? '÷' : '') + powerText(r.value)

function stream(c: Canvas, g: Tower) {
  const t = g.timeScale
  if (g.hover >= 0) {
    const here = g.hero(),
      there = g.map.rooms[g.hover]
    const x0 = here.x,
      y0 = here.y - here.size * 0.4
    const x1 = there.x,
      y1 = there.y - there.size * 0.4
    const glow = g.live(there) && !g.riskyHover ? blue : red
    const n = Math.min(22, Math.ceil(Math.hypot(x0 - x1, y0 - y1) / 21))
    for (let i = 0; i < n; i++) {
      const u = (i + ((t * 5) % 1)) / n
      const x = mix(x0, x1, u),
        y = mix(y0, y1, u) - 64 * sin(u * PI)
      disc(c, x, y, 2 + 3 * u, glow, '#f9feff', 1.5)
    }
  }
  for (const r of g.map.rooms) {
    if (!g.live(r)) continue
    const cast = r.type === 'mist' || !canEat(g.score, r)
    const valid = cast ? (r.type === 'mist' ? violet : red) : mint
    for (const s of g.map.rooms) {
      if (!(r.neighbors & bit(s.id)) || !g.cleared(s.id)) continue
      const delay = (t * 1.45 + s.id * 0.143) % 1
      for (let i = 0; i < 3; i++) {
        const t = 0.25 + ((delay + i * 0.115) % 1) * 0.5
        const x = mix(s.x, r.x, t),
          y =
            mix(s.y, r.y, t) +
            (g.map.towers === 2 && r.lane !== s.lane ? -16 * sin(t * PI) ** 3 : 4 * sin(t * PI))
        const p = 3 + i * 1.5
        const a = Math.atan2(r.y - s.y, r.x - s.x)
        const dx = cos(a) * p,
          dy = sin(a) * p
        line(c, x - dx - dy, y - dy + dx, x + dx, y + dy, valid, 2.45)
        line(c, x - dx + dy, y - dy - dx, x + dx, y + dy, valid, 2.45)
      }
    }
  }
}

function roomAura(c: Canvas, g: Tower, r: Room, nudge: number) {
  const { x, y, size: h, width: w } = r
  const t = g.timeScale
  const big = r.type === 'boss'
  const relic = r.type === 'relic'
  const mist = r.type === 'mist'
  if (t > 0 && t < 0.22)
    image(c, 'vfx_smoke_cartoon_puff', x, y, w * 0.65, h * 0.47, 0, 0.46 * clamp(1 - t / 0.22))
  if (big || relic || mist) {
    const d = w * (big ? 0.85 : 0.68)
    const glow = big ? red : mist ? violet : gold
    c.save()
    c.translate(x, y)
    c.scale(1, 0.25)
    c.rotate(t * 0.88)
    c.lineWidth = big ? 7 : 4
    c.strokeStyle = glow
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8
      c.beginPath()
      c.arc(0, 0, d * 0.5, a + 0.08, a + 0.5)
      c.stroke()
      star(c, d * 0.5 * cos(a), d * 0.5 * sin(a), 7, i % 2 ? glow : '#fff6d6', 4)
    }
    if (g.ctx.quality === 'low') image(c, 'vfx_ring_magic_circle', 0, 0, d * 1.6, d * 1.6, -t * 2, 0.31)
    c.restore()
    if (mist) {
      halo(c, x, y - h * 0.43, h * 0.77, '#b900f8', 0.75)
      for (let j = 0; j < 5; j++) {
        const q = (t * 0.61 + j * 0.2) % 1
        const v = sin(q * PI)
        const u = x + h * (j % 2 ? 1 : -1) * (0.12 + 0.24 * cos(q * 7.1))
        const z = y - h * (0.11 + q * 0.62)
        image(c, 'vfx_smoke_cartoon_puff', u, z, h * 0.68, h * 0.53, -q, v * 0.46)
        oval(c, u, z, h * v * 0.2, h * v * 0.17, 'rgba(218,101,255,.26)')
      }
    } else if (relic) {
      halo(c, x, y - h * 0.43, h * 0.71, '#ffc625', 0.18)
      for (const i of [-1, 1])
        star(c, x + i * h * 0.37, y - h * (0.48 + 0.2 * sin(t * 4 + i)), 8 + sin(t * 5 + i) * 3, '#fff9a9', 4)
    } else {
      halo(c, x, y - h * 0.36, h * 0.79, '#ff2148', 0.13)
      for (let i = 0; i < 6; i++) {
        const p = (t * 0.66 + i * 0.26) % 1
        const a = x + (i % 2 ? 1 : -1) * (d * 0.365 + 6 * sin(t * 3 + i))
        const b = y - (0.13 + 0.61 * p) * h
        star(c, a, b, (4 + Math.max(0, 7 * sin(t * 6 + i))) * sin(PI * p), i % 2 ? '#ffa24e' : red, 4)
      }
    }
  }
  const blocked = g.blocked === r.id
  const focus = g.hover === r.id
  const beat = sin(t * 5.4)
  const lead = nudge === r.id
  if (lead || focus || blocked) {
    const tint = blocked ? red : focus ? blue : mint
    const s = lead ? 17 : 12
    const p = lead ? w * 0.39 : w * 0.365
    for (const dir of [-1, 1]) {
      const v = x + dir * (p + beat * 6)
      const b = y - h * 0.42
      polygon(c, [v - dir * s * 0.49, b, v + dir * s, b - s, v + dir * s, b + s], tint, ink, 3)
    }
    if (lead || blocked) image(c, 'vfx_ring_shockwave', x, y + 4, w * (0.88 + 0.15 * beat), h * 0.62, 0, 0.49)
  }
}

function storm(c: Canvas, g: Tower, x: number, y: number, h: number, alpha: number) {
  if (alpha <= 0 || g.ctx.reduce) return
  c.save()
  c.globalAlpha *= alpha
  const t = Math.floor(g.time * 24)
  for (const dir of [-1, 1]) {
    const u = x + h * 0.48 * dir
    const topY = Math.max(-110, y - 720)
    image(c, 'vfx_spark_lightning_b', u, (y + topY) * 0.5, h * 1.35, y - topY, dir * 0.21, 0.87)
    let px = u + (28 + sin(t) * 43) * dir
    let py = topY
    for (let i = 1; i <= 9; i++) {
      const j = i / 9
      const q = mix(u, x, j) + sin((i + dir) * 43.2 + t * 2.11) * (1 - j) * 57
      const z = mix(topY, y, j)
      line(c, px, py, q, z, '#ffa600', 9)
      line(c, px, py, q, z, '#ffffa3', 4.5)
      px = q
      py = z
    }
  }
  c.restore()
}
// The more powerful the equipped form, the taller the flame crown.
// The interior remains clear so the cat's face and the next target are readable.
function goldMantle(c: Canvas, g: Tower) {
  const tier = g.poseTier
  if (!tier || g.bounceTime >= 0 || g.dramatic > 0.6) return
  const p = g.hero(),
    t = g.timeScale,
    pulse = g.equipPulse
  const size = p.size
  const rays = 4 + 2 * tier
  c.save()
  c.translate(p.x, p.y)
  c.globalAlpha *= g.ctx.reduce ? 0.53 : 1
  for (let i = 0; i < rays; i++) {
    const s = i % 2 === 0 ? -1 : 1
    const phase = (i * 0.618 + t * 0.96) % 1
    const travel = sin(PI * phase)
    const x = s * size * (0.43 + 0.077 * cos(phase * 5 + i) + 0.025 * tier + 0.13 * pulse)
    const y = -size * (0.09 + phase * (0.72 + 0.12 * pulse))
    const height = size * (0.106 + 0.052 * tier + 0.2 * pulse) * travel
    const w = height * (0.14 + 0.04 * tier)
    polygon(
      c,
      [x, y - height, x + w, y - height * 0.23, x, y, x - w, y - height * 0.31],
      i % 3 === 2 ? '#ff8e11a8' : '#ffda40a8',
    )
    if (i % 2 === 0 || tier > 1)
      star(c, x, y - 0.48 * height, (3 + tier * 1.5 + 3 * pulse) * travel, '#fffbd0', 4, t * 1.7 + i)
  }
  const width = size * (0.55 + tier * 0.041 + 0.08 * pulse)
  c.scale(1, 0.31)
  c.rotate(t * 0.79)
  for (let i = 0; i < tier + 1; i++) {
    const a = (tau * i) / (tier + 1)
    c.beginPath()
    c.arc(0, 0, width, a, a + (tau / (tier + 1)) * 0.67)
    c.strokeStyle = i % 2 ? '#ff963d' : '#ffe75f'
    c.lineWidth = 3 + tier + pulse * 7
    c.stroke()
    star(c, width * cos(a), width * sin(a), 6 + tier, '#fffbd0', 4, -t)
  }
  c.restore()
}

function counterArc(c: Canvas, g: Tower) {
  if (g.ctx.reduce || !g.shot || g.swat <= 0) return
  const a = g.shot,
    from = g.map.rooms[a.prev],
    to = g.map.rooms[a.to]
  const u = g.swat,
    r = to.size
  const offset = g.swatOffset(to)
  c.save()
  c.translate(to.x + offset.x, to.y + offset.y - r * 0.34)
  c.rotate(Math.atan2(from.y - to.y, from.x - to.x))
  c.globalAlpha *= u
  const sweep = clamp((g.bounceTime + 0.067) / 0.184)
  c.rotate(-1.1 + sweep * 1.92)
  for (let j = 0; j < 3; j++) {
    const d = r * (0.42 + 0.12 * j)
    c.beginPath()
    c.arc(0, 0, d, -1.12, 0.46)
    c.strokeStyle = j === 0 ? '#ff394d' : j === 1 ? '#ffe39b' : '#fff3dc'
    c.lineCap = 'round'
    c.lineWidth = Math.max(2, r * (0.067 - 0.015 * j))
    c.stroke()
  }
  if (g.ctx.quality === 'low') image(c, 'vfx_slash_arc_thin', 0, 0, 2.17 * r, 1.86 * r, -1.2, 0.77)
  c.restore()
}

function splash(c: Canvas, g: Tower) {
  const low = g.ctx.quality === 'low'
  const calm = g.ctx.reduce
  for (const strike of g.trails) {
    const t = g.time - strike.time - strike.impact
    const point = g.map.rooms[strike.to]
    const { x, y, size: h } = point
    const center = y - h * 0.44
    const fail = strike.type === 'fail'
    const final = strike.type === 'finish'
    const back = strike.type === 'return'
    const boost = strike.type === 'boost'
    const high = strike.evolved || strike.type === 'thunder' || boost
    const tier = rank(g.map, strike.before)
    const color = fail ? red : back ? blue : high || final ? gold : '#fff08b'
    const before = strike.from
    if (!calm && t < 0.21 && !boost && (!fail || t <= 0)) {
      const q = clamp((g.time - strike.time) / strike.impact)
      const endX = mix(before.x, x, q),
        endY = mix(before.y, y, q) - sin(q * PI) * 43 - h * 0.39
      c.save()
      c.globalAlpha *= 0.53 * clamp(1 - t / 0.21)
      for (let i = -1; i <= 1; i++) {
        const k = i * 16
        c.beginPath()
        c.moveTo(before.x, before.y - before.size * 0.45 + k)
        if (strike.route.length > 2 && !fail) {
          const end = q * (strike.route.length - 1)
          for (let j = 1; j <= Math.ceil(end); j++) {
            const a = j === 1 ? before : g.map.rooms[strike.route[j - 1]],
              b = g.map.rooms[strike.route[j]]
            const u = Math.min(1, end + 1 - j)
            const arch = sin((PI * (j - 1 + u)) / (strike.route.length - 1))
            c.lineTo(
              mix(a.x, b.x, u),
              mix(a.y, b.y, u) - 43 * arch - mix(a.size, b.size, u) * 0.39 + k * 0.55,
            )
          }
        } else
          c.quadraticCurveTo(
            mix(before.x, endX, 0.45),
            mix(before.y, endY, 0.45) - 91 + k,
            endX,
            endY + k * 0.39,
          )
        c.strokeStyle = i ? color : '#fffffa'
        c.lineWidth = i ? 4 : 11
        c.stroke()
      }
      c.restore()
    }
    const duration = final ? 0.73 : high ? 0.51 : 0.37
    if (t < 0 || t > duration) continue
    const u = t / duration
    const fade = 1 - u * u
    const shock = clamp(1 - t / 0.215)
    if (!calm && (final || tier === 3 || strike.type === 'thunder') && !back && !fail)
      storm(c, g, x, center, h, fade * 0.87)
    c.save()
    c.globalAlpha *= fade * (calm ? 0.5 : 1)
    if (!calm && high) {
      const d = h * (0.43 + 0.41 * u)
      const light = c.createLinearGradient(x, center - 404, x, center + h * 0.54)
      light.addColorStop(0, '#fff05500')
      light.addColorStop(0.72, '#ffeb425e')
      light.addColorStop(1, '#fffda97b')
      polygon(c, [x - d * 0.68, center - 472, x + d * 0.68, center - 472, x + d, y, x - d, y], light)
      image(c, 'vfx_light_beam_cone', x, center - 71, h * 1.58, h * 3.46, 0, 0.45)
      image(c, 'vfx_ring_magic_circle', x, y, h * 2.7, h * 0.81, 0, fade * 0.83)
      oval(c, x, y, h * (0.37 + 0.74 * u), h * (0.13 + 0.15 * u), '', gold, 6 * fade)
    }
    if (shock > 0) {
      if (!calm) halo(c, x, center, h * 0.98, color, shock * 0.45)
      image(c, 'vfx_flare_core_glow', x, center, h * 3, h * 1.81, 0, shock)
      if (low) image(c, 'vfx_slash_arc_thin', x, center, h * 2.7, h * 1.8, t * 4.8 - 0.57, shock)
      if (!boost && !back && !fail && foe(point)) {
        const right = x - before.x < 0 ? -1 : 1
        const extent = h * (0.69 + 0.25 * tier) * (final ? 1.7 : 1)
        c.save()
        c.translate(x, center)
        c.scale(right, 1)
        c.rotate(-0.35 + t * 0.8)
        c.globalAlpha *= shock * 0.93
        c.beginPath()
        c.moveTo(-extent, -extent * 0.13)
        c.quadraticCurveTo(0, 0.85 * extent, extent, -0.18 * extent)
        c.quadraticCurveTo(0, 0.55 * extent, -extent, -0.13 * extent)
        c.closePath()
        c.fillStyle = fail ? red : tier === 1 ? '#ff7813' : tier === 2 ? '#61eaff' : gold
        c.fill()
        c.strokeStyle = '#fffde7'
        c.lineWidth = 3
        c.stroke()
        c.restore()
      }
      if (!calm && shock > 0.55) star(c, x, center, h * 0.38 * shock, '#fffef3', 8, t * 4)
    }
    if (!calm) {
      const burst = sin(PI * Math.pow(u, 0.72))
      const hero = g.hero()
      const inhale = clamp((u - 0.22) / 0.55)
      for (let i = 0; i < (low ? 10 : final ? 39 : 16); i++) {
        const a = i * 2.39996 + u * 1.13
        const d = h * (final ? 1.9 : 0.8) * (0.6 + (i % 5) / 10) * burst
        // Pop outward, then inhale into the emperor.
        const ox = x + cos(a) * d
        const oy = center + sin(a) * d * 0.91 - 27 * burst
        const px = ox + (hero.x - ox) * inhale
        const py = oy + (hero.y - hero.size * 0.35 - oy) * inhale
        if (i % 3 === 0) star(c, px, py, 5 + 5 * burst, '#fffbdf', 4, a)
        else disc(c, px, py, 3 + (i % 3), i % 2 ? color : '#ff553a', '#fff4a1', 1.5)
      }
    }
    c.restore()
  }
}

function finalGlory(c: Canvas, g: Tower) {
  if (g.finishTime < 0) return
  const v = Math.max(g.dramatic, clamp(1 - g.actionAge / 0.16) * 0.35)
  if (v <= 0) return
  const t = g.timeScale
  c.save()
  c.globalAlpha *= Math.max(v, 0.35)
  const h = g.hero()
  const x = h.x,
    y = h.y - h.size * 0.55
  const dim = c.createRadialGradient(x, y, 140, x, y, 649)
  dim.addColorStop(0, '#10061b00')
  dim.addColorStop(1, '#110824bd')
  c.fillStyle = dim
  c.fillRect(-610, -670, 1940, 2600)
  for (let i = 0; i < 22; i++) {
    const a = (i * tau) / 22 + t * 0.44
    const r = 177 + 14 * sin(i + t * 4)
    const d = 498 + 99 * cos(i * 12.7)
    polygon(
      c,
      [
        x + cos(a) * r,
        y + sin(a) * r,
        x + cos(a - 0.115) * d,
        y + sin(a - 0.115) * d,
        x + cos(a + 0.035) * d,
        y + sin(a + 0.035) * d,
      ],
      i % 2 ? '#fdac0a52' : '#fff5a24a',
    )
    const j = 236 + 39 * sin(i * 83.8 + t * 4.8)
    star(c, x + cos(a) * j, y + sin(a) * j, 7 + 5 * sin(i + t * 6), i % 3 ? '#fff5a3' : gold, 4, a)
  }
  image(c, 'vfx_slash_whirl_wide', x, y + 137, 638, 231, 0, 0.72)
  c.restore()
}

export function paintHUD(c: Canvas, g: Tower, zoom: number) {
  c.save()
  const t = g.timeScale
  const h = g.hero()
  const single = g.map.towers === 1
  const dense = g.map.towers === 3
  const nudge = g.nudge
  c.translate(360, 640)
  c.scale(zoom, zoom)
  c.translate(-360, -640)
  c.save()
  c.globalAlpha *= 1 - g.dramatic
  stream(c, g)
  if (g.poseTier) goldMantle(c, g)
  for (const r of g.map.rooms) {
    if (r.type === 'start' || (g.cleared(r.id) && !g.movingAt(r))) continue
    roomAura(c, g, r, nudge)
    const boss = r.type === 'boss'
    const tint = foe(r) ? red : r.type === 'mist' ? violet : gold
    const { x, size, y, width } = powerPlacement(g.map, r)
    const active = g.hover === r.id
    const shake = g.blocked === r.id && !g.ctx.reduce ? sin(92 * (g.time - g.blockedAt)) * 6 : 0
    number(c, label(r), x + shake, y, size * (active ? 1.065 : 1), width, tint, boss || active)
  }
  c.restore()
  if (g.trails.length) splash(c, g)
  if (g.shot && g.swat > 0) counterArc(c, g)
  if (g.dramatic > 0) finalGlory(c, g)
  const base = single ? 62 : dense ? 35 : 43
  const s = mix(base, 86, g.dramatic) * g.numberSize
  const facing = h.x < 360 ? -1 : 1
  const numeral = powerText(g.displayed)
  const goal = single ? 1.36 + 0.075 * g.teaser : 1.01
  const width = Math.max(0, (dense ? 75 : 101) - numeral.length * base * 0.22)
  const reaction = g.swat
  const slide =
    (single ? 0 : (1 - g.dramatic) * width * facing) * (1 - reaction) - facing * reaction * h.size * 0.82
  const cy = Math.max(147, h.y - h.size * (mix(goal, 1.37, g.dramatic) - g.flattened * 0.48))
  const x = Math.max(74, Math.min(646, h.x + slide))
  const cap = Math.min(x, 720 - x) * 1.89
  const w = Math.min(cap, mix(single ? 251 : dense ? 184 : 257, 601, g.dramatic))
  if (g.poseTier >= 2) {
    for (const sign of [-1, 1]) {
      const d = h.size * (0.43 + 0.08 * cos(t * 2.1 + sign))
      star(
        c,
        h.x + sign * d,
        h.y - h.size * (0.68 + 0.24 * sin(t * 4 + sign)),
        7 + g.dramatic * 12,
        gold,
        4,
        t * 0.8,
      )
    }
  }
  if (g.teaser > 0 && g.timeScale < 1.6) {
    const t = g.timeScale
    for (const side of [-1, 1]) {
      const p = h.x + side * h.size * (0.57 + 0.08 * sin(t * 7))
      star(c, p, h.y - h.size * (0.74 + side * 0.12), g.teaser * (8 + 4 * cos(t * 9 + side)), '#fff6af', 4, t)
    }
  }
  number(c, numeral, x, cy, s, w, g.dramatic > 0.45 ? gold : blue, true)
  c.restore()
}

// Canvas fallback for devices that cannot open a GL context. The same
// player model, hit geometry and timing apply even if no images have loaded.
function litePiece(c: Canvas, g: Tower, r: Room | undefined) {
  const hero = !r
  const p = r ?? g.hero()
  const { x, y, size } = p
  const boss = r?.type === 'boss'
  const gear = r?.type === 'relic' || r?.type === 'cache'
  const armor = r?.type === 'armor'
  const t = g.timeScale
  const h = size * (hero ? 0.94 : boss ? 0.93 : r?.type === 'rat' ? 0.78 : 0.79)
  const bob = hero ? sin(t * 4.8) * 0.023 : sin(t * 3.2 + (r?.id ?? 0)) * 0.035
  const squash = hero ? g.squash.x : 0
  oval(c, x, y, h * 0.61, h * 0.13, '#04132894')
  c.save()
  const flatten = hero ? g.flattened : 0
  const counter = r && g.shot?.to === r.id && g.swat > 0 ? g.swatOffset(r) : undefined
  c.translate(x + (counter?.x ?? 0), y + (counter?.y ?? 0))
  if (counter) c.rotate((x < 360 ? 1 : -1) * g.swat * 0.395)
  c.scale(
    (h * (1 - squash * 0.37 + flatten * 0.42)) / 100,
    (h * Math.max(0.2, 1 + squash + bob - flatten * 0.73)) / 100,
  )
  if (gear) {
    halo(c, 0, -49, 62, '#ffbc05', 0.67)
    c.rotate(-0.15)
    if (r!.type === 'relic') {
      polygon(c, [0, -96, 11, -78, 6, -30, -6, -30, -11, -78], '#fff495', '#ff920c', 4)
      line(c, 0, -32, 0, -10, '#fb9129', 9)
      line(c, -22, -32, 22, -32, '#ffb00d', 11)
      star(c, 0, -32, 10, blue, 4)
    } else {
      polygon(c, [-45, -58, -32, -79, 33, -79, 45, -58, 42, -10, -42, -10], '#d64c1f', gold, 7)
      line(c, -43, -48, 43, -48, gold, 7)
      star(c, 0, -45, 21, '#fff6a1')
    }
  } else {
    const base = hero ? '#ff9121' : armor ? '#325669' : boss ? '#ae1642' : '#9c7abc'
    const trim = hero ? '#ffce36' : armor ? '#ce385c' : boss ? '#ff5837' : '#d4b2cc'
    const eye = hero ? ink : '#ff1744'
    if (boss)
      for (const side of [-1, 1]) {
        polygon(c, [24 * side, -61, 74 * side, -86, 55 * side, -25, 24 * side, -17], base, ink, 4)
        polygon(
          c,
          [20 * side, -62, 57 * side, -74, 81 * side, -109, 78 * side, -73, 55 * side, -49, 32 * side, -48],
          gold,
          ink,
          4,
        )
        polygon(c, [22 * side, -64, 72 * side, -77, 40 * side, -44], '#ff531e')
      }
    oval(c, 0, -29, 35, 35, base, ink, 4)
    for (const dir of [-1, 1]) {
      if (hero) polygon(c, [dir * 35, -57, dir * 43, -96, dir * 8, -77], base, ink, 4)
      else if (!boss && !armor) disc(c, 36 * dir, -70, 17, trim, ink, 4)
      oval(c, dir * 24, -6, 15, 9, trim, ink, 4)
    }
    oval(c, 0, -56, 47, 33, base, ink, 4)
    oval(c, 0, -39, 23, 14, hero ? '#fff3d5' : trim)
    for (const dir of [-1, 1]) {
      disc(c, 21 * dir, -56, 9, '#fff7dd')
      disc(c, 20 * dir, -56, 6, eye)
      line(c, dir * 13, -62, dir * 35, -73, ink, 6)
    }
    polygon(c, [-7, -45, 0, -39, 7, -45], ink)
    if (boss)
      for (const d of [-1, 1]) {
        polygon(c, [d * 3, -54, d * 46, -78, d * 41, -44, d * 7, -39], ink)
        polygon(c, [d * 7, -54, d * 36, -67, d * 28, -48, d * 15, -46], gold, '#ff350f', 3)
        line(c, d * 16, -53, d * 27, -58, '#fffbd8', 4)
        polygon(c, [d * 12, -40, d * 23, -42, d * 15, -24], '#ffedc8')
      }
    if (hero) {
      image(c, 'icon_crown_emperor', 0, -85, 38, 32)
      c.translate(37, -13)
      c.rotate(0.44 + g.poseTier * 0.063)
      c.scale(1 + g.poseTier * 0.15 + g.equipPulse * 0.28, 1 + g.poseTier * 0.15 + g.equipPulse * 0.28)
      line(c, 0, 0, 0, -55, gold, 7)
      star(
        c,
        0,
        -62,
        16 + 4 * g.poseTier,
        ['#da854d', gold, '#72edff', gold][g.poseTier],
        4 + g.poseTier,
        t * 0.71,
      )
    }
  }
  c.restore()
}
export function paintLite(c: Canvas, g: Tower) {
  c.save()
  const art = seasonFor(g.ctx.level)
  const grade = marketGrade(4200)
  const color = (value: number) => {
    const r = value >> 16,
      g = (value >> 8) & 255,
      b = value & 255,
      gray = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const tint = (v: number) => Math.round((gray + (v - gray) * grade.chroma) * grade.exposure)
    return 'rgb(' + tint(r) + ',' + tint(g) + ',' + tint(b) + ')'
  }
  const sky = c.createLinearGradient(0, 50, 0, 1190)
  sky.addColorStop(0, color(art.sky))
  sky.addColorStop(0.32, color(art.haze))
  sky.addColorStop(0.56, color(art.roof))
  sky.addColorStop(1, '#181734')
  c.fillStyle = sky
  c.fillRect(-750, -820, 2220, 2910)
  const spot = guardianSpot(g.map)
  c.save()
  c.translate(spot.x, spot.y)
  c.scale(spot.s, spot.s)
  disc(c, 0, 0, 107, color(0xffe6a9), color(0xfff7df), 3)
  if (art.night) disc(c, 24, -17, 88, '#42447c')
  c.translate(-13, 6 * sin(g.timeScale * 2))
  c.rotate(0.076 * sin(g.timeScale * 2.3))
  for (const sign of [-1, 1])
    polygon(
      c,
      [33, 0, 112, sign * 53, 108, sign * 22, 74, sign * 3],
      sign < 0 ? color(0xf63a2a) : color(0xff7e23),
      gold,
      4,
    )
  oval(c, -10, 0, 65, 41, color(0xff6a1e), color(0xffd059), 4)
  for (const i of [-1, 0, 1]) line(c, i * 17, -33, i * 17, 28, '#ffb736', 3)
  disc(c, -47, -3, 13, '#fff6db')
  disc(c, -50, -5, 9, ink)
  disc(c, -54, -8, 3, 'white')
  image(c, 'icon_crown_emperor', -34, -38, 42, 34, -0.18)
  c.restore()
  for (let i = 0; i < 4; i++) {
    const x = i === 0 ? 42 : i === 1 ? 661 : i === 2 ? 381 : 614,
      y = [488, 710, 1062, 1162][i]
    oval(c, x, y, 90, 29, color(art.water))
    polygon(c, [x - 42, y, x - 42, y - 69, x + 42, y - 69, x + 42, y], color(art.accent))
    for (const dir of [-1, 0, 1]) line(c, x + dir * 24, y - 15, x + dir * 24, y - 49, '#ffca5b', 13)
    polygon(
      c,
      [
        x - 79,
        y - 84,
        x - 44,
        y - 76,
        x,
        y - 116,
        x + 44,
        y - 76,
        x + 79,
        y - 84,
        x + 47,
        y - 56,
        x - 47,
        y - 56,
      ],
      color(art.roof),
      '#ffcd53',
      4,
    )
    disc(c, x + 69, y - 36, 24, color(art.leaves))
    disc(c, x + 64, y - 47, 17, color(art.bloom))
  }
  for (let i = 0; i < 3 + Math.floor(g.progress * 9); i++) {
    const x = i % 2 === 0 ? 32 + i * 3 : 696 - i * 4
    const y = 266 + ((i * 157) % 724) + sin(g.timeScale * 1.7 + i) * 9
    oval(c, x, y, 13, 16, '#f2442c', '#ffcd5a', 3)
    line(c, x, y + 15, x, y + 25, '#ffb424', 3)
  }
  for (const r of g.map.rooms)
    for (const q of g.map.rooms)
      if (r.id < q.id && r.neighbors & bit(q.id)) {
        if (g.map.towers === 2 && r.lane !== q.lane) {
          for (const [width, color] of [
            [36, '#8e1b3b'],
            [25, '#ffb12d'],
            [12, '#ffdd76'],
          ] as const) {
            c.beginPath()
            c.moveTo(r.x, r.y)
            c.quadraticCurveTo((r.x + q.x) * 0.5, (r.y + q.y) * 0.5 - 33, q.x, q.y)
            c.lineWidth = width
            c.strokeStyle = color
            c.stroke()
          }
          continue
        }
        line(c, r.x, r.y, q.x, q.y, '#0c2032', 39)
        line(c, r.x, r.y, q.x, q.y, '#799990', 29)
        for (let i = 1; i < 10; i++) {
          const x = mix(r.x, q.x, i / 10),
            y = mix(r.y, q.y, i / 10)
          const a = Math.atan2(q.y - r.y, q.x - r.x)
          line(c, x - 14 * sin(a), y + 14 * cos(a), x + 14 * sin(a), y - 14 * cos(a), '#24545c', 3)
        }
      }
  for (const r of g.map.rooms) {
    const { x, y, width, size } = r
    const shade = r.type === 'boss' ? red : g.live(r) ? mint : '#5b989f'
    const w = width * 0.48,
      d = size * 0.23
    polygon(
      c,
      [x - w, y, x + w, y, x + w * 0.81, y + d + 18, x, y + d + 31, x - w * 0.81, y + d + 18],
      '#173745',
      ink,
      5,
    )
    polygon(
      c,
      [
        x - w,
        y,
        x - w * 0.69,
        y - d,
        x + w * 0.69,
        y - d,
        x + w,
        y,
        x + w * 0.69,
        y + d,
        x - w * 0.69,
        y + d,
      ],
      '#2a5862',
      shade,
      4,
    )
    if (r.type !== 'start' && r.type !== 'mist' && (!g.cleared(r.id) || g.movingAt(r))) litePiece(c, g, r)
  }
  litePiece(c, g, undefined)
  paintHUD(c, g, 1)
  c.restore()
}
