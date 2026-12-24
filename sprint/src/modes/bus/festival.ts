import type { Canvas } from '../../core/types'
import type { Bus } from './index'
import { seasonFor, type Season } from '../../core/config'
import { disc, line, rect, star } from '../../paint'
import { hex } from './street'
import { ferryPose } from './ferry'
import { onTrack, PI, smooth, trackLength } from './space'

function lantern(c: Canvas, x: number, y: number, r: number, t: number, gold: boolean, art: Season) {
  c.save()
  c.translate(x, y)
  c.rotate(0.11 * Math.sin(t * 2 + x))
  c.scale(r / 12, r / 12)
  disc(c, 0, 0, 22, art.night ? 'rgba(255,170,52,.21)' : 'rgba(255,173,67,.12)')
  disc(c, 0, 0, 17, 'rgba(255,223,108,.23)')
  line(c, 0, 7, 0, 17, '#a43120', 3)
  line(c, 0, 8, 0, 15, '#ffda65', 1.4)
  rect(c, -5, -11, 10, 22, 2, '#933729')
  const body = gold ? '#ffb833' : '#f43e36'
  disc(c, 0, 0, 11, body, '#93272d', 1.7)
  c.scale(0.62, 1)
  disc(c, 0, 0, 10, gold ? '#ffe169' : '#fe7f32', '#ffca63', 1.4)
  c.scale(1 / 0.62, 1)
  line(c, -4, -10, 4, -10, '#ffe279', 2)
  line(c, -4, 10, 4, 10, '#ffe279', 2)
  disc(c, -3, -3, 2.4, '#fffad6')
  c.restore()
}

function flower(c: Canvas, x: number, y: number, r: number, art: Season, spin: number) {
  c.save()
  c.translate(x, y)
  c.rotate(spin)
  if (art.night) {
    for (let i = 0; i < 6; i++) {
      line(c, 0, 0, r, 0, '#e5ffff', r * 0.23)
      line(c, r * 0.52, 0, r * 0.74, -r * 0.24, '#fcffff', r * 0.13)
      c.rotate(PI / 3)
    }
  } else if (art.index === 2) {
    for (let i = -1; i <= 1; i++) {
      star(c, i * r * 0.5, Math.abs(i) * r * 0.3, r * 0.75, i === 0 ? '#ffb325' : '#ff7225', 4, i * 0.65)
    }
  } else {
    const tint = art.index === 1 ? '#ff81b9' : '#fff2ed'
    for (let i = 0; i < 5; i++) {
      disc(c, 0, -0.55 * r, 0.45 * r, tint, '#ffa2a6', 0.5)
      c.rotate(PI * 0.4)
    }
    disc(c, 0, 0, r * 0.27, '#ffd02d')
  }
  c.restore()
}

// Confine decoration to the dock edge or the already clear part of the
// procession. No overlay can suggest that a lantern is a waiting passenger.
export function festival(bus: Bus, c: Canvas, t: number) {
  const art = seasonFor(bus.ctx.level)
  const fish = ferryPose(bus.progress, t)
  c.save()
  c.globalAlpha *= 0.72
  const p = { x: 0, y: 0, size: 0, heading: 0 }
  const leave = Math.min(bus.queueOffset / bus.queue.length, bus.progress)
  for (let i = 0; i < 20; i++) {
    const offset = (i + 0.68) / 20
    const open = smooth((leave - offset - 0.018) * 30)
    if (open < 0.035) break
    onTrack((1 - offset) * trackLength, 0, p)
    if (((p.x - fish.x) / (89 * fish.size)) ** 2 + ((p.y - fish.y) / (60 * fish.size)) ** 2 < 1) continue
    const r = (10 + 1.6 * Math.sin(t * 3 + i)) * open
    const y = Math.max(124, p.y - 7 + 3 * Math.sin(i + t * 3))
    if (i % 3 === 1) flower(c, p.x, y, r + 2, art, t * 0.62 + i)
    else lantern(c, p.x, y, r, t, i % 2 === 0, art)
  }
  for (const s of [-1, 1]) {
    const at = (x: number) => (s < 0 ? x : 720 - x)
    for (let j = 0; j < 4; j++) {
      const x = at(9 + 20 * j),
        y = j % 2 ? 103 : 118
      if (y >= 110) flower(c, x, y, 8 - j * 0.6, art, j + 0.2 * Math.sin(t))
      flower(
        c,
        s < 0 ? 98 + j * 6 : 462 + j * 5,
        s < 0 ? 324 + j * 5 : 242 + j * 2,
        s < 0 ? 6 : 3,
        art,
        j + t * 0.2,
      )
    }
    for (let j = 0; j < 3; j++) {
      const phase = (0.22 * j + t * 0.19) % 1
      const x = at(6 + 20 * phase + 3 * Math.sin(PI * 2 * phase + j))
      const y = 161 + 135 * phase
      flower(c, x, y, 5 + 2 * j, art, j + t * 1.2)
    }
    const charge = Math.min(4, Math.floor(bus.progress * 5 + 1e-6))
    for (let i = 0; i < charge; i++) {
      const y = 960 - i * 89 + Math.sin(t * 2 + i) * 2
      lantern(c, at(15), y, 11, t, i % 2 === 0, art)
    }
  }
  if (fish.sail > 0.03) {
    for (let j = 0; j < 8; j++) {
      const a = j * PI * 0.25 + t * 0.58
      const x = fish.x + Math.cos(a) * 86 * fish.size,
        y = fish.y + Math.sin(a) * 53 * fish.size
      const pulse = Math.max(0, Math.cos(6 * t + j * 2.1))
      if (pulse < 0.1 || y < 321 || x < 622 || y > 362) continue
      star(c, x, y, (2 + 4 * pulse) * fish.sail, art.night ? '#fff9b5' : '#ffda52', 4, a)
      star(c, x, y, (1 + 2 * pulse) * fish.sail, '#fff', 4, a)
    }
  }
  c.restore()
}

// Match the same landmarks in the no-WebGL fallback.
export function liteHarbor(c: Canvas, bus: Bus) {
  const t = bus.ctx.reduce ? 0 : bus.clock
  const art = seasonFor(bus.ctx.level)
  for (const x of [56, 520]) {
    c.save()
    c.translate(x, x === 56 ? 334 : 238)
    if (x !== 56) c.scale(0.61, 0.61)
    for (const s of [-1, 1]) {
      line(c, s * 25, -6, s * 25, 17, '#7b3341', 8)
      line(c, s * 25, -6, s * 25, 17, '#dd4728', 4)
      lantern(c, s * 35, 4, 8, t, false, art)
    }
    c.beginPath()
    c.moveTo(-50, -29)
    c.quadraticCurveTo(-25, -16, 0, -48)
    c.quadraticCurveTo(25, -16, 50, -29)
    c.lineTo(40, -8)
    c.quadraticCurveTo(0, 4, -40, -8)
    c.closePath()
    c.fillStyle = hex(art.roof)
    c.fill()
    c.strokeStyle = '#ffcf67'
    c.lineWidth = 4
    c.stroke()
    disc(c, 0, -46, 5, '#ffe98d')
    c.restore()
  }
  flower(c, 202, 226, 16 + 10 * smooth(bus.progress / 0.52), art, 0.39)
  const f = ferryPose(bus.progress, t)
  c.save()
  c.globalAlpha *= 0.89
  c.translate(f.x, f.y)
  c.scale(f.size, f.size)
  c.rotate(-f.angle)
  for (const s of [-1, 1]) {
    c.beginPath()
    c.moveTo(34, 0)
    c.quadraticCurveTo(59, 38 * s, 92, 30 * s + Math.sin(t * 4) * 7)
    c.quadraticCurveTo(67, 0, 34, 0)
    c.closePath()
    c.fillStyle = '#ff852a'
    c.fill()
    c.lineWidth = 2
    c.strokeStyle = '#ffce49'
    c.stroke()
  }
  c.scale(1, 0.74)
  const paint = c.createLinearGradient(0, -49, 0, 49)
  paint.addColorStop(0, '#ff9e2a')
  paint.addColorStop(0.68, '#ff5223')
  paint.addColorStop(1, '#ffe796')
  disc(c, 0, 0, 48, paint, '#f9a423', 3)
  c.scale(1, 1 / 0.74)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      c.beginPath()
      c.arc(i * 11 - 4, j * 13 - 8, 6.5, -1.5, 1.5)
      c.strokeStyle = '#ffe887'
      c.stroke()
    }
  disc(c, -26, -4, 11, '#fff0ce', '#941d24', 2)
  disc(c, -28, -4, 8, '#271634')
  disc(c, -30, -7, 3, '#fff')
  disc(c, -48, 3, 5, '#f54c32')
  star(c, -12, -34, 21, '#ffd52c')
  c.restore()
}
