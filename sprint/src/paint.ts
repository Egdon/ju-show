import type { Point, Sprite } from './types'
export type Ctx = CanvasRenderingContext2D
export const images: Partial<Record<Sprite, CanvasImageSource & { width: number; height: number }>> = {}
export const ink = '#1b2a4a'
export function hit(p: Point, x: number, y: number, w: number, h: number) {
  return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h
}
export function image(
  c: Ctx,
  n: Sprite,
  x: number,
  y: number,
  w: number,
  h?: number,
  angle = 0,
  opacity = 1,
) {
  const a = images[n]
  if (!a || !a.width || !w) return
  h = h ?? (Math.abs(w) * a.height) / a.width
  c.save()
  c.translate(x, y)
  if (angle) c.rotate(angle)
  c.globalAlpha *= Math.max(0, Math.min(1, opacity))
  if (w < 0) c.scale(-1, 1)
  c.drawImage(a, -Math.abs(w) / 2, -h / 2, Math.abs(w), h)
  c.restore()
}
type Fill = string | CanvasGradient
export function path(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(w / 2, h / 2, r))
  c.beginPath()
  c.moveTo(x + r, y)
  c.lineTo(x + w - r, y)
  c.quadraticCurveTo(x + w, y, x + w, y + r)
  c.lineTo(x + w, y + h - r)
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  c.lineTo(x + r, y + h)
  c.quadraticCurveTo(x, y + h, x, y + h - r)
  c.lineTo(x, y + r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.closePath()
}
function draw(c: Ctx, f: Fill, s?: string, lw = 1) {
  if (f) {
    c.fillStyle = f
    c.fill()
  }
  if (s && lw > 0) {
    c.strokeStyle = s
    c.lineWidth = lw
    c.lineJoin = 'round'
    c.stroke()
  }
}
export function rect(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: Fill,
  stroke?: string,
  lineWidth = 1,
) {
  path(c, x, y, w, h, r)
  draw(c, fill, stroke, lineWidth)
}
export function disc(c: Ctx, x: number, y: number, r: number, f: Fill, s?: string, lw = 1) {
  if (r <= 0) return
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  draw(c, f, s, lw)
}
export function line(c: Ctx, x: number, y: number, u: number, v: number, col: string, w: number) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.strokeStyle = col
  c.lineWidth = w
  c.lineCap = 'round'
  c.stroke()
}

// Canvas-only devices use the same silhouette and outfit IDs as the 3D rig.
// Coordinates are relative to the point of contact with the ground.
export function drawDario(c: Ctx, x: number, y: number, height: number, t: number, skin = 0, cheer = 0) {
  const dark = '#301c18',
    black = '#211e23',
    orange = '#ed752d',
    small = height < 60
  const stride = Math.sin(t * 12) * (1 - cheer)
  c.save()
  c.translate(x, y)
  c.scale(height / 100, height / 100)
  if (skin === 5) {
    c.beginPath()
    c.moveTo(-15, -68)
    c.lineTo(-37, -17)
    c.quadraticCurveTo(0, -7, 37, -17)
    c.lineTo(15, -68)
    c.closePath()
    draw(c, '#bf1937', '#ffc455', 2)
  }
  // Splay the short legs out from behind the belly. Keep the planted sole at y = 0.
  for (const s of [-1, 1]) {
    const lift = Math.max(0, stride * s)
    const ankle = 16.75 + 3.5 * lift,
      sole = -5 * lift
    c.save()
    c.scale(s, 1)
    c.beginPath()
    c.moveTo(4, -29)
    c.quadraticCurveTo(7, -15, ankle - 5, sole - 4)
    c.lineTo(ankle + 5, sole - 3)
    c.quadraticCurveTo(21 + 3 * lift, -16, 22, -30)
    c.closePath()
    draw(c, small ? orange : '#d85a1f')
    rect(c, ankle - 6.5, sole - 7.5, 15, 7.5, 3.7, black)
    if (!small) line(c, ankle + 3, sole - 5, ankle + 6, sole - 4, '#534850', 1.3)
    c.restore()
  }
  c.translate(0, -1.4 * stride * stride)
  c.rotate(.042 * stride)
  let fur: Fill = orange
  if (!small) {
    fur = c.createRadialGradient(-10, -56, 4, 0, -46, 38)
    fur.addColorStop(0, '#ff9942')
    fur.addColorStop(.70, orange)
    fur.addColorStop(1, '#cd501c')
  }
  c.beginPath()
  c.moveTo(0, -75)
  c.bezierCurveTo(16, -75, 32.4, -52, 32.4, -33)
  c.bezierCurveTo(32.4, -19, 16, -13, 0, -13)
  c.bezierCurveTo(-16, -13, -32.4, -19, -32.4, -33)
  c.bezierCurveTo(-32.4, -52, -16, -75, 0, -75)
  draw(c, fur)
  for (const s of [-1, 1]) {
    const swing = stride * s
    const handX = 27 + 5 * cheer,
      handY = -43 + 4 * swing - 39 * cheer
    const elbowX = s * (33 + 4 * cheer),
      elbowY = -53 - 15 * cheer
    c.save()
    c.beginPath()
    c.moveTo(s * 14, -64)
    c.bezierCurveTo(s * 22, -61, elbowX, -58 - 4 * cheer, elbowX, elbowY)
    c.quadraticCurveTo(elbowX, (handY + elbowY) / 2, s * handX, handY)
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = 11
    c.strokeStyle = fur
    c.stroke()
    c.scale(s, 1)
    c.translate(handX, handY)
    c.rotate(.66 - 1.18 * cheer)
    rect(c, -5.5, -5.6, 11, 12, 4.5, black)
    if (!small) {
      rect(c, -7, -3, 4, 7, 2, '#332f35')
      line(c, -.5, -3, 2, -3, '#514950', 1.3)
    }
    c.restore()
  }
  // Paint the bib after the sleeves to keep the upper curve unbroken.
  c.beginPath()
  c.moveTo(0, -65)
  c.bezierCurveTo(12, -65, 19.5, -55, 19.5, -44)
  c.bezierCurveTo(19.5, -33, 11, -26, 0, -26)
  c.bezierCurveTo(-11, -26, -19.5, -33, -19.5, -44)
  c.bezierCurveTo(-19.5, -55, -12, -65, 0, -65)
  draw(c, '#ffe8cd')
  if (skin === 3) {
    line(c, -12, -71, 0, -62, '#ffa824', 2.6)
    line(c, 12, -71, 0, -62, '#ffa824', 2.6)
    disc(c, 0, -62, 4, '#ffdf56', '#bf6813', 1)
  }
  c.translate(0, -84)
  disc(c, 0, 1.5, 14, '#f48034', '#bf5322', .8)
  for (let i = -3; i <= 3; i++) {
    const hairY = -12 + i * i * 1.14 + (i % 2) * .55
    disc(c, 4.1 * i, hairY, 4, i % 2 ? '#4b2920' : dark)
    if (!small) {
      c.beginPath()
      c.arc(4.1 * i - .3, hairY, 2.1, 2.6, 5.7)
      c.strokeStyle = '#744531'
      c.lineWidth = 1
      c.stroke()
    }
  }
  line(c, -14, -1, 14, -1, black, 1.7)
  for (const s of [-1, 1]) {
    const eye = s * 6
    rect(c, eye - 5.1, -3.7, 10.2, 8.8, 4, skin === 2 ? '#151931' : '#fffaf0', black, 1.6)
    if (skin !== 2) disc(c, eye - .45 * s, .9, 2.8, dark)
    if (!small) disc(c, eye - 1, -.1, 1, 'white')
  }
  c.beginPath()
  c.moveTo(-6, 6.3)
  c.quadraticCurveTo(0, 8.1, 6, 6.3)
  c.quadraticCurveTo(0, 18.5, -6, 6.3)
  draw(c, dark)
  if (!small) line(c, -1.6, 10.4, 1.6, 10.4, '#ff736d', 2.2)
  if (skin === 7) {
    rect(c, -9, -19, 18, 6, 2, '#ffbc1e')
    for (let j = -1; j <= 1; j++) disc(c, 7 * j, -19 + Math.abs(j), 3.6, '#ffe16e')
  }
  c.restore()
}

declare const PRODUCTION_BUILD: boolean
function isProduction() {
  return typeof PRODUCTION_BUILD !== 'undefined' && Boolean(PRODUCTION_BUILD)
}
let letterScale = 1
// Only the FX layer enters this scope. Count a logical caption once, even
// when its outline, depth and face are drawn in separate canvas passes.
export const transientLimit = 10
let transientCount = -1
export function hanCount(value: string | number) {
  if (typeof value !== 'string') return 0
  let n = 0
  for (const character of value) {
    const cp = character.codePointAt(0)!
    if (
      (cp >= 0x3400 && cp <= 0x4dbf) ||
      (cp >= 0x4e00 && cp <= 0x9fff) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0x20000 && cp <= 0x2fa1f) ||
      (cp >= 0x30000 && cp <= 0x3347f) ||
      cp === 0x3007
    )
      n++
  }
  return n
}
export function startHUD() {
  transientCount = 0
}
export function countTransient(label: string | number): boolean {
  if (transientCount < 0) return true
  const next = transientCount + hanCount(label)
  if (next > transientLimit) {
    const msg = 'Transient HUD Han overflow ' + next + '/' + transientLimit + ' ' + label
    if (!isProduction()) {
      transientCount = next
      throw new RangeError(msg)
    }
    console.warn(msg)
    return false
  }
  transientCount = next
  return true
}
export function finishHUD() {
  const count = Math.max(0, transientCount)
  transientCount = -1
  return count
}

type FitMetrics = { size: number; x: number }
const fitCache = new Map<string, FitMetrics>()
const FIT_CACHE_LIMIT = 512

// A wider board spreads objects and labels apart without stretching the font.
export function setLabelStretch(value: number) {
  letterScale = Math.max(1, value)
}
// Preserve the weight of the strokes in a narrow button. Reduce font size
// uniformly before applying the last (at most 16%) horizontal correction.
export function fitLabel(c: Ctx, v: string, sz: number, width: number) {
  const key = `${faceName}|${sz}|${letterScale.toFixed(2)}|${width}|${v}`
  const cached = fitCache.get(key)
  if (cached) {
    fitCache.delete(key)
    fitCache.set(key, cached)
    c.font = font(cached.size)
    return cached
  }
  c.font = font(sz)
  let measured = c.measureText(v).width
  const floor = 0.84
  const correction = Math.max(floor, 1 / Math.pow(letterScale, 0.73))
  if (width > 0 && measured * floor > width) {
    sz = Math.max(1, (sz * width) / (measured * floor))
    c.font = font(sz)
    measured = c.measureText(v).width
    if (measured * floor > width && sz > 1) {
      sz = Math.max(1, (sz * width) / (measured * floor) - 0.25)
      c.font = font(sz)
      measured = c.measureText(v).width
    }
  }
  const metrics: FitMetrics = {
    size: sz,
    x: Math.max(floor, Math.min(correction, width > 0 && measured ? width / measured : 1)),
  }
  if (fitCache.size >= FIT_CACHE_LIMIT) {
    const oldest = fitCache.keys().next().value
    if (oldest !== undefined) fitCache.delete(oldest)
  }
  fitCache.set(key, metrics)
  return metrics
}
export function text(
  c: Ctx,
  s: string | number,
  x: number,
  y: number,
  sz: number,
  col = ink,
  edge?: string,
  sw = 0,
  maxw = 690,
  align: CanvasTextAlign = 'center',
) {
  if (!countTransient(s)) return
  c.save()
  c.textAlign = align
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const v = String(s)
  const metrics = fitLabel(c, v, sz, maxw)
  c.translate(x, y + metrics.size * 0.042)
  c.scale(metrics.x, 1)
  sw *= metrics.size / sz
  if (edge && sw > 0) {
    c.strokeStyle = edge
    c.lineWidth = sw * 2
    c.strokeText(v, 0, 0)
  }
  c.fillStyle = col
  c.fillText(v, 0, 0)
  c.restore()
}
export function panel(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  top: string,
  bottom: string,
  r = 22,
  d = 6,
) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  rect(c, x, y + d, w, h, r, 'rgba(15, 28, 54, 0.22)')
  rect(c, x, y, w, h, r, g, '#d2e0f0', 2.5)
  if (h > 22 && w > 2 * r + 8) line(c, x + r, y + 4, x + w - r, y + 4, 'rgba(255,255,255,.78)', 2.5)
}
export function star(c: Ctx, x: number, y: number, r: number, f: string, points = 5, angle = 0) {
  c.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = angle + (Math.PI * i) / points,
      l = i % 2 ? r * (points === 4 ? 0.28 : 0.53) : r
    const u = x + Math.sin(a) * l,
      v = y - Math.cos(a) * l
    if (i === 0) c.moveTo(u, v)
    else c.lineTo(u, v)
  }
  c.closePath()
  draw(c, f)
}
export function arrow(c: Ctx, x: number, y: number, u: number, v: number, col: string, w: number) {
  line(c, x, y, u, v, col, w)
  const a = Math.atan2(v - y, u - x)
  for (const h of [-0.76, 0.76])
    line(c, u, v, u - Math.cos(a + h) * w * 2.6, v - Math.sin(a + h) * w * 2.6, col, w)
}
export function shadow(c: Ctx, x: number, y: number, rx: number, ry: number) {
  c.save()
  c.translate(x, y)
  c.scale(Math.max(0.01, rx), Math.max(0.01, ry))
  disc(c, 0, 0, 1, 'rgba(15, 28, 54, 0.24)')
  c.restore()
}

const fallbackFaces = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif'
let faceName = ''
let fontPrefix = 'bold '
let fontSuffix = 'px ' + fallbackFaces
const fontCache = new Map<number, string>()

export function setFont(name: string) {
  if (faceName === name) return
  faceName = name
  fontPrefix = name ? '' : 'bold '
  fontSuffix = 'px ' + (name ? '"' + name + '", ' : '') + fallbackFaces
  fontCache.clear()
  fitCache.clear()
}
export function font(size: number) {
  const px = Math.round(size)
  let value = fontCache.get(px)
  if (value === undefined) {
    value = fontPrefix + px + fontSuffix
    if (fontCache.size >= 128) fontCache.clear()
    fontCache.set(px, value)
  }
  return value
}
export function drawNineSlice(c: Ctx, id: string, x: number, y: number, w: number, h: number, pad = 14) {
  const src = images[id]
  if (!src?.width || !src?.height) return false
  const W = src.width,
    H = src.height,
    s = Math.min(Math.floor(W / 3), Math.floor(H / 3), pad)
  const d = Math.min(w * 0.25, h * 0.38, s * 1.45)
  const xs = [0, s, W - s, W],
    ys = [0, s, H - s, H],
    u = [x, x + d, x + w - d, x + w],
    v = [y, y + d, y + h - d, y + h]
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++) {
      c.drawImage(
        src,
        xs[a],
        ys[b],
        xs[a + 1] - xs[a],
        ys[b + 1] - ys[b],
        u[a],
        v[b],
        u[a + 1] - u[a] + 0.34,
        v[b + 1] - v[b] + 0.34,
      )
    }
  return true
}
export function viralText(
  c: Ctx,
  s: string | number,
  x: number,
  y: number,
  sz: number,
  top = '#ffffff',
  bottom = '#ffc426',
  width = 680,
  outline = '#1b2a4a',
  depth = sz * 0.08,
) {
  if (!countTransient(s)) return
  c.save()
  const str = String(s)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const metrics = fitLabel(c, str, sz, width)
  depth *= metrics.size / sz
  sz = metrics.size
  c.translate(x, y + sz * 0.045)
  c.scale(metrics.x, 1)
  const fill = c.createLinearGradient(0, -sz * 0.48, 0, sz * 0.5)
  fill.addColorStop(0, top)
  fill.addColorStop(0.46, top)
  fill.addColorStop(0.54, bottom)
  fill.addColorStop(1, bottom)
  c.strokeStyle = outline
  c.lineWidth = sz * 0.18
  c.strokeText(str, 0, depth)
  c.strokeText(str, 0, 0)
  c.strokeStyle = 'rgba(255, 255, 255, 0.65)'
  c.lineWidth = sz * 0.036
  c.strokeText(str, 0, 0)
  c.fillStyle = fill
  c.fillText(str, 0, 0)
  c.restore()
}
