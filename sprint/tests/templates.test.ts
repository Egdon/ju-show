import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import * as T from 'three'
import { AssetBank } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { decodeTemplates } from '../src/world/templates'
import { all } from '../src/core/all'
import { modes } from '../src/core/types'
import { mockCtx } from '../src/core/config'
import { campaign } from '../src/campaign/director'
import { create } from '../src/modes/tower'
import { StoneField } from '../src/modes/rescue/flow'

function assets(bad = false) {
  const paths = Object.fromEntries(
    readdirSync('assets/models').map((file) => [file.replace(/\.(glb|bin)$/, ''), 'assets/models/' + file]),
  )
  const loaded: string[] = []
  const bank = new AssetBank(paths, null, async (_, path) => {
    if (path.includes('tower_fixtures')) {
      loaded.push(path)
      if (bad) return new ArrayBuffer(8)
    }
    return new Uint8Array(readFileSync(path)).buffer
  })
  return { bank, loaded }
}
test('blueprint / identical retries share only immutable plans, changed seed, route, or board has independent state', () => {
  for (const id of modes) {
    const ctx = mockCtx(id, 1)
    const x = all[id].create(ctx)
    const untouched = JSON.stringify(x.save())
    for (let i = 0; i < 133; i++) {
      x.pilot()
      x.update(1 / 30)
    }
    const retry = all[id].create(mockCtx(id, 1))
    assert.equal(JSON.stringify(retry.save()), untouched, id)
    assert.notEqual(retry, x, id)
    const initial = JSON.stringify(retry.save())
    for (let i = 0; i < 100; i++) {
      x.pilot()
      x.update(1 / 30)
    }
    assert.equal(JSON.stringify(retry.save()), initial, id)
    const higher = all[id].create(mockCtx(id, 2, ctx.level.seed + 1))
    const again = all[id].create(mockCtx(id, 1))
    assert.equal(JSON.stringify(again.save()), untouched, id)
    for (const m of [x, retry, higher, again]) if ('dispose' in m) m.dispose?.()
  }
  const a = new StoneField(140, 32)
  const before = a.x.slice()
  a.x.fill(0)
  assert.deepEqual(new StoneField(140, 32).x, before)
})
test('geometry / boot mesh matches all authored attributes, index buffers, material channels and dynamic inlays', () => {
  const report = execFileSync(process.execPath, ['--import', 'tsx', 'tools/scene-bake.ts', '--check'], {
    encoding: 'utf8',
  })
  assert.match(report, /Verified 10 tower templates/)
  assert.match(report, /Verified 3 gate templates/)
  const raw = readFileSync('assets/models/tower_fixtures.bin')
  assert.equal(decodeTemplates(new Uint8Array(raw).buffer).size, 10)
  for (const length of [4, 30, Math.floor(raw.length / 2), raw.length - 7]) {
    assert.throws(() => decodeTemplates(new Uint8Array(raw.subarray(0, length)).buffer))
  }
})
test('geometry / a missing kitten template keeps the formation usable and retries after memory pressure', async () => {
  const { bank } = assets()
  const path = bank.catalog.gate_fixtures
  bank.catalog.gate_fixtures = 'missing.bin'
  await bank.ensure('gate', 'low')
  assert.ok(bank.ready('gate', 'low'))
  for (const fallback of [true, false]) {
    if (!fallback) {
      bank.catalog.gate_fixtures = path
      bank.trim()
      assert.equal(bank.ready('gate', 'low'), false)
      await bank.ensure('gate', 'low')
    }
    const kit = new Kit(720, 1280, 1, 'low', bank)
    const board = all.gate.create(mockCtx('gate', 1)).mount(kit)
    board.sync(0, 0)
    const troop = kit.group.getObjectByName('gate:gold squad') as T.InstancedMesh
    assert.ok(troop.count > 0)
    assert.equal(troop.geometry.userData.template, fallback ? undefined : 'gate_fixtures')
    assert.equal(troop.geometry.getAttribute('color').itemSize, 4)
    board.dispose?.()
    kit.dispose()
    bank.trim('gate')
    assert.ok(bank.ready('gate', 'low'))
  }
  bank.dispose()
})
test('geometry / no template loads at boot, actual consumption in both low-tier first towers, version mismatch and damaged data fall back', async () => {
  for (const bad of [false, true]) {
    const { bank, loaded } = assets(bad)
    await bank.ensure('home', 'low')
    await bank.ensure('gate', 'low')
    assert.equal(loaded.length, 0)
    await Promise.all([bank.ensure('tower', 'low'), bank.ensure('tower', 'low')])
    assert.equal(loaded.length, 1)
    for (const tall of [false, true])
      for (const level of [mockCtx('tower', 1).level, campaign(12), mockCtx('tower', 7).level]) {
        const kit = new Kit(720, tall ? 1580 : 1280, 1, 'low', bank)
        const game = create({ ...mockCtx('tower', 1), level, quality: 'low' })
        const board = game.mount(kit)
        board.sync(0, 0)
        const sky = kit.group.getObjectByName('tower:sky') as T.Mesh
        assert.ok(sky.geometry.getAttribute('position').count > 100)
        assert.equal(sky.geometry.userData.template, !bad && level.index === 1 ? 'tower_fixtures' : undefined)
        board.dispose?.()
        kit.dispose()
      }
    bank.trim()
    await bank.ensure('tower', 'low')
    assert.equal(loaded.length, 2)
    bank.dispose()
  }
})

test('geometry / seven falling koi use one instanced draw with visible fins and disappear after the volley', async () => {
  const { bank } = assets()
  await bank.ensure('gate', 'low')
  const kit = new Kit(720, 1280, 1, 'low', bank)
  const mode = all.gate.create({ ...mockCtx('gate', 1), quality: 'low' })
  const board = mode.mount(kit)
  assert.ok(mode.use('smash'))
  for (let i = 0; i < 11; i++) {
    mode.update(1 / 30)
    board.sync(mode.clock, 1 / 30)
  }
  const koi = kit.group.getObjectByName('gate:festival-koi') as T.InstancedMesh
  assert.equal(koi.count, 7)
  assert.equal(koi.geometry.getAttribute('position').count, 96 * 3)
  assert.ok(koi.visible)
  for (let i = 0; i < 15; i++) {
    mode.update(1 / 30)
    board.sync(mode.clock, 1 / 30)
  }
  assert.equal(koi.count, 0)
  assert.equal(koi.visible, false)
  board.dispose?.()
  kit.dispose()
  bank.dispose()
})
