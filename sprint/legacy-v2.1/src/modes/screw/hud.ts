import { canal } from './canal'
import { Vector3 } from 'three'
import type { Canvas } from '../../core/types'
import { arrow, disc, image, line, rect, star } from '../../paint'
import { paths, plateArt, type Detail } from './art'
import type { Game } from './index'
import { candy, clamp } from './level'
import { boxSpace, boxX, boxY, flightPose, pocket, project, platePose, rowY, tray } from './motion'

const dark = ['#9a0f41', '#0a4aaa', '#cb6e05', '#00796d', '#6323bd', '#bc4011', '#b12876']
const glow = ['#ff9caa', '#8cedff', '#fff79b', '#8dffcd', '#e3a6ff', '#ffd19a', '#ffb5f3']
function gradient(c: Canvas, y: number, h: number, a: string, b: string) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  return g
}
function head(c: Canvas, color: number, x: number, y: number, r: number, spin = 0, flat = false) {
  c.save()
  c.translate(x, y)
  c.rotate(spin)
  if (flat) {
    disc(c, 0, 2, r, '#1e214d')
    disc(c, 0, 0, r * 0.96, gradient(c, -r, 2 * r, glow[color], dark[color]))
  }
  const paint = c.createRadialGradient(-r * 0.32, -r * 0.44, 0, 0, 0, r)
  paint.addColorStop(0, glow[color])
  paint.addColorStop(0.54, candy[color])
  paint.addColorStop(1, dark[color])
  disc(c, 0, 0, r * 0.8, paint, '#fff6d8', Math.max(1, r * 0.058))
  c.lineCap = 'round'
  for (let j = 0; j < 2; j++) {
    const t = j === 0 ? 0 : Math.PI / 2
    c.save()
    c.rotate(t)
    line(c, -r * 0.42, r * 0.047, r * 0.42, r * 0.047, glow[color], r * 0.236)
    line(c, -r * 0.42, -r * 0.008, r * 0.42, -r * 0.008, '#262147', r * 0.203)
    c.restore()
  }
  c.beginPath()
  c.arc(0, 0, r * 0.66, 3.8, 4.66)
  c.strokeStyle = 'rgba(255,255,255,.85)'
  c.lineWidth = Math.max(1, r * 0.08)
  c.stroke()
  c.restore()
}
function socket(c: Canvas, x: number, y: number, r: number, stroke: string) {
  disc(c, x, y + 2, r + 2, stroke)
  disc(c, x, y - 1, r + 1, '#131c4e')
  disc(c, x, y + 2, r - 3, gradient(c, y - r, r * 2, '#090e35', '#314887'))
}
function boxes(game: Game, c: Canvas, time: number) {
  const { g, m, state: s } = game
  for (let i = 0; i < g.slots; i++) {
    const box = s.boxes[i],
      x = boxX(i, g.slots),
      w = boxSpace(g.slots) * 0.895,
      y = boxY
    const seal = m.seals.find((q) => q.slot === i && q.time < 0.185)
    const old = seal && seal.time < 0.118
    const color = old ? seal.color : g.queue[box.serial]
    if (color === undefined) continue
    const count = old ? 3 : box.count
    const t = seal?.time ?? -1
    const bump = t < 0 ? 0 : Math.sin(Math.min(1, t / 0.18) * Math.PI)
    c.save()
    c.translate(x, y + (t >= 0.118 ? (-36 * (0.185 - t)) / 0.067 : 0))
    c.scale(1 + 0.09 * bump, 1 - 0.13 * bump)
    rect(c, -w * 0.188, -57, w * 0.376, 30, 12, dark[color], '#111638', 4)
    rect(c, -w * 0.188, -57, w * 0.376, 29, 12, candy[color], glow[color], 2)
    rect(c, -w * 0.12, -50, w * 0.24, 16, 7, '#142252')
    rect(c, -w / 2, -39, w, 91, 22, '#101339')
    rect(c, -w / 2, -39, w, 86, 22, dark[color], '#112052', 3)
    rect(c, -w / 2, -42, w, 80, 21, gradient(c, -42, 79, glow[color], candy[color]), '#fff4d1', 2)
    rect(c, -w * 0.459, -32, w * 0.918, 65, 17, candy[color], dark[color], 2)
    line(c, -w * 0.35, -37, w * 0.35, -37, '#ffffffad', 3)
    const r = w * 0.126
    for (let j = 0; j < 3; j++) {
      const at = tray(i, g.slots, j)
      const u = at.x - x
      socket(c, u, 2, r, glow[color])
      const coming = m.flights.find(
        (f) => f.box === i && f.serial === (old ? seal.serial : box.serial) && f.hole === j,
      )
      if (j < count && (!coming || coming.time >= 0.174)) {
        const squash = coming ? Math.sin(clamp((coming.time - 0.174) / 0.055, 0, 1) * Math.PI) : 0
        c.save()
        c.translate(u, 2)
        c.scale(1 + 0.15 * squash, 1 - 0.18 * squash)
        head(c, color, 0, 0, r * 0.98, 0, true)
        c.restore()
      }
      if (count === 2 && j === 2) {
        disc(c, u, 2, r + 2, '#ffffff00', '#fff9c3', 2 + (1 + Math.sin(time * 9)) * 1.1)
        star(c, u + r * 0.72, -r * 0.73, 7, '#fffbd4', 4)
      }
    }
    if (old && t > 0) {
      const height = clamp(t / 0.055, 0, 1) * 74
      rect(c, -w * 0.484, -38, w * 0.968, height, 16, candy[color], glow[color], 3)
      star(c, 0, -37 + height * 0.5, height * 0.36, '#ffed6a')
    }
    c.restore()
  }
  const n = s.buffer.length,
    sw = n * 71 + 10,
    y = rowY
  const urgent = s.buffer.filter((v) => v < 0).length <= 1
  rect(c, 360 - sw / 2, y - 31, sw, 66, 31, '#0a1238')
  rect(
    c,
    360 - sw / 2,
    y - 33,
    sw,
    62,
    31,
    gradient(c, y - 34, 66, '#557fc3', '#294184'),
    urgent ? '#ff4265' : '#81b2ef',
    urgent ? 4 : 2,
  )
  for (let i = 0; i < n; i++) {
    const { x } = pocket(i, n)
    socket(c, x, y - 1, 23, i > 4 ? '#ffca41' : '#85a3dd')
    const id = s.buffer[i]
    if (id >= 0 && !m.flights.some((f) => f.pin === id && f.time < 0.175))
      head(c, g.pins[id].color, x, y, 23, 0, true)
    if (id < 0 && urgent) {
      disc(c, x, y, 23, '#ff3a512b', '#ff5251', 3 + Math.sin(time * 11))
      star(c, x + 16, y - 15, 8, '#ffccb3', 4)
    }
  }
}
function payoff(game: Game, c: Canvas, flat: boolean) {
  const { g, m } = game
  for (const d of m.drops) {
    if (d.t > 0.39) continue
    const at = project(m.world(g.plates[d.id].at)),
      u = d.t / 0.39
    c.save()
    c.globalAlpha *= 1 - u
    for (let i = 0; i < (d.smashed ? 15 : 6); i++) {
      const a = i * 2.4,
        l = 40 + ((i % 4) + 3) * u * 26
      const x = at.x + Math.cos(a) * l,
        y = at.y + Math.sin(a) * l + u * u * 102
      if (d.smashed) {
        rect(c, x - 8, y - 4, 16, 13, 3, candy[i % 5], '#ffe987', 2)
      } else image(c, 'vfx_smoke_cartoon_puff', x, y, 24 + u * 27, undefined, a, 0.88)
    }
    c.restore()
  }
  for (const f of m.flights) {
    if (f.time < 0) {
      if (f.from >= 0) head(c, g.pins[f.pin].color, f.start.x, f.start.y, 20, 0, true)
      continue
    }
    if (f.time >= 0.178) continue
    const { t, x, y, r, at, size, q } = flightPose(f)
    if (t > 0.04) {
      line(c, x, y, x - (f.end.x - f.start.x) * 0.09, y - (f.end.y - f.start.y) * 0.075, '#fff5b994', 9)
      star(c, x - r, y + r, 10, '#fffbdc', 4, 12 * f.time)
    }
    if (f.from === -1) {
      const a = project(new Vector3(size, 0, 0).applyQuaternion(q).add(at))
      const b = project(new Vector3(0, -size, 0).applyQuaternion(q).add(at))
      c.save()
      c.transform((a.x - x) / r, (a.y - y) / r, (b.x - x) / r, (b.y - y) / r, x, y)
      head(c, g.pins[f.pin].color, 0, 0, r, f.pin * 0.187 - f.time * 43, flat)
      c.restore()
    } else head(c, g.pins[f.pin].color, x, y, r, f.time * 43, true)
  }
  for (const seal of m.seals) {
    const t = seal.time / 0.44
    if (t < 0) continue
    const x = boxX(seal.slot, g.slots)
    c.save()
    c.globalAlpha *= 1 - t
    image(c, 'vfx_light_beam_cone', x, boxY - 48, 181, 280, Math.PI, 1)
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        r = (66 + (i % 5) * 16) * Math.sqrt(t)
      const u = x + r * Math.sin(a),
        v = boxY + Math.cos(a) * r - 163 * t + 172 * t * t
      c.save()
      c.translate(u, v)
      c.rotate(a + t * 4)
      c.scale(0.27 + 0.73 * Math.abs(Math.cos(a + 11 * t)), 1)
      disc(c, 0, 0, 10, '#ffad11', '#fff4a3', 2)
      star(c, 0, 0, 6, '#fff8bc')
      c.restore()
    }
    c.restore()
  }
}
function paw(c: Canvas, x: number, y: number, t: number) {
  c.save()
  c.translate(x + 28, y + 32 + 6 * Math.sin(t * 7))
  c.rotate(-0.45)
  c.globalAlpha *= 0.88
  rect(c, -19, 3, 38, 54, 19, '#fffbea', '#ac724d', 2)
  disc(c, 0, 0, 24, '#fffbea')
  for (let i = -1; i <= 1; i++) {
    disc(c, i * 15, -18 + Math.abs(i) * 5, 11, '#fffbea')
    disc(c, i * 15, -16 + Math.abs(i) * 5, 6, '#ee9190')
  }
  disc(c, 0, 5, 11, '#ee9190')
  c.restore()
}
export function hud(game: Game, c: Canvas, time: number, flat = false) {
  const { m, g } = game
  c.save()
  const now = game.ctx.reduce ? 0 : time
  for (let i = 0; i < 23; i++) {
    const x = (i * 251 + 46) % 720,
      y = (i * 101 + 63) % 899
    if (x > 107 && x < 612 && y > 316) continue
    const size = 1.7 + Math.sin(now * 2.1 + i) + (i % 3)
    star(c, x, y, size, '#c9faffad', 4)
  }
  const visible = game.targets()
  for (let i = visible.length - 1; i >= 0; i--) {
    const t = visible[i],
      p = g.pins[t.id],
      plate = g.plates[p.plate]
    const pose = platePose(m, p.plate)
    const hop = Math.sin((m.reveal[p.plate] / 0.31) * Math.PI)
    const point = (x: number, y: number) =>
      project(
        new Vector3(p.x + x, p.y + y, p.radius + 10 + hop * 9)
          .multiplyScalar(pose.s)
          .applyQuaternion(pose.q)
          .add(pose.pos),
      )
    const o = point(0, 0),
      a = point(p.radius, 0),
      b = point(0, -p.radius)
    if (flat) {
      const foot = project(
        new Vector3(p.x, p.y, 13).multiplyScalar(pose.s).applyQuaternion(pose.q).add(pose.pos),
      )
      line(c, foot.x, foot.y, o.x, o.y, dark[p.color], t.r * 1.65)
      line(c, foot.x, foot.y - 3, o.x, o.y - 3, candy[p.color], t.r * 1.28)
    }
    c.save()
    c.transform((a.x - o.x) / t.r, (a.y - o.y) / t.r, (b.x - o.x) / t.r, (b.y - o.y) / t.r, o.x, o.y)
    if (hop > 0) disc(c, 0, 0, t.r * (1.1 + hop * 0.2), '#fff3bb50', '#fff68e', 2.5)
    head(c, p.color, 0, 0, t.r, p.id * 0.187, flat)
    c.restore()
  }
  boxes(game, c, now)
  payoff(game, c, flat)
  if (game.active && !m.drag) {
    if (!m.touched && g.tutorial) {
      const h = game.hint()
      if (h) {
        disc(c, h.x, h.y, h.r + 8 + 5 * Math.sin(now * 7), '#ffffff00', '#ffe353', 4)
        paw(c, h.x, h.y, now)
      }
    } else if ((!visible.length || m.idle > 2.9) && game.progress < 1) {
      const dy = 5 * Math.sin(now * 4)
      arrow(c, 333, 1010, 226 + dy, 1010, '#f0f7ff', 6)
      arrow(c, 387, 1010, 494 + dy, 1010, '#f0f7ff', 6)
      star(c, 360, 1010, 11, '#ffd756', 4)
    }
  }
  c.restore()
}

const artCache = new WeakMap<Game, Detail[][]>()
export function lite(game: Game, c: Canvas, time: number) {
  const { m, g, state } = game
  canal(game, c, time)
  const details = artCache.get(game) ?? g.plates.map((p) => plateArt(g, p, false))
  artCache.set(game, details)
  const entries = g.plates.map((p) => ({ p, ...platePose(m, p.id) })).sort((a, b) => a.pos.z - b.pos.z)
  for (const { p, pos, q, s } of entries) {
    if (!state.remain[p.id] && !m.drops.some((d) => d.id === p.id)) continue
    if (new Vector3(0, 0, 1).applyQuaternion(q).z < 0.012) continue
    for (const d of details[p.id]) {
      c.save()
      c.beginPath()
      for (const [u, v] of paths[d.kind]) {
        const x = u * d.w * 0.5,
          y = v * d.h * 0.5,
          a = d.a
        const at = project(
          new Vector3(
            d.x + x * Math.cos(a) - y * Math.sin(a),
            d.y + y * Math.cos(a) + x * Math.sin(a),
            d.z + d.d,
          )
            .multiplyScalar(s)
            .applyQuaternion(q)
            .add(pos),
        )
        c.lineTo(at.x, at.y)
      }
      c.closePath()
      if (d.kind === 'glass') c.globalAlpha = 0.82
      c.fillStyle = m.flashTime > 0 && m.flash === p.id ? '#ff3c5e' : d.color
      c.fill()
      c.strokeStyle = 'rgba(49,27,64,.42)'
      c.lineWidth = d.d > 8 ? 2.6 : 1
      c.stroke()
      c.restore()
    }
  }
  hud(game, c, time, true)
}
