import type { Canvas } from '../../core/types'
import { disc, image, line, rect, star, text } from '../../paint'
import { actorOpacity, axe, projectile, ramp, saleBounce, stack, visual } from './motion'
import { clamp, dist2, padReach, pi, shop, shopReach, tau, type Kind, type Valley } from './sim'

export const edge = '#282044'
const snow = '#fffefa'
const mango = '#ffbc12'
const lime = '#40fc94'
const rose = '#ff3959'
const at = visual()
const whole = (n: number) =>
  n >= 1000000
    ? (n / 1000000).toFixed(1) + 'M'
    : n >= 10000
      ? (n / 1000).toFixed(1) + 'K'
      : Math.ceil(n).toString()

function arc(c: Canvas, x: number, y: number, r: number, a: number, b: number, color: string, w: number) {
  c.beginPath()
  c.arc(x, y, r, a, b)
  c.lineCap = 'round'
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}
export function ellipse(
  c: Canvas,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  stroke?: string,
  w = 1,
) {
  c.save()
  c.translate(x, y)
  c.scale(Math.max(0.001, rx / Math.max(0.01, ry)), 1)
  disc(c, 0, 0, ry, color, stroke, w)
  c.restore()
}
export function coin(c: Canvas, x: number, y: number, r: number) {
  disc(c, x, y + r * 0.09, r, '#da7112', edge, Math.max(1, r * 0.14))
  disc(c, x, y, r * 0.94, '#ffe541', '#ffec82', r * 0.09)
  disc(c, x, y, r * 0.74, '#fca619', '#de7218', r * 0.084)
  star(c, x, y, r * 0.57, '#fffa8b')
  star(c, x - r * 0.54, y - r * 0.59, r * 0.26, snow, 4)
}
export function flame(c: Canvas, x: number, y: number, size: number, time: number) {
  c.save()
  c.translate(x, y)
  c.scale(size / 50, size / 50)
  c.rotate(0.082 * Math.sin(time * 12))
  function spark(h: number, fill: string, stroke: string, w: number) {
    c.beginPath()
    c.moveTo(-1, h * 0.45)
    c.bezierCurveTo(-h * 0.38, h * 0.42, -h * 0.52, h * 0.19, -h * 0.31, -h * 0.16)
    c.lineTo(-h * 0.19, -h * 0.038)
    c.quadraticCurveTo(-h * 0.08, -h * 0.31, -h * 0.19, -h * 0.59)
    c.quadraticCurveTo(h * 0.1, -h * 0.48, h * 0.15, -h * 0.08)
    c.lineTo(h * 0.26, -h * 0.29)
    c.bezierCurveTo(h * 0.43, h * 0.03, h * 0.56, h * 0.42, 0, h * 0.45)
    c.fillStyle = fill
    c.fill()
    c.strokeStyle = stroke
    c.lineJoin = 'round'
    c.lineWidth = w
    c.stroke()
  }
  spark(50, '#ff5022', edge, 3.6)
  c.translate(0, 6)
  spark(33, '#ffb814', '#ff9821', 0.85)
  c.translate(0, 7)
  spark(18, '#fff884', '#fff793', 0.5)
  c.restore()
}
export function blade(c: Canvas, x: number, y: number, size: number, angle: number) {
  c.save()
  c.translate(x, y)
  c.scale(size / 50, size / 50)
  c.rotate(angle)
  line(c, 0, -14, 0, 24, edge, 9)
  line(c, 0, -14, 0, 23, '#ed781a', 5.4)
  line(c, -0.9, -13, -0.9, 13, '#ffe08a', 1.8)
  for (let i = 0; i < 2; i++) {
    c.beginPath()
    c.moveTo(0, -15)
    c.lineTo(15, -25)
    c.quadraticCurveTo(22, -14, 16, -2)
    c.lineTo(0, -9)
    c.closePath()
    c.lineWidth = 3.7
    c.lineJoin = 'round'
    c.strokeStyle = edge
    c.stroke()
    c.fillStyle = '#ffaf06'
    c.fill()
    c.beginPath()
    c.moveTo(12, -22)
    c.lineTo(15, -24)
    c.quadraticCurveTo(20, -14, 16, -4)
    c.lineTo(12, -8)
    c.quadraticCurveTo(15, -15, 12, -22)
    c.fillStyle = '#fff4a5'
    c.fill()
    c.scale(-1, 1)
  }
  disc(c, 0, -12, 4.7, '#e7faff', edge, 2)
  c.restore()
}
export function catIcon(
  c: Canvas,
  x: number,
  y: number,
  size: number,
  color = '#ff9124',
  happy = false,
  shade = false,
) {
  c.save()
  c.translate(x, y)
  c.scale(size / 52, size / 52)
  for (const sign of [-1, 1]) {
    c.beginPath()
    c.moveTo(sign * 7, -14)
    c.lineTo(sign * 21, -24)
    c.lineTo(sign * 23, -3)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 6
    c.strokeStyle = edge
    c.stroke()
    c.fillStyle = color
    c.fill()
    c.beginPath()
    c.moveTo(sign * 11, -12)
    c.lineTo(sign * 19, -20)
    c.lineTo(sign * 21, -5)
    c.fillStyle = '#ff9b81'
    c.fill()
  }
  ellipse(c, 0, 1, 24, 19, color, edge, 2.6)
  ellipse(c, 0, 9, 16, 10, '#fff4bf')
  line(c, 0, -15, 0, -9, '#bf571a', 3.1)
  for (const sign of [-1, 1]) {
    line(c, sign * 7, -14, sign * 6, -10, '#df6621', 2.5)
    if (shade) {
      rect(c, sign * 10 - 9, -6, 18, 12, 5, '#241c47', '#ffde62', 1)
      line(c, sign * 10 - 4, -1, sign * 10 - 1, -3, '#85dbff', 1.95)
    } else if (happy) arc(c, sign * 10, 2, 3.2, pi, 2 * pi, edge, 2.7)
    else {
      ellipse(c, sign * 10, 0.2, 3.8, 5.1, edge)
      disc(c, sign * 10 - 1, -1.5, 1.35, snow)
    }
    line(c, sign * 17, 5, sign * 22, 4, '#bd6216', 1.58)
    line(c, sign * 17, 8, sign * 21, 9, '#bd6216', 1.58)
  }
  ellipse(c, 0, 6, 3, 1.87, edge)
  for (const sign of [-1, 1]) arc(c, sign * 2.6, 8, 2.5, 0.15, pi - 0.15, edge, 1.67)
  c.restore()
}
function symbol(c: Canvas, kind: Kind, x: number, y: number, sz: number, n: number, time: number) {
  if (kind === 'hearth') {
    flame(c, x, y, sz, time)
    return
  }
  if (kind === 'helper') {
    catIcon(c, x, y, sz * 0.94, '#ffd249', true)
    return
  }
  if (kind === 'axe') {
    blade(c, x - 10, y, sz, 0.49)
    text(c, '×' + n, x + 15, y + 7, 22, snow, edge, 3, 51)
    return
  }
  c.save()
  c.translate(x, y)
  c.scale(sz / 50, sz / 50)
  if (kind === 'tower') {
    rect(c, -21, 6, 42, 12, 3, '#6672a8', edge, 3.5)
    disc(c, 0, 0, 16, '#ff602e', edge, 3)
    for (const x of [-7, 7]) {
      rect(c, x - 5, -21, 10, 25, 3, '#91c7da', edge, 3)
      rect(c, x - 6, -21, 12, 8, 2, '#eceff7', edge, 2)
    }
    star(c, 0, 7, 6, snow)
  } else if (kind === 'bag') {
    arc(c, 0, -13, 7, pi, tau, edge, 4)
    rect(c, -19, -15, 38, 35, 9, '#ff8b14', edge, 3.5)
    rect(c, -14, 2, 28, 14, 5, '#fbcd39', edge, 2.8)
    rect(c, -6, -8, 12, 6, 2, '#fff69c')
  } else {
    disc(c, 0, 0, 21, '#ea3851', edge, 3)
    line(c, 0, -13, 0, 13, snow, 7)
    line(c, -13, 0, 13, 0, snow, 7)
  }
  c.restore()
}
function dashedFrame(c: Canvas, w: number, h: number, selected: boolean, t: number, color: string) {
  // Explicit moving dashes also work in MiniGame's limited Canvas backend.
  const r = Math.min(15, h * 0.24)
  rect(
    c,
    -w / 2,
    -h / 2,
    w,
    h,
    r,
    selected ? 'rgba(255,184,23,.42)' : 'rgba(25,45,89,.37)',
    selected ? '#c96117' : '#584766',
    6,
  )
  rect(c, -w / 2, -h / 2, w, h, r, 'rgba(255,255,255,.08)', color, 3.5)
  for (const sign of [-1, 1]) {
    const div = Math.max(3, Math.round(w / 26))
    for (let j = 0; j < div; j++) {
      const unit = (w - r * 2) / div
      const x = -w / 2 + r + unit * j
      const alpha = 0.72 + 0.26 * Math.cos(j * 1.11 - t * 5)
      line(c, x, (sign * h) / 2, x + unit * 0.58, (sign * h) / 2, 'rgba(255,255,255,' + alpha + ')', 6.8)
    }
    for (let j = 0; j < 3; j++) {
      const unit = (h - r * 2) / 3
      const y = -h / 2 + r + unit * j
      line(c, (sign * w) / 2, y, (sign * w) / 2, y + unit * 0.6, snow, 6)
    }
    star(c, sign * (w * 0.5 - r * 0.4), -h / 2, selected ? 8 + Math.sin(t * 7) * 2 : 5, '#fffdca', 4)
  }
}
function buildingMarks(c: Canvas, s: Valley, time: number) {
  const chosen = s.next.kind === 'pad' ? s.next.index : -1
  const { x: hx, y: hy } = s.project(s.pos.x, s.pos.z, s.lift + 1.34)
  const pads = s.plan.pads
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i]
    if (!s.available(i)) continue
    const { x, y } = s.project(p.x, p.z, 0.03)
    if (x < -80 || x > 800 || y > 1130 || y < 64) continue
    const active = i === chosen
    const near = dist2(s.pos, p) <= padReach * padReach
    const overlap = Math.abs(x - hx) * s.view.stretch < 108 && Math.abs(y - hy) < 105
    const enough = s.cash >= s.outstanding(i)
    const strong = active || near
    const scale = clamp(((s.project(p.x + 1, p.z, 0.03).x - x) * s.view.stretch) / 56, 0.63, 1.22)
    const sw = i === 0 ? 1.88 : 1.36,
      sh = i === 0 ? 1.49 : 1.12
    const w = sw * 82,
      h = sh * 82
    c.save()
    c.translate(x, y)
    c.scale(scale / s.view.stretch, scale)
    if (near || overlap) c.globalAlpha *= 0.29
    if (i === 0 && !s.lit) {
      const q = s.reduced ? 0.5 : (time * 1.08) % 1
      const u = (0.5 + q * 0.19) * w
      const opacity = 0.9 * (1 - q)
      c.save()
      c.globalAlpha *= opacity
      rect(c, -u, (-u * h) / w, u * 2, ((u * h) / w) * 2, 21, 'rgba(255,223,52,.11)', '#ffd310', 8)
      rect(c, -u, (-u * h) / w, u * 2, ((u * h) / w) * 2, 21, 'rgba(255,233,112,.23)', '#fffdaa', 3)
      c.restore()
    }
    dashedFrame(c, w, h, strong, time, enough ? lime : strong ? mango : '#b3edf9')
    const paid = s.paid[i] / p.cost
    if (paid > 0) rect(c, -w * 0.45, h * 0.48 - 5, w * 0.9 * paid, 9, 4, lime, edge, 2.7)
    c.restore()
    if (!near && !overlap)
      symbol(c, p.kind, x, y - (i === 0 ? 20 : 17) * scale, (i === 0 ? 57 : 43) * scale, p.upgrade, time)
    const price = '$' + whole(s.outstanding(i))
    if ((!overlap && !near) || active || s.clock - s.lastPaid < 0.14) {
      const tx = near || overlap ? hx + (hx >= 360 ? -104 : 104) / s.view.stretch : x
      const ty = near || overlap ? hy + 35 : y + sh * 18 * scale
      text(
        c,
        price,
        tx,
        ty,
        Math.round((i === 0 ? 38 : 30) * scale),
        enough ? '#a5ff61' : snow,
        edge,
        4.2,
        (w * scale * 0.94) / s.view.stretch,
      )
    }
  }
  if (!s.lit || s.boss) return
  const loc = s.project(shop.x, shop.z, 0.02)
  const selected = s.next.kind === 'shop'
  const near = dist2(s.pos, shop) < shopReach * shopReach
  if (loc.y >= 80 && loc.y <= 1100 && loc.x > -100 && loc.x < 820) {
    const { x, y } = loc
    const w = selected ? 153 : 132
    const h = selected ? 79 : 67
    c.save()
    c.translate(x, y)
    c.scale(1 / s.view.stretch, 1)
    const overlap = Math.abs(hx - x) * s.view.stretch < 116 && Math.abs(hy - y) < 89
    c.globalAlpha = near || overlap ? 0.26 : selected ? 1 : 0.82
    dashedFrame(c, w, h, selected, time, lime)
    c.restore()
    if (!near && !overlap) {
      text(c, s.ctx.ui.harvestSell || '$', x, y, selected ? 34 : 28, '#8aff9c', edge, 4, 111)
    }
  }
}

function whirl(c: Canvas, s: Valley, time: number) {
  const height = 0.84 + s.lift * 0.61
  const { x, y } = s.project(s.pos.x, s.pos.z, height)
  const d = (s.project(s.pos.x + s.radius, s.pos.z, height).x - x) * s.view.stretch
  const n = s.axeCount
  const charge = s.axePower > 0 || n === 12
  c.save()
  c.translate(x, y)
  c.scale(1 / s.view.stretch, Math.sin(s.view.pitch))
  const spin = s.spin
  if (charge) {
    arc(c, 0, 0, d - 6, -pi, pi, 'rgba(255,130,12,.26)', 25)
    arc(c, 0, 0, d + 3, -pi, pi, 'rgba(255,230,73,.75)', 4)
  }
  const striking = s.plan.forest.some((_, i) => s.clock - s.strikes[i] < 0.05)
  for (let i = 0; i < n; i++) {
    const angle = spin + (i * tau) / n
    const stretch = striking ? 1.3 : 1
    const start = angle - (charge ? 0.46 : n <= 4 ? 1.09 : 0.62) * stretch
    const cross = Math.sin(angle - 0.23) < -0.64 && n <= 4
    c.globalAlpha = cross ? 0.12 : 1
    arc(c, 0, 0, d - 9, start, angle - 0.065, 'rgba(136,56,9,.68)', charge ? 15 : 12)
    arc(c, 0, 0, d - 9, start, angle - 0.065, '#ffa424', charge ? 11 : 9)
    arc(c, 0, 0, d - 7, start + 0.1, angle - 0.07, '#fff5ad', charge ? 5.2 : 4.5)
    if (!cross && i % 2 === 0) {
      const u = angle - 0.075
      star(c, (d - 9) * Math.cos(u), (d - 9) * Math.sin(u), charge ? 13 : 10, '#fff98f', 4, angle)
    }
    if (i < 2 && !s.reduced) {
      image(c, 'vfx_slash_whirl_wide', 0, 0, 2.25 * d * stretch, 2.24 * d * stretch, angle - 1.97, striking ? 0.48 : 0.3)
    }
  }
  c.restore()
  if (!s.reduced && s.clock - s.magnetAt < 0.51) {
    const t = (s.clock - s.magnetAt) / 0.51
    image(c, 'vfx_ring_shockwave', x, y, 620 * (1 - t), 530 * (1 - t), t * 5, 1 - t * 0.51)
  }
}
function pointer(c: Canvas, x: number, y: number, theta: number, r: number, color: string) {
  c.save()
  c.translate(x, y)
  c.rotate(theta)
  c.scale(r / 20, r / 20)
  c.beginPath()
  c.moveTo(21, 0)
  c.lineTo(-12, -15)
  c.lineTo(-5, 0)
  c.lineTo(-12, 15)
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = edge
  c.lineWidth = 8
  c.stroke()
  c.strokeStyle = snow
  c.lineWidth = 3
  c.stroke()
  c.fillStyle = color
  c.fill()
  c.restore()
}
function direct(c: Canvas, s: Valley, time: number) {
  if (s.end) return
  const q = s.next
  const { x: ax, y: ay } = s.project(s.pos.x, s.pos.z, 0.03)
  const { x: bx, y: by } = s.project(q.x, q.z, 0.08)
  const ey = clamp(by, 235, 995)
  const ex = ey < 332 ? clamp(bx, 206, 514) : clamp(bx, 60, 660)
  const dx = ex - ax,
    dy = ey - ay
  const dist = Math.hypot(dx, dy),
    theta = Math.atan2(dy, dx)
  const close =
    (q.kind === 'shop'
      ? shopReach
      : q.kind === 'pad'
        ? padReach
        : q.kind === 'tree'
          ? s.radius * 0.79
          : s.radius) ** 2
  const off = ex !== bx || ey !== by
  const color = q.kind === 'boss' ? rose : q.kind === 'shop' ? lime : '#ffdb23'
  if (dist2(s.pos, q) < close || dist < 43) return
  const pulse = s.reduced ? 0 : Math.sin(time * 7)
  if (!s.lit) {
    for (let i = 0; i < 4; i++) {
      const progress = (i + 2.8) / 8
      const x = ax + dx * progress,
        y = ay + dy * progress
      const sign = i % 2 ? -1 : 1
      c.save()
      c.translate(
        x - 37 + Math.cos(theta + pi * 0.5) * sign * 10,
        y + 20 + Math.sin(theta + pi * 0.5) * sign * 10,
      )
      c.rotate(theta + pi * 0.5)
      c.globalAlpha = 0.41 + 0.17 * Math.sin(time * 5 - progress * 4)
      disc(c, 0, 0, 7, '#588bbb')
      for (const j of [-1, 0, 1]) disc(c, j * 7, -8 + Math.abs(j) * 2, 2.9, '#588bbb')
      c.restore()
    }
  }
  const outer = q.kind === 'tree' ? 24 : 59
  const go = Math.min(dist - outer, (s.lit ? 127 : 164) + pulse * 5)
  if (go > 39) {
    const offset = s.lit ? 0 : 36
    const ox = ax + Math.cos(theta) * go - offset
    const oy = ay + Math.sin(theta) * go + offset * 0.4
    const clearsHead = dy > 0 || Math.abs(ox - ax) > 74 || go > 154
    if (clearsHead) pointer(c, ox, oy, theta, s.lit ? 18 : 24, color)
  }
  if (off && q.kind === 'shop' && Math.abs(ex - bx) < 82 && Math.abs(ey - by) < 84) return
  if (off || q.kind === 'tree') {
    const title =
      q.kind === 'tree'
        ? s.ctx.ui.harvestWood
        : q.kind === 'boss'
          ? s.ctx.ui.harvestGun
          : q.kind === 'shop'
            ? s.ctx.ui.harvestHome
            : s.ctx.ui.harvestBuild
    if (off) pointer(c, ex, ey, theta, 21, color)
    else {
      ellipse(c, ex, ey, 35 + pulse * 4, 22 + pulse * 2, 'rgba(255,203,30,.27)', '#fffb84', 5)
      pointer(c, ex, ey - 64 + pulse * 5, pi / 2, 19, color)
    }
    if (title && (off || s.finished < 2)) {
      const markerY = ey + (off ? 37 : -103) + pulse * 3
      const markerX = markerY < 325 ? clamp(ex, 217, 503) : clamp(ex, 67, 653)
      text(c, title, markerX, markerY, 26, snow, edge, 3.5, 119)
    }
  }
}

// Reticles sit at the defeated raiders' world positions, following the
// camera even if the player keeps running through the volley.
function rain(c: Canvas, s: Valley) {
  const age = s.clock + s.ending - s.rainAt
  if (age >= 5 || s.end === 'lost') return
  const k = s.view.stretch
  c.save()
  if (s.lit) {
    const { x, y } = s.project(0, 0, 0.19)
    const r = (s.project(2.2, 0, 0.19).x - x) * k
    c.save()
    c.translate(x, y)
    c.scale(1 / k, 0.71)
    const fade = clamp(5 - age)
    c.globalAlpha *= fade
    arc(c, 0, 0, r, -pi, pi, 'rgba(154,69,10,.55)', 11)
    arc(c, 0, 0, r, -pi / 2, tau * (1 - age / 5) - pi / 2, '#ffeb54', 7)
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6 + (s.reduced ? 0 : age * 0.75)
      star(c, r * Math.cos(a), r * Math.sin(a), 11, '#fffccb', 4, a)
    }
    c.restore()
  }
  if (!s.reduced && age < 0.96) {
    c.beginPath()
    c.rect(0, 207, 720, 843)
    c.clip()
    const count = s.ctx.quality === 'low' ? 10 : 18
    for (let i = 0; i < count; i++) {
      const t = (age - (i % 6) * 0.053) / 0.59
      if (t < 0 || t >= 1) continue
      const target = s.rainSpots[i]
      const p = target ? s.project(target.x, target.z, 0.62) : null
      const onscreen = p && p.x > 30 && p.x < 690 && p.y > 262 && p.y < 991
      const x = onscreen ? p.x : 45 + ((i * 163) % 627)
      const y = onscreen ? p.y : 334 + ((i * 259) % 583)
      const v = clamp(t / 0.61),
        d = 1 - v * v
      const u = x + (d * 115) / k,
        w = y - 680 * d
      c.save()
      c.globalAlpha *= actorOpacity(s, u, w, u + 19 / k, w - 118)
      if (v < 1) {
        ellipse(c, x, y, 33 / k, 16, 'rgba(255,130,21,.21)', '#fff07a', 3)
        line(c, u, w, u + 19 / k, w - 118, 'rgba(252,102,12,.68)', 18)
        line(c, u, w, u + 13 / k, w - 83, '#fffa8f', 7)
        c.translate(u, w)
        c.scale(1 / k, 1)
        c.rotate(0.17)
        star(c, 0, -25, 14, '#ffac04', 4)
        ellipse(c, 0, -4, 12, 21, '#ffd116', '#ff7a00', 3)
        disc(c, -4, 2, 3, edge)
        star(c, 6, -8, 8, snow, 4)
      } else {
        const e = (t - 0.61) / 0.39
        c.globalAlpha *= 1 - e
        const scale = 128 * ramp(e)
        image(c, 'vfx_ring_shockwave', x, y, scale / k, scale * 0.71)
        star(c, x, y, (1 - e) * 38, '#fff874', 8, e)
      }
      c.restore()
    }
  }
  c.restore()
}
function particles(c: Canvas, s: Valley, time: number, lite: boolean) {
  if (s.lit) {
    const { x, y } = s.project(0, 0, 1.61)
    if (x > -180 && x < 900 && y > 0 && y < 1150) {
      const cool = Math.sin(time * 15)
      const r = (s.expand ? 91 : 75) + cool * 3
      const lit = s.clock - s.lit
      const overlap = dist2(s.pos, s.plan.pads[0]) < 2.68
      const alpha = clamp(lit * 5) * (overlap ? 0.12 : actorOpacity(s, x, y))
      c.save()
      c.globalAlpha = alpha
      const shade = c.createRadialGradient(x, y, 3, x, y, r * 1.37)
      shade.addColorStop(0, 'rgba(255,237,48,.79)')
      shade.addColorStop(0.53, 'rgba(255,124,0,.27)')
      shade.addColorStop(1, 'rgba(255,129,0,0)')
      disc(c, x, y, r * 1.37, shade)
      image(c, 'vfx_light_radial_soft', x, y, r * 2, r * 2, 0, 0.35)
      image(c, 'vfx_flame_furnace', x, y - r * 0.31, r * 1.13, r * 1.21, cool * 0.16, 0.57)
      if (!overlap) flame(c, x, y - r * 0.12, r * 0.68, time)
      if (!s.reduced)
        for (let j = 0; j < 7; j++) {
          const t = (time * 0.81 + j * 0.374) % 1
          star(
            c,
            x + Math.sin(77 * j + t * 3.2) * 24 * (1 - t * 0.54),
            y - 14 - 69 * t,
            1 + (1 - t) * 4.4,
            j % 2 ? mango : '#fffea9',
            4,
            t,
          )
        }
      c.restore()
    }
    const sale = saleBounce(s)
    if (sale > 0) {
      const p = s.project(s.cashBox.x, s.cashBox.z, 1.92)
      c.save()
      c.globalAlpha *= actorOpacity(s, p.x, p.y)
      coin(c, p.x, p.y - (1 - sale) * 28, 13 + sale * 6)
      c.restore()
    }
    const age = s.clock - s.builtAt[s.lastPad]
    if (age >= 0 && age < 0.65 && !s.reduced) {
      const f = s.plan.pads[s.lastPad]
      const base = s.project(f.x, f.z, 0.3)
      const size = 270 * ramp(age / 0.65)
      c.save()
      c.globalAlpha *= actorOpacity(s, base.x, base.y)
      image(c, 'vfx_ring_shockwave', base.x, base.y, size, size * 0.74, 0, 1 - age / 0.65)
      image(
        c,
        'vfx_smoke_cartoon_puff',
        base.x - 44,
        base.y,
        size * 0.42,
        size * 0.42,
        0,
        0.65 * (1 - age / 0.65),
      )
      image(
        c,
        'vfx_smoke_cartoon_puff',
        base.x + 44,
        base.y,
        size * 0.42,
        size * 0.42,
        1,
        0.62 * (1 - age / 0.65),
      )
      c.restore()
    }
  }
  for (const f of s.sparks) {
    if (f.age >= f.life) continue
    projectile(s, f, at)
    const { x, y } = s.project(at.x, at.z, at.y)
    const alpha = c.globalAlpha
    c.globalAlpha *= actorOpacity(s, x, y)
    if (f.path === 'shot') {
      const origin = s.project(f.x, f.z, f.y)
      const aura =
        s.plan.turret === 'ice'
          ? '#23dcff'
          : s.plan.turret === 'chain'
            ? '#ca62fa'
            : s.plan.turret === 'mint'
              ? '#0ce58e'
              : 'rgba(255,102,12,.64)'
      c.globalAlpha = alpha * actorOpacity(s, x, y, origin.x, origin.y)
      line(c, origin.x, origin.y, x, y, aura, 8)
      line(c, origin.x, origin.y, x, y, '#fffb99', 3)
      c.globalAlpha = alpha * actorOpacity(s, x, y)
      star(c, x, y, 12, '#fff8a6', 4, at.yaw)
    } else if (f.path === 'puff') {
      star(c, x, y, at.scale * 19, '#ffef35', 4, at.yaw)
      if (lite && f.kind === 2) coin(c, x, y, at.scale * 14)
    } else if (f.path === 'pay' || f.path === 'cash') {
      star(c, x, y, 6, '#ffffff', 4, at.yaw)
    }
    c.globalAlpha = alpha
  }
  if (s.reduced) return
  const count = s.ctx.quality === 'low' ? 13 : 31
  for (let i = 0; i < count; i++) {
    const x = (i * 167 + time * 15 + 28 * Math.sin(i + time * 0.84)) % 730
    const y = (i * 289 + (26 + (i % 5) * 5) * time) % 1060
    if (y < 131 || (s.lit && x > 120 && x < 600 && y > 265 && y < 966)) continue
    const opacity = c.globalAlpha
    c.globalAlpha *= actorOpacity(s, x, y)
    if (s.plan.theme === 0) {
      // Windborne blossom petals. The fold alternates as each one turns.
      const turn = Math.sin(time * 1.74 + i * 0.67)
      c.save()
      c.translate(x, y)
      c.rotate(turn * 1.36)
      ellipse(c, 0, 0, 3 + 1.6 * turn, 6.1, 'rgba(242,84,128,.67)')
      line(c, 0, 1, 0, -4, '#ffe0cf', 1.5)
      c.restore()
    } else if (s.plan.theme === 1) {
      disc(c, x, y, 2 + (i % 3), 'rgba(204,255,246,.5)', '#14a6b4', 1.7)
      disc(c, x - 1.5, y - 1.3, 1.2, '#ffffff')
    } else if (s.plan.theme === 2) {
      star(c, x, y, 4 + (i % 4), '#fe8729', 5, time * 0.86 + i)
      disc(c, x, y, 1.79, '#ffec78')
    } else if (i % 3 === 0) star(c, x, y, 3.7 + (i % 4), '#ffffff', 4, time * 1.53)
    else disc(c, x, y, 1 + (i % 3), 'rgba(255,255,255,.81)')
    c.globalAlpha = opacity
  }
}
function meter(c: Canvas, x: number, y: number, width: number, fill: number, h: number, color: string) {
  rect(c, x, y, width, h, h * 0.46, '#552142', edge, 3.8)
  if (fill > 0.008) rect(c, x, y, width * fill, h, h * 0.46, color)
  if (fill > 0.15) rect(c, x + 4, y + 2, width * fill - 8, h * 0.32, h * 0.18, 'rgba(255,255,232,.5)')
}
function wallet(c: Canvas, s: Valley, time: number) {
  const gain = saleBounce(s)
  const tint = s.cash > 0 ? '#58ff9d' : snow
  coin(c, 38, 150, 20 + gain * 3)
  const cash = '$' + whole(s.cash)
  const width = Math.min(149, 23 * cash.length)
  text(c, cash, 66 + width * 0.5, 149, 37 + gain * 4, tint, edge, 4.52, width)
  if (s.pack.length || s.helperPower > 0) {
    rect(c, 23, 188, 39, 30, 7, '#e67c23', edge, 3)
    rect(c, 28, 201, 29, 12, 3, '#ffc242', edge, 2.5)
    arc(c, 42, 188, 8, pi, pi * 2, edge, 4)
    text(
      c,
      s.pack.length + '/' + s.limit,
      117,
      203,
      27,
      s.pack.length >= s.limit ? '#ffe658' : snow,
      edge,
      3.8,
      99,
    )
  }
  const remain = Math.ceil(s.timeLeft)
  const clock = Math.floor(remain / 60) + ':' + String(remain % 60).padStart(2, '0')
  const alert = remain <= 16
  const col = alert ? rose : snow
  disc(c, 590, 149, 15, col, edge, 3.9)
  line(c, 590, 140, 590, 149, edge, 3.4)
  line(c, 590, 149, 597, 153, edge, 3.4)
  text(c, clock, 652, 149, alert ? 36 + 2 * Math.cos(time * 12) : 32, col, edge, 4, 95)
  if (s.lit) {
    const danger = s.hp < 46
    flame(c, 536, 203, 34, time)
    meter(c, 554, 193, 142, s.hp / 100, 19, danger ? rose : '#4fea88')
  }
  if (s.axePower > 0 || s.helperPower > 0) {
    let y = 354
    if (s.axePower > 0) {
      blade(c, 40, y, 35, 0.44)
      text(c, Math.ceil(s.axePower) + 's', 90, y, 27, '#ffed54', edge, 3.7, 78)
      y += 45
    }
    if (s.helperPower > 0) {
      catIcon(c, 40, y, 37, '#ffba2a', false, true)
      text(c, Math.ceil(s.helperPower) + 's', 90, y, 27, lime, edge, 3.7, 78)
    }
  }
}
function pressure(c: Canvas, s: Valley, time: number) {
  const boss = s.boss
  if (!s.lit || s.end) return
  if (boss) {
    const shield = s.guarded
    const left = s.rats.reduce((n, r) => n + Number(!r.boss && r.health > 0), 0)
    const title = (s.ctx.ui.harvestBoss || 'BOSS') + (shield ? ' ×' + left : '')
    meter(c, 245, 153, 226, boss.health / boss.max, 27, shield ? '#14cdff' : rose)
    text(c, title, 358, 132, 26, '#ffe96d', edge, 3.5, 121)
    text(c, Math.ceil(boss.health), 358, 166, 22, snow, edge, 2.8, 120)
  } else if (s.rats.some((r) => r.health > 0) && s.wave > 0) {
    const remaining = s.rats.reduce((acc, r) => acc + Number(r.health > 0), 0)
    const pulse = s.reduced ? 1 : 1 + 0.06 * Math.sin(time * 9)
    text(c, '!  ×' + remaining, 358, 157, 33 * pulse, '#ff544c', edge, 4, 174)
  }
  for (const r of s.rats) {
    if (r.health <= 0) continue
    const t = s.clock - r.hit
    const { x, y } = s.project(r.x, r.z, r.boss ? 3.5 : 1.33)
    if (x < -60 || x > 780 || y < 85 || y > 1110) continue
    if (t < 0.105 && !s.reduced) image(c, 'vfx_star_8pt_burst', x, y + 33, 77, 70, r.phase, 1 - t / 0.12)
    if (r.boss && s.guarded) {
      const pos = s.project(r.x, r.z, 1.66 + Math.sin(s.jump * pi) * 2.43)
      const rad = 85 + 4 * Math.cos(time * 4)
      ellipse(c, pos.x, pos.y, rad, rad * 0.86, 'rgba(88,230,255,.16)', '#78fbff', 5)
      arc(c, pos.x, pos.y, rad * 0.93, time * 2, time * 2 + 1.35, '#ebffff', 4)
      const angle = time * 1.85
      for (let i = 0; i < 3; i++)
        star(
          c,
          pos.x + rad * Math.cos(angle + (i * tau) / 3),
          pos.y + rad * 0.86 * Math.sin(angle + (i * tau) / 3),
          9,
          '#f6ffff',
          4,
          angle,
        )
    } else if (r.boss) pointer(c, x, y - 36 + Math.sin(time * 5) * 6, pi / 2, 18, rose)
    else if (r.health < r.max) meter(c, x - 15, y - 10, 30, r.health / r.max, 5, rose)
  }
}
function gesture(c: Canvas, s: Valley, time: number) {
  const j = s.joystick
  if (!s.active) {
    const a = s.reduced ? 0 : 0.5 - 0.5 * Math.cos(time * 3.66)
    const x = 360,
      y = 954
    c.save()
    c.translate(x, y)
    c.scale(1 / s.view.stretch, 1)
    disc(c, 0, 0, 49, 'rgba(36,32,72,.28)', snow, 4)
    line(c, 0, 0, 0, -34 * a, 'rgba(255,254,224,.65)', 14)
    disc(c, 0, -31 * a, 23, '#ffbd18', edge, 4)
    disc(c, -3, -31 * a - 5, 11, '#ffec78')
    c.restore()
    text(c, s.ctx.ui.harvestDrag || '↑', 360, 1031, 29, snow, edge, 4.1, 211)
  } else if (j.held && !s.end) {
    c.save()
    c.translate(j.x, j.y)
    c.scale(1 / s.view.stretch, 1)
    c.globalAlpha = 0.64
    disc(c, 0, 0, 70, 'rgba(24,17,48,.28)', snow, 4.3)
    disc(c, 0, 0, 9, '#ffec97')
    // Knob tracks the full stick vector so visual radius matches sim clamp (95).
    line(c, 0, 0, j.u, j.v, '#ffeb68', 9)
    disc(c, j.u, j.v, 28, '#ffd139', edge, 4)
    disc(c, j.u - 3, j.v - 4, 14, '#fff5ab')
    c.restore()
  } else if (s.auto) {
    const { x, y } = s.project(s.target.x, s.target.z, 0.02)
    ellipse(c, x, y, 16, 11, 'rgba(255,240,108,.43)', snow, 4)
  }
}
export function drawHud(c: Canvas, s: Valley, time: number, lite: boolean) {
  c.save()
  rain(c, s)
  particles(c, s, time, lite)
  if (!lite) whirl(c, s, time)
  buildingMarks(c, s, time)
  direct(c, s, time)
  if (s.stackCount > 0 && !s.end) {
    stack(s, s.stackCount - 1, time, at)
    const { x, y } = s.project(at.x, at.z, at.y + 0.2)
    if (s.pack.length >= s.limit) {
      const ty = clamp(y - 27, 246, 946)
      const tx = ty < 361 ? clamp(x, 220, 500) : clamp(x, 152, 644)
      rect(c, tx - 48, ty - 22, 94, 43, 18, '#fb552c', edge, 4)
      text(c, 'MAX', tx, ty, 30 + 2 * Math.cos(time * 9), '#ffff61', edge, 3, 87)
      image(c, 'vfx_star_4pt_sharp', tx + 44, ty - 12, 27, 27, time * 2)
    }
    if (!s.reduced) {
      const count = s.stackCount >= 23 ? 5 : 3
      for (let j = 0; j < count; j++) {
        const t = (time * 1.15 + j * 0.34) % 1
        const i = Math.floor((s.stackCount - 1) * (1 - 0.79 * t))
        stack(s, i, time, at)
        const p = s.project(at.x, at.z, at.y)
        if (p.y < 141) continue
        const side = j % 2 ? 1 : -1
        const puff = (1 - Math.abs(t * 2 - 1)) * (s.clock - s.lastGather < 0.18 ? 14 : 9)
        const alpha = c.globalAlpha
        c.globalAlpha *= actorOpacity(s, p.x + side * 35, p.y)
        star(c, p.x + side * (33 + 9 * Math.sin(j * 7)), p.y, puff, '#fffbc1', 4, time * 0.7 + j)
        star(c, p.x + side * 35, p.y, puff * 0.64, '#ffffff', 4, time * 2)
        c.globalAlpha = alpha
      }
    }
  }
  if (s.lit && !s.end) pressure(c, s, time)
  wallet(c, s, time)
  gesture(c, s, time)
  c.restore()
}
export function liteBlades(c: Canvas, s: Valley, time: number) {
  whirl(c, s, time)
  for (let i = 0; i < s.axeCount; i++) {
    axe(s, i, time, at)
    const { x, y } = s.project(at.x + Math.sin(at.yaw) * 0.69, at.z + Math.cos(at.yaw) * 0.69, at.y)
    blade(c, x, y, 51 * at.scale, pi - at.yaw)
  }
}
