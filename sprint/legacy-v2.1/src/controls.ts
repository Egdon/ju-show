import {
  disc,
  drawNineSlice,
  font,
  image,
  ink,
  line,
  path,
  rect,
  star,
  text,
  viralText,
  type Ctx,
} from './paint'
import type { Game } from './game'
import type { ModeId } from './core/types'
const { sin, cos, PI, max, min } = Math
export const dyes: Record<ModeId, string> = {
  gate: '#038bff',
  screw: '#ff3a6e',
  harvest: '#00af69',
  bus: '#1783c7',
  rescue: '#fa7e20',
  tower: '#912bc9',
}
export function polygon(c: Ctx, xy: number[], fill: string | CanvasGradient, edge = ink, width = 0) {
  c.beginPath()
  for (let i = 0; i < xy.length; i += 2) {
    if (i === 0) c.moveTo(xy[i], xy[i + 1])
    else c.lineTo(xy[i], xy[i + 1])
  }
  c.closePath()
  if (width) {
    c.lineWidth = width
    c.lineJoin = 'round'
    c.strokeStyle = edge
    c.stroke()
  }
  c.fillStyle = fill
  c.fill()
}
export function paw(c: Ctx, x: number, y: number, r: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  for (const s of [-1, 1]) {
    disc(c, s * 0.67, -0.24, 0.237, color)
    disc(c, s * 0.255, -0.652, 0.255, color)
    disc(c, s * 0.275, 0.37, 0.341, color)
  }
  disc(c, 0, 0.198, 0.434, color)
  c.restore()
}
export function fish(c: Ctx, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.rotate(-0.45)
  disc(c, 0, 3, r, '#f08003', ink, r * 0.115)
  disc(c, 0, 0, r, '#ffe143', '#fff692', r * 0.061)
  disc(c, 0, 0, r * 0.788, '#ffa416', '#db6001', r * 0.058)
  polygon(c, [-r * 0.73, -r * 0.27, -r * 0.73, r * 0.27, -r * 0.34, 0], '#ffe75a')
  c.save()
  c.scale(1.25, 0.88)
  disc(c, r * 0.084, 0, r * 0.424, '#fff290')
  c.restore()
  disc(c, r * 0.409, -r * 0.078, 0.079 * r, '#cf5e00')
  star(c, -r * 0.42, -r * 0.7, r * 0.33, '#fff', 4)
  c.restore()
}
export function crown(c: Ctx, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r / 35, r / 35)
  const pts = [-35, -18, -17, -6, -1, -31, 17, -6, 34, -18, 24, 21, -23, 21]
  polygon(c, pts, '#ffce0b', '#6d2852', 10)
  polygon(c, [-35, -18, -17, -6, -1, -31, 17, -6, 34, -18, 27, 5, -28, 5], '#fff083')
  rect(c, -25, 14, 50, 11, 4, '#fc9b00', '#fff26b', 3)
  for (const s of [-1, 1]) disc(c, s * 34, -18, 5, '#fff99a', '#af5612', 2)
  polygon(c, [0, -9, 8, 1, 0, 12, -8, 1], '#f31854', '#fffed4', 4)
  c.restore()
}
export function icon(c: Ctx, id: string, x: number, y: number, size: number) {
  c.save()
  c.translate(x, y)
  c.scale(size / 80, size / 80)
  switch (id) {
    case 'arrow':
    case 'next':
    case 'back': {
      if (id === 'back') c.scale(-1, 1)
      const pts = [-32, -10, -5, -10, -5, -26, 31, 0, -5, 26, -5, 11, -32, 11]
      polygon(c, pts, '#fffced', ink, 7)
      break
    }
    case 'x':
      for (const s of [-1, 1]) {
        line(c, 20 * s, -20, -20 * s, 20, ink, 17)
        line(c, 20 * s, -20, -20 * s, 20, '#fff', 11)
      }
      break
    case 'pause':
      image(c, 'icon_pause', 0, 0, 42, 46)
      break
    case 'gear':
      for (let i = 0; i < 8; i++) {
        c.rotate(PI / 4)
        rect(c, -7, -32, 14, 19, 3, '#fff6eb')
      }
      disc(c, 0, 0, 25, '#fff6eb')
      disc(c, 0, 0, 12, '#3a174e')
      break
    case 'music':
    case 'muted':
      image(c, id === 'music' ? 'icon_audio_on' : 'icon_audio_off', 0, 0, 51, 49)
      break
    case 'coin':
      fish(c, 0, 0, 32)
      break
    case 'crown':
      crown(c, 0, 2, 33)
      break
    case 'gift': {
      c.rotate(-0.108)
      for (const s of [-1, 1]) {
        c.save()
        c.scale(s, 1)
        c.rotate(-0.34)
        rect(c, 3, -29, 30, 15, 8, '#f3412b', '#ffdb37', 6)
        c.restore()
      }
      rect(c, -28, -11, 56, 43, 7, '#ff356d', ink, 6)
      rect(c, -32, -18, 64, 16, 5, '#ff4e44', ink, 5)
      rect(c, -6, -19, 13, 51, 3, '#ffde24')
      star(c, 21, -12, 11, '#fff', 4)
      break
    }
    case 'cup':
      for (const s of [-1, 1]) disc(c, 21 * s, -11, 12, '#ed8c0c', '#ffe259', 6)
      line(c, 0, 0, 0, 25, '#ffbb13', 12)
      rect(c, -24, -27, 48, 42, 17, '#ffc517', '#ffed65', 5)
      rect(c, -23, -28, 46, 8, 3, '#fff7be')
      rect(c, -21, 22, 42, 12, 5, '#fc7823', '#ffe449', 4)
      star(c, 0, -6, 14, '#fff5bb', 5)
      break
    case 'home':
      rect(c, -24, -6, 48, 33, 5, '#fffced', ink, 5)
      rect(c, -8, 4, 16, 24, 4, '#ec7734')
      polygon(c, [-32, 0, 0, -29, 33, 0, 24, 8, 0, -11, -23, 8], '#ff4e37', ink, 7)
      break
    case 'tiles':
      for (let i = 0; i < 4; i++) {
        const x = -29 + (i % 2) * 32,
          y = -29 + Math.floor(i / 2) * 32
        rect(c, x, y, 26, 26, 6, ['#ff3854', '#ffde16', '#3eeeff', '#06e892'][i], ink, 5)
        line(c, x + 5, y + 4, x + 20, y + 4, '#fffeffbe', 3)
      }
      break
    case 'daily':
      rect(c, -31, -25, 62, 54, 8, '#fffeef', ink, 6)
      rect(c, -31, -27, 62, 18, 6, '#ff3247')
      for (const s of [-1, 1]) rect(c, s * 17 - 3, -34, 7, 15, 3, '#fddd45', ink, 3)
      star(c, 0, 9, 17, '#ff9617', 5)
      break
    case 'city':
      for (let i = -1; i < 2; i++) {
        const y = i === 0 ? -19 : -4
        rect(c, i * 22 - 10, y, 20, 28 - y, 3, i === 0 ? '#fff0a4' : '#69dbf9', ink, 4)
        for (let j = 0; j < 2; j++) rect(c, i * 22 - 5, y + 6 + j * 11, 10, 6, 2, '#138ce2')
      }
      crown(c, 0, -20, 21)
      break
    case 'break':
      polygon(c, [-5, -31, 26, -31, 6, -5, 26, -5, -17, 36, -7, 6, -28, 7], '#ffa612', ink, 9)
      polygon(c, [-5, -31, 25, -31, -4, -1, 8, -2, -17, 36, -7, 6, -28, 7], '#fff59a')
      star(c, -24, -16, 12, '#fff', 4)
      break
    case 'magnet':
      c.rotate(0.58)
      for (const [size, color] of [
        [31, ink],
        [22, '#fb1c44'],
        [10, '#ff7681'],
      ] as const) {
        c.beginPath()
        c.moveTo(-20, -20)
        c.lineTo(-20, 5)
        c.arc(0, 5, 20, PI, 0, true)
        c.lineTo(20, -20)
        c.strokeStyle = color
        c.lineWidth = size
        c.stroke()
      }
      for (const s of [-1, 1]) rect(c, s * 20 - 12, -27, 24, 18, 3, '#fff', ink, 4)
      star(c, 0, -24, 12, '#ffee61', 4)
      break
    case 'smash':
      c.rotate(0.73)
      rect(c, -8, -6, 16, 47, 5, '#9d4d23', ink, 6)
      rect(c, -31, -21, 62, 27, 6, '#e87e10', ink, 7)
      rect(c, -28, -17, 56, 9, 5, '#ffd429')
      for (const s of [-1, 1]) rect(c, s * 26 - 7, -26, 14, 36, 4, '#ffd929', ink, 5)
      star(c, -20, -25, 14, '#fff', 4)
      break
    case 'video':
      image(c, 'icon_ad_video', 0, 0, 62, 55)
      break
    case 'restart':
      image(c, 'icon_retry_return', 0, 0, 50, 50)
      break
    case 'lock':
      disc(c, 0, -12, 16, '#542268', '#efeaff', 8)
      rect(c, -25, -7, 50, 36, 6, '#ffc117', '#fff58c', 3)
      disc(c, 0, 7, 6, ink)
      line(c, 0, 7, 0, 17, ink, 6)
      break
    default:
      paw(c, 0, 0, 32, '#fff')
  }
  c.restore()
}
export type Accent = 'red' | 'gold' | 'emerald' | 'blue' | 'purple' | 'ghost'
const palette: Record<Accent, readonly string[]> = {
  gold: ['#fff872', '#ffbe00', '#e05a00', '#743115', '#fffbcb'],
  red: ['#ff9d78', '#ff2149', '#ad0241', '#640428', '#ffddd7'],
  blue: ['#77f8ff', '#019cff', '#1030a0', '#071956', '#e8fdff'],
  emerald: ['#b2ff66', '#1ddf6a', '#008152', '#09532e', '#ecffb5'],
  purple: ['#db96ff', '#8641df', '#511694', '#2a0f55', '#fff3ff'],
  ghost: ['#4b348b', '#35205b', '#190937', '#1a0a33', '#f3d8ff'],
}
export function gloss(c: Ctx, x: number, y: number, w: number, h: number, accent: Accent, heavy = false) {
  const [top, main, deep, , shine] = palette[accent]
  const r = min(h * 0.39, w * 0.24),
    depth = heavy ? 13 : 7
  const inner = c.createLinearGradient(0, y, 0, y + h)
  inner.addColorStop(0, top)
  inner.addColorStop(0.43, main)
  inner.addColorStop(0.73, main)
  inner.addColorStop(1, deep)
  rect(c, x, y + depth, w, h, r, deep, ink, heavy ? 9 : 6)
  rect(c, x, y, w, h, r, inner, ink, heavy ? 8 : 5)
  c.save()
  path(c, x + 2, y + 2, w - 4, h - 4, r - 2)
  c.clip()
  if (accent !== 'purple' && accent !== 'ghost') {
    c.globalAlpha = heavy ? 0.46 : 0.36
    drawNineSlice(c, 'ui_btn_' + accent + '_gloss', x, y, w, h, 16)
    c.globalAlpha = 1
  }
  const light = c.createLinearGradient(0, y, 0, y + h)
  light.addColorStop(0, '#ffffff73')
  light.addColorStop(0.4, '#fffdfd18')
  light.addColorStop(0.42, '#ffffff00')
  light.addColorStop(1, '#4f052720')
  rect(c, x, y, w, h, r, light)
  line(c, x + r * 0.85, y + 6, x + w - r * 0.85, y + 6, shine, heavy ? 6 : 3)
  line(c, x + r * 0.5, y + h - 7, x + w - r * 0.5, y + h - 7, deep, 5)
  if (heavy)
    for (let i = 0; i < 8; i++)
      polygon(
        c,
        [x + 36 + i * 72, y + 1, x + i * 72 + 66, y + 1, x + i * 72 + 15, y + h, x + i * 72 - 14, y + h],
        '#fffdd424',
      )
  c.restore()
  rect(c, x + 2, y + 2, w - 4, h - 4, r - 1, '#00000000', shine, heavy ? 5 : 2.5)
}
export class Interface {
  constructor(
    readonly c: Ctx,
    readonly g: Game,
    readonly shift = 0,
  ) {}
  spot(id: string, x: number, y: number, w: number, h: number) {
    this.g.hotspots.push({ id, offer: this.g.offer(id), x: x + this.shift - w / 2, y: y - h / 2, w, h })
  }
  pose(id: string, x: number, y: number, w: number, h: number, draw: () => void, scale = 1) {
    this.spot(id, x, y, w, h)
    const c = this.c,
      g = this.g
    c.save()
    c.translate(x, y)
    const pulse = g.options.reduce
      ? 1
      : scale * (g.pressed === id ? 0.941 : g.lastButton === id ? 1 + g.tap.x : 1)
    c.scale(pulse, pulse)
    draw()
    c.restore()
  }
  button(
    id: string,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    style: Accent = 'gold',
    graphic = '',
    primary = false,
    zoom = 1,
  ) {
    const c = this.c
    this.pose(
      id,
      x,
      y,
      w,
      h,
      () => {
        gloss(c, -w * 0.5, -h * 0.5, w, h, style, primary)
        const size = primary ? min(73, h * 0.57) : min(42, h * 0.49)
        const offset = graphic ? min(h * 0.58, w * 0.23) : 0
        if (graphic) icon(c, graphic, -w * 0.5 + offset * 0.71 + 11, 0, offset * 1.19)
        const tint = palette[style][3]
        text(
          c,
          label,
          offset * 0.45,
          primary ? 4 : 2,
          size,
          '#fff5c5',
          tint,
          primary ? 7 : 5,
          w - offset - 24,
        )
        text(c, label, offset * 0.45, primary ? -1 : -2, size, '#fff', tint, primary ? 5 : 3, w - offset - 24)
        if (primary) star(c, w * 0.4, -h * 0.41, 11 + 5 * cos(this.g.now * 8), '#fff', 4)
      },
      zoom,
    )
  }
  round(id: string, graphic: string, x: number, y: number, style: Accent = 'purple', r = 36) {
    this.pose(id, x, y, 2 * r + 8, 2 * r + 8, () => {
      gloss(this.c, -r, -r, 2 * r, 2 * r, style)
      icon(this.c, graphic, 0, -1, 1.74 * r)
    })
  }
  plain(id: string, label: string, x: number, y: number, w = 205, h = 65, size = 30) {
    this.pose(id, x, y, w, h, () => {
      text(this.c, label, 0, 0, size, '#fff8dd', ink, 4, w)
    })
  }
}
export function brand(c: Ctx, t: number) {
  c.save()
  c.translate(362, 225 + cos(2.91 * t) * 5)
  c.rotate(-0.07 + sin(t * 1.44) * 0.009)
  const shape = [
    -310, -68, -249, -59, -301, -119, -100, -86, 48, -129, 75, -81, 259, -118, 216, -41, 312, -46, 256, 13,
    306, 85, 106, 59, 73, 108, -89, 83, -266, 110, -241, 68, -321, 64, -265, 2,
  ]
  polygon(c, shape, '#ff4160', '#220d36', 18)
  c.save()
  c.scale(0.96, 0.93)
  polygon(c, shape, '#c90245', '#ff9a22', 9)
  c.restore()
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, 1)
    polygon(c, [212, -31, 295, -64, 258, -13, 329, -31, 252, 51, 196, 50], '#ffd716', '#260b32', 11)
    polygon(c, [226, 0, 279, -38, 249, 4, 303, -15, 226, 36], '#fff7ac')
    c.restore()
  }
  c.save()
  c.rotate(-0.052)
  viralText(c, dictTitle.one, -23, -45, 116, '#ffffff', '#ffdc53', 371, '#421238', 10)
  c.restore()
  c.save()
  c.rotate(0.039)
  const label = dictTitle.two
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 121,
      y = 54 + (i % 2) * 4 + abs2(i - 1.5) * 3
    c.save()
    c.translate(x, y)
    c.rotate((i - 1.5) * 0.066 + (i % 2 ? 0.06 : -0.06))
    const size = 130 - (i % 3 ? 11 : 0)
    c.font = font(size)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.strokeStyle = '#301039'
    c.lineWidth = 26
    c.strokeText(label[i], 0, 16)
    c.strokeText(label[i], 0, 2)
    c.strokeStyle = '#b13006'
    c.lineWidth = 15
    c.strokeText(label[i], 0, 11)
    c.strokeStyle = '#ff8d07'
    c.lineWidth = 10
    c.strokeText(label[i], 0, 7)
    c.strokeStyle = '#fffac1'
    c.lineWidth = 5
    c.strokeText(label[i], 0, 0)
    const gradient = c.createLinearGradient(0, -62, 0, 67)
    gradient.addColorStop(0, '#fffec4')
    gradient.addColorStop(0.37, '#fff154')
    gradient.addColorStop(0.48, '#ffe240')
    gradient.addColorStop(0.49, '#ffbe04')
    gradient.addColorStop(1, '#ff8613')
    c.fillStyle = gradient
    c.fillText(label[i], 0, 0)
    c.restore()
  }
  c.restore()
  star(c, -230, -54, 27, '#fff', 4, sin(t) * 0.28)
  star(c, 194, -65, 21, '#fffbe2', 4, -t * 0.42)
  star(c, 215, 36, 24, '#fff', 4, t * 0.3)
  c.restore()
}
import { ui } from './core/copy'
const dictTitle = { one: ui.titleOne, two: ui.titleTwo }
const abs2 = Math.abs

const abilities: Record<ModeId, string[]> = {
  gate: ['break', 'team', 'storm'],
  screw: ['slot', 'magnet', 'smash'],
  harvest: ['whirl', 'magnet', 'team'],
  bus: ['park', 'shuffle', 'tow'],
  rescue: ['bomb', 'frost', 'smash'],
  tower: ['break', 'double', 'undo'],
}
export function powerIcon(c: Ctx, id: ModeId, i: number, x: number, y: number, size: number) {
  const kind = abilities[id][i]
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  if (kind === 'team') {
    for (const [x, y, tint] of [
      [-20, -6, '#ffca32'],
      [16, -15, '#fff'],
      [1, 12, '#ff981a'],
    ] as const) {
      c.save()
      c.translate(x, y)
      polygon(
        c,
        [-22, -3, -19, -22, -6, -14, 7, -14, 19, -22, 21, -3, 21, 12, 13, 19, -14, 19, -21, 12],
        tint,
        ink,
        6,
      )
      for (const d of [-1, 1]) disc(c, d * 10, 1, 3.5, ink)
      polygon(c, [-4, 6, 4, 6, 0, 10], ink)
      c.restore()
    }
  } else if (kind === 'park' || kind === 'slot') {
    rect(c, -37, -31, 61, 63, 12, '#0089ff', '#fff', 5)
    if (kind === 'park') text(c, 'P', -7, -2, 55, 'white', ink, 3)
    else disc(c, -9, 0, 18, '#2d0d5c', '#a7eeff', 3)
    disc(c, 21, 17, 21, '#4dff45', ink, 4)
    text(c, '+', 21, 13, 46, '#fff', ink, 2)
  } else if (kind === 'storm') {
    for (const s of [-1, 1]) {
      c.save()
      c.translate(s * 23, -1)
      c.rotate(-s * 0.27)
      icon(c, 'break', 0, 0, 48)
      c.restore()
    }
    icon(c, 'break', 0, 2, 83)
  } else if (kind === 'bomb') {
    line(c, 0, -18, 21, -36, ink, 10)
    line(c, 0, -18, 21, -36, '#fff', 5)
    disc(c, -6, 4, 31, '#1b1a43', '#fff29a', 4)
    disc(c, -14, -6, 12, '#5063b3')
    disc(c, -19, -9, 6, '#c9eeff')
    star(c, 24, -28, 23, '#ffcd0b', 7)
    star(c, 24, -28, 11, '#fff', 4)
  } else if (kind === 'frost') {
    for (let i = 0; i < 6; i++) {
      c.rotate(PI / 3)
      line(c, 0, 0, 0, 35, '#d5ffff', 7)
      for (const s of [-1, 1]) line(c, 0, 20, 11 * s, 28, '#79faff', 6)
    }
    star(c, 0, 0, 24, '#fff', 6)
  } else if (kind === 'double') viralText(c, '×2', 0, 1, 60, '#fffed4', '#ffdf1a', 79)
  else if (kind === 'undo') {
    image(c, 'icon_retry_return', -1, 0, 66, 60)
    star(c, -25, -26, 12, '#ffd840', 4)
  } else if (kind === 'shuffle') {
    for (const s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      c.translate(0, s * 15)
      polygon(
        c,
        [-31, -6, 12, -6, 12, -17, 38, 0, 12, 18, 12, 6, -31, 6],
        s > 0 ? '#fff9c3' : '#56fcff',
        ink,
        6,
      )
      c.restore()
    }
  } else if (kind === 'whirl') {
    for (let j = 0; j < 8; j++) {
      c.rotate(PI / 4)
      polygon(c, [0, 5, 16, 23, -5, 40, -3, 23], '#ffcc16', ink, 3)
    }
    disc(c, 0, 0, 16, '#ff7013', '#fffdb3', 5)
    star(c, 0, 0, 12, '#fff', 4)
  } else if (kind === 'tow') {
    rect(c, -22, -37, 48, 18, 4, '#ffc60d', ink, 5)
    line(c, 0, -15, 0, 4, '#fff', 11)
    c.beginPath()
    c.arc(0, 17, 15, -PI * 0.5, PI)
    c.lineWidth = 10
    c.strokeStyle = '#fcffee'
    c.stroke()
    star(c, 25, 15, 11, '#fff15b', 4)
  } else icon(c, kind, 0, 0, 88)
  c.restore()
}
