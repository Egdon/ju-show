import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as after } from 'node:timers/promises'
import { fixture } from './fixture'
import { campaign, dayKey } from '../src/campaign/director'
import { InterstitialGate, RewardGateV2 } from '../src/core/ad-manager'
import { boosts, owe } from '../src/meta/cat-city'
import { fresh, loadSave, serialize } from '../src/core/save'
import { makeLevel, mockCtx } from '../src/core/config'
import { create } from '../src/modes/gate'
import { dict } from '../src/core/copy'

test('economy / twelfth completed ad increases payout, never bypasses consent; 25 closes the offer', async () => {
  const { game: g, tap, tick, save, draw } = fixture()
  await g.boot(makeLevel('gate', 2))
  try {
    save.powerUps.break = 0
    save.adStats.rewardToday = 12
    draw()
    assert.equal(g.offer('power:break'), 'video')
    g.activate('power:break')
    assert.equal(g.adActive, false)
    assert.equal((g.mode as any).rapid, 0)
    save.adStats.rewardToday = 24
    tap('power:break')
    assert.equal(g.adActive, true)
    tick(48)
    await after()
    assert.equal(save.adStats.rewardToday, 25)
    save.powerUps.magnet = 0
    assert.equal(g.offer('power:magnet'), 'wait')
    assert.equal(g.offer('revive'), 'wait')
    tap('power:magnet')
    assert.ok(!g.adActive)
    assert.equal(save.adStats.rewardToday, 25)
  } finally {
    g.destroy()
  }
})
test('release / unconfigured dev unit offers explicitly cancellable simulation, not free native grants', async () => {
  for (const host of ['wx', 'tt'] as const) {
    const gate = new RewardGateV2({}, host)
    assert.ok(gate.demo)
    const call = gate.play('revive')
    assert.ok(gate.simulated)
    gate.tick(1.4)
    gate.cancel()
    assert.equal(await call, 'skipped')
    const paid = gate.play('offline')
    gate.tick(1.51)
    assert.equal(await paid, 'earned')
    gate.dispose()
  }
})
test('economy / a fresh player returns tomorrow to a real, immutable offline quote', async () => {
  const { game: g, save, base, advance, tap, tick } = fixture()
  try {
    assert.equal(owe(save, base), 0)
    advance(86400000)
    await g.boot()
    assert.equal(g.overlay, 'offline')
    const n = g.offlineQuote
    assert.equal(n, 320)
    tap('collect:triple')
    tick(48)
    await after()
    assert.equal(save.fishCoins, 3 * n)
    assert.equal(g.overlay, '')
    assert.equal(save.adStats.date, dayKey(base + 86400000))
    assert.equal(owe(loadSave(serialize(save), undefined, base + 86400000), base + 86400000), 0)
  } finally {
    g.destroy()
  }
})
test('city / real runner reads starting ranks, columns, armour, vitality, healing and energy independently', () => {
  const save = fresh()
  for (const k of Object.keys(save.city.levels) as (keyof typeof save.city.levels)[]) save.city.levels[k] = 10
  const c = mockCtx('gate', 3),
    b = boosts(save)
  const run = create({ ...c, boosts: b })
  assert.equal(run.cats, 8)
  assert.equal(run.captain.stats.maxHp, 150)
  assert.equal(run.captain.stats.damage, 1.6)
  assert.equal(run.captain.columns, 2)
  assert.equal(run.charge, 0.4)
  assert.equal(run.captain.armor, 3)
  run.cats = 145
  assert.equal(run.rank, 7)
  run.captain.take(9, 'swarm')
  assert.equal(run.captain.armor, 2)
  assert.equal(run.captain.hp, 150)
  run.captain.hp = 45
  run.captain.repair()
  assert.equal(run.captain.hp, 95)
  run.captain.launch(10)
  assert.equal(run.ultCooldown, 7)
  const state = run.save()
  const reloaded = create({ ...c, boosts: b, saved: state })
  assert.equal(reloaded.captain.armor, 2)
  assert.equal(reloaded.captain.hp, 95)
  const match = create({ ...c, boosts: b, level: { ...c.level, channel: 'daily' } })
  assert.equal(match.captain.armor, 0)
  assert.equal(match.captain.hp, 100)
  assert.equal(match.captain.columns, 0)
  assert.equal(match.cats, 3)
})
test('commercial transition / next checks the interstitial once and waits for dismissal, x3 suppresses it', async () => {
  for (const paid of [false, true]) {
    const { game: g, port, base, tap, tick, advance, save } = fixture()
    let shows = 0,
      closed: (() => void) | undefined
    const ad = {
      onClose(fn: () => void) {
        closed = fn
      },
      offClose() {
        closed = undefined
      },
      show() {
        shows++
        return Promise.resolve()
      },
    }
    ;(port as { interstitial: InterstitialGate }).interstitial = new InterstitialGate(
      { createInterstitialAd: () => ad },
      'fixture',
      base,
    )
    try {
      save.campaignStage = 4
      save.campaignClearedMax = 3
      await g.boot(campaign(4))
      for (let f = 0; f < 3900 && g.page === 'play'; f++) tick(1, true)
      assert.equal(g.page, 'won')
      advance(240000)
      if (paid) {
        tap('triple')
        tick(46)
        await after()
        assert.ok(g.triple)
        advance(122000)
      }
      tap('next')
      if (!paid) {
        assert.equal(g.page, 'won')
        assert.equal(shows, 1)
        tap('next')
        assert.equal(shows, 1)
        closed?.()
      }
      await g.opened
      assert.equal(g.level.stage, 5)
      assert.equal(g.page, 'play')
      assert.equal(shows, paid ? 0 : 1)
      assert.equal(save.adStats.interstitialToday, shows)
      assert.equal(port.telemetry.recent.filter((e) => e.id === 'interstitial_try').length, shows)
    } finally {
      g.destroy()
    }
  }
})
test('sharing / a loss uses the authored near-miss line and never a made-up provincial rank', async () => {
  const { game: g } = fixture()
  await g.boot(makeLevel('gate', 2))
  g.page = 'lost'
  const title = g.quickLink.title
  assert.ok(
    dict.shareCards.nearMissChallenge.some(
      (template) => title === template.replace('{stage}', '2').replace('{modeName}', dict.modes.gate.name),
    ),
  )
  assert.doesNotMatch(title, /\{\w+\}/)
  g.destroy()
})
