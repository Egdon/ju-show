import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { createCanvas } from '@napi-rs/canvas'
import { makeLevel, mockCtx } from '../src/core/config'
import type { Canvas, Context, Quality } from '../src/core/types'
import { create, Tower, verify, flattenDuration } from '../src/modes/tower'
import {
  bit,
  canEat,
  eat,
  foe,
  generate,
  reachable,
  solve,
  powerText,
  powerCap,
  type MapSpec,
} from '../src/modes/tower/levels'
import { Kit } from '../src/world/kit'
import { guardianSpot, fishDepth, marketGrade } from '../src/modes/tower/market'
import { paintHUD, powerPlacement } from '../src/modes/tower/paint'
import { setFont } from '../src/paint'
import { AssetBank } from '../src/world/assets'
import { campaign, daily, dayKey } from '../src/campaign/director'
import { JuiceController } from '../src/core/juice'

const tiers: Quality[] = ['low', 'med', 'high']
const rates = [30, 60]
function tap(g: Tower, id: number) {
  const p = g.pointFor(g.map.rooms[id])
  g.down(p)
  g.up(p)
}
function tick(g: Tower, seconds: number, hz = 60) {
  for (let i = 0; i < Math.ceil(hz * seconds); i++) g.update(1 / hz)
}
function auto(g: Tower, hz = 60) {
  for (let i = 0; i < 34 * hz && g.status === 'playing'; i++) {
    g.pilot()
    g.update(1 / hz)
  }
}

// This audit is intentionally separate from the generator and solver. For a
// tie, prefer the lower room ID in visible order. Skip the marked divide trap.
function greedy(spec: MapSpec) {
  let occupied = 1,
    p = spec.initial
  const path: number[] = []
  while (true) {
    const r = spec.rooms
      .filter(
        (r) =>
          r.type !== 'mist' && !(occupied & bit(r.id)) && occupied & r.neighbors && (!foe(r) || p >= r.value),
      )
      .sort((a, b) => a.value - b.value)[0]
    if (!r || r.type === 'boss') return { won: !!r, p, path }
    path.push(r.id)
    occupied |= bit(r.id)
    p = r.type === 'relic' ? p * r.value : p + r.value
  }
}

test('tower • 200 distinct solvable stages run through genuine taps at 30/60 Hz, with no inventory or revives', () => {
  const seen = new Set<string>(),
    structures = new Set<string>()
  const misses: number[] = []
  let spikes = 0
  for (let index = 1; index <= 200; index++) {
    const c = mockCtx('tower', index)
    c.quality = tiers[index % 3]
    c.reduce = index % 7 === 0
    const g = new Tower(c),
      spec = g.map
    assert.deepEqual(spec, generate(makeLevel('tower', index)))
    seen.add(JSON.stringify(spec.rooms))
    structures.add(spec.rooms.map((r) => [r.type, r.neighbors, r.x].join(':')).join('/'))
    assert.equal(
      spec.rooms.length,
      index === 1 ? 5 : index === 2 ? 14 : index === 3 ? 11 : Math.min(22, 10 + Math.floor(index / 10)),
    )
    assert.equal(spec.towers, index === 1 ? 1 : index < 20 ? 2 : 3)
    const check = verify(c.level)
    assert.ok(check.ok && check.steps <= check.size && check.steps >= 4, 'proof ' + index)
    assert.equal(check.size, spec.rooms.length - 1)
    if (c.level.beat === 'spike' || c.level.beat === 'climax') {
      spikes++
      const result = greedy(spec)
      if (!result.won) misses.push(1 - result.p / spec.rooms[spec.boss].value)
    }
    auto(g, rates[index % 2])
    assert.equal(g.status, 'won', 'pilot failed ' + index)
    assert.ok(g.score > spec.rooms[spec.boss].value)
    assert.ok(g.save().events.every((v) => v >= 1 && v < 32))
    assert.equal(g.progress, 1)
  }
  assert.equal(seen.size, 200)
  assert.ok(structures.size > 170)
  assert.ok(misses.filter((v) => v >= 0.06 && v <= 0.12).length >= spikes * 0.5)
  assert.ok(verify(makeLevel('tower', 2)).size >= 3 * verify(makeLevel('tower', 1)).size)
})

test('tower • 1,600 additional campaign and daily boards have connected bridges, legal witnesses and usable hit zones', () => {
  for (const seed of [0, 41, 721, 0xffffffff])
    for (const channel of ['campaign', 'daily'] as const)
      for (let i = 1; i <= 200; i++) {
        const ctx = mockCtx('tower', i, seed)
        ctx.level.channel = channel
        const g = new Tower(ctx),
          map = g.map
        assert.ok(map.gates[0] < map.gates[1] && map.gates[1] < map.gates[2])
        for (const r of map.rooms) {
          assert.ok(
            r.x - r.width * 0.5 >= 7 && r.x + r.width * 0.5 <= 713 && r.y - r.size >= 113 && r.y <= 1021,
          )
          assert.equal(g.pick(g.pointFor(r)), r.id)
          assert.equal(g.pick({ x: r.x, y: r.y }), r.id)
          assert.equal(g.pick({ x: r.x, y: Math.max(145, r.y - r.size * 0.95) }), r.id)
          assert.ok(r.neighbors !== 0 && !(r.neighbors & bit(r.id)))
          for (const other of map.rooms)
            assert.equal(!!(r.neighbors & bit(other.id)), !!(other.neighbors & bit(r.id)))
        }
        let mask = 1,
          p = map.initial
        const path = solve(map)
        assert.ok(path)
        for (const id of path) {
          const r = map.rooms[id]
          assert.ok(reachable(r, mask) && canEat(p, r))
          mask |= bit(id)
          p = eat(p, r)
        }
        assert.ok(mask & bit(map.boss))
        let connected = 1
        for (let j = 0; j < map.rooms.length; j++)
          for (const r of map.rooms) if (connected & bit(r.id)) connected |= r.neighbors
        assert.equal(connected, bit(map.rooms.length) - 1)
        if (i > 3 || channel === 'daily') {
          let bypass = 1
          const guard = map.towers + 1,
            shrine = map.towers * 2 + 1
          for (let j = 0; j < map.rooms.length; j++)
            for (const r of map.rooms) if (r.id !== guard && reachable(r, bypass)) bypass |= bit(r.id)
          assert.equal(map.rooms[guard].type, 'armor')
          assert.equal(map.rooms[shrine].type, 'relic')
          assert.equal(map.rooms[shrine].value, 3)
          assert.equal(bypass & bit(shrine), 0)
        }
      }
})

test('tower • first boss, four instant presses, three timed transformations and the delayed payout', () => {
  const c = mockCtx('tower', 1),
    clips: string[] = [],
    pops: (string | number)[] = [],
    hits: number[] = []
  c.fx.sound = (s) => clips.push(s)
  c.fx.pop = (_x, _y, s) => pops.push(s)
  c.fx.hit = (_x, _y, tier) => hits.push(tier)
  const g = new Tower(c)
  assert.equal(g.score, 5)
  tick(g, 3)
  assert.equal(g.score, 5)
  for (const id of [1, 2, 3]) {
    const p = g.pointFor(g.map.rooms[id])
    g.down(p)
    assert.equal(g.score, [0, 8, 16, 30][id])
    assert.equal(g.tier, id)
    assert.equal(g.poseTier, id - 1)
    assert.equal(g.ready, true)
    g.up(p)
    tick(g, 0.1)
    assert.equal(g.poseTier, id)
    assert.ok(g.contactAge > 0 && g.contactAge < 0.05)
    assert.ok(g.equipPulse > 0.8)
    assert.equal(g.numberSize > 1, true)
    tick(g, 0.3)
    assert.equal(g.displayed, g.score)
  }
  assert.ok(g.progress >= 0.72 && g.progress <= 0.85)
  assert.deepEqual(pops, [
    c.copy.milestonePops.evolve1,
    c.copy.milestonePops.evolve2,
    c.copy.milestonePops.evolve3,
  ])
  assert.deepEqual(hits, [3, 3, 3])
  tap(g, 4)
  assert.equal(g.score, 55)
  assert.equal(g.ready, false)
  assert.equal(g.shot?.type, 'finish')
  assert.equal(g.use('smash'), false)
  tick(g, 0.25)
  assert.ok(Math.abs(g.contactAge - (0.25 - 0.148)) < 1e-8)
  assert.equal(g.status, 'playing')
  tick(g, 0.57)
  assert.ok(g.dramatic > 0.95)
  tick(g, 1)
  assert.equal(g.status, 'won')
  assert.equal(g.revive(), false)
  const old = clips.length
  tap(g, 1)
  tick(g, 1)
  assert.equal(clips.length, old)
  assert.equal(clips.filter((s) => s === 'tower_evolve_god').length, 4)
  assert.equal(clips.filter((s) => s === 'tower_slash_kill').length, 2)
  assert.equal(clips.filter((s) => s === 'coin_shower_burst').length, 1)
  assert.equal(pops.at(-1), c.copy.milestonePops.bossSlay)
})

test('tower • every opening frame has a readable hero and guardian; the teaser never submits input', () => {
  for (const index of [1, 2, 3, 20, 200]) {
    const g = new Tower(mockCtx('tower', index))
    assert.ok(g.reveal >= 0.93 && g.teaser > 0)
    const start = g.save()
    tick(g, 0.11)
    assert.ok(g.reveal >= 0.93)
    tick(g, 2)
    assert.equal(g.teaser, 0)
    tick(g, 3.7)
    assert.ok(g.teaser > 0)
    assert.deepEqual(g.save(), start)
    tap(g, 0)
    assert.equal(g.teaser, 0)
    assert.deepEqual(g.save(), start)
  }
})

test('tower • disconnected taps cannot skip the route; equality succeeds; reset, drag and canceled pointer preserve intent', () => {
  const ctx = mockCtx('tower', 2)
  const g = new Tower(ctx)
  tap(g, 3)
  assert.equal(g.blocked, 3)
  assert.equal(g.score, 8)
  assert.equal(g.status, 'playing')
  tick(g, 0.51)
  assert.equal(g.blocked, -1)
  const from = g.pointFor(g.map.rooms[0]),
    to = g.pointFor(g.map.rooms[2])
  g.down(from)
  g.move(to)
  assert.equal(g.hover, 2)
  g.cancel()
  g.up(to)
  assert.equal(g.score, 8)
  g.down(from)
  g.move(to)
  g.up(to)
  assert.equal(g.score, 16)
  assert.equal(g.state.at, 2)
  tap(g, 2)
  g.down({ x: NaN, y: 0 })
  g.up({ x: NaN, y: Infinity })
  assert.equal(g.score, 16)
  assert.equal(g.pick({ x: 351, y: 50 }), -1)
  assert.equal(g.pick({ x: 351, y: 1088 }), -1)
  assert.equal(g.hover, -1)
})

test('tower • the early L2 multiplier misses by 434, mist halves and floors, crossing the upper arch later wins', () => {
  const g = new Tower(mockCtx('tower', 2)),
    early = greedy(g.map)
  assert.equal(early.won, false)
  assert.equal(early.p, 4086)
  assert.equal(g.map.rooms[g.map.boss].value - early.p, 434)
  for (const id of early.path) tap(g, id)
  assert.equal(g.score, 4086)
  assert.equal(solve(g.map, g.state.mask, g.score), null)
  tap(g, 8)
  assert.equal(g.score, 2043)
  assert.equal(eat(4087, g.map.rooms[8]), 2043)
  assert.equal(g.use('smash'), true)
  assert.equal(g.score, 4086)
  tap(g, g.map.boss)
  tick(g, 1)
  assert.equal(g.status, 'lost')
  assert.equal(g.revive(), true)
  assert.equal(g.score, 8172)
  assert.equal(g.revive(), false)
  tap(g, g.map.boss)
  tick(g, 2)
  assert.equal(g.status, 'won')
  const patient = new Tower(mockCtx('tower', 2))
  for (const id of [2, 4, 6, 3, 1, 5, 7, 9, 11, 10, 12]) tap(patient, id)
  assert.equal(patient.score, 5384)
  tap(patient, 13)
  tick(patient, 2)
  assert.equal(patient.status, 'won')
  assert.equal(patient.score, 9904)
})

test('tower • overpowered guard bounces, keeps the old ledge and power, then a double-power revive wins', () => {
  const c = mockCtx('tower', 1),
    clips: string[] = []
  c.fx.sound = (id) => clips.push(id)
  const g = new Tower(c)
  tap(g, 1)
  tick(g, 0.4)
  tap(g, 3)
  assert.equal(g.ready, false)
  assert.equal(g.revive(), false)
  assert.equal(g.use('break'), false)
  assert.equal(g.use('magnet'), false)
  const start = g.map.rooms[1]
  tick(g, 0.12)
  assert.ok(g.hero().y < start.y - 190)
  tap(g, 2)
  tick(g, 0.85)
  assert.equal(g.status, 'lost')
  assert.equal(g.state.at, 1)
  assert.equal(g.score, 8)
  assert.equal(g.hero().x, start.x)
  assert.equal(clips.filter((s) => s === 'tower_slap_bounce').length, 1)
  assert.equal(g.revive(), true)
  assert.equal(g.score, 16)
  tap(g, 3)
  tap(g, 4)
  tick(g, 2)
  assert.equal(g.status, 'won')
})

test('tower • revive remains single-use across reload, canceled attacks do not leak delayed impacts', () => {
  const c = mockCtx('tower', 2),
    sounds: string[] = []
  c.fx.sound = (id) => sounds.push(id)
  const g = new Tower(c)
  assert.equal(g.nudge, -1)
  tick(g, 6)
  assert.equal(g.nudge, 2)
  tap(g, 1)
  tap(g, 3)
  assert.ok(g.use('smash'))
  tick(g, 1)
  assert.equal(sounds.includes('tower_slap_bounce'), false)
  tap(g, 3)
  tick(g, 1)
  assert.ok(g.revive())
  assert.equal(g.score, 32)
  const loaded = new Tower({ ...c, saved: g.save() })
  tap(loaded, 3)
  tick(loaded, 1)
  assert.equal(loaded.status, 'lost')
  assert.equal(loaded.revive(), false)
})

test('tower • interruptions bounce to the last claimed floor and never respawn cleared enemies', () => {
  const g = new Tower(mockCtx('tower', 1))
  tap(g, 1)
  tap(g, 3)
  tick(g, 1)
  const at = g.map.rooms[1]
  assert.equal(g.status, 'lost')
  assert.equal(g.hero().x, at.x)
  assert.equal(g.hero().y, at.y)
  assert.equal(g.hero().z, at.z)
  assert.ok(g.revive())
  assert.equal(g.movingAt(at), false)
  tap(g, 2)
  assert.ok(g.use('smash'))
  assert.equal(g.movingAt(at), false)
  assert.ok(g.live(g.map.rooms[2]))
})

test('tower • a dangerous drag warns before release and cancels without penalizing the player', () => {
  const c = mockCtx('tower', 1)
  let pressure = 0
  c.fx.danger = (value) => {
    pressure = value
  }
  const g = new Tower(c)
  tap(g, 1)
  const [here, safe, risky] = g.map.rooms.slice(1, 4).map((r) => g.pointFor(r))
  g.down(here)
  g.move(risky)
  tick(g, 0.1)
  assert.ok(g.riskyHover && pressure > 0.65)
  g.move(safe)
  assert.equal(pressure, 0)
  g.move(risky)
  tick(g, 0.1)
  assert.ok(g.riskyHover && pressure > 0.65)
  g.cancel()
  assert.equal(pressure, 0)
  assert.equal(g.score, 8)
  g.down(here)
  g.move(safe)
  tick(g, 0.1)
  assert.equal(g.riskyHover, false)
  assert.equal(pressure, 0)
  g.up(safe)
  assert.equal(g.score, 16)
})

test('tower • break targets the highest exposed guard, not the boss. Boost and rewind keep independent costs', () => {
  const g = new Tower(mockCtx('tower', 2))
  assert.equal(g.use('smash'), false)
  tap(g, 1)
  assert.equal(g.use('break'), true)
  assert.equal(g.score, 54)
  assert.equal(g.state.at, 3)
  assert.equal(g.use('magnet'), true)
  assert.equal(g.score, 108)
  assert.equal(g.use('smash'), true)
  assert.equal(g.score, 32)
  assert.equal(g.state.at, 1)
  assert.ok(g.live(g.map.rooms[3]))
  assert.equal(g.use('smash'), true)
  assert.equal(g.score, 16)
  assert.equal(g.canUse('smash'), false)
  const h = new Tower(mockCtx('tower', 1))
  tap(h, 1)
  tap(h, 3)
  tick(h, 0.16)
  assert.equal(h.use('smash'), true)
  assert.equal(h.score, 8)
  tick(h, 1)
  assert.equal(h.status, 'playing')
  assert.equal(h.use('break'), true)
  assert.equal(h.score, 22)
  assert.equal(h.use('break'), false)
  assert.equal(h.canUse('magnet'), true)
  h.use('magnet')
  assert.equal(h.tier, 3)
  tap(h, 4)
  assert.equal(h.canUse('smash'), false)
})

test('tower • four interrupting taps in 67 ms award each action once. Reduced motion keeps exact outcomes', () => {
  for (const reduced of [false, true]) {
    const c = mockCtx('tower', 1),
      hits: number[] = []
    c.fx.hit = (_x, _y, v) => hits.push(v)
    c.reduce = reduced
    const g = new Tower(c)
    for (const id of [1, 2, 3, 4]) {
      tap(g, id)
      g.update(1 / 60)
    }
    assert.equal(g.score, 55)
    assert.equal(g.trails.length, 4)
    tick(g, 2)
    assert.equal(g.status, 'won')
    assert.deepEqual(hits, [3, 3, 3, 3])
    assert.equal(g.displayed, 55)
    if (reduced)
      assert.deepEqual([g.camera.x, g.squash.x, g.shine.x, g.timeScale, g.equipPulse], [0, 0, 0, 0, 0])
  }
})

test('tower • snapshots replay validated actions and reject stale routes, rogue rooms and truncated overrides', () => {
  const ctx = mockCtx('tower', 2, 58),
    g = new Tower(ctx)
  tap(g, 1)
  g.use('break')
  g.use('magnet')
  const snap = g.save()
  const resume = (saved: unknown, options: Partial<Context> = {}) => new Tower({ ...ctx, saved, ...options })
  assert.deepEqual(resume(JSON.parse(JSON.stringify(snap))).state, g.state)
  assert.ok(JSON.stringify(snap).length < 512)
  snap.events.length = 0
  assert.deepEqual(g.save().events, [1, 35, -1])
  const empty = new Tower(ctx).state
  for (const events of [
    [13],
    [3],
    [1, 1],
    [1, 3],
    [1, 45],
    [-2],
    [4.75],
    [0],
    [58],
    [Infinity],
    [NaN],
    Array(65).fill(-1),
  ]) {
    assert.deepEqual(resume({ ...snap, events }).state, empty)
  }
  assert.deepEqual(resume({ ...g.save(), level: 4 }).state, empty)
  assert.deepEqual(resume({ ...g.save(), seed: 3 }).state, empty)
  assert.deepEqual(resume({ ...g.save(), channel: 'daily' }).state, empty)
  assert.deepEqual(resume(undefined).state, empty)
  assert.deepEqual(resume({ v: 1, score: 400000 }).state, empty)
  const h = new Tower(mockCtx('tower', 1))
  for (const id of [1, 2, 3, 4]) tap(h, id)
  const beforeBoss = new Tower({ ...h.ctx, saved: h.save() })
  assert.equal(beforeBoss.state.at, 3)
  assert.equal(beforeBoss.score, 30)
  assert.equal(beforeBoss.status, 'playing')
})

test('tower • buff capped at 10 percent, bounded power, disposed mode ignores further interaction', () => {
  const c = mockCtx('tower', 1)
  c.buff = 0.41
  const g = new Tower(c)
  assert.equal(g.score, 6)
  let count = 0
  while (g.use('magnet')) count++
  assert.ok(count < 32)
  assert.equal(g.score, 999_999_999)
  assert.equal(g.score, powerCap)
  assert.equal(g.use('magnet'), false)
  g.update(NaN)
  g.update(-1)
  assert.equal(g.time, 0)
  g.dispose()
  tap(g, 1)
  tick(g, 2)
  assert.equal(g.time, 0)
  assert.equal(g.canUse('break'), false)
  assert.equal(g.state.mask, 1)
  assert.equal(new Tower({ ...c, buff: NaN }).score, 5)
})

// Real packaged GLBs, LODs and the shared Kit, without a browser GL context.
async function models(quality: Quality = 'high') {
  const path = new URL('../assets/models/', import.meta.url)
  const catalog: Record<string, string> = { mochi: 'mochi.bin' }
  for (const name of readdirSync(path)) {
    if (/\.(glb|lod|bin)$/.test(name)) catalog[name.replace(/\.(glb|bin)$/, '')] = name
  }
  const bank = new AssetBank(
    catalog,
    {},
    async (_, url) => new Uint8Array(readFileSync(new URL(url, path))).buffer,
  )
  await bank.ensure('tower', quality)
  return bank
}

test('tower • real geometry, native animation, fallback and HUD stay finite through resize, victory and loss', async () => {
  const bank = await models()
  const canvas = createCanvas(720, 1280),
    c = canvas.getContext('2d') as unknown as Canvas
  for (const quality of tiers)
    for (const i of [1, 2, 200]) {
      const ctx = mockCtx('tower', i)
      ctx.quality = quality
      const mode = create(ctx) as Tower
      const k = i === 2 ? new Kit(1120, 1460, 1.55, quality, bank) : new Kit(720, 1280, 1, quality, bank)
      const axe = k.geometry('prop_axe_golden', true).getAttribute('position').array
      const oldAxe = Array.from(axe)
      const board = mode.mount(k)
      assert.deepEqual(Array.from(axe), oldAxe)
      const check = () => {
        const before = mode.save()
        board.sync(mode.time, 1 / 60)
        k.tick(1 / 60)
        board.hud?.(c, mode.time)
        assert.deepEqual(mode.save(), before)
        let calls = 0,
          triangles = 0
        k.group.updateMatrixWorld(true)
        k.group.traverseVisible((o) => {
          if (!(o instanceof T.Mesh)) return
          calls++
          const f = o.geometry.index?.count ?? o.geometry.attributes.position.count
          triangles += (f / 3) * (o instanceof T.InstancedMesh ? o.count : 1)
          assert.ok(o.matrixWorld.elements.every(Number.isFinite))
          if (o instanceof T.InstancedMesh) {
            assert.ok(o.count <= o.instanceMatrix.count)
            assert.ok(
              Array.from(o.instanceMatrix.array)
                .slice(0, o.count * 16)
                .every(Number.isFinite),
            )
          }
        })
        if (quality === 'low') {
          assert.ok(calls <= 20, calls + ' draw calls')
          assert.ok(triangles <= 25000, triangles + ' triangles')
        }
      }
      check()
      const emperor = k.group.getObjectByName('tower:emperor')!
      assert.ok(emperor.scale.y > 15)
      const heroAnchor = k.project(emperor.position)
      assert.ok(Math.abs(mode.hero().x - heroAnchor.x) < 6)
      assert.ok(Math.abs(mode.hero().y - heroAnchor.y) < 9)
      assert.ok(k.group.getObjectByName('tower:eclipse')?.visible)
      mode.lite(c, 0)
      if (i === 1) {
        for (const id of [1, 2, 3, 4]) {
          tap(mode, id)
          tick(mode, 0.12)
          check()
          tick(mode, 0.28)
          check()
        }
        tick(mode, 0.41)
        check()
        assert.equal(k.group.getObjectByName('tower:eclipse')?.visible, false)
      } else if (i === 2) {
        tap(mode, 1)
        tap(mode, 3)
        tick(mode, 0.13)
        check()
        tick(mode, 1)
        assert.equal(mode.status, 'lost')
        assert.ok(mode.revive())
        check()
      } else {
        for (let j = 0; j < 18; j++) {
          mode.pilot()
          tick(mode, 0.87)
          check()
        }
      }
      mode.lite(c, mode.time)
      board.dispose?.()
      assert.equal(k.camera.zoom, 1)
      mode.dispose()
      k.dispose()
    }
  bank.dispose()
})

test('tower • chapter seasons change the floating district while the carp and lanterns respond to real progress', async () => {
  const bank = await models()
  const artworks = new Set<string>()
  for (let season = 0; season < 4; season++) {
    const c = mockCtx('tower', 1)
    c.level.channel = 'campaign'
    c.level.stage = season * 5 + 1
    c.quality = 'low'
    const g = new Tower(c),
      k = new Kit(720, 1280, 1, 'low', bank)
    const board = g.mount(k)
    board.sync(0, 0)
    const mesh = (name: string) => k.group.getObjectByName('tower:' + name) as T.Mesh
    const sky = mesh('sky'),
      koi = mesh('guardian-carp'),
      beads = mesh('lantern-procession') as T.InstancedMesh
    const trail = mesh('inlays').geometry.getAttribute('color')
    const coords = koi.geometry.getAttribute('position')
    const before = Array.from(coords.array)
    const base = Array.from(trail.array)
    assert.equal(sky.userData.season, season)
    assert.ok(sky.userData.stalls >= 5)
    // The city now shares corners in strips and fans. Count actual
    // triangles and make sure no branch replaced the detailed scenery.
    const skyline = sky.geometry as T.BufferGeometry
    assert.ok(skyline.index && skyline.index.count > 6000)
    assert.ok(skyline.attributes.position.count < skyline.index.count * 0.78)
    artworks.add(Array.from(sky.geometry.getAttribute('color').array.slice(0, 72)).join(','))
    const first = beads.count
    assert.equal(first, 2)
    k.group.updateMatrixWorld(true)
    const anchor = k.project(koi.getWorldPosition(new T.Vector3()))
    assert.ok(anchor.x > 485 && anchor.x < 619 && anchor.y >= 143 && anchor.y <= 280)
    const start = g.save()
    tick(g, 0.4)
    board.sync(g.time, 0.4)
    assert.notDeepEqual(Array.from(coords.array), before)
    assert.deepEqual(g.save(), start)
    tap(g, 1)
    tick(g, 0.5)
    board.sync(g.time, 0.5)
    assert.ok(beads.count > first)
    assert.notDeepEqual(Array.from(trail.array), base)
    assert.ok(g.use('smash'))
    tick(g, 0.7)
    board.sync(g.time, 0.7)
    assert.deepEqual(Array.from(trail.array), base)
    assert.equal(beads.count, first)
    for (const id of [1, 2, 3]) tap(g, id)
    tick(g, 0.64)
    board.sync(g.time, 0.64)
    assert.ok(koi.userData.charge > 0.77)
    assert.ok(beads.count >= 7)
    board.dispose?.()
    k.dispose()
  }
  assert.equal(artworks.size, 4)
  bank.dispose()
})

test('tower • reduced motion holds the guardian still, wide low-tier landscape stays within budget', async () => {
  const bank = await models()
  const c = mockCtx('tower', 1)
  c.quality = 'low'
  c.reduce = true
  const g = new Tower(c),
    k = new Kit(2420, 1280, 1.55, 'low', bank)
  const board = g.mount(k)
  board.sync(0, 0)
  const fish = k.group.getObjectByName('tower:guardian-carp') as T.Mesh
  const x = Array.from(fish.geometry.getAttribute('position').array)
  const before = fish.position.clone()
  tick(g, 2)
  board.sync(g.time, 2)
  assert.deepEqual(Array.from(fish.geometry.getAttribute('position').array), x)
  assert.ok(fish.position.equals(before))
  for (const id of [1, 2, 3, 4]) {
    tap(g, id)
    tick(g, 0.12)
    board.sync(g.time, 0.12)
    let calls = 0,
      faces = 0
    k.group.traverseVisible((o) => {
      if (!(o instanceof T.Mesh)) return
      calls++
      faces +=
        ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) *
        (o instanceof T.InstancedMesh ? o.count : 1)
    })
    assert.ok(calls <= 20 && faces <= 25000, calls + ' calls, ' + faces + ' triangles')
  }
  board.dispose?.()
  k.dispose()
  bank.dispose()
})

// Count the actual indexed draw set. Include submaterials, all active
// instances and the shared mascot, including dynamically-visible accessories.
const towerLimits: Record<Quality, readonly [number, number]> = {
  low: [20, 25000],
  med: [28, 40000],
  high: [35, 60000],
}
test('tower • all three tiers stay within geometry limits on portrait and wide, through powers and the last coin', async () => {
  for (const quality of tiers) {
    const bank = await models(quality)
    const [callLimit, faceLimit] = towerLimits[quality]
    for (const index of [1, 2, 3, 4, 8, 17, 104, 200])
      for (const wide of [false, true]) {
        const ctx = mockCtx('tower', index)
        ctx.quality = quality
        const mode = new Tower(ctx)
        const kit = new Kit(wide ? 2420 : 720, 1280, wide ? 1.55 : 1, quality, bank)
        const board = mode.mount(kit)
        const counts = { coins: false, stamps: false }
        const step = () => {
          mode.update(1 / 30)
          board.sync(mode.time, 1 / 30)
          kit.tick(1 / 30)
          kit.group.updateMatrixWorld(true)
          let faces = 0,
            calls = 0
          kit.group.traverseVisible((o) => {
            if (!(o instanceof T.Mesh)) return
            const n = o instanceof T.InstancedMesh ? o.count : 1
            if (!n) return
            const geo = o.geometry as T.BufferGeometry
            faces += (n * (geo.index?.count ?? geo.attributes.position.count)) / 3
            calls += Array.isArray(o.material) ? geo.groups.length : 1
            if (o.name === 'tower:prop_coin_star') counts.coins = true
            if (o.name === 'tower:footprints') {
              assert.ok(o instanceof T.InstancedMesh && o.count <= o.instanceMatrix.count)
              counts.stamps = true
            }
          })
          assert.ok(
            calls <= callLimit && faces <= faceLimit,
            quality + ' ' + index + ' ' + calls + ' draws, ' + faces + ' triangles',
          )
        }
        if (wide) {
          for (let i = 0; i < 3; i++) {
            assert.ok(mode.use('magnet'))
            for (let j = 0; j < 5; j++) step()
          }
          assert.ok(mode.use('break'))
          for (let i = 0; i < 5; i++) step()
          assert.ok(mode.use('smash'))
        }
        for (let i = 0; i < 900 && mode.status === 'playing'; i++) {
          mode.pilot()
          step()
        }
        assert.equal(mode.status, 'won')
        assert.deepEqual(counts, { coins: true, stamps: true })
        board.dispose?.()
        mode.dispose()
        kit.dispose()
      }
    bank.dispose()
  }
})

test('tower • background treatment progresses over the complete depth interval; all stat plates stay tappable', () => {
  let prev = 0
  for (let d = 3000; d < 7600; d += 20) {
    const grade = marketGrade(d)
    assert.ok(grade.chroma >= 0.44 && grade.chroma <= 0.5)
    assert.ok(grade.exposure >= 0.65 && grade.exposure <= 0.76)
    assert.ok(grade.fog >= prev && grade.fog <= 0.92)
    prev = grade.fog
  }
  assert.equal(prev, 0.92)
  for (let n = 1; n <= 200; n++)
    for (const seed of [0, 779]) {
      const game = new Tower(mockCtx('tower', n, seed))
      for (const room of game.map.rooms) {
        if (room.id === 0) continue
        const p = powerPlacement(game.map, room)
        assert.equal(game.pick(p), room.id)
        assert.ok(p.x - p.width / 2 > 0 && p.x + p.width / 2 < 720)
        assert.ok(p.y - p.size * 0.52 > 113)
      }
      const spot = guardianSpot(game.map)
      assert.ok(spot.s * 1.086 <= 0.65)
      assert.ok(spot.x <= 100 || spot.x >= 590)
    }
})

test('tower • projected lantern clears every room and plate, gilded horns span the guardian deck on every tier', async () => {
  const probe = new T.Vector3()
  const bounds = (mesh: T.Mesh, k: Kit) => {
    const b = new T.Box2()
    const pos = mesh.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const p = k.project(probe.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld))
      b.expandByPoint(new T.Vector2(p.x, p.y))
    }
    return b
  }
  for (const q of tiers) {
    const bank = await models(q)
    for (const index of [1, 2, 3, 4, 8, 17, 20, 52, 104, 112, 121, 200])
      for (const width of [720, 2277]) {
        const c = mockCtx('tower', index)
        c.quality = q
        const k = new Kit(width, 1280, width === 720 ? 1 : 1.55, q, bank)
        const g = new Tower(c),
          board = g.mount(k)
        const guard = g.map.rooms[g.map.boss]
        const plaque = powerPlacement(g.map, guard)
        const fish = k.group.getObjectByName('tower:guardian-carp') as T.Mesh
        const crest = k.group.getObjectByName('tower:guardian-mask') as T.Mesh
        assert.ok(crest && fish)
        const { position, color } = crest.geometry.attributes
        // Probe the pair of ivory highlights painted into the eye sockets.
        const eyes: T.Vector3[] = []
        for (let i = 0; i < position.count; i++) {
          const point = new T.Vector3().fromBufferAttribute(position, i)
          if (color.getY(i) > 0.9 && point.y > 0.61 && point.y < 0.64 && point.z > 0.45) eyes.push(point)
        }
        assert.equal(eyes.length, 2)
        for (let frame = 0; frame <= 42; frame++) {
          if (frame) g.update(1 / 30)
          board.sync(g.time, frame ? 1 / 30 : 0)
          if (frame) k.tick(1 / 30)
          if (frame > 8 && frame % 6) continue
          k.group.updateMatrixWorld(true)
          const fishBox = bounds(fish, k),
            mask = bounds(crest, k)
          assert.ok(fishBox.min.x > 7 && fishBox.max.x < 713 && fishBox.min.y > 110)
          assert.ok(!fishBox.intersectsBox(mask))
          assert.ok((fish.scale.x * 2000) / fishDepth <= 0.65)
          assert.ok(mask.max.x - mask.min.x > guard.width * 0.75)
          for (const eye of eyes) {
            const projected = k.project(probe.copy(eye).applyMatrix4(crest.matrixWorld))
            assert.ok(
              projected.y > plaque.y + plaque.size * 0.52 + 4,
              'eye behind label ' + q + ' ' + index + '/' + frame,
            )
          }
          for (const r of g.map.rooms) {
            const p = powerPlacement(g.map, r)
            const plate = new T.Box2(
              new T.Vector2(p.x - p.width * 0.5 - 3, p.y - p.size * 0.54 - 2),
              new T.Vector2(p.x + p.width * 0.5 + 3, p.y + p.size * 0.54 + 5),
            )
            const body = new T.Box2(
              new T.Vector2(r.x - r.width * 0.43, r.y - r.size),
              new T.Vector2(r.x + r.width * 0.43, r.y + 16),
            )
            assert.ok(
              !fishBox.intersectsBox(plate) && !fishBox.intersectsBox(body),
              'lantern in foreground ' + q + ' ' + index + '/' + frame,
            )
          }
        }
        board.dispose?.()
        g.dispose()
        k.dispose()
      }
    bank.dispose()
  }
})

test('tower • independently enumerate both L2 orientations, reachable choices and mandatory crossings', () => {
  for (const seed of [0, 1]) {
    const c = mockCtx('tower', 2, seed),
      g = new Tower(c),
      spec = g.map
    const guards = [3, 7, 9, 11, 13].map((id) => spec.rooms[id])
    assert.ok(guards.every((r, i) => foe(r) && r.value > 4 && (!i || r.value > guards[i - 1].value)))
    const explored = new Set<string>()
    let wins = 0,
      missBy = Infinity
    function walk(mask: number, p: number, previous: number, changes: number) {
      const key = [mask, p, previous, changes].join('/')
      if (explored.has(key)) return
      explored.add(key)
      if (mask & bit(spec.boss)) {
        const taken = spec.rooms.filter((r) => mask & bit(r.id))
        assert.ok(changes >= 3)
        assert.ok(taken.filter((r) => r.lane === 0).length >= 5)
        assert.ok(taken.filter((r) => r.lane === 1).length >= 6)
        assert.ok(taken.length - 1 >= 11)
        wins++
        return
      }
      for (const r of spec.rooms) {
        if (mask & bit(r.id) || !(mask & r.neighbors)) continue
        if (foe(r) && p < r.value) {
          if (r.id === spec.boss) missBy = Math.min(missBy, r.value - p)
          continue
        }
        const next =
          r.type === 'mist'
            ? Math.max(1, Math.floor(p / r.value))
            : r.type === 'relic'
              ? p * r.value
              : p + r.value
        walk(mask | bit(r.id), next, r.lane, changes + Number(previous !== r.lane))
      }
    }
    walk(1, 8, 0, 0)
    assert.ok(wins > 1 && Number.isFinite(missBy))
    assert.ok(explored.size >= 300)
    const witness = solve(spec)!
    assert.equal(witness.length, 12)
    let crossed = 0
    for (const id of witness) {
      const prior = g.state.mask,
        from = g.state.at
      tap(g, id)
      const route = g.shot!.route
      assert.equal(route[0], from)
      assert.equal(route.at(-1), id)
      for (let j = 1; j < route.length; j++) {
        const a = spec.rooms[route[j - 1]],
          b = spec.rooms[route[j]]
        assert.ok(prior & bit(a.id))
        assert.ok(a.neighbors & bit(b.id))
        if (a.lane !== b.lane) crossed++
      }
      tick(g, 0.26)
    }
    tick(g, 2)
    assert.ok(crossed >= 3)
    assert.equal(g.status, 'won')
    assert.equal(g.score, 9904)
  }
})

test('tower • real campaign stages and real daily calendars supply 200 and 366 playable tower entries', () => {
  let story = 0,
    dates = 0
  for (let i = 0; (story < 200 || dates < 366) && i < 5000; i++) {
    const d = daily(dayKey(Date.UTC(2026, 0, 1 + i)))
    for (const source of [campaign(i + 1), d]) {
      if (source.mode !== 'tower') continue
      if (source.channel === 'campaign') {
        if (story === 200) continue
        assert.equal(source.index, ++story)
      } else {
        if (dates === 366) continue
        dates++
      }
      const ctx = mockCtx('tower', source.index, source.seed)
      ctx.level = source
      const g = new Tower(ctx)
      assert.ok(verify(ctx.level).ok)
      auto(g, i % 2 ? 30 : 60)
      assert.equal(g.status, 'won', source.channel + ' #' + source.stage + '/' + source.seed)
      assert.ok(g.save().events.every((id) => id > 0 && id < 32))
      assert.ok(g.score < powerCap)
    }
  }
  assert.deepEqual({ story, dates }, { story: 200, dates: 366 })
})

test('tower • power suffixes express actual integer strength without rounding wins or changing saves', () => {
  for (const [n, label] of [
    [0, '0'],
    [999, '999'],
    [1000, '1K'],
    [1001, '1.001K'],
    [4086, '4.086K'],
    [1_000_000, '1M'],
    [1_000_001, '1.000001M'],
    [1_230_000, '1.23M'],
  ] as const) {
    assert.equal(powerText(n), label)
  }
  let thousand = 0,
    million = 0
  for (let n = 20; n <= 200; n++) {
    const g = new Tower(mockCtx('tower', n))
    const label = powerText(g.score)
    if (label.endsWith('M')) million++
    if (label.endsWith('K')) thousand++
    for (const r of g.map.rooms) {
      if (!foe(r)) continue
      const text = powerText(r.value)
      const amount = Number.parseFloat(text) * (text.endsWith('M') ? 1e6 : text.endsWith('K') ? 1e3 : 1)
      assert.equal(Math.round(amount), r.value)
      assert.notEqual(text, powerText(r.value - 1))
      assert.equal(canEat(r.value - 1, r), false)
      assert.equal(canEat(r.value, r), true)
    }
    const route = solve(g.map)!
    for (const id of route.slice(0, -1)) tap(g, id)
    const restored = new Tower({ ...g.ctx, saved: g.save() })
    assert.deepEqual(restored.state, g.state)
    tap(restored, g.map.boss)
    tick(restored, 2)
    assert.equal(restored.status, 'won')
    assert.ok(Number.isSafeInteger(restored.score) && restored.score < powerCap)
  }
  assert.ok(thousand >= 90 && million >= 15)
  assert.ok(new Tower(mockCtx('tower', 200)).initial >= 1_000_000)
})

test('tower • the shared hitstop is the only time removed at 30, 60 and 120 Hz', () => {
  // Mode-local stops: slash 42ms / evolve 55ms / finish 60ms (override juice defaults).
  const stops = { slash: 0.042, evolve: 0.055, finish: 0.06 }
  for (const hz of [30, 60, 120])
    for (const reduce of [false, true]) {
      const c = mockCtx('tower', 1)
      c.reduce = reduce
      const fx = new JuiceController({
        sound() {},
        buzz() {},
        danger() {},
        reduce: () => reduce,
        quality: () => c.quality,
        silent: () => true,
      })
      c.fx = fx
      const g = new Tower(c)
      const press = (mode: Tower, id: number, kind: keyof typeof stops) => {
        let held = 0,
          accounted = 0
        const start = mode.time
        tap(mode, id)
        for (let i = 0; i < Math.ceil(0.45 * hz); i++) {
          const dt = fx.tick(1 / hz),
            prior = mode.contactAge
          held += 1 / hz - dt
          accounted += dt
          mode.update(dt)
          assert.ok(Math.abs(mode.contactAge - prior - dt) < 1e-8)
        }
        const expected = reduce ? 0 : stops[kind]
        assert.ok(held <= 0.06000001 && Math.abs(held - expected) < 1e-8)
        assert.ok(Math.abs(mode.time - start - accounted) < 1e-8)
        assert.equal(mode.score, mode.displayed)
      }
      press(g, 1, 'evolve')
      press(g, 2, 'evolve')
      press(g, 3, 'evolve')
      press(g, 4, 'finish')
      const h = new Tower({ ...mockCtx('tower', 2), fx, reduce })
      press(h, 2, 'evolve')
      press(h, 4, 'slash')
    }
})

test('tower • an interrupted 2.1 upper stair is restored up to the last legal landing', () => {
  const c = mockCtx('tower', 2)
  const save = { ...new Tower(c).save(), layout: undefined, events: [1, 2, 4, 6, 3, 5, 7, 9, 11] }
  const restored = new Tower({ ...c, saved: save })
  assert.equal(restored.state.at, 9)
  assert.equal(restored.score, 858)
  assert.deepEqual(restored.save().events, save.events.slice(0, -1))
  assert.ok(!restored.cleared(10) && !restored.cleared(11))
  assert.equal(new Tower({ ...c, saved: { ...save, layout: 3 } }).score, 8)
})

test('tower • real guard advances, contact compresses for 220 ms of motion, equipment transforms on all tiers', async () => {
  const bank = await models()
  for (const q of tiers) {
    const g = new Tower({ ...mockCtx('tower', 1), quality: q }),
      k = new Kit(720, 1280, 1, q, bank)
    const board = g.mount(k)
    const step = (delta: number) => {
      g.update(delta)
      board.sync(g.time, delta)
      k.tick(delta)
      k.group.updateMatrixWorld(true)
    }
    const batch = (id: string) => k.group.getObjectByName('tower:' + id) as T.InstancedMesh
    const hero = k.group.getObjectByName('tower:emperor') as T.Group
    const target = () => {
      const matrix = new T.Matrix4()
      batch('enemy_mecha_elite_rigged').getMatrixAt(0, matrix)
      return k.project(new T.Vector3().setFromMatrixPosition(matrix))
    }
    step(0.01)
    assert.ok(batch('prop_hammer_golden').visible)
    tap(g, 1)
    for (let i = 0; i < 30; i++) step(0.01)
    assert.ok(batch('prop_axe_golden').visible)
    assert.ok(g.equipPulse > 0)
    const before = target()
    tap(g, 3)
    const dt = 1 / 240
    let flatTime = 0,
      lunge = 0,
      lowest = 1
    while (g.status === 'playing') {
      step(dt)
      if (g.flattened > 0) flatTime += dt
      lunge = Math.max(lunge, target().y - before.y)
      lowest = Math.min(lowest, hero.scale.y / hero.scale.x)
      assert.ok(g.time < 3)
    }
    assert.ok(lunge > 28)
    assert.ok(lowest < 0.3)
    assert.ok(Math.abs(flatTime - flattenDuration) < dt * 1.1)
    assert.equal(flattenDuration, 0.22)
    assert.equal(g.flattened, 0)
    assert.equal(g.swat, 0)
    assert.equal(g.revive(), true)
    for (let i = 0; i < 9; i++) step(0.01)
    assert.equal(g.tier, 2)
    assert.ok(batch('prop_sword_golden').count >= 2)
    tap(g, 3)
    for (let i = 0; i < 14; i++) step(0.01)
    assert.equal(g.tier, 3)
    const scythe = batch('crescent')
    assert.ok(scythe.visible && scythe.count === 1)
    const matrix = new T.Matrix4()
    scythe.getMatrixAt(0, matrix)
    const size = new T.Vector3().setFromMatrixScale(matrix).y
    assert.ok(size > hero.scale.y * 3.2)
    const coronas = batch('coronas')
    const tint = new T.Color()
    coronas.getColorAt(coronas.count - 1, tint)
    assert.ok(tint.r > tint.b && tint.g > tint.b)
    board.dispose?.()
    g.dispose()
    k.dispose()
  }
  bank.dispose()
})

test('tower • room power labels cache measureText across frames and invalidate on font change', () => {
  const g = new Tower(mockCtx('tower', 2))
  const canvas = createCanvas(720, 1280)
  const c = canvas.getContext('2d') as unknown as Canvas
  let calls = 0
  const orig = c.measureText.bind(c)
  c.measureText = (text: string) => {
    calls++
    return orig(text)
  }
  try {
    paintHUD(c, g, 1)
    const frame1 = calls
    calls = 0
    paintHUD(c, g, 1)
    const frame2 = calls
    assert.ok(frame1 > 0 && frame2 < frame1, 'expected cached widths on frame 2: ' + frame1 + ' -> ' + frame2)
    setFont('TowerCacheTestFont')
    calls = 0
    paintHUD(c, g, 1)
    assert.ok(calls > frame2, 'expected re-measure after font change: ' + calls + ' vs ' + frame2)
  } finally {
    setFont('')
  }
})
