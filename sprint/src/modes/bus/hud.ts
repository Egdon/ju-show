import type { Canvas } from '../../core/types'
import { disc, image, line, rect, star, text } from '../../paint'
import type { Bus, Ride } from './index'
import { colors } from './level'
import { blankPose, vehicle, type Pose } from './motion'
import { festival } from './festival'
import { bayX, clamp, dockAngle, dockY, PI, smooth, driveTime } from './space'

const edge = '#252744'
function polygon(c: Canvas, points: number[], fill: string, stroke?: string, w = 2) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) {
    if (!i) c.moveTo(points[i], points[i + 1])
    else c.lineTo(points[i], points[i + 1])
  }
  c.closePath()
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = w
    c.lineJoin = 'round'
    c.stroke()
  }
}

function conductor(c: Canvas, bus: Bus, t: number, stretch: number) {
  const head = bus.head
  if (head === undefined) return
  const angry = bus.clock - bus.anger < 0.57
  const sad = bus.statusDanger > 0
  const party = bus.clock - bus.happy < 0.68 || bus.flight.length > 0
  const color = colors[head]
  const jam = angry || sad
  const glow = bus.ctx.reduce ? 0 : Math.sin(t * 5)
  let n = 1
  while (bus.queue[bus.cursor + n] === head) n++
  c.save()
  c.translate(360, 273 + glow * 1.5)
  if (angry && !bus.ctx.reduce) c.rotate(0.06 * Math.sin(t * 38))
  const stroke = jam ? '#eb2843' : edge
  polygon(c, [-46, 17, -42, 46, -18, 22], '#ffffff', stroke, 5)
  rect(c, -68, -24, 136, 51, 24, '#fff', stroke, 4.5)
  polygon(c, [-46, 17, -40, 39, -21, 17], '#fff')
  text(c, '×' + n, 24, 0, 32, edge, undefined, 0, 70)
  c.translate(-34, 0)
  const h = jam ? 1.03 : party ? 1.08 : 1
  c.scale(h / Math.sqrt(stretch), h)
  polygon(c, [-21, -4, -20, -24, -4, -14, 5, -14, 20, -24, 21, -3], color, edge, 3.7)
  rect(c, -24, -17, 48, 38, 19, color, edge, 3.7)
  rect(c, -19, -18, 38, 17, 9, color)
  disc(c, -4, 10, 8, '#fff1d6')
  disc(c, 4, 10, 8, '#fff1d6')
  disc(c, 0, 6, 2.4, edge)
  line(c, -12, -10, -6, -12, 'rgba(255,255,255,.68)', 3)
  for (const d of [-1, 1]) {
    line(c, 10 * d, 9, 14 * d, 9, '#ff9699', 3)
    if (party && !jam) {
      rect(c, d * 10 - 9, -6, 18, 12, 5, edge)
      line(c, d * 10 - 4, -2, d * 10, -4, '#aee8ff', 2.4)
    } else {
      disc(c, d * 10, 0, 4.1, edge)
      disc(c, d * 10 - 1, -1, 1.25, '#fff')
      if (angry) line(c, d * 5, -5, d * 15, -11, edge, 3.7)
      if (sad) line(c, d * 11, 5, d * 11, 12, '#78e5ff', 4)
    }
  }
  if (party && !jam) line(c, -4, -3, 4, -3, edge, 3)
  c.lineWidth = 2.8
  c.strokeStyle = edge
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(-5, 9)
  c.quadraticCurveTo(0, jam ? 2 : 16, 5, 9)
  c.stroke()
  polygon(c, [-10, -16, -13, -27, -5, -23, 0, -31, 5, -23, 14, -27, 10, -16], '#ffd647', '#793b21', 2.4)
  star(c, -1, -21, 4, '#fff7bd', 4)
  c.restore()
}

const _carPose = blankPose()
// Bay paint belongs on the road. Suppress only the markings directly
// under a moving car, so they never print through its roof or seat count.
export function coveredBayLabels(bus: Bus) {
  let mask = 0
  for (const r of bus.rides) {
    if (r.phase !== 'moving' && r.phase !== 'leaving') continue
    const p = vehicle(bus, r, _carPose),
      dy = dockY - p.y
    if (Math.abs(dy) > p.length * 0.6 + 49) continue
    const cos = Math.cos(p.angle),
      sin = Math.sin(p.angle)
    for (let i = 0; i < bayX.length; i++) {
      const dx = bayX[i] - p.x
      if (
        Math.abs(cos * dx - sin * dy) < p.width * 0.55 + 27 &&
        Math.abs(sin * dx + cos * dy) < p.length * 0.54 + 29
      )
        mask |= 1 << i
    }
  }
  return mask
}
function bays(c: Canvas, bus: Bus, t: number) {
  const covered = coveredBayLabels(bus)
  for (const [slot, x] of bayX.entries()) {
    const id = bus.slots[slot]
    const open = slot < bus.capacity
    const occupied = id >= 0 || Boolean(covered & (1 << slot))
    c.save()
    c.translate(x, dockY)
    c.rotate(-dockAngle)
    if (bus.statusDanger > 0 && open && (!occupied || !bus.free)) {
      c.globalAlpha = bus.ctx.reduce ? 0.85 : 0.72 + 0.26 * Math.sin(t * 12)
      rect(c, -44, -69, 88, 138, 9, 'rgba(255,39,80,.11)', '#f2274a', 6)
      c.globalAlpha = 1
    }
    if (!occupied) {
      if (open) {
        const recent = bus.clock - bus.lockedAt < 0.45 && slot === bus.capacity - 1
        text(c, 'P', 0, 0, 46, recent ? '#ffdb50' : '#f3f6fc', '#435b77', 1.8, 68)
        const live = bus.statusDanger > 0 ? '#ff5968' : '#63ffb9'
        rect(c, -17, 48, 34, 8, 4, '#30475e')
        rect(c, -14, 49, 28, 4, 2, live)
      } else {
        rect(c, -39, -62, 78, 126, 8, 'rgba(28,37,65,.31)')
        rect(c, -11, -35, 22, 29, 11, 'rgba(0,0,0,0)', '#35293f', 10)
        rect(c, -11, -35, 22, 29, 11, 'rgba(0,0,0,0)', '#ffe464', 5)
        rect(c, -19, -20, 38, 32, 8, '#ffcc3a', '#38283a', 3)
        line(c, 0, -8, 0, -3, edge, 6)
        disc(c, 0, -9, 4, edge)
        text(c, 'VIP', 0, 31, 21, '#ffe369', edge, 2.7, 61)
      }
    }
    c.restore()
  }
}

function impact(c: Canvas, bus: Bus, r: Ride, p: Pose) {
  if (bus.ctx.reduce) return
  const time = bus.clock
  const hit = time - r.flash,
    bump = time - r.bumped
  if (hit < 0.21 || bump < 0.21) {
    const v = Math.min(hit, bump) / 0.21
    c.save()
    c.globalAlpha = 1 - v
    c.translate(p.x, p.y)
    c.rotate(-p.angle)
    rect(
      c,
      -p.width * 0.52,
      -p.length * 0.51,
      p.width * 1.04,
      p.length * 1.02,
      11,
      'rgba(255,50,68,.29)',
      '#ff3445',
      5,
    )
    for (let i = -1; i <= 1; i++)
      star(c, i * (p.width * 0.47 + v * 19), p.length * 0.39 + 24 * v, 13 - 7 * v, '#fff', 5, v * PI)
    c.restore()
  }
  const reveal = time - r.thaw
  if (reveal < 0.46) {
    const v = reveal / 0.46
    c.save()
    c.globalAlpha = 1 - v
    for (let j = 0; j < 10; j++) {
      const a = j * PI * 0.2 + v
      star(
        c,
        p.x + Math.sin(a) * v * 82,
        p.y + Math.cos(a) * v * 82,
        14 - 7 * v,
        j % 2 ? '#a5edff' : '#fff',
        4,
        a,
      )
    }
    c.restore()
  }
  const clouds = (v: number, x: number, y: number, angle: number, n: number) => {
    if (v < 0 || v > 1) return
    c.save()
    c.translate(x, y)
    c.rotate(-angle)
    for (let j = 0; j < n; j++) {
      const sign = j % 2 ? -1 : 1
      const size = 16 + 32 * Math.sqrt(v) + (j % 3) * 5
      const sx = sign * (17 + v * (28 + j * 5)),
        sy = 15 * ((j % 3) - 1) - v * 9
      image(c, 'vfx_smoke_cartoon_puff', sx, sy, size, size, j + v, 0.85 * (1 - v))
      if (v < 0.56) {
        c.globalAlpha = 0.69 * (1 - v / 0.56)
        disc(c, sx, sy, size * 0.29, '#f7fcff')
        c.globalAlpha = 1
      }
    }
    c.restore()
  }
  if (!r.tow)
    clouds(
      (time - r.launched) / 0.27,
      r.pad.x - Math.sin(r.pad.angle) * r.pad.length * 0.42,
      r.pad.y - Math.cos(r.pad.angle) * r.pad.length * 0.42,
      r.pad.angle,
      4,
    )
  clouds((time - r.arrival) / 0.31, bayX[r.slot], dockY + 25, dockAngle, 6)
  if (r.phase === 'moving' && !r.tow) {
    const u = clamp((time - r.launched) / driveTime)
    c.save()
    c.translate(p.x, p.y)
    c.rotate(-p.angle)
    c.globalAlpha = 0.8 * Math.sin(u * PI)
    const rear = -p.length * 0.48
    for (const s of [-1, 1]) {
      const x = s * p.width * 0.32
      const length = 42 + 37 * Math.sin(u * PI)
      polygon(c, [x - 9, rear, x, rear - length, x + 9, rear], p.color)
      polygon(c, [x - 4, rear, x, rear - length * 0.77, x + 4, rear], '#fffde3')
    }
    c.restore()
  }
  if (r.tow && r.phase === 'moving') {
    const x = p.x,
      y = p.y
    for (const d of [-1, 1]) {
      line(c, x, y - 94, x + d * 27, y - 10, edge, 4)
      line(c, x, y - 94, x + d * 27, y - 10, '#ffe85c', 2)
    }
    rect(c, x - 25, y - 111, 50, 25, 7, '#fdbc26', edge, 3)
    for (const i of [-1, 0, 1]) line(c, x + i * 13 - 3, y - 92, x + i * 13 + 3, y - 105, edge, 5)
  }
  const age = time - r.exit
  if (age < 0.63) {
    const v = age / 0.63
    c.save()
    c.globalAlpha = 1 - v * v
    for (let j = 0; j < 14; j++) {
      const a = j * 2.39,
        d = (50 + 38 * (j % 3)) * Math.sqrt(v)
      const x = bayX[r.slot] + d * Math.sin(a),
        y = dockY - 0.7 * d * Math.cos(a) - 224 * v + 253 * v * v
      c.save()
      c.translate(x, y)
      c.rotate(a + v * 9)
      rect(c, -4, -8, 8, 15, 1, colors[j % colors.length])
      c.restore()
    }
    if (r.phase === 'leaving') {
      for (let i = 1; i <= 7; i++) {
        const x = p.x - i * 22
        if (x < bayX[r.slot] - 9) continue
        star(c, x, p.y + Math.sin(i * 5 + age * 26) * 25, 17 - i * 1.5, i % 2 ? '#ffe454' : '#fffbd3', 4)
      }
    }
    c.restore()
  }
}

function tag(c: Canvas, bus: Bus, r: Ride, p: Pose) {
  const lot = r.phase === 'lot'
  if (r.phase === 'leaving' || p.size < 0.44) return
  const mystery = lot && r.car.mystery
  const jam = lot && bus.clock - r.bumped < 0.17
  const width = p.width,
    len = p.length
  const seatCount = r.seats + r.inAir
  const v = bus.ctx.reduce ? 0 : Math.sin(PI * clamp((bus.clock - r.filled) / 0.138))
  c.save()
  c.translate(p.x, p.y)
  c.scale(p.size, p.size)
  if (lot) {
    const ice = bus.ice(r.car)
    const stack = bus.city.tiles[r.car.tile].stack.length - r.car.depth - 1
    const size = clamp(Math.min(width * 0.61, len * 0.257), 18, 39)
    const tint = jam ? '#ff9d9e' : '#fff'
    const roofW = clamp(Math.min(width * (width < 59 ? 0.54 : 0.475), len * 0.265), 16, 44),
      roofH = roofW * 1.04
    c.save()
    c.rotate(-p.angle)
    if (ice) {
      rect(c, -width * 0.52, -len * 0.52, width * 1.04, len * 1.04, 10, 'rgba(121,225,255,.58)', '#e1f9ff', 4)
      line(c, -width * 0.38, -len * 0.39, -width * 0.2, -len * 0.06, '#d1f8ff', 5)
      line(c, width * 0.21, -len * 0.32, width * 0.37, -len * 0.03, '#d1f8ff', 3)
    }
    c.translate(0, len * 0.216)
    const w = roofW * 0.52,
      h = roofH * 0.5
    polygon(
      c,
      [
        -w * 0.43,
        -h,
        w * 0.43,
        -h,
        w * 0.43,
        -h * 0.12,
        w,
        -h * 0.12,
        0,
        h,
        -w,
        -h * 0.12,
        -w * 0.43,
        -h * 0.12,
      ],
      tint,
      edge,
      clamp(roofW * 0.083, 2, 3.2),
    )
    c.restore()
    const ox = -Math.sin(p.angle) * len * 0.162,
      oy = -Math.cos(p.angle) * len * 0.162
    text(
      c,
      mystery ? '?' : seatCount,
      ox,
      oy,
      size,
      mystery ? '#ffed71' : '#fff',
      edge,
      clamp(size * 0.114, 2.3, 4.3),
      Math.min(width * 0.84, len * 0.4),
    )
    if (stack || ice) {
      const d = clamp(Math.min(r.pad.w, r.pad.h) * 0.204, 11, 18)
      const x = r.pad.w * 0.46 - d * 0.38,
        y = -r.pad.h * 0.44 + d * 0.47
      disc(c, x, y, d, ice ? '#72e4ff' : '#ffe04c', edge, 2.5)
      text(c, ice || stack, x, y, d * 1.37, edge, undefined, 0, d * 1.65)
      if (ice) star(c, x - d * 0.82, y - d * 0.6, d * 0.77, '#f7ffff', 6)
    }
  } else {
    const size = (r.phase === 'docked' ? 38 : 28) * (1 + 0.24 * v)
    text(c, seatCount, 0, 0, size, v > 0.4 ? '#ffef70' : '#fff', edge, 4, 61)
  }
  c.restore()
}

function cue(c: Canvas, bus: Bus, t: number) {
  if (bus.ctx.level.index !== 1 || bus.rides.some((r) => r.phase !== 'lot')) return
  const r = bus.suggested
  if (!r) return
  const pulse = bus.ctx.reduce ? 0.55 : (1 + Math.sin(t * 6)) * 0.5
  const { x, y, w, h } = r.pad
  c.save()
  c.translate(x, y)
  rect(c, -w * 0.495, -h * 0.495, w * 0.99, h * 0.99, 17, 'rgba(255,248,152,.05)', '#925122', 6)
  rect(c, -w * 0.495, -h * 0.495, w * 0.99, h * 0.99, 17, 'rgba(255,248,152,.05)', '#ffe650', 3 + 2 * pulse)
  const flip = x > 545 ? -1 : 1
  c.scale(flip, 1)
  c.translate(w * 0.32 + 6 * pulse, h * 0.24 + 5 * pulse)
  c.rotate(y > 914 ? -0.9 : -0.45)
  c.beginPath()
  c.moveTo(-5, 26)
  c.lineTo(-5, 3)
  c.bezierCurveTo(-5, -6, 7, -7, 7, 3)
  c.lineTo(7, 17)
  c.quadraticCurveTo(14, 13, 18, 20)
  c.quadraticCurveTo(25, 16, 29, 24)
  c.quadraticCurveTo(40, 20, 39, 35)
  c.quadraticCurveTo(39, 47, 30, 54)
  c.lineTo(3, 54)
  c.lineTo(-16, 34)
  c.bezierCurveTo(-24, 26, -14, 20, -6, 30)
  c.closePath()
  c.fillStyle = '#fff'
  c.fill()
  c.strokeStyle = edge
  c.lineWidth = 3.8
  c.stroke()
  rect(c, 1, 51, 32, 12, 4, '#ffbc37', edge, 3.6)
  for (const a of [-0.9, 0, 0.9])
    line(c, Math.sin(a) * 12, -Math.cos(a) * 12, Math.sin(a) * 20, -Math.cos(a) * 20, '#fff', 3)
  c.restore()
}

export function headsUp(bus: Bus, c: Canvas, stretch = 1) {
  c.save()
  const t = bus.ctx.reduce ? 0 : bus.clock
  festival(bus, c, t)
  bays(c, bus, t)
  conductor(c, bus, t, stretch)
  if (!bus.ctx.reduce && bus.progress > 0.52) {
    // Only paint on cleared ground. Each departing car uncovers a little
    // more of the gilded wreath without hiding the remaining directions.
    c.save()
    c.globalAlpha = smooth((bus.progress - 0.52) / 0.3)
    for (let i = 0; i < 10; i++) {
      const angle = i * PI * 0.2 + t * 0.63
      const x = 360 + Math.sin(angle) * 140,
        y = 820 + Math.cos(angle) * 116
      if (
        bus.rides.some(
          (r) =>
            bus.visible(r) &&
            Math.abs(r.pad.x - x) < r.pad.w * 0.5 + 8 &&
            Math.abs(r.pad.y - y) < r.pad.h * 0.5 + 8,
        )
      )
        continue
      const pulse = Math.max(0, Math.sin(t * 6 + i * 2.73))
      star(c, x, y, 3 + 10 * pulse, '#ffe581', 4, angle)
      star(c, x, y, 1 + 6 * pulse, '#fff', 4, angle)
    }
    c.restore()
  }
  if (!bus.ctx.reduce && bus.clock - bus.blasted < 0.42) {
    const v = smooth((bus.clock - bus.blasted) / 0.42)
    image(c, 'vfx_ring_shockwave', 356, 273, 40 + 430 * v, 30 + 260 * v, t, 1 - v)
  }
  for (const r of bus.rides) {
    if ((r.phase === 'lot' && !bus.visible(r)) || (r.phase === 'gone' && bus.clock - r.exit >= 0.63)) continue
    const p = vehicle(bus, r, _carPose)
    impact(c, bus, r, p)
    if (r.phase !== 'gone') tag(c, bus, r, p)
  }
  cue(c, bus, t)
  c.restore()
}
