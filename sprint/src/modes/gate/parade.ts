import { station, helmetCount, victoryTurn, coatIndex } from './formation'
// Portrait Canvas fallback. Keep this independent of WebGL and image decode.
import { seasonFor } from '../../core/config'
import type { Canvas } from '../../core/types'
import { disc, line, rect, star, shadow, ink } from '../../paint'
import type { Stampede } from './index'
import { clamp } from './level'
const { sin, cos } = Math
const red = '#c91e39',
  gold = '#ffc22e',
  pearl = '#fff0bf',
  dark = '#602238'
const css = (x: number) => '#' + x.toString(16).padStart(6, '0')
function polygon(c: Canvas, paint: string, edge: string, w: number, ...p: number[]) {
  c.beginPath()
  c.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  c.closePath()
  c.fillStyle = paint
  c.fill()
  if (w) {
    c.lineJoin = 'round'
    c.lineWidth = w
    c.strokeStyle = edge
    c.stroke()
  }
}
const widthAt = (y: number) => 191 + y * 0.173
function skyway(g: Stampede, c: Canvas) {
  const sky = c.createLinearGradient(0, 0, 0, 1280)
  sky.addColorStop(0, '#b7d5e9')
  sky.addColorStop(1, '#e6f4ff')
  c.fillStyle = sky
  c.fillRect(-1700, -950, 4200, 3200)
  const far = 18,
    near = 1760,
    street = (y: number) => 139 + y * 0.233
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const x = 360 + (192 + i * 77) * side
      rect(c, x - 47, 287 + ((i * 169) % 197), 91, 412, 4, i % 2 ? '#a1bed597' : '#8eb4cd86')
    }
  }
  polygon(
    c,
    '#3e4a5f',
    '#2a3648',
    17,
    360 - street(far),
    far,
    360 + street(far),
    far,
    360 + street(near),
    near,
    360 - street(near),
    near,
  )
  const offset = g.ctx.reduce ? 0 : (g.time * (g.phase === 'bonus' ? 4 : 2.6)) % 1
  for (const s of [-1, 1]) {
    const rail = (k: number, paint: string, w: number) =>
      line(c, 360 + street(far) * s * k, far, 360 + street(near) * s * k, near, paint, w)
    rail(1, '#b3c7d1', 11)
    rail(0.946, '#ffb42b', 4)
    for (let i = 0; i < 15; i++) {
      const u = (i + offset) / 15
      const y = (v: number) => far + (near - far) * (0.37 * v + 0.63 * v * v)
      const a = y(u),
        b = y(u + 0.029)
      line(c, 360 + (s * street(a)) / 3, a, 360 + (s * street(b)) / 3, b, '#c1cde1', 2 + 3 * u)
    }
  }
}
export function palace(g: Stampede, c: Canvas, time: number) {
  if (g.ctx.theme !== 'seasonal') return skyway(g, c)
  const art = seasonFor(g.ctx.level),
    roof = css(art.roof)
  const sky = c.createLinearGradient(0, 0, 0, 1300)
  sky.addColorStop(0, css(art.sky))
  sky.addColorStop(0.26, css(art.haze))
  sky.addColorStop(0.43, css(art.water))
  sky.addColorStop(1, art.night ? '#0e1848' : '#126079')
  c.fillStyle = sky
  c.fillRect(-1700, -950, 4200, 3200)
  const moving = g.ctx.reduce ? 0 : g.time
  disc(c, 536, 168, 64, art.night ? '#fff4c4' : '#ffe9a8')
  if (art.night) disc(c, 558, 151, 54, css(art.sky))
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = 360 + side * (298 + 268 * j),
        y = 374 + 115 * j
      c.save()
      c.translate(x, y)
      c.scale(1 + j * 0.43, 1 + j * 0.43)
      line(c, -27, 31, -27, 217, '#b0fff395', 24)
      line(c, -7, 28, -7, 195, '#faffff8a', 7)
      rect(c, -89, -6, 178, 34, 16, roof)
      rect(c, -94, -12, 188, 22, 10, css(art.leaves))
      for (let k = 0; k < 3; k++) {
        const v = -67 * k,
          w = 76 - 10 * k
        rect(c, -w * 0.65, v - 60, w * 1.3, 59, 2, '#9d282e')
        for (const m of [-1, 0, 1])
          rect(
            c,
            m * w * 0.39 - w * 0.115,
            v - 42,
            w * 0.23,
            31,
            4,
            g.progress > k * 0.26 || j === 0 ? '#ffcb56' : '#381d50',
          )
        polygon(
          c,
          roof,
          gold,
          3,
          -w,
          v - 69,
          -w * 0.58,
          v - 60,
          0,
          v - 93,
          w * 0.58,
          v - 60,
          w,
          v - 69,
          w * 0.67,
          v - 49,
          -w * 0.67,
          v - 49,
        )
        line(c, -w * 0.66, v - 48, w * 0.66, v - 48, '#ff8737', 5)
      }
      star(c, 0, -234, 11, pearl, 4)
      for (const d of [-1, 1]) {
        disc(c, d * 69, -30, 27, css(art.leaves))
        disc(c, d * 62, -43, 18, css(art.bloom))
      }
      c.restore()
    }
    for (let j = 0; j < 14; j++) {
      const x = 360 + side * (230 + ((j * 17) % 310)),
        y = 453 + ((j * 123) % 601) + sin(time * 1.5 + j) * 5
      line(c, x - 18, y, x + 17, y, '#edfffe7a', 3)
    }
  }
  // The perspective is locked to the gate lanes. The paw inlay and lamp
  // posts march together so pausing, resuming or steering won't drift.
  const near = 1590,
    far = 112
  const enamel = ['#98cfcf', '#87ccc0', '#d6908a', '#7778ad'][art.index]
  polygon(
    c,
    enamel,
    roof,
    6,
    360 - widthAt(far),
    far,
    360 + widthAt(far),
    far,
    360 + widthAt(near),
    near,
    360 - widthAt(near),
    near,
  )
  const run = (y: number) => widthAt(y) * 0.928
  polygon(
    c,
    art.night ? '#cdddf0' : '#fff0cd',
    gold,
    4,
    360 - run(far),
    far,
    360 + run(far),
    far,
    360 + run(near),
    near,
    360 - run(near),
    near,
  )
  const slab = (u: number) => far + (near - far) * (0.31 * u + 0.69 * u * u)
  const offset = (moving * 2.6) % 2
  for (let i = -1; i <= 18; i++) {
    const u = (i + offset) / 17
    if (u < 0 || u > 1) continue
    const y = slab(u),
      w = run(y)
    line(c, 360 - w, y, 360 + w, y, '#54385332', 1 + u * 2)
    line(c, 360 - w, y + 3, 360 + w, y + 3, '#ffffff99', 2 + u)
    if (i % 2 === 0) {
      const x = 360 + sin(i * 4) * 11,
        r = 6 + u * 8
      disc(c, x, y + 18, r, enamel)
      for (const d of [-1, 1]) {
        disc(c, x + d * r * 0.47, y + 18 - r * 1.34, r * 0.41, enamel)
        disc(c, x + d * r * 1.23, y + 18 - r * 0.67, r * 0.39, enamel)
      }
    }
  }
  for (const s of [-1, 1]) {
    const rail = (v: number, dy: number, paint: string, w: number) =>
      line(c, 360 + s * widthAt(far) * v, far + dy, 360 + s * widthAt(near) * v, near + dy, paint, w)
    rail(0.324, 0, '#17788052', 3)
    rail(0.969, 0, gold, 3)
    rail(1, -5, dark, 17)
    rail(1, -10, red, 12)
    rail(1, -16, '#ffdf66', 5)
    for (let i = 0; i < 10; i++) {
      const u = (i + offset * 0.5) / 10,
        y = slab(u),
        w = widthAt(y),
        x = 360 + s * w,
        b = 6 + 12 * u
      rect(c, x - b, y - 5 * b, b * 2, b * 6, 4, red, dark, 2)
      rect(c, x - b * 1.31, y - b * 5.12, b * 2.62, b, 4, gold)
      disc(c, x, y - 5.69 * b, b * 0.91, g.progress > i * 0.085 ? '#fff898' : '#ff9e25', '#ffa02c', 1.8)
      if (i % 2 === 0) {
        const a = x + s * (2 * b + 12)
        line(c, x, y - b * 4, a, y - b * 4, gold, 4)
        line(c, a, y - b * 4, a, y + b * 0.74, red, 3)
        disc(c, a, y - b * 1.7, b * 1.75, '#ff4327', gold, 2)
        line(c, a, y - b * 2.75, a, y - b * 0.76, '#ffd550', b * 0.49)
      }
    }
  }
}

const coats = ['#ff9227', '#adcbe7', '#fff0cf', '#292737']
function ginger(c: Canvas, x: number, y: number, r: number, coat: number | undefined, t: number, turn = 0, skin = 0) {
  const hero = coat === undefined
  const paint = coat === undefined ? '#ff9420' : coats[coat]
  c.save()
  c.translate(x, y)
  c.scale((r / 50) * (1 - 0.46 * sin(turn * Math.PI)), r / 50)
  const stroke = hero ? 3 : 4
  if (!hero) {
    disc(c, 0, 46, 28, paint, dark, 3)
    disc(c, 0, 47, 20, '#ffeec6')
    for (const d of [-1, 1]) disc(c, d * 20, 61 + d * sin(12 * t) * 7, 12, '#fff1d5', dark, 3)
  }
  if (hero) {
    c.rotate(0.045 * sin(t * 5))
    polygon(c, '#e42142', dark, 3, -26, 26, -77, 35, -82, 58, -59, 55, -33, 74, 26, 53)
    disc(c, 0, 44, 32, '#ff9623', dark, 3)
    disc(c, 0, 50, 25, '#fff5d9')
    for (const d of [-1, 1]) disc(c, 24 * d, 66 + d * 5 * sin(13 * t), 15, '#fff6e4', dark, 2)
  }
  for (const d of [-1, 1]) {
    const ear = coat === 2 ? coats[d < 0 ? 3 : 0] : paint
    polygon(c, ear, dark, stroke, d * 49, -7, d * 43, -52, d * 8, -29)
    if (hero) polygon(c, '#ff7294', dark, 0, d * 43, -18, d * 39, -44, d * 19, -29)
  }
  c.save()
  c.scale(1, 0.82)
  if (hero) {
    const fur = c.createRadialGradient(-19, -24, 2, 0, 0, 55)
    fur.addColorStop(0, '#ffcf5c')
    fur.addColorStop(0.6, '#ff9e29')
    fur.addColorStop(1, '#ed681e')
    disc(c, 0, 0, 50, fur, dark, stroke)
  } else disc(c, 0, 0, 50, paint, dark, stroke)
  c.restore()
  if (turn < 0.5) {
    if (coat === 2) {
      disc(c, -24, -12, 18, coats[3])
      disc(c, 24, -14, 20, coats[0])
    } else if (coat === 3) {
      polygon(c, pearl, dark, 0, -25, 31, 0, 15, 25, 31, 0, 39)
    } else {
      for (const d of [-1, 0, 1])
        line(c, 16 * d, -33, 11 * d, -9 - Math.abs(d) * 7, coat === 1 ? '#42567c' : '#be5619', 6)
    }
    if (hero) {
      if (skin === 2) {
        line(c, -47, 2, 47, 2, ink, 10)
        disc(c, 0, 2, 5, gold)
      }
      c.save()
      if (skin === 5) c.scale(1.32, 1)
      polygon(
        c,
        skin === 5 ? '#ff143e' : red,
        skin === 5 ? gold : dark,
        3,
        -28, 31,
        26, 31,
        39 + sin(t * 9) * 7, 71,
        -36, 76,
      )
      star(c, 0, 50, 11, gold)
      c.restore()
      c.save()
      if (skin === 7) {
        c.translate(0, 10)
        c.scale(1.3, 1.3)
      }
      polygon(c, gold, '#ac3e17', 2, -18, -34, -24, -61, -9, -50, 0, -68, 12, -49, 26, -61, 18, -34)
      c.restore()
    }
    line(c, 17, 56, 43, 42 + sin(t * 9) * 8, hero ? '#ffad37' : paint, 12)
    c.restore()
    return
  }
  for (const d of [-1, 1]) {
    disc(c, 16 * d, 17, 19, '#fff0d0')
    disc(c, d * 19, -1, hero ? 10 : 8, ink)
    disc(c, d * 19 - 2, -5, hero ? 4 : 3, 'white')
    if (hero) {
      disc(c, d * 35, 12, 6, '#ff6f74')
      line(c, d * 8, -10, d * 29, -20, dark, 5)
      line(c, d * 13, -33, d * 10, -26, '#c44821', 5)
      line(c, d * 37, 18, d * 55, 21, dark, 2)
      line(c, d * 38, 14, d * 55, 11, dark, 2)
    }
  }
  disc(c, 0, 12, 4, dark)
  if (hero) {
    if (skin === 2) {
      line(c, -47, -5, 47, -5, ink, 5)
      for (const d of [-1, 1]) {
        rect(c, d * 19 - 16, -14, 32, 25, 10, ink, gold, 2)
        line(c, d * 19 - 6, 4, d * 19 + 1, -8, '#99bfed', 3)
      }
    }
    line(c, 0, -36, 0, -26, '#ce4c1b', 7)
    c.beginPath()
    c.moveTo(-11, 18)
    c.quadraticCurveTo(0, 40, 11, 18)
    c.fillStyle = dark
    c.fill()
    disc(c, 0, 24, 4, '#ff6e86')
    disc(c, 0, 45, 12, '#007694', gold, 3)
    star(c, 0, 45, 9, gold)
    for (const d of [-1, 1]) {
      const h = 41 + d * sin(t * 8) * 8
      disc(c, d * 38, h, 15, '#fff8e4', dark, 2)
      disc(c, d * 38, h + 3, 6, '#ff85a0')
      for (let j = -1; j <= 1; j++) disc(c, d * 38 + j * 7, h - 6 + Math.abs(j) * 2, 3, '#ff85aa')
    }
    c.translate(-3, -39)
    if (skin === 7) c.scale(1.3, 1.3)
    c.rotate(-0.1 + sin(t * 5) * 0.063)
    polygon(c, gold, '#ac3e17', 2, -18, 5, -28, -24, -10, -12, 0, -32, 11, -11, 28, -24, 19, 5)
    line(c, -17, 0, 18, 0, '#ff7921', 5)
    for (const d of [-1, 0, 1]) disc(c, 28 * d, d ? -24 : -31, 5, '#ffe879', '#bd5021', 1)
    polygon(c, '#16ecee', '#075160', 1, -6, -5, 0, -14, 7, -5, 0, 3)
  }
  c.restore()
}
export function parade(g: Stampede, c: Canvas, x: number, t: number) {
  const n = Math.max(0, Math.min(23, g.cats - 1))
  const hats = helmetCount(g.rank)
  for (let i = 0; i < n; i++) {
    const slot = station(i, n, g.x * 2.19)
    const at = 360 + slot.x * 99
    const h = 814 + slot.z * 79 + sin(t * 14 + i * 2.4) * 4
    shadow(c, at, h + 29, 23, 9)
    ginger(c, at, h, 24, coatIndex(i), g.ctx.reduce ? 0 : t + i * 0.2)
    if (i < hats) {
      rect(c, at - 14, h - 23, 28, 15, 7, '#165575', ink, 2)
      line(c, at, h - 22, at, h - 9, gold, 3)
      line(c, at - 14, h - 9, at + 14, h - 9, gold, 4)
      polygon(c, red, dark, 1, at, h - 32, at + 4, h - 24, at, h - 20, at - 4, h - 24)
    }
  }
  if (g.cats <= 0) return
  const heroY = 833 + sin(9 * t) * 6
  if (g.shield > 0) disc(c, x, heroY, 113, '#f8ea3d3d', '#ffe769', 5)
  shadow(c, x, 931, 74, 24)
  ginger(c, x, heroY, 67, undefined, t, victoryTurn(g), g.ctx.skin)
}

export function guardian(
  c: Canvas,
  x: number,
  y: number,
  r: number,
  t: number,
  flash: boolean,
  mech = false,
) {
  c.save()
  c.translate(x, y)
  c.scale(r / 100, r / 100)
  c.rotate(0.042 * sin(t * 4))
  const shell = c.createRadialGradient(-29, -39, 6, 0, 4, 115)
  shell.addColorStop(0, flash ? '#fff0b2' : '#ff8066')
  shell.addColorStop(0.38, '#e8214c')
  shell.addColorStop(1, '#7d073b')
  for (const d of [-1, 1]) {
    polygon(c, gold, dark, 6, 39 * d, -69, 99 * d, -114, 95 * d, -62, 76 * d, -28)
    polygon(c, '#fff59c', gold, 0, 67 * d, -70, 93 * d, -104, 87 * d, -72)
  }
  if (mech) {
    for (const s of [-1, 1]) {
      rect(c, 114 * s - 43, -29, 86, 114, 23, '#445772', ink, 5)
      disc(c, 114 * s, 0, 41, '#21344b', gold, 7)
    }
    rect(c, -95, -84, 190, 164, 42, shell, ink, 7)
    rect(c, -59, 26, 118, 65, 19, '#687993', ink, 6)
    for (const d of [-1, 1]) polygon(c, '#fff4d9', ink, 3, d * 29, 35, d * 49, 34, d * 35, 71)
  } else {
    disc(c, 0, 0, 95, shell, ink, 7)
    disc(c, 0, 0, 84, '#ffffff00', '#ff8172', 3)
  }
  rect(c, -83, -32, 166, 75, 33, '#411239', '#ff965a', 4)
  for (const d of [-1, 1]) {
    polygon(
      c,
      mech ? '#70ffff' : '#ffdf56',
      mech ? '#168eff' : gold,
      2,
      12 * d,
      5,
      67 * d,
      -21,
      57 * d,
      13,
      31 * d,
      17,
    )
    disc(c, d * 44, 4, 8, '#fff')
    line(c, d * 25, 57, d * 39, 48, '#ff8361', 6)
  }
  star(c, 0, -55, 19, '#ffdb4f', 4)
  star(c, 0, -55, 10, '#fffbeb', 4)
  c.restore()
}
