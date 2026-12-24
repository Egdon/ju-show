import assert from 'node:assert/strict'
import test from 'node:test'
import { campaign, awards, daily, dayKey } from '../src/campaign/director'
import { makeLevel } from '../src/core/config'
import { modes, powers } from '../src/core/types'
import { loadSave, fresh, resetStats, serialize, landmarks } from '../src/core/save'
import {
  codes,
  rank,
  parseEntry,
  queryString,
  localContributions,
  provinces,
} from '../src/meta/province-rank'
import { cost, income, collect, capacity, owe, upgrade, cityGift, reward } from '../src/meta/cat-city'
import { signin } from '../src/meta/signin-skins'
import { decodeQuery, layout, safeWebViewport, shouldCancel } from '../src/host'
import { benchmark, chooseQuality, pixelScale } from '../src/core/quality'
import { Registry } from '../src/core/registry'
import { Telemetry, events } from '../src/core/telemetry'
import { InterstitialGate, RewardGateV2 } from '../src/core/ad-manager'
const hour = 3600000,
  day = 24 * hour,
  start = Date.parse('2026-12-14T16:00:00Z')
const step = (s: string) => s.split(' ')
test('director / first 20 rows, deterministic 5-stage chapters to 1000', () => {
  const intro = step(
    'gate screw gate screw harvest bus gate screw bus harvest rescue tower screw rescue harvest tower bus gate screw harvest',
  )
  const counters: Record<string, number> = {}
  for (let i = 1; i <= 1000; i++) {
    const l = campaign(i)
    if (i <= 20) assert.equal(l.mode, intro[i - 1])
    counters[l.mode] = (counters[l.mode] || 0) + 1
    assert.equal(l.stage, i)
    assert.equal(l.index, counters[l.mode])
    assert.equal(l.mode === 'harvest', i % 5 === 0)
    assert.deepEqual(campaign(i), l)
    assert.ok(l.seconds >= 20 && l.seconds <= 120)
    assert.ok(l.difficulty >= 0.1 && l.difficulty < 1)
  }
  assert.deepEqual(awards(campaign(1)), { coins: 120, crowns: 1 })
  assert.deepEqual(awards(campaign(20)), { coins: 1000, crowns: 6 })
  assert.equal(campaign(0).stage, 1)
})
test('director / local midnight boundary, same deterministic daily and one 15-crown reward', () => {
  assert.equal(dayKey(start - 1), '20261214')
  assert.equal(dayKey(start), '20261215')
  const s = fresh(start),
    l = daily('20261215')
  assert.deepEqual(l, daily(dayKey(start + day - 1)))
  assert.notDeepEqual(l, daily(dayKey(start + day)))
  assert.equal(reward(s, l, 0, start).crowns, 15)
  assert.equal(reward(s, l, 0, start + hour).crowns, 0)
  assert.equal(s.daily.streak, 1)
  assert.equal(reward(s, daily('20261216'), 0, start + day).crowns, 15)
  assert.equal(s.daily.streak, 2)
})
test('director / URL whitelist rejects tampering, inherited names, unknown modes and repeated fields', () => {
  for (const id of modes) {
    for (const l of [makeLevel(id, 20), campaign(1), campaign(30), daily()]) {
      const q = decodeQuery('?' + queryString(l))
      assert.deepEqual(parseEntry(q), l)
      assert.equal(parseEntry({ ...q, seed: '-1' }), undefined)
      assert.equal(parseEntry({ ...q, seed: '03' }), undefined)
      assert.equal(parseEntry({ ...q, seed: '4294967296' }), undefined)
      assert.equal(parseEntry({ ...q, prov: 'XX' }), undefined)
      assert.equal(parseEntry({ ...q, stage: '01' }), undefined)
    }
  }
  for (const mode of ['constructor', '__proto__', '0', '/', 'gate ', {}, false])
    assert.equal(parseEntry({ mode }), undefined)
  for (const query of [
    '?mode=gate&level=1&level=2',
    '?mode=gate&level=1.8',
    '?mode=gate&seed=3',
    '?mode=bus&track=1',
    '?mode=%E0',
  ])
    assert.ok(!parseEntry(decodeQuery(query)))
  assert.equal(parseEntry({ mode: 'split', track: 2 })?.mode, 'gate')
  assert.equal(parseEntry({ mode: 'fan', level: '3' })?.mode, 'screw')
  assert.equal(parseEntry({ mode: 'water' })?.mode, 'rescue')
  assert.deepEqual(
    parseEntry({ mode: 'screw', level: 3, coins: 100000, power: 'smash' }),
    makeLevel('screw', 3),
  )
})
test('storage / v1 migration preserves settings, progress and tally and ignores incompatible scene objects', () => {
  const raw = JSON.stringify({
    v: 1,
    options: { sound: false, music: false, vibrate: false, reduce: true },
    clears: ['fan-4', 'split-1', 'water-0', 'bus-2', 'tower-0', 'split-1', 'hack-6'],
    checkpoints: { test: 1 },
    runs: 23,
  })
  const s = loadSave(null, raw, start)
  assert.equal(s.v, 2)
  assert.equal(s.runs, 23)
  assert.deepEqual(s.endlessLevel, { gate: 3, screw: 6, rescue: 2, harvest: 1, bus: 4, tower: 2 })
  assert.equal(s.oldClears.length, 5)
  assert.deepEqual(s.options, {
    sound: false,
    music: false,
    vibrate: false,
    reduce: true,
    quality: 'auto',
    theme: 'vinyl',
  })
  assert.equal(s.checkpoint, undefined)
  assert.deepEqual(loadSave(serialize(s), null, start), s)
  for (const bad of ['', '!', null, JSON.stringify({ v: 3 }), 'x'.repeat(140000)])
    assert.deepEqual(loadSave(bad, null, start), fresh(start))
})
test('storage / forged saves, bad checkpoint seeds, oversized blobs, infinite or string economies', () => {
  const s = loadSave({
    v: 2,
    fishCoins: 1e33,
    crowns: -9,
    campaignStage: 12,
    powerUps: { break: 'oops' },
    skins: { equipped: 5 },
    options: { quality: 'ultra' },
    city: { levels: { garage: 900 } },
    checkpoint: { level: { mode: 'bus', channel: 'endless', stage: 1, index: 1, seed: 88 }, state: {} },
    province: 'ZZ',
  })
  assert.equal(s.campaignStage, 1)
  assert.equal(s.crowns, 0)
  assert.equal(s.city.levels.garage, 10)
  assert.equal(s.skins.equipped, 0)
  assert.equal(s.province, '')
  assert.equal(s.powerUps.break, 1)
  assert.equal(s.checkpoint, undefined)
  assert.equal(s.options.quality, 'auto')
  s.checkpoint = {
    level: makeLevel('rescue', 3),
    state: { x: 'X'.repeat(73000) },
    elapsed: 2,
    revived: false,
    used: 0,
  }
  assert.equal(JSON.parse(serialize(s)).checkpoint, undefined)
})
test('economy / welcome rewards, permanent cosmetics, duplicates rejected and weekly rollover', () => {
  const s = fresh(start)
  assert.deepEqual(s.powerUps, { break: 1, magnet: 1, smash: 1 })
  for (let d = 0; d < 7; d++) {
    assert.ok(signin(s, start + day * d))
    assert.ok(!signin(s, start + day * d))
    assert.equal(s.signIn.dayCount, d + 1)
  }
  assert.equal(s.fishCoins, 1500)
  assert.ok(signin(s, start + day * 7))
  assert.ok(!signin(s, start + day * 7))
  assert.equal(s.fishCoins, 1650)
  assert.equal(s.skins.equipped, 7)
  assert.deepEqual(s.skins.unlocked, [0, 2, 3, 5, 7])
  assert.deepEqual(s.powerUps, { break: 3, magnet: 3, smash: 2 })
})
test('economy / upgrades never backdate interest, 8 → 12 hours, reward mults, rank uses voluntary local attribution', () => {
  const s = fresh(start)
  assert.ok(!upgrade(s, 'kitchen', start))
  s.fishCoins = 999999
  assert.equal(s.city.levels.kitchen, 1)
  assert.equal(cost(s, 0), 250)
  assert.equal(owe(s, start + day), 320)
  assert.equal(collect(s, false, start + day), 320)
  assert.equal(collect(s, true, start + day), 0)
  assert.equal(owe(s, start), 0)
  assert.equal(upgrade(s, 'garage', start + day), 0)
  s.campaignClearedMax = 16
  s.campaignStage = 17
  const valid = start + day + hour
  assert.equal(owe(s, valid), 40)
  for (const id of landmarks) while (s.city.levels[id] < 10) assert.ok(upgrade(s, id, valid) > 0)
  assert.equal(owe(s, valid), 40)
  assert.equal(income(s), 5000)
  assert.equal(capacity(s), 12)
  assert.equal(collect(s, true, valid + 18 * hour), 180000)
  assert.equal(cost(s, 0), 0)
  assert.ok(cityGift(s, valid))
  assert.equal(cityGift(s, valid), undefined)
  s.province = 'JS'
  const gain = reward(s, campaign(17), 0, valid)
  assert.equal(gain.fish, 840)
  assert.equal(gain.extra, 2100)
  assert.equal(localContributions(s)[0].score, 2)
  assert.equal(new Set(codes).size, 34)
  assert.equal(provinces.length, 34)
  assert.equal(rank(365).i, 5)
  assert.equal(reward(s, campaign(17), 0, valid).crowns, 0)
})
test('reward / 1.5 second cancellable web preview is idempotent', async () => {
  const gate = new RewardGateV2(undefined, 'web')
  let p = gate.play('power')
  assert.equal(await gate.play('revive'), 'unavailable')
  gate.tick(1.49)
  assert.ok(gate.active)
  gate.cancel()
  assert.equal(await p, 'skipped')
  p = gate.play('revive')
  gate.tick(1.5)
  assert.equal(await p, 'earned')
  gate.cancel()
  assert.ok(!gate.active)
  const s = fresh(start)
  s.adStats.rewardToday = 12
  resetStats(s, start + day - 1)
  assert.equal(s.adStats.rewardToday, 12)
  resetStats(s, start + day)
  assert.equal(s.adStats.rewardToday, 0)
})
test('reward / first 3 stages and first 3 minutes are protected. 120s cooldown and 90s reward gap', async () => {
  const api = { createInterstitialAd: () => ({ show: async () => true }) }
  const x = new InterstitialGate(api, 'demo', start),
    s = fresh(start)
  for (const l of [1, 2, 3]) assert.equal(x.eligible(s, l, start + day), false)
  assert.equal(x.eligible(s, 4, start + 179999), false)
  assert.equal(await x.tryShow(s, 4, start + 180000), 'shown')
  assert.equal(await x.tryShow(s, 4, start + 299999), 'cooldown')
  assert.equal(x.eligible(s, 4, start + 300000), true)
  s.adStats.lastRewardAt = start + 280000
  assert.ok(!x.eligible(s, 4, start + 369999))
  assert.ok(x.eligible(s, 4, start + 370000))
  const fail = new InterstitialGate(
    {
      createInterstitialAd: () => ({
        show: async () => {
          throw Error('1004')
        },
      }),
    },
    'demo',
    start,
  )
  assert.equal(await fail.tryShow(s, 7, start + 580000), 'err')
  assert.equal(s.adStats.interstitialToday, 1)
})
test('quality / benchmark tiers, safe areas, dpr cap and multi-touch cancellation', async () => {
  assert.equal(benchmark({ modelLevel: 1 }), 'high')
  assert.equal(benchmark({ modelLevel: 2 }), 'med')
  assert.equal(
    await chooseQuality({ getDeviceBenchmarkInfo: ({ success }: any) => success({ modelLevel: 3 }) }),
    'low',
  )
  assert.ok(pixelScale(900, 1800, 2, 'low') * 900 <= 540)
  assert.equal(shouldCancel(18, { changedTouches: [{ identifier: 7 }] }), false)
  assert.equal(shouldCancel(18, { changedTouches: [{ identifier: 18 }] }), true)
  const v = safeWebViewport(
    { width: 400, height: 780, dpr: 3, top: 0, bottom: 0 },
    { getPropertyValue: (k) => (k.endsWith('bottom') ? '33px' : k.endsWith('left') ? '25px' : '0') },
  )
  const geometry = layout(v)
  assert.ok(geometry.y >= 33 && geometry.x >= 25)
})
test('bridge / only one subpackage load even with concurrent callers and retry after error', async () => {
  let calls = 0
  const reg = new Registry(
    {},
    {
      loadSubpackage: ({ success, fail }: any) => {
        calls++
        if (calls === 1) fail(Error('timeout'))
        else {
          reg.packs.bus = {
            create: () => {
              throw Error('not needed')
            },
          }
          success()
        }
      },
    },
  )
  await assert.rejects(reg.open('bus'))
  const [a, b] = await Promise.all([reg.open('bus'), reg.open('bus')])
  assert.equal(a, b)
  assert.equal(calls, 2)
})
test('telemetry / bounded local log accepts 14 known event ids, transport is optional', () => {
  const names = new Set<string>()
  const x = new Telemetry({
    reportEvent(id: string) {
      names.add(id)
      throw Error('unregistered')
    },
  })
  for (let i = 0; i < 80; i++) x.emit(events[i % events.length], { stage: 1 })
  assert.equal(names.size, 14)
  assert.equal(x.recent.length, 64)
})
