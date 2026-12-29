import { dict, ui } from './copy'
import type { Level, ModeId, Context } from './types'
export function mix(seed: number) {
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d)
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b)
  return (seed ^ (seed >>> 16)) >>> 0
}
export function rng(seed: number) {
  let state = seed >>> 0
  return () => mix((state = (state + 0x9e3779b9) >>> 0)) / 4294967296
}
export const safeIndex = (n: number) => (Number.isSafeInteger(n) && n > 0 && n <= 1000000 ? n : 1)
export function makeLevel(mode: ModeId, index: number, seed?: number): Level {
  const n = safeIndex(index)
  return {
    mode,
    index: n,
    stage: n,
    seed: seed === undefined ? mix(n ^ 0x631a8) : seed >>> 0,
    channel: 'endless',
    difficulty:
      n === 1 ? 0.12 : n === 2 ? 0.53 : Math.min(0.91, 0.26 + 0.095 * Math.log(n) + 0.12 * ((n % 4) / 2 - 1)),
    seconds: 0,
    beat: n === 1 ? 'tutorial' : n === 2 ? 'spike' : n % 5 === 0 ? 'climax' : 'standard',
  }
}
export function mockCtx(mode: ModeId, index: number, seed?: number): Context {
  return {
    level: makeLevel(mode, index, seed),
    copy: dict.modes[mode],
    ui,
    quality: 'high',
    reduce: false,
    skin: 0,
    buff: 0,
    fx: { sound() {}, hit() {}, pop() {}, danger() {} },
  }
}

// A chapter completes a five-stop circuit. Campaign, practice and daily
// puzzles each have a deterministic address independent of frame time.
export const seasonPalette = [
  {
    index: 0,
    sky: 0x66c9fb,
    haze: 0xfff2df,
    water: 0x18c7c4,
    leaves: 0xff86a5,
    bloom: 0xffc9cf,
    accent: 0xf94745,
    roof: 0x058787,
    night: false,
  },
  {
    index: 1,
    sky: 0x32bbef,
    haze: 0xb6f7ef,
    water: 0x00afad,
    leaves: 0x54c86a,
    bloom: 0xff729b,
    accent: 0xffab1a,
    roof: 0x116b9e,
    night: false,
  },
  {
    index: 2,
    sky: 0x8a74cf,
    haze: 0xffb269,
    water: 0x6375bf,
    leaves: 0xf24e1b,
    bloom: 0xffbd2d,
    accent: 0xff4031,
    roof: 0x315582,
    night: false,
  },
  {
    index: 3,
    sky: 0x16144f,
    haze: 0x8e92ed,
    water: 0x3055ac,
    leaves: 0x8fc9ec,
    bloom: 0xfffaff,
    accent: 0xff485c,
    roof: 0x343075,
    night: true,
  },
] as const
export type Season = (typeof seasonPalette)[number] & { chapter: number }
export function seasonFor(level: Level): Season {
  const index =
    level.channel === 'campaign'
      ? Math.floor((safeIndex(level.stage) - 1) / 5)
      : level.channel === 'daily'
        ? mix(level.seed ^ 0x79753) % 4
        : safeIndex(level.index) - 1
  return { ...seasonPalette[index % 4], chapter: index + 1 }
}

// Immediate retries are common. Retain only the most recently generated
// blueprint per mode. Mutable counters/positions live in the run, not here.
const retryLayoutClearers = new Set<() => void>()
export function clearRetryLayouts() {
  for (const clear of retryLayoutClearers) clear()
}
export function retryLayout<T>(build: (level: Level) => T) {
  let key: string | undefined, previous: T | undefined
  retryLayoutClearers.add(() => {
    key = undefined
    previous = undefined
  })
  return (level: Level) => {
    const token = [
      level.channel,
      level.index,
      level.stage,
      level.seed,
      level.beat,
      level.seconds,
      level.difficulty,
    ].join('/')
    if (key !== token) {
      previous = build(level)
      key = token
    }
    return previous as T
  }
}
