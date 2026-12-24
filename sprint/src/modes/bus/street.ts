import { bayX, curb, dockAngle, dockY, garage, onTrack, trackLength, PI } from './space'
import type { Bus } from './index'
import { seasonFor } from '../../core/config'

// The same painted ground is visible in WebGL and on the canvas fallback.
// The static batch uses back-to-front order to layer inlaid paint and curbs.
export type Quad = (
  color: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
) => void
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
function blend(a: number, b: number, t: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return hex((ch(16) << 16) | (ch(8) << 8) | ch(0))
}
export function roadbed(bus: Bus, quad: Quad, wide = false) {
  const art = seasonFor(bus.ctx.level)
  const water = hex(art.water),
    ice = art.night
  const shade = blend(art.water, 0x26304c, 0.43),
    foliage = blend(art.leaves, 0x27665a, 0.37)
  const rails = blend(art.roof, 0x3d3557, 0.27),
    wood = blend(art.roof, 0xffffff, 0.27)
  const platform = blend(art.haze, 0x485f75, ice ? 0.49 : 0.31)
  const road = blend(0x899bb1, art.sky, ice ? 0.36 : 0.16)
  const slot = blend(0x677e99, art.roof, 0.28),
    brick = blend(0x768ca6, art.sky, ice ? 0.34 : 0.15)
  const accents = hex(art.accent)

  function box(color: string, x: number, y: number, w: number, h: number) {
    quad(color, x, y, x + w, y, x + w, y + h, x, y + h)
  }
  function oval(color: string, x: number, y: number, w: number, h: number, roll = 0, segments = 12) {
    const co = Math.cos(roll),
      si = Math.sin(roll)
    let ax = x + w * co,
      ay = y + w * si
    for (let i = 1; i < segments; i += 2) {
      const b = (i * PI * 2) / segments,
        d = ((i + 1) * PI * 2) / segments
      const u = w * Math.cos(b),
        v = h * Math.sin(b),
        s = w * Math.cos(d),
        t = h * Math.sin(d)
      const cx = x + s * co - t * si,
        cy = y + t * co + s * si
      quad(color, x, y, ax, ay, x + u * co - v * si, y + v * co + u * si, cx, cy)
      ax = cx
      ay = cy
    }
  }
  function lane(color: string, x: number, y: number, w: number, h: number, origin: number) {
    const c = Math.cos(dockAngle),
      s = Math.sin(dockAngle)
    const u = origin + c * x + s * y,
      v = dockY + c * y - s * x
    quad(color, u, v, u + c * w, v - s * w, u + c * w + s * h, v - s * w + c * h, u + s * h, v + c * h)
  }
  box('#577390', -650, -960, 2020, 3270)
  // Water, wake highlights and shallow shelves between the queue and
  // promenade. These cool colors give the candy paint a quiet backdrop.
  box(water, -650, -930, 2020, curb + 930)
  for (let i = 0; i < 8; i++)
    box(blend(art.water, 0xffffff, i % 2 ? 0.084 : 0.043), -650, 40 + i * 43, 2020, 24)
  const ripple = blend(art.water, 0xfffee6, 0.23),
    crest = blend(art.water, 0xfffee6, 0.64)
  for (let i = 0; i < 94; i++) {
    const x = ((i * 173) % 802) - 30,
      y = ((i * 83) % 304) + 68
    const w = 5 + (i % 8) * 3
    quad(i % 4 ? ripple : crest, x, y, x + w, y, x + w + 5, y + 2.5, x + 3, y + 2.5)
  }
  for (const side of [-1, 1]) {
    const x = 360 + side * 345
    if (side < 0) {
      oval(shade, x, 335, 142, 42, side * 0.09)
      oval(rails, x, 336, 126, 37, side * 0.09)
      oval('#e2edf0', x, 329, 126, 38, side * 0.09)
      oval(foliage, x, 329, 117, 30, side * 0.09)
      oval(hex(art.leaves), x, 325, 114, 23, side * 0.09)
    } else {
      // Five nested wakes keep the entrance clear and distinguish the
      // recessed water surface from the upper pedestrian walkway.
      oval(ripple, 659, 345, 58, 19, -0.048)
      oval(water, 659, 344, 56, 18, -0.048)
      oval(crest, 664, 349, 45, 9, -0.03)
      oval(water, 665, 348, 44, 8, -0.03)
      oval(shade, 662, 346, 36, 7, -0.03)
    }
    oval(shade, x, 85, 116, 67)
    oval('#a3d0d5', x, 79, 108, 67)
    oval(foliage, x, 73, 100, 66)
    oval(hex(art.leaves), x, 68, 94, 57)
    for (let j = 0; j < 5; j++) {
      const a = j * 1.2
      oval(hex(art.bloom), x + Math.cos(a) * 48, 62 + Math.sin(a) * 29, 10, 7, a, 6)
    }
    // Clear space in the two lobes of the heart.
    oval(shade, 360 + side * 154, 231, 80, 28, -side * 0.27)
    oval('#a3dcde', 360 + side * 154, 228, 75, 25, -side * 0.27)
    oval(foliage, 360 + side * 154, 226, 70, 21, -side * 0.27)
  }
  // Double-height curb, amber road reflectors and a dark service lane.
  box(rails, -650, curb - 15, 2020, 199)
  box(brick, -650, curb + 9, 2020, 150)
  box(rails, -650, curb - 4, 2020, 13)
  box('#a7bdcf', -650, curb - 13, 2020, 10)
  box('#f1f7fb', -650, curb - 14, 2020, 4)
  for (let i = -5; i < 22; i++) {
    box('#7892ac', i * 39, curb - 12, 2, 10)
    box(i % 2 ? '#3edef6' : '#ffe16d', i * 39 + 4, curb - 1, 29, 3)
  }
  for (const x of bayX) {
    lane(rails, -43, -68, 86, 136, x)
    lane(slot, -38, -64, 76, 128, x)
    for (const sign of [-1, 1]) {
      for (let j = -70; j < 65; j += 23) lane('#f4f8ff', sign * 43 - 2, j, 4, 14, x)
      for (let j = -40; j < 40; j += 23) lane('#f4f8ff', j, sign * 70 - 2, 13, 4, x)
      lane('#91abc2', sign * 24, -46, 2, 18, x)
      lane('#91abc2', sign * 24, 25, 2, 18, x)
    }
  }
  box(rails, -650, 557, 2020, 24)
  box('#a2baca', -650, 557, 2020, 8)
  box('#f1f6ff', -650, 557, 2020, 3)
  for (let i = -3; i < 28; i++) {
    const x = (i - 3) * 33
    const shade = i % 2 === 0 ? rails : '#ffcd48'
    quad(shade, x, 562, x + 32, 562, x + 23, 574, x - 9, 574)
  }
  // Raised heart-shaped platform with small running lights.
  const samples = 68,
    outer = 44
  const strip = (radius: number, drop: number, color: string, alt?: string) => {
    let a = { x: 0, y: 0, size: 0, heading: 0 },
      b = { ...a },
      c = { ...a },
      d = { ...a }
    onTrack(0, -radius, a)
    onTrack(0, radius, b)
    for (let j = 1; j <= samples; j++) {
      const s = (trackLength * j) / samples
      onTrack(s, -radius, c)
      onTrack(s, radius, d)
      quad(alt && j % 4 < 2 ? alt : color, a.x, a.y + drop, b.x, b.y + drop, d.x, d.y + drop, c.x, c.y + drop)
      ;[a, c] = [c, a]
      ;[b, d] = [d, b]
    }
  }
  strip(outer + 8, 9, shade)
  strip(outer + 7, 6, rails, wood)
  strip(outer + 6, -1, hex(art.bloom), '#ffca35')
  strip(outer, -2, '#d2dee8')
  strip(outer - 5, -2, '#88a0b9')
  strip(outer - 7, -2, platform)
  const arrows = blend(art.haze, 0xffffff, 0.35)
  const mark = { x: 0, y: 0, size: 0, heading: 0 }
  for (let j = 0; j < 27; j++) {
    onTrack(((j + 0.5) * trackLength) / 27, 0, mark)
    const { x, y, heading } = mark
    const a = Math.cos(heading),
      b = Math.sin(heading)
    for (const s of [-1, 1]) {
      quad(
        arrows,
        x + b * 10,
        y + a * 10,
        x + s * a * 11 - b,
        y - s * b * 11 - a,
        x + s * a * 11 - b * 7,
        y - s * b * 11 - a * 7,
        x + b * 4,
        y + a * 4,
      )
    }
  }
  const tiles = blend(0x8297ae, art.sky, ice ? 0.34 : 0.16)
  const g = garage
  box('#516781', -650, 580, 2020, 1090)
  box('#71869e', -50, 580, 820, 478)
  box(road, 25, 583, 670, 464)
  for (let i = 0; i < bus.city.width; i++)
    for (let j = 0; j < bus.city.height; j++) {
      const w = g.w / bus.city.width,
        h = g.h / bus.city.height
      const x = g.x + i * w,
        y = g.y + j * h
      if ((i + j) % 2) box(tiles, x, y, w, h)
      box(brick, x, y, w, 1.4)
      box(brick, x, y, 1.4, h)
    }
  // A large painted imperial cat seal emerges as the player clears the lot.
  // It occupies the empty playfield without resembling an interactive tile.
  const cx = 360,
    cy = 819
  oval('#778ca7', cx, cy + 6, 134, 111, 0, 32)
  oval(wood, cx, cy, 134, 111, 0, 32)
  oval(rails, cx, cy, 127, 105, 0, 32)
  oval(brick, cx, cy, 113, 94, 0, 32)
  const emblem = '#c3d3dd'
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = cx + s * (128 - j * 4),
        y = cy + j * 22 - 35,
        w = 88 - j * 23
      quad('#adbfce', x, y, x + w * s, y, x + s * (w - 15), y + 13, x - 4 * s, y + 13)
    }
    oval(emblem, cx + s * 62, cy - 4, 15, 22, 0.47 * s)
    oval(emblem, cx + s * 24, cy - 27, 18, 24, 0.18 * s)
    oval(emblem, cx + s * 22, cy + 38, 31, 23, -0.1 * s)
    quad('#fed364', cx, cy - 100, cx + s * 29, cy - 80, cx + s * 67, cy - 106, cx + s * 47, cy - 65)
    quad('#fed364', cx, cy - 127, cx + s * 32, cy - 80, cx + s * 47, cy - 65, cx, cy - 65)
    oval('#ffe694', cx + s * 67, cy - 106, 8, 7)
  }
  oval('#ffe694', cx, cy - 127, 9, 8)
  box('#cf9d63', cx - 46, cy - 66, 92, 5)
  oval(emblem, cx, cy + 24, 37, 33)
  // Recessed bays, distinct traffic directions and underground garage shutters.
  for (const t of bus.city.tiles) {
    const { x, y, w, h } = bus.rides[t.stack[0]].pad
    if (t.stack.length > 1) {
      box('#45546c', x - w * 0.5 + 1, y - h * 0.5 + 1, w - 2, h - 2)
      box('#26304b', x - w * 0.5 + 5, y - h * 0.5 + 5, w - 10, h - 10)
      for (let i = 5; i < h - 7; i += 12) box('#424961', x - w * 0.5 + 7, y - h * 0.5 + i, w - 14, 3)
      for (let i = 6; i < w - 8; i += 16) box('#ffcf43', x - w * 0.5 + i, y - h * 0.5, 8, 5)
    } else {
      const d = Math.min(17, 0.19 * Math.min(w, h))
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          const u = x + i * (w * 0.5 - 4),
            v = y + j * (h * 0.5 - 4)
          box('#b6c5d4', u, v, -i * d, -j * 2)
          box('#b6c5d4', u, v, -i * 2, -j * d)
        }
    }
  }
  for (const s of [-1, 1]) {
    const x = s < 0 ? 3 : 689
    box(rails, x - 3, 581, 34, 472)
    box(wood, x - 2, 581, 31, 465)
    box('#7489a4', x + 6, 586, 19, 449)
    for (let n = 0; n < 14; n++) {
      const y = 582 + 33 * n
      box(rails, x + 1, y, 26, 33)
      box(n % 2 ? wood : rails, x + 2, y, 24, 26)
      box(n % 2 ? hex(art.bloom) : accents, x + 2, y, 21, 23)
      box(n % 2 ? '#ffffff' : '#ffdc73', x + 2, y, 21, 4)
    }
  }
  for (const y of [585, 1033]) {
    for (const x of [44, 568]) {
      box('#576a83', x, y, 110, 9)
      for (let j = 0; j < 13; j++) box('#253753', x + 3 + j * 8, y + 1, 6, 6)
    }
    for (const x of [164, 420]) {
      box('#587492', x, y, 136, 8)
      box('#a6d9e8', x + 3, y + 1, 129, 3)
    }
  }
  // Wide layouts continue the canal beyond the bumpers, leaving the
  // central parking surface and all hit boxes at their portrait positions.
  if (wide)
    for (const sign of [-1, 1]) {
      const x = sign < 0 ? 0 : 720
      box(water, x, 580, sign * 460, 467)
      box(shade, x, 580, sign * 13, 467)
      box(wood, x, 580, sign * 7, 467)
      const foam = blend(art.water, 0xffffff, 0.21),
        swell = blend(art.water, 0xffffff, 0.61)
      for (let j = 0; j < 48; j++) {
        const a = x + sign * (15 + ((j * 97) % 198)),
          y = 584 + ((j * 131) % 450)
        box(j % 4 ? foam : swell, a, y, sign * (6 + (j % 7) * 3), 2)
      }
      for (let j = 0; j < 8; j++) {
        const a = x + sign * (35 + ((j * 53) % 133)),
          y = 606 + j * 56
        oval(shade, a, y + 5, 19, 13, 0.29 * j, 8)
        oval(j % 2 ? '#26b89e' : '#67cd86', a, y, 18, 12, 0.29 * j, 8)
        oval(hex(art.bloom), a - 4, y - 6, 7, 5, 0.48 * j, 6)
        oval('#fff4a3', a - 4, y - 6, 3, 2, 0, 4)
      }
      for (const y of [715, 884]) {
        box(rails, x, y, sign * 300, 32)
        for (let i = 0; i < 13; i++)
          box(i % 2 ? '#eba467' : '#f6b874', x + sign * i * 21, y + 4, sign * 19, 20)
        box('#ffcd58', x, y, sign * 300, 3)
        box('#ffc362', x, y + 23, sign * 300, 3)
      }
    }
  box('#455770', -650, 1047, 2020, 18)
  box('#aec6da', -650, 1047, 2020, 9)
  for (let i = 0; i < 23; i++) box(i % 2 ? accents : '#f4f9ff', i * 34 - 12, 1046, 34, 6)
  for (let i = -9; i < 40; i++) {
    box('#7795b1', i * 46, 1065, 44, 528)
    for (let j = 0; j < 2; j++) box((i + j) % 2 ? '#c1d2dd' : '#536984', i * 46, 1066 + 22 * j, 46, 22)
  }
}
