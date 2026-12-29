import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { AssetBank } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { lights } from '../src/world/render'
import { kitten } from '../src/world/kittens'
import { createCanvas } from '@napi-rs/canvas'
import * as T from 'three'
import { campaign } from '../src/campaign/director'
import { makeLevel, mockCtx, seasonFor } from '../src/core/config'
import type { Canvas, Context, Mode, Quality, Stage } from '../src/core/types'
import { create, verify } from '../src/modes/harvest'
import { actorOpacity, radius, stack, visual } from '../src/modes/harvest/motion'
import { lanternPose } from '../src/modes/harvest/market'
import { dist2, generate, shop, stackLimit, Valley } from '../src/modes/harvest/sim'

const rates = [30, 60]
function play(m: Mode | Valley, seconds: number, fps = 60, auto = true) {
  for (let frame = 0; frame < Math.round(seconds * fps) && m.status === 'playing'; frame++) {
    if (auto) m.pilot()
    m.update(1 / fps)
  }
}
function until(m: Valley, stop: () => boolean, fps = 60) {
  for (let f = 0; !stop() && m.status === 'playing' && f < 220 * fps; f++) {
    m.pilot()
    m.update(1 / fps)
  }
  assert.ok(stop(), 'unexpected state after ' + m.clock.toFixed(2) + ' s')
}
function restore(s: Valley, raw: unknown = s.save()) {
  const ctx = { ...s.ctx, saved: JSON.parse(JSON.stringify(raw)) }
  return new Valley(ctx)
}
function stage(quality: Quality, stretch: number) {
  const root = new T.Group(),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const ids = new Set<string>()
  scene.add(root)
  const unit = new T.BoxGeometry(1, 1, 1)
  const material = new T.MeshBasicMaterial()
  const k = {
    width: 720 * stretch,
    height: 1280,
    stretch,
    scene,
    camera,
    group: root,
    quality,
    box() {
      return new T.Mesh(unit, material)
    },
    ball() {
      return new T.Mesh(unit, material)
    },
    batch() {},
    cub: kitten,
    geometry(id: string) {
      ids.add(id)
      return unit
    },
    model(id: string) {
      ids.add(id)
      return new T.Group()
    },
    action(_actor: T.Group, name: string) {
      ids.add(name)
    },
    cat() {
      ids.add('main-cat')
      return { root: new T.Group(), pose() {}, face() {} }
    },
  } as unknown as Stage
  return { k, ids, unit }
}

test('harvest • 200 reproducible layout/economy graphs have a paid route with no ad powers', () => {
  const layouts = new Set<string>(),
    themes = new Set<number>(),
    turrets = new Set<string>()
  let first = 0,
    second = 0
  for (let n = 1; n <= 200; n++) {
    const level = makeLevel('harvest', n)
    const plan = generate(level)
    assert.deepEqual(plan, generate({ ...level }))
    layouts.add(
      plan.forest
        .slice(0, 4)
        .map((p) => p.x)
        .join('/'),
    )
    themes.add(plan.theme)
    turrets.add(plan.turret)
    assert.equal(plan.forest.length, 100)
    assert.ok(plan.start >= plan.pads[0].cost)
    assert.equal(plan.pads.at(-1)?.upgrade, 12)
    assert.equal(
      plan.cost,
      plan.pads.reduce((sum, p) => sum + p.cost, 0),
    )
    for (let i = 0; i < plan.pads.length; i++) {
      const p = plan.pads[i]
      assert.ok(p.requires < i)
      assert.ok(Number.isSafeInteger(p.cost) && p.cost > 0)
      if (n > 2 && i > 0) {
        const capacity = i >= 7 ? plan.bag + 16 : plan.bag
        const ratio = p.cost / (plan.price * capacity)
        assert.ok(ratio > 0.8 && ratio <= 2.1, 'unbalanced price ' + ratio)
      }
    }
    const proof = verify(level)
    assert.ok(proof.ok, proof.reason)
    assert.ok(proof.steps < 30 * 125)
    if (n === 1) first = proof.size
    if (n === 2) second = proof.size
  }
  assert.equal(themes.size, 4)
  assert.deepEqual([...turrets].sort(), ['base', 'chain', 'ice', 'mint'])
  assert.equal(layouts.size, 200)
  assert.ok(second / first >= 3 && second / first <= 5.5)
  assert.notDeepEqual(
    generate(makeLevel('harvest', 8, 1)).forest,
    generate(makeLevel('harvest', 8, 2)).forest,
  )
})

test('harvest • real joystick route wins seeded free levels and chapter finales at both frame rates', () => {
  for (const fps of rates) {
    for (let n = 1; n <= 200; n++) {
      const ctx = mockCtx('harvest', n)
      if (n % 5 === 0) ctx.level = campaign(n)
      ctx.quality = n % 3 === 2 ? 'low' : n % 3 === 1 ? 'med' : 'high'
      ctx.reduce = n % 2 === 0
      const s = new Valley(ctx, true)
      play(s, 170, fps)
      assert.equal(s.status, 'won', 'level ' + n + ' @' + fps)
      assert.equal(s.axes, 12)
      assert.equal(s.finished, s.plan.pads.length)
      assert.ok(s.builtAt[0] > 0 && s.builtAt[0] <= 4)
      assert.ok(s.clock < s.deadline)
      assert.ok(s.score > 0 && s.progress === 1)
    }
  }
})

test('harvest • intro waits for first contact, maps ground taps, stops on release, never traps a partial payment', () => {
  const v = new Valley(mockCtx('harvest', 1))
  assert.equal(v.bankNotes, 8)
  play(v, 12, 60, false)
  assert.equal(v.clock, 0)
  assert.equal(v.axeCount, 2)
  v.down({ x: NaN, y: 1 })
  assert.equal(v.active, false)
  const p = { ...v.project(0, 0, 0.05) }
  v.down(p)
  v.up(p)
  for (let i = 0; i < 140 && v.paid[0] === 0; i++) v.update(1 / 60)
  assert.ok(v.paid[0] > 0 && v.paid[0] < v.plan.pads[0].cost)
  v.cancel()
  const checkpoint = restore(v)
  assert.deepEqual(checkpoint.paid, v.paid)
  assert.equal(checkpoint.cash, v.cash)
  assert.equal(checkpoint.lit, 0)
  play(checkpoint, 0.8, 60, false)
  assert.equal(checkpoint.finished, 1)
  assert.equal(checkpoint.cash, 10)
  assert.equal(radius(checkpoint), checkpoint.heat)
  checkpoint.down({ x: 300, y: 889 })
  checkpoint.move({ x: 400, y: 890 })
  play(checkpoint, 0.35, 60, false)
  assert.ok(checkpoint.velocity.x > 2)
  checkpoint.up({ x: 400, y: 890 })
  const here = { ...checkpoint.pos }
  play(checkpoint, 0.5, 60, false)
  assert.deepEqual(checkpoint.pos, here)
  checkpoint.down({ x: 140, y: 820 })
  checkpoint.move({ x: 240, y: 808 })
  checkpoint.cancel()
  assert.ok(!checkpoint.joystick.held && !checkpoint.auto)
})

test('harvest • each pickup and sale paces the sound ladder without blocking movement', () => {
  for (const fps of rates) {
    const ctx = mockCtx('harvest', 1)
    const audio: string[] = [],
      cuts: number[] = [],
      sold: number[] = [],
      hits: number[] = []
    const s = new Valley(ctx)
    ctx.fx.sound = (key, combo) => {
      audio.push(key)
      if (key === 'harvest_stack_suck') {
        cuts.push(s.clock)
        assert.ok(combo && combo >= 1)
      }
    }
    ctx.fx.hit = (_x, _y, tier) => hits.push(tier)
    for (let i = 0; i < 20 * fps && s.axes < 4; i++) {
      const last = s.lastCash
      s.pilot()
      s.update(1 / fps)
      if (last !== s.lastCash) sold.push(s.lastCash)
    }
    assert.ok(cuts.length >= 12 && sold.length >= 12)
    for (let i = 1; i < sold.length; i++) assert.ok(sold[i] - sold[i - 1] > 0)
    const mean = (sold.at(-1)! - sold[0]) / (sold.length - 1)
    assert.ok(Math.abs(mean - 0.045) < 0.01)
    assert.ok(audio.includes('harvest_whirl_cut'))
    assert.ok(audio.includes('harvest_build_pop'))
    assert.ok(hits.includes(3) && hits.includes(1))
    assert.equal(s.axes, 4)
    assert.ok(s.delivered >= 70)
  }
})

test('harvest • 30 s axe, 45 s crew, and immediate magnet are effective only when useful', () => {
  const s = new Valley(mockCtx('harvest', 1))
  assert.equal(s.canUse('magnet'), false)
  assert.equal(s.use('magnet'), false)
  assert.equal(s.use('break'), true)
  assert.equal(s.axeCount, 12)
  assert.equal(s.axePower, 30)
  assert.equal(s.speed, s.plan.pace * 1.3)
  assert.equal(s.use('break'), false)
  assert.equal(s.use('smash'), true)
  assert.equal(s.use('smash'), false)
  assert.equal(s.helperPower, 45)
  assert.equal(s.staff, 4)
  assert.equal(s.limit, s.plan.bag * 2)
  assert.equal(s.price(0), 2 * s.plan.price)
  until(s, () => s.pack.length >= 3 && s.supplies.length > 0)
  const cargo = [...s.pack, ...s.supplies.map((item) => item.kind)]
  const cash = s.cash
  assert.equal(s.use('magnet'), true)
  assert.equal(s.cash, cash + cargo.reduce((a, b) => a + s.price(b), 0 as number))
  assert.equal(s.pack.length + s.supplies.length, 0)
  assert.equal(s.use('magnet'), false)
  const restored = restore(s)
  assert.equal(restored.staff, s.staff)
  assert.equal(restored.axePower, s.axePower)
  assert.equal(restored.helperPower, s.helperPower)
  // Defend the hearth while testing the two independent timers. If the
  // player stays at the axe pad, the first wave can destroy the camp.
  const home = { ...restored.project(0, 0) }
  restored.down(home)
  restored.up(home)
  play(restored, 31, 60, false)
  assert.equal(restored.status, 'playing')
  assert.equal(restored.axePower, 0)
  assert.equal(restored.staff, 4)
  play(restored, 15, 60, false)
  assert.equal(restored.staff, restored.workers)
  assert.equal(restored.limit, restored.capacity)
  assert.equal(restored.buffSales, 1)
})

test('harvest • chapter 5 pays for four axes and grants the free trial once', () => {
  const ctx = mockCtx('harvest', 1)
  ctx.level = campaign(5)
  const s = new Valley(ctx)
  assert.equal(s.deadline, 115)
  until(s, () => s.axes === 4)
  assert.equal(s.axePower, 15)
  assert.equal(s.axeCount, 12)
  assert.ok(s.clock <= 15)
  const resumed = restore(s)
  play(resumed, 16, 60)
  assert.equal(resumed.axePower, 0)
  assert.ok(resumed.axes >= 4)
})

test('harvest • layer 45 sways under steering, and the king is visible after the pack cashes out', () => {
  const s = new Valley(mockCtx('harvest', 137))
  until(s, () => s.stackCount === stackLimit)
  const pt = visual()
  stack(s, stackLimit - 1, s.clock, pt)
  assert.ok(pt.y > 10 && pt.y < 14.2)
  s.cancel()
  s.down({ x: 180, y: 903 })
  s.move({ x: 265, y: 904 })
  play(s, 0.15, 60, false)
  stack(s, stackLimit - 1, s.clock, pt)
  assert.ok(Math.abs(pt.x - s.pos.x - 0.97) < 2)
  assert.ok(Number.isFinite(pt.tilt))
  until(s, () => !!s.boss)
  assert.equal(s.stackCount, 0)
  assert.equal(s.guarded, true)
  const full = s.boss!.max
  play(s, 0.25)
  assert.equal(s.boss!.health, full)
  until(s, () => s.leapAt > 0)
  assert.equal(s.guarded, true)
  const resumed = restore(s)
  assert.equal(resumed.leapAt, s.leapAt)
  assert.equal(resumed.boss?.health, s.boss?.health)
  assert.deepEqual(resumed.rats, s.rats)
  play(resumed, 60)
  assert.equal(resumed.status, 'won')
  assert.equal(resumed.progress, 1)
  assert.ok(radius(resumed) > resumed.heat)
  const afterWin = restore(resumed)
  play(afterWin, 0.3, 60, false)
  assert.equal(afterWin.status, 'won')
  assert.equal(afterWin.score, resumed.score)
  assert.equal(resumed.use('break'), false)
  assert.equal(resumed.revive(), false)
})

test('harvest • timeout and revive retain all work, reset danger and move back to safety', () => {
  const ctx = mockCtx('harvest', 1)
  ctx.level.seconds = 4
  const s = new Valley(ctx)
  const danger: number[] = []
  ctx.fx.danger = (v) => danger.push(v)
  until(s, () => !!s.lit)
  s.cancel()
  play(s, 6, 30, false)
  assert.equal(s.status, 'lost')
  assert.ok(danger.length > 0 && danger.at(-1) === 0)
  const lostCopy = restore(s)
  play(lostCopy, 0.3, 30, false)
  assert.equal(lostCopy.status, 'lost')
  assert.equal(lostCopy.revive(), true)
  const paid = s.paid.slice(),
    elapsed = s.clock
  assert.equal(s.revive(), true)
  assert.equal(s.revive(), false)
  assert.equal(s.hp, 100)
  assert.equal(s.status, 'playing')
  assert.ok(dist2(s.pos, shop) < 4)
  assert.ok(s.deadline > elapsed + 60)
  assert.deepEqual(s.paid, paid)
  const second = restore(s)
  play(second, 75, 30, false)
  assert.equal(second.status, 'lost')
  assert.equal(second.revive(), false)
  play(s, 68)
  assert.equal(s.status, 'won')
})

test('harvest • malformed or foreign checkpoints cannot change the starting state', () => {
  const s = new Valley(mockCtx('harvest', 2))
  until(s, () => s.finished >= 5)
  const good = s.save()
  assert.ok(JSON.stringify(good).length < 48000)
  const resumed = restore(s)
  assert.deepEqual(resumed.paid, s.paid)
  assert.equal(resumed.finished, s.finished)
  assert.equal(resumed.remainingCost, s.remainingCost)
  assert.equal(resumed.staff, s.staff)
  assert.equal(resumed.towers, s.towers)
  assert.equal(resumed.capacity, s.capacity)
  const invalid = [
    {},
    null,
    { ...good, seed: 1 },
    { ...good, cash: -1 },
    { ...good, cash: good.cash + 1 },
    { ...good, tally: undefined },
    { ...good, trees: [] },
    { ...good, paid: good.paid.map((p, i) => (i === 0 ? p + 1 : p)) },
    { ...good, rats: [{}] },
    { ...good, supplies: [null] },
    { ...good, upgrades: [100, 100] },
  ]
  for (const data of invalid) {
    const other = restore(s, data)
    assert.equal(other.clock, 0)
    assert.equal(other.finished, 0)
    assert.equal(other.cash, other.plan.start)
  }
})

test('harvest • boards preserve simulation and world/target projection on all quality tiers', () => {
  const can = createCanvas(720, 1280)
  const c = can.getContext('2d') as unknown as Canvas
  for (const q of ['low', 'med', 'high'] as const) {
    const ctx: Context = mockCtx('harvest', 3)
    ctx.quality = q
    const m = create(ctx) as Mode & Valley
    const { k, ids, unit } = stage(q, q === 'med' ? 1.47 : 1)
    const untouched = m.save()
    const b = m.mount(k)
    b.sync(0, 0)
    b.hud?.(c, 0)
    assert.deepEqual(m.save(), untouched)
    const xy = m.project(1.37, -2.2, 1.45)
    const p = new T.Vector3(1.37, 1.45, -2.2).project(k.camera)
    assert.ok(Math.abs(xy.x - (p.x + 1) * 360) < 1e-5)
    assert.ok(Math.abs(xy.y - (1 - p.y) * 640) < 1e-5)
    for (const name of [
      'main-cat',
      'prop_axe_golden',
      'prop_tree_snow',
      'prop_turret_double',
      'prop_bonfire_furnace',
      'enemy_rat_minion_rigged',
    ]) {
      assert.ok(ids.has(name))
    }
    for (let i = 0; i < 125 * 30 && m.status === 'playing'; i++) {
      m.pilot()
      m.update(1 / 30)
      if (i % 80 !== 0) continue
      const before = m.save()
      b.sync(i / 30, 1 / 30)
      b.hud?.(c, i / 30)
      assert.deepEqual(m.save(), before)
      let batches = 0
      k.group.traverseVisible((obj) => {
        if (!(obj instanceof T.InstancedMesh)) return
        batches++
        assert.ok(obj.count <= obj.instanceMatrix.count)
        assert.ok(obj.instanceMatrix.array.every(Number.isFinite))
      })
      assert.ok(batches > 2 && batches <= 15)
    }
    assert.equal(m.status, 'won')
    assert.equal(ids.has('char_shiba_inu_rigged'), q === 'high')
    assert.equal(ids.has('Gallop'), q === 'high')
    b.dispose?.()
    assert.equal(k.scene.fog, null)
    assert.equal(m.view.stretch, 1)
    assert.equal(unit.getAttribute('color'), undefined)
    m.lite(c, 100)
  }
  assert.ok(can.toBuffer('image/png').length > 10000)
})

test('harvest • direct fallback supports a complete playable run with motion reduction', () => {
  const ctx = mockCtx('harvest', 2, 34491)
  ctx.reduce = true
  ctx.quality = 'low'
  const mode = create(ctx)
  const canvas = createCanvas(720, 1280),
    c = canvas.getContext('2d') as unknown as Canvas
  mode.lite(c, 0)
  for (let n = 0; n < 135 * 60 && mode.status === 'playing'; n++) {
    mode.pilot()
    mode.update(1 / 60)
    if (n % 137 === 0) mode.lite(c, n / 60)
  }
  assert.equal(mode.status, 'won')
  assert.equal(mode.progress, 1)
})

test('harvest • kitchen adds two spaces per level before crew doubling and leaves daily play identical', () => {
  const ctx = mockCtx('harvest', 137)
  for (const kitchen of [0, 1, 5, 10, 20, NaN]) {
    const m = new Valley({ ...ctx, kitchen })
    assert.equal(m.capacity, m.plan.bag + 2 * (Number.isFinite(kitchen) ? Math.min(10, kitchen) : 0))
  }
  const s = new Valley({ ...ctx, kitchen: 10 })
  until(s, () => s.capacity > s.plan.bag + 20)
  assert.equal(s.limit, 72)
  assert.equal(s.use('smash'), true)
  const resumed = restore(s)
  assert.equal(resumed.limit, 144)
  assert.equal(resumed.capacity, 72)
  play(resumed, 140, 30)
  assert.equal(resumed.status, 'won')
  ctx.level.channel = 'daily'
  const daily = new Valley(ctx),
    withBonus = new Valley({ ...ctx, kitchen: 10 })
  play(daily, 45, 30)
  play(withBonus, 45, 30)
  assert.equal(withBonus.pantry, 0)
  assert.equal(withBonus.capacity, daily.capacity)
  assert.deepEqual(withBonus.save(), daily.save())
})

test('harvest • doubled late-game inventory saves beyond 90 items and remains a single 45-tier visual tower', () => {
  const s = new Valley(mockCtx('harvest', 137))
  until(s, () => s.capacity > 36 && !s.rats.length && s.towers > 0)
  s.cancel()
  assert.equal(s.use('smash'), true)
  assert.equal(s.limit, 104)
  const side = Math.sign(s.pos.x)
  s.down({ x: 170, y: 821 })
  for (let f = 0; f < 12 * 60 && s.pack.length <= 92; f++) {
    const dx = side * 9 - s.pos.x,
      dz = (s.pos.z < -4 || Math.round(f / 180) % 2 ? 6 : -4) - s.pos.z
    const scale = 1 / Math.max(1, Math.hypot(dx, dz))
    s.move({ x: 170 + 75 * dx * scale, y: 821 + 67 * dz * scale })
    s.update(1 / 60)
  }
  assert.ok(s.pack.length > 90)
  const copy = restore(s)
  assert.deepEqual(copy.pack, s.pack)
  assert.equal(copy.stackCount, 45)
  assert.equal(copy.limit, 104)
})

test('harvest • real mascot, crowds, full settlements and peak deliveries fit all render tiers', async () => {
  const models = new URL('../assets/models/', import.meta.url)
  const catalog: Record<string, string> = {}
  for (const file of readdirSync(models)) catalog[file.replace(/\.(?:glb|bin)$/, '')] = file
  const bank = new AssetBank(
    catalog,
    null,
    async (_, file) => new Uint8Array(readFileSync(new URL(file, models))).buffer,
  )
  const limits = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }
  try {
    for (const quality of ['low', 'med', 'high'] as const) {
      await bank.ensure('harvest', quality)
      let peak = 0,
        draws = 0,
        bytes = 0
      for (const n of [1, 2, 3, 4, 8, 17, 104, 200]) {
        const ctx = mockCtx('harvest', n)
        ctx.quality = quality
        const boost = n === 2 || n === 3 || n === 17 || n === 200
        if (boost) ctx.kitchen = 10
        const stretch = boost || n === 104 ? 1.6 : 1
        const k = new Kit(720 * stretch, 1280, stretch, quality, bank)
        lights(k, 'harvest')
        const m = create(ctx),
          board = m.mount(k)
        let hero = false,
          carp = false,
          crowd = false,
          market = false,
          king = false
        for (let i = 0; i < 30 * 155 && m.status === 'playing'; i++) {
          if (boost && i === 80) {
            assert.ok(m.use('smash'))
            assert.ok(m.use('break'))
          }
          m.pilot()
          m.update(1 / 30)
          if (i % 8 !== 0) continue
          board.sync(i / 30, 8 / 30)
          k.tick(8 / 30)
          k.group.updateMatrixWorld(true)
          let triangles = 0,
            calls = 0
          k.group.traverseVisible((obj) => {
            if (!(obj instanceof T.Mesh)) return
            const geo = obj.geometry as T.BufferGeometry
            const count = obj instanceof T.InstancedMesh ? obj.count : 1
            if (!count) return
            hero ||= geo === bank.mascot?.low
            carp ||= obj.name === 'harvest-lantern-carp'
            crowd ||= obj.name === 'harvest-helpers' && count >= 3
            market ||= obj.parent?.name === 'harvest-stall'
            king ||= obj.name === 'harvest-rat-king'
            triangles += ((geo.index?.count ?? geo.getAttribute('position').count) * count) / 3
            calls += Array.isArray(obj.material) ? geo.groups.length : 1
          })
          peak = Math.max(peak, triangles)
          draws = Math.max(draws, calls)
          if (i % 80 === 0) bytes = Math.max(bytes, JSON.stringify(m.save()).length)
        }
        assert.equal(m.status, 'won', quality + ' #' + n)
        assert.ok(
          hero && carp && crowd && market && king,
          'missing visible actor ' + [quality, n, hero, carp, crowd, market, king].join('/'),
        )
        board.dispose?.()
        k.dispose()
      }
      const [tri, draw] = limits[quality]
      assert.ok(peak > 10000 && peak <= tri, quality + ' triangles ' + peak)
      assert.ok(draws >= 10 && draws <= draw, quality + ' calls ' + draws)
      assert.ok(bytes > 2500 && bytes < 48000, quality + ' save bytes ' + bytes)
      bank.releaseExcept('home')
    }
  } finally {
    bank.dispose()
  }
})

test('harvest • chapter art keeps costs, bodies, gestures and daily seeds independent from the seasonal switch', () => {
  const source = { ...makeLevel('harvest', 9, 15130), channel: 'campaign' as const }
  const base = generate(source)
  const silhouettes = new Set<number>()
  for (let i = 0; i < 4; i++) {
    const level = { ...source, stage: i * 5 + 5 }
    const plan = generate(level)
    assert.equal(plan.theme, seasonFor(level).index)
    assert.equal(plan.theme, i)
    assert.deepEqual({ ...plan, theme: base.theme }, base)
    const ctx = { ...mockCtx('harvest', 9, 15130), level }
    const g = create(ctx) as Mode & Valley
    const { k } = stage('high', 1)
    const scene = g.mount(k)
    scene.sync(0, 0)
    const trees = k.group.getObjectByName('harvest-prop_tree_snow') as T.InstancedMesh
    silhouettes.add(trees.geometry.index!.count)
    const marker = k.group.getObjectByName('harvest-lantern-carp') as T.Mesh
    assert.equal(marker.visible, true)
    const projected = g.project(marker.position.x, marker.position.z, marker.position.y)
    assert.ok(projected.y > 167 && projected.y < 421)
    const before = g.save()
    scene.sync(1.21, 0.016)
    assert.equal(g.clock, 0)
    assert.deepEqual(g.save(), before)
    scene.dispose?.()
  }
  assert.equal(silhouettes.size, 4)
  const fixed = { ...source, channel: 'daily' as const }
  assert.equal(generate({ ...fixed, stage: 711 }).theme, generate(fixed).theme)
})

test('harvest • first thaw opens the market and wakes lamps, guard waves leave the peripheral lantern visible, reduced motion holds its pose', () => {
  for (const quality of ['low', 'med', 'high'] as const) {
    const ctx = mockCtx('harvest', 3)
    ctx.quality = quality
    const game = create(ctx) as Mode & Valley
    const { k, ids } = stage(quality, 1)
    k.cub = (detail, paintable) => {
      ids.add(detail + (paintable ? '-painted' : '-fixed'))
      return kitten(detail, paintable)
    }
    const board = game.mount(k)
    board.sync(0, 0)
    assert.ok(ids.has('main-cat'))
    assert.ok(ids.has((quality === 'high' ? 'near' : quality === 'low' ? 'tiny' : 'far') + '-painted'))
    const fish = k.group.getObjectByName('harvest-lantern-carp') as T.Mesh
    const stall = k.group.getObjectByName('harvest-stall') as T.Group
    const floating = k.group.getObjectByName('harvest-festival-lanterns') as T.InstancedMesh
    const helpers = k.group.getObjectByName('harvest-helpers') as T.InstancedMesh
    const ground = k.group.getObjectByName('harvest-thaw') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    const before = fish.position.y
    assert.equal(stall.visible, false)
    assert.equal(floating.count, 0)
    assert.equal(ground.material.uniforms.uDistrict.value, 0)
    until(game, () => game.lit > 0 && game.clock - game.lit > 1.1)
    board.sync(game.clock, 1 / 60)
    assert.ok(fish.position.y > before + 0.5)
    assert.ok(stall.visible && helpers.count >= 4 && floating.count > 0)
    assert.ok(ground.material.uniforms.uRadius.value > 5)
    assert.ok(ground.material.uniforms.uDistrict.value > 0)
    const fixed = new T.Vector3(),
      later = new T.Vector3()
    ctx.reduce = true
    lanternPose(game, 0, fixed)
    lanternPose(game, 7, later)
    assert.equal(fixed.distanceTo(later), 0)
    ctx.reduce = false
    until(game, () => !!game.boss && game.clock - game.waveAt > 0.65)
    board.sync(game.clock, 1 / 60)
    assert.equal(fish.visible, true)
    assert.ok(fish.scale.x <= 0.65 && fish.scale.y <= 0.65)
    assert.ok(ground.material.uniforms.uDistrict.value >= 0.77)
    until(game, () => game.end === 'won' && game.ending > 0.65)
    board.sync(game.clock + game.ending, 1 / 60)
    assert.equal(fish.visible, true)
    play(game, 4, 60)
    assert.equal(game.status, 'won')
    board.dispose?.()
  }
})

test('harvest • tall boosted loads and the king leave a safe berth for the full carp silhouette', () => {
  for (const stretch of [1, 1.55]) {
    const ctx = mockCtx('harvest', 1)
    ctx.level = campaign(5)
    ctx.kitchen = 10
    const s = create(ctx) as Mode & Valley
    const { k } = stage('high', stretch)
    const b = s.mount(k)
    const fish = k.group.getObjectByName('harvest-lantern-carp') as T.Mesh
    const pos = fish.geometry.getAttribute('position')
    const point = new T.Vector3()
    let guard = false,
      tall = false
    for (let i = 0; i < 125 * 30 && s.status === 'playing'; i++) {
      if (i === 70) {
        s.use('smash')
        s.use('break')
      }
      s.pilot()
      s.update(1 / 30)
      b.sync(i / 30, 1 / 30)
      const { x, y } = s.project(fish.position.x, fish.position.z, fish.position.y)
      assert.ok(fish.visible && fish.scale.x <= 0.65 && fish.scale.y <= 0.65)
      assert.ok((x < 155 || x > 565) && y > 230 && y < 320)
      const outside = (u: number, v: number, h: number, a: number, r: number) => {
        const q = s.project(u, v, h)
        return Math.abs(x - q.x) > a || Math.abs(y - q.y) > r
      }
      assert.ok(outside(s.pos.x, s.pos.z, s.lift + 1.8, 154, 113))
      assert.ok(outside(shop.x, shop.z, 0, 156, 112))
      for (let j = 0; j < s.plan.pads.length; j++) {
        const p = s.plan.pads[j]
        if (j === 0 || s.available(j)) assert.ok(outside(p.x, p.z, 0.12, 139, 103))
      }
      if (s.boss) {
        guard = true
        assert.ok(outside(s.boss.x, s.boss.z, 2.23 + Math.sin(s.jump * Math.PI) * 2.54, 172, 176))
      }
      if (s.stackCount > 24) tall = true
      if (i % 15 === 0) {
        fish.updateMatrixWorld(true)
        let left = 720,
          right = 0,
          top = 1280,
          bottom = 0
        for (let j = 0; j < pos.count; j++) {
          point.fromBufferAttribute(pos, j).applyMatrix4(fish.matrixWorld).project(k.camera)
          const u = (1 + point.x) * 360,
            v = (1 - point.y) * 640
          left = Math.min(left, u)
          right = Math.max(right, u)
          top = Math.min(top, v)
          bottom = Math.max(bottom, v)
        }
        // Includes clearance for the shader's soft tail and bubble motion.
        assert.ok(left > 6 && right < 714 && top > 220 && bottom < 330)
        assert.ok(right - left > 42)
      }
    }
    assert.equal(s.status, 'won')
    assert.ok(tall && guard)
    b.dispose?.()
  }
})

test('harvest • shaded scenery retains a separate program, the crossing trail softens around the face', () => {
  const ctx = mockCtx('harvest', 4)
  const s = create(ctx) as Mode & Valley
  const { k } = stage('high', 1)
  const b = s.mount(k)
  b.sync(0, 0)
  const trees = k.group.getObjectByName('harvest-prop_tree_snow') as T.InstancedMesh
  const rat = k.group.getObjectByName('harvest-rat-king') as T.InstancedMesh
  assert.notEqual(trees.material, rat.material)
  const code = (material: T.Material) => {
    const shader = { vertexShader: '', fragmentShader: '#include <fog_fragment>' }
    material.onBeforeCompile(shader as Parameters<T.Material['onBeforeCompile']>[0], {} as T.WebGLRenderer)
    return shader.fragmentShader
  }
  assert.match(code(trees.material as T.Material), /sceneLuma/)
  assert.doesNotMatch(code(rat.material as T.Material), /sceneLuma/)
  const { x, y } = s.project(s.pos.x, s.pos.z - 0.25, s.lift + 1.82)
  assert.ok(b.guard && Math.abs(b.guard.x - x) < 1e-5 && Math.abs(b.guard.y - y) < 1e-5)
  assert.ok(actorOpacity(s, x, y) <= 0.15)
  assert.ok(actorOpacity(s, x - 155, y, x + 155, y) <= 0.15)
  assert.equal(actorOpacity(s, x - 188, y + 209, x + 175, y + 209), 1)
  b.dispose?.()
})

test('harvest • the same cash-out and crew missions pull the camera smoothly to .72 above 24 layers, with one MAX channel', () => {
  for (const hz of rates) {
    const ctx = mockCtx('harvest', 85)
    ctx.kitchen = 10
    let duplicates = 0
    ctx.fx.pop = (_x, _y, label) => {
      if (label === 'MAX') duplicates++
    }
    const s = new Valley(ctx)
    let tight = false,
      wide = false,
      transition = false,
      tall = 0,
      top = 1280
    const v = visual()
    for (let i = 0; i < 155 * hz && s.status === 'playing'; i++) {
      if (i === Math.round((80 * hz) / 30)) {
        assert.ok(s.use('smash'))
        assert.ok(s.use('break'))
      }
      const previous = s.zoom.x
      s.pilot()
      s.update(1 / hz)
      if (s.stackCount <= 24) {
        tight ||= s.zoom.x > 0.93
        continue
      }
      if (previous > 0.9 && s.zoom.x < previous) transition = true
      assert.ok(Math.abs(s.zoom.x - previous) < 0.11, 'abrupt camera')
      wide ||= Math.abs(s.zoom.x - 0.72) < 0.002
      tall = Math.max(tall, s.stackCount)
      stack(s, s.stackCount - 1, s.clock, v)
      const p = s.project(v.x, v.z, v.y + 0.32)
      top = Math.min(top, p.y)
      assert.ok(p.x >= 46 && p.x <= 675)
      assert.ok(s.project(s.pos.x, s.pos.z).y < 1030)
    }
    assert.equal(s.status, 'won')
    assert.ok(transition && wide && tight)
    assert.equal(tall, 45)
    assert.ok(top >= 205, 'hud clearance ' + top)
    assert.equal(duplicates, 0)
    // A standard bag reaches MAX without any power-up and no transient pop.
    const normal = new Valley({ ...ctx, level: makeLevel('harvest', 1), kitchen: 0 })
    until(normal, () => normal.pack.length === normal.limit, hz)
    assert.equal(duplicates, 0)
  }
})

test('harvest • sale units and real defeated raiders naturally fund the same storm without a pre-cast gift', () => {
  for (const hz of rates) {
    const ctx = mockCtx('harvest', 1)
    const s = new Valley(ctx)
    assert.equal(s.charge, 0)
    assert.equal(s.ultCooldown, 0)
    play(s, 4, hz, false)
    assert.equal(s.charge, 0)
    until(s, () => s.delivered > 0, hz)
    assert.equal(s.charge, s.delivered / s.plan.price / 64)
    const first = s.charge
    until(s, () => s.kills > 0, hz)
    assert.ok(s.charge >= first + 4 / 64)
    until(s, () => s.charge === 1, hz)
    assert.ok(s.remainingCost > 0, 'a charged cast is ready before the king')
    until(s, () => s.guarded, hz)
    const living = s.rats.filter((r) => r.health > 0 && !r.boss)
    const prior = s.kills,
      boss = s.boss!
    assert.ok(living.length > 0)
    assert.equal(s.charge, 1)
    assert.ok(s.use('smash'))
    assert.equal(s.charge, 0)
    assert.equal(s.kills, prior + living.length)
    assert.ok(living.every((r) => r.health === 0))
    assert.equal(s.guarded, false)
    assert.equal(boss.health, boss.max - Math.ceil(boss.max * 0.25))
    assert.equal(s.helperPower, 45)
    assert.equal(s.shield, 5)
    assert.ok(Math.abs(s.ultCooldown - 18) < 1e-7)
    assert.equal(s.canUse('smash'), false)
    assert.equal(s.use('smash'), false)
    assert.equal(s.charge, 0)
    const copy = restore(s)
    assert.equal(copy.ultCooldown, s.ultCooldown)
    assert.equal(copy.charge, 0)
    assert.equal(copy.shield, s.shield)
    assert.equal(copy.boss!.health, boss.health)
    assert.equal(copy.use('smash'), false)
    play(copy, 40, hz)
    assert.equal(copy.status, 'won')
  }
})

test('harvest • five seconds of camp protection, then damage resumes even while the helpers are active', () => {
  for (const hz of rates) {
    const s = new Valley(mockCtx('harvest', 2))
    until(s, () => !!s.boss, hz)
    s.cancel()
    s.down({ x: 170, y: 701 })
    s.move({ x: 170, y: 798 })
    for (let i = 0; i < 30 * hz && s.hp > 99.9; i++) s.update(1 / hz)
    assert.ok(s.hp < 100 && s.boss!.health > s.boss!.max * 0.75)
    assert.equal(s.charge, 1)
    const hp = s.hp
    assert.ok(s.use('smash'))
    play(s, 4.8, hz, false)
    assert.equal(s.hp, hp)
    assert.ok(s.shield > 0)
    play(s, 0.42, hz, false)
    assert.equal(s.shield, 0)
    assert.ok(s.hp < hp)
    assert.ok(s.helperPower > 39)
    assert.ok(s.ultCooldown > 12)
  }
})

test('harvest • a storm can trigger the second phase but does not erase its fresh guard ring', () => {
  const s = new Valley(mockCtx('harvest', 2))
  until(s, () => !!s.boss && s.boss.health < 0.7 * s.boss.max && !s.guarded)
  const before = s.boss!.health
  assert.ok(s.use('smash'))
  assert.ok(s.boss!.health <= s.boss!.max * 0.5)
  assert.equal(s.boss!.health, before - Math.ceil(s.boss!.max * 0.25))
  assert.equal(s.guarded, true)
  assert.equal(s.rats.filter((r) => r.health && !r.boss).length, s.plan.guards)
  assert.equal(s.charge, 0)
  assert.equal(s.leapAt, s.clock)
  play(s, 45)
  assert.equal(s.status, 'won')
})

test('harvest • beacon charge and cooldown, daily neutrality and old or malformed save fields', () => {
  const ctx = mockCtx('harvest', 4)
  ctx.boosts = {
    extraCats: 5,
    rankRate: 1,
    maxHp: 150,
    heal: 50,
    damage: 1.6,
    columns: 2,
    armor: 3,
    charge: 0.4,
    cooldown: 0.7,
  }
  const s = new Valley(ctx)
  assert.equal(s.charge, 0.4)
  assert.ok(s.use('smash'))
  assert.equal(s.ultCooldown, 12.6)
  play(s, 7, 60, false)
  const m = restore(s)
  assert.ok(Math.abs(m.ultCooldown - 5.6) < 1e-6)
  play(m, 5.6, 60, false)
  assert.equal(m.ultCooldown, 0)
  assert.equal(m.canUse('smash'), true)
  const save = s.save()
  const { rain, ...old } = save
  assert.equal(restore(s, old).clock, s.clock)
  assert.equal(restore(s, { ...save, rain: [2, rain[1]] }).clock, 0)
  assert.equal(restore(s, { ...save, rain: [0.2, s.clock + 1] }).clock, 0)
  ctx.level.channel = 'daily'
  const daily = new Valley(ctx)
  assert.equal(daily.charge, 0)
  assert.ok(daily.use('smash'))
  assert.equal(daily.ultCooldown, 18)
})

test('harvest • rain appears in the fallback, stays clear of text and awards damage just once', () => {
  const ctx = mockCtx('harvest', 1)
  const s = create(ctx) as Mode & Valley
  const can = createCanvas(720, 1280)
  const c = can.getContext('2d') as unknown as Canvas
  until(s, () => s.guarded)
  assert.ok(s.use('smash'))
  const hp = s.boss!.health,
    kills = s.kills
  play(s, 0.28)
  const before = s.save()
  s.lite(c, s.clock)
  const pixels = can.toBuffer('image/png')
  ctx.reduce = true
  s.lite(c, s.clock)
  assert.notDeepEqual(pixels, can.toBuffer('image/png'))
  assert.deepEqual(s.save(), before)
  assert.equal(s.kills, kills)
  assert.ok(s.boss!.health <= hp)
})

test('harvest • sparks pool dynamically expands when quality upgrades from low and shrinks back on low', () => {
  const ctx = mockCtx('harvest', 1)
  ctx.quality = 'low'
  const s = new Valley(ctx)
  assert.equal(s.sparks.length, 48)
  ctx.quality = 'high'
  s.update(1 / 60)
  assert.equal(s.sparks.length, 120)
  play(s, 6, 30)
  assert.equal(s.sparks.length, 120)
  assert.ok(s.sparks.some((m) => m.life > 0))
  ctx.quality = 'low'
  s.update(1 / 60)
  assert.equal(s.sparks.length, 48)
  ctx.quality = 'med'
  s.update(1 / 60)
  assert.equal(s.sparks.length, 120)
})
