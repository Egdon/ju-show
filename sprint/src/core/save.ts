import { modes, powers, type Level, type ModeId, type Power, type Quality, type VisualTheme } from './types'
import { dayKey } from '../campaign/director'
import { codes, parseEntry } from '../meta/province-rank'
export const REWARD_CAP = 25
export const LUCKY_THRESHOLD = 12
export const legacyKey = 'ju-rescue-v1'
export const key = 'ju-rescue-v2'
export const landmarks = ['kitchen', 'barracks', 'fountain', 'garage', 'palace', 'beacon'] as const
export type Landmark = (typeof landmarks)[number]
export type Options = {
  sound: boolean
  music: boolean
  vibrate: boolean
  reduce: boolean
  quality: 'auto' | Quality
  theme: VisualTheme
}
export type Checkpoint = { level: Level; state: unknown; elapsed: number; used: number; revived: boolean }
export function restartsBoard(cp: Checkpoint) {
  const payload = cp.state as { format?: number; v?: number } | null
  const { mode, index } = cp.level
  if (mode === 'gate') return payload?.format !== 22
  if (mode === 'rescue') return payload?.v !== 3
  if (mode === 'screw') return payload?.v !== 3 && (payload?.v !== 2 || index === 1)
  return false
}
export type SaveDataV2 = {
  v: 2
  options: Options
  campaignStage: number
  campaignClearedMax: number
  endlessLevel: Record<ModeId, number>
  daily: { lastDate: string; cleared: boolean; streak: number; bestScore: number }
  fishCoins: number
  crowns: number
  powerUps: Record<Power, number>
  city: {
    levels: Record<Landmark, number>
    lastCollectAt: number
    owed: number
    remainder: number
    giftDate: string
  }
  signIn: { dayCount: number; lastSignDate: string }
  skins: { unlocked: number[]; equipped: number; trialUntil: number }
  province: string
  contribution: Record<string, number>
  askedRank: boolean
  adStats: {
    date: string
    rewardToday: number
    interstitialToday: number
    lastInterstitialAt: number
    lastRewardAt: number
  }
  checkpoint?: Checkpoint
  oldClears: string[]
  runs: number
  streak: number
  wins: number
  soundHint: boolean
}
export function fresh(now = Date.now()): SaveDataV2 {
  return {
    v: 2,
    options: { sound: true, music: true, vibrate: true, reduce: false, quality: 'auto', theme: 'vinyl' },
    campaignStage: 1,
    campaignClearedMax: 0,
    endlessLevel: { gate: 1, harvest: 1, screw: 1, bus: 1, rescue: 1, tower: 1 },
    daily: { lastDate: '', cleared: false, streak: 0, bestScore: 0 },
    fishCoins: 0,
    crowns: 0,
    powerUps: { break: 1, magnet: 1, smash: 1 },
    city: {
      levels: { kitchen: 1, barracks: 0, fountain: 0, garage: 0, palace: 0, beacon: 0 },
      lastCollectAt: Math.floor(now),
      owed: 0,
      remainder: 0,
      giftDate: '',
    },
    signIn: { dayCount: 0, lastSignDate: '' },
    skins: { unlocked: [0], equipped: 0, trialUntil: 0 },
    province: '',
    contribution: {},
    askedRank: false,
    adStats: {
      date: dayKey(now),
      rewardToday: 0,
      interstitialToday: 0,
      lastInterstitialAt: 0,
      lastRewardAt: 0,
    },
    oldClears: [],
    runs: 0,
    wins: 0,
    streak: 0,
    soundHint: false,
  }
}
const num = (x: unknown, d = 0, max = 1e9) =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? Math.min(x, max) : d
const date = (x: unknown) => (typeof x === 'string' && /^\d{8}$/.test(x) ? x : '')
function json(raw: unknown) {
  if (!raw) return
  if (typeof raw === 'object') return raw as any
  if (typeof raw !== 'string' || raw.length > 131072) return
  try {
    return JSON.parse(raw)
  } catch {}
}
export function loadSave(raw?: unknown, legacy?: unknown, now = Date.now()): SaveDataV2 {
  const data = fresh(now)
  let x = json(raw)
  if (x?.v !== 2) x = json(legacy)
  if (![1, 2].includes(x?.v)) return data
  for (const opt of ['sound', 'music', 'vibrate', 'reduce'] as const)
    if (typeof x.options?.[opt] === 'boolean') data.options[opt] = x.options[opt]
  if (['auto', 'low', 'med', 'high'].includes(x.options?.quality)) data.options.quality = x.options.quality
  if (x.options?.theme === 'vinyl' || x.options?.theme === 'seasonal') data.options.theme = x.options.theme
  data.runs = num(x.runs)
  const old = x.v === 1 ? x.clears : x.oldClears
  if (Array.isArray(old))
    data.oldClears = Array.from(
      new Set<string>(
        old.filter((t) => typeof t === 'string' && /^(water|split|fan|tower|bus)-[0-4]$/.test(t)),
      ),
    ).slice(0, 25)
  if (x.v === 1) {
    const from: Record<string, ModeId> = {
      water: 'rescue',
      split: 'gate',
      fan: 'screw',
      tower: 'tower',
      bus: 'bus',
    }
    for (const item of data.oldClears) {
      const [n, value] = item.split('-'),
        m = from[n]
      data.endlessLevel[m] = Math.max(data.endlessLevel[m], 2 + Number(value))
    }
    return data
  }
  data.campaignClearedMax = num(x.campaignClearedMax, 0, 999999)
  data.campaignStage = 1 + data.campaignClearedMax
  for (const m of modes) data.endlessLevel[m] = Math.max(1, num(x.endlessLevel?.[m], 1, 1000000))
  for (const field of ['crowns', 'fishCoins', 'streak', 'wins'] as const) data[field] = num(x[field])
  for (const id of powers) data.powerUps[id] = num(x.powerUps?.[id], data.powerUps[id], 9999)
  for (const id of landmarks) data.city.levels[id] = num(x.city?.levels?.[id], data.city.levels[id], 10)
  data.city.lastCollectAt = num(x.city?.lastCollectAt, now, now)
  data.city.owed = num(x.city?.owed, 0, 60000)
  data.city.remainder = num(x.city?.remainder, 0, 3599999)
  data.city.giftDate = date(x.city?.giftDate)
  data.daily = {
    lastDate: date(x.daily?.lastDate),
    cleared: x.daily?.cleared === true,
    streak: num(x.daily?.streak),
    bestScore: num(x.daily?.bestScore),
  }
  data.signIn = { dayCount: num(x.signIn?.dayCount, 0, 1000000), lastSignDate: date(x.signIn?.lastSignDate) }
  // Preserve permanent entitlements from v2.1. Old day-one saves had no
  // trial, so a missing timestamp must never start a fresh one on reload.
  const known = Array.isArray(x.skins?.unlocked) ? x.skins.unlocked : []
  data.skins.unlocked = [0, 2, 3, 5, 7].filter((v) => v <= data.signIn.dayCount || known.includes(v))
  const trial = num(x.skins?.trialUntil, 0, Number.MAX_SAFE_INTEGER)
  if (
    data.signIn.dayCount === 1 &&
    !data.skins.unlocked.includes(2) &&
    trial > now &&
    trial <= now + 86400000
  )
    data.skins.trialUntil = trial
  if (
    data.skins.unlocked.includes(x.skins?.equipped) ||
    (x.skins?.equipped === 2 && data.skins.trialUntil > now)
  )
    data.skins.equipped = x.skins.equipped
  if (codes.includes(x.province)) data.province = x.province
  for (const code of codes)
    if (num(x.contribution?.[code])) data.contribution[code] = num(x.contribution[code])
  data.askedRank = x.askedRank === true
  if (data.adStats.date === x.adStats?.date) {
    data.adStats.rewardToday = num(x.adStats.rewardToday, 0, REWARD_CAP)
    data.adStats.interstitialToday = num(x.adStats.interstitialToday)
  }
  data.adStats.lastInterstitialAt = num(x.adStats?.lastInterstitialAt, 0, now)
  data.adStats.lastRewardAt = num(x.adStats?.lastRewardAt, 0, now)
  data.soundHint = !!x.soundHint
  if (
    x.checkpoint?.state &&
    typeof x.checkpoint.state === 'object' &&
    JSON.stringify(x.checkpoint.state).length < 49152
  ) {
    const cp = x.checkpoint,
      l = cp.level
    const rebuilt = parseEntry({ mode: l?.mode, channel: l?.channel, stage: l?.stage, seed: l?.seed }, now)
    if (
      rebuilt &&
      rebuilt.index === l.index &&
      l.stage === rebuilt.stage &&
      rebuilt.seed === l.seed &&
      (l.channel !== 'campaign' || l.stage === data.campaignStage)
    )
      data.checkpoint = {
        level: rebuilt,
        state: cp.state,
        elapsed: num(cp.elapsed, 0, 7200000),
        revived: cp.revived === true,
        used: num(cp.used, 0, 999),
      }
  }
  return data
}
export function lucky(s: SaveDataV2, now = Date.now()) {
  return s.adStats.date === dayKey(now) && s.adStats.rewardToday >= LUCKY_THRESHOLD
}
export function resetStats(s: SaveDataV2, now = Date.now()) {
  const d = dayKey(now)
  if (s.adStats.date === d) return
  s.adStats.date = d
  s.adStats.rewardToday = 0
  s.adStats.interstitialToday = 0
}
export function serialize(s: SaveDataV2) {
  const data = JSON.stringify(s)
  if (data.length >= 65536 || encodeURIComponent(data).replace(/%../g, 'x').length >= 65536)
    return JSON.stringify({ ...s, checkpoint: undefined })
  return data
}
