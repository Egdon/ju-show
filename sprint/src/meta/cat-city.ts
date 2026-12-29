import { landmarks, lucky, type Landmark, type SaveDataV2 } from '../core/save'
import { dayKey, awards, daily } from '../campaign/director'
import { mix } from '../core/config'
import { powers, type Boosts, type Level, type ModeId } from '../core/types'
import { equipped } from './signin-skins'
const hours = 3600000
export const unlockAt = [0, 3, 5, 8, 12, 16]
export const yields = [40, 55, 70, 85, 110, 140]

// Both combat and the two city comparisons use these exact integer rates.
// The optional level is a preview only. It never spends coins or edits saves.
export function benefitValues(
  s: SaveDataV2,
  id: Landmark,
  level = s.city.levels[id],
): readonly [number, number] {
  const n = Number.isFinite(level) ? Math.max(0, Math.min(10, Math.trunc(level))) : 0
  switch (id) {
    case 'barracks':
      return [Math.ceil(n / 2), 4 * n]
    case 'kitchen':
      return [100 + 5 * n, 20 + 3 * n]
    case 'garage':
      return [6 * n, Math.floor(n / 5)]
    case 'palace':
      return [n ? 1 + Math.floor(n / 5) : 0, n ? (n >= 5 ? 2 : 1) : 0]
    case 'beacon':
      return [4 * n, 3 * n]
    case 'fountain':
      return [(80 + 4 * n) / 10, (300 + 5 * n) / 100]
  }
}
export function boosts(s: SaveDataV2): Boosts {
  const [extraCats, rank] = benefitValues(s, 'barracks')
  const [maxHp, heal] = benefitValues(s, 'kitchen')
  const [power, columns] = benefitValues(s, 'garage')
  const [armor] = benefitValues(s, 'palace')
  const [initial, reduction] = benefitValues(s, 'beacon')
  return {
    extraCats,
    rankRate: (100 + rank) / 100,
    maxHp,
    heal,
    damage: (100 + power) / 100,
    columns,
    armor,
    charge: initial / 100,
    cooldown: (100 - reduction) / 100,
  }
}

export function modeBuff(s: SaveDataV2, mode: ModeId) {
  const town = s.city.levels
  let score = 0
  switch (mode) {
    case 'gate':
      score = town.barracks + town.palace * 0.5
      break
    case 'harvest':
      score = town.barracks + town.garage * 0.5
      break
    case 'bus':
      score = town.garage + town.palace * 0.5 + town.barracks * 0.5
      break
    case 'rescue':
      score = town.barracks + town.beacon + town.palace
      break
    case 'tower':
      score = town.barracks + town.garage + town.beacon + town.palace * 0.5
      break
    case 'screw':
      score = town.barracks + town.garage + town.palace * 0.5
      break
  }
  return Math.min(0.1, Math.max(0, score * 0.01))
}

export function cost(s: SaveDataV2, i: number) {
  const lv = s.city.levels[landmarks[i]]
  return lv >= 10 ? 0 : Math.round(((100 + 85 * i) * (lv + 1) ** 1.33) / 5) * 5
}
export function income(s: SaveDataV2) {
  return landmarks.reduce((v, id, i) => v + s.city.levels[id] * yields[i], 0)
}
export function capacity(s: SaveDataV2) {
  return benefitValues(s, 'fountain')[0]
}
// Fixed-point accounting in fish × milliseconds. An upgrade snapshots the
// old production rate before the new level takes effect. Only whole fish
// appear on the card. Fractions and any surplus survive a frozen quote.
function accrued(s: SaveDataV2, now: number) {
  const rate = income(s)
  const limitMs = Math.round(capacity(s) * hours)
  const elapsed = Math.max(0, Math.min(limitMs, Math.floor(now) - s.city.lastCollectAt))
  return Math.min(limitMs * rate, s.city.owed * hours + s.city.remainder + elapsed * rate)
}
function bank(s: SaveDataV2, balance: number, now: number) {
  s.city.owed = Math.floor(balance / hours)
  s.city.remainder = balance % hours
  s.city.lastCollectAt = Math.max(Math.floor(now), s.city.lastCollectAt)
}
export function owe(s: SaveDataV2, now = Date.now()) {
  return Math.floor(accrued(s, now) / hours)
}
export function collect(s: SaveDataV2, triple = false, now = Date.now(), quotedBase?: number) {
  const balance = accrued(s, now)
  const available = Math.floor(balance / hours)
  const base = quotedBase ?? available
  if (!Number.isSafeInteger(base) || base <= 0 || base > available) return 0
  const gained = base * (triple ? 3 : 1)
  s.fishCoins += gained
  bank(s, balance - base * hours, now)
  return gained
}
export function upgrade(s: SaveDataV2, id: Landmark, now = Date.now()) {
  const i = landmarks.indexOf(id)
  if (i < 0 || s.campaignClearedMax < unlockAt[i]) return 0
  const price = cost(s, i)
  if (!price || s.fishCoins < price) return 0
  bank(s, accrued(s, now), now)
  s.fishCoins -= price
  s.city.levels[id]++
  return price
}
export function cityGift(s: SaveDataV2, now = Date.now()) {
  const today = dayKey(now)
  const [, amount] = benefitValues(s, 'palace')
  if (!amount || s.city.giftDate >= today) return
  s.city.giftDate = today
  const power = powers[mix(+today) % 3]
  s.powerUps[power] += amount
  return power
}
export function reward(s: SaveDataV2, l: Level, bonus = 0, now = Date.now(), wave = 1) {
  const base = awards(l),
    city = s.city.levels,
    today = dayKey(now)
  let crowns = base.crowns
  const garage = l.mode === 'screw' || l.mode === 'bus' ? city.garage : 0
  const score = Number.isFinite(bonus) ? Math.max(0, Math.floor(bonus)) : 0
  // Each additional cleared wave pays ten base fish, even after all
  // four walls. The one-crown policy and first-clear rules still apply.
  const continuation =
    l.mode === 'gate' && l.channel === 'endless' && Number.isSafeInteger(wave)
      ? 10 * Math.min(20, Math.max(0, wave - 1))
      : 0
  const earned = Math.round(
    ((base.coins + continuation + Math.min(50, score)) * (100 + 3 * city.kitchen + 8 * garage)) / 100,
  )
  const perks = (equipped(s, now) === 7 ? 10 : 0) + (lucky(s, now) ? 20 : 0)
  let fish = Math.round((earned * (100 + perks)) / 100)
  if (l.channel === 'campaign') {
    if (l.stage !== s.campaignStage || l.stage <= s.campaignClearedMax) {
      fish = crowns = 0
    } else {
      s.campaignClearedMax = l.stage
      s.campaignStage = Math.min(1000000, l.stage + 1)
    }
  } else if (l.channel === 'endless') {
    if (l.index === s.endlessLevel[l.mode]) s.endlessLevel[l.mode] = Math.min(l.index + 1, 1000000)
    else fish = crowns = 0
  } else if (daily(today).seed !== l.seed || s.daily.lastDate > today) {
    fish = crowns = 0
  } else if (s.daily.lastDate === today && s.daily.cleared) {
    crowns = fish = 0
    s.daily.bestScore = Math.max(s.daily.bestScore, score)
  } else {
    s.daily.streak = s.daily.lastDate === dayKey(now - 86400000) ? s.daily.streak + 1 : 1
    s.daily.lastDate = today
    s.daily.cleared = true
    s.daily.bestScore = score
  }
  if (!fish && !crowns) return { fish: 0, crowns: 0, extra: 0 }
  if (
    l.channel === 'campaign' &&
    city.beacon &&
    (l.mode === 'tower' || l.mode === 'rescue') &&
    mix(l.seed ^ s.wins) % 100 < 15
  )
    crowns++
  s.fishCoins += fish
  s.crowns += crowns
  s.streak++
  s.wins++
  if (s.province) s.contribution[s.province] = (s.contribution[s.province] || 0) + crowns
  const [, mult] = benefitValues(s, 'fountain')
  return { fish, crowns, extra: Math.round((fish * (Math.round(mult * 100) - 100)) / 100) }
}
