import type { Board, Canvas, Stage } from '../../core/types'
import { disc, line, rect, shadow } from '../../paint'
import type { Bus } from './index'
import { colors } from './level'
import { flyer, vehicle, type Pose } from './motion'
import type { Seat } from './space'
import { createScene } from './scene'
import { headsUp } from './hud'
import { roadbed } from './street'
import { liteHarbor } from './festival'

export function mount(bus: Bus, k: Stage): Board {
  const sync = createScene(bus, k)
  sync()
  return { sync, hud: (c) => headsUp(bus, c, k.stretch) }
}

function van(c: Canvas, p: Pose, type: number) {
  if (p.size <= 0.005) return
  const { width: w, length: h } = p
  c.save()
  c.translate(p.x, p.y)
  c.rotate(-p.angle)
  c.scale(p.size, p.size)
  shadow(c, w * 0.09, h * 0.077, w * 0.59, h * 0.58)
  // Lite fallback mirrors WebGL brake nod / drift roll.
  c.rotate(p.pitch)
  c.transform(1, 0, Math.tan(p.roll || 0) * 0.35, 1, 0, 0)
  c.scale(1, p.squeeze)
  const edge = '#283047'
  for (const d of [-1, 1]) {
    for (const i of [-1, 1])
      rect(c, d * w * 0.45 - w * 0.09, i * h * 0.31 - h * 0.085, w * 0.18, h * 0.17, w * 0.05, '#252636')
  }
  const r = w * 0.226
  rect(c, -w * 0.5, -h * 0.5 + 6, w, h, r, '#282a42', edge, 3)
  rect(c, -w * 0.5, -h * 0.5, w, h, r, p.color, edge, 2.6)
  const shine = c.createLinearGradient(-w * 0.5, 0, w * 0.5, 0)
  shine.addColorStop(0, 'rgba(255,255,255,.51)')
  shine.addColorStop(0.3, 'rgba(255,255,255,.10)')
  shine.addColorStop(0.73, 'rgba(24,12,52,.04)')
  shine.addColorStop(1, 'rgba(24,12,52,.36)')
  rect(c, -w * 0.5 + 1, -h * 0.5, w - 2, h, r, shine)
  rect(c, -w * 0.42, -h * 0.36, w * 0.84, h * 0.66, w * 0.15, '#17273f')
  rect(c, -w * 0.37, h * 0.1, w * 0.74, h * 0.16, w * 0.07, '#427499')
  const rear = type === 3 ? 0.45 : 0.29
  rect(c, -w * 0.36, -h * rear, w * 0.72, h * (rear + 0.11), w * 0.095, p.color, 'rgba(26,25,54,.4)', 1.8)
  rect(c, -w * 0.36, -h * rear, w * 0.72, h * (rear + 0.11), w * 0.095, shine)
  line(c, -w * 0.29, -h * rear + 3, w * 0.22, -h * rear + 3, 'rgba(255,255,255,.62)', 2.4)
  for (const d of [-1, 1]) {
    rect(c, d * w * 0.31 - w * 0.093, h * 0.38, w * 0.186, h * 0.066, w * 0.04, '#fff6b1')
    rect(c, d * w * 0.31 - w * 0.074, -h * 0.468, w * 0.148, h * 0.043, w * 0.02, '#ff394c')
  }
  if (type === 4) {
    rect(c, -w * 0.23, -h * 0.36, w * 0.23, h * 0.065, 2, '#ff3a60', '#fafbff', 1.6)
    rect(c, 0, -h * 0.36, w * 0.23, h * 0.065, 2, '#2382ff', '#fafbff', 1.6)
  }
  c.restore()
}

function kitten(c: Canvas, p: Seat, color: string, t: number, id: number, jump = false) {
  c.save()
  const wave = Math.sin(t * 6 + id * 0.86)
  c.translate(p.x, p.y - wave * p.size * 0.026)
  const size = p.size * 0.03
  c.scale(size, size * (1 + wave * 0.04))
  c.rotate(jump ? p.heading : 0.09 * Math.sin(p.heading) + 0.062 * wave)
  const dark = '#362145',
    milk = '#fff1da'
  shadow(c, 1, 13, 14, 6)
  disc(c, 0, 7, 9, color, dark, 1.5)
  for (const s of [-1, 1]) {
    disc(c, s * 5, 13 + s * wave, 3.6, milk, dark, 1.3)
    c.beginPath()
    c.moveTo(2 * s, -9)
    c.quadraticCurveTo(s * 12, -22, s * 13, -13)
    c.lineTo(s * 13, -5)
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.strokeStyle = dark
    c.lineWidth = 1.7
    c.stroke()
    disc(c, s * 10, -11, 2.1, '#ffa39a')
  }
  c.scale(1, 0.81)
  disc(c, 0, -2, 14.3, color, dark, 1.5)
  c.scale(1, 1 / 0.81)
  for (const s of [-1, 1]) {
    disc(c, 3 * s, 3.6, 4.4, milk)
    disc(c, s * 5.5, -2, 2.4, dark)
    disc(c, s * 5.5 - 0.52, -3, 0.85, '#fff')
  }
  disc(c, 0, 1.9, 1.55, dark)
  line(c, -7, -8, -3, -9, 'rgba(255,255,255,.61)', 1.9)
  c.restore()
}
export function drawLite(bus: Bus, c: Canvas, _time: number) {
  c.save()
  roadbed(
    bus,
    (color, x, y, a, b, u, v, m, n) => {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(a, b)
      c.lineTo(u, v)
      c.lineTo(m, n)
      c.closePath()
      c.fillStyle = color
      c.fill()
    },
    true,
  )
  liteHarbor(c, bus)
  // Grade the recessed scenery before drawing the kittens, cars and HUD.
  const haze = c.createLinearGradient(0, 90, 0, 375)
  haze.addColorStop(0, 'rgba(54,78,108,.46)')
  haze.addColorStop(1, 'rgba(46,63,86,.24)')
  c.fillStyle = haze
  c.fillRect(-650, -820, 2020, 1195)
  const p: Seat = { x: 0, y: 0, size: 0, heading: 0 }
  for (let i = bus.queue.length - 1; i >= bus.cursor; i--) {
    bus.layout.place(p, i, bus.queueOffset, bus.ctx.reduce ? 0 : bus.clock)
    kitten(c, p, colors[bus.queue[i]], bus.ctx.reduce ? 0 : bus.clock, i)
  }
  for (const r of bus.rides) if (bus.visible(r) || r.phase === 'docked') van(c, vehicle(bus, r), r.car.type)
  for (const r of bus.rides)
    if (r.phase === 'moving' || r.phase === 'leaving') van(c, vehicle(bus, r), r.car.type)
  for (const cat of bus.flight)
    kitten(c, flyer(bus, cat), colors[cat.color], bus.ctx.reduce ? 0 : bus.clock, cat.car, true)
  headsUp(bus, c)
  c.restore()
}
