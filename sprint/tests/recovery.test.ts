import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settle } from 'node:timers/promises'
import { InterstitialGate } from '../src/core/ad-manager'
import { dict } from '../src/core/copy'
import { campaign } from '../src/campaign/director'
import { fresh, loadSave, restartsBoard } from '../src/core/save'
import { modes } from '../src/core/types'
import { fixture } from './fixture'

const base = Date.parse('2026-12-15T11:12:00+08:00')
test('round trip / actual 2.1 saves keep compatible play, flag a new board and no stale inventory or revival state', async () => {
  const { all: legacy } = await import(new URL('../legacy-v2.1/src/core/all.ts', import.meta.url).href)
  const { makeLevel: free, mockCtx } = await import(
    new URL('../legacy-v2.1/src/core/config.ts', import.meta.url).href
  )
  for (const id of modes) {
    const old = legacy[id].create(mockCtx(id, 1))
    for (let j = 0; j < 65; j++) {
      old.pilot()
      old.update(1 / 30)
    }
    const parsed = {
      ...fresh(base),
      checkpoint: { level: free(id, 1), state: old.save(), elapsed: 2167, used: 0, revived: false },
    }
    const changed = ['gate', 'rescue', 'screw'].includes(id)
    if (changed) Object.assign(parsed.checkpoint, { elapsed: 12009, used: 2, revived: true })
    Object.assign(parsed, {
      fishCoins: 222,
      crowns: 72,
      skins: { unlocked: [0, 2, 7], equipped: 2 },
      powerUps: { break: 0, magnet: 3, smash: 0 },
    })
    const f = fixture(base),
      g = f.game
    Object.assign(f.save, loadSave(parsed, undefined, base))
    assert.ok(f.save.checkpoint)
    assert.equal(restartsBoard(f.save.checkpoint), changed)
    await g.boot()
    f.tap('go')
    await g.opened
    assert.equal(g.page, 'play')
    assert.equal(g.level.mode, id)
    assert.equal(g.level.index, 1)
    assert.equal(f.save.fishCoins, 222)
    assert.equal(f.save.crowns, 72)
    assert.equal(g.skin, 2)
    assert.deepEqual(f.save.powerUps, parsed.powerUps)
    if (changed) {
      assert.equal(g.revived, false)
      assert.equal(g['used'], 0)
      assert.equal(g.gameTime, 0)
      assert.equal(g.overlay, '')
      assert.equal(g.toast, dict.system.boardChanged)
      assert.ok(!f.save.checkpoint)
      if (id === 'gate') {
        f.tick(45)
        assert.ok(g.mode!.progress > 0)
        assert.equal(JSON.parse(f.encoded()).checkpoint?.state !== undefined, true)
      }
    } else {
      assert.equal(g.overlay, 'pause', id)
      assert.ok(g.context?.restored, id)
      assert.equal(g.gameTime, parsed.checkpoint.elapsed / 1000)
      assert.ok(g.mode!.progress >= old.progress - 0.04)
    }
    g.destroy()
    old.dispose?.()
  }
})
test('round trip / every current gameplay mode explicitly accepts valid checkpoints and rejects stale metadata for invalid state', async () => {
  for (const id of modes) {
    const f = fixture(),
      g = f.game
    await g.boot()
    f.tap('menu')
    f.tap('free:' + id)
    await g.opened
    f.tick(53, true)
    g.checkpoint()
    const cp = JSON.parse(f.encoded()).checkpoint
    assert.ok(cp?.state, id)
    await g.begin(cp.level, cp)
    assert.ok(g.context?.restored, id)
    assert.equal(g.overlay, 'pause')
    const bad = { ...cp, state: { v: 3, format: 22, seed: -80 }, elapsed: 5203, revived: true, used: 77 }
    f.save.checkpoint = bad
    await g.begin(cp.level, bad)
    assert.equal(g.overlay, '')
    assert.equal(g.gameTime, 0)
    assert.equal(g['used'], 0)
    assert.equal(g.revived, false)
    assert.equal(g.toast, dict.system.boardChanged)
    assert.equal(f.save.checkpoint, undefined)
    g.destroy()
  }
})

test('interstitial / pending show, missing close, errors, dismissal, disposal and late callbacks settle exactly once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const event of ['error', 'close', 'dispose', 'pending', 'shown-no-close', 'throw']) {
    let close = () => {},
      error = () => {},
      removed = 0
    const api = {
      createInterstitialAd: () => ({
        show() {
          if (event === 'throw') throw Error('no fill')
          if (event === 'shown-no-close') return Promise.resolve()
          return new Promise(() => {})
        },
        onClose(cb: () => void) {
          close = cb
        },
        onError(cb: () => void) {
          error = cb
        },
        offClose() {
          removed++
        },
        offError() {
          removed++
        },
      }),
    }
    const ig = new InterstitialGate(api, 'unit', base - 1e6),
      s = fresh(base)
    const pending = ig.tryShow(s, 9, base)
    await settle()
    if (event === 'error') {
      error()
      close()
    }
    if (event === 'close') close()
    if (event === 'dispose') ig.dispose()
    if (event === 'pending') t.mock.timers.tick(8001)
    if (event === 'shown-no-close') t.mock.timers.tick(90001)
    assert.equal(await pending, event === 'close' ? 'shown' : 'err')
    const before = JSON.stringify(s.adStats)
    close()
    error()
    assert.equal(removed, 2)
    assert.equal(JSON.stringify(s.adStats), before)
    assert.equal(s.adStats.interstitialToday, Number(event === 'close'))
    assert.equal(ig.eligible(s, 9, base + 1e6), true)
    ig.dispose()
  }
})
test('interstitial / an error before show settles cannot leave the win page locked', async () => {
  const f = fixture(),
    g = f.game
  let error = () => {}
  Object.assign(f.port, {
    interstitial: new InterstitialGate(
      {
        createInterstitialAd: () => ({
          show: () => new Promise(() => {}),
          onError: (cb: () => void) => (error = cb),
          onClose() {},
        }),
      },
      'fixture',
      f.base,
    ),
  })
  f.save.campaignStage = 4
  f.save.campaignClearedMax = 3
  await g.boot(campaign(4))
  for (let i = 0; i < 3000 && g.page === 'play'; i++) f.tick(1, true)
  assert.equal(g.page, 'won')
  f.advance(240000)
  f.tap('next')
  error()
  await g.opened
  assert.equal(g.level.stage, 5)
  assert.equal(g.page, 'play')
  assert.equal(f.save.adStats.interstitialToday, 0)
  f.tap('pause')
  assert.equal(g.overlay, 'pause')
  g.destroy()
})
