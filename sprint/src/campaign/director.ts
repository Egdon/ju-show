import { modes, type ModeId, type Level } from '../core/types'
import { safeIndex, makeLevel, mix } from '../core/config'

type Entry = [ModeId, Level['beat'], number, number, number, number]
// The hand-tuned rows drive both progression and the economy.
const intro: Entry[] = [
  ['gate', 'tutorial', 30, 0.15, 120, 1],
  ['screw', 'tutorial', 28, 0.18, 150, 1],
  ['gate', 'breeze', 40, 0.25, 180, 1],
  ['screw', 'spike', 80, 0.48, 240, 2],
  ['harvest', 'carnival', 115, 0.3, 500, 3],
  ['bus', 'tutorial', 28, 0.2, 200, 1],
  ['gate', 'standard', 41, 0.42, 260, 2],
  ['screw', 'spike', 90, 0.56, 300, 2],
  ['bus', 'climax', 85, 0.6, 320, 2],
  ['harvest', 'carnival', 115, 0.36, 650, 4],
  ['rescue', 'tutorial', 28, 0.22, 240, 1],
  ['tower', 'tutorial', 28, 0.22, 240, 1],
  ['screw', 'spike', 95, 0.62, 360, 2],
  ['rescue', 'climax', 80, 0.6, 380, 2],
  ['harvest', 'carnival', 120, 0.4, 800, 5],
  ['tower', 'standard', 75, 0.52, 380, 2],
  ['bus', 'spike', 90, 0.64, 400, 2],
  ['gate', 'standard', 42, 0.58, 420, 3],
  ['screw', 'climax', 100, 0.72, 480, 3],
  ['harvest', 'carnival', 120, 0.45, 1000, 6],
]
const deck: ModeId[] = [
  'gate',
  'screw',
  'bus',
  'rescue',
  'harvest',
  'tower',
  'screw',
  'gate',
  'bus',
  'harvest',
]
const beats: Level['beat'][] = ['breeze', 'standard', 'spike', 'climax', 'carnival']
const seconds = [55, 70, 90, 100, 120]
export function campaign(n: number): Level {
  const stage = safeIndex(n),
    slot = (stage - 1) % 5
  const row = intro[stage - 1],
    mode = row?.[0] ?? deck[(stage - 21) % 10]
  const cycle = Math.max(0, stage - 21)
  const index =
    1 +
    intro.slice(0, stage - 1).filter((r) => r[0] === mode).length +
    Math.floor(cycle / 10) * deck.filter((m) => m === mode).length +
    deck.slice(0, cycle % 10).filter((m) => m === mode).length
  const chapter = Math.ceil(stage / 5)
  return {
    mode,
    stage,
    index,
    seed: mix(stage ^ 0x91e14a),
    beat: row?.[1] ?? beats[slot],
    seconds: row?.[2] ?? (mode === 'gate' ? 39 + (chapter % 4) : seconds[slot]),
    difficulty:
      row?.[3] ??
      Math.min(0.99, 0.23 + 0.132 * Math.log(1 + chapter) + [-0.1, 0.02, 0.13, 0.18, -0.09][slot]),
    channel: 'campaign',
  }
}
export function awards(level: Level): { coins: number; crowns: number } {
  if (level.channel === 'endless') {
    // The matching main stage determines the base, even when the practice
    // mode has a different chapter beat or its own difficulty override.
    const main = awards(campaign(level.stage))
    return { coins: Math.round(main.coins * 0.75), crowns: 1 }
  }
  const n = level.stage,
    chapter = Math.ceil(n / 5)
  if (level.channel === 'campaign' && n <= 20) return { coins: intro[n - 1][4], crowns: intro[n - 1][5] }
  return {
    coins: Math.round(
      (120 + Math.min(chapter, 40) * 55) *
        (level.beat === 'carnival' ? 2.4 : level.beat === 'climax' ? 1.35 : 1),
    ),
    crowns:
      level.channel === 'daily'
        ? 15
        : level.beat === 'carnival'
          ? Math.min(8, 2 + Math.floor(chapter / 2))
          : level.beat === 'climax'
            ? 3
            : 2,
  }
}
export function dayKey(now = Date.now()) {
  return new Date(now + 28800000).toISOString().slice(0, 10).replace(/-/g, '')
}
export function daily(day = dayKey()): Level {
  const seed = mix(+day),
    mode = modes[seed % modes.length]
  return {
    ...makeLevel(mode, 8 + (seed % 32), seed),
    channel: 'daily',
    beat: 'climax',
    difficulty: 0.78 + (seed % 101) * 0.001,
  }
}
