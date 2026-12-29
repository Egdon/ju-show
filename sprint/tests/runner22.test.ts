import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settle } from 'node:timers/promises'
import { create, type Stampede } from '../src/modes/gate'
import { makeLevel, mockCtx } from '../src/core/config'
import { campaign } from '../src/campaign/director'
import { LaneSpring } from '../src/core/spring'
import { station, helmetCount } from '../src/modes/gate/formation'
import { coreLane, laneAt, wallThresholds } from '../src/modes/gate/level'
import { Loadout } from '../src/modes/gate/loadout'
import { fixture } from './fixture'

function until(g: Stampede, test: () => boolean, hz = 60, drive = true) {
  for (let i = 0; i < 48 * hz && g.status === 'playing' && !test(); i++) {
    if (drive) g.pilot()
    g.update(1 / hz)
  }
  assert.ok(test(), 'run stopped at ' + g.time + ' in ' + g.phase)
}
test('runner / analytic steering stays monotone at multiple rates and releases the edge on the first reverse pixel', () => {
  for (const hz of [20, 30, 60, 120, 144]) {
    const s = new LaneSpring()
    for (const target of [1, -0.22, 0.91, -1, 0, 0.03]) {
      for (let i = 0; i < Math.ceil(hz * 0.16); i++) {
        const before = s.x,
          now = s.step(target, 1 / hz)
        assert.ok((target - now) * (target - before) >= 0)
        assert.ok(Math.abs(target - now) <= Math.abs(target - before))
      }
      assert.ok(Math.abs(s.x - target) < 0.013)
    }
  }
  const g = create(mockCtx('gate', 3))
  g.down({ x: 150, y: 790 })
  g.move({ x: 250, y: 790 })
  assert.equal(g.target, 132 / 178)
  g.move({ x: 690, y: 790 })
  const x = g.target
  g.move({ x: 689, y: 790 })
  assert.ok(Math.abs(x - g.target - 1.32 / 178) < 1e-9)
  g.cancel()
  g.down({ x: 110, y: 903 })
  g.up({ x: 110, y: 903 })
  assert.equal(g.target, -1)
  const moving = g.track.rows.find((a) => a.kind === 'gate' && a.slide > 0)!
  g.time = moving.at - 0.47
  g.targetPoint = (a) => (a === moving ? { x: 450, y: 384 } : { x: 0, y: 0 })
  g.down({ x: 450, y: 384 })
  g.up({ x: 450, y: 384 })
  assert.equal(g.target, Math.min(1.08, laneAt(moving, moving.at)))
  const target = g.target
  g.down({ x: 173, y: 757 })
  for (let i = 0; i < 15; i++) g.update(1 / 60)
  g.up({ x: 173, y: 757 })
  assert.equal(g.target, target)
})
test('runner / max formation leaves the lead notch and keeps 6, 8 and 9 distinct positions inside the bridge', () => {
  for (const mid of [-2.37, -1.65, 0, 1.65, 2.37]) {
    const points = Array.from({ length: 23 }, (_, i) => station(i, 23, mid))
    assert.ok(points.every((p) => Math.abs(p.x) < 3.04 && p.z > 0.83))
    assert.deepEqual(
      [0, 1, 2].map((row) => points.filter((p) => p.row === row).length),
      [6, 8, 9],
    )
    for (const a of points)
      for (const b of points) if (a !== b && a.row === b.row) assert.ok(Math.abs(a.x - b.x) > 0.32)
  }
  const g = create(mockCtx('gate', 1))
  g.cats = 24
  assert.equal(g.rank, 0)
  g.cats++
  assert.ok(helmetCount(g.rank) > 0)
  g.cats = 999
  assert.equal(helmetCount(g.rank), 23)
})
test('runner / six doors in endless, three in campaign, damage after travel, and holding steady adds independent relief', () => {
  const m = create(mockCtx('gate', 1)),
    story = create({ ...mockCtx('gate', 1), level: campaign(1) })
  const kinds = (g: Stampede) => new Set(g.track.rows.filter((a) => a.kind === 'gate').map((a) => a.door))
  assert.equal(kinds(m).size, 6)
  assert.deepEqual([...kinds(story)].sort(), ['cats', 'energy', 'primary'])
  const target = m.track.rows.find((a) => a.kind === 'gate' && a.max > 0)!
  until(m, () => m.shots.some((s) => s.target === target.id))
  assert.equal(target.hp, target.max)
  assert.ok(m.shots.some((s) => s.flight > 0 && s.amount > 0))
  until(m, () => target.hp < target.max)
  assert.ok(!target.done)
  until(m, () => target.hp === 0)
  assert.ok(!target.done && target.hit < m.clock + 0.001)
  const fire = (cats: number) => {
    const r = create(mockCtx('gate', 1))
    r.time = 2.5
    r.cats = cats
    r.steer.reset(1)
    r.drive(1)
    r.update(0.01)
    return r.shots[0].amount
  }
  assert.ok(fire(76) > fire(8))
  const slow = create(mockCtx('gate', 1))
  slow.time = 2.35
  slow.next = 4
  slow.steer.reset(1)
  slow.drive(1)
  const seal = slow.track.rows.find((a) => a.kind === 'gate' && a.max > 0)!
  for (let i = 0; i < 53; i++) slow.update(1 / 60)
  assert.ok(seal.hp < seal.max && seal.hp > 0 && slow.totalShot === 0)
})
test('runner / real enemies can be destroyed completely, right up to contact, and the red barrier only yields to rain', () => {
  for (const n of [1, 2]) {
    const g = create(mockCtx('gate', n))
    const swarm = g.track.rows.find((a) => a.kind === 'crowd')!
    const barricade = g.track.rows.find((a) => a.kind === 'barrier')!
    g.time = swarm.at - 0.68
    for (const a of g.track.rows) if (a.at < g.time) a.done = true
    g.cats = 148
    swarm.hp = 1
    g.drive(0)
    until(g, () => swarm.done, 60, false)
    assert.equal(swarm.hp, 0)
    assert.ok(g.time < swarm.at)
    g.time = barricade.at - 0.21
    g.update(0.01)
    assert.equal(barricade.done, false)
    g.balls.push({ start: g.clock, origin: 0, lane: 0, life: 0.55, z: -8 })
    g.use('smash')
    assert.equal(g.balls.length, 0)
    assert.ok(barricade.done)
  }
})
test('runner / elemental combinations require separate slots, and extra volleys never replace the primary', () => {
  for (let i = 0; i < 3; i++) {
    const kit = new Loadout()
    kit.primaryDrop(i === 0 ? 3 : i)
    assert.equal(kit.resonance, -1)
    kit.auxiliary = i
    assert.equal(kit.resonance, i)
    const old = kit.primary
    kit.primaryDrop(((i + 1) % 3) + 1)
    assert.equal(kit.primary, old)
    assert.ok(kit.frequency >= 5 && kit.frequency <= 8)
    const g = create(mockCtx('gate', 1))
    g.arsenal.restore(kit.save())
    g.drive(0)
    until(g, () => g.shots.some((s) => s.linked), 60, false)
    assert.ok(g.totalShot > g.volley && g.shots.some((s) => s.tier === kit.linked && s.linked))
  }
})
test('runner / wounded supply and layered armor, ordinary loss and direct warning damage', () => {
  const g = create(mockCtx('gate', 1))
  g.captain.armor = 1
  assert.equal(g.captain.take(15, 'swarm'), 0)
  assert.equal(g.captain.take(15, 'swarm'), 15)
  assert.equal(g.captain.hp, 98)
  assert.equal(g.captain.take(32, 'boss'), 0)
  assert.equal(g.captain.hp, 66)
  until(g, () => g.track.rows.find((a) => a.kind === 'box')!.done)
  assert.equal(g.captain.hp, 86)
  assert.equal(g.weapon, 0)
})
test('runner / 28 ms seals and chests, 55 ms core beats, exact half transition, one accounting per paid wall', () => {
  const ctx = mockCtx('gate', 1)
  const pauses: number[] = []
  ctx.fx.hit = (_x, _y, t, _c, pause) => {
    if (t > 1) pauses.push(pause ?? -1)
  }
  ctx.fx.freeze = (sec) => pauses.push(sec)
  const g = create(ctx)
  until(g, () => g.time > 0.96)
  assert.deepEqual(pauses, [0])
  until(g, () => g.enraged)
  assert.equal(g.hp, g.track.boss.max / 2)
  assert.ok(g.stun > 0)
  assert.equal(pauses.filter((ms) => ms === 0.055).length, 2)
  assert.equal(pauses.filter((ms) => ms === 0.028).length, 4)
  until(g, () => g.phase === 'bonus')
  assert.equal(g.hp, 0)
  const start = g.cats
  until(g, () => !!g.draft)
  assert.equal(g.mult, 10)
  assert.equal(g.cats, start - wallThresholds.reduce((s, x) => s + x, 0))
  assert.equal(pauses.filter((ms) => ms === 0.028).length, 8)
  const limited = create(mockCtx('gate', 1))
  until(limited, () => limited.phase === 'bonus')
  limited.cats = 43
  until(limited, () => !!limited.draft)
  assert.equal(limited.mult, 3)
  assert.equal(limited.cats, 43 - wallThresholds[0] - wallThresholds[1])
})
test('runner / active cores absorb a quarter per rain, a late step gives 170 ms at .64 plus real counter damage', () => {
  const g = create(mockCtx('gate', 1))
  until(g, () => g.warning)
  const copy = create({ ...mockCtx('gate', 1), saved: g.save() })
  assert.ok(copy.charge === 1)
  copy.use('smash')
  assert.equal(copy.warning, false)
  assert.equal(copy.charge, 0)
  assert.deepEqual(copy.cores, [copy.track.coreHP * 0.75, copy.track.coreHP * 0.75])
  until(g, () => g.slow > 0)
  assert.equal(g.slow, 0.17)
  const start = g.time
  g.update(0.01)
  assert.ok(Math.abs(g.time - start - 0.0064) < 1e-8)
  until(g, () => g.casts > 0)
  assert.ok(g.lastCounter > g.lastEscape)
  assert.equal(g.captain.hp, 100)
  assert.ok(Math.min(...g.cores) <= g.track.coreHP * 0.82)
  assert.equal(Math.abs(g.counterLane), coreLane)
})
test('runner / bottom center steers, full charge precedes inventory, and no video is inferred from a stale offer', async () => {
  const f = fixture(),
    g = f.game
  await g.boot(makeLevel('gate', 1))
  f.draw()
  const run = g.mode as Stampede
  assert.equal(g.zone({ x: 360, y: 1182 }), undefined)
  g.down({ x: 360, y: 1200 })
  g.move({ x: 426, y: 1200 })
  g.up({ x: 426, y: 1200 })
  assert.ok(run.target > 0.4)
  run.captain.feed(1)
  assert.equal(g.offer('power:smash'), 'charged')
  f.tap('power:smash')
  assert.equal(g.save.powerUps.smash, 1)
  assert.equal(run.charge, 0)
  assert.equal(g.adActive, false)
  await g.begin(makeLevel('gate', 2))
  g.save.powerUps.smash = 0
  f.draw()
  const p = { x: 608, y: 1152 }
  g.down(p)
  const next = g.mode as Stampede
  next.captain.feed(1)
  f.draw()
  g.up(p)
  assert.equal(g.adActive, false)
  assert.equal(next.charge, 1)
  assert.equal(g.save.adStats.rewardToday, 0)
  next.captain.charge = 0.15
  f.tap('power:smash')
  assert.equal(g.adActive, true)
  f.tick(47)
  await settle()
  assert.equal(next.charge, 0)
  assert.equal(g.save.adStats.rewardToday, 1)
  assert.equal(g.save.powerUps.smash, 0)
  g.destroy()
})
test('runner / draft freeze, interrupted and earned ads, refresh, three awards, resume and another real wave', async () => {
  const f = fixture(),
    g = f.game
  await g.boot(makeLevel('gate', 1))
  const run = g.mode as Stampede
  for (let j = 0; j < 1660 && !run.draft; j++) f.tick(1, true)
  assert.equal(run.draft?.cards.length, 3)
  const time = g.gameTime
  f.tick(160)
  assert.equal(g.gameTime, time)
  const id = () => run.deck.cards.map((c) => c.id)
  const original = id()
  f.draw()
  assert.equal(
    g.hotspots.some((h) => h.id.startsWith('power:')),
    false,
  )
  g.activate('draft:all')
  assert.equal(g.adActive, false)
  f.tap('draft:all')
  f.tick(12)
  f.tap('cancelad')
  await settle()
  assert.deepEqual(id(), original)
  assert.equal(g.save.adStats.rewardToday, 0)
  f.tap('draft:reroll')
  f.tick(46)
  await settle()
  assert.ok(id().every((v) => !original.includes(v)))
  const snapshot = JSON.parse(f.encoded()).checkpoint.state
  assert.ok(JSON.stringify(snapshot).length < 49152)
  const reloaded = create({ ...mockCtx('gate', 1), saved: snapshot })
  assert.deepEqual(reloaded.deck.cards, run.deck.cards)
  assert.ok(reloaded.choose(1))
  assert.equal(reloaded.wave, 2)
  assert.ok(!reloaded.choose(1))
  f.tap('draft:all')
  f.tick(47)
  await settle()
  assert.equal(run.wave, 2)
  assert.equal(
    run.deck.counts.reduce((a, b) => a + b),
    3,
  )
  assert.equal(run.deck.links.length, 3)
  assert.equal(g.save.adStats.rewardToday, 2)
  assert.equal(run.draft, undefined)
  const resumed = create({ ...mockCtx('gate', 1), saved: JSON.parse(f.encoded()).checkpoint.state })
  assert.equal(resumed.wave, 2)
  assert.deepEqual(resumed.deck.buff, run.deck.buff)
  assert.equal(resumed.captain.armor, run.captain.armor)
  assert.equal(resumed.choose('all'), false)
  for (let j = 0; j < 1620 && !run.draft; j++) f.tick(1, true)
  assert.equal(run.wave, 2)
  assert.equal(g.page, 'play')
  f.tap('draft:bank')
  assert.equal(g.page, 'won')
  assert.equal(g.save.checkpoint, undefined)
  assert.ok(g.award.fish > 0)
  g.destroy()
})

test('runner / a ten-point direct bolt deals 14.7 on axis, 3.6 oblique, or 2.56 against the shielded body', () => {
  for (const [origin, core, damage] of [
    [-coreLane, 0, 14.7],
    [0.64, 0, 3.6],
    [0, -1, 2.56],
  ]) {
    const g = create(mockCtx('gate', 1))
    g.time = g.track.bossStart
    g.phase = 'boss'
    g.drive(origin)
    for (const a of g.track.rows) if (a.at <= g.time) a.done = true
    g.next = 1
    g.shots.push({
      lane: origin,
      id: 1,
      flight: 0.01,
      start: 0,
      amount: 10,
      end: 0,
      core,
      support: false,
      linked: false,
      critical: false,
      tier: 0,
      target: g.track.boss.id,
    })
    const initial = core < 0 ? g.hp : g.cores[core]
    g.update(0.02)
    const impact = initial - (core < 0 ? g.hp : g.cores[core])
    assert.ok(Math.abs(impact - damage) < 1e-6)
  }
})

test('runner / finger-only intro with five lane changes, ordinary reaction delay, no pilot or items', () => {
  const taps = [
    [1.2, 1],
    [6.4, 0],
    [9, 1],
    [11.6, -1],
    [15, 1],
  ]
  for (const delay of [-0.15, 0, 0.15]) {
    const g = create({ ...mockCtx('gate', 1), level: campaign(1) })
    const move = (side: number) => {
      const p = { x: 360 + 190 * side, y: 1180 }
      g.down(p)
      g.up(p)
    }
    let next = 0,
      last = -1
    move(0)
    for (let i = 0; i < 1100 && g.status === 'playing'; i++) {
      if (next < taps.length && g.time >= taps[next][0] + delay) move(taps[next++][1])
      if (g.warning && last !== g.warningAt && g.time - g.warningAt > 0.61) {
        last = g.warningAt
        move(g.safeLane)
      }
      if (g.phase === 'boss' && g.charge >= 1) g.use('smash')
      g.update(1 / 30)
    }
    assert.equal(g.status, 'won')
    assert.equal(g.revived, false)
    assert.ok(g.lastBlast >= 0)
  }
})

test('runner / every endless wave offers six dimensions; lower chests and repeated picks retain the full linked collection', () => {
  const loadout = new Loadout()
  for (const n of [1, 2, 3]) loadout.primaryDrop(n, true)
  loadout.primaryDrop(1, true)
  assert.equal(loadout.primary, 3)
  for (const item of [loadout, new Loadout()]) {
    if (item !== loadout) assert.ok(item.restore(loadout.save()))
    const types = new Set<number>()
    let previous = 0
    for (let i = 1; i < 25; i++) {
      const linked = item.extra(i)
      if (linked < 0) continue
      types.add(linked)
      assert.ok(i - previous >= 5 && i - previous <= 8)
      previous = i
    }
    assert.deepEqual([...types].sort(), [0, 1, 2])
  }
  const g = create(mockCtx('gate', 1))
  for (let wave = 1; wave < 5; wave++) {
    assert.equal(g.wave, wave)
    assert.equal(new Set(g.track.rows.filter((t) => t.kind === 'gate').map((t) => t.door)).size, 6)
    until(g, () => !!g.draft, 30)
    assert.ok(g.choose(0))
  }
})

test('runner / a shared seam awards exactly the one lane in the preview, never both gates', () => {
  for (const hz of [30, 60, 120]) {
    for (const [aim, expected] of [
      [0.49, 11],
      [0.5, 18],
      [0.51, 18],
    ]) {
      const g = create({ ...mockCtx('gate', 1), level: campaign(1) })
      while (g.time < 3.52 - 1 / hz) {
        g.drive(g.time < 1 ? 0 : g.time < 3.19 ? 1 : aim)
        g.update(1 / hz)
      }
      const combo = g.combo
      assert.equal(g.preview, expected)
      g.update(1 / hz)
      assert.equal(g.cats, expected)
      assert.equal(g.combo, combo + 1)
      assert.ok(g.track.rows.filter((t) => t.at === 3.52).every((t) => t.done))
    }
  }
})
test('runner / a red penalty and the neighboring pickup are mutually exclusive', () => {
  for (const x of [0.49, 0.51]) {
    const g = create(mockCtx('gate', 1))
    g.time = 3.51
    for (const t of g.track.rows) if (t.at < 3.51) t.done = true
    g.cats = 31
    g.next = 1
    g.steer.reset(x)
    g.drive(x)
    assert.equal(g.preview, x < 0.5 ? 35 : 24)
    g.update(0.02)
    assert.equal(g.cats, x < 0.5 ? 35 : 24)
    assert.equal(g.combo, x < 0.5 ? 1 : 0)
  }
})

test('runner / first and second core charge, fractional health and resonant volleys keep a valid replayable save', () => {
  const g = create(mockCtx('gate', 2))
  until(g, () => g.phase === 'boss')
  const core = g.track.coreHP
  g.use('smash')
  assert.equal(g.cores[0], core * 0.75)
  assert.equal(g.cores[1], core * 0.75)
  const replay = create({ ...mockCtx('gate', 2), saved: JSON.parse(JSON.stringify(g.save())) })
  assert.deepEqual(replay.save(), g.save())
  assert.equal(replay.use('smash'), false)
})

test('runner / endless continuation retains 45% army up to 72 and bottom-bar gaps never leak into steering', async () => {
  const g = create(mockCtx('gate', 1))
  g.phase = 'draft'
  g.deck.offer(1, 1)
  g.cats = 120
  assert.ok(g.choose(0))
  assert.ok(g.cats >= 54)
  g.phase = 'draft'
  g.deck.offer(2, 1)
  g.cats = 300
  assert.ok(g.choose(0))
  assert.ok(g.cats >= 72)

  const f = fixture(),
    game = f.game
  await game.boot(makeLevel('gate', 1))
  f.draw()
  const run = game.mode as Stampede
  const before = run.target
  for (const pt of [
    { x: 152, y: 1165 },
    { x: 4, y: 1165 },
    { x: 714, y: 1165 },
    { x: 298, y: 1200 },
  ]) {
    game.down(pt)
    game.up(pt)
    assert.equal(run.target, before)
  }
  game.destroy()
})
