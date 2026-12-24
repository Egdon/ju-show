import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as T from 'three'
import { AssetBank } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { createCat } from '../src/world/cat'
import type { CatRig, Face } from '../src/core/types'

async function modelBank() {
  const models = readdirSync('assets/models').map((name) => [
    name.replace(/\.(glb|bin)$/, ''),
    'assets/models/' + name,
  ])
  const bank = new AssetBank(
    Object.fromEntries(models),
    null,
    async (_, path) => new Uint8Array(readFileSync(path)).buffer,
  )
  await bank.ensure('home', 'low')
  assert.ok(bank.mascot)
  return bank
}
function joint(cat: CatRig, name: string) {
  const o = cat.root.getObjectByName(name)
  assert.ok(o, name)
  return o
}
function group(cat: CatRig, name: string) {
  const found: T.Object3D[] = []
  cat.root.traverse((o) => {
    if (o.name === name) found.push(o)
  })
  return found
}
function surface(cat: CatRig) {
  const body = cat.root.children[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  assert.ok(body.material instanceof T.ShaderMaterial)
  return body
}
function trim(cat: CatRig, allowWater = false) {
  const layers: T.Mesh[] = []
  cat.root.traverseVisible((o) => {
    if (o instanceof T.Mesh) layers.push(o)
  })
  const water = layers.filter((m) => m.name === 'Watery eyes')
  assert.equal(water.length, allowWater ? 1 : 0)
  const core = layers.filter((m) => m.name !== 'Watery eyes')
  assert.equal(core.length, 2)
  assert.equal(core[0].material, core[1].material)
  return { trim: core[1], water: water[0] }
}
const faces: Face[] = [
  'smirk_scheming',
  'shades_jackpot',
  'panic_roll',
  'wronged_tears',
  'berserk_redeye',
  'throne_rain',
]
test('emperor / full 24-joint gameplay faces keep geometry and animation budget on every tier', async () => {
  const bank = await modelBank()
  const memo = new Map<string, T.BufferGeometry>()
  for (const tier of ['low', 'med', 'high'] as const) {
    const kit = new Kit(720, 1280, 1, tier, bank),
      cat = kit.cat()
    kit.group.add(cat.root)
    const base = surface(cat),
      extras = trim(cat).trim
    assert.equal(base.geometry, bank.mascot!.low)
    assert.equal(base.material.uniforms.rig.value.length, 24 * 12)
    for (const [idx, expr] of faces.entries()) {
      cat.face(expr)
      for (let frame = 0; frame < 38; frame++) {
        cat.pose(
          idx + frame / 40,
          expr === 'wronged_tears' ? 'worried' : expr === 'throne_rain' ? 'happy' : 'idle',
        )
        const parts = trim(cat, expr === 'wronged_tears')
        const overlay = parts.trim
        assert.equal(overlay, extras)
        assert.equal(surface(cat), base)
        assert.ok(base.material.uniforms.rig.value.every(Number.isFinite))
        let submitted = 0
        for (const part of parts.water ? [base, overlay, parts.water] : [base, overlay]) {
          assert.ok(part.geometry.index)
          assert.equal(part.geometry.drawRange.count, Infinity)
          assert.equal(part.geometry.groups.length, 0)
          submitted += part.geometry.index.count / 3
        }
        assert.ok(submitted <= 10000, expr + ' ' + submitted)
      }
      const geom = extras.geometry
      if (memo.has(expr)) assert.equal(geom, memo.get(expr))
      else memo.set(expr, geom)
      for (const attr of Object.values(geom.attributes)) assert.ok(attr.array.every(Number.isFinite))
      const tags = geom.getAttribute('plush')
      const gold = Array.from({ length: tags.count }, (_, i) => tags.getZ(i) === 0 && tags.getX(i) === 14)
      assert.ok(gold.filter(Boolean).length > 200)
    }
    kit.dispose()
  }
  const portrait = new Kit(720, 1280, 1, 'high', bank)
  const cat = createCat(portrait)
  assert.equal(surface(cat).geometry, bank.mascot!.high)
  portrait.group.add(cat.root)
  portrait.dispose()
  bank.dispose()
})
test('emperor / shades settle and lift, tears are wide paired streams, the pupils themselves turn red', async () => {
  const bank = await modelBank(),
    kit = new Kit(720, 1280, 1, 'low', bank),
    cat = kit.cat()
  kit.group.add(cat.root)
  const uniforms = surface(cat).material.uniforms
  const pose = (base: number) => {
    for (let n = 1; n <= 30; n++) cat.pose(base + n / 60)
  }
  cat.face('shades_jackpot')
  cat.pose(1 / 60)
  assert.ok(uniforms.shadesLift.value > 0.8)
  pose(0)
  assert.ok(Math.abs(uniforms.shadesLift.value) < 0.03)
  cat.face('smirk_scheming')
  pose(0.5)
  assert.ok(uniforms.shadesLift.value > 0.95)
  const restCrown = joint(cat, 'Crown').position.y
  cat.face('panic_roll')
  pose(1)
  assert.ok(joint(cat, 'Crown').position.y > restCrown + 0.15)
  assert.ok(joint(cat, 'Pupil').scale.x < 0.4)
  cat.face('wronged_tears')
  pose(1.5)
  assert.ok(group(cat, 'Ear').every((ear) => Math.abs(ear.rotation.z) > 1))
  assert.ok(group(cat, 'Paw').every((paw) => Math.abs(paw.position.x) < 0.31))
  const first = joint(cat, 'Paw').position.clone()
  cat.pose(2.04, 'worried')
  assert.ok(joint(cat, 'Paw').position.distanceTo(first) > 0.005)
  const waterMesh = trim(cat, true).water
  assert.ok(waterMesh)
  const g = waterMesh.geometry,
    p = g.getAttribute('position'),
    drops = g.getAttribute('drop')
  assert.ok(drops)
  let crescents = 0,
    leftBeads = 0,
    rightBeads = 0
  for (let i = 0; i < p.count; i++) {
    const sideDrop = drops.getX(i)
    if (sideDrop === 0) crescents++
    else if (sideDrop < 0) leftBeads++
    else rightBeads++
  }
  assert.ok(crescents > 40 && leftBeads > 20 && rightBeads > 20)
  cat.face('berserk_redeye')
  pose(2.1)
  assert.equal(uniforms.fury.value, 1)
  const eyes = group(cat, 'Hot eyes')
  assert.equal(eyes.length, 2)
  assert.ok(eyes.every((eye) => eye.parent?.name === 'Eye' && eye.children.length === 0))
  assert.equal(joint(cat, 'Grin').visible, false)
  assert.equal(trim(cat).trim.parent?.name, 'Roar')
  assert.equal(uniforms.rig.value[21 * 12], 0)
  kit.dispose()
  bank.dispose()
})
test('emperor / impulses lift both paws, release the crown and conserve body volume', async () => {
  const bank = await modelBank(),
    kit = new Kit(720, 1280, 1, 'high', bank)
  for (const kind of ['fire', 'jump', 'evolve', 'core'] as const) {
    const actor = kit.cat(),
      idle = kit.cat()
    kit.group.add(actor.root, idle.root)
    assert.ok(actor.impulse)
    actor.impulse(kind)
    actor.pose(1 / 60)
    idle.pose(1 / 60)
    if (kind === 'fire') {
      const rest = group(idle, 'Paw')
      assert.ok(group(actor, 'Paw').every((paw, i) => paw.position.y > rest[i].position.y + 0.05))
    } else {
      assert.ok(joint(actor, 'Crown').position.y > joint(idle, 'Crown').position.y + 0.05)
      assert.ok(joint(actor, 'Spine').scale.y < 0.87)
    }
    let stretch = 0
    for (let frame = 2; frame <= 75; frame++) {
      actor.pose(frame / 60)
      idle.pose(frame / 60)
      const { x, y, z } = joint(actor, 'Spine').scale
      assert.ok(Math.abs(x * y * z - 1) < 0.00001)
      stretch = Math.max(stretch, y)
    }
    if (kind !== 'fire') assert.ok(stretch > 1.08)
    assert.ok(joint(actor, 'Crown').position.distanceTo(joint(idle, 'Crown').position) < 0.001)
  }
  kit.dispose()
  bank.dispose()
})
