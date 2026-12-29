import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as T from 'three'
import { Image } from '@napi-rs/canvas'
import { market } from '../src/world/market'
import { owned } from '../src/world/lifetime'
import { AssetBank, groups, playName, type Catalog } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { createCat } from '../src/world/cat'
import { lights, measures } from '../src/world/render'
import { modes, type Face } from '../src/core/types'
import { mockCtx } from '../src/core/config'
import { all } from '../src/core/all'
import { layout } from '../src/host'
async function make() {
  const files: Catalog = {}
  for (const file of readdirSync('assets/models'))
    files[file.replace(/\.(?:glb|bin)$/, '')] = 'assets/models/' + file
  const bank = new AssetBank(files, null, async (a, p) => new Uint8Array(readFileSync(p)).buffer)
  await Promise.all([...modes].map((id) => bank.ensure(id)))
  return bank
}
function stats(k: Kit) {
  let calls = 0,
    tris = 0
  k.group.updateMatrixWorld(true)
  k.group.traverseVisible((o) => {
    if (!(o instanceof T.Mesh)) return
    const n = o instanceof T.InstancedMesh ? o.count : 1
    if (!n) return
    if (o instanceof T.InstancedMesh)
      assert.ok(o.instanceMatrix.array.slice(0, 16 * n).every(Number.isFinite))
    assert.ok(o.matrixWorld.elements.every(Number.isFinite))
    tris += ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * n
    calls++
  })
  return { calls, tris }
}
test('geometry / all live and offline-only variants retain recorded clips and finite normalized coordinates', async () => {
  const b = await make()
  assert.ok(b.cache.size > 0)
  const manifest = JSON.parse(readFileSync('assets/models.json', 'utf8'))
  for (const m of manifest) {
    const item = b.cache.get(m.name)
    if (!item) {
      const reduced = b.geometry(m.name, true)
      assert.ok(reduced.index!.count > 0)
      for (const key of ['position', 'color', 'normal'])
        assert.ok(reduced.getAttribute(key).array.every(Number.isFinite))
      continue
    }
    assert.ok(!('parser' in item.model))
    assert.ok(owned(item.geo) && owned(item.low))
    assert.deepEqual(
      item.model.animations.map((a) => a.name),
      m.clips,
    )
    for (const mesh of [item.geo, item.low]) {
      assert.ok(mesh.index?.array.length)
      mesh.computeBoundingBox()
      assert.ok(Math.abs(mesh.boundingBox!.max.y - 1) < 0.001)
      assert.ok(Math.abs(mesh.boundingBox!.min.y) < 0.001)
      const pos = mesh.attributes.position
      for (const attr of ['color', 'position', 'normal']) {
        const data = mesh.attributes[attr]
        assert.equal(data.count, pos.count)
        assert.ok(data.array.every(Number.isFinite))
      }
    }
    assert.ok(item.low.index!.count <= item.geo.index!.count)
  }
  const boss = b.geometry('enemy_demon_boss_rigged')
  assert.ok(boss.boundingBox!.max.x < 1.2)
  assert.ok(b.geometry('enemy_rat_minion_rigged', true).index!.count <= 330)
  b.releaseExcept('screw')
  assert.ok([...b.cache.keys()].every((key) => key.startsWith('prop_') || groups.screw.includes(key)))
  assert.ok(groups.screw.every((id) => b.cache.has(id)))
  b.dispose()
  assert.equal(b.cache.size, 0)
})
test('actors / shared meshes have independent cloned bone state, crossfades and disposal', async () => {
  const bank = await make(),
    k = new Kit(720, 1280, 1, 'high', bank)
  const a = k.model('enemy_rat_minion_rigged'),
    b = k.model('enemy_rat_minion_rigged')
  k.group.add(a, b)
  k.action(a, 'run')
  k.action(b, 'RatArmature|Rat_Walk')
  assert.equal(playName('RatArmature|Rat_Attack'), 'attack')
  for (let i = 0; i < 10; i++) k.tick(0.033)
  const get = (obj: T.Group) => {
    const v: T.SkinnedMesh[] = []
    obj.traverse((o) => {
      if (o instanceof T.SkinnedMesh) v.push(o)
    })
    return v[0]
  }
  const x = get(a),
    y = get(b)
  assert.ok(x && y)
  assert.notEqual(x.skeleton, y.skeleton)
  assert.equal(x.geometry, y.geometry)
  assert.notDeepEqual(
    x.skeleton.bones.map((b) => b.quaternion.toArray()),
    y.skeleton.bones.map((b) => b.quaternion.toArray()),
  )
  k.action(a, 'Attack', 0.08, false)
  k.tick(0.04)
  k.action(a, 'Run', 0.08)
  k.tick(0.04)
  assert.ok(stats(k).calls > 0)
  k.dispose()
  assert.equal(k.actors.size, 0)
  assert.equal(k.scene.children.length, 0)
  bank.dispose()
})
test('art / all six expressions, reduced and full hero, no duplicate assets, real crown', async () => {
  const b = await make()
  const faces: Face[] = [
    'panic_roll',
    'smirk_scheming',
    'wronged_tears',
    'throne_rain',
    'berserk_redeye',
    'shades_jackpot',
  ]
  for (const q of ['low', 'high'] as const) {
    const k = new Kit(720, 1280, 1, q, b)
    const cat = createCat(k)
    k.group.add(cat.root)
    const visibility = new Set<string>()
    for (const [id, face] of faces.entries()) {
      cat.face(face)
      for (let i = 0; i < 32; i++) cat.pose(id * 0.8 + i * 0.025, face === 'throne_rain' ? 'happy' : 'idle')
      const flags: string[] = []
      cat.root.traverseVisible((o) => {
        if (o instanceof T.Group) flags.push(o.name)
      })
      const s = stats(k)
      assert.ok(s.tris > 3000)
      if (q === 'low') assert.ok(s.calls <= 17)
      if (face === 'shades_jackpot') assert.ok(flags.includes('Drop shades'))
      const tears = cat.root.getObjectByName('Watery eyes')
      if (face === 'wronged_tears') {
        assert.ok(flags.includes('Tear'))
        assert.ok(tears instanceof T.Mesh && tears.visible)
        assert.ok(tears.material.transparent && !tears.material.depthWrite)
        const drops = tears.geometry.getAttribute('drop')
        const phases = new Set<number>()
        for (let i = 0; i < drops.count; i++) if (drops.getX(i)) phases.add(drops.getY(i))
        assert.equal(phases.size, 4)
        assert.equal(tears.parent?.name, 'Head')
      } else if (tears) assert.equal(tears.visible, false)
      if (face === 'berserk_redeye') assert.ok(flags.includes('Hot eyes'))
      assert.ok(flags.includes('Crown'))
      visibility.add(flags.join())
    }
    assert.ok(visibility.size >= 5)
    k.dispose()
  }
  b.dispose()
})
test('art / five reusable material buckets and design-space projection under aspect changes', () => {
  const view = measures(layout({ width: 1024, height: 740, dpr: 1, top: 60, bottom: 17 }))
  assert.ok(view.stretch > 1)
  const k = new Kit(view.width, view.height, view.stretch)
  lights(k, 'screw')
  assert.ok(k.scene.children.some((o) => o instanceof T.HemisphereLight && o.intensity <= 0.85))
  assert.ok(k.scene.children.some((o) => o instanceof T.DirectionalLight && o.intensity >= 2.15))
  const mats = new Set<T.Material>()
  for (const kind of ['gold', 'gloss', 'matte', 'acrylic', 'jewel'] as const) {
    const a = k.mat(0x12ff33, kind)
    assert.equal(k.mat(0x12ff33, kind), a)
    mats.add(a)
  }
  assert.equal(mats.size, 5)
  k.angle(8, 19, 1480)
  for (const x of [45, 189, 595])
    for (const y of [210, 779, 987]) {
      const projected = k.project(k.point(x, y, 13))
      assert.ok(Math.hypot(projected.x - x, projected.y - y) < 1e-6)
    }
  k.dispose()
  assert.equal(k.stagePool.size, 0)
})
test('all six production low scenes, portrait and landscape, release all uploaded geometry', async () => {
  const b = await make()
  for (const id of modes)
    for (const wide of [false, true]) {
      const k = new Kit(wide ? 2018 : 720, 1280, wide ? 1.55 : 1, 'low', b)
      lights(k, id)
      const ctx = mockCtx(id, 2)
      ctx.quality = 'low'
      const g = all[id].create(ctx)
      const board = g.mount(k)
      const seen = new Set<T.BufferGeometry>()
      k.scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          const geo = o.geometry as T.BufferGeometry
          seen.add(geo)
          geo.addEventListener('dispose', () => seen.delete(geo))
        }
      })
      for (let j = 0; j < 90; j++) {
        g.pilot()
        g.update(1 / 30)
        board.sync(j / 30, 1 / 30)
        k.tick(1 / 30)
        if (j % 10 === 0) {
          const { calls, tris } = stats(k)
          assert.ok(calls <= 20, id + ' calls ' + calls)
          assert.ok(tris <= 25000, id + ' triangles ' + tris)
        }
      }
      board.dispose?.()
      k.dispose()
      assert.ok([...seen].every(owned), id + ' non-shared geometry retained')
    }
  b.dispose()
})

test('low / deferred animation data is promoted without changing the gameplay object', async () => {
  const files: Catalog = {}
  for (const file of readdirSync('assets/models'))
    files[file.replace(/\.(?:glb|bin)$/, '')] = 'assets/models/' + file
  const reads: string[] = []
  const b = new AssetBank(files, null, async (_, p) => {
    reads.push(p)
    return new Uint8Array(readFileSync(p)).buffer
  })
  await b.ensure('screw', 'low')
  assert.equal(b.ready('screw', 'low'), true)
  assert.equal(b.ready('screw', 'high'), false)
  assert.ok(!reads.some((p) => p.includes('redpanda')))
  await b.ensure('bus', 'low')
  assert.ok(reads.some((p) => p.includes('veh_car_suv_6seat.lod')))
  assert.ok(!reads.some((p) => p.includes('veh_car_suv_6seat.glb')))
  await b.ensure('bus', 'high')
  assert.ok(b.ready('bus', 'high'))
  assert.equal(b.geometry('veh_car_suv_6seat'), b.geometry('veh_car_suv_6seat', true))
  assert.ok(!reads.some((p) => p.includes('veh_car_suv_6seat.glb')))
  b.releaseExcept('home')
  assert.ok(!b.ready('bus', 'low'))
  b.dispose()
})

test('low / foreground monsters keep a distinct close mesh without loading skeletal clips', async () => {
  const files: Catalog = {}
  for (const file of readdirSync('assets/models'))
    files[file.replace(/\.(?:glb|bin)$/, '')] = 'assets/models/' + file
  const reads: string[] = []
  const b = new AssetBank(files, null, async (_, p) => {
    reads.push(p)
    return new Uint8Array(readFileSync(p)).buffer
  })
  await b.ensure('gate', 'low')
  const id = 'enemy_rat_minion_rigged'
  const first = b.geometry(id, true)
  assert.equal(b.ready('harvest', 'low'), false)
  await b.ensure('harvest', 'low')
  assert.equal(b.geometry(id, true), first)
  assert.ok(b.geometry(id).index!.count > first.index!.count * 3)
  assert.equal(b.ready('harvest', 'low'), true)
  b.releaseExcept('home')
  await b.ensure('rescue', 'low')
  assert.ok(b.geometry('enemy_serpent_boss_rigged').index!.count > 600 * 3)
  assert.ok(!reads.some((s) => s.includes('enemy_') && s.endsWith('.glb')))
  b.dispose()
})

function finishCatalog(inline = false) {
  const files: Catalog = {}
  for (const file of readdirSync('assets/textures').filter((name) => name.endsWith('.png'))) {
    const path = 'assets/textures/' + file
    files[file.slice(0, -4)] = inline
      ? 'data:image/png;base64,' + readFileSync(path).toString('base64')
      : path
  }
  return files
}

test('studio / native PNGs, independent UV transforms, material leases and GPU recovery', async () => {
  let decodes = 0
  const bank = new AssetBank(finishCatalog(), {
    createImage() {
      decodes++
      return new Image()
    },
  })
  await Promise.all([bank.art(), bank.art()])
  assert.equal(decodes, 10)
  const k = new Kit(720, 1280, 1, 'high', bank)
  for (const [kind, roughness] of [
    ['wood', 0.62],
    ['metal', 0.32],
    ['road', 0.78],
    ['tile', 0.48],
  ] as const) {
    const m = k.pbr(kind)
    assert.equal(m, k.pbr(kind))
    assert.ok(owned(m) && m instanceof T.MeshStandardMaterial)
    assert.equal(m.roughness, roughness)
    assert.equal(m.metalness, kind === 'metal' ? 0.65 : 0)
    assert.ok(m.map && m.normalMap && owned(m.map) && owned(m.normalMap))
    assert.equal(m.map.colorSpace, T.SRGBColorSpace)
    assert.equal(m.normalMap.colorSpace, T.NoColorSpace)
    for (const t of [m.map, m.normalMap]) {
      assert.equal(t.wrapS, T.RepeatWrapping)
      assert.equal(t.wrapT, T.RepeatWrapping)
      assert.ok(t.anisotropy > 1)
      assert.equal(t.image.width, 256)
      assert.equal(t.image.height, 256)
    }
  }
  const matte = k.mat(0xffcc33)
  assert.ok(matte.userData.shared)
  const wood = k.pbr('wood')
  const plank = k.pbr('wood', 0xfedcba, { repeatX: 3, repeatY: 2, vertexColors: true })
  assert.notEqual(plank.map, wood.map)
  assert.equal(plank.map!.source, wood.map!.source)
  assert.deepEqual(wood.map!.repeat.toArray(), [1, 1])
  assert.deepEqual(plank.normalMap!.repeat.toArray(), [3, 2])
  const group = new T.Group()
  group.add(new T.Mesh(new T.BoxGeometry(), plank), new T.Mesh(new T.BoxGeometry(), plank))
  k.group.add(group)
  k.batch(group)
  assert.equal(group.children.length, 1)
  const batch = group.children[0] as T.Mesh
  assert.equal(batch.material, plank)
  assert.equal(batch.geometry.attributes.uv.count, 48)
  const vinyl = k.pbr('vinyl')
  assert.equal(vinyl.normalScale.x, 0.18)
  assert.equal(vinyl.normalMap!.image.width, 128)
  const clear = k.pbr('acrylic')
  assert.equal(clear.normalMap, vinyl.normalMap)
  assert.equal(clear.opacity, 0.68)
  assert.ok(clear.transparent && !clear.depthWrite)
  assert.equal(k.pbr('acrylic', 0xffffff, { opacity: 0 }).opacity, 0)
  assert.ok(k.pbr('candy').roughness < vinyl.roughness)
  const clone = clear.clone()
  assert.equal(clone.onBeforeCompile, clear.onBeforeCompile)
  assert.equal(owned(clone), false)
  clone.dispose()
  const released = new Set<T.Texture>()
  for (const tx of [wood.map!, plank.map!, plank.normalMap!, vinyl.normalMap!])
    tx.addEventListener('dispose', () => released.add(tx))
  k.dispose()
  const next = new Kit(720, 1280, 1, 'low', bank)
  assert.equal(next.pbr('wood'), wood)
  next.dispose()
  assert.equal(released.size, 0)
  bank.releaseGPU()
  assert.equal(released.size, 4)
  const resumed = bank.texture('tex_vinyl_wood_albedo')
  assert.ok(resumed && resumed !== wood.map && resumed.image === wood.map!.image)
  assert.equal(decodes, 10)
  bank.dispose()
  assert.equal(bank.texture('tex_vinyl_wood_albedo'), null)
})

test('studio / browser data URLs and a bounded one-draw contact pass', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'Image')
  const bank = new AssetBank(finishCatalog(true), null)
  try {
    Object.defineProperty(globalThis, 'Image', { configurable: true, value: Image })
    await bank.art()
  } finally {
    if (saved) Object.defineProperty(globalThis, 'Image', saved)
    else Reflect.deleteProperty(globalThis, 'Image')
  }
  const k = new Kit(720, 1280, 1, 'low', bank)
  const pool = k.shadows(2)
  const { mesh } = pool
  assert.equal(mesh.parent, k.group)
  const m = mesh.material as T.MeshBasicMaterial
  assert.equal(m.map?.name, 'tex_contact_shadow')
  assert.equal(m.map!.image.width, 64)
  assert.equal(m.color.getHex(), 0x101b33)
  assert.ok(m.transparent && m.polygonOffset && !m.depthWrite)
  const alpha = mesh.geometry.getAttribute('shadowAlpha')
  const buffer = mesh.instanceMatrix.array
  pool.clear()
  pool.put(2, 3, -4, 7, 6, 0.25)
  pool.put(0, 1, 5, 3)
  pool.put(9, 9, 9, 9)
  pool.commit()
  assert.deepEqual(stats(k), { calls: 1, tris: 4 })
  assert.equal(alpha.getX(0), 0.25)
  assert.equal(buffer[0], 7)
  assert.equal(buffer[10], 6)
  assert.deepEqual(Array.from(buffer.slice(12, 15)), [2, 3, -4])
  assert.equal(buffer[26], 3)
  const version = mesh.instanceMatrix.version
  pool.clear()
  pool.commit()
  assert.equal(mesh.visible, false)
  pool.clear()
  pool.put(1, 2, 3, 4)
  pool.commit()
  assert.equal(mesh.instanceMatrix.array, buffer)
  assert.equal(mesh.geometry.getAttribute('shadowAlpha'), alpha)
  assert.equal(mesh.instanceMatrix.version, version + 1)
  k.dispose()
  bank.dispose()
})

test('studio / vinyl sweep is the default, seasonal markets keep their own lighting and meshes', async () => {
  const bank = await make()
  const level = mockCtx('gate', 1).level
  for (const scene of ['home', 'city', 'won', 'lost', 'gate', 'screw'] as const) {
    const k = new Kit(720, 1280, 1, 'low', bank)
    assert.equal(k.theme, 'vinyl')
    lights(k, scene)
    const sky = market(k, scene, level)
    const hemi = k.scene.children.find((o) => o instanceof T.HemisphereLight)
    assert.ok(hemi instanceof T.HemisphereLight)
    assert.equal(hemi.color.getHex(), 0xeef6ff)
    assert.equal(hemi.groundColor.getHex(), 0x8fa4c8)
    assert.deepEqual(stats(k), { calls: 1, tris: 2 })
    assert.match(sky.mesh.name, /Studio sweep/)
    const top = new T.Color().fromBufferAttribute(sky.mesh.geometry.attributes.color, 0).convertSRGBToLinear()
    assert.equal(top.getHex(), scene === 'gate' ? 0xb8d2e8 : scene === 'screw' ? 0x163244 : 0xcfe4ff)
    k.dispose()
    const seasonal = new Kit(720, 1280, 1, 'low', bank, 'seasonal')
    lights(seasonal, scene)
    const old = market(seasonal, scene, level)
    assert.match(old.mesh.name, /Lantern market/)
    assert.ok(stats(seasonal).tris > 200 && seasonal.group.getObjectByName('Cloud canal · sky'))
    assert.notEqual(sky.mesh.material, old.mesh.material)
    seasonal.dispose()
  }
  bank.dispose()
})

test('studio / the satin cape and gold piping form closed surfaces in both rig tiers', async () => {
  const bank = await make()
  for (const g of [bank.mascot!.high, bank.mascot!.low]) {
    const tags = g.attributes.plush,
      tri = g.index!
    const seams = new Map<number, number>()
    const fabrics = new Set<number>()
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3()
    for (let i = 0; i < tri.count; i += 3) {
      const ia = tri.getX(i),
        ib = tri.getX(i + 1),
        ic = tri.getX(i + 2)
      if (tags.getZ(ia) !== 20) continue
      const surface = tags.getX(ia)
      fabrics.add(surface)
      a.fromBufferAttribute(g.attributes.position, ia)
      b.fromBufferAttribute(g.attributes.position, ib)
      c.fromBufferAttribute(g.attributes.position, ic)
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-12)
      for (const [u, v] of [
        [ia, ib],
        [ib, ic],
        [ic, ia],
      ]) {
        assert.equal(tags.getZ(v), 20)
        assert.equal(tags.getX(v), surface)
        const edge = Math.min(u, v) * 65536 + Math.max(u, v)
        seams.set(edge, (seams.get(edge) ?? 0) + 1)
      }
    }
    assert.deepEqual(fabrics, new Set([3, 4]))
    assert.ok([...seams.values()].every((count) => count === 2))
  }
  bank.dispose()
})

test('studio / all kitten tiers retain the moving tail, inner ears, eye glints and toe pads', () => {
  const k = new Kit()
  for (const [detail, limit] of [
    ['near', 800],
    ['far', 330],
    ['tiny', 62],
  ] as const) {
    const mesh = k.cub(detail)
    const { bodyPart, color } = mesh.attributes
    const parts = new Set<number>(),
      pigments = new Set<number>()
    for (const i of mesh.index!.array) {
      parts.add(bodyPart.getX(i))
      pigments.add(new T.Color().fromBufferAttribute(color, i).getHex())
    }
    assert.ok(mesh.index!.count / 3 <= limit)
    assert.ok([1, 2, 3, 6].every((part) => parts.has(part)))
    assert.ok([0xff8092, 0xffffff, 0x210f29, 0xfff0d7].every((col) => pigments.has(col)))
    mesh.dispose()
  }
  k.dispose()
})

test('studio / RGB8 vinyl normal maps are continuous unit vectors and MEO2 dual-weight mascots decode cleanly', async () => {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas')
  const { MeshoptEncoder } = await import('meshoptimizer/encoder')
  const { readMascot } = await import('../src/world/mascot')
  await MeshoptEncoder.ready

  // Verify RGB8 normal maps are not quantized to <=256 palette entries and stay unit-length
  for (const [name, size] of [
    ['tex_vinyl_tile_normal.png', 256],
    ['tex_detail_micro_normal.png', 128],
  ] as const) {
    const img = await loadImage(readFileSync('assets/textures/' + name))
    assert.equal(img.width, size)
    assert.equal(img.height, size)
    const c = createCanvas(size, size).getContext('2d')
    c.drawImage(img, 0, 0)
    const px = c.getImageData(0, 0, size, size).data
    const unique = new Set<number>()
    let maxLenErr = 0
    for (let i = 0; i < px.length; i += 4) {
      unique.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
      const nx = (px[i] / 255) * 2 - 1,
        ny = (px[i + 1] / 255) * 2 - 1,
        nz = (px[i + 2] / 255) * 2 - 1
      maxLenErr = Math.max(maxLenErr, Math.abs(Math.hypot(nx, ny, nz) - 1))
    }
    assert.ok(unique.size > 512, name + ' appears palette-banded: ' + unique.size)
    assert.ok(maxLenErr < 0.08, name + ' non-unit normal err ' + maxLenErr.toFixed(4))
  }

  // Verify MEO2 v2 dual-weight seam mascot format round-trips cleanly
  const count = 3
  const rawV = Buffer.alloc(count * 16)
  for (let i = 0; i < count; i++) {
    const o = i * 16
    rawV.writeInt16LE(i * 1024, o)
    rawV.writeInt8(127, o + 8)
    rawV[o + 9] = 0 // material
    rawV[o + 10] = 240 // ao
    rawV[o + 11] = 13 // primary joint (sleeve)
    rawV[o + 12] = 0 // secondary joint (torso)
    rawV[o + 13] = 128 // 50% seam blend
  }
  const encV = MeshoptEncoder.encodeVertexBufferLevel(rawV, count, 16, 2, 0)
  const encI = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint16Array([0, 1, 2]).buffer), 3, 2)
  const hdr = Buffer.alloc(32)
  hdr.write('MEO2')
  ;[count, encV.length, 3, encI.length, 3, encI.length, 24].forEach((v, idx) => hdr.writeUInt32LE(v, 4 + idx * 4))
  const blob = Buffer.concat([hdr, encV, encI, encI])
  const kit = readMascot(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength))
  const seam = kit.high.getAttribute('seam')
  assert.ok(seam)
  assert.equal(seam.getX(0), 0)
  assert.equal(seam.getY(0), 128)
  kit.high.dispose()
  kit.low.dispose()
})

test('studio / remounting any mode on the same AssetBank never double-wraps leased shaders', async () => {
  const { all } = await import('../src/core/all')
  const { modes } = await import('../src/core/types')
  const { mockCtx } = await import('../src/core/config')
  const bank = await make()
  try {
    for (const id of modes) {
      await bank.ensure(id, 'high')
      for (let pass = 0; pass < 2; pass++) {
        const k = new Kit(720, 1280, 1, 'high', bank)
        lights(k, id)
        const mode = all[id].create({ ...mockCtx(id, 1), quality: 'high' })
        const board = mode.mount(k)
        board.sync(0, 0)
        k.group.traverse((o) => {
          if (!(o instanceof T.Mesh)) return
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          for (const m of mats) {
            if (!m || m.onBeforeCompile === T.Material.prototype.onBeforeCompile) continue
            const shader = {
              uniforms: {},
              vertexShader: '#include <begin_vertex>\n#include <project_vertex>\n',
              fragmentShader: '#include <fog_fragment>\n#include <dithering_fragment>\n',
            }
            m.onBeforeCompile(shader as any, null as any)
            for (const sym of ['varying float hitBit', 'uniform float uClock', 'uniform float uTime', 'varying vec2 vBoltXZ']) {
              const vc = shader.vertexShader.split(sym).length - 1
              const fc = shader.fragmentShader.split(sym).length - 1
              assert.ok(vc <= 1 && fc <= 1, `${id} pass ${pass} duplicate ${sym} (v=${vc}, f=${fc})`)
            }
          }
        })
        board.dispose?.()
        if ('dispose' in mode) mode.dispose?.()
        k.dispose()
      }
      bank.releaseExcept()
    }
  } finally {
    bank.dispose()
  }
})
