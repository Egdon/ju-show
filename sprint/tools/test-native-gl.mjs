import test from 'node:test'
import assert from 'node:assert/strict'
import { launch, platforms } from './device.mjs'
const ids = ['gate', 'screw', 'harvest', 'bus', 'rescue', 'tower']
function budgets(a, tag) {
  const r = a.stats()
  assert.deepEqual(a.logs, [], tag)
  assert.ok(r.calls > 0 && r.calls <= 20, tag + ' calls ' + r.calls)
  assert.ok(r.triangles > 0 && r.triangles <= 25000, tag + ' triangles ' + r.triangles)
  for (const v of a.trace.instances) {
    assert.ok(v.count > 0)
    if (v.transforms) assert.ok(v.transforms.every(Number.isFinite), 'finite ' + tag)
  }
  return r
}
async function enter(a, i) {
  a.tap(145, 1064)
  a.tick()
  a.tap(216 + (i % 2) * 287, 352 + 302 * Math.floor(i / 2))
  await a.settle()
  a.tick(2)
}
async function leave(a) {
  a.tap(57, 52)
  a.tick()
  a.tap(360, 793)
  await a.settle()
  a.tick(2)
}
for (const [channel, host] of platforms) {
  for (const backend of ['webgl2', 'angle']) {
    test(
      host + ' / ' + backend + ' low tier: real JS draw submissions for 6 modes under budget',
      async () => {
        const a = await launch(channel, host, backend)
        assert.ok(a.blits() > 0, a.logs.join('\n'))
        assert.equal(a.contexts[0][1].antialias, false)
        assert.equal(a.contexts.length, backend === 'webgl2' ? 1 : 2)
        if (backend === 'angle') assert.ok(a.trace.extensions.has('ANGLE_instanced_arrays'))
        budgets(a, 'home')
        for (let i = 0; i < 6; i++) {
          await enter(a, i)
          budgets(a, ids[i])
          assert.ok(a.trace.instances.length > 0, ids[i] + ' uses instances')
          assert.ok(a.surface.width <= 540)
          assert.ok(a.files.has('assets/models/mochi.bin'))
          assert.ok(!a.files.has('assets/models/char_kenney_cat.glb'))
          await leave(a)
        }
        assert.ok(a.trace.programs > 0)
        assert.deepEqual(
          a.queries,
          ids.slice(1).map((i) => 'pkg-' + i),
        )
        assert.ok(a.files.has('subpackages/rescue/assets/models/prop_rock_boulder.glb'))
        assert.ok(a.files.has('subpackages/bus/assets/models/veh_car_suv_6seat.lod'))
        assert.ok(!a.files.has('subpackages/screw/assets/models/char_redpanda_biped.glb'))
        assert.ok(!a.files.has('subpackages/rescue/assets/models/char_orange_fox_rigged.glb'))
      },
    )
  }
  test(
    host + ' / mid tier can be downgraded on a memory warning and handles orientation changes',
    async () => {
      const a = await launch(channel, host, 'webgl2', { mode: 'gate', level: 1 }, 2)
      assert.equal(a.contexts[0][1].antialias, false)
      a.resize({ width: 430, height: 910, dpr: 3, top: 71, bottom: 36 })
      a.tick()
      assert.ok(a.surface.width > 540)
      a.emit('MemoryWarning', { level: 10 })
      a.tick(2)
      assert.ok(a.surface.width <= 540 && a.screen.width <= 540)
      assert.equal(a.contexts.length, 1)
      assert.equal(a.contexts[0][1].antialias, false)
      budgets(a, 'warning')
      a.resize({ width: 844, height: 390, dpr: 2 })
      a.tick()
      assert.ok(a.surface.width <= 540)
      assert.ok(a.signals.some((e) => e.name === 'mem_warning'))
    },
  )
  test(
    host + ' / 30 switches keep native surface, stable hook counts and stable GL resource pool',
    async () => {
      const a = await launch(channel, host, 'webgl2')
      const counts = () => Object.values(a.events).map((s) => s.size)
      const before = counts(),
        stats = []
      let peak = 0
      for (let k = 0; k < 30; k++) {
        await enter(a, k % 6)
        budgets(a, 'switch ' + k)
        peak = Math.max(peak, a.stats().Buffer)
        await leave(a)
        const { Buffer, Texture, Program } = a.stats()
        stats.push([Buffer, Texture, Program])
        assert.deepEqual(counts(), before)
      }
      assert.equal(a.contexts.length, 1)
      assert.deepEqual(
        a.queries,
        ids.slice(1).map((i) => 'pkg-' + i),
      )
      assert.deepEqual(stats[5], stats.at(-1), JSON.stringify(stats))
      assert.ok(peak > 10)
    },
  )
}

for (const [channel, host] of platforms) {
  test(
    host + ' / high detail actor clips in all packages and appearance-preserving quality demotion',
    async () => {
      const a = await launch(channel, host, 'webgl2', {}, 1)
      for (let i = 0; i < 6; i++) {
        await enter(a, i)
        assert.ok(a.stats().calls > 0 && a.blits() > 0)
        assert.deepEqual(a.logs, [], ids[i])
        if (i === 1) assert.ok(a.files.has('subpackages/screw/assets/models/char_redpanda_biped.glb'))
        await leave(a)
      }
      await enter(a, 4)
      a.tap(180, 741)
      a.tick(5)
      a.emit('MemoryWarning', { level: 10 })
      a.tick(3)
      assert.equal(a.contexts.length, 1)
      assert.equal(a.contexts[0][1].antialias, true)
      budgets(a, 'rescue on memory warning')
      a.tap(57, 52)
      a.tick()
      assert.equal(a.state().checkpoint.state.field.size, 140)
    },
  )
}

for (const [channel, host] of platforms) {
  for (const backend of ['fallback', 'angle', 'webgl2']) {
    test(
      host + ' / ' + backend + ' home turntable, seasonal lantern light and return to the real campaign',
      async () => {
        const a = await launch(channel, host, backend)
        const before = a.state()
        assert.equal(a.files.has('assets/models/mochi.bin'), backend !== 'fallback')
        assert.ok(a.words.includes('桃花云港'))
        a.touch('Start', 348, 525)
        a.touch('Move', 549, 650)
        a.tick(3)
        a.touch('End', 355, 887)
        a.tick(6)
        assert.ok(a.words.includes('开始第1关'))
        assert.ok(a.words.includes('四季巡游'))
        a.tap(96, 368)
        a.tick(2)
        assert.ok(a.words.includes('鱼灯巡游'), a.words.join(','))
        for (let i = 0; i < 4; i++) {
          a.tap(111 + i * 166, 1043)
          a.tick(2)
          if (backend !== 'fallback') budgets(a, 'tour ' + i)
          assert.ok(a.words.includes('放天灯'))
        }
        a.tap(360, 1193)
        a.tick(3)
        assert.ok(a.words.includes('收天灯'))
        a.tap(65, 72)
        a.tick()
        assert.ok(a.words.includes('开始第1关'))
        assert.equal(a.state().campaignStage, before.campaignStage)
        assert.equal(a.state().runs, before.runs)
        assert.equal(a.state().fishCoins, before.fishCoins)
        assert.deepEqual(a.queries, [])
        assert.deepEqual(a.logs, backend === 'fallback' ? ['GL init: WebGL not available'] : [])
      },
    )
  }
}
