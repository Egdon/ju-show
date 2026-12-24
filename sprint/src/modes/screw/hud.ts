import { canal } from './canal'
import { Vector3 } from 'three'
import type { Canvas } from '../../core/types'
import { arrow, disc, image, line, rect, star } from '../../paint'
import { paths, plateArt, type Detail } from './art'
import type { Game } from './index'
import { candy, clamp } from './level'
import {
  boxSpace,
  boxX,
  boxY,
  flightDuration,
  flightPose,
  pocket,
  project,
  platePose,
  pressDepth,
  rowY,
  tray,
} from './motion'

const dark = ['#9a123f', '#0a4da8', '#c96f04', '#007b6c', '#6224bd', '#bc4112', '#b32876']
const glow = ['#ffa3b2', '#94f0ff', '#fff69c', '#91ffd0', '#e6adff', '#ffd59e', '#ffbaf4']
const deepMetal = '#141e2e'
const silverTop = '#eef4fa'
const silverRim = '#8a9cb0'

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
    // Crisp metallic bezel collar + subtle drop shadow inside tray socket
    disc(c, 0, 2.2, r * 1.02, 'rgba(9,16,28,0.52)')
    disc(c, 0, 0, r * 0.98, gradient(c, -r, 2 * r, glow[color], dark[color]), 'rgba(255,255,255,0.45)', 1.2)
  }
  const paint = c.createRadialGradient(-r * 0.3, -r * 0.42, 0, 0, 0, r * 0.96)
  paint.addColorStop(0, '#ffffff')
  paint.addColorStop(0.22, glow[color])
  paint.addColorStop(0.62, candy[color])
  paint.addColorStop(1, dark[color])
  disc(c, 0, 0, r * 0.82, paint, '#fff8e2', Math.max(1, r * 0.055))
  c.lineCap = 'round'
  for (let j = 0; j < 2; j++) {
    const t = j === 0 ? 0 : Math.PI / 2
    c.save()
    c.rotate(t)
    line(c, -r * 0.4, r * 0.05, r * 0.4, r * 0.05, glow[color], r * 0.22)
    line(c, -r * 0.4, -r * 0.01, r * 0.4, -r * 0.01, '#201c3d', r * 0.19)
    c.restore()
  }
  // Curved glossy candy-lacquer specular arc
  c.beginPath()
  c.arc(0, 0, r * 0.66, 3.72, 4.72)
  c.strokeStyle = 'rgba(255,255,255,0.9)'
  c.lineWidth = Math.max(1.2, r * 0.09)
  c.stroke()
  c.restore()
}

function socket(c: Canvas, x: number, y: number, r: number, rimColor: string) {
  // Brushed metallic bevel collar + deep dark recessed circular bore
  disc(c, x, y + 1.5, r + 2.5, 'rgba(255,255,255,0.28)')
  disc(c, x, y, r + 2, gradient(c, y - r, r * 2, rimColor, deepMetal))
  disc(c, x, y + 0.5, r - 1.5, gradient(c, y - r, r * 2, '#0a111f', '#24354e'))
  c.beginPath()
  c.arc(x, y + 0.5, r - 2.4, 0.35, Math.PI - 0.35)
  c.strokeStyle = 'rgba(255,255,255,0.2)'
  c.lineWidth = 1.4
  c.stroke()
}

function boxes(game: Game, c: Canvas, time: number) {
  const { g, m, state: s } = game
  for (let i = 0; i < g.slots; i++) {
    const box = s.boxes[i],
      x = boxX(i, g.slots),
      w = boxSpace(g.slots) * 0.895,
      y = boxY
    const seal = m.seals.find((q) => q.slot === i && q.time < 0.31)
    const closing = seal && seal.time >= 0 && seal.time < 0.165
    const swapping = seal && seal.time >= 0.165 && seal.time < 0.31
    const old = Boolean(closing)
    const color = old ? seal!.color : g.queue[box.serial]
    if (color === undefined) continue
    const count = old ? 3 : box.count
    const t = seal?.time ?? -1

    // Tactile animation: lid-snap impact squash (0..0.085), lift-out (0.085..0.165),
    // and bouncy elastic slide-swap for the next color tray (0.165..0.31)!
    let dy = 0,
      sx = 1,
      sy = 1,
      alpha = 1
    if (closing) {
      if (t < 0.085) {
        const snap = Math.sin((t / 0.085) * Math.PI)
        sx = 1 + 0.1 * snap
        sy = 1 - 0.12 * snap
        dy = snap * 4
      } else {
        const lift = (t - 0.085) / 0.08
        dy = -lift * lift * 44
        sx = 1 - 0.08 * lift
        sy = 1 + 0.09 * lift
        alpha = clamp(1 - lift * 1.05, 0, 1)
      }
    } else if (swapping) {
      const u = clamp((t - 0.165) / 0.145, 0, 1)
      // Bouncy slide-in with elastic overshoot settle
      const back = 1 - Math.pow(1 - u, 3) * Math.cos(u * Math.PI * 1.4)
      dy = -48 * (1 - back)
      const land = Math.sin(clamp((u - 0.45) / 0.55, 0, 1) * Math.PI)
      sx = 1 + 0.08 * land
      sy = 1 - 0.09 * land
    }

    c.save()
    c.globalAlpha *= alpha
    c.translate(x, y + dy)
    c.scale(sx, sy)

    // Soft studio drop shadow underneath molded tray
    rect(c, -w * 0.49, -31, w * 0.98, 92, 24, 'rgba(7, 14, 22, 0.44)')

    // Sculpted glossy candy-lacquer carry handle on top with metallic grip bezel
    rect(c, -w * 0.205, -59, w * 0.41, 31, 13, gradient(c, -59, 31, silverTop, silverRim), deepMetal, 2.2)
    rect(c, -w * 0.185, -56.5, w * 0.37, 26, 11, gradient(c, -56, 26, glow[color], candy[color]))
    rect(c, -w * 0.115, -49, w * 0.23, 13, 6.5, '#122030', 'rgba(255,255,255,0.22)', 1)

    // Crisp metallic outer rim chassis + 3D molded glossy candy-lacquer body
    rect(c, -w / 2, -41, w, 90, 23, gradient(c, -41, 90, silverTop, '#5e7084'), '#121d2b', 2.5)
    rect(c, -w * 0.482, -39, w * 0.964, 83, 21, gradient(c, -39, 83, glow[color], dark[color]))
    // Molded glossy top face + recessed inner basin
    const faceGrad = c.createLinearGradient(0, -37, 0, 39)
    faceGrad.addColorStop(0, glow[color])
    faceGrad.addColorStop(0.28, candy[color])
    faceGrad.addColorStop(1, dark[color])
    rect(c, -w * 0.466, -37, w * 0.932, 74, 19, faceGrad, 'rgba(255,255,255,0.58)', 1.8)
    rect(c, -w * 0.435, -26, w * 0.87, 56, 15, gradient(c, -26, 56, dark[color], candy[color]), 'rgba(0,0,0,0.22)', 1.5)
    // Sleek glossy curved highlight pill along the top lacquer edge
    line(c, -w * 0.34, -32.5, w * 0.34, -32.5, 'rgba(255,255,255,0.74)', 3.6)

    const r = w * 0.128
    for (let j = 0; j < 3; j++) {
      const at = tray(i, g.slots, j)
      const u = at.x - x
      socket(c, u, 2, r, silverTop)
      const coming = m.flights.find(
        (f) => f.box === i && f.serial === (old ? seal!.serial : box.serial) && f.hole === j,
      )
      const landAt = coming ? flightDuration(coming) : 0
      if (j < count && (!coming || coming.time >= landAt)) {
        const after = coming ? clamp((coming.time - landAt) / 0.062, 0, 1) : 1
        const squash = coming ? Math.sin(after * Math.PI) : 0
        if (coming && after < 0.75) {
          disc(c, u, 2, r * (1.05 + 0.35 * after), 'rgba(255,255,255,0)', '#fff7b8', 3 * (1 - after))
        }
        c.save()
        c.translate(u, 2)
        c.scale(1 + 0.2 * squash, 1 - 0.22 * squash)
        head(c, color, 0, 0, r * 0.98, 0, true)
        c.restore()
      }
      if (count === 2 && j === 2) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 8.5)
        disc(c, u, 2, r + 2.5, 'rgba(255,250,200,0.1)', '#fff6b2', 2 + pulse * 1.8)
        star(c, u + r * 0.72, -r * 0.72, 6 + pulse * 2.5, '#fffce0', 4)
      }
    }

    // Tactile snap-lid slam over the 3 seated screws with metallic clasp bar
    if (closing && t > 0) {
      const closeP = clamp(t / 0.062, 0, 1)
      const ease = 1 - (1 - closeP) * (1 - closeP)
      const lidH = 74 * ease
      rect(
        c,
        -w * 0.475,
        -37,
        w * 0.95,
        lidH,
        17,
        gradient(c, -37, Math.max(12, lidH), glow[color], candy[color]),
        silverTop,
        2.5,
      )
      if (ease > 0.35) {
        // Gleaming brushed-gold snap clasp & crest star
        rect(c, -w * 0.16, -37 + lidH - 13, w * 0.32, 10, 5, '#ffe78a', '#b57b12', 1.4)
        star(c, 0, -37 + lidH * 0.46, Math.min(22, lidH * 0.32), '#fff8b8', 4)
      }
    }
    c.restore()
  }

  // Sleek modern frosted-slate & brushed-aluminum magnetic staging rail (5 holes, expandable to 7)
  const n = s.buffer.length,
    sw = n * 71 + 18,
    y = rowY
  const free = s.buffer.filter((v) => v < 0).length
  const urgent = free <= 1
  const warnPulse = urgent ? 0.5 + 0.5 * Math.sin(time * 11) : 0

  // Soft studio drop shadow
  rect(c, 360 - sw / 2, y - 28, sw, 68, 33, 'rgba(7, 14, 22, 0.46)')
  // Crisp warning aura pulse when 4/5 holes are occupied
  if (urgent) {
    rect(
      c,
      360 - sw / 2 - 4,
      y - 36,
      sw + 8,
      72,
      36,
      `rgba(255, 68, 92, ${0.18 + 0.18 * warnPulse})`,
      '#ff556d',
      2.5 + 1.5 * warnPulse,
    )
  }
  // Brushed aluminum bezel + frosted dark-slate tray rail
  rect(
    c,
    360 - sw / 2,
    y - 33,
    sw,
    64,
    32,
    gradient(c, y - 33, 64, urgent ? '#ff7c8e' : '#d5e0ea', urgent ? '#9b2236' : '#506478'),
    '#101a26',
    2,
  )
  rect(
    c,
    360 - sw / 2 + 3,
    y - 30,
    sw - 6,
    58,
    29,
    gradient(c, y - 30, 58, '#283d52', '#172636'),
    'rgba(255,255,255,0.24)',
    1.5,
  )
  line(c, 360 - sw / 2 + 30, y - 26.5, 360 + sw / 2 - 30, y - 26.5, 'rgba(255,255,255,0.34)', 2.4)

  for (let i = 0; i < n; i++) {
    const { x } = pocket(i, n)
    const vip = i > 4
    socket(c, x, y - 1, 23, vip ? '#ffdf78' : '#b8cadb')
    const id = s.buffer[i]
    const flying = id >= 0 && m.flights.some((f) => f.pin === id && f.time < flightDuration(f))
    if (id >= 0 && !flying) head(c, g.pins[id].color, x, y, 22.5, 0, true)
    if (id < 0 && urgent) {
      disc(c, x, y - 1, 23.5, `rgba(255, 66, 92, ${0.14 + 0.16 * warnPulse})`, '#ff6578', 2.6 + warnPulse * 1.4)
      star(c, x + 16, y - 16, 7.5 + warnPulse * 2, '#ffd4c2', 4)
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
    const dur = flightDuration(f)
    if (f.time >= dur) continue
    const pose = flightPose(f)
    const { t, x, y, r, at, size, q, glint, spinAngle, phase } = pose
    // Bright crisp specular pop glint right as the screw finishes helical unscrewing!
    if (glint > 0.05) {
      c.save()
      c.globalAlpha *= glint * 0.92
      disc(c, x, y, r * (1.05 + 0.5 * (1 - glint)), 'rgba(255,255,255,0)', '#fff9d6', 3.2 * glint)
      star(c, x + r * 0.45, y - r * 0.45, r * 0.85 * glint, '#ffffff', 4, spinAngle * 0.2)
      c.restore()
    }
    if (phase === 'fly' && t > 0.04) {
      line(
        c,
        x,
        y,
        x - (f.end.x - f.start.x) * 0.085,
        y - (f.end.y - f.start.y) * 0.07,
        'rgba(255, 246, 198, 0.62)',
        8,
      )
      star(c, x - r * 0.9, y + r * 0.9, 9, '#fffce0', 4, 12 * f.time)
    }
    if (f.from === -1) {
      const a = project(new Vector3(size, 0, 0).applyQuaternion(q).add(at))
      const b = project(new Vector3(0, -size, 0).applyQuaternion(q).add(at))
      c.save()
      c.transform((a.x - x) / r, (a.y - y) / r, (b.x - x) / r, (b.y - y) / r, x, y)
      head(c, g.pins[f.pin].color, 0, 0, r, f.pin * 0.187 - spinAngle, flat)
      c.restore()
    } else head(c, g.pins[f.pin].color, x, y, r, spinAngle, true)
  }
  // Golden sparkle burst when a tray snaps shut and completes all 3 screws
  for (const seal of m.seals) {
    const t = seal.time / 0.48
    if (t < 0 || t > 1) continue
    const x = boxX(seal.slot, g.slots)
    c.save()
    c.globalAlpha *= Math.pow(1 - t, 1.15)
    image(c, 'vfx_light_beam_cone', x, boxY - 46, 174, 260, Math.PI, 0.85)
    // Expanding golden ring flash
    if (t < 0.42) {
      const rp = t / 0.42
      disc(c, x, boxY, 44 + rp * 76, 'rgba(255,230,120,0)', '#ffe985', (1 - rp) * 6)
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 2.39996,
        r = (58 + (i % 5) * 18) * Math.sqrt(t)
      const u = x + r * Math.sin(a),
        v = boxY + Math.cos(a) * r - 148 * t + 162 * t * t
      c.save()
      c.translate(u, v)
      c.rotate(a + t * 5)
      if (i % 2 === 0) {
        star(c, 0, 0, 11 * (1 - t * 0.45), i % 4 === 0 ? '#ffffff' : '#ffea7a', 4)
      } else {
        c.scale(0.32 + 0.68 * Math.abs(Math.cos(a + 11 * t)), 1)
        disc(c, 0, 0, 8.5, '#ffba22', '#fff7ba', 1.8)
        star(c, 0, 0, 5, '#fffce0', 4)
      }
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
  const vinyl = (game.ctx.theme ?? 'vinyl') === 'vinyl'
  c.save()
  const now = game.ctx.reduce ? 0 : time
  if (!vinyl) {
    for (let i = 0; i < 23; i++) {
      const x = (i * 251 + 46) % 720,
        y = (i * 101 + 63) % 899
      if (x > 107 && x < 612 && y > 316) continue
      const size = 1.7 + Math.sin(now * 2.1 + i) + (i % 3)
      star(c, x, y, size, '#c9faffad', 4)
    }
  }
  const visible = game.targets()
  for (let i = visible.length - 1; i >= 0; i--) {
    const t = visible[i],
      p = g.pins[t.id]
    const pose = platePose(m, p.plate)
    const hop = Math.sin((m.reveal[p.plate] / 0.31) * Math.PI)
    const pressed = m.pressed?.id === p.id
    const point = (x: number, y: number) =>
      project(
        new Vector3(p.x + x, p.y + y, p.radius + 10 + hop * 9 - (pressed ? pressDepth : 0))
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
    if (pressed) {
      disc(c, 0, 0, t.r * 1.22, '#fff3914d', '#fff686', 4)
      disc(c, 0, 0, t.r * 1.05, '#ffffff21', '#ffffff', 2)
    }
    head(c, p.color, 0, 0, t.r, p.id * 0.187 + (pressed ? 0.14 : 0), flat)
    c.restore()
  }
  if (m.pressed && m.pressed.cover >= 0) {
    const h = m.pressed
    disc(c, h.x, h.y, h.r + 6, '#ffd85a30', '#ffe390', 3)
  }
  boxes(game, c, now)
  if (m.drops.length || m.flights.length || m.seals.length) payoff(game, c, flat)
  if (game.active && !m.drag) {
    if (g.tutorial && !game.state.closed && visible.length && (!m.touched || m.idle > 0.9)) {
      const h = game.hint()
      if (h) {
        disc(c, h.x, h.y, h.r + 8 + 5 * Math.sin(now * 7), '#ffffff00', '#ffe353', 4)
        paw(c, h.x, h.y, now)
      }
    } else if ((!visible.length || m.idle > 2.9) && game.progress < 1) {
      const dy = 5 * Math.sin(now * 4)
      arrow(c, 333, 1010, 226 + dy, 1010, '#e8f4fc', 5.5)
      arrow(c, 387, 1010, 494 + dy, 1010, '#e8f4fc', 5.5)
      star(c, 360, 1010, 10, '#ffd964', 4)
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
      if (d.kind === 'glass') c.globalAlpha = 0.72
      c.fillStyle = m.flashTime > 0 && m.flash === p.id ? '#ff3c5e' : d.color
      c.fill()
      c.strokeStyle = d.kind === 'glass' ? 'rgba(255,255,255,0.48)' : 'rgba(32,26,48,0.36)'
      c.lineWidth = d.d > 8 ? 2.4 : 1
      c.stroke()
      c.restore()
    }
  }
  hud(game, c, time, true)
}
