import { seasonFor } from '../../core/config'
import type { Canvas } from '../../core/types'
import { disc, line, rect, shadow, star } from '../../paint'
import type { Game } from './index'

const { sin, cos, PI } = Math
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const amber = '#ffd55e',
  cinnabar = '#bf2736',
  teak = '#4c1d40'

function wash(c: Canvas, y: number, h: number, top: string, bottom: string) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  return g
}
function beacon(c: Canvas, x: number, y: number, r: number, on: boolean) {
  line(c, x, y + r * 0.85, x, y + r * 1.62, on ? amber : cinnabar, r * 0.22)
  if (on) disc(c, x, y, r * 1.83, '#ffdb612b')
  disc(c, x, y, r, on ? '#ff681e' : '#b53555', on ? '#ffe075' : '#f37d36', 2)
  line(c, x - r * 0.51, y - r * 0.84, x + r * 0.51, y - r * 0.84, amber, 3)
  line(c, x - r * 0.51, y + r * 0.84, x + r * 0.51, y + r * 0.84, '#bb3733', 3)
  if (on) line(c, x - r * 0.35, y - r * 0.46, x - r * 0.35, y + r * 0.19, '#fff2b4', r * 0.21)
}

function tower(c: Canvas, x: number, y: number, roof: string, lights: number, snow: boolean, time: number) {
  for (let floor = 0; floor < 3; floor++) {
    const w = 83 - floor * 11,
      base = y - 66 * floor,
      on = floor < lights
    rect(c, x - w * 0.68, base - 65, w * 1.36, 65, 4, teak)
    for (const d of [-1, 0, 1]) {
      const a = x + d * w * 0.41
      rect(c, a - w * 0.15, base - 54, w * 0.3, 41, 3, on ? '#ffca5a' : '#375482')
      line(c, a, base - 54, a, base - 11, on ? '#ff8734' : '#1c3459', 3)
      if (on) line(c, a - w * 0.1, base - 49, a + w * 0.1, base - 49, '#fff2ac', 4)
    }
    for (const d of [-1, 1]) rect(c, x + d * w * 0.62 - 5, base - 62, 10, 61, 3, cinnabar)
    rect(c, x - w * 0.7, base - 10, w * 1.4, 9, 1, '#bd4a2d')
    c.beginPath()
    c.moveTo(x - w, base - 80)
    c.quadraticCurveTo(x - w * 0.7, base - 61, x, base - 102)
    c.quadraticCurveTo(x + w * 0.7, base - 61, x + w, base - 80)
    c.quadraticCurveTo(x + w * 0.8, base - 41, x, base - 55)
    c.quadraticCurveTo(x - w * 0.8, base - 41, x - w, base - 80)
    c.fillStyle = roof
    c.fill()
    c.strokeStyle = snow ? '#f0fbff' : '#f0ab37'
    c.lineWidth = snow ? 6 : 3
    c.stroke()
    beacon(c, x - w * 0.78, base - 35 + sin(time * 2 + x) * 3, 9, on)
    beacon(c, x + w * 0.78, base - 35 + cos(time * 2 + x) * 3, 9, on)
  }
  line(c, x, y - 233, x, y - 254, amber, 5)
  star(c, x, y - 254, 12, lights === 3 ? '#fffacd' : amber, 4)
}

function vinylStudio(game: Game, c: Canvas) {
  c.save()
  // Calm deep slate-teal studio sweep with soft radial tabletop glow
  c.fillStyle = wash(c, 0, 1280, '#172b38', '#0e1b24')
  c.fillRect(-1700, -950, 4200, 3200)
  const glow = c.createRadialGradient(360, 610, 40, 360, 650, 560)
  glow.addColorStop(0, 'rgba(62, 114, 134, 0.42)')
  glow.addColorStop(0.55, 'rgba(30, 62, 78, 0.16)')
  glow.addColorStop(1, 'rgba(12, 22, 31, 0)')
  c.fillStyle = glow
  c.fillRect(-600, 0, 1920, 1280)
  // Soft studio cyclorama desk floor
  c.fillStyle = wash(c, 840, 480, '#142632', '#0b161e')
  c.fillRect(-1700, 840, 4200, 1100)

  // Two-tier brushed-metal & matte-ivory circular vinyl display turntable
  c.translate(360, 936)
  c.scale(1, 0.3)
  // Soft studio contact shadow underneath pedestal
  disc(c, 0, 64, 345, 'rgba(5, 11, 17, 0.44)')
  disc(c, 0, 54, 318, 'rgba(6, 13, 20, 0.35)')
  // Tier 1: weighted brushed-metal base
  disc(c, 0, 40, 306, '#243544')
  disc(c, 0, 26, 310, '#8ba0b0', '#b7c7d4', 3)
  disc(c, 0, 17, 294, '#1a2733')
  // Tier 2: rotating matte-ivory vinyl platter
  disc(c, 0, 10, 288, '#ccd6df')
  disc(c, 0, 0, 280, '#f4efe4', '#ffffff', 4)
  disc(c, 0, 0, 246, '#e6dfd1', '#d6c8b2', 3)
  // Rotating rim tick notches synced to toy yaw
  const yaw = game.m.yaw
  for (let i = 0; i < 24; i++) {
    const a = yaw + (i * PI * 2) / 24
    const major = i % 6 === 0
    const r0 = major ? 248 : 256,
      r1 = 272
    line(
      c,
      r0 * cos(a),
      r0 * sin(a),
      r1 * cos(a),
      r1 * sin(a),
      major ? '#d4a94f' : '#9aa6b2',
      major ? 6 : 3,
    )
  }
  shadow(c, 0, 3, 224, 194)
  c.restore()
}

export function canal(game: Game, c: Canvas, clock: number) {
  if ((game.ctx.theme ?? 'vinyl') === 'vinyl') {
    vinylStudio(game, c)
    return
  }
  const art = seasonFor(game.ctx.level)
  const time = game.ctx.reduce ? 0 : clock
  const p = game.progress
  const roof = hex(art.roof),
    haze = hex(art.haze)
  c.save()
  c.fillStyle = wash(c, 0, 631, hex(art.sky), haze)
  c.fillRect(-1700, -950, 4200, 1800)
  const moonX = 562 - 130 * p,
    moonY = 366 - 29 * p
  disc(c, moonX, moonY, 103, '#fff8bf36')
  disc(c, moonX, moonY, 71, art.night ? '#ffedb0' : '#fff3a5')
  if (art.night) disc(c, moonX + 21, moonY - 18, 61, '#3c3c88')
  for (let i = 0; i < 3; i++) {
    c.beginPath()
    c.moveTo(-1700, 780)
    for (let j = -9; j < 16; j++) {
      const x = 165 * j + 46 * i,
        y = 515 + 53 * i + sin(j * 4 + i * 2) * 58
      c.quadraticCurveTo(x - 69, y - 103, x, y)
    }
    c.lineTo(2700, 780)
    c.closePath()
    c.fillStyle = ['#7d87a73d', '#4959a147', '#20346761'][i]
    c.fill()
  }
  for (let j = 0; j < 17; j++) {
    const x = ((j * 197) % 815) - 41 + 7 * sin(time * 1.3 + j)
    const y = 308 + ((j * 229) % 267) + 5 * cos(time + j)
    if (art.night) star(c, x, y, 4 + (j % 4), '#f2faff', 6)
    else disc(c, x, y, 3 + (j % 3), hex(art.bloom))
  }
  c.fillStyle = wash(c, 654, 640, hex(art.water), art.night ? '#11133c' : '#144675')
  c.fillRect(-1700, 654, 4200, 1850)
  for (let j = 0; j < 2; j++) {
    c.beginPath()
    c.moveTo(-1200, 678 - j * 26)
    c.quadraticCurveTo(360, 346 - j * 27, 1920, 678 - j * 26)
    c.strokeStyle = j ? '#ffbe58' : cinnabar
    c.lineWidth = j ? 6 : 47
    c.stroke()
  }
  for (const side of [-1, 1]) {
    const x = 360 + side * 302
    const lights = Math.min(3, Math.floor(p * 6 + (side === -1 ? 1 : 0)) >> 1)
    tower(c, x, 659, roof, lights, art.night, time)
    tower(c, x + side * 295, 604, roof, lights, art.night, time)
    for (let j = 0; j < 5; j++) {
      const q = x + side * (j * 42 - 78),
        r = 25 + ((j * 37) % 22)
      disc(c, q, 638, r, hex(art.leaves))
      disc(c, q - side * 6, 626, r * 0.61, hex(art.bloom))
    }
    rect(c, x - 163, 656, 326, 14, 6, roof)
    for (let j = 0; j < 18; j++) {
      const y = 677 + j * 17
      const u = x + 23 * sin(j * 71 + time * 1.6)
      const length = 16 + 24 * cos(j * 6.8) ** 2
      line(c, u - length, y, u + length, y, j < lights * 5 ? '#ffdf937c' : '#20356847', 6)
      line(c, u + side * 37, y + 5, u + side * 86, y + 5, '#d1fffe61', 2)
    }
    for (let i = 0; i < 4; i++) {
      const a = x - side * (i % 2 ? 19 : -21),
        v = 748 + i * 69 + sin(time * 1.9 + i) * 5
      line(c, a - 19, v + 21, a + 19, v + 21, '#e3fff978', 3)
      if (i * 2 + (side === -1 ? 0 : 1) < p * 8) beacon(c, a, v, 13, true)
    }
  }
  c.translate(360, 936)
  c.scale(1, 0.29)
  disc(c, 0, 43, 299, '#152549')
  disc(c, 0, 24, 299, '#cf6327')
  disc(c, 0, 16, 299, amber)
  disc(c, 0, 0, 299, roof, '#fff5b8', 6)
  disc(c, 0, 0, 275, art.night ? '#253a6b' : '#196680', '#5fd0c5', 7)
  for (let i = 0; i < 19; i++) {
    const a = (i * PI) / 18
    disc(c, 287 * cos(a), 287 * sin(a), i < p * 19 ? 9 : 6, i < p * 19 ? '#fff5b6' : '#83cad0')
  }
  shadow(c, 0, 3, 236, 205)
  c.restore()
}
