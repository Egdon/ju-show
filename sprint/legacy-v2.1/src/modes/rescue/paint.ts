import type { Canvas } from '../../core/types'
import { arrow, disc, image, line, rect, shadow, star, text } from '../../paint'
import {
  BASE,
  CHUTE,
  clamp,
  COUNT,
  ease,
  gems,
  iceColors,
  isBomb,
  isRocket,
  pigment,
  pinX,
  REINFORCED,
  rockColors,
  stoneTint,
  WALL,
  X,
  Y,
} from './grid'
import { shelf } from './flow'
import type { Rescue } from './index'
import { pinPosition, rescuePose, tileScale, wallX } from './motion'
import { icons, type XY } from './sculpt'
import { exhibit } from './treasury'

const TAU = Math.PI * 2
const amber = '#ffbe00',
  lemon = '#ffed59',
  ink = '#321429',
  milk = '#fffcec'
const lite = ['#ff86a1', '#80eaff', '#8eff79', '#ffff7b']
const dark = ['#97103a', '#173399', '#00704e', '#b84902']

function ramp(c: Canvas, top: number, bottom: number, ...colors: string[]) {
  const gradient = c.createLinearGradient(0, top, 0, bottom)
  colors.forEach((v, i) => gradient.addColorStop(i / (colors.length - 1), v))
  return gradient
}
function shape(c: Canvas, points: XY[], color: string | CanvasGradient, stroke?: string, width = 1) {
  c.beginPath()
  for (let i = 0; i < points.length; i++) i ? c.lineTo(...points[i]) : c.moveTo(...points[i])
  c.closePath()
  c.fillStyle = color
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineJoin = 'round'
    c.lineWidth = width
    c.stroke()
  }
}
function arc(c: Canvas, x: number, y: number, r: number, a: number, b: number, color: string, w: number) {
  c.beginPath()
  c.arc(x, y, r, a, b)
  c.strokeStyle = color
  c.lineCap = 'round'
  c.lineWidth = w
  c.stroke()
}

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')

function miniature(c: Canvas, g: Rescue) {
  const a = g.art,
    view = exhibit(g)
  const sun = a.night ? '#fff8cd' : '#fff4b0',
    roof = hex(a.roof)
  const water = hex(a.water),
    haze = hex(a.haze)
  c.fillStyle = ramp(c, -420, 650, hex(a.sky), hex(a.sky), haze)
  c.fillRect(-600, -600, 1920, 1210)
  c.fillStyle = ramp(c, 870, 1510, water, '#224579', '#201849')
  c.fillRect(-600, 508, 1920, 1370)
  disc(c, 92, 194, 36, sun)
  if (a.night) disc(c, 110, 175, 34, hex(a.sky))
  const mist = (x: number, y: number, r: number) => {
    disc(c, x - r * 0.58, y, r * 0.47, haze)
    disc(c, x, y - r * 0.11, r * 0.62, haze)
    disc(c, x + 0.64 * r, y + 0.11 * r, r * 0.36, haze)
    rect(c, x - r, y, 2 * r, r * 0.43, r * 0.21, haze)
    line(c, x - r * 0.85, y + 0.15 * r, x + 0.55 * r, y + 0.15 * r, hex(a.sky), 2)
  }
  mist(275, 268, 38)
  mist(75, 331, 42)
  for (const d of [-1, 1]) {
    mist(360 + d * 248, 5, 94)
    for (let j = 0; j < 12; j++) {
      const x = 360 + d * (85 + 174 * Math.sin(j * 4.1)),
        y = 1090 + j * 17
      line(c, x, y, x + d * (40 + j), y, j % 3 ? '#54c7d2' : '#ffcc66', 3)
    }
  }
  c.save()
  c.translate(view.islandX, view.islandY)
  for (let i = 0; i < 5; i++) disc(c, (i - 2) * 36, 14, 57 - Math.abs(i - 2) * 10, '#3f4178')
  rect(c, -115, -16, 232, 35, 17, a.night ? '#e9ffff' : '#36d882', '#00617c', 5)
  rect(c, 15, 1, 32, 125, 6, ramp(c, 0, 125, '#85fffc', water))
  line(c, 23, 7, 23, 88, '#acffff', 4)
  mist(22, 102, 50)
  mist(-58, 79, 40)
  const sign = a.index === 1 ? -1 : 1
  c.scale(sign, 1)
  const count = a.index === 2 ? 3 : 2
  for (let i = 0; i < count; i++) {
    const y = -36 - 32 * i,
      w = 47 - 8 * i
    rect(c, -34 - w, y, 2 * w, 34, 2, '#ed3826', '#6b2020', 3)
    for (let j = -1; j <= 1; j++) rect(c, -40 + j * w * 0.58, y + 7, 13, 18, 1, milk, amber, 3)
    shape(
      c,
      [
        [-54 - w, y - 8],
        [-44, y - 23],
        [-24, y - 23],
        [-14 + w, y - 8],
        [-24 + w, y],
        [-44 - w, y],
      ],
      roof,
      amber,
      3,
    )
    line(c, -36, y - 20, -36, y - 34, amber, 4)
  }
  if (a.night) {
    for (const d of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const x = 60 + 21 * d,
          y = -11 - i * 22
        shape(
          c,
          [
            [x - 24, y],
            [x, y - 43],
            [x + 24, y],
          ],
          i % 2 ? milk : '#abeaff',
          '#2f6894',
          3,
        )
      }
  } else {
    line(c, 61, -8, 61, -45, '#802326', 8)
    for (let i = 0; i < 6; i++)
      disc(c, 61 + 24 * Math.sin(i * 1.1), -54 + 15 * Math.cos(i * 1.1), 20, hex(i % 2 ? a.bloom : a.leaves))
    if (a.index === 1)
      for (let j = -1; j <= 1; j++) {
        const x = 61 + j * 15
        shape(
          c,
          [
            [x - 15, -49],
            [x, -78 + Math.abs(j) * 8],
            [x + 15, -49],
          ],
          '#ff5482',
          '#ffd1df',
          3,
        )
      }
  }
  c.restore()
  for (const d of [-1, 1]) {
    const x = view.lampX + d * 103,
      y = view.lampY - (d > 0 ? 73 : 27)
    line(c, x, y, x, y + 25, '#e72032', 5)
    disc(c, x, y, 14, '#ff6726', '#c21b39', 3)
    line(c, x, y - 11, x, y + 11, lemon, 7)
    line(c, x - 7, y - 14, x + 7, y - 14, amber, 4)
  }
  c.save()
  c.translate(view.fishX, view.fishY)
  c.scale(view.fishSize, view.fishSize)
  c.rotate(view.roll)
  for (const d of [-1, 1]) {
    shape(
      c,
      [
        [-44, 0],
        [-94, 33 * d],
        [-80, 7 * d],
      ],
      '#f63a34',
      amber,
      3,
    )
    shape(
      c,
      [
        [-12, 26 * d],
        [-25, 44 * d],
        [11, 25 * d],
      ],
      '#eb1e42',
      amber,
      2,
    )
  }
  rect(c, -53, -33, 110, 66, 33, ramp(c, -30, 27, '#ffb41e', '#ff6422', '#ffcc6a'), '#e92731', 4)
  for (let i = 0; i < 3; i++) arc(c, -32 + i * 14, 0, 21, -1.04, 1.04, lemon, 3)
  disc(c, 33, -5, 13, milk, ink, 2)
  disc(c, 36, -6, 8, ink)
  disc(c, 39, -10, 3, milk)
  arc(c, 43, 4, 7, 0.2, 2.6, ink, 3)
  shape(
    c,
    [
      [6, -29],
      [6, -48],
      [15, -39],
      [22, -53],
      [27, -39],
      [38, -44],
      [32, -28],
    ],
    amber,
    lemon,
    3,
  )
  disc(c, 21, -35, 4, '#13c4bc')
  c.restore()
}

function treasury(c: Canvas, g: Rescue) {
  miniature(c, g)
  const seal = (x: number, y: number) => {
    disc(c, x, y, 20, '#b12233', '#ffd36e', 4)
    disc(c, x, y + 4, 7, milk)
    for (const d of [-1, 1]) {
      disc(c, x + d * 4, y - 7, 3.6, milk)
      disc(c, x + d * 10, y - 2, 3.1, milk)
    }
  }
  const jade = '#007d84',
    teal = '#4feace'
  rect(c, 42, 510, 636, 551, 8, '#281940', ink, 4)
  rect(c, 318, 216, 362, 259, 5, ramp(c, 227, 480, '#221838', '#124354'))
  for (let i = 0; i < 5; i++) {
    const x = 513 + 36 * i
    shape(
      c,
      [
        [x - 16, 347],
        [x, 260],
        [x + 16, 347],
        [x, 437],
      ],
      '#253256',
      '#4a4864',
      3,
    )
  }
  disc(c, 435, 374, 111, jade, amber, 5)
  disc(c, 435, 374, 99, '#144878', teal, 3)
  disc(c, 435, 374, 86, '#0b827b')
  disc(c, 435, 374, 71, '#ffdd8c')
  const trim = (x: number, y: number, w: number, h: number) => {
    rect(c, x, y, w, h, 3, ramp(c, y, y + h, '#f94c34', '#b3182e', '#711329'), '#4c121e', 4)
    line(c, x + 3, y + 2, x + w - 3, y + 2, '#ffcf74', 4)
    line(c, x + 3, y + h - 4, x + w - 3, y + h - 4, amber, 3)
  }
  trim(320, 474, 366, 38)
  trim(319, 235, 21, 235)
  for (let i = 0; i < 2; i++) {
    const x = i ? 675 : 6
    trim(x, 116, 39, 952)
    line(c, x + 6, 120, x + 6, 1058, '#ffcc55', 4)
    line(c, x + 30, 122, x + 30, 1058, '#ff6954', 4)
    for (let j = 0; j < 5; j++) {
      const y = 160 + 214 * j
      rect(c, x - 2, y - 23, 43, 47, 5, jade, amber, 3)
      if (j % 2) star(c, x + 19, y, 16, amber, 4)
      else seal(x + 19, y)
    }
  }
  trim(35, 114, 648, 26)
  line(c, 38, 124, 682, 124, jade, 15)
  for (let j = 0; j <= 30; j++) line(c, 60 + j * 20, 117, 60 + j * 20, 129, teal, 3)
  for (const d of [-1, 1]) line(c, 360 + d * 307, 123, 360 + d * 349, 103, jade, 16)
  seal(360, 124)
  for (let i = 0; i < 3; i++) {
    const y = [16, 11, 4][i]
    line(c, CHUTE + 5, shelf(CHUTE) + y, 670, shelf(670) + y, ['#741523', jade, '#ffe390'][i], [32, 20, 4][i])
  }
  seal(CHUTE + 11, shelf(CHUTE) + 13)
  for (let i = 0; i < COUNT; i++) rect(c, X(i) - 42, Y(i) - 42, 84, 84, 10, '#281c46', '#534061', 3)
  for (let i = 0; i < 14; i++) line(c, 56 + i * 45, 1072, 75 + i * 45, 1060, '#dd8f34', 8)
}

function royalCat(c: Canvas, g: Rescue) {
  const m = rescuePose(g)
  const orange = ramp(c, -168, -15, '#ffcb3d', '#ff901a', '#f56412')
  const door = ease(g.elapsed / 0.2) * (m.win ? 1 : 0)
  for (const d of [-1, 1]) {
    c.save()
    c.translate(427 + d * (42 + 92 * door), 383 - 61 * door)
    c.rotate(d * 0.93 * door)
    c.globalAlpha *= 1 - door
    rect(c, -42, -92, 84, 184, 10, '#103450', '#33122a', 4)
    for (let j = -1; j < 2; j++) rect(c, j * 24 - 11, -85, 22, 170, 3, j ? '#105366' : '#0b7280')
    for (const y of [-63, 63]) {
      line(c, -34, y, 34, y, '#bb773a', 10)
      disc(c, 29, y, 5, amber)
    }
    c.restore()
  }
  c.save()
  shadow(c, 429, 477, 82, 13)
  c.translate(m.x, m.y)
  c.scale(m.size * (1 + 0.32 * m.dive - 0.18 * m.impact), m.size * (1 - 0.31 * m.dive + 0.18 * m.impact))
  c.rotate(-m.tilt - m.jump * 0.17)
  for (const d of [-1, 1]) {
    disc(c, 33 * d, -14, 16, '#ffdf90', ink, 4)
    const y = -61 + Math.sin(g.ambient * 7 + d) * 10
    line(c, 35 * d, -35, 66 * d, y, ink, 31)
    line(c, 35 * d, -35, 66 * d, y, '#ff8523', 23)
    disc(c, 67 * d, y, 14, '#ffdc9a', ink, 3)
  }
  disc(c, 0, -47, 45, '#ff9426', ink, 4)
  disc(c, 0, -39, 29, '#fff4cf')
  line(c, -32, -65, 29, -65, '#b91645', 13)
  disc(c, 0, -56, 12, '#ffba09', ink, 3)
  disc(c, -3, -60, 3, '#fff396')
  for (const d of [-1, 1]) {
    shape(
      c,
      [
        [d * 64, -105],
        [d * 60, -168],
        [d * 19, -141],
      ],
      '#ff9e1c',
      ink,
      5,
    )
    shape(
      c,
      [
        [d * 56, -125],
        [d * 54, -155],
        [d * 29, -136],
      ],
      '#ff6354',
    )
  }
  rect(c, -67, -148, 134, 91, 39, orange, ink, 5)
  for (const x of [-16, 0, 16]) line(c, x, -145, x * 0.82, -134 + (x ? 0 : 6), '#e66106', 8)
  rect(c, -48, -98, 96, 40, 20, '#fff1c2')
  for (const d of [-1, 1]) {
    const x = d * 28
    if (m.win || g.frozen) {
      arc(c, x, -103, 15, Math.PI + 0.16, Math.PI * 2 - 0.16, ink, 6)
    } else {
      disc(c, x, -111, 20, '#fff', ink, 3.5)
      disc(c, x + 4, -108, 9, ink)
      disc(c, x + 6, -112, 3, milk)
      line(c, x + 14 * d, -130, x - 10 * d, -138, '#72320b', 5)
    }
    line(c, d * 51, -95, d * 73, -99, '#643617', 3)
    line(c, d * 50, -88, d * 72, -84, '#643617', 3)
    line(c, d * 48, -101, d * 41, -97, '#ff7c68', 4)
  }
  if (m.win) arc(c, 0, -88, 14, 0, Math.PI, ink, 6)
  else {
    disc(c, 0, -81, 14 + 3 * Math.abs(Math.sin(g.ambient * 8)), ink)
    disc(c, 0, -73, 8, '#fc4860')
    rect(c, -8, -94, 16, 7, 2, milk)
  }
  shape(
    c,
    [
      [-7, -100],
      [0, -94],
      [7, -100],
    ],
    ink,
  )
  c.rotate(-0.13)
  shape(
    c,
    [
      [-24, -148],
      [-32, -176],
      [-11, -165],
      [0, -188],
      [12, -165],
      [33, -177],
      [24, -148],
    ],
    amber,
    ink,
    4,
  )
  line(c, -23, -152, 23, -152, lemon, 6)
  disc(c, 0, -163, 7, '#e7233b', milk, 3)
  c.restore()
}

function threat(c: Canvas, g: Rescue) {
  const x = wallX(g)
  if (g.cfg.hazard === 'press') {
    rect(c, x - 8, 325, 696 - x, 58, 9, '#687492', ink, 5)
    rect(c, x - 19, 239, 48, 233, 7, '#292535', ink, 6)
    for (let i = 0; i < 7; i++) line(c, x - 10, 255 + i * 30, x + 21, 270 + i * 30, amber, 14)
    for (let i = -2; i <= 2; i++) {
      const y = 355 + 45 * i
      shape(
        c,
        [
          [x - 25, y - 23],
          [x - 88, y],
          [x - 25, y + 23],
        ],
        ramp(c, y - 20, y + 21, '#bac7ef', '#fff', '#73869d'),
        ink,
        3,
      )
      line(c, x - 78, y, x - 27, y - 7, '#ffffff', 2)
    }
    rect(c, x - 30, 238, 16, 232, 5, '#d0d8e4', '#334368', 4)
  } else if (g.cfg.hazard === 'serpent') {
    c.save()
    c.translate(x - 53, 463)
    const green = '#44b157'
    arc(c, 0, -30, 44, -1.5, Math.PI * 1.2, ink, 62)
    arc(c, 0, -30, 44, -1.5, Math.PI * 1.2, green, 54)
    line(c, -7, -36, 24, -107, ink, 67)
    line(c, -7, -36, 24, -107, green, 56)
    rect(c, -61, -182, 122, 102, 32, green, ink, 5)
    rect(c, -58, -130, 94, 46, 17, '#6f1235', ink, 5)
    for (const d of [-1, 1]) {
      disc(c, d * 27, -148, 18, amber, ink, 3)
      line(c, d * 27 - 4, -155, d * 27 - 4, -143, ink, 7)
      shape(
        c,
        [
          [d * 35 - 10, -129],
          [d * 35, -105],
          [d * 35 + 7, -129],
        ],
        '#fffbce',
      )
    }
    const s = Math.sin(g.ambient * 6) * 6
    line(c, -25, -94, -72, -70 + s, '#ff2361', 8)
    for (const d of [-1, 1]) line(c, -70, -70 + s, -85, -70 + s + d * 10, '#ff2361', 5)
    c.restore()
  }
}

function gem(c: Canvas, code: number, t: number) {
  if (code >= WALL) {
    rect(c, -42, -42, 84, 84, 8, '#994919', '#382136', 3)
    for (let j = -1; j <= 1; j++) rect(c, j * 24 - 10, -36, 20, 72, 3, '#bf671f')
    for (const d of [-1, 1]) {
      line(c, -30, -30 * d, 30, 30 * d, '#653316', 17)
      line(c, -30, -30 * d, 30, 30 * d, '#f6ae4d', 12)
      rect(c, -36, d * 34 - 6, 72, 12, 3, '#fac470')
      if (code === REINFORCED) rect(c, d * 22 - 5, -40, 11, 80, 2, '#9ea3c7', '#343842', 3)
      for (const s of [-1, 1]) disc(c, 22 * d, 32 * s, 4.8, '#ffdd8a', '#412416', 1.8)
    }
    if (code === WALL) {
      line(c, 6, -36, -10, -2, '#442017', 4)
      line(c, -10, -2, 5, -7, '#442017', 4)
      line(c, 5, -7, -3, 14, '#442017', 4)
    }
    return
  }
  const j = pigment(code)
  rect(c, -42, -39, 84, 82, 17, dark[j], '#301129', 2)
  rect(c, -42, -42, 84, 78, 18, ramp(c, -42, 34, lite[j], gems[j], dark[j]))
  rect(c, -36, -37, 72, 64, 14, ramp(c, -37, 24, gems[j], gems[j], lite[j]), lite[j], 2)
  c.save()
  c.scale(1, -1)
  shape(c, icons[j], ramp(c, -18, 19, lite[j], gems[j], lite[j]), dark[j], 2.8)
  c.restore()
  line(c, -25, -31, -13, -31, milk, 4)
  disc(c, -30, -27, 2, milk)
  if (isRocket(code)) {
    c.rotate(0.08 * Math.sin(t * 7))
    shape(
      c,
      [
        [-24, 30],
        [-15, 0],
        [0, -36],
        [16, 2],
        [24, 30],
        [0, 15],
      ],
      '#ff2529',
      ink,
      3,
    )
    rect(c, -14, -16, 28, 41, 7, '#fff', ink, 2)
    line(c, -13, 19, 13, 19, '#fc3451', 8)
    disc(c, 0, -1, 9, '#60dfff', '#194796', 3)
    disc(c, -3, -4, 3, milk)
  } else if (isBomb(code)) {
    line(c, 4, -24, 19, -35, milk, 5)
    disc(c, -4, 5, 29, ramp(c, -22, 24, '#616585', '#1e1523', '#1e1429'), ink, 3)
    arc(c, -4, 5, 22, 3.64, 4.71, '#fff', 4)
    star(c, 19, -35, 12, '#ffe437', 7, t * 3)
  }
}

function pebbles(c: Canvas, g: Rescue) {
  const f = g.field,
    r = f.r
  const colors = g.cfg.hazard === 'tide' ? iceColors : rockColors
  for (let i = 0; i < f.live; i++) {
    const x = f.x[i],
      y = f.y[i]
    const a = i * 1.761 + (x - y * 0.33) / r
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(r, r)
    shape(
      c,
      [
        [0.87, -0.43],
        [0.64, 0.55],
        [0.22, 1],
        [-0.8, 0.72],
        [-1, -0.2],
        [-0.5, -0.92],
        [0.42, -1],
      ],
      colors[stoneTint(i, g.cfg.seed)],
      '#4d5471',
      0.09,
    )
    shape(
      c,
      [
        [0.22, 1],
        [0.87, -0.43],
        [0.06, -0.09],
        [-0.8, 0.72],
      ],
      'rgba(36,38,67,.28)',
    )
    shape(
      c,
      [
        [-0.5, -0.92],
        [0.42, -1],
        [0.06, -0.09],
        [-1, -0.2],
      ],
      'rgba(255,255,255,.44)',
    )
    c.restore()
  }
}

export function paintLite(g: Rescue, c: Canvas, t: number) {
  c.save()
  if (g.flip) {
    c.translate(720, 0)
    c.scale(-1, 1)
  }
  treasury(c, g)
  threat(c, g)
  for (let i = 0; i < COUNT; i++) {
    if (!g.cells[i]) continue
    const s = tileScale(g, i)
    c.save()
    c.translate(X(i), Y(i) + g.fall[i])
    c.scale(s, s)
    gem(c, g.cells[i], g.ambient)
    c.restore()
  }
  pebbles(c, g)
  for (let i = 0; i < g.cfg.pins; i++) {
    if (!(g.pins & (1 << i)) && (g.pullAge[i] < 0 || g.pullAge[i] > 0.23)) continue
    const x = pinPosition(g, i),
      y = g.pinHeight(i)
    rect(
      c,
      x + 18,
      y - 12,
      249,
      24,
      12,
      ramp(c, y - 12, y + 12, '#fffda9', '#ffb612', '#ff7600'),
      '#6f3210',
      3,
    )
    rect(c, x + 25, y - 16, 27, 32, 5, amber, '#7e3f1f', 3)
    line(c, x + 59, y - 6, x + 255, y - 6, lemon, 4)
    arc(c, x, y + 1, 27, 0, TAU, '#7e3200', 22)
    arc(c, x, y - 1, 27, 0, TAU, amber, 15)
    arc(c, x, y - 1, 27, 3.28, 5.5, '#fff097', 7)
  }
  royalCat(c, g)
  c.restore()
  paintHUD(g, c, t)
}

function clock(c: Canvas, g: Rescue) {
  if (g.field.batches > 1) {
    const n = g.field.batches,
      center = g.left(135),
      y = 167
    rect(c, center - 62, y - 19, 124, 37, 18, '#2c1038ad', '#ffe199', 2)
    for (let i = 0; i < n; i++) {
      const p = (g.field.drained / g.field.target) * n
      const x = center + (i - (n - 1) / 2) * 33
      disc(c, x, y, 10, p >= i + 1 ? '#71fad5' : p >= i ? '#ffd61c' : '#6a566b', '#fff1cd', 2)
    }
  }
  const a = g.ambient,
    alarm = g.urgency
  const danger = g.frozen ? '#37dbff' : alarm > 0.25 ? '#ff233a' : '#ffae00'
  const color = g.frozen ? '#bafaff' : alarm > 0.2 ? '#ffdeb2' : milk
  const x = g.left(598),
    y = 166
  c.save()
  c.translate(x, y)
  const q = 1 + Math.sin(a * 13) * 0.062 * alarm
  c.scale(q, q)
  rect(c, -58, -26, 116, 55, 27, '#461227', '#381226', 5)
  rect(c, -58, -28, 116, 52, 26, g.frozen ? '#1d4872' : '#632534', danger, 4)
  disc(c, -31, -2, 22, danger, ink, 3)
  disc(c, -31, -2, 17, '#3f1930')
  arc(
    c,
    -31,
    -2,
    18,
    -Math.PI / 2,
    -Math.PI / 2 + TAU * clamp(g.frozen ? g.frost / 12 : g.timer / g.duration),
    milk,
    3.8,
  )
  if (g.frozen) {
    for (let i = 0; i < 3; i++)
      line(
        c,
        -31 - 12 * Math.cos((i * TAU) / 6),
        -2 - 12 * Math.sin((i * TAU) / 6),
        -31 + 12 * Math.cos((i * TAU) / 6),
        -2 + 12 * Math.sin((i * TAU) / 6),
        '#a3f6ff',
        3.5,
      )
  } else {
    line(c, -31, -13, -31, -2, milk, 3.5)
    line(c, -31, -2, -23, 3, milk, 3.5)
  }
  text(c, Math.ceil(g.frozen ? g.frost : g.timer), 20, -3, 38, color, ink, 2, 58)
  c.restore()
}

function cues(c: Canvas, g: Rescue) {
  const a = g.ambient,
    tip = g.hint
  const show = g.active && tip >= 0 && (!g.running || g.since > (g.cfg.tutorial ? 0.35 : 2.6))
  const cleared = g.cleared
  for (let i = 0; i < g.cfg.pins; i++) {
    if (!(g.pins & (1 << i))) continue
    const lock = Math.max(0, g.lock[i] - cleared)
    const x = g.left(pinX),
      y = g.pinHeight(i),
      d = g.flip ? -1 : 1
    if (lock) {
      disc(c, x, y, 21, '#472035')
      arc(c, x, y - 3, 8, Math.PI, TAU, '#f7e2bd', 4.5)
      rect(c, x - 11, y - 3, 22, 14, 3, '#ffe893')
      disc(c, x, y + 3, 3, ink)
      rect(c, g.left(157) - 39, y - 18, 78, 36, 18, '#522037', '#ffce59', 2.8)
      const u = g.left(157) - 19
      shape(
        c,
        [
          [u - 12, y - 3],
          [u - 6, y - 11],
          [u + 6, y - 11],
          [u + 12, y - 3],
          [u, y + 11],
        ],
        '#2bcaff',
        '#bafcff',
        2,
      )
      text(c, lock, g.left(157) + 13, y - 1, 25, milk, ink, 2, 38)
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(a * 5)
      disc(c, x, y, 18, '#6a2805')
      arrow(c, x + 8 * d, y, x - 8 * d, y, lemon, 4.5)
      for (let j = 0; j < 3; j++) {
        const u = g.left(153 + 33 * j)
        line(c, u + 4 * d, y - 5, u - 4 * d, y, '#8b3a01', 3.7)
        line(c, u + 4 * d, y + 5, u - 4 * d, y, '#8b3a01', 3.7)
      }
      star(c, x + 18 * d, y - 23, 7 + 6 * pulse, '#fffadb', 4, a)
    }
  }
  for (let i = 0; i < COUNT; i++) {
    const code = g.cells[i]
    if (code <= 4 || code >= WALL) continue
    const x = g.left(X(i)),
      y = Y(i) + g.fall[i]
    const d = g.flip ? -1 : 1,
      k = 1 + 0.2 * Math.sin(a * 8 + i)
    const rad = 11 * k
    if (isRocket(code)) {
      star(c, x, y + 31, rad, '#ff6500', 6, a * 2)
      star(c, x, y + 31, rad * 0.73, lemon, 4, a)
    } else {
      star(c, x + 15 * d, y - 30, rad, '#ffb103', 7, a * 3)
      star(c, x + 15 * d, y - 30, rad * 0.74, milk, 5, a * 3)
    }
    rect(c, x - 40, y - 40, 80, 80, 18, 'rgba(0,0,0,0)', '#fff269', 3.7)
    star(c, x - 32 * d, y - 34, rad, milk, 4, a)
  }
  if (!show) return
  const pause = g.ctx.reduce ? 0 : (Math.cos(a * 6) + 1) / 2
  const onPin = tip >= COUNT
  const x = onPin ? g.left(pinX) : g.left(X(tip)),
    y = onPin ? g.pinHeight(tip - COUNT) : Y(tip) + g.fall[tip]
  c.save()
  const rad = (onPin ? 41 : 50) + pause * 5
  arc(c, x, y, rad, 0, TAU, '#8d3d10', 7)
  arc(c, x, y, rad, 0, TAU, '#fff37d', 5)
  for (let i = 0; i < 3; i++) {
    const u = a * 1.4 + (TAU * i) / 3
    star(c, x + Math.cos(u) * rad, y + Math.sin(u) * rad, 9, milk, 4, u)
  }
  const d = x > 480 ? -1 : 1
  c.translate(x + d * (19 + 18 * pause), y + (y > 970 ? -1 : 1) * (13 + 20 * pause))
  c.scale(d, y > 970 ? -1 : 1)
  c.rotate(-0.55)
  // A chunky white glove points at the live target, never a text tutorial.
  for (let i = 0; i < 2; i++) {
    const color = i ? milk : ink
    const edge = i ? 0 : 9
    line(c, 0, 0, 0, 43, color, 18 + edge)
    line(c, 16, 19, 16, 46, color, 17 + edge)
    line(c, 30, 24, 30, 46, color, 16 + edge)
    line(c, 42, 32, 40, 45, color, 15 + edge)
    line(c, -19, 34, 5, 55, color, 18 + edge)
    rect(c, -8 - edge / 2, 33 - edge / 2, 55 + edge, 40 + edge, 18, color)
    rect(c, -1 - edge / 2, 58 - edge / 2, 43 + edge, 19 + edge, 9, color)
  }
  rect(c, 0, 61, 41, 13, 5, '#ffd000', '#91441c', 3)
  line(c, 8, 22, 8, 35, '#c9a579', 2.5)
  line(c, 24, 26, 24, 36, '#c9a579', 2.5)
  c.restore()
}

function particles(c: Canvas, g: Rescue) {
  if (g.ctx.reduce) return
  const fx = g.sparks
  for (let i = 0; i < fx.length; i++) {
    const p = fx[i],
      x = g.left(p.x),
      y = p.y,
      age = p.age,
      q = clamp(age / 0.5)
    c.save()
    c.globalAlpha *= 1 - q * q
    if (p.kind === 'rocket') {
      const life = clamp(1 - age / 0.3)
      c.globalAlpha *= life
      const top = 515,
        height = BASE - top
      const grad = c.createLinearGradient(x - 52, 0, x + 52, 0)
      grad.addColorStop(0, 'rgba(255,124,0,0)')
      grad.addColorStop(0.28, '#ffe633')
      grad.addColorStop(0.5, '#fff')
      grad.addColorStop(0.72, '#ffe633')
      grad.addColorStop(1, 'rgba(250,86,10,0)')
      rect(c, x - 52, top, 104, height, 8, grad)
      for (let j = 0; j < 9; j++) {
        const a = j * 51 + life * 124
        star(c, x + (j % 2 ? 1 : -1) * 44, top + a, 19, '#fff', 4, a)
      }
    } else if (p.kind === 'deny') {
      c.globalAlpha *= 1 - q
      for (const d of [-1, 1]) {
        line(c, x - 16, y - 16 * d, x + 16, y + 16 * d, ink, 14)
        line(c, x - 16, y - 16 * d, x + 16, y + 16 * d, '#ff3f45', 9)
      }
    } else if (p.kind === 'tile') {
      if (age < 0.07) {
        c.globalAlpha *= 1 - age / 0.07
        rect(c, x - 42, y - 42, 84, 84, 14, milk)
      } else
        for (let j = 0; j < (g.low ? 3 : 7); j++) {
          const a = j * 2.399 + i * 1.32,
            r = 94 * Math.sin(q * 1.7) * (0.7 + 0.2 * (j % 3))
          const u = x + Math.cos(a) * r,
            v = y + Math.sin(a) * r + 92 * q * q - 34 * q
          const w = 11 * (1 - q) + 1
          shape(
            c,
            [
              [u - w, v - w * 0.61],
              [u + w, v - w],
              [u + w * 0.55, v + w],
              [u - 0.36 * w, v + w],
            ],
            p.shade,
            milk,
            1.7,
          )
        }
    } else {
      const r = 22 + (p.kind === 'bomb' ? 148 : 81) * ease(q * 1.8)
      if (age < 0.28) arc(c, x, y, r, 0, TAU, p.shade, Math.max(1, 12 - 46 * age))
      image(c, 'vfx_ring_shockwave', x, y, r * 2.1, r * 2.1, 0, 0.72 * (1 - q))
      if (p.kind === 'pin') image(c, 'vfx_smoke_cartoon_puff', x, y - 65 * q, 85 + q * 92, undefined, q, 0.62)
      if (p.kind === 'bomb') image(c, 'vfx_flare_core_glow', x, y, 265, 265, q, 0.84)
      for (let j = 0; j < (g.low ? 6 : 12); j++) {
        const a = j * 2.37 + q
        star(c, x + r * Math.cos(a), y + r * Math.sin(a), 17 * (1 - q), j % 2 ? milk : p.shade, 4, a)
      }
    }
    c.restore()
  }
}

function peril(c: Canvas, g: Rescue) {
  const a = g.ambient
  const d = g.flip ? -1 : 1
  const x = g.left(427),
    m = rescuePose(g)
  if (g.cfg.hazard === 'tide') {
    const p = 1 - g.timer / g.duration
    const h = 25 + 179 * clamp(p) - 220 * ease(g.elapsed / 0.45) * (m.win ? 1 : 0)
    if (h > 0) {
      const y = 473 - h
      const points: XY[] = [[g.left(343), 474]]
      for (let j = 0; j < 22; j++) points.push([g.left(343 + 15.6 * j), y + 6 * Math.sin(j * 0.82 + a * 4)])
      points.push([g.left(670), 474])
      shape(c, points, ramp(c, y, 478, 'rgba(110,251,255,.77)', 'rgba(43,186,255,.55)', 'rgba(7,65,177,.79)'))
      for (let j = 1; j < 22; j++) line(c, ...points[j], ...points[j + 1], '#a3ffff', 4)
      for (let j = 0; j < 14; j++) {
        const u = g.left(352 + ((j * 49) % 307)),
          v = 473 - ((j * 97 + a * 37) % h)
        arc(c, u, v, 3 + (j % 5), 0, TAU, 'rgba(255,255,255,.75)', 1.7)
      }
    }
  }
  if (m.win) {
    if (!g.ctx.reduce) {
      const p = ease(g.elapsed / 0.76)
      const cx = g.left(424 - 62 * p),
        cy = 369 + 99 * p
      c.save()
      c.globalAlpha *= 1 - p
      arc(c, cx, cy, 42 + 300 * p, 0, TAU, lemon, 13)
      for (let j = 0; j < 21; j++) {
        const b = (TAU * j) / 21,
          r = 117 + 325 * p
        line(
          c,
          cx + r * Math.cos(b),
          cy + r * Math.sin(b),
          cx + r * 1.45 * Math.cos(b),
          cy + r * 1.45 * Math.sin(b),
          j % 2 ? milk : lemon,
          j % 2 ? 13 : 6,
        )
      }
      c.restore()
    }
    return
  }
  if (g.frozen) {
    const u = g.left(524)
    rect(c, u - 148, 269, 295, 205, 21, 'rgba(71,204,254,.26)', '#75efff', 3)
    for (let j = 0; j < 6; j++) {
      const q = g.left(365 + 52 * j)
      shape(
        c,
        [
          [q - 15, 271],
          [q + 15, 271],
          [q + 3, 292 + (j % 3) * 13],
        ],
        '#c0fbff',
      )
      star(c, q, 419 + Math.sin(j) * 31, 10, '#c2fbff', 6, j + a)
    }
  } else if (!m.lost) {
    for (const side of [-1, 1]) {
      const dx = side * 89 * d
      const y = 316 + 9 * Math.sin(a * 7 + side)
      shape(
        c,
        [
          [x + dx, y],
          [x + dx + side * 6 * d, y - 19],
          [x + dx + side * 12 * d, y - 5],
        ],
        '#40caff',
        milk,
        2,
      )
      disc(c, x + dx + side * 7 * d, y, 6, '#50ceff', milk, 2)
    }
    const t = a * 8
    const q = 1 + 0.13 * Math.sin(t)
    c.save()
    c.translate(g.left(505), 263)
    c.rotate(0.19 * d)
    c.scale(q, q)
    text(c, '!', 0, 1, 54, lemon, ink, 4)
    c.restore()
  }
  if (g.urgency || m.lost) {
    const q = m.lost ? 1 : g.urgency * (0.63 + 0.23 * Math.sin(a * 11))
    const grad = c.createRadialGradient(360, 541, 225, 360, 541, 574)
    grad.addColorStop(0, 'rgba(240,3,39,0)')
    grad.addColorStop(1, 'rgba(240,3,39,' + 0.63 * q + ')')
    c.fillStyle = grad
    c.fillRect(-240, 55, 1200, 1150)
    if (m.lost) {
      const r = 74 * ease(g.elapsed / 0.13)
      for (const v of [-1, 1]) {
        line(c, x - r, 377 - r * v, x + r, 377 + r * v, ink, 42)
        line(c, x - r, 377 - r * v, x + r, 377 + r * v, '#ff3645', 32)
        line(c, x - r, 370 - r * v, x + r, 370 + r * v, '#ff8a73', 6)
      }
    }
  }
  clock(c, g)
}

export function paintHUD(g: Rescue, c: Canvas, _t: number) {
  c.save()
  peril(c, g)
  cues(c, g)
  if (!g.ctx.reduce) {
    const a = g.ambient
    const flow = g.rushing
    for (let j = 0; j < 3; j++) {
      const i = (j * 17 + Math.floor(a * 1.5) * 7) % COUNT
      const r = clamp(Math.sin(((a * 1.5) % 1) * Math.PI))
      if (g.cells[i] && g.cells[i] < WALL)
        star(c, g.left(X(i) - 24), Y(i) - 24 + g.fall[i], 11 * r, milk, 4, r)
      if (flow > 0) {
        const x = g.left(X(j)),
          t = (a * 1.6 + j * 0.32) % 1
        image(
          c,
          'vfx_smoke_cartoon_puff',
          x,
          1061 - t * 62,
          45 + 62 * t,
          undefined,
          2 * t,
          flow * 0.66 * (1 - t),
        )
      }
    }
    particles(c, g)
  }
  c.restore()
}
