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
  const dark = '#391d17', orange = '#ee7840', small = height < 60
  const stride = Math.sin(t * 13)
  c.save()
  c.translate(x, y)
  c.scale(height / 100, height / 100)
  if (skin === 5) rect(c, -33, -63, 66, 49, 13, '#c61c3b', '#ffbd36', 2)
  // Opposite hands and feet pass each other on every stride.
  for (const s of [-1, 1]) {
    const footY = -5 - Math.max(0, stride * s) * 7
    line(c, s * 11, -24, s * 11, footY, '#cf5b2c', 12)
    disc(c, s * 11, footY, 6.7, orange)
    const handY = -31 - cheer * 45 + stride * s * 6
    const handX = s * (32 + 7 * cheer)
    line(c, s * 22, -54, handX, handY, '#df6635', 12)
    disc(c, handX, handY, 6.5, '#fa8a50')
  }
  c.translate(0, -2 * stride * stride)
  if (small) disc(c, 0, -42, 28, orange)
  else {
    const bean = c.createRadialGradient(-13, -57, 1, 0, -43, 31)
    bean.addColorStop(0, '#ffa167')
    bean.addColorStop(.67, '#ee7840')
    bean.addColorStop(1, '#bd4f27')
    disc(c, 0, -42, 28, bean)
  }
  disc(c, 0, -76, 21, '#e97844', '#bf5226', 1)
  for (let i = -3; i <= 3; i++)
    disc(c, i * 5.3, -94 + i * i * .95, 6.1, i % 2 ? '#562c20' : dark)
  line(c, -19, -79, 19, -79, dark, 1.6)
  for (const s of [-1, 1]) {
    disc(c, s * 7, -79, 6, skin === 2 ? '#141d38' : '#fff9ef', dark, 1.5)
    disc(c, s * 7, -79, 3.5, dark)
    disc(c, s * 7 - 1, -80, 1.2, '#fff')
  }
  c.beginPath()
  c.arc(0, -72, 5, .27, Math.PI - .27)
  c.fillStyle = dark
  c.fill()
  c.save()
  c.translate(0, -58)
  c.scale(1, .39)
  disc(c, 0, 0, 17, '#ffe6cc')
  c.restore()
  for (let j = 0; j < 12; j++) {
    const a = Math.PI * j / 6
    line(c, 0, -38, Math.cos(a) * 10, -38 + Math.sin(a) * 10, skin === 3 ? '#ffe072' : '#fff8ef', 2.3)
  }
  if (skin === 7) {
    rect(c, -9, -103, 18, 6, 2, '#ffbc1e')
    for (let j = -1; j <= 1; j++) disc(c, 7 * j, -103 + Math.abs(j), 3.6, '#ffe16e')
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
