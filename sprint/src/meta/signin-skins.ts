import { dayKey } from '../campaign/director'
import { dict } from '../core/copy'
import { powers } from '../core/types'
import type { SaveDataV2 } from '../core/save'

const dayMs = 86400000
const weeklyFish = [150, 200, 250, 300, 350, 400, 600] as const
const calendar = dict.lobby.signIn7Days

export function canWear(s: SaveDataV2, id: number, now = Date.now()) {
  return s.skins.unlocked.includes(id) || (id === 2 && now < s.skins.trialUntil)
}
export function equipped(s: SaveDataV2, now = Date.now()) {
  return canWear(s, s.skins.equipped, now) ? s.skins.equipped : 0
}

// dayCount is the lifetime number of claims. Missing a day never deletes
// a permanent skin or makes the single-use welcome gift available again.
export function nextGift(s: SaveDataV2, now = Date.now()) {
  const count = s.signIn.dayCount + 1
  const day = ((count - 1) % 7) + 1
  const weekly = count > 7
  const row = (weekly ? calendar.weeklyDays : calendar.days)[day - 1]
  return {
    day,
    count,
    weekly,
    claimable: dayKey(now) > s.signIn.lastSignDate,
    label: row.label,
    quip: row.quip,
  }
}

export function signin(s: SaveDataV2, now = Date.now()) {
  const next = nextGift(s, now)
  if (!next.claimable) return false
  s.signIn.dayCount = next.count
  s.signIn.lastSignDate = dayKey(now)
  if (next.weekly) {
    s.fishCoins += weeklyFish[next.day - 1]
    return true
  }
  const i = next.day
  if (i === 1) {
    s.fishCoins += 300
    if (!s.skins.unlocked.includes(2)) s.skins.trialUntil = Math.floor(now + dayMs)
    s.skins.equipped = 2
  }
  if (i === 2) s.skins.trialUntil = 0
  if (i === 3) s.powerUps.magnet++
  if (i === 4) {
    s.fishCoins += 1200
    s.powerUps.break++
  }
  if (i === 6) for (const id of powers) s.powerUps[id]++
  if (i === 2 || i === 3 || i === 5 || i === 7) {
    if (!s.skins.unlocked.includes(i)) s.skins.unlocked.push(i)
    s.skins.equipped = i
  }
  return true
}
