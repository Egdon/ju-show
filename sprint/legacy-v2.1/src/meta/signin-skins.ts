import { dayKey } from '../campaign/director'
import { powers } from '../core/types'
import type { SaveDataV2 } from '../core/save'
export function signin(s: SaveDataV2, now = Date.now()) {
  const day = dayKey(now)
  if (s.signIn.dayCount >= 7 || s.signIn.lastSignDate >= day) return false
  const i = ++s.signIn.dayCount
  s.signIn.lastSignDate = day
  if (i === 1) {
    s.powerUps.smash += 2
    s.fishCoins += 500
  }
  if (i === 3) s.powerUps.magnet++
  if (i === 4) {
    s.fishCoins += 1200
    s.powerUps.break += 2
  }
  if (i === 6) for (const key of powers) s.powerUps[key] += 2
  if (i === 2 || i === 3 || i === 5 || i === 7) {
    s.skins.unlocked.push(i)
    s.skins.equipped = i
  }
  return true
}
