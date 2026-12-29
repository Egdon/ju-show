import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as T from 'three'
import { Image } from '@napi-rs/canvas'
import { Kit, disposeTree } from '../src/world/kit'
import { AssetBank, applyMatcap } from '../src/world/assets'
import { owned, shared } from '../src/world/lifetime'
import { market } from '../src/world/market'
import { makeLevel } from '../src/core/config'
function fixtures() {
  const rows = readdirSync('assets/models').map((v) => [v.replace(/\.(glb|bin)$/, ''), 'assets/models/' + v])
  return new AssetBank(Object.fromEntries(rows), null, async (a, p) => new Uint8Array(readFileSync(p)).buffer)
}
test('bank / separate owners, no parser retention, lazy GLB downgrade and final destruction', async () => {
  const b = fixtures()
  await b.ensure('rescue', 'high')
  const k = new Kit(720, 1280, 1, 'low', b)
  const low = b.mascot!.low
  const count = { n: 0 }
  low.addEventListener('dispose', () => count.n++)
  const c = k.cat()
  k.group.add(c.root)
  assert.equal((c.root.children[0] as T.Mesh).geometry, low)
  assert.equal(b.ready('rescue', 'low'), true)
  assert.ok(
    k.geometry('enemy_serpent_boss_rigged').index!.count <
      b.geometry('enemy_serpent_boss_rigged').index!.count,
  )
  for (const entry of b.cache.values()) assert.ok(!('parser' in entry.model))
  k.dispose()
  assert.equal(count.n, 0)
  b.dispose()
  assert.equal(count.n, 1)
})
test('bank / scene leases reuse materials while isolating simultaneous rig uniforms', async () => {
  const b = fixtures()
  await b.ensure('home')
  const rig = (k: Kit) => {
    const cat = k.cat()
    k.group.add(cat.root)
    return (cat.root.children[0] as T.Mesh).material as T.ShaderMaterial
  }
  const slot = () => new Kit(720, 1280, 1, 'low', b)
  const k = slot(),
    other = slot()
  const a = rig(k),
    d = rig(other)
  const m = market(k, 'home', makeLevel('gate', 1))
  assert.notEqual(a, d)
  assert.notEqual(a.uniforms.rig.value, d.uniforms.rig.value)
  assert.equal(owned(a), true)
  assert.ok(owned(m.mesh.material))
  const cap = applyMatcap(b, 1, 0xefd010)
  assert.ok(owned(cap))
  const old = a.uniforms.rig.value
  k.dispose()
  const next = slot()
  const actor = rig(next),
    n = market(next, 'home', makeLevel('gate', 2))
  assert.equal(actor, a)
  assert.notEqual(old, actor.uniforms.rig.value)
  assert.equal(n.mesh.material, m.mesh.material)
  n.update(1, 0.72, false)
  assert.equal(n.mesh.material.uniforms.lit.value, 0.72)
  assert.equal(applyMatcap(b, 1, 0xefd010), cap)
  next.dispose()
  other.dispose()
  b.dispose()
})
test('shared mesh / clones are local and batching releases only the local input', () => {
  const group = new T.Group(),
    base = shared(new T.BoxGeometry()),
    clone = base.clone()
  let keep = 0,
    drop = 0
  base.addEventListener('dispose', () => keep++)
  clone.addEventListener('dispose', () => drop++)
  group.add(new T.Mesh(base), new T.Mesh(clone))
  const k = new Kit()
  k.batch(group)
  assert.equal(keep, 0)
  assert.equal(drop, 1)
  disposeTree(group)
  k.dispose()
  base.dispose()
  assert.equal(keep, 1)
})
test('bank / texture anisotropy scales by quality tier (low: 1, med: 2, high: 4)', async () => {
  const png = 'assets/textures/tex_vinyl_wood_albedo.png'
  const b = new AssetBank(
    { tex_vinyl_wood_albedo: png, tex_contact_shadow: 'assets/textures/tex_contact_shadow.png' },
    { createImage: () => new Image() },
  )
  await b.art()
  const wood = b.texture('tex_vinyl_wood_albedo')!
  const shadow = b.texture('tex_contact_shadow')!
  assert.equal(wood.anisotropy, 4)
  assert.equal(shadow.anisotropy, 1)
  b.setQuality('med')
  assert.equal(wood.anisotropy, 2)
  assert.equal(b.texture('tex_vinyl_wood_albedo', 2, 2)!.anisotropy, 2)
  b.setQuality('low')
  assert.equal(wood.anisotropy, 1)
  assert.equal(b.texture('tex_vinyl_wood_albedo', 3, 1)!.anisotropy, 1)
  assert.equal(shadow.anisotropy, 1)
  b.dispose()
})
