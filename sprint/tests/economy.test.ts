import assert from 'node:assert/strict'
import test from 'node:test'
import { awards, campaign, daily, dayKey } from '../src/campaign/director'
import { makeLevel } from '../src/core/config'
import { dict } from '../src/core/copy'
import {
  fresh,
  landmarks,
  loadSave,
  lucky,
  LUCKY_THRESHOLD,
  REWARD_CAP,
  resetStats,
  serialize,
} from '../src/core/save'
import {
  benefitValues,
  boosts,
  capacity,
  cityGift,
  collect,
  cost,
  income,
  modeBuff,
  owe,
  reward,
  upgrade,
} from '../src/meta/cat-city'
import { modes } from '../src/core/types'
import { canWear, equipped, nextGift, signin } from '../src/meta/signin-skins'

const hour = 3600000,
  day = hour * 24
const start = Date.parse('2026-12-15T15:59:00+08:00')

test('economy / welcome starts producing immediately, never overwrites an existing wallet or grants a retroactive trial', () => {
  const first = fresh(start)
  assert.deepEqual(first.powerUps, { break: 1, magnet: 1, smash: 1 })
  assert.equal(first.city.levels.kitchen, 1)
  assert.equal(income(first), 40)
  assert.equal(owe(first, start + day), 320)
  const saved = loadSave(serialize(first), undefined, start + day)
  assert.equal(collect(saved, true, start + day), 960)
  assert.equal(collect(saved, true, start + day), 0)
  assert.equal(saved.fishCoins, 960)
  const old = {
    ...first,
    fishCoins: 12497,
    crowns: 203,
    powerUps: { break: 0, magnet: 19, smash: 7 },
    signIn: { dayCount: 1, lastSignDate: dayKey(start) },
    skins: { equipped: 0, unlocked: [0] },
    city: { levels: { ...first.city.levels, kitchen: 0 }, owed: 0, giftDate: '', lastCollectAt: start },
  }
  const loaded = loadSave(JSON.stringify(old), null, start + hour)
  assert.deepEqual(loaded.powerUps, old.powerUps)
  assert.equal(loaded.city.levels.kitchen, 0)
  assert.equal(loaded.city.remainder, 0)
  assert.equal(loaded.fishCoins, old.fishCoins)
  assert.equal(loaded.crowns, old.crowns)
  assert.equal(canWear(loaded, 2, start + hour), false)
  assert.equal(signin(loaded, start + hour), false)
  const legacy = {
    ...old,
    signIn: { dayCount: 7, lastSignDate: dayKey(start) },
    skins: { equipped: 7, unlocked: [0, 2, 3, 5, 7] },
  }
  const unlocked = loadSave(legacy, null, start + day)
  assert.equal(equipped(unlocked, start + day), 7)
  assert.deepEqual(unlocked.skins.unlocked, legacy.skins.unlocked)
  assert.equal(nextGift(unlocked, start + day).weekly, true)
  assert.equal(signin(unlocked, start + day), true)
  assert.equal(unlocked.fishCoins, legacy.fishCoins + 150)
  assert.deepEqual(unlocked.powerUps, legacy.powerUps)
})

test('economy / the 24 h preview crosses midnight, expires at the exact deadline and never renews on load', () => {
  const state = fresh(start)
  assert.ok(signin(state, start))
  assert.equal(state.fishCoins, 300)
  assert.deepEqual(state.skins.unlocked, [0])
  assert.equal(state.skins.trialUntil, start + day)
  assert.deepEqual(state.powerUps, { break: 1, magnet: 1, smash: 1 })
  assert.equal(equipped(state, start + day - 1), 2)
  assert.equal(equipped(state, start + day), 0)
  const pending = loadSave(serialize(state), null, start + day - 1)
  assert.ok(canWear(pending, 2, start + day - 1))
  assert.equal(canWear(pending, 2, start + day), false)
  assert.equal(canWear(pending, 7, start), false)
  const expired = loadSave(serialize(state), null, start + day)
  assert.equal(expired.skins.equipped, 0)
  assert.equal(expired.skins.trialUntil, 0)
  assert.ok(signin(expired, start + day))
  assert.ok(canWear(expired, 2, start + 88 * day))
  assert.equal(equipped(expired, start + 88 * day), 2)
  assert.deepEqual(expired.skins.unlocked, [0, 2])
  assert.equal(signin(expired, start), false)
  const early = loadSave(serialize(state), null, start + 9 * hour)
  assert.equal(nextGift(early, start + 9 * hour).day, 2)
  assert.ok(signin(early, start + 9 * hour))
  assert.equal(early.skins.trialUntil, 0)
  assert.equal(equipped(early, start + 10 * day), 2)
})

test('economy / first week grants reduced tools, weekly slots rotate without re-equipping or granting skins twice', () => {
  let state = fresh(start)
  const weekly = [150, 200, 250, 300, 350, 400, 600]
  for (let i = 0; i < 23; i++) {
    const now = start + i * day
    const gift = nextGift(state, now)
    assert.equal(gift.claimable, true)
    assert.equal(gift.day, (i % 7) + 1)
    assert.equal(gift.count, i + 1)
    assert.ok(gift.quip.length > 0 && gift.label.length > 0)
    assert.equal(gift.weekly, i >= 7)
    const coins = state.fishCoins
    assert.ok(signin(state, now))
    assert.equal(nextGift(state, now).claimable, false)
    assert.equal(signin(state, now + 360000), false)
    if (coins !== state.fishCoins) assert.equal(parseInt(gift.label, 10), state.fishCoins - coins)
    if (i === 3) assert.deepEqual(state.powerUps, { break: 2, magnet: 2, smash: 1 })
    if (i === 6) {
      assert.equal(state.fishCoins, 1500)
      assert.equal(equipped(state, now), 7)
      state.skins.equipped = 3
    }
    if (i >= 7) {
      assert.equal(state.fishCoins, coins + weekly[i % 7])
      assert.equal(equipped(state, now), 3)
      assert.deepEqual(state.powerUps, { break: 3, magnet: 3, smash: 2 })
      assert.deepEqual(state.skins.unlocked, [0, 2, 3, 5, 7])
    }
    state = loadSave(serialize(state), null, now)
    assert.equal(state.signIn.dayCount, i + 1)
  }
})

test('economy / all six upgrade comparisons equal the effects granted to a new match, including the 5 and 10 thresholds', () => {
  const s = fresh(start)
  assert.deepEqual(boosts(s), {
    extraCats: 0,
    rankRate: 1,
    maxHp: 105,
    heal: 23,
    damage: 1,
    columns: 0,
    armor: 0,
    charge: 0,
    cooldown: 1,
  })
  for (let n = 0; n <= 10; n++) {
    for (const id of landmarks) s.city.levels[id] = n
    const b = boosts(s)
    for (const id of landmarks) {
      const copy = dict.catCity.landmarks[id].benefits
      assert.equal(copy.length, 2)
      assert.ok(copy.every((text) => text.includes('{n}')))
    }
    const snapshot = serialize(s)
    assert.deepEqual(benefitValues(s, 'barracks'), [b.extraCats, Math.round((b.rankRate - 1) * 100)])
    assert.deepEqual(benefitValues(s, 'kitchen'), [b.maxHp, b.heal])
    assert.deepEqual(benefitValues(s, 'garage'), [Math.round((b.damage - 1) * 100), b.columns])
    assert.deepEqual(benefitValues(s, 'palace'), [b.armor, n === 0 ? 0 : n < 5 ? 1 : 2])
    assert.deepEqual(benefitValues(s, 'beacon'), [
      Math.round(b.charge * 100),
      Math.round((1 - b.cooldown) * 100),
    ])
    assert.deepEqual(benefitValues(s, 'fountain'), [capacity(s), 3 + 0.05 * n])
    assert.equal(b.columns, n < 5 ? 0 : n < 10 ? 1 : 2)
    assert.equal(b.armor, n === 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : 3)
    assert.deepEqual(benefitValues(s, 'kitchen', n + 1), [
      100 + 5 * Math.min(10, n + 1),
      20 + 3 * Math.min(10, n + 1),
    ])
    assert.equal(serialize(s), snapshot)
  }
  assert.deepEqual(boosts(s), {
    extraCats: 5,
    rankRate: 1.4,
    maxHp: 150,
    heal: 50,
    damage: 1.6,
    columns: 2,
    armor: 3,
    charge: 0.4,
    cooldown: 0.7,
  })
  const slot = cityGift(s, start)!
  assert.ok(slot)
  assert.equal(s.powerUps[slot], 3)
  assert.equal(cityGift(s, start), undefined)
  assert.equal(cityGift(s, start - day), undefined)
  assert.ok(cityGift(s, start + day))
})

test('economy / frozen offline base keeps fractional and surplus income across upgrades and save/load', () => {
  const s = fresh(start)
  assert.equal(owe(s, start + 90000 - 1), 0)
  assert.equal(owe(s, start + 90000), 1)
  s.fishCoins = 300
  assert.equal(cost(s, 0), 250)
  assert.equal(upgrade(s, 'kitchen', start + 45000), 250)
  assert.equal(owe(s, start + 45000 + 22499), 0)
  assert.equal(owe(s, start + 45000 + 22500), 1)
  const quote = owe(s, start + 45000 + hour)
  assert.equal(quote, 80)
  const now = start + 45000 + hour + 90000
  assert.equal(owe(s, now), 82)
  assert.equal(collect(s, true, now, quote), 240)
  assert.equal(s.fishCoins, 290)
  assert.equal(owe(s, now), 2)
  assert.equal(collect(s, true, now, quote), 0)
  assert.equal(collect(s, false, now, -1), 0)
  assert.equal(collect(s, false, now, 0), 0)
  const back = loadSave(serialize(s), null, now)
  assert.equal(collect(back, false, now), 2)
  assert.equal(owe(back, now + 22499), 0)
  assert.equal(owe(back, now + 22500), 1)
  assert.equal(collect(back, true, now + 22500), 3)
  assert.equal(collect(back, true, now + 22500), 0)
})

test('economy / practice first clears use exactly 75% of the matching campaign stage and one crown', () => {
  for (let n = 1; n <= 1000; n++) {
    const l = makeLevel('rescue', n)
    const expected = Math.round(awards(campaign(n)).coins * 0.75)
    assert.deepEqual(awards(l), { coins: expected, crowns: 1 })
    assert.deepEqual(awards({ ...l, beat: 'carnival' }), { coins: expected, crowns: 1 })
  }
  const s = fresh(start)
  s.city.levels.beacon = 10
  for (let n = 1; n <= 32; n++) {
    const l = makeLevel('rescue', n)
    const a = reward(s, l, 0, start)
    assert.equal(a.crowns, 1)
    assert.equal(a.fish, Math.round(awards(l).coins * 1.03))
    const snapshot = serialize(s)
    assert.deepEqual(reward(s, l, 0, start), { fish: 0, crowns: 0, extra: 0 })
    assert.equal(serialize(s), snapshot)
  }
  assert.equal(s.crowns, 32)
})

test('economy / equipped day-seven and twelve-video lucky bonuses apply to settlement only and never grant free tools', () => {
  assert.equal(REWARD_CAP, 25)
  assert.equal(LUCKY_THRESHOLD, 12)
  for (const equippedId of [0, 7]) {
    for (const count of [11, 12, 24, 25]) {
      const s = fresh(start)
      s.skins.unlocked.push(7)
      s.skins.equipped = equippedId
      s.adStats.rewardToday = count
      assert.equal(lucky(s, start), count >= 12)
      assert.equal(lucky(s, start + day), false)
      const award = reward(s, campaign(1), 0, start)
      const expected = Math.round((124 * (100 + (equippedId === 7 ? 10 : 0) + (count >= 12 ? 20 : 0))) / 100)
      assert.deepEqual(award, { fish: expected, crowns: 1, extra: expected * 2 })
      assert.equal(s.fishCoins, expected)
      assert.deepEqual(s.powerUps, { break: 1, magnet: 1, smash: 1 })
      assert.equal(s.adStats.rewardToday, count)
      assert.deepEqual(reward(s, campaign(1), 0, start), { fish: 0, crowns: 0, extra: 0 })
      const tomorrow = loadSave(serialize(s), null, start + day)
      assert.equal(tomorrow.adStats.rewardToday, 0)
      assert.equal(lucky(tomorrow, start + day), false)
      resetStats(s, start + day)
      assert.equal(s.adStats.rewardToday, 0)
    }
  }
  const s = fresh(start)
  s.skins.equipped = 7
  assert.equal(reward(s, campaign(1), 0, start).fish, 124)
  const level = daily(dayKey(start))
  const a = reward(s, level, 1, start)
  assert.equal(a.crowns, 15)
  assert.deepEqual(reward(s, level, 2, start), { fish: 0, crowns: 0, extra: 0 })
  assert.equal(s.daily.bestScore, 2)
})

test('endless / wall payout and additional waves have independent caps, with no duplicate crowns or replay payout', () => {
  const l = makeLevel('gate', 1)
  for (const [wave, amount] of [
    [1, 144],
    [2, 155],
    [3, 165],
    [21, 350],
    [28, 350],
  ]) {
    const s = fresh(start)
    const result = reward(s, l, 50, start, wave)
    assert.deepEqual(result, { fish: amount, extra: 2 * amount, crowns: 1 })
    assert.equal(s.fishCoins, amount)
    assert.equal(s.crowns, 1)
    assert.deepEqual(reward(s, l, 50, start, wave), { fish: 0, crowns: 0, extra: 0 })
  }
  assert.deepEqual(
    reward(fresh(start), campaign(1), 50, start, 100),
    reward(fresh(start), campaign(1), 50, start),
  )
})

test('economy / city modeBuff starts at zero, scales monotonically above legacy barracks/garage buffs and caps at 10%', () => {
  const s = fresh(start)
  for (const id of modes) assert.equal(modeBuff(s, id), 0)
  for (const b of [0, 1, 5, 7, 10]) {
    s.city.levels.barracks = b
    s.city.levels.garage = 0
    s.city.levels.palace = 0
    s.city.levels.beacon = 0
    for (const id of modes) {
      const legacy = Math.min(0.1, (id === 'bus' ? s.city.levels.garage : b) * 0.01)
      assert.ok(modeBuff(s, id) >= legacy - 1e-12, id + ' at barracks=' + b)
    }
  }
  s.city.levels.barracks = 0
  s.city.levels.garage = 4
  assert.ok(modeBuff(s, 'bus') > 0 && modeBuff(s, 'tower') > 0 && modeBuff(s, 'screw') > 0)
  s.city.levels.beacon = 5
  assert.ok(modeBuff(s, 'rescue') > 0)
  for (const id of landmarks) s.city.levels[id] = 10
  for (const id of modes) assert.equal(modeBuff(s, id), 0.1)
})
