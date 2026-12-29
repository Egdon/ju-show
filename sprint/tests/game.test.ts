import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture'
import { makeLevel, mockCtx } from '../src/core/config'
import { campaign } from '../src/campaign/director'
import { loadSave } from '../src/core/save'
import { modes, powers } from '../src/core/types'
import { all } from '../src/core/all'
import { dayKey } from '../src/campaign/director'
import { setImmediate as settle } from 'node:timers/promises'
test('game / first 20 campaign stages actually play through, each claim is stable and no modal blocks free progression', async () => {
  const f = fixture(),
    { game: g, tick, tap } = f
  await g.boot()
  tap('go')
  await g.opened
  const seen = new Set<string>()
  for (let n = 1; n <= 20; n++) {
    const l = campaign(n)
    assert.equal(g.page, 'play')
    assert.equal(g.level.stage, n)
    assert.equal(g.level.mode, l.mode)
    seen.add(g.level.mode)
    for (let i = 0; i < 150 * 30 && g.page === 'play'; i++) tick(1, true)
    assert.equal(g.page, 'won', n + ' ' + l.mode)
    assert.equal(g.save.campaignStage, n + 1)
    assert.ok(g.award.fish > 0)
    assert.equal(g.save.checkpoint, undefined)
    assert.equal(JSON.parse(f.encoded()).campaignClearedMax, n)
    if (n < 20) {
      tap('next')
      if (g.overlay === 'provinces') tap('back')
      await g.opened
    }
  }
  assert.equal(seen.size, 6)
  assert.equal(g.save.streak, 20)
  g.destroy()
})
test('game / menu, live HUD, help, each power slot, pause, exit, reload and free restart for each mode', async () => {
  for (const id of modes) {
    const f = fixture(),
      { game: g, tap, tick } = f
    await g.boot()
    tap('menu')
    tap('free:' + id)
    await g.opened
    tick(11)
    assert.equal(g.level.mode, id)
    tap('help')
    assert.equal(g.overlay, 'help')
    tap('back')
    assert.equal(g.overlay, '')
    for (const power of powers) {
      const n = g.save.powerUps[power]
      tap('power:' + power)
      tick(2)
      assert.ok(g.save.powerUps[power] <= n && g.save.powerUps[power] >= n - 1)
    }
    tick(14, true)
    tap('pause')
    assert.equal(g.overlay, 'pause')
    const p = g.mode!.progress
    tick(47)
    assert.equal(g.mode!.progress, p)
    tap('home')
    await g.opened
    const s = loadSave(f.encoded())
    assert.equal(s.checkpoint?.level.mode, id)
    assert.ok(Buffer.byteLength(f.encoded()) < 65536)
    tap('go')
    await g.opened
    assert.equal(g.overlay, 'pause')
    tap('resume')
    tap('pause')
    tap('retry')
    await g.opened
    assert.equal(g.mode!.status, 'playing')
    assert.equal(g.mode!.progress, 0)
    g.destroy()
  }
})
test('game / no double grant, stale run, free retry or early ad close grant', async () => {
  const f = fixture(),
    { game: g, tap, tick, save } = f
  await g.boot(makeLevel('gate', 2))
  g.down({ x: 360, y: 889 })
  for (let i = 0; i < 600 && g.page === 'play'; i++) tick()
  assert.equal(g.page, 'lost')
  tap('revive')
  assert.ok(g.adActive)
  tick(14)
  tap('cancelad')
  await settle()
  assert.equal(g.page, 'lost')
  assert.equal(save.adStats.rewardToday, 0)
  tap('revive')
  tick(46)
  await settle()
  assert.equal(g.page, 'play')
  assert.equal(save.adStats.rewardToday, 1)
  assert.equal(g.revived, true)
  for (let i = 0; i < 1800 && g.page === 'play'; i++) tick(1, true)
  assert.equal(g.page, 'won')
  await g.begin(campaign(1))
  for (let i = 0; i < 1050 && g.page === 'play'; i++) tick(1, true)
  assert.equal(g.page, 'won')
  const before = save.fishCoins
  tap('triple')
  g.activate('triple')
  tick(48)
  await settle()
  assert.equal(save.fishCoins, before + g.award.extra)
  g.activate('triple')
  tick(90)
  await settle()
  assert.equal(save.fishCoins, before + g.award.extra)
  assert.equal(save.adStats.rewardToday, 2)
  g.destroy()
})
test('game / crossing midnight, optional local ranking and city do not manufacture records', async () => {
  const f = fixture(),
    { game: g, tap, tick, save } = f
  await g.boot()
  tap('rank')
  tap('province:GD')
  tap('back')
  assert.equal(save.province, 'GD')
  assert.equal(Object.keys(save.contribution).length, 0)
  tap('signin')
  tap('gift')
  assert.equal(save.fishCoins, 300)
  tap('back')
  tap('city')
  tap('build')
  assert.equal(save.city.levels.kitchen, 2)
  f.advance(3600000)
  tap('offline')
  tap('collect:base')
  assert.equal(save.fishCoins, 130)
  tap('home')
  await g.opened
  tap('daily')
  tap('today')
  await g.opened
  const id = g.daily.mode
  assert.equal(g.level.mode, id)
  for (let i = 0; i < 5300 && g.page === 'play'; i++) tick(1, true)
  assert.equal(g.page, 'won')
  assert.equal(save.crowns, 15)
  assert.equal(save.contribution.GD, 15)
  assert.equal(save.daily.lastDate, dayKey(g.port.clock()))
  tap('next')
  await g.opened
  tap('daily')
  tap('today')
  await g.opened
  for (let i = 0; i < 5300 && String(g.page) === 'play'; i++) tick(1, true)
  assert.equal(save.crowns, 15)
  assert.equal(save.contribution.GD, 15)
  g.destroy()
})
test('game / late subpackage completion cannot replace a newer scene', async () => {
  const f = fixture(),
    g = f.game
  await g.boot()
  let release!: (v: any) => void
  f.port.enter = async (id) =>
    id === 'bus' ? new Promise((r) => (release = r)) : id === 'home' ? undefined : all[id]
  const bus = g.begin(makeLevel('bus', 3))
  await g.begin(makeLevel('rescue', 1))
  release(all.bus)
  await bus
  assert.equal(g.level.mode, 'rescue')
  assert.equal(g.page, 'play')
  g.destroy()
})
test('game / close mid-ad, no phantom fish or advancing the level from a sharing link', async () => {
  const f = fixture(),
    g = f.game
  await g.boot(campaign(6))
  assert.ok(g.practice)
  for (let i = 0; i < 900 && g.page === 'play'; i++) f.tick(1, true)
  assert.equal(g.page, 'won')
  assert.equal(f.save.campaignStage, 1)
  assert.equal(f.save.fishCoins, 0)
  await g.begin(makeLevel('gate', 1))
  g.save.powerUps.magnet = 0
  f.tap('power:magnet')
  assert.ok(g.adActive)
  g.destroy()
  await settle()
  assert.equal(f.save.adStats.rewardToday, 0)
})

test('review regression / an incoming link and daily challenge cannot erase a campaign checkpoint', async () => {
  const f = fixture(),
    g = f.game
  await g.boot(campaign(1))
  f.tick(72, true)
  g.activate('pause')
  g.activate('home')
  await g.opened
  const saved = f.encoded()
  const cp = JSON.parse(saved).checkpoint
  assert.ok(cp.elapsed > 0)
  g.entry({ mode: 'tower', level: '1' })
  await g.opened
  assert.deepEqual(JSON.parse(f.encoded()).checkpoint, cp)
  f.tick(39, true)
  g.activate('pause')
  g.activate('home')
  await g.opened
  assert.deepEqual(JSON.parse(f.encoded()).checkpoint, cp)
  g.activate('today')
  await g.opened
  f.tick(120, true)
  g.home()
  await g.opened
  assert.deepEqual(JSON.parse(f.encoded()).checkpoint, cp)
  g.activate('go')
  await g.opened
  assert.equal(g.overlay, 'pause')
  assert.equal(g.gameTime, cp.elapsed / 1000)
  g.destroy()
})
test('review regression / retry after interrupted subpackage load resumes supplied state', async () => {
  const f = fixture(),
    g = f.game
  await g.boot(campaign(1))
  f.tick(135, true)
  g.home()
  await g.opened
  const cp = g.save.checkpoint!
  assert.ok(cp)
  const enter = f.port.enter
  f.port.enter = async () => {
    throw Error('offline (fixture)')
  }
  g.activate('go')
  await g.opened
  assert.equal(g.overlay, 'loadError')
  f.port.enter = enter
  g.activate('reload')
  await g.opened
  assert.equal(g.overlay, 'pause')
  assert.equal(g.gameTime, cp.elapsed / 1000)
  assert.ok(g.mode!.progress > 0)
  assert.deepEqual(g.save.checkpoint, cp)
  g.destroy()
})
test('review regression / completing the prior puzzle across midnight never spends the new first-clear', async () => {
  const f = fixture(Date.parse('2026-12-15T23:59:58+08:00')),
    g = f.game
  const before = g.daily
  await g.boot(before)
  for (let i = 0; i < 4300 && g.page === 'play'; i++) f.tick(1, true)
  assert.equal(g.page, 'won')
  assert.equal(g.save.crowns, 0)
  assert.equal(g.save.daily.bestScore, 0)
  assert.equal(g.dailyDone, false)
  assert.notEqual(g.daily.seed, before.seed)
  await g.begin(g.daily)
  for (let i = 0; i < 4300 && String(g.page) === 'play'; i++) f.tick(1, true)
  assert.equal(g.page, 'won')
  assert.equal(g.save.crowns, 15)
  assert.equal(g.save.daily.lastDate, '20261216')
  assert.equal(g.dailyDone, true)
  g.destroy()
})

test('video-marked stock needs intentional tap, dragging out never starts a simulated ad', async () => {
  const f = fixture(),
    g = f.game
  await g.boot(makeLevel('gate', 1))
  f.save.powerUps.magnet = 0
  f.draw()
  g.down({ x: 225, y: 1163 })
  assert.equal(g.adActive, false)
  g.move({ x: 400, y: 910 })
  g.up({ x: 400, y: 910 })
  assert.equal(g.adActive, false)
  f.tap('power:magnet')
  assert.equal(g.adActive, true)
  f.tick(45)
  await settle()
  assert.equal(g.adActive, false)
  assert.equal(f.save.adStats.rewardToday, 1)
  assert.ok(Number(g.mode!.badge) >= 32)
  g.destroy()
})

test('configured but unavailable ads never convert a blocked fallback into free inventory', async () => {
  const f = fixture(),
    g = f.game
  const { RewardGateV2 } = await import('../src/core/ad-manager')
  const gate = new RewardGateV2({}, 'wx', 'configured')
  Object.assign(f.port, { ads: gate })
  await g.boot(makeLevel('gate', 1))
  f.save.powerUps.magnet = 0
  f.tap('power:magnet')
  assert.equal(g.adActive, false)
  assert.equal(Number(g.mode!.badge), 2)
  assert.equal(f.save.adStats.rewardToday, 0)
  g.destroy()
})

test('a shared campaign practice win returns to the owner’s in-progress campaign instead of resetting it', async () => {
  for (const stage of [2, 6]) {
    const f = fixture(),
      g = f.game
    await g.boot(campaign(1))
    f.tick(120, true)
    g.home()
    await g.opened
    const cp = JSON.parse(f.encoded()).checkpoint
    const level = campaign(stage)
    g.entry({ mode: level.mode, seed: level.seed, stage, channel: 'campaign' })
    await g.opened
    for (let i = 0; i < 1800 && g.page === 'play'; i++) f.tick(1, true)
    assert.equal(g.page, 'won')
    assert.equal(g.award.fish, 0)
    f.tap('next')
    await g.opened
    assert.equal(g.level.stage, 1)
    assert.equal(g.overlay, 'pause')
    assert.equal(g.gameTime, cp.elapsed / 1000)
    assert.deepEqual(JSON.parse(f.encoded()).checkpoint, cp)
    g.destroy()
  }
})
test('midnight cannot convert yesterday’s capped empty slot into a down-triggered video', async () => {
  const f = fixture(Date.parse('2026-12-15T23:59:59+08:00')),
    g = f.game
  await g.boot(makeLevel('gate', 1))
  g.save.adStats.rewardToday = 25
  g.save.powerUps.magnet = 0
  f.draw()
  const p = { x: 225, y: 1167 }
  assert.equal(g.zone(p)?.offer, 'wait')
  f.advance(2000)
  g.down(p)
  f.draw()
  g.up(p)
  assert.equal(g.adActive, false)
  assert.equal(g.zone(p)?.offer, 'video')
  g.down(p)
  assert.equal(g.adActive, false)
  g.up(p)
  assert.equal(g.adActive, true)
  g.destroy()
})
test('video that becomes ready during a press does not start without a new tap, including revival', async () => {
  const { RewardGateV2 } = await import('../src/core/ad-manager')
  for (const revival of [false, true]) {
    const f = fixture(),
      g = f.game
    let load = () => {},
      shown = 0
    const native = new RewardGateV2(
      {
        getSystemInfoSync: () => ({ SDKVersion: '3.10.4' }),
        createRewardedVideoAd: () => ({
          onLoad(cb: () => void) {
            load = cb
          },
          onError() {},
          onClose() {},
          show() {
            shown++
            return Promise.resolve()
          },
        }),
      },
      'wx',
      'test',
    )
    Object.assign(f.port, { host: 'wx', ads: native })
    await g.boot(makeLevel('gate', 2))
    g.save.powerUps.magnet = 0
    if (revival) {
      g.down({ x: 360, y: 800 })
      f.tick(300)
      assert.equal(g.page, 'lost')
    }
    f.draw()
    const p = revival ? { x: 196, y: 995 } : { x: 225, y: 1167 }
    assert.equal(g.zone(p)?.offer, 'wait')
    g.down(p)
    load()
    f.draw()
    g.up(p)
    assert.equal(shown, 0)
    assert.equal(g.adActive, false)
    g.down(p)
    assert.equal(shown, 0)
    g.up(p)
    assert.equal(shown, 1)
    g.destroy()
  }
})
test('a completed preview counts on its finish date, not the initial click date', async () => {
  const f = fixture(Date.parse('2026-12-15T23:59:59+08:00')),
    g = f.game
  await g.boot(makeLevel('gate', 1))
  g.save.powerUps.magnet = 0
  g.save.adStats.rewardToday = 11
  f.tap('power:magnet')
  f.tick(46)
  await settle()
  assert.equal(g.save.adStats.date, '20261216')
  assert.equal(g.save.adStats.rewardToday, 1)
  assert.notEqual(g.offer('revive'), 'free')
  g.destroy()
})

test('game / quality tier upgrade remounts harvest cleanly while preserving run state', async () => {
  const f = fixture(),
    g = f.game
  g.quality = 'low'
  await g.boot(makeLevel('harvest', 1))
  f.tick(45, true)
  const before = g.mode as unknown as { clock: number; cash: number; sparks: unknown[] }
  assert.equal(before.sparks.length, 48)
  const { clock, cash } = before
  g.save.options.quality = 'auto'
  g.activate('option:quality')
  assert.equal(g.quality, 'high')
  const after = g.mode as unknown as { clock: number; cash: number; sparks: unknown[] }
  assert.notEqual(after, before)
  assert.equal(after.sparks.length, 120)
  assert.equal(after.clock, clock)
  assert.equal(after.cash, cash)
  g.destroy()
})

test('game / legacy barracks checkpoints restore cleanly on stage 11 rescue and stage 36 tower, and fallbackQuality remounts rescue', async () => {
  // Stage 11 (rescue) with barracks=1 (legacy buff=0.01)
  {
    const level = campaign(11)
    const legacy = all.rescue.create({ ...mockCtx('rescue', level.index), level, buff: 0.01 })
    const cp = { level, state: legacy.save(), elapsed: 500, used: 0, revived: false }
    legacy.dispose?.()
    const f = fixture(),
      g = f.game
    f.save.campaignStage = 11
    f.save.campaignClearedMax = 10
    f.save.city.levels.barracks = 1
    f.save.checkpoint = cp
    await g.begin(level, cp)
    assert.equal(g.context?.restored, true)
    assert.equal(g.overlay, 'pause')
    assert.equal(g.save.checkpoint, cp)
    g.destroy()
  }
  // Stage 36 (tower) with barracks=7 (legacy buff=0.07)
  {
    const level = campaign(36)
    const legacy = all.tower.create({ ...mockCtx('tower', level.index), level, buff: 0.07 })
    for (let i = 0; i < 60 && legacy.status === 'playing'; i++) {
      legacy.pilot()
      legacy.update(1 / 30)
    }
    const cp = { level, state: legacy.save(), elapsed: 2000, used: 0, revived: false }
    legacy.dispose?.()
    const f = fixture(),
      g = f.game
    f.save.campaignStage = 36
    f.save.campaignClearedMax = 35
    f.save.city.levels.barracks = 7
    f.save.checkpoint = cp
    await g.begin(level, cp)
    assert.equal(g.context?.restored, true)
    assert.equal(g.overlay, 'pause')
    assert.equal(g.save.checkpoint, cp)
    g.destroy()
  }
  // fallbackQuality syncs manual option and remounts rescue down to low rock budget
  {
    const f = fixture(),
      g = f.game
    f.save.options.quality = 'high'
    g.quality = 'high'
    await g.boot(makeLevel('rescue', 1))
    const before = (g.mode!.save() as { field: { size: number } }).field.size
    assert.ok(before > 140)
    g.fallbackQuality('low')
    assert.equal(g.quality, 'low')
    assert.equal(g.options.quality, 'low')
    assert.equal(g.context?.quality, 'low')
    assert.equal((g.mode!.save() as { field: { size: number } }).field.size, 140)
    g.destroy()
  }
})
