import type { Canvas } from '../../core/types'
import { disc, image, line, rect, shadow, star } from '../../paint'
import { clamp, pi, shop, tau, type Material, type Valley } from './sim'
import {
  css,
  actorOpacity,
  grantColor,
  popScale,
  projectile,
  radius,
  running,
  saleBounce,
  stack,
  terrains,
  visual,
} from './motion'
import { seasonFor } from '../../core/config'
import { lanternPose } from './market'
import { catIcon, coin, drawHud, edge, ellipse, liteBlades } from './hud'

const point = visual()
const at = { x: 0, y: 0 }
const fish = { x: 0, y: 0, z: 0 }
function unit(s: Valley, x: number, z: number) {
  const first = s.project(x, z, 0.02, at).x
  return s.project(x + 1, z, 0.02, at).x - first
}
function terrain(c: Canvas, s: Valley, time: number) {
  const col = terrains[s.plan.theme]
  const g = c.createLinearGradient(0, 0, 0, 1320)
  g.addColorStop(0, css(col.fringe))
  g.addColorStop(0.44, css(col.field))
  g.addColorStop(1, css(col.frost))
  c.fillStyle = g
  c.fillRect(0, 0, 720, 1280)
  for (let i = 0; i < 140; i++) {
    const { x, y } = s.project(((i * 12.37) % 28) - 14, ((i * 5.7) % 28) - 14)
    if (x < 0 || x > 720 || y < 0 || y > 1280) continue
    ellipse(c, x, y, 4 + (i % 9), 2 + (i % 3), 'rgba(54,78,139,.13)')
    ellipse(c, x + 2, y - 3, 4 + (i % 9), 1 + (i % 3), 'rgba(255,255,255,.25)')
  }
  if (!s.lit) return
  const r = radius(s)
  const { x, y } = s.project(0, 0)
  const m = unit(s, 0, 0)
  const field = c.createRadialGradient(x, y, 0.1, x, y, r * m + 0.1)
  field.addColorStop(0, '#ffc16a')
  field.addColorStop(0.57, css(col.camp))
  field.addColorStop(0.92, '#a4643a')
  field.addColorStop(1, '#e98717')
  c.beginPath()
  for (let i = 0; i <= 84; i++) {
    const theta = (tau * i) / 84
    const d = r * (1 + 0.02 * Math.sin(theta * 11))
    const p = s.project(Math.cos(theta) * d, Math.sin(theta) * d)
    if (!i) c.moveTo(p.x, p.y)
    else c.lineTo(p.x, p.y)
  }
  c.closePath()
  c.fillStyle = field
  c.fill()
  c.strokeStyle = '#fd941a'
  c.lineWidth = 15
  c.stroke()
  c.strokeStyle = '#fff188'
  c.lineWidth = 5 + Math.cos(7 * time)
  c.stroke()
  const water = css(seasonFor(s.ctx.level).water)
  if (r > 4.8) {
    const opened = clamp(0.217 * Math.min(1, (s.clock - s.lit) * 1.26) + s.progress * 0.793)
    for (let i = 0; i < 57 * opened; i++) {
      const t = (i / 57) * tau
      const cx = Math.cos(t),
        cz = Math.sin(t)
      if (Math.abs(cx) < 0.136 || Math.abs(cz) < 0.136) continue
      const { x: u, y: v } = s.project(cx * 4.68, cz * 4.68)
      const next = s.project(Math.cos(t + 0.114) * 4.68, Math.sin(t + 0.114) * 4.68)
      line(c, u, v, next.x, next.y, '#ffcb5b', 22)
      line(c, u, v, next.x, next.y, water, 16)
    }
  }
  const shopPoint = s.project(shop.x, shop.z)
  line(c, x, y, shopPoint.x, shopPoint.y, 'rgba(255,221,143,.34)', 83)
  for (let i = 0; i < 26; i++) {
    const t = (tau * i) / 26
    const p = s.project(Math.cos(t) * 2.32, Math.sin(t) * 2.32)
    ellipse(c, p.x, p.y, 12, 7, 'rgba(255,223,144,.73)', '#b57035', 1.95)
  }
}
function box(c: Canvas, x: number, y: number, k: Material, w: number, tilt: number) {
  if (w < 0.1) return
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(w / 48, w / 48)
  const side = k === 0 ? '#a64c20' : k === 1 ? '#d21e48' : '#0d9553'
  rect(c, -24, -6, 48, 15, 4, side, edge, 1.9)
  rect(c, -24, -8, 48, 10, 4, grantColor[k], edge, 1.35)
  if (k === 2) {
    rect(c, -5, -8, 10, 17, 1, '#fff3a5')
    line(c, -20, -4, -11, -4, '#97ff97', 2.2)
    line(c, 8, -4, 17, -4, '#97ff97', 2.2)
  } else if (k === 1) {
    disc(c, -10, -3, 3, '#ffdb9f')
    line(c, -2, -7, 9, -5, '#ffe290', 2.2)
  } else {
    ellipse(c, -20, 0, 4.8, 7.1, '#ffc16c', edge, 1)
    ellipse(c, -20, 0, 2.4, 4.4, '#d68634')
    line(c, -11, -4, 16, -5, '#ffc462', 2.1)
  }
  c.restore()
}
function forest(c: Canvas, s: Valley, time: number) {
  const theme = s.plan.theme
  const ice = css(terrains[theme].leaves)
  const bloom = css(seasonFor(s.ctx.level).bloom)
  for (let i = 0; i < s.plan.forest.length; i++) {
    const q = s.plan.forest[i]
    const { x, y } = s.project(q.x, q.z)
    if (x < -85 || x > 805 || y < -90 || y > 1400) continue
    const t = s.clock - s.strikes[i]
    const h = unit(s, q.x, q.z) * q.size
    if (s.trees[i] > 0.4 && t > 0.17) {
      ellipse(c, x, y, h * 0.23, h * 0.13, '#a9643d')
      ellipse(c, x, y - h * 0.076, h * 0.21, h * 0.11, '#f8b66a', '#a86848', 1.5)
      continue
    }
    const b = s.trees[i] <= 0.4 ? popScale(0.4 - s.trees[i]) : 1 - clamp(t * 5.82)
    const w = h * b
    if (w <= 0.02) continue
    shadow(c, x + 5, y, h * 0.65, h * 0.28)
    c.save()
    c.globalAlpha *= 0.74
    c.translate(x, y)
    c.scale(w / 45, w / 45)
    c.rotate(t < 0.17 ? t * 4.72 : Math.sin(i * 1.63 + time * 1.7) * 0.029)
    rect(c, -6, -40, 12, 43, 3, '#9d5223', '#673826', 2)
    const foliage = q.meat ? '#b43c3d' : theme === 2 ? '#973956' : theme === 3 ? '#6d58a6' : '#167b72'
    if (theme === 0) {
      for (let j = 0; j < 3; j++) {
        const u = (j - 1) * 19,
          v = -42 - Math.cos((j - 1) * 1.85) * 18
        disc(c, u, v + 4, 20, '#bd3167')
        disc(c, u, v, 19, ice)
        ellipse(c, u - 5, v - 8, 11, 8, bloom)
        star(c, u + 6, v + 2, 4.7, '#fff0b0')
      }
    } else if (theme === 1) {
      for (let j = 0; j < 7; j++) {
        c.save()
        c.translate(0, -43)
        c.rotate((j * tau) / 7)
        ellipse(c, 0, -18, 11, 23, j % 2 ? ice : '#3fb95a', '#128967', 2)
        c.restore()
      }
      for (let j = -1; j <= 1; j++) ellipse(c, j * 7, -56 - Math.cos(j) * 6, 7, 13, bloom)
      disc(c, 0, -53, 5, '#ffed3c')
    } else if (theme === 2) {
      star(c, 0, -43, 42, '#ae1f26', 6)
      star(c, 0, -53, 39, ice, 6, 0.12)
      star(c, 0, -64, 26, bloom, 5)
      star(c, 0, -63, 12, '#f64611')
    } else
      for (let j = 0; j < 3; j++) {
        const r = 34 - j * 6
        const cy = -22 - j * 19
        c.beginPath()
        c.moveTo(0, cy - 36)
        c.quadraticCurveTo(-r * 0.47, cy - 10, -r, cy)
        c.quadraticCurveTo(0, cy + 21, r, cy)
        c.quadraticCurveTo(r * 0.44, cy - 10, 0, cy - 36)
        c.closePath()
        c.lineWidth = 1.9
        c.strokeStyle = '#334c62'
        c.fillStyle = foliage
        c.fill()
        c.stroke()
        c.beginPath()
        c.moveTo(0, cy - 36)
        c.quadraticCurveTo(-r * 0.26, cy - 20, -r * 0.91, cy - 5)
        c.quadraticCurveTo(-r * 0.71, cy + 2, -r * 0.4, cy - 3)
        c.quadraticCurveTo(r * 0.09, cy + 7, r * 0.35, cy - 3)
        c.quadraticCurveTo(r * 0.74, cy, r * 0.91, cy - 6)
        c.quadraticCurveTo(r * 0.43, cy - 15, 0, cy - 36)
        c.fillStyle = t < 0.067 ? '#ffffff' : ice
        c.fill()
      }
    if (q.meat) box(c, 0, -27, 1, 30, 0.19)
    c.restore()
  }
}
function luckyCarp(c: Canvas, s: Valley, time: number) {
  const scale = lanternPose(s, time, fish)
  const { x, y } = s.project(fish.x, fish.z, fish.y)
  const units = s.project(fish.x + 1, fish.z, fish.y).x - x
  const size = (scale * units) / 49
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  const glow = c.createRadialGradient(0, 0, 8, 0, 0, 98)
  glow.addColorStop(0, 'rgba(7,34,62,.63)')
  glow.addColorStop(1, 'rgba(15,42,80,0)')
  c.save()
  c.scale(1, 0.62)
  disc(c, 0, 0, 98, glow)
  c.restore()
  c.globalAlpha *= 0.79
  c.rotate(s.reduced ? 0 : 0.06 * Math.cos(time * 1.65))
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(38, 0)
    c.quadraticCurveTo(74, side * 41, 99, side * 37)
    c.quadraticCurveTo(72, side * 13, 83, side * 6)
    c.lineTo(49, 0)
    c.closePath()
    c.fillStyle = '#f8391b'
    c.fill()
    c.lineWidth = 3
    c.strokeStyle = '#ffe371'
    c.stroke()
  }
  ellipse(c, -4, 0, 63, 35, '#ff5e1c', '#951f29', 3)
  ellipse(c, -11, 14, 48, 18, '#ffbf3f')
  for (let i = 0; i < 3; i++) {
    const x = 6 + i * 13
    c.beginPath()
    c.moveTo(x - 9, -26 + i * 2)
    c.quadraticCurveTo(x + 8, 0, x - 9, 25 - i * 2)
    c.lineWidth = 4
    c.strokeStyle = '#ffe267'
    c.stroke()
  }
  disc(c, -40, -5, 14, '#fff7bb', edge, 2)
  disc(c, -43, -5, 8, edge)
  disc(c, -46, -8, 3, '#ffffff')
  ellipse(c, -42, 10, 8, 4, '#e32638')
  image(c, 'icon_crown_emperor', -39, -36, 45, 32, -0.18)
  c.restore()
}
function eaves(c: Canvas, w: number, y: number, color: string) {
  c.beginPath()
  c.moveTo(-w, y - 9)
  c.quadraticCurveTo(-w * 0.55, y + 4, 0, y - 30)
  c.quadraticCurveTo(w * 0.55, y + 4, w, y - 9)
  c.lineTo(w * 0.76, y + 9)
  c.quadraticCurveTo(0, y + 20, -w * 0.76, y + 9)
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.strokeStyle = '#ffcc44'
  c.lineWidth = 5
  c.lineJoin = 'round'
  c.stroke()
}
function building(c: Canvas, s: Valley, time: number) {
  if (!s.lit) return
  const kit = terrains[s.plan.theme]
  for (let i = 0; i < s.plan.pads.length; i++) {
    if (s.builtAt[i] < 0) continue
    const p = s.plan.pads[i]
    const { x, y } = s.project(p.x, p.z)
    const h = (unit(s, p.x, p.z) * popScale(s.clock - s.builtAt[i])) / 51
    c.save()
    c.translate(x, y)
    c.scale(h, h)
    if (p.kind === 'hearth') {
      const size = s.expand ? 1.17 : 1
      c.scale(size, size)
      shadow(c, 0, 0, 75, 44)
      ellipse(c, 0, -10, 63, 46, '#663c2a', edge, 4.3)
      ellipse(c, 0, -18, 60, 43, '#f77715', '#ffcc44', 3.5)
      for (let j = 0; j < 11; j++) {
        const a = (tau * j) / 11
        ellipse(c, Math.cos(a) * 55, Math.sin(a) * 33 - 19, 15, 12, '#99939f', edge, 2.2)
      }
      for (let j = 0; j < 3; j++) box(c, -5 + j * 4, -25 - j * 12, 0, 56, (j - 1) * 0.58)
    } else if (p.kind === 'tower') {
      shadow(c, 0, 0, 59, 33)
      ellipse(c, 0, -18, 46, 35, '#475d8f', edge, 3)
      ellipse(c, 0, -30, 44, 32, '#97c2d7', edge, 3)
      disc(c, 0, -45, 31, '#ff7023', edge, 3)
      const recoil = clamp((s.cooldowns[p.upgrade - 1] - 0.17) * 11)
      for (const sign of [-1, 1]) {
        rect(c, sign * 13 - 10, -100 + recoil * 14, 20, 57, 5, '#6388a9', edge, 3)
        rect(c, sign * 13 - 15, -103 + recoil * 14, 30, 21, 5, '#bed6ea', edge, 3)
      }
      star(c, 0, -29, 13, '#fff88a')
    } else if (p.kind !== 'axe') {
      shadow(c, 0, 0, 60, 24)
      rect(c, -40, -56, 80, 56, 4, '#f9ad4b', edge, 3)
      rect(c, -12, -32, 24, 32, 4, '#834132', edge, 2)
      rect(c, 18, -40, 14, 18, 2, '#fbfeaa', '#8f3d29', 2)
      c.beginPath()
      c.moveTo(-50, -49)
      c.lineTo(0, -95)
      c.lineTo(50, -49)
      c.closePath()
      c.fillStyle = css(kit.stripe)
      c.fill()
      c.lineWidth = 4
      c.strokeStyle = edge
      c.stroke()
      line(c, -49, -48, 0, -92, '#fefcf0', 7)
      line(c, 48, -48, 0, -92, '#ffdeb0', 7)
      eaves(c, 56, -63, css(kit.stripe))
    }
    c.restore()
  }
  const { x, y } = s.project(1.77, 5.4)
  const scale = (unit(s, 1.77, 5.4) / 53) * popScale(s.clock - s.lit)
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  shadow(c, 0, 0, 82, 32)
  rect(c, -64, -76, 128, 78, 6, '#a25c33', edge, 4)
  catIcon(c, -21, -40, 42, '#f4953c', true)
  rect(c, -65, -30, 130, 32, 4, '#ffb543', edge, 3)
  for (let i = 0; i < 7; i++)
    rect(c, -70 + i * 20, -88, 20, 32, 5, i % 2 ? '#fff9dd' : css(kit.stripe), edge, 1.25)
  eaves(c, 78, -77, css(kit.stripe))
  coin(c, 0, -15, 17)
  for (let j = 0; j < 3; j++)
    catIcon(c, 81 + j * 42, -28 - Math.sin(time * 6 + j) * 4, 41, j ? '#ffd695' : '#fcd466', true)
  for (let j = 0; j < 5 + Math.round(4 * saleBounce(s)); j++) box(c, -93, -7 - j * 9, 2, 39, 0.03 * j)
  c.restore()
  for (let j = 0; j < s.staff; j++) {
    const worker = s.helpers[j]
    const p = s.project(worker.x, worker.z)
    shadow(c, p.x, p.y, 27, 13)
    catIcon(c, p.x, p.y - 25 + Math.cos(time * 12 + j) * 4, 54, '#ffd529', false, s.helperPower > 0)
    for (let i = 0; i < worker.load; i++) box(c, p.x + 25, p.y - 49 - i * 9, 0, 29, 0.038 * i)
  }
}
function raiders(c: Canvas, s: Valley, time: number) {
  for (const r of s.rats) {
    const { x, y } = s.project(r.x, r.z)
    if (x < -160 || x > 880 || y < 60 || y > 1340) continue
    const t = r.death < 0 ? 0 : clamp((s.clock + s.ending - r.death) * 2.93)
    const h = ((r.boss ? 3.24 : 1.09) * (1 - t) * unit(s, r.x, r.z)) / 57
    if (h < 0.01) continue
    c.save()
    c.translate(x, y)
    c.scale(h, h)
    shadow(c, 0, 0, 28, 15)
    c.translate(
      0,
      -21 -
        5 * Math.abs(Math.sin(time * 9 + r.phase)) -
        35 * Math.sin(t * pi) -
        (r.boss ? Math.sin(s.jump * pi) * 45 : 0),
    )
    c.rotate(t * pi)
    const color =
      s.clock - r.hit < (r.boss ? 0.033 : 0.069) && !s.reduced ? '#ff9b9c' : r.boss ? '#f8183d' : '#df2652'
    for (const sign of [-1, 1]) {
      disc(c, sign * 16, -14, 12, color, edge, 2.05)
      disc(c, sign * 16, -14, 7, '#ff9c84')
    }
    ellipse(c, 0, 0, 22, 20, color, edge, 2)
    for (const sign of [-1, 1]) {
      disc(c, sign * 9, -1, 3.8, '#fffda3', edge, 1.65)
      line(c, sign * 5, -6, sign * 14, -10, edge, 3.67)
    }
    ellipse(c, 0, 11, 9, 7, '#ffbcbb')
    disc(c, 0, 7, 4, edge)
    if (r.boss) {
      image(c, 'icon_crown_emperor', 0, -27, 36, 28)
      star(c, 0, -23, 6.5, '#ffde25')
    }
    c.restore()
  }
}
function harvest(c: Canvas, s: Valley, time: number) {
  for (const q of s.supplies) {
    const { x, y } = s.project(q.x, q.z, 0.12)
    shadow(c, x, y, 19, 9)
    box(c, x, y - 4, q.kind, 31, Math.cos(q.x * 6) * 0.3)
  }
  const { x, y } = s.project(s.pos.x, s.pos.z)
  const h = unit(s, s.pos.x, s.pos.z)
  const bob = y - s.project(s.pos.x, s.pos.z, s.lift).y + Math.abs(Math.sin(time * 13)) * 7 * running(s)
  shadow(c, x, y, h * 0.89, h * 0.4)
  liteBlades(c, s, time)
  c.save()
  c.translate(x, y - bob)
  c.scale(h / 55, h / 55)
  c.rotate(-s.velocity.x * 0.034)
  for (const sign of [-1, 1]) {
    const t = sign * Math.cos(time * 13) * running(s) * 5
    ellipse(c, sign * 16, -7 + t, 12, 8, '#ffad34', edge, 3)
  }
  ellipse(c, 0, -37, 28, 29, '#ff661a', edge, 4)
  ellipse(c, 0, -30, 19, 15, '#fff2a6')
  for (let i = 0; i < s.stackCount; i++) {
    stack(s, i, time, point)
    const p = s.project(point.x, point.z, point.y)
    box(c, ((p.x - x) * 55) / h, ((p.y - y + bob) * 55) / h, point.kind, 48 * point.scale, point.tilt)
  }
  catIcon(
    c,
    0,
    -64,
    88,
    '#ff971d',
    s.end === 'won' || s.clock - s.lastCash < 1,
    s.axePower > 0 || s.end === 'won',
  )
  image(c, 'icon_crown_emperor', 0, -107, 55, 45, 0.15)
  c.restore()
  for (const f of s.sparks) {
    if (f.age >= f.life || f.path === 'puff' || f.path === 'shot') continue
    projectile(s, f, point)
    const p = s.project(point.x, point.z, point.y)
    box(c, p.x, p.y, point.kind, 41 * point.scale, point.tilt)
  }
}
export function lite(c: Canvas, s: Valley, time: number) {
  c.save()
  terrain(c, s, time)
  forest(c, s, time)
  luckyCarp(c, s, time)
  building(c, s, time)
  raiders(c, s, time)
  harvest(c, s, time)
  drawHud(c, s, time, true)
  c.restore()
}
