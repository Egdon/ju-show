import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import * as T from 'three'
import { drawSet } from '../tools/bench-draw'
import { AssetBank } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { finishHUD, startHUD, hanCount } from '../src/paint'
import { wallThresholds } from '../src/modes/gate/level'
import type { Canvas, Stage } from '../src/core/types'
import { mockCtx, makeLevel } from '../src/core/config'
import { Stampede, create, solve } from '../src/modes/gate'
import { campaign } from '../src/campaign/director'
function play(m: Stampede, seconds: number, ai = true, hz = 60) {
  for (let i = 0; i < seconds * hz && m.status === 'playing'; i++) {
    if (ai) m.pilot()
    m.update(1 / hz)
  }
}
test('gate / 200 normal dragged routes and 200 campaign encounters, no boosts', () => {
  let seedCount = 0
  for (let index = 1; index <= 200; index++) {
    for (const hz of [30, 60, 120]) {
      const a = solve(makeLevel('gate', index), hz)
      assert.equal(a.status, 'won', 'stage ' + index + ' ' + hz)
      assert.equal(a.mult, 10)
      assert.ok(a.weapon >= 2 && a.casts >= 1 && a.cores.every((v) => v === 0) && a.enraged)
      assert.ok(a.elapsed >= 25 && a.elapsed <= 45)
      assert.ok(a.hp === 0 && a.peak > 90)
    }
  }
  for (let i = 1; i <= 1000; i++) {
    const level = campaign(i)
    if (level.mode !== 'gate') continue
    for (const hz of [30, 60, 120]) {
      const route = solve(level, hz)
      assert.equal(route.status, 'won', 'campaign ' + i + ' at ' + hz)
      assert.equal(route.mult, 10)
      assert.equal(route.draft, undefined)
      assert.ok(route.elapsed >= 25 && route.elapsed <= 45)
    }
    seedCount++
  }
  assert.equal(seedCount, 200)
  const ratio = create(mockCtx('gate', 2)).track.load / create(mockCtx('gate', 1)).track.load
  assert.ok(ratio >= 3 && ratio <= 5.5)
})
test('gate / one steering action opens a rising six-gate chain and can eliminate the entire first swarm', () => {
  const ctx = mockCtx('gate', 1),
    stamps: number[] = [],
    accents: number[] = []
  ctx.fx.sound = (id, combo = 0) => {
    if (id === 'gate_pass_chord') {
      stamps.push(g.time)
      accents.push(combo)
    }
  }
  const g = create(ctx)
  play(g, 1, false)
  assert.equal(g.time, 0)
  play(g, 3.7)
  assert.equal(g.preview, 36)
  play(g, 2.15)
  const six = stamps.slice(-6)
  assert.equal(six.length, 6)
  assert.ok(six[5] - six[0] < 1.95)
  assert.equal(accents.at(-1)! - accents.at(-6)!, 5)
  const before = g.cats
  assert.equal(before, 182)
  play(g, 1.56)
  assert.equal(g.lost, 0)
  const swarm = g.track.rows.find((t) => t.kind === 'crowd')!
  assert.equal(swarm.hp, 0)
  assert.ok(swarm.done && swarm.hit - 1 < swarm.at)

  assert.equal(g.cats, before - g.lost)
  play(g, 5.63)
  assert.ok(g.cats > before)
  assert.ok(g.weapon === 2)
  play(g, 18)
  assert.equal(g.status, 'won')
  assert.ok(g.elapsed >= 25 && g.elapsed <= 30)
  const idle = solve(makeLevel('gate', 1), 30, false)
  assert.equal(idle.status, 'lost')
  assert.equal(idle.captain.reason, 'swarm')
  assert.ok(idle.lost >= 7)
})
test('gate / failure is physical, restartable. A valid revival returns a shield and only works once', () => {
  const m = solve(makeLevel('gate', 2), 30, false)
  assert.equal(m.status, 'lost')
  assert.equal(m.cats, 0)
  assert.equal(m.hp, m.track.boss.max)
  assert.ok(m.revive())
  assert.equal(m.status, 'playing')
  assert.ok(m.shield > 2)
  assert.equal(m.revive(), false)
  play(m, 55)
  assert.equal(m.status, 'won')
})
test('gate / all three powers have different effects, no pause exploit', () => {
  const g = create(mockCtx('gate', 2))
  assert.ok(g.use('break'))
  assert.equal(g.tier, 2)
  assert.equal(g.rapid, 15)
  assert.ok(!g.use('break'))
  const old = g.cats
  assert.ok(g.use('magnet'))
  assert.equal(g.cats, old + 30)
  assert.equal(g.shield, 2.5)
  play(g, 16)
  assert.equal(g.rapid, 0)
  while (g.phase === 'road' && g.status === 'playing') play(g, 0.1)
  assert.equal(g.phase, 'boss')
  const hp = g.hp,
    at = g.time
  assert.equal(g.use('smash'), true)
  assert.equal(g.use('smash'), false)
  assert.equal(hp, g.hp)
  assert.deepEqual(g.cores, [g.track.coreHP * 0.75, g.track.coreHP * 0.75])
  assert.equal(g.charge, 0)
  assert.equal(g.ultCooldown, 15)
  assert.equal(g.overdrive, 3.3)
  play(g, 1)
  assert.ok(g.time > at && g.ultCooldown < 15)
})
test('gate / serialized snapshot restores numeric gates, shields and totals across quality levels', () => {
  const g = create(mockCtx('gate', 25))
  play(g, 16.2)
  const snapshot = JSON.stringify(g.save())
  assert.ok(snapshot.length < 48 * 1024)
  const b = create({ ...mockCtx('gate', 25), quality: 'low', saved: JSON.parse(snapshot) })
  assert.deepEqual(g.save(), b.save())
  play(b, 75)
  assert.equal(b.status, 'won')
  const broken = create({ ...mockCtx('gate', 26), saved: JSON.parse(snapshot) })
  assert.equal(broken.time, 0)
})
test('gate / lane choice, charge and attack interval are input-dependent', () => {
  const a = create(mockCtx('gate', 1)),
    b = create(mockCtx('gate', 1))
  a.down({ x: 220, y: 842 })
  a.move({ x: 280, y: 799 })
  b.down({ x: 131, y: 687 })
  b.use('break')
  play(a, 0.3, false)
  play(b, 0.3, false)
  assert.ok(a.x > 0.2 && a.x < 0.5)
  assert.ok(b.totalShot >= a.totalShot * 2)
  a.up({ x: 280, y: 799 })
  const old = a.target
  a.move({ x: 100, y: 200 })
  assert.equal(a.target, old)
})

test('gate / a warned boss lane is avoidable; remaining in it damages the captain directly', () => {
  const a = create(mockCtx('gate', 1))
  while (!a.warning && a.status === 'playing') play(a, 1 / 60)
  assert.ok(a.warning)
  const saved = a.save(),
    b = create({ ...mockCtx('gate', 1), saved })
  const count = a.cats,
    hp = a.captain.hp
  b.drive(b.strikeLane)
  const lane = a.safeLane
  for (let j = 0; j < 90 && !a.casts; j++) {
    play(a, 1 / 60)
    assert.equal(a.safeLane, lane)
  }
  play(b, 1.42, false)
  assert.ok(
    a.lastEscape > 0 && a.lastCounter >= a.lastEscape && a.cores.some((v) => v <= 0.82 * a.track.coreHP),
  )
  assert.equal(b.lastCounter, -9)
  assert.equal(a.casts, 1)
  assert.equal(b.casts, 1)
  assert.equal(a.cats, count)
  assert.equal(b.cats, count)
  assert.equal(a.captain.hp, hp)
  assert.equal(b.captain.hp, hp - 32)
})

test('gate / first run evolves through four primaries, feeds into the entrance and charges each vault once', () => {
  for (const hz of [30, 60, 120]) {
    const ctx = { ...mockCtx('gate', 1), level: campaign(1) }
    const g = create(ctx)
    const weapons = new Set<number>()
    const captions: string[] = []
    const costs: number[] = []
    let escort = 0,
      lastMult = 1
    ctx.fx.combo = ctx.fx.crit = () => assert.fail('ordinary hits must not emit banter')
    ctx.fx.pop = (_x, _y, caption) => {
      assert.ok(hanCount(caption) <= 5)
      captions.push(String(caption))
    }
    while (g.status === 'playing' && g.elapsed < 35) {
      const cats = g.cats
      g.pilot()
      g.update(1 / hz)
      for (const s of g.shots) if (!s.support && !s.linked) weapons.add(s.tier)
      if (g.shatters.some((f) => f.kind === 'crowd' && f.t === g.clock)) escort = g.time
      if (g.mult !== lastMult) {
        costs.push(cats - g.cats)
        lastMult = g.mult
        assert.ok(g.shatters.some((f) => f.kind === 'wall' && f.t === g.clock))
      }
      assert.ok(g.impacts.length <= 16)
    }
    assert.equal(g.status, 'won')
    assert.deepEqual([...weapons], [0, 1, 2, 3])
    assert.ok(g.track.boss.born - escort < 0.65)
    assert.deepEqual(costs, [12, 24, 36, 75])
    assert.deepEqual(costs, wallThresholds)
    assert.deepEqual(captions.slice(0, 3), ctx.copy.battle.first.slice(1))
    assert.ok(captions.includes(ctx.copy.battle.shell) && captions.length <= 9)
  }
})

test('gate / plasma pierces a live second rank, never an unspawned foe or a barricade', () => {
  const g = create(mockCtx('gate', 2))
  const [a, b, c] = g.track.rows.filter((t) => t.kind === 'crowd')
  const barrier = g.track.rows.find((t) => t.kind === 'barrier')!
  g.time = a.at - 0.75
  g.drive(0)
  g.next = 1
  for (const row of g.track.rows) if (row.at < g.time) row.done = true
  b.born = g.time + 0.2
  c.born = g.time + 2
  for (let i = 0; i < 2; i++) {
    g.shots.push({
      lane: 0.4,
      end: 0,
      start: g.clock,
      id: i,
      flight: 0.01,
      tier: 3,
      target: a.id,
      amount: 20,
      core: -1,
      linked: false,
      critical: false,
      support: false,
    })
    play(g, 0.25, false)
    assert.equal(b.hp, b.max - 11 * i)
    assert.equal(c.hp, c.max)
    assert.equal(barrier.done, false)
  }
})

function gateBank() {
  const catalog = Object.fromEntries(
    readdirSync('assets/models').map((file) => [file.replace(/\.(glb|bin)$/, ''), 'assets/models/' + file]),
  )
  return new AssetBank(catalog, null, async (_, path) => new Uint8Array(readFileSync(path)).buffer)
}

test('gate / four coats share the same rows and helmets follow the exact runner transforms', async (t) => {
  const bank = gateBank()
  t.after(() => bank.dispose())
  for (const quality of ['low', 'med', 'high'] as const) {
    await bank.ensure('gate', quality)
    const k = new Kit(720, 1280, 1, quality, bank)
    const g = create({ ...mockCtx('gate', 1), quality })
    const board = g.mount(k)
    const batch = (id: string) => k.group.getObjectByName('gate:' + id) as T.InstancedMesh
    const hats = batch('gold guard')
    const rows = [batch('front kittens'), batch('gold squad')].filter(Boolean)
    assert.equal(rows.length, quality === 'high' ? 2 : 1)
    for (const row of rows) {
      assert.equal(row.geometry.userData.template, 'gate_fixtures')
      assert.equal(row.geometry.getAttribute('color').itemSize, 4)
      assert.equal(row.material, rows[0].material)
      const limit = row === batch('front kittens') ? 782 : quality === 'low' ? 62 : 324
      assert.ok(row.geometry.index!.count / 3 <= limit)
    }
    assert.ok(hats.geometry.getAttribute('color'))
    board.sync(0, 0)
    assert.equal(hats.count, 0)
    g.cats = 1000
    for (const clock of [0.1, 0.32, 0.66]) {
      g.clock = clock
      board.sync(clock, 1 / 30)
      let n = 0
      const body = new T.Matrix4(), helmet = new T.Matrix4()
      for (const row of rows) {
        for (let i = 0; i < row.count; i++, n++) {
          assert.equal(row.instanceColor!.getX(i), n % 4)
          row.getMatrixAt(i, body)
          hats.getMatrixAt(n, helmet)
          assert.ok(body.equals(helmet))
        }
      }
      assert.equal(n, 23)
      assert.equal(hats.count, n)
    }
    board.dispose?.()
    k.dispose()
  }
})

test('gate / gilded shots keep all four weapon forms and white critical hits', async (t) => {
  const bank = gateBank()
  t.after(() => bank.dispose())
  await bank.ensure('gate', 'low')
  for (const skin of [0, 3]) {
    const k = new Kit(720, 1280, 1, 'low', bank)
    k.skin = skin
    const g = create({ ...mockCtx('gate', 1), skin })
    const board = g.mount(k)
    const rays = k.group.getObjectByName('gate:royal crossfire') as T.InstancedMesh
    play(g, 0.1, true, 30)
    const shot = g.shots[0]
    const tint = new T.Color()
    const colors = new Set<number>()
    for (const tier of [0, 1, 2, 3]) {
      for (const critical of [false, true]) {
        g.shots = [{ ...shot, tier, critical }]
        board.sync(g.clock, 0)
        assert.ok(rays.count > 0)
        assert.equal(rays.instanceMatrix.array[7], tier)
        rays.getColorAt(0, tint)
        if (critical) assert.ok(tint.equals(new T.Color(0xffffff)))
        else {
          if (skin === 3) assert.ok(tint.r > tint.g && tint.g > 0.5 && tint.b < 0.1)
          colors.add(tint.getHex())
        }
      }
    }
    assert.equal(colors.size, skin === 3 ? 1 : 4)
    board.dispose?.()
    k.dispose()
  }
})

test('gate / the Canvas fallback distinguishes all four sign-in skins from the original', () => {
  const pictures = new Set<string>()
  for (const skin of [0, 2, 3, 5, 7]) {
    const g = create({ ...mockCtx('gate', 1), level: campaign(1), skin })
    play(g, 70 / 30, true, 30)
    const canvas = createCanvas(180, 320)
    const c = canvas.getContext('2d')
    c.scale(0.25, 0.25)
    g.lite(c as unknown as Canvas, g.clock)
    pictures.add(canvas.toDataURL())
  }
  assert.equal(pictures.size, 5)
})

test('gate / crowded upgrades stay legible on both themes without optional graphics helpers', async () => {
  const bank = gateBank()
  const canvas = createCanvas(180, 320).getContext('2d') as unknown as Canvas
  canvas.scale(0.25, 0.25)
  try {
    await bank.ensure('gate', 'low')
    for (const theme of ['vinyl', 'seasonal'] as const) {
      const kit = new Kit(720, 1280, 1, 'low', bank)
      const k: Stage = kit
      k.pbr = k.shadows = undefined
      k.theme = theme
      const g = create({ ...mockCtx('gate', 3), theme, quality: 'low' })
      g.captain.armor = 1
      const board = g.mount(k)
      try {
        for (let frame = 0; frame < 600; frame++) {
          g.pilot()
          g.update(1 / 30)
          board.sync(g.clock, 1 / 30)
          if (frame % 5) continue
          for (const render of [() => board.hud!(canvas, g.clock), () => g.lite(canvas, g.clock)]) {
            startHUD()
            try {
              render()
            } finally {
              assert.ok(finishHUD() <= 10)
            }
          }
        }
        assert.ok(k.group.getObjectByName('gate:occlusion')?.visible)
        assert.equal(!!k.group.getObjectByName('gate:wet slate'), theme === 'vinyl')
      } finally {
        board.dispose?.()
        kit.dispose()
      }
    }
  } finally {
    bank.dispose()
  }
})

test('gate / forward run, banked turns, ground contacts and a delayed victory spin on the actual rig', async () => {
  const bank = gateBank()
  const limits = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }
  const canvas = createCanvas(180, 320).getContext('2d') as unknown as Canvas
  canvas.scale(0.25, 0.25)
  try {
    for (const quality of ['low', 'med', 'high'] as const) {
      await bank.ensure('gate', quality)
      const kit = new Kit(720, 1280, 1, quality, bank)
      const k: Stage = kit
      const rig = k.cat()
      k.cat = () => rig
      const ctx = { ...mockCtx('gate', 1), quality, level: campaign(1) }
      const g = create(ctx)
      const board = g.mount(k)
      let steering = 0,
        full = false,
        turning = false,
        shards = false
      const tiers = new Set<number>()
      const batch = (name: string) => k.group.getObjectByName('gate:' + name) as T.InstancedMesh
      const lastWall = g.track.rows.at(-1)!
      try {
        for (let f = 0; f <= 1050 && g.status === 'playing'; f++) {
          if (f) {
            g.pilot()
            g.update(1 / 30)
          }
          board.sync(g.clock, f ? 1 / 30 : 0)
          kit.tick(f ? 1 / 30 : 0)
          const { calls, tris } = drawSet(kit)
          assert.ok(calls <= limits[quality][1] && tris <= limits[quality][0], quality + ' at ' + g.time)
          if (f % 10 === 0) {
            startHUD()
            try {
              board.hud!(canvas, g.clock)
            } finally {
              assert.ok(finishHUD() <= 10)
            }
          }
          if (!lastWall.done) {
            assert.ok(Math.abs(rig.root.rotation.y - Math.PI) <= 0.34, 'turned at ' + g.time)
            if (Math.abs(g.steer.v) > 6) {
              steering++
              assert.ok((rig.root.rotation.y - Math.PI) * g.steer.v < 0)
              assert.ok(rig.root.rotation.z * g.steer.v < 0)
            }
          } else if (rig.root.rotation.y > 0.2 && rig.root.rotation.y < 2.9) turning = true
          const shadows = (k.group.getObjectByName('Contact shadows') ??
            batch('occlusion')) as T.InstancedMesh
          const followers = batch('gold squad').count + (batch('front kittens')?.count ?? 0)
          let contacts = 1 + followers + batch('chest').count
          for (const name of ['rat', 'shield', 'puff', 'dash']) contacts += batch(name).count
          assert.ok(shadows.count >= contacts)
          for (let j = 0; j < shadows.count; j++)
            assert.ok(Math.abs(shadows.instanceMatrix.array[j * 16 + 13] - 0.02) < 1e-6)
          if (followers === 23 && batch('gold guard').count > 0) full = true
          const bolts = batch('royal crossfire')
          for (let i = 0; i < bolts.count; i++) tiers.add(bolts.instanceMatrix.array[i * 16 + 7])
          if (
            lastWall.done &&
            g.time - lastWall.at < 0.17 &&
            batch('forged').count >= 15 &&
            batch('jackpot').count > 0
          )
            shards = true
        }
        assert.equal(g.status, 'won')
        assert.ok(steering > 0 && full && turning && shards)
        assert.equal(rig.root.rotation.y, 0)
        assert.deepEqual([...tiers].sort(), [0, 1, 2, 3])
      } finally {
        board.dispose?.()
        kit.dispose()
      }
    }
  } finally {
    bank.dispose()
  }
})
