import assert from 'node:assert/strict'
import test from 'node:test'
import { campaign } from '../src/campaign/director'
import { mockCtx } from '../src/core/config'
import type { Mode, ModeId, Power } from '../src/core/types'
import { Bus, verify as verifyLot } from '../src/modes/bus'
import { Game as Screw, verify as verifyHouse } from '../src/modes/screw'
import { create as createHarvest } from '../src/modes/harvest'
import { Valley } from '../src/modes/harvest/sim'
import { Rescue } from '../src/modes/rescue'
import { Tower } from '../src/modes/tower'
import { canEat } from '../src/modes/tower/levels'

function harvest(ctx: ReturnType<typeof mockCtx>) {
  const s = createHarvest(ctx)
  assert.ok(s instanceof Valley)
  return s
}
function story(stage: number) {
  const level = campaign(stage)
  return { ...mockCtx(level.mode, level.index), level }
}

function advice(g: Mode, slot: Power | null) {
  const before = g.save(),
    a = g.suggestPowerUp()
  assert.equal(a?.slot ?? null, slot)
  assert.deepEqual(g.suggestPowerUp(), a)
  assert.deepEqual(g.save(), before)
  if (!a) return
  assert.ok(g.canUse?.(a.slot), 'recommended power must work')
  assert.ok(a.badge && a.badge.length <= 7)
}
function miss(g: Mode, left: number) {
  const m = g.nearMissMeta()
  assert.equal(m.left, left)
  assert.ok(Number.isSafeInteger(m.left) && m.left >= 0)
  assert.ok(m.reason.length > 0 && m.reason.length <= 8)
  if (m.pct != null) assert.ok(Number.isInteger(m.pct) && m.pct >= 0 && m.pct <= 100)
  if (g.status !== 'playing') advice(g, null)
  return m
}
function run(g: Mode, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60) && g.status === 'playing'; i++) {
    g.pilot()
    g.update(1 / 60)
  }
}

test('advice • story L8 and L17 step up from the earlier spikes and are fully solvable', () => {
  const house = new Screw(story(8)),
    lot = new Bus(story(17))
  assert.ok(house.g.pins.length >= 57 && house.g.pins.length > new Screw(story(4)).g.pins.length)
  assert.ok(lot.rides.length >= 36 && lot.rides.length > new Bus(story(9)).rides.length)
  assert.ok(lot.rides.some((r) => r.car.mystery))
  assert.ok(verifyHouse(house.ctx.level).ok && verifyLot(lot.ctx.level).ok)
  for (const game of [house, lot]) {
    advice(game, null)
    run(game, 90)
    assert.equal(game.status, 'won')
    miss(game, 0)
  }
})

test('advice • the fourth unmatched pin requests a socket, fifth loss counts only undetached screws', () => {
  const ctx = mockCtx('screw', 2),
    base = new Screw(ctx),
    route = base.g.route
  const actions = [...route.slice(0, 45), route[49]]
  const resume = () => new Screw({ ...ctx, saved: { ...base.save(), actions: [...actions] } })
  const game = resume()
  assert.equal(game.state.buffer.filter((id) => id < 0).length, 1)
  advice(game, 'break')
  assert.ok(game.use('break'))
  advice(game, null)
  actions.push(route[45])
  const full = resume()
  full.update(0.31)
  assert.equal(full.status, 'lost')
  miss(full, full.g.pins.length - 47)
  assert.ok(full.revive())
  advice(full, null)
})

test('advice • a blocked tap asks for the tow, one free bay asks for a bay, full lot offers a useful reorder', () => {
  const game = new Bus(mockCtx('bus', 2))
  const blocked = game.rides.find((r) => game.visible(r) && game.blocker(r))!
  game.down(blocked.pad)
  advice(game, 'smash')
  for (let i = 0; i < 5; i++) {
    const ride = game.rides.find((r) => r.car.color !== game.head && game.available(r))
    assert.ok(ride)
    game.down(ride.pad)
    if (i === 3) advice(game, 'break')
  }
  game.update(0.5)
  advice(game, 'magnet')
  game.update(1)
  assert.equal(game.status, 'lost')
  assert.equal(miss(game, game.rides.length - 5).pct, Math.floor(500 / game.rides.length))
  assert.ok(game.revive())
  advice(game, null)
})

test('advice • rescue uses the real stone target, keeps time advice past 99%, and never recommends an active freeze', () => {
  const game = new Rescue(mockCtx('rescue', 1))
  advice(game, null)
  game.running = true
  game.timer = game.duration * 0.46
  advice(game, null)
  game.timer = game.duration * 0.44
  advice(game, 'magnet')
  assert.ok(game.use('magnet'))
  advice(game, null)
  game.frost = 0
  // Place the test field one actual stone from its drain target. The
  // bonus for cleared tiles is not part of the result's stone counter.
  game.field.reserve = 0
  game.field.live = game.field.total - game.field.target + 1
  game.timer = 0.001
  assert.ok(game.progress > 0.99)
  advice(game, 'magnet')
  game.update(0.03)
  game.update(0.8)
  assert.equal(game.status, 'lost')
  const m = miss(game, 1)
  assert.equal(m.pct, Math.floor((100 * (game.field.target - 1)) / game.field.target))
  assert.equal(m.reason, game.ctx.copy.fail[game.cfg.hazard])
  assert.equal(m.template, game.ctx.copy.fail.pending)
})

test('advice • tower inspects a reachable guard, enables undo during a failed leap, reports its exact strength deficit', () => {
  let found = false
  for (let i = 1; i <= 20 && !found; i++) {
    const tower = new Tower(mockCtx('tower', i))
    for (let j = 0; j < 1000 && tower.ready; j++) {
      const foe = tower.map.rooms.find(
        (r) => tower.live(r) && !canEat(tower.score, r) && r.value <= tower.score * 2,
      )
      if (foe) {
        const point = tower.pointFor(foe),
          deficit = foe.value - tower.score
        tower.down(tower.pointFor(tower.map.rooms[tower.state.at]))
        tower.move(point)
        assert.equal(tower.riskyHover, true)
        advice(tower, 'magnet')
        tower.up(point)
        advice(tower, 'smash')
        tower.update(1)
        assert.equal(tower.status, 'lost')
        miss(tower, deficit)
        assert.ok(tower.revive())
        found = true
        break
      }
      tower.pilot()
      tower.update(1 / 30)
    }
  }
  assert.ok(found)
})

test('advice • the L5 trial is tied to construction and survives checkpointing without refilling', () => {
  const ctx = story(5),
    g = harvest(ctx)
  assert.equal(g.trialRemaining, 0)
  assert.equal(g.trialOffer, false)
  for (let i = 0; i < 60 * 25 && g.axes !== 4; i++) run(g, 1 / 60)
  assert.equal(g.axes, 4)
  assert.equal(g.trialRemaining, 15)
  assert.equal(g.axeCount, 12)
  run(g, 6)
  const resumed = harvest({ ...ctx, saved: g.save() })
  assert.equal(resumed.trialRemaining, g.trialRemaining)
  assert.ok(resumed.trialRemaining > 8.9 && resumed.trialRemaining < 9.1)
  run(resumed, 9)
  assert.equal(resumed.trialRemaining, 0)
  assert.equal(resumed.trialOffer, true)
  advice(resumed, 'break')
  const expired = harvest({ ...ctx, saved: resumed.save() })
  assert.equal(expired.trialOffer, true)
  assert.ok(expired.use('break'))
  assert.equal(expired.axePower, 30)
  assert.equal(expired.trialOffer, false)
  assert.equal(expired.trialRemaining, 0)
  assert.equal(harvest({ ...ctx, saved: expired.save() }).trialOffer, false)
  const other = harvest(story(10))
  run(other, 15)
  assert.equal(other.trialRemaining, 0)
  assert.equal(other.trialOffer, false)
})

test('advice • harvest distinguishes an unfinished camp from an actual boss and retains advice at a sliver of health', () => {
  const g = harvest(story(5))
  g.down({ x: 250, y: 780 })
  g.deadline = 0.02
  g.update(1 / 30)
  g.update(1.2)
  assert.equal(g.status, 'lost')
  const m = miss(g, g.plan.pads.length - g.finished)
  assert.equal(m.template, g.ctx.copy.fail.building)
  const fight = harvest(story(10))
  for (let i = 0; i < 60 * 115 && !fight.boss; i++) run(fight, 1 / 60)
  assert.ok(fight.boss)
  fight.boss.health = 1
  fight.deadline = fight.clock + 2
  assert.ok(fight.progress > 0.99)
  advice(fight, 'break')
  assert.equal(miss(fight, 1).template, undefined)
})

test('advice • actual player actions emit chain counts independently from audio pitch', () => {
  const makers: Partial<Record<ModeId, (ctx: ReturnType<typeof mockCtx>) => Mode>> = {
    bus: (ctx) => new Bus(ctx),
    screw: (ctx) => new Screw(ctx),
    tower: (ctx) => new Tower(ctx),
    rescue: (ctx) => new Rescue(ctx),
    harvest,
  }
  for (const [id, make] of Object.entries(makers)) {
    const ctx = mockCtx(id as ModeId, 1)
    const counts: number[] = []
    ctx.fx.combo = (n) => counts.push(n)
    run(make!(ctx), 35)
    assert.ok(counts.length > 0 && counts.every((n) => Number.isInteger(n) && n > 0), id)
    if (id !== 'rescue')
      assert.ok(
        counts.some((n) => n > 1),
        id,
      )
  }
})
