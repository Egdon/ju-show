import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { Kit } from '../src/world/kit'
import { AssetBank, type Catalog } from '../src/world/assets'
import { lights } from '../src/world/render'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createCanvas } from '@napi-rs/canvas'
import { makeLevel, mockCtx } from '../src/core/config'
import { powers, type Canvas, type Power, type Quality } from '../src/core/types'
import { campaign, daily, dayKey } from '../src/campaign/director'
import { create, verify, type Game } from '../src/modes/screw'
import { blueprints, exposed, full, generate, initial, remove, type Transit } from '../src/modes/screw/level'
import { flightDuration, flightPose, unscrewDuration } from '../src/modes/screw/motion'
import { estimate } from '../src/modes/screw/solver'

function finish(game: Game, fps = 30) {
  for (let i = 0; i < fps * 150 && game.status === 'playing'; i++) {
    game.pilot()
    game.update(1 / fps)
  }
  return game.status
}

test('screw / 200 independent solutions and seeded variants across all blueprints', () => {
  const names = new Set<string>(),
    boards = new Set<string>()
  for (let n = 1; n <= 200; n++) {
    const level = makeLevel('screw', n),
      g = generate(level)
    names.add(g.name)
    boards.add(JSON.stringify([g.name, g.queue, g.pins.map((s) => s.color)]))
    const solved = verify(level)
    assert.ok(solved.ok, 'L' + n)
    assert.equal(solved.steps, g.pins.length)
    const same = generate(level)
    assert.deepEqual(g.queue, same.queue)
    assert.deepEqual(
      g.pins.map((s) => s.color),
      same.pins.map((s) => s.color),
    )
    assert.equal(g.pins.length % 3, 0)
    for (const plate of g.plates) {
      for (const id of plate.pins) {
        const pin = g.pins[id]
        for (const other of plate.pins) {
          if (other <= id) continue
          const next = g.pins[other]
          assert.ok(
            pin.at.distanceTo(next.at) > pin.radius + next.radius,
            'Overlapping heads at L' + n + ' / ' + id + ' and ' + other,
          )
        }
      }
    }
    for (const p of g.pins) for (const b of p.blockers) assert.ok(g.plates[b].layer < g.plates[p.plate].layer)
    for (const seed of [0, n * 833]) {
      const plan = generate(makeLevel('screw', n, seed)),
        s = initial(plan)
      for (const id of plan.route) {
        assert.ok(exposed(plan, s, id))
        assert.ok(remove(plan, s, id))
        assert.ok(!full(s))
      }
      assert.equal(s.closed, plan.queue.length)
    }
  }
  assert.deepEqual([...names], blueprints)
  assert.equal(boards.size, 200)
})

test('screw / genuine pointer replay reaches every head on 200 stages, including the inner roof', () => {
  for (let n = 1; n <= 200; n++) {
    const game = create(mockCtx('screw', n))
    assert.equal(finish(game, n % 2 === 0 ? 30 : 60), 'won', 'L' + n)
    assert.equal(game.progress, 1)
    assert.equal(game.state.closed, game.g.queue.length)
    assert.equal(game.save().actions.length, game.g.pins.length)
  }
})

test('screw / four actual taps commit in 0.2 s without waiting for earlier flights', () => {
  const ctx = mockCtx('screw', 1)
  const sounds: string[] = []
  ctx.fx.sound = (id) => sounds.push(id)
  const game = create(ctx)
  const targets = game.targets().slice(0, 4)
  assert.equal(targets.length, 4)
  for (const [i, p] of targets.entries()) {
    game.down(p)
    assert.equal(game.m.pressed?.id, p.id)
    assert.equal(game.state.removed, i)
    assert.equal(game.save().actions.length, i)
    game.update(1 / 60)
    game.up(p)
    assert.equal(game.state.removed, i + 1)
    assert.equal(game.state.gone[p.id], true)
    for (let j = 0; j < 2; j++) game.update(1 / 60)
  }
  assert.equal(game.m.flights.length, 4)
  assert.equal(sounds.filter((s) => s === 'screw_ratchet_out').length, 4)
  assert.ok(Math.abs(game.m.clock - 0.2) < 1e-9)
  assert.equal(game.g.pins.length, 18)
  assert.equal(game.g.plates.length, 6)
})

test('screw / a press previews without mutating the board; 12 units is still a tap, larger excursions are drags', () => {
  const ctx = mockCtx('screw', 1)
  const events: string[] = []
  ctx.fx.sound = (name) => events.push(name)
  const game = create(ctx),
    p = game.targets()[0],
    start = game.m.yaw
  game.down(p)
  game.move({ x: p.x + 6, y: p.y + 8 })
  assert.equal(game.m.pressed?.id, p.id)
  assert.equal(game.m.yaw, start)
  const c = createCanvas(720, 1280),
    canvas = c.getContext('2d') as unknown as Canvas
  game.lite(canvas, 0)
  const image = c.toBuffer('image/png')
  game.cancel()
  game.lite(canvas, 0)
  assert.ok(!image.equals(c.toBuffer('image/png')))
  game.up(p)
  assert.deepEqual(game.save().actions, [])
  game.down(p)
  game.move({ x: p.x + 8, y: p.y + 8 })
  game.move({ x: p.x + 9, y: p.y + 9 })
  assert.notEqual(game.m.yaw, start)
  assert.equal(game.m.pressed, undefined)
  game.move(p)
  game.up(p)
  assert.deepEqual(events, [])
  assert.equal(game.progress, 0)
  game.cancel()
  const next = game.targets()[0]
  game.down(next)
  game.up({ x: next.x + 12.01, y: next.y })
  assert.equal(game.progress, 0)
  game.cancel()
  const last = game.targets()[0]
  game.down(last)
  game.up({ x: last.x + 12, y: last.y })
  game.up(last)
  assert.deepEqual(game.save().actions, [last.id])
})

test('screw / two initially visible delayed pins wait for the next colour and fly out in order', () => {
  const ctx = mockCtx('screw', 1),
    game = create(ctx)
  const { g } = game
  const delayed = game.targets().filter((t) => !g.queue.slice(0, g.slots).includes(g.pins[t.id].color))
  assert.equal(delayed.length, 2)
  const ids = delayed.map((t) => t.id).sort((a, b) => a - b)
  const tap = (id: number) => {
    const target = game.targets().find((t) => t.id === id)!
    game.down(target)
    game.up(target)
    for (let f = 0; f < 8; f++) game.update(1 / 30)
  }
  for (const id of ids) {
    assert.equal(game.hint()?.id, id)
    tap(id)
  }
  assert.deepEqual(game.state.buffer, [...ids, -1, -1, -1])
  const save = game.save()
  assert.equal(create({ ...ctx, saved: { ...save, v: 2 } }).state.removed, 0)
  assert.deepEqual(create({ ...ctx, saved: save }).state, game.state)
  const red = game.targets().filter((t) => g.pins[t.id].color === g.queue[0])
  assert.equal(red.length, 3)
  for (const t of red) tap(t.id)
  assert.ok(game.state.buffer.every((i) => i < 0))
  assert.equal(game.state.closed, 1)
  assert.deepEqual(game.state.boxes[0], { serial: g.slots, count: 2 })
  const pulls = game.m.flights.filter((f) => f.from >= 0)
  assert.deepEqual(
    pulls.map((f) => f.pin),
    ids,
  )
  assert.ok(Math.abs(pulls[0].time - pulls[1].time - 0.075) < 1e-8)
  assert.equal(finish(game), 'won')
  assert.equal(game.state.closed, 6)
})

test('screw / public double power burst and seeded campaign and daily replays finish with no extra magnet', () => {
  const levels = [
    ...Array.from({ length: 200 }, (_, i) => makeLevel('screw', i + 1)),
    ...Array.from({ length: 200 }, (_, i) => campaign(i + 1)),
    ...Array.from({ length: 366 }, (_, i) => daily(dayKey(Date.UTC(2026, 0, i + 1)))),
  ].filter((l) => l.mode === 'screw')
  for (const level of levels) {
    assert.ok(verify(level).ok)
    const game = create({ ...mockCtx('screw', level.index), level })
    const uses: Power[] = [],
      late = new Set<Power>()
    for (let i = 0; i < 4500 && game.status === 'playing'; i++) {
      game.pilot()
      const near = game.progress >= 0.66 && game.progress < 1
      if ((near || (i >= 3 && i <= 240)) && i % 4 === 3)
        for (const p of powers) {
          if (near ? late.has(p) : uses.includes(p)) continue
          if (game.canUse(p) && game.use(p)) {
            uses.push(p)
            if (near) late.add(p)
            break
          }
        }
      game.update(1 / 30)
    }
    assert.equal(game.status, 'won', level.channel + ' ' + level.index + ' ' + level.seed)
    if (level.index === 200) assert.deepEqual(uses, [...powers, ...powers])
  }
})

test('screw / recorded rotations start on visible screw heads without spending one', () => {
  const game = create(mockCtx('screw', 2))
  let rotations = 0,
    commits = 0
  for (let i = 0; i < 4500 && game.status === 'playing'; i++) {
    const held = game.m.pressed
    const count = game.state.removed
    game.pilot()
    if (held && !game.m.pressed) {
      if (game.m.drag) {
        rotations++
        assert.equal(game.state.removed, count)
      } else {
        commits++
        assert.equal(game.state.removed, count + 1)
        assert.ok(game.state.gone[held.id])
      }
    }
    game.update(1 / 30)
  }
  assert.ok(rotations > 0)
  assert.equal(commits, game.g.pins.length)
  assert.equal(game.status, 'won')
})

test('screw / level 2 capacity cliff, 4/5 pressure and actual automatic pulls', () => {
  const easy = generate(makeLevel('screw', 1)),
    hard = generate(makeLevel('screw', 2))
  assert.equal(hard.pins.length, 54)
  assert.equal(hard.plates.length, 18)
  assert.equal(estimate(easy), 1)
  const rate = estimate(hard)
  assert.ok(rate >= 0.3 && rate <= 0.48)
  const s = initial(hard),
    events: Transit[] = []
  let peak = 0,
    when = 0
  for (const id of hard.route) {
    remove(hard, s, id, (t) => events.push(t))
    const used = s.buffer.filter((x) => x >= 0).length
    if (used > peak) {
      peak = used
      when = s.removed
    }
  }
  assert.equal(peak, 4)
  assert.ok(when >= 0.75 * hard.pins.length && when <= 0.92 * hard.pins.length)
  assert.ok(events.filter((t) => t.from >= 0).length >= 4)
  assert.equal(s.closed, 18)
})

test('screw / drag inertia, pause cancellation, covered tap and detachment', () => {
  const game = create(mockCtx('screw', 2))
  const hit = game.m
    .heads(game.state, true)
    .find((t) => t.cover >= 0 && game.m.hit(game.state, t)?.cover === t.cover)
  assert.ok(hit)
  game.down(hit)
  assert.equal(game.m.flash, -1)
  game.move({ x: hit.x + 13, y: hit.y })
  game.up(hit)
  assert.equal(game.m.flash, -1)
  const blocked = game.m
    .heads(game.state, true)
    .find((t) => t.cover >= 0 && game.m.hit(game.state, t)?.id === t.id)!
  game.down(blocked)
  game.up(blocked)
  assert.equal(game.state.removed, 0)
  assert.equal(game.m.flash, blocked.cover)
  game.cancel()
  game.down({ x: 14, y: 320 })
  game.move({ x: 137, y: 360 })
  game.up({ x: 137, y: 360 })
  const before = game.m.yaw
  game.update(1 / 30)
  assert.ok(game.m.yaw > before)
  game.cancel()
  const still = game.m.yaw
  game.update(1 / 30)
  assert.equal(game.m.yaw, still)
  const plain = create(mockCtx('screw', 1))
  const plate = plain.g.plates[0]
  for (const i of plate.pins) {
    const p = plain.targets().find((t) => t.id === i)!
    plain.down(p)
    plain.up(p)
  }
  assert.equal(plain.state.remain[0], 0)
  assert.equal(plain.m.drops.length, 1)
  const y = plain.m.drops[0].pos.y
  for (let i = 0; i < 8; i++) plain.update(1 / 30)
  assert.ok(plain.m.drops[0].pos.y < y)
})

test('screw / powers, pending receipts and checkpoint identity', () => {
  const ctx = mockCtx('screw', 2)
  const game = create(ctx)
  assert.ok(game.use('break'))
  assert.ok(game.use('break'))
  assert.equal(game.state.buffer.length, 7)
  assert.equal(game.use('break'), false)
  assert.ok(game.use('magnet'))
  assert.equal(game.state.closed, 1)
  assert.ok(game.use('smash'))
  const save = game.save()
  assert.equal(save.v, 3)
  assert.deepEqual(create({ ...ctx, saved: { ...save, v: 2 } }).state, game.state)
  assert.ok(JSON.stringify(save).length < 48 * 1024)
  const copy = create({ ...ctx, saved: JSON.parse(JSON.stringify(save)) })
  assert.deepEqual(copy.state, game.state)
  assert.equal(copy.score, game.score)
  assert.equal(copy.m.flights.length, 0)
  assert.equal(finish(copy), 'won')
  assert.equal(create({ ...ctx, saved: { ...save, seed: save.seed ^ 1 } }).progress, 0)
  assert.equal(create({ ...ctx, saved: { ...save, actions: [0, 0] } }).progress, 0)
})

test('screw / fifth unmatched bolt loses, rescue preserves all screws and can finish', () => {
  const ctx = mockCtx('screw', 2)
  const game = create(ctx)
  const route = game.g.route
  // Peel 42 ordinary screws. Two on each shutter, then the fifth overflow.
  const actions = [...route.slice(0, 42), route[42], route[43], route[44], route[49], route[45]]
  const fail = create({ ...ctx, saved: { ...game.save(), actions } })
  for (let i = 0; i < 10; i++) fail.update(1 / 30)
  assert.equal(fail.status, 'lost')
  assert.equal(fail.state.removed, 47)
  assert.equal(fail.use('magnet'), false)
  assert.ok(fail.revive())
  assert.equal(fail.state.reserve.length, 5)
  assert.equal(fail.state.removed, 47)
  assert.equal(fail.revive(), false)
  const rescued = create({ ...ctx, saved: fail.save() })
  assert.equal(finish(rescued), 'won')
  assert.equal(rescued.state.reserve.length, 0)
  assert.equal(rescued.state.closed, 18)
})

function assetBank() {
  const models = new URL('../assets/models/', import.meta.url)
  const catalog: Catalog = {}
  for (const file of readdirSync(models)) {
    // Each of these two 36/40-triangle fasteners uses its single GLB
    // on all tiers. The keeper animation tracks also need only the GLB.
    if (/^(?:prop_screw_(bolt|nut)|char_redpanda_biped)\.lod$/.test(file)) continue
    catalog[file.replace(/\.(?:glb|bin)$/, '')] = file
  }
  return new AssetBank(
    catalog,
    null,
    async (_, file) => Uint8Array.from(readFileSync(new URL(file, models))).buffer,
  )
}

function measure(k: Kit) {
  k.group.updateMatrixWorld(true)
  let triangles = 0,
    draws = 0
  const meshes = new Set<T.BufferGeometry>()
  k.group.traverseVisible((o) => {
    if (!(o instanceof T.Mesh)) return
    const count = o instanceof T.InstancedMesh ? o.count : 1
    if (!count) return
    if (o instanceof T.InstancedMesh) {
      assert.ok(count <= o.instanceMatrix.count)
      for (let i = 0; i < count * 16; i++)
        if (!Number.isFinite(o.instanceMatrix.array[i])) assert.fail(o.name)
    }
    assert.ok(o.matrixWorld.elements.every(Number.isFinite))
    meshes.add(o.geometry)
    triangles += (count * (o.geometry.index?.count ?? o.geometry.attributes.position.count)) / 3
    draws += Array.isArray(o.material) ? o.geometry.groups.length : 1
  })
  return { triangles, draws, meshes }
}

const tiers: Quality[] = ['low', 'med', 'high']
const limits = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }

test('screw / real fasteners and keeper survive tier changes without disposing shared assets', async () => {
  const canvas = createCanvas(720, 1280).getContext('2d') as unknown as Canvas
  const bank = assetBank()
  try {
    for (const quality of tiers) {
      await bank.ensure('screw', quality)
      const game = create({ ...mockCtx('screw', 2), quality })
      const before = game.save()
      const k = new Kit(720, 1280, 1, quality, bank)
      lights(k, 'screw')
      const board = game.mount(k)
      board.sync(0, 0)
      board.hud?.(canvas, 0.1)
      game.lite(canvas, 0.1)
      const { meshes } = measure(k)
      assert.deepEqual(game.save(), before)
      let releases = 0
      for (const name of ['prop_screw_bolt', 'prop_screw_nut']) {
        const geo = bank.geometry(name)
        assert.ok(meshes.has(geo))
        geo.addEventListener('dispose', () => {
          releases++
        })
      }
      assert.ok(game.use('smash'))
      board.sync(0.1, 1 / 30)
      assert.ok(k.group.getObjectByName('Bell keeper')?.visible)
      assert.ok(quality === 'low' || k.actors.size > 0)
      board.dispose?.()
      k.dispose()
      assert.equal(releases, 0)
    }
  } finally {
    bank.dispose()
  }
})

test('screw / every initial low scene, plus complete three-tier geometry including the market, mass release and victory', async () => {
  const bank = assetBank()
  const pressure = [1, 2, 3, 4, 8, 17, 104, 109, 149, 183, 199, 200]
  try {
    for (const quality of tiers) {
      await bank.ensure('screw', quality)
      const [maxT, maxD] = limits[quality]
      for (const stretch of [1, 1.6]) {
        const levels =
          quality === 'low' && stretch === 1 ? Array.from({ length: 200 }, (_, i) => 1 + i) : pressure
        for (const n of levels) {
          const game = create({ ...mockCtx('screw', n), quality })
          const k = new Kit(720 * stretch, 1280, stretch, quality, bank)
          lights(k, 'screw')
          const board = game.mount(k)
          function sample(frame: number) {
            board.sync(frame / 30, frame ? 1 / 30 : 0)
            k.tick(frame ? 1 / 30 : 0)
            const { triangles, draws, meshes } = measure(k)
            const id = [quality, n, stretch, frame].join('/')
            assert.ok(triangles <= maxT, id + ' triangles ' + triangles)
            assert.ok(draws <= maxD, id + ' draws ' + draws)
            if (frame >= 7) assert.ok(meshes.has(bank.mascot!.low), id + ' missing hero')
          }
          sample(0)
          if (pressure.includes(n)) {
            // Unbounded QA powers, through the public API. Keep all detached
            // panels, 3D screws and their contact shadows alive together.
            for (let i = 0; i < game.g.plates.length; i++) assert.ok(game.use('smash'))
            assert.equal(game.progress, 1)
            assert.equal(game.m.drops.length, game.g.plates.length)
            for (let i = 1; i <= 9; i++) {
              game.update(1 / 30)
              sample(i)
            }
          }
          board.dispose?.()
          k.dispose()
        }
      }
    }
  } finally {
    bank.dispose()
  }
})

test('screw / planar UVs on extruded meshes, vinyl turntable + PBR surfaces + contact shadows, and seasonal fallback', async () => {
  const bank = assetBank()
  const canvas = createCanvas(720, 1280)
  const ctx2d = canvas.getContext('2d') as unknown as Canvas
  try {
    for (const quality of tiers) {
      await bank.ensure('screw', quality)
      const pbrKinds = new Set<string>()
      let shadowCalls = 0
      const game = create({ ...mockCtx('screw', 1), quality, theme: 'vinyl' })
      const k = new Kit(720, 1280, 1, quality, bank)
      k.theme = 'vinyl'
      const origPbr = k.pbr.bind(k)
      k.pbr = (kind, color, opts) => {
        pbrKinds.add(kind)
        return origPbr(kind, color, opts)
      }
      const origShadows = k.shadows.bind(k)
      k.shadows = (limit) => {
        shadowCalls++
        return origShadows(limit)
      }
      lights(k, 'screw')
      const board = game.mount(k)
      board.sync(0, 0)
      assert.ok(pbrKinds.has('wood'), quality + ' missing wood pbr')
      assert.ok(pbrKinds.has('tile'), quality + ' missing tile pbr')
      assert.ok(pbrKinds.has('metal'), quality + ' missing metal pbr')
      assert.ok(pbrKinds.has('acrylic'), quality + ' missing acrylic pbr')
      assert.ok(pbrKinds.has('vinyl'), quality + ' missing vinyl pbr')
      assert.equal(shadowCalls, 1)
      assert.ok(k.group.getObjectByName('Vinyl studio · backdrop'))
      assert.equal(k.group.getObjectByName('Lantern market · screw'), undefined)
      // Inside surprise keeper is visible peeking through frosted acrylic from frame 0
      assert.ok(k.group.getObjectByName('Bell keeper')?.visible)
      // Check every extruded panel/trim/deck geometry carries finite planar UVs in [0, 1]
      let checked = 0
      k.group.traverse((o) => {
        if (o instanceof T.InstancedMesh && o.name.startsWith('screw.')) {
          if (o.name.includes('bolt') || o.name.includes('nut') || o.name.includes('hidden')) return
          const uv = o.geometry.getAttribute('uv')
          assert.ok(uv && uv.itemSize === 2 && uv.count > 0, o.name + ' missing UVs')
          for (let i = 0; i < uv.array.length; i++) {
            const val = uv.array[i]
            assert.ok(Number.isFinite(val) && val >= -1e-5 && val <= 1 + 1e-5, o.name + ' bad uv ' + val)
          }
          checked++
        }
      })
      assert.ok(checked >= 6)
      // Turntable rim tick notches visibly rotate with toy yaw
      const rail = k.group.getObjectByName('screw.rail') as T.InstancedMesh
      assert.ok(rail && rail.count > 0)
      const before = Float32Array.from(rail.instanceMatrix.array.slice(0, 16))
      game.m.yaw += 0.65
      game.m.orient()
      board.sync(0.1, 1 / 30)
      const after = Float32Array.from(rail.instanceMatrix.array.slice(0, 16))
      assert.ok(before.some((v, i) => Math.abs(v - after[i]) > 1e-3), 'turntable rim ticks did not rotate')
      board.dispose?.()
      k.dispose()
    }
    // Seasonal theme preserves canal market backdrop and stays strictly within tier budgets
    await bank.ensure('screw', 'med')
    const seasonal = create({ ...mockCtx('screw', 149), quality: 'med', theme: 'seasonal' })
    const ks = new Kit(720, 1280, 1, 'med', bank)
    ks.theme = 'seasonal'
    lights(ks, 'screw')
    const sb = seasonal.mount(ks)
    sb.sync(0, 0)
    assert.ok(ks.group.getObjectByName('Lantern market · screw'))
    assert.ok(ks.group.getObjectByName('Cloud canal · sky'))
    const { triangles, draws } = measure(ks)
    assert.ok(triangles <= limits.med[0] && draws <= limits.med[1])
    sb.dispose?.()
    ks.dispose()
    // 2D lite fallback renders distinct studio vs seasonal scenes cleanly
    const vGame = create({ ...mockCtx('screw', 1), theme: 'vinyl' })
    const sGame = create({ ...mockCtx('screw', 1), theme: 'seasonal' })
    vGame.lite(ctx2d, 0.2)
    const vImg = canvas.toBuffer('image/png')
    sGame.lite(ctx2d, 0.2)
    const sImg = canvas.toBuffer('image/png')
    assert.ok(!vImg.equals(sImg))
  } finally {
    bank.dispose()
  }
})

test('screw / helical unscrewing backs straight out along plate normal before spring-arc flight', () => {
  const game = create(mockCtx('screw', 1))
  const target = game.targets()[0]
  game.down(target)
  game.up(target)
  assert.equal(game.m.flights.length, 1)
  const f = game.m.flights[0]
  assert.ok(f.origin && f.normal)
  const n = f.normal.clone().normalize()
  f.time = 0.01
  const p1 = flightPose(f)
  f.time = unscrewDuration * 0.5
  const p2 = flightPose(f)
  f.time = unscrewDuration - 0.001
  const p3 = flightPose(f)
  assert.equal(p1.phase, 'unscrew')
  assert.equal(p2.phase, 'unscrew')
  assert.equal(p3.phase, 'unscrew')
  // Spins 2.5-3 full turns during the 0.09s helical back-out
  assert.ok(p3.spinAngle >= Math.PI * 2 * 2.5 && p3.spinAngle <= Math.PI * 2 * 3.05, 'spin ' + p3.spinAngle)
  assert.ok(p1.spinAngle < p2.spinAngle && p2.spinAngle < p3.spinAngle)
  // Moves straight outward along plate normal during unscrewing
  const disp = p3.at.clone().sub(f.origin)
  assert.ok(disp.length() > 35)
  assert.ok(disp.clone().normalize().dot(n) > 0.999)
  // Transitions continuously into spring-arc flight and lands right at the tray socket
  f.time = unscrewDuration + 0.001
  const pFlyStart = flightPose(f)
  assert.equal(pFlyStart.phase, 'fly')
  assert.ok(pFlyStart.at.distanceTo(p3.at) < 12)
  f.time = flightDuration(f)
  const pEnd = flightPose(f)
  assert.ok(Math.hypot(pEnd.x - f.end.x, pEnd.y - f.end.y) < 1.5)
})

test('screw / off-center last-released screw creates realistic multi-axis pivot tumble torque on plate drop', () => {
  const dropByLastOrder = (reverse: boolean) => {
    const game = create(mockCtx('screw', 1))
    const plate = game.g.plates[0]
    // Sort plate pins by local X: left (-X), center (0), right (+X)
    const sorted = [...plate.pins].sort((a, b) => game.g.pins[a].x - game.g.pins[b].x)
    const seq = reverse ? [sorted[1], sorted[2], sorted[0]] : [sorted[1], sorted[0], sorted[2]]
    for (const id of seq) {
      const t = game.targets().find((h) => h.id === id)!
      game.down(t)
      game.up(t)
    }
    assert.equal(game.m.drops.length, 1)
    return { game, drop: game.m.drops[0] }
  }
  const rightLast = dropByLastOrder(false)
  const leftLast = dropByLastOrder(true)
  // Authentic multi-axis angular velocity (not a straight elevator drop!)
  for (const { drop } of [rightLast, leftLast]) {
    assert.ok(drop.spin.length() > 3)
    assert.ok(Math.abs(drop.spin.x) > 0.3 && Math.abs(drop.spin.z) > 0.3)
  }
  // Opposite last-released corners produce genuinely distinct pivot torque vectors
  assert.ok(rightLast.drop.spin.distanceTo(leftLast.drop.spin) > 2)
  // Tumbles smoothly downward and bounces cleanly
  const q0 = rightLast.drop.q.clone()
  const y0 = rightLast.drop.pos.y
  for (let i = 0; i < 12; i++) rightLast.game.update(1 / 30)
  assert.ok(rightLast.drop.pos.y < y0)
  assert.ok(q0.angleTo(rightLast.drop.q) > 0.5)
})

test('screw / hud caches gradients across frames and stage uses a single smooth radial platter shadow', async () => {
  const bank = assetBank()
  const canvas = createCanvas(720, 1280)
  const c = canvas.getContext('2d') as unknown as Canvas
  let gradients = 0
  const origLin = c.createLinearGradient.bind(c)
  const origRad = c.createRadialGradient.bind(c)
  c.createLinearGradient = (x0: number, y0: number, x1: number, y1: number) => {
    gradients++
    return origLin(x0, y0, x1, y1)
  }
  c.createRadialGradient = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => {
    gradients++
    return origRad(x0, y0, r0, x1, y1, r1)
  }
  try {
    await bank.ensure('screw', 'high')
    const game = create({ ...mockCtx('screw', 2), quality: 'high', theme: 'vinyl' })
    const k = new Kit(720, 1280, 1, 'high', bank)
    k.theme = 'vinyl'
    lights(k, 'screw')
    const board = game.mount(k)
    board.sync(0, 0)
    const shade = k.group.getObjectByName('screw.shade') as T.InstancedMesh
    assert.ok(shade instanceof T.InstancedMesh)
    assert.equal(shade.count, 1)
    assert.equal((shade.geometry.index?.count ?? 0) / 3, 2)
    gradients = 0
    board.hud?.(c, 0.1)
    assert.ok(gradients > 0)
    gradients = 0
    board.hud?.(c, 0.2)
    assert.equal(gradients, 0)
    board.dispose?.()
    k.dispose()
  } finally {
    bank.dispose()
  }
})
