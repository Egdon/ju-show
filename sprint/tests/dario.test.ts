import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { AssetBank } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { darioMesh } from '../src/world/dario'
import { create } from '../src/modes/gate'
import { mockCtx } from '../src/core/config'
import { campaign } from '../src/campaign/director'

async function playerBank() {
  const { resources } = await import(new URL('../tools/catalog.mjs', import.meta.url).href)
  const files: Record<string, string> = {}
  for (const row of await resources('web', false)) files[row.id] = 'assets/' + row.source
  assert.equal(files.dario, 'assets/actors/dario.bin')
  for (const legacy of ['mochi', 'hero_emperor_cat', 'tex_hero_emperor_albedo'])
    assert.equal(files[legacy], undefined)
  return new AssetBank(files, null, async (_, path) => new Uint8Array(readFileSync(path)).buffer)
}

test('Dario / belly, sleeves and legs form one closed surface at every detail level', async (t) => {
  const bank = await playerBank()
  t.after(() => bank.dispose())
  await bank.ensure('gate')
  const k = new Kit(720, 1280, 1, 'high', bank)
  for (const detail of ['high', 'med', 'low', 'mini', 'tiny'] as const) {
    const g = darioMesh(k, detail)
    const paint = g.getAttribute('paint')
    const indices = g.index!.array
    const neighbors = new Map<number, number[]>()
    const edges = new Map<number, number>()
    const limbs = new Set<number>()
    for (let i = 0; i < indices.length; i += 3) {
      if (paint.getW(indices[i]) !== 0) continue
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j], b = indices[i + (j + 1) % 3]
        assert.equal(paint.getW(a), 0)
        assert.ok(paint.getY(a) + paint.getZ(a) <= 255)
        if (paint.getZ(a) > 0) limbs.add(paint.getX(a))
        const key = Math.min(a,b) * paint.count + Math.max(a,b)
        edges.set(key, (edges.get(key) ?? 0) + 1)
        if (!neighbors.has(a)) neighbors.set(a, [])
        neighbors.get(a)!.push(b)
      }
    }
    assert.deepEqual(limbs, new Set([5, 6, 11, 12]))
    for (const count of edges.values()) assert.equal(count, 2, detail + ' exposed edge')
    const visited = new Set([indices[0]])
    for (const v of visited) for (const other of neighbors.get(v)!) visited.add(other)
    assert.equal(visited.size, neighbors.size, detail + ' disconnected limb')
  }
  k.dispose()
})

test('Dario / low belly and gradual shoulder and hip weights survive mesh reduction', async (t) => {
  const bank = await playerBank()
  t.after(() => bank.dispose())
  await bank.ensure('gate')
  const k = new Kit(720, 1280, 1, 'high', bank)
  t.after(() => k.dispose())
  for (const detail of ['high', 'med', 'low', 'mini', 'tiny'] as const) {
    const g = darioMesh(k, detail)
    const p = g.getAttribute('position'), paint = g.getAttribute('paint')
    const weight = (i: number) => paint.getY(i) + paint.getZ(i)
    let bottom = Infinity, front = -Infinity, frontHeight = 0
    const blended = new Set<number>()
    for (let i = 0; i < p.count; i++) {
      if (paint.getW(i) !== 0) continue
      if (Math.abs(p.getX(i)) < .23) bottom = Math.min(bottom, p.getY(i))
      if (p.getZ(i) > front) {
        front = p.getZ(i)
        frontHeight = p.getY(i)
      }
      if (weight(i) > 32 && weight(i) < 223) blended.add(paint.getX(i))
    }
    assert.ok(bottom > .32 && bottom < .49, detail + ' belly clearance')
    assert.ok(frontHeight < 1.25 && frontHeight > .90, detail + ' height of fullest point')
    assert.deepEqual(blended, new Set([5, 6, 11, 12]), detail + ' torso to limb transitions')
    if (detail !== 'high') continue
    // No single edge on the hero should carry more than half the
    // transition between the torso and the arm or leg.
    const indices = g.index!.array
    for (let i = 0; i < indices.length; i += 3) {
      if (paint.getW(indices[i]) !== 0) continue
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j], b = indices[i + (j + 1) % 3]
        assert.ok(Math.abs(weight(a) - weight(b)) <= 128, 'abrupt joint deformation')
      }
    }
  }
})

test('Dario / the shipped turntable and the 23 runner slots keep their models on a quality change', async (t) => {
  const bank = await playerBank()
  t.after(() => bank.dispose())
  await bank.ensure('home')
  for (const quality of ['high', 'med', 'low'] as const) {
    bank.skinning = quality !== 'low'
    await bank.ensure('gate', quality)
    const k = new Kit(720, 1280, 1, quality, bank)
    const portrait = k.cat(true)
    const mesh = portrait.root.children[0] as T.Mesh
    assert.equal(mesh.name, 'Dario ' + quality)
    const g = create({ ...mockCtx('gate', 1), level: campaign(1), quality })
    const board = g.mount(k)
    for (let i = 0; i < 180; i++) {
      g.pilot()
      g.update(1 / 30)
      board.sync(g.clock, 1 / 30)
    }
    const captain = k.group.getObjectByName('Dario ' + quality) as T.Mesh
    assert.equal(captain.geometry, mesh.geometry)
    assert.notEqual(captain.material, mesh.material)
    const squad = k.group.getObjectByName('gate:gold squad') as T.InstancedMesh
    assert.equal(squad.count, 23)
    assert.equal(squad.geometry.name, quality === 'low' ? 'Dario tiny' : 'Dario mini')
    assert.equal(squad.geometry.userData.template, 'dario')
    const face = squad.material as T.ShaderMaterial
    assert.equal(face.uniforms.mood.value.w, 0, 'followers look straight ahead')
    assert.equal(face.defines.DARIO_FOLLOWER, 1, 'followers use painted glasses')
    assert.ok(squad.instanceMatrix.array.every(Number.isFinite))
    assert.ok(new Set(squad.instanceColor!.array).size > 3)
    assert.ok((k.group.getObjectByName('gate:gold guard') as T.InstancedMesh).count > 0)
    board.dispose?.()
    k.dispose()
    bank.trim()
  }
})

test('Dario / alternating foot contacts, planted steps, expressive arms and a return to standing', async (t) => {
  const bank = await playerBank()
  t.after(() => bank.dispose())
  await bank.ensure('gate')
  const k = new Kit(720, 1280, 1, 'high', bank)
  const rig = k.hero()!
  k.group.add(rig.root)
  const point = new T.Vector3()
  const dt = 1 / 120, pace = 3.8
  rig.drive(0, pace, false)
  let l = 0, r = 0, planted = 0, previous: T.Vector3 | undefined
  for (let i = 0; i <= 240; i++) {
    rig.pose(i * dt, 'run')
    const left = rig.anchor('foot_L', point).clone()
    const right = rig.anchor('foot_R', point)
    if (left.y > right.y + .15) l++
    if (right.y > left.y + .15) r++
    if (i > 80 && previous && Math.abs(left.y - .16) < 1e-6 && Math.abs(previous.y - .16) < 1e-6) {
      assert.ok(Math.abs(previous.z - left.z - pace * dt) < .001)
      planted++
    }
    previous = left
  }
  assert.ok(l > 10 && r > 10 && planted > 12)
  const raised = new Set<number>()
  for (let i = 1; i <= 120; i++) {
    rig.pose(2 + i * dt, 'wave')
    if (rig.anchor('hand_L', point).y > 2) raised.add(i)
  }
  assert.ok(raised.size > 30)
  assert.ok(Math.abs(rig.anchor('foot_L', point).y - .16) < 1e-4)
  assert.ok(Math.abs(rig.anchor('foot_R', point).y - .16) < 1e-4)
  k.dispose()
})
