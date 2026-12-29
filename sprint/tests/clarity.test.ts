import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import * as T from 'three'
import { alignment } from '../tools/projection'
import { visibilityAt, JuiceController } from '../src/core/juice'
import { fitLabel, setLabelStretch } from '../src/paint'
import { Kit } from '../src/world/kit'
import { gateReflections } from '../src/modes/gate/light'
import { create } from '../src/modes/gate'
import { mockCtx } from '../src/core/config'
import type { Canvas } from '../src/core/types'
test('optics / latch matches the canvas in all views, including roll and two redraws at the same time', () => {
  for (const row of alignment()) {
    assert.equal(row.wrongPixels, 0)
    assert.equal(row.hudMismatches, 0)
    assert.equal(row.canvasMismatches, 0)
    assert.equal(row.float32Mismatches, 0)
    assert.ok(Math.max(row.maxError, row.maxGpu, row.maxHud) < 0.002)
  }
})
test('optics / wet glaze follows the closest rows, a colour reversal and a spent gate', () => {
  const run = create(mockCtx('gate', 1))
  const samples = Array.from({ length: 6 }, () => new T.Vector4())
  const panel = run.track.rows.find((t) => t.kind === 'gate' && t.hp > 0)!
  assert.ok(panel)
  run.time = panel.at - 0.11
  for (const a of run.track.rows) if (a.at < run.time) a.done = true
  gateReflections(run, samples)
  const pos = samples.findIndex((s) => s.w === -1)
  assert.ok(pos >= 0)
  const v = samples[pos].clone()
  panel.hp = 0
  gateReflections(run, samples)
  assert.equal(samples[pos].w, 1)
  assert.equal(samples[pos].x, v.x)
  panel.done = true
  gateReflections(run, samples)
  assert.ok(!samples.some((s) => s.x === v.x && s.y === v.y && s.z > 0))
})
test('optics / separate pooled buckets retain metallic vs enamel properties', () => {
  const kit = new Kit(),
    g = new T.Group()
  kit.group.add(g)
  for (const name of ['matte', 'gloss', 'gold', 'jewel'] as const)
    for (let i = 0; i < 3; i++) g.add(new T.Mesh(new T.BoxGeometry(), kit.mat('#f25137', name)))
  kit.batch(g)
  assert.equal(g.children.length, 4)
  assert.deepEqual(
    new Set(g.children.map((o) => (o as T.Mesh<T.BufferGeometry, T.Material>).material.userData.bucket)),
    new Set(['matte', 'gloss', 'gold', 'jewel']),
  )
  kit.dispose()
})
test('optics / warning lane and cat body attenuate particles and hold pending labels until the alert ends', () => {
  const area = { x: 155, y: 720, rx: 81, ry: 112, laneX: 490, laneY: 630, halfW: 92, halfH: 235 }
  assert.ok(visibilityAt(area, 189, 702) <= 0.15 && visibilityAt(area, 467, 849) <= 0.15)
  assert.equal(visibilityAt(area, 295, 360), 1)
  const fx = new JuiceController({
    sound() {},
    buzz() {},
    danger() {},
    reduce: () => false,
    quality: () => 'high',
    silent: () => false,
  })
  fx.pop(220, 348, '+123')
  const c = createCanvas(120, 120).getContext('2d') as unknown as Canvas
  let drawn = 0
  c.fillText = () => {
    drawn++
  }
  fx.warning = true
  for (let i = 0; i < 71; i++) {
    fx.tick(1 / 60)
    fx.draw(c, 720, 1280, area)
  }
  assert.equal(drawn, 0)
  fx.warning = false
  fx.tick(1 / 60)
  fx.draw(c)
  assert.ok(drawn > 0)
})
test('optics / labels shrink when necessary without flattening to less than 84 percent', () => {
  const c = createCanvas(128, 128).getContext('2d') as unknown as Canvas
  for (const f of [1, 1.24, 1.55]) {
    setLabelStretch(f)
    for (const width of [79, 103, 238]) {
      const s = '×123456789 AB'
      const m = fitLabel(c, s, 61, width)
      assert.ok(m.x >= 0.84 && m.size < 61)
      assert.ok(c.measureText(s).width * m.x <= width + 0.6)
    }
  }
  const orig = c.measureText.bind(c)
  let calls = 0
  c.measureText = ((t: string) => {
    calls++
    return orig(t)
  }) as typeof c.measureText
  setLabelStretch(1)
  fitLabel(c, '缓存测试 123', 32, 180)
  const first = calls
  assert.ok(first > 0)
  const cached = fitLabel(c, '缓存测试 123', 32, 180)
  assert.equal(calls, first)
  assert.ok(cached.size > 0 && cached.x >= 0.84)
  c.measureText = orig
  setLabelStretch(1)
})
