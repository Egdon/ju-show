import { dict, fmt, ui } from '../core/copy'
import { modes, type Level, type ModeId } from '../core/types'
import { makeLevel } from '../core/config'
import { campaign, daily, dayKey } from '../campaign/director'
import type { SaveDataV2 } from '../core/save'
export const provinces = dict.provinceRank.provinces
export const codes =
  'GD JS SD ZJ HA SC HB FJ HN SH AH HE BJ SN JX CQ LN YN GX SX NM GZ XJ TJ HL JL GS HI NX QH XZ HK MO TW'.split(
    ' ',
  )
export const positions = [0, 8, 32, 78, 169, 360]
export const provinceName = (code: string) => provinces[codes.indexOf(code)] || ui.area
export function rank(crowns: number) {
  const i = positions.filter((p) => crowns >= p).length - 1
  return { i, title: dict.provinceRank.rankTitles[i], next: (positions[i + 1] || 0) - crowns }
}
export function localContributions(save: SaveDataV2) {
  return codes
    .map((code, i) => ({ code, name: provinces[i], score: save.contribution[code] || 0 }))
    .filter((p) => p.score > 0 || p.code === save.province)
    .sort((a, b) => b.score - a.score)
}
const aliases: Record<string, ModeId> = { split: 'gate', fan: 'screw', water: 'rescue' }
const numeric = (value: unknown, max: number, zero = false) => {
  if (typeof value === 'number')
    return Number.isSafeInteger(value) && value >= (zero ? 0 : 1) && value <= max ? value : undefined
  if (typeof value !== 'string' || !/^([1-9]\d{0,9}|0)$/.test(value)) return
  const v = Number(value)
  return v >= (zero ? 0 : 1) && v <= max ? v : undefined
}
export function parseEntry(q: any, now = Date.now()): Level | undefined {
  if (!q || typeof q !== 'object' || Array.isArray(q) || typeof q.mode !== 'string') return
  const id: ModeId = Object.prototype.hasOwnProperty.call(aliases, q.mode) ? aliases[q.mode] : q.mode
  if (!modes.includes(id) || (q.prov !== undefined && !codes.includes(q.prov))) return
  if (q.track !== undefined) {
    if (q.mode !== 'split' || q.level !== undefined || q.seed !== undefined || q.stage !== undefined) return
    const n = numeric(q.track, 3)
    return n ? makeLevel('gate', n) : undefined
  }
  if (q.stage !== undefined && q.level !== undefined) return
  const n = numeric(q.stage === undefined ? (q.level === undefined ? 1 : q.level) : q.stage, 1000000)
  if (!n) return
  const origin = q.channel ?? 'endless'
  if (!['campaign', 'endless', 'daily'].includes(origin)) return
  const level =
    origin === 'daily' ? daily(dayKey(now)) : origin === 'campaign' ? campaign(n) : makeLevel(id, n)
  if (id !== level.mode || level.stage !== n) return
  if (q.seed !== undefined && numeric(q.seed, 0xffffffff, true) !== level.seed) return
  if (origin !== 'endless' && q.seed === undefined) return
  return level
}
export function queryString(level: Level) {
  return 'mode=' + level.mode + '&stage=' + level.stage + '&seed=' + level.seed + '&channel=' + level.channel
}
export function card(level: Level, result: string, streak: number) {
  const title =
    result === 'won'
      ? fmt(dict.shareCards.victoryBrag[1], { modeName: dict.modes[level.mode].name, streak })
      : result === 'lost'
        ? fmt(dict.shareCards.nearMissChallenge[level.seed % dict.shareCards.nearMissChallenge.length], {
            modeName: dict.modes[level.mode].name,
            stage: level.stage,
          })
        : fmt(ui.shareLine, { mode: dict.modes[level.mode].name, stage: level.stage })
  return { title, query: queryString(level) }
}
