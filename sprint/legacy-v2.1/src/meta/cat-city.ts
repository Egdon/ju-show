import { landmarks, type Landmark, type SaveDataV2 } from '../core/save'
import { dayKey, awards, daily } from '../campaign/director'
import { mix } from '../core/config'
import { powers, type Level } from '../core/types'
const hours = 3600000
export const unlockAt = [0, 3, 5, 8, 12, 16]
export const yields = [40, 55, 70, 85, 110, 140]
export function cost(s: SaveDataV2, i: number) {
  const lv = s.city.levels[landmarks[i]]
  return lv >= 10 ? 0 : Math.round(((100 + 85 * i) * (lv + 1) ** 1.33) / 5) * 5
}
export function income(s: SaveDataV2) {
  return landmarks.reduce((v, id, i) => v + s.city.levels[id] * yields[i], 0)
}
export function capacity(s: SaveDataV2) {
  return 8 + 0.4 * s.city.levels.fountain
}
export function owe(s: SaveDataV2, now = Date.now()) {
  const more = Math.min(capacity(s), Math.max(0, now - s.city.lastCollectAt) / hours) * income(s)
  return Math.min(Math.floor(capacity(s) * income(s)), Math.floor(s.city.owed + more))
}
export function collect(s: SaveDataV2, triple = false, now = Date.now()) {
  const gained = owe(s, now) * (triple ? 3 : 1)
  if (gained > 0) {
    s.fishCoins += gained
    s.city.lastCollectAt = now
    s.city.owed = 0
  }
  return gained
}
export function upgrade(s: SaveDataV2, id: Landmark, now = Date.now()) {
  const i = landmarks.indexOf(id)
  if (i < 0 || s.campaignClearedMax < unlockAt[i]) return 0
  const price = cost(s, i)
  if (!price || s.fishCoins < price) return 0
  s.city.owed = owe(s, now)
  s.city.lastCollectAt = now
  s.fishCoins -= price
  s.city.levels[id]++
  return price
}
export function cityGift(s: SaveDataV2, now = Date.now()) {
  const today = dayKey(now),
    lv = s.city.levels.palace
  if (!lv || s.city.giftDate === today) return
  s.city.giftDate = today
  const power = powers[mix(+today) % 3]
  s.powerUps[power] += lv < 5 ? 1 : 2
  return power
}
export function reward(s: SaveDataV2, l: Level, bonus = 0, now = Date.now()) {
  const base = awards(l),
    city = s.city.levels,
    today = dayKey(now)
  let crowns = base.crowns
  const garage = l.mode === 'screw' || l.mode === 'bus' ? city.garage : 0
  const multiple = 1 + 0.03 * city.kitchen + 0.08 * garage
  let fish = Math.round((base.coins + Math.max(0, Math.min(50, bonus))) * multiple)
  if (l.channel === 'campaign') {
    if (l.stage !== s.campaignStage) {
      fish = 0
      crowns = 0
    } else {
      s.campaignClearedMax = l.stage
      s.campaignStage = Math.min(1000000, l.stage + 1)
    }
  } else if (l.channel === 'endless') {
    if (l.index === s.endlessLevel[l.mode]) s.endlessLevel[l.mode] = Math.min(l.index + 1, 1000000)
    else {
      fish = Math.round(fish * 0.2)
      crowns = 0
    }
  } else if (daily(today).seed !== l.seed || s.daily.lastDate > today) {
    // Midnight is a new puzzle. Finishing an older one cannot spend the
    // new seed's first-clear entitlement or change its best score.
    fish = crowns = 0
  } else if (s.daily.lastDate === today && s.daily.cleared) {
    crowns = fish = 0
    s.daily.bestScore = Math.max(s.daily.bestScore, bonus)
  } else {
    s.daily.streak = s.daily.lastDate === dayKey(now - 86400000) ? s.daily.streak + 1 : 1
    s.daily.lastDate = today
    s.daily.cleared = true
    s.daily.bestScore = bonus
  }
  if (
    crowns > 0 &&
    l.channel !== 'daily' &&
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
  return { fish, crowns, extra: Math.round(fish * (2 + 0.05 * city.fountain)) }
}
