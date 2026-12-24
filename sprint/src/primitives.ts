import type { Game } from './game'
import { modes, type ModeId } from './core/types'
import { dyes, icon, Interface, type Accent } from './controls'
import { image, images, ink, line, path, rect, star, text, type Ctx } from './paint'
export const { PI, cos, sin, abs, min, max, floor } = Math
export const white = '#ffffff',
  gold = '#ffb800',
  dark = '#1e293b',
  porcelain = '#f8fafd',
  muted = '#64748b',
  mist = '#edf3fa',
  rim = '#d4e1f0'
export const clamp = (n: number) => min(1, max(0, n))
export const themes: Accent[] = ['gold', 'red', 'emerald', 'blue', 'red', 'purple']
export const animTime = (g: Game) => (g.options.reduce ? 1 : g.now)
export function cover(c: Ctx, fill: string | CanvasGradient) {
  c.fillStyle = fill
  c.fillRect(-4500, -4500, 9700, 10280)
}
export function fade(c: Ctx, t: number, b: number, from: string, to: string) {
  const grad = c.createLinearGradient(0, t, 0, b)
  grad.addColorStop(0, from)
  grad.addColorStop(1, to)
  c.fillStyle = grad
  c.fillRect(-4500, Math.min(t, b), 9700, Math.abs(b - t) + 0.6)
}
export function labelCapsule(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline?: string,
  width = 2.5,
) {
  rect(c, x - w / 2, y - h / 2, w, h, h / 2, fill, outline, outline ? width : 0)
}
export function bar(c: Ctx, x: number, y: number, w: number, h: number, pct: number, paint = gold) {
  labelCapsule(c, x, y, w, h, 'rgba(15, 28, 54, 0.72)', 'rgba(255, 255, 255, 0.36)', 2.2)
  const f = (w - 8) * clamp(pct)
  if (f >= 1) {
    rect(c, x - w * 0.5 + 4, y - h * 0.5 + 4, f, h - 8, h * 0.42, paint)
    rect(c, x - w * 0.5 + 7, y - h * 0.5 + 5, max(1, f - 6), max(2, h * 0.24), h * 0.2, 'rgba(255,255,255,0.52)')
  }
}
export function poster(c: Ctx, id: ModeId, x: number, y: number, w: number, h: number, r: number) {
  const pic = images['thumb_' + id]
  c.save()
  path(c, x - w / 2, y - h / 2, w, h, r)
  c.clip()
  if (pic) {
    const k = Math.max(w / pic.width, h / pic.height)
    c.drawImage(pic, x - pic.width * k * 0.5, y - pic.height * k * 0.5, pic.width * k, pic.height * k)
  } else {
    rect(c, x - w / 2, y - h / 2, w, h, r, dyes[id])
    icon(c, ['crown', 'home', 'coin', 'tiles', 'gift', 'cup'][modes.indexOf(id)], x, y, min(w, h) * 0.85)
  }
  c.restore()
}
export function cast(c: Ctx, t: number, x: number, y: number, r: number, phase = 0) {
  c.save()
  for (let i = 0; i < 16; i++) {
    const theta = i * 2.3999 + 0.22 * t + phase
    const m = r * (0.76 + 0.28 * abs(sin(17.46 * i)))
    const a = sin(t * 3.8 + i * 27.2) * 0.5 + 0.5
    star(
      c,
      x + cos(theta) * m,
      y + sin(theta) * m,
      (1.5 + 9 * a) * (i % 2 ? 0.65 : 1),
      i % 3 ? 'rgba(255, 255, 255, 0.85)' : '#ffd652',
      4,
      t * 0.6 + i,
    )
  }
  c.restore()
}
export function ribbon(c: Ctx, title: string, x: number, y: number, w: number, h: number) {
  c.save()
  c.translate(x, y)
  const bw = w * 0.9,
    bh = h * 0.86,
    r = bh * 0.46
  // Soft cool drop shadow + harmonic deep-coral 3D base lip
  rect(c, -bw / 2, -bh / 2 + 8, bw, bh, r, 'rgba(15, 28, 54, 0.26)')
  rect(c, -bw / 2, -bh / 2 + 5, bw, bh, r, '#b81935', '#8c1027', 2.5)
  const fill = c.createLinearGradient(0, -bh / 2, 0, bh / 2)
  fill.addColorStop(0, '#ff7385')
  fill.addColorStop(0.45, '#ff4760')
  fill.addColorStop(1, '#dc2242')
  rect(c, -bw / 2, -bh / 2, bw, bh, r, fill, '#ffdfe5', 2.5)
  c.save()
  path(c, -bw / 2 + 2, -bh / 2 + 2, bw - 4, bh - 4, r - 2)
  c.clip()
  image(c, 'ui_banner_ribbon', 0, 0, bw * 1.02, bh * 1.12, 0, 0.14)
  // Crisp glossy candy top pill highlight
  rect(c, -bw * 0.41, -bh * 0.41, bw * 0.82, bh * 0.34, bh * 0.17, 'rgba(255, 255, 255, 0.34)')
  c.restore()
  text(c, title, 0, 1, bh * 0.56, white, '#8c1027', 3.4, bw * 0.84)
  c.restore()
}
export function meter(u: Interface) {
  const { c, g } = u
  const capsule = (id: string, n: number, x: number, w: number, symbol: string) => {
    u.pose(id, x, 49, w, 62, () => {
      rect(c, -w / 2, -25, w, 54, 27, 'rgba(15, 28, 54, 0.24)')
      labelCapsule(c, 0, 0, w, 52, 'rgba(15, 28, 54, 0.72)', 'rgba(255, 255, 255, 0.34)', 2.2)
      line(c, -w / 2 + 34, -21, w / 2 - 26, -21, 'rgba(255, 255, 255, 0.26)', 2.2)
      icon(c, symbol, -w / 2 + 24, 0, 68)
      text(c, n, 22, -1, 34, white, 'rgba(15, 28, 54, 0.72)', 2.4, w - 76)
    })
  }
  capsule('offline', g.save.fishCoins, 137, 208, 'coin')
  capsule('rank', g.save.crowns, 361, 187, 'crown')
  u.round('option:sound', g.options.sound ? 'music' : 'muted', 563, 47, 'ghost', 33)
  u.round('settings', 'gear', 657, 47, 'ghost', 33)
}
export function modal(u: Interface, title: string, top: number, bot: number, close = true) {
  const { c, g } = u
  g.hotspots.length = 0
  cover(c, 'rgba(15, 23, 42, 0.72)')
  const h = bot - top
  // Soft cool drop shadow + layered porcelain shell
  rect(c, 37, top + 12, 646, h, 42, 'rgba(15, 28, 54, 0.30)')
  rect(c, 37, top, 646, h, 42, '#e2ebf6', '#ffffff', 3.5)
  const surface = c.createLinearGradient(0, top + 8, 0, bot - 8)
  surface.addColorStop(0, '#ffffff')
  surface.addColorStop(1, '#f3f7fc')
  rect(c, 45, top + 8, 630, h - 16, 36, surface, '#d2e0f0', 2)
  line(c, 92, top + 13, 628, top + 13, 'rgba(255, 255, 255, 0.92)', 3)
  ribbon(c, title, 360, top + 12, 444, 84)
  if (close) u.round('back', 'x', 642, top + 20, 'red', 32)
}
export function porcelainFrame(c: Ctx, x: number, y: number, w: number, h: number, r = 36) {
  rect(c, x, y + 10, w, h, r, 'rgba(15, 28, 54, 0.24)')
  rect(c, x, y, w, h, r, '#e2ebf6', '#ffffff', 3)
  const surface = c.createLinearGradient(0, y + 6, 0, y + h - 6)
  surface.addColorStop(0, '#ffffff')
  surface.addColorStop(1, '#f4f8fd')
  rect(c, x + 6, y + 6, w - 12, h - 12, Math.max(8, r - 5), surface, '#d2e0f0', 2)
  line(c, x + r, y + 10, x + w - r, y + 10, 'rgba(255, 255, 255, 0.9)', 2.5)
}
export { ink }
