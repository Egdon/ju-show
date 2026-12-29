import type { Canvas, Point } from '../../core/types'
import { ink, disc, text, star, rect, line, arrow, image, font } from '../../paint'
import { number } from '../../core/copy'
import type { Stampede } from './index'
import { coreLane, worldZ } from './level'
const { PI, sin, cos, min, max } = Math

// The display face used for dialogue is narrow and oblique. Keep counters,
// operators and costs upright with the platform's bold numeric face.
export function digits(
  c: Canvas,
  label: string | number,
  x: number,
  y: number,
  size: number,
  fill: string,
  edge: string,
  stroke: number,
  width: number,
) {
  const s = String(label)
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.font = /^[0-9+\-−×÷%.,:/\s]+$/.test(s)
    ? '900 ' + Math.round(size) + 'px Arial, "Noto Sans", sans-serif'
    : font(size)
  const fit = min(1, width / max(1, c.measureText(s).width))
  c.translate(x, y + size * 0.049)
  c.scale(fit, min(1, fit * 1.12))
  if (stroke > 0) {
    c.strokeStyle = edge
    c.lineWidth = 2 * stroke
    c.strokeText(s, 0, 0)
  }
  c.fillStyle = fill
  c.fillText(s, 0, 0)
  c.restore()
}

export function crest(c: Canvas, g: Stampede, x: number, y: number, preview: number | undefined, stack = false) {
  const p = g.captain.hpFraction
  const percent = g.captain.hp
  const paint = p < 0.36 ? '#ff3242' : '#38ffc5'
  const width = 126
  rect(c, x - width / 2, y, width, 26, 13, '#281735', ink, 3)
  if (p > 0) rect(c, x - width / 2 + 2, y + 2, max(5, (width - 4) * p), 22, 11, paint)
  text(c, Math.ceil(percent) + ' / ' + g.captain.stats.maxHp, x, y + 12, 21, '#fffeed', ink, 2.6, width - 4)
  if (g.captain.armor) {
    const b = x + (x > 359 ? -81 : 81)
    disc(c, b, y + 13, 22, '#174e9a', '#9dfcff', 3)
    text(c, g.ctx.copy.battle.ward + g.captain.armor, b, y + 12, 20, '#cbffff', ink, 2, 39)
  }
  if (preview !== undefined) {
    const side = x + (g.cats > 99 ? 153 : 132)
    const wrap = stack || side < 73 || side > 647
    const at = wrap ? x : side
    const y0 = wrap ? y + 55 : y - 31
    rect(c, at - 62, y0 - 22, 124, 44, 22, '#122244ee', '#78f6ff', 3)
    digits(c, g.ctx.copy.battle.next + preview, at, y0, 32, '#bdffeb', '#193354', 1, 111)
  }
}
export function strength(c: Canvas, g: Stampede, gateWords = 0) {
  const b = g.ctx.copy.battle
  // Keep the choice names intact when several pickups share the horizon.
  const compact = gateWords > 3
  if (g.track.endless) {
    rect(c, 286, 90, 148, 39, 17, '#11253ce8', '#ffc350', 2)
    text(c, compact ? 'WAVE ' + g.wave : number(b.wave, g.wave), 360, 108, 24, '#fff8db', ink, 2, 130)
  }
  const accent = ['#ffc43e', '#63e9ff', '#ffa527', '#ff76ce'][g.tier]
  rect(c, 321, 1129, 152, 42, 18, '#11253ce8', accent, 2)
  text(c, compact ? 'LV.' + (g.tier + 1) : b.first[g.tier], 397, 1149, 25, accent, '#0d1e36', 2, 134)
  if (g.rank) {
    rect(c, 342, 1084, 109, 36, 16, '#11253ce8', '#ffbf28', 2)
    star(c, 367, 1102, 13, '#ffcc22')
    digits(c, g.rank, 408, 1101, 24, '#fff597', '#0d1e36', 2, 62)
  }
  const buff = max(g.rapid, g.overdrive)
  if (buff > 0) text(c, Math.ceil(buff) + 's', 397, 1198, 27, '#fff', ink, 3)
}
export function duel(
  c: Canvas,
  g: Stampede,
  project: (x: number, y: number, z: number) => Point,
  sockets?: readonly { x: number; y: number; z: number }[],
) {
  const time = g.clock
  const z = worldZ(g.track.boss, g.time)
  for (let i = 0; i < 2; i++) {
    if (!g.cores[i]) continue
    const lane = (i ? 1 : -1) * coreLane
    const p = sockets?.[i]
    const pt = p ? project(p.x, p.y, p.z) : project(lane * 2.19, 1.93, z + 0.49)
    const aimed = Math.abs(g.x - lane) < 0.315
    const r = aimed ? 43 : 37
    c.save()
    c.translate(pt.x, pt.y)
    disc(c, 0, 0, r, p ? '#8d192223' : '#fa5908', '#522d26', 9)
    c.beginPath()
    c.arc(0, 0, r, -PI / 2, -PI / 2 + (2 * PI * g.cores[i]) / g.track.coreHP)
    c.strokeStyle = aimed ? '#fffe70' : '#ff9e1d'
    c.lineCap = 'round'
    c.lineWidth = 5.5
    c.stroke()
    if (!p) star(c, 0, 0, r * 0.7, '#ffac2a', 6, time)
    digits(c, Math.ceil(g.cores[i]), 0, 0, 27, '#fff', ink, 3, r * 1.42)
    if (aimed)
      for (let j = 0; j < 4; j++) {
        const a = (j * PI) / 2 + 0.3 * sin(time * 4)
        const d = r + 8
        line(c, d * sin(a), d * cos(a), (d + 13) * sin(a), (d + 13) * cos(a), '#89ffff', 5)
      }
    c.restore()
  }
  if (!g.warning && !sockets)
    for (const fx of g.shatters) {
      if (fx.kind !== 'core') continue
      const age = time - fx.t
      if (age <= 0 || age > 0.84) continue
      const pt = project(fx.x * 2.19, 1.93, fx.z)
      const t = age / 0.84,
        alpha = (1 - t) * (g.ctx.reduce ? 0.22 : 1)
      for (let j = 0; j < 6; j++) {
        const a = (j * PI) / 3 + fx.seed * 0.15
        const radius = 33 + 155 * Math.sqrt(t)
        image(
          c,
          'vfx_smoke_cartoon_puff',
          pt.x + sin(a) * radius,
          pt.y + cos(a) * radius - t * 67,
          117 + 64 * t,
          undefined,
          a + t * 0.46,
          alpha * 0.84,
        )
      }
      if (t < 0.56) image(c, 'vfx_spark_lightning_b', pt.x, pt.y - 50, 225, 428, 0.34 * fx.x, alpha)
      image(c, 'vfx_star_8pt_burst', pt.x, pt.y, 355 * (1 - t), undefined, 0.56 * t, alpha)
      image(c, 'vfx_ring_shockwave', pt.x, pt.y, 162 + 389 * t, undefined, 0, alpha)
    }
  const feet = project(g.x * 2.19, 0.052, 0.09)
  if (!g.warning) return
  const shade = g.dangerLane ? '#ff4646' : '#55fff2'
  c.save()
  c.translate(feet.x, feet.y)
  c.scale(1, 0.48)
  disc(c, 0, 0, 62, '#ffffff00', ink, 9)
  disc(c, 0, 0, 62, '#ffffff00', shade, 5)
  c.restore()
  if (g.warning && g.dangerLane) {
    const safe = project(g.safeLane * 2.19, 0, 0.09)
    const dir = Math.sign(safe.x - feet.x)
    const y = feet.y - 37
    const x = feet.x + dir * 75
    const finish = feet.x + dir * (160 + 13 * sin(time * 12))
    arrow(c, x, y, finish, y, ink, 21)
    arrow(c, x, y, finish, y, '#2ffff5', 13)
  }
}
