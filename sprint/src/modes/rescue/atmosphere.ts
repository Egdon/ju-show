import type { Season } from '../../core/config'
import { clamp, ease } from './grid'

// The theatre is built in portrait pixels. These are the corresponding
// optical distances of the seven planes beyond the glazed window, in m.
export const distance = {
  lamps: 12,
  pavilion: 16,
  koi: 19,
  market: 23,
  canal: 27,
  hills: 33,
  sky: 39,
} as const

type Plane = keyof typeof distance

export function optics(metres: number) {
  const t = clamp((metres - 12) / (distance.sky - 12))
  return {
    chroma: 0.5 - 0.06 * t,
    exposure: 0.76 - 0.11 * t,
    fog: 0.92 * ease((metres - 12) / 50),
  }
}

// Tint only the exterior paint. The palette is authored in sRGB, so the
// same curve applies before Three converts it to linear or Canvas paints it.
const mist = [0x8199b0, 0x6195a4, 0x906b8d, 0x343d69]
const planes = Object.fromEntries(
  Object.entries(distance).map(([id, metres]) => [id, optics(metres)]),
) as Record<Plane, ReturnType<typeof optics>>

export function gardenColor(s: Season, plane: Plane, rgb: number) {
  const { chroma, exposure, fog } = planes[plane]
  const air = mist[s.index]
  const r = rgb >> 16,
    g = (rgb >> 8) & 255,
    b = rgb & 255
  const mid = (0.2126 * r + 0.7152 * g + 0.0722 * b) * (1 - chroma)
  const gain = exposure * (1 - fog)
  return (
    (Math.round(gain * (mid + r * chroma) + fog * (air >> 16)) << 16) |
    (Math.round(gain * (mid + g * chroma) + fog * ((air >> 8) & 255)) << 8) |
    Math.round(gain * (mid + b * chroma) + fog * (air & 255))
  )
}

export function horizonPaint(s: Season, rgb: number, z: number) {
  // The top sky, remote ridges and canal all share the static chamber draw.
  const layer: Plane =
    z === -253 ? 'sky' : z <= -248 ? 'canal' : z <= -216 ? 'hills' : z <= -200 ? 'sky' : 'market'
  return gardenColor(s, layer, rgb)
}
