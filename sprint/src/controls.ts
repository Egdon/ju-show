import {
  disc,
  drawNineSlice,
  image,
  images,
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
import { ui } from './core/copy'
const { sin, cos, PI, min } = Math
export const dyes: Record<ModeId, string> = {
  gate: '#1e96ff',
  screw: '#ff5268',
  harvest: '#19c972',
  bus: '#0ea5e9',
  rescue: '#ff8a1f',
  tower: '#6366f1',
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
  c.rotate(-0.42)
  disc(c, 0, 3, r, '#d96b00', '#8c4200', r * 0.09)
  disc(c, 0, 0, r, '#ffe24d', '#fff8b3', r * 0.065)
  disc(c, 0, 0, r * 0.788, '#ffa81a', '#cc5c00', r * 0.052)
  polygon(c, [-r * 0.73, -r * 0.27, -r * 0.73, r * 0.27, -r * 0.34, 0], '#ffea66')
  c.save()
  c.scale(1.25, 0.88)
  disc(c, r * 0.084, 0, r * 0.424, '#fff4a3')
  c.restore()
  disc(c, r * 0.409, -r * 0.078, 0.079 * r, '#a64a00')
  star(c, -r * 0.42, -r * 0.7, r * 0.3, '#fff', 4)
  c.restore()
}
export function crown(c: Ctx, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r / 35, r / 35)
  const pts = [-35, -18, -17, -6, -1, -31, 17, -6, 34, -18, 24, 21, -23, 21]
  polygon(c, pts, '#ffc814', '#8c4700', 8)
  polygon(c, [-35, -18, -17, -6, -1, -31, 17, -6, 34, -18, 27, 5, -28, 5], '#fff28f')
  rect(c, -25, 14, 50, 11, 4, '#f59200', '#fff480', 2.5)
  for (const s of [-1, 1]) disc(c, s * 34, -18, 5, '#fff9a6', '#a85200', 2)
  polygon(c, [0, -9, 8, 1, 0, 12, -8, 1], '#ff4260', '#fff9db', 3.5)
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
      const pts = [-30, -9, -4, -9, -4, -24, 29, 0, -4, 24, -4, 10, -30, 10]
      polygon(c, pts, '#ffffff', 'rgba(15, 28, 54, 0.48)', 5)
      break
    }
    case 'x':
      for (const s of [-1, 1]) {
        line(c, 19 * s, -19, -19 * s, 19, '#8f1328', 14)
        line(c, 19 * s, -19, -19 * s, 19, '#fff', 9.5)
      }
      break
    case 'pause':
      image(c, 'icon_pause', 0, 0, 42, 46)
      break
    case 'gear':
      for (let i = 0; i < 8; i++) {
        c.rotate(PI / 4)
        rect(c, -7, -31, 14, 18, 4, '#f8fafc')
      }
      disc(c, 0, 0, 24, '#f8fafc')
      disc(c, 0, 0, 11, '#26395c')
      break
    case 'music':
    case 'muted':
      image(c, id === 'music' ? 'icon_audio_on' : 'icon_audio_off', 0, 0, 50, 48)
      break
    case 'coin':
      fish(c, 0, 0, 32)
      break
    case 'crown':
      crown(c, 0, 2, 33)
      break
    case 'gift': {
      c.rotate(-0.08)
      for (const s of [-1, 1]) {
        c.save()
        c.scale(s, 1)
        c.rotate(-0.34)
        rect(c, 3, -29, 30, 15, 8, '#ff5268', '#ffe159', 5)
        c.restore()
      }
      rect(c, -28, -11, 56, 43, 9, '#ff4760', '#9c1630', 4.5)
      rect(c, -32, -18, 64, 16, 6, '#ff6378', '#9c1630', 4)
      rect(c, -6, -19, 13, 51, 3, '#ffdf38')
      star(c, 21, -12, 10, '#fff', 4)
      break
    }
    case 'cup':
      for (const s of [-1, 1]) disc(c, 21 * s, -11, 12, '#e88b00', '#ffe466', 5.5)
      line(c, 0, 0, 0, 25, '#ffb800', 12)
      rect(c, -24, -27, 48, 42, 17, '#ffc414', '#fff080', 4.5)
      rect(c, -23, -28, 46, 8, 3, '#fff9c4')
      rect(c, -21, 22, 42, 12, 5, '#e8760c', '#ffe659', 3.5)
      star(c, 0, -6, 13, '#fff9cc', 5)
      break
    case 'home':
      rect(c, -24, -6, 48, 33, 6, '#ffffff', '#1b2a4a', 4)
      rect(c, -8, 4, 16, 24, 4, '#f59e0b')
      polygon(c, [-32, 0, 0, -29, 33, 0, 24, 8, 0, -11, -23, 8], '#ff5268', '#9c1630', 5)
      break
    case 'tiles':
      for (let i = 0; i < 4; i++) {
        const x = -29 + (i % 2) * 32,
          y = -29 + Math.floor(i / 2) * 32
        rect(c, x, y, 26, 26, 7, ['#ff5268', '#ffcf24', '#38bdf8', '#22d47b'][i], '#1b2a4a', 3.8)
        line(c, x + 5, y + 4, x + 20, y + 4, 'rgba(255,255,255,0.75)', 2.8)
      }
      break
    case 'daily':
      rect(c, -31, -25, 62, 54, 10, '#ffffff', '#1b2a4a', 4.5)
      rect(c, -31, -27, 62, 18, 7, '#ff4d63')
      for (const s of [-1, 1]) rect(c, s * 17 - 3, -34, 7, 15, 3, '#ffd538', '#8c4700', 2.5)
      star(c, 0, 9, 17, '#ff9d14', 5)
      break
    case 'city':
      for (let i = -1; i < 2; i++) {
        const y = i === 0 ? -19 : -4
        rect(c, i * 22 - 10, y, 20, 28 - y, 4, i === 0 ? '#fff2b3' : '#7dd3fc', '#1b2a4a', 3.5)
        for (let j = 0; j < 2; j++) rect(c, i * 22 - 5, y + 6 + j * 11, 10, 6, 2, '#0284c7')
      }
      crown(c, 0, -20, 21)
      break
    case 'break':
      polygon(c, [-5, -31, 26, -31, 6, -5, 26, -5, -17, 36, -7, 6, -28, 7], '#ffa612', '#8c4200', 7)
      polygon(c, [-5, -31, 25, -31, -4, -1, 8, -2, -17, 36, -7, 6, -28, 7], '#fff59a')
      star(c, -24, -16, 11, '#fff', 4)
      break
    case 'magnet':
      c.rotate(0.58)
      for (const [size, color] of [
        [29, '#8c142a'],
        [21, '#ff3b5c'],
        [9, '#ff8a9b'],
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
      for (const s of [-1, 1]) rect(c, s * 20 - 12, -27, 24, 18, 4, '#fff', '#1b2a4a', 3.5)
      star(c, 0, -24, 11, '#ffea5e', 4)
      break
    case 'smash':
      c.rotate(0.73)
      rect(c, -8, -6, 16, 47, 5, '#b45309', '#5c2800', 4.5)
      rect(c, -31, -21, 62, 27, 7, '#f59e0b', '#78350f', 5.5)
      rect(c, -28, -17, 56, 9, 5, '#fde047')
      for (const s of [-1, 1]) rect(c, s * 26 - 7, -26, 14, 36, 5, '#facc15', '#78350f', 4)
      star(c, -20, -25, 13, '#fff', 4)
      break
    case 'video':
      image(c, 'icon_ad_video', 0, 0, 62, 55)
      break
    case 'restart':
      image(c, 'icon_retry_return', 0, 0, 50, 50)
      break
    case 'lock':
      disc(c, 0, -12, 16, '#64748b', '#f1f5f9', 7)
      rect(c, -25, -7, 50, 36, 7, '#ffb800', '#fff49c', 3)
      disc(c, 0, 7, 6, ink)
      line(c, 0, 7, 0, 17, ink, 5.5)
      break
    default:
      paw(c, 0, 0, 32, '#fff')
  }
  c.restore()
}
export type Accent = 'red' | 'gold' | 'emerald' | 'blue' | 'purple' | 'ghost'
// [top, main, deep, textStroke, shine, lip]
const palette: Record<Accent, readonly [string, string, string, string, string, string]> = {
  gold: ['#ffe86b', '#ffb800', '#e68400', '#964700', '#fff9d6', '#b85d00'],
  red: ['#ff8a99', '#ff4d66', '#dc2644', '#8f1328', '#ffe4e8', '#ad1932'],
  blue: ['#70d2ff', '#22a2ff', '#0c78db', '#08488a', '#dff6ff', '#0b58a8'],
  emerald: ['#68f2ac', '#20d178', '#0ba85a', '#065e33', '#dcffed', '#087c45'],
  purple: ['#a3b4cc', '#7589a6', '#566987', '#2c3a52', '#e8eff8', '#3e4f6b'],
  ghost: ['#2f4466d8', '#1e304ed9', '#14223ae3', '#0e1729', '#ffffff58', '#0d1729dc'],
}
export function gloss(c: Ctx, x: number, y: number, w: number, h: number, accent: Accent, heavy = false) {
  const [top, main, deep, stroke, shine, lip] = palette[accent]
  const r = min(h * 0.42, w * 0.28),
    depth = heavy ? 10 : 6
  const inner = c.createLinearGradient(0, y, 0, y + h)
  inner.addColorStop(0, top)
  inner.addColorStop(0.45, main)
  inner.addColorStop(1, deep)
  // Soft cool drop shadow below the 3D toy lip
  rect(c, x + 1, y + depth + 4, w - 2, h, r, 'rgba(15, 28, 54, 0.22)')
  // Tactile hue-matched 3D bottom lip
  rect(c, x, y + depth, w, h, r, lip, stroke, heavy ? 3 : 2.2)
  // Glossy candy button body
  rect(c, x, y, w, h, r, inner, stroke, heavy ? 2.8 : 2)
  c.save()
  path(c, x + 2, y + 2, w - 4, h - 4, Math.max(4, r - 2))
  c.clip()
  if (accent !== 'purple' && accent !== 'ghost') {
    c.globalAlpha = heavy ? 0.3 : 0.24
    drawNineSlice(c, 'ui_btn_' + accent + '_gloss', x, y, w, h, 16)
    c.globalAlpha = 1
  }
  // Smooth Royal-Match style curved top pill reflection
  const pillH = Math.max(8, h * 0.36)
  const spec = c.createLinearGradient(0, y + 2, 0, y + 2 + pillH)
  spec.addColorStop(0, 'rgba(255, 255, 255, 0.48)')
  spec.addColorStop(1, 'rgba(255, 255, 255, 0.04)')
  rect(c, x + 7, y + 3, Math.max(4, w - 14), pillH, pillH * 0.48, spec)
  // Subtle crisp top hairline highlight
  line(c, x + r * 0.8, y + 4, x + w - r * 0.8, y + 4, shine, heavy ? 3.2 : 2)
  c.restore()
  rect(c, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(4, r - 1.5), '#00000000', shine, heavy ? 2 : 1.3)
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
      : scale * (g.pressed === id ? 0.945 : g.lastButton === id ? 1 + g.tap.x : 1)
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
        const size = primary ? min(56, h * 0.5) : min(38, h * 0.46)
        const offset = graphic ? min(h * 0.54, w * 0.22) : 0
        if (graphic) icon(c, graphic, -w * 0.5 + offset * 0.72 + 12, 0, offset * 1.12)
        const tint = palette[style][3]
        text(
          c,
          label,
          offset * 0.44,
          primary ? 2 : 1,
          size,
          '#ffffff',
          tint,
          primary ? 4.4 : 3.2,
          w - offset - 28,
        )
        text(c, label, offset * 0.44, primary ? -1 : -1, size, '#ffffff', tint, primary ? 3 : 2.2, w - offset - 28)
        if (primary) star(c, w * 0.41, -h * 0.34, 8 + 3 * cos(this.g.now * 6), '#fffdf2', 4)
      },
      zoom,
    )
  }
  round(id: string, graphic: string, x: number, y: number, style: Accent = 'purple', r = 36) {
    this.pose(id, x, y, 2 * r + 8, 2 * r + 8, () => {
      gloss(this.c, -r, -r, 2 * r, 2 * r, style)
      icon(this.c, graphic, 0, -1, 1.56 * r)
    })
  }
  plain(
    id: string,
    label: string,
    x: number,
    y: number,
    w = 205,
    h = 65,
    size = 30,
    tone: 'light' | 'dark' = 'light',
  ) {
    this.pose(id, x, y, w, h, () => {
      if (tone === 'dark') {
        rect(this.c, -w * 0.48, -h * 0.42, w * 0.96, h * 0.84, h * 0.42, '#eaf1fa', '#d0dfef', 2)
        text(this.c, label, 0, 0, size, '#334155', undefined, 0, w - 20)
      } else {
        text(this.c, label, 0, 0, size, '#f8fafc', 'rgba(15, 23, 42, 0.72)', 3, w)
      }
    })
  }
}
export function brand(c: Ctx, t: number) {
  c.save()
  const bob = sin(t * 2.3) * 4.5
  const breath = 1 + 0.012 * sin(t * 2.3)
  c.translate(360, 212 + bob)
  c.scale(breath, breath)
  if (images.ui_logo_title) {
    // Render our real sculpted 3D vinyl title logo with subtle breathing & glint
    c.save()
    c.shadowColor = 'rgba(15, 28, 54, 0.24)'
    c.shadowBlur = 18
    c.shadowOffsetY = 8
    image(c, 'ui_logo_title', 0, 0, 560, 297)
    c.restore()
    star(c, 188, -68, 12 + 4 * sin(t * 4.5), '#ffffff', 4, t * 0.45)
    star(c, -162, -74, 9 + 3 * cos(t * 3.8), '#fff9d6', 4, -t * 0.35)
  } else {
    // Clean sculpted fallback when bitmap art is unavailable (e.g., headless tests)
    image(c, 'ui_logo_title', 0, 0, 560, 297)
    viralText(c, dictTitle.one, -12, -52, 86, '#ffffff', '#ffd43b', 420, '#1b2a4a', 7)
    viralText(c, dictTitle.two, 0, 44, 112, '#fff9d6', '#ff9f0a', 520, '#1b2a4a', 9)
    crown(c, 198, -68, 42)
  }
  c.restore()
}
const dictTitle = { one: ui.titleOne, two: ui.titleTwo }

const abilities: Record<ModeId, string[]> = {
  gate: ['break', 'team', 'storm'],
  screw: ['slot', 'magnet', 'smash'],
  harvest: ['whirl', 'magnet', 'storm'],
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
        5,
      )
      for (const d of [-1, 1]) disc(c, d * 10, 1, 3.5, ink)
      polygon(c, [-4, 6, 4, 6, 0, 10], ink)
      c.restore()
    }
  } else if (kind === 'park' || kind === 'slot') {
    rect(c, -37, -31, 61, 63, 14, '#1ea1ff', '#fff', 4.5)
    if (kind === 'park') text(c, 'P', -7, -2, 55, 'white', ink, 2.5)
    else disc(c, -9, 0, 18, '#1e293b', '#bae6fd', 3)
    disc(c, 21, 17, 21, '#22d47b', '#065e33', 3.5)
    text(c, '+', 21, 13, 46, '#fff', '#065e33', 2)
  } else if (kind === 'storm') {
    c.rotate(0.55)
    polygon(c, [-19, -10, -34, -41, 0, -31, 33, -41, 18, -8, 40, 11, -40, 11], '#ff4d66', '#8f1328', 4.5)
    polygon(c, [-20, -20, 0, -29, 21, -20, 27, 9, 14, 29, 0, 35, -16, 27, -27, 10], '#ffb800', '#964700', 4.5)
    polygon(c, [-24, -8, -21, -20, 0, -25, 21, -20, 24, -8, 0, -4], '#38bdf8', '#0c4a6e', 2.8)
    for (const sign of [-1, 1]) {
      disc(c, sign * 11, 7, 10, '#fffce0', ink, 2.5)
      disc(c, sign * 9, 10, 5, ink)
    }
    star(c, 28, -16, 12, '#fff9a9', 4)
  } else if (kind === 'bomb') {
    line(c, 0, -18, 21, -36, ink, 9)
    line(c, 0, -18, 21, -36, '#fff', 4.5)
    disc(c, -6, 4, 31, '#1e293b', '#fef08a', 3.5)
    disc(c, -14, -6, 12, '#475569')
    disc(c, -19, -9, 6, '#e2e8f0')
    star(c, 24, -28, 22, '#ffcf24', 7)
    star(c, 24, -28, 10, '#fff', 4)
  } else if (kind === 'frost') {
    for (let i = 0; i < 6; i++) {
      c.rotate(PI / 3)
      line(c, 0, 0, 0, 35, '#e0f7ff', 6.5)
      for (const s of [-1, 1]) line(c, 0, 20, 11 * s, 28, '#7dd3fc', 5.5)
    }
    star(c, 0, 0, 22, '#fff', 6)
  } else if (kind === 'double') viralText(c, '×2', 0, 1, 60, '#fffef0', '#ffcf24', 79)
  else if (kind === 'undo') {
    image(c, 'icon_retry_return', -1, 0, 66, 60)
    star(c, -25, -26, 11, '#ffd840', 4)
  } else if (kind === 'shuffle') {
    for (const s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      c.translate(0, s * 15)
      polygon(
        c,
        [-31, -6, 12, -6, 12, -17, 38, 0, 12, 18, 12, 6, -31, 6],
        s > 0 ? '#fff9c3' : '#7dd3fc',
        ink,
        5,
      )
      c.restore()
    }
  } else if (kind === 'whirl') {
    for (let j = 0; j < 8; j++) {
      c.rotate(PI / 4)
      polygon(c, [0, 5, 16, 23, -5, 40, -3, 23], '#ffcf24', '#8c4700', 2.8)
    }
    disc(c, 0, 0, 16, '#ff7a14', '#fff9c4', 4.5)
    star(c, 0, 0, 11, '#fff', 4)
  } else if (kind === 'tow') {
    rect(c, -22, -37, 48, 18, 5, '#ffc60d', '#8c4700', 4)
    line(c, 0, -15, 0, 4, '#fff', 10)
    c.beginPath()
    c.arc(0, 17, 15, -PI * 0.5, PI)
    c.lineWidth = 9
    c.strokeStyle = '#ffffff'
    c.stroke()
    star(c, 25, 15, 10, '#fff15b', 4)
  } else icon(c, kind, 0, 0, 88)
  c.restore()
}
