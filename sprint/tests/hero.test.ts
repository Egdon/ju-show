import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as T from 'three'
import { Image } from '@napi-rs/canvas'
import { AssetBank } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { heroAtlas, heroModel } from '../src/world/hero'
import { create } from '../src/modes/gate'
import { mockCtx } from '../src/core/config'
import { campaign } from '../src/campaign/director'
import type { CatPose, HeroRig, Quality } from '../src/core/types'

const plushName = 'Orange mochi · 24 joints'

function bank(broken?: 'model' | 'atlas', held?: Promise<void>, onModel?: () => void) {
  const files: Record<string, string> = Object.fromEntries(
    readdirSync('assets/models').map((f) => [f.replace(/\.(glb|bin)$/, ''), 'assets/models/' + f]),
  )
  files[heroAtlas] = 'assets/textures/' + (broken === 'atlas' ? 'absent' : heroAtlas) + '.jpg'
  return new AssetBank(files, { createImage: () => new Image() }, async (_, path) => {
    if (path.includes(heroModel)) {
      onModel?.()
      await held
      if (broken === 'model') return new ArrayBuffer(12)
    }
    return new Uint8Array(readFileSync(path)).buffer
  })
}
async function ready(t: TestContext, quality: Quality = 'high') {
  const b = bank()
  await b.ensure('gate', quality)
  t.after(() => b.dispose())
  return b
}
const skinned = (root: T.Object3D) => {
  const out: T.SkinnedMesh[] = []
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) out.push(o)
  })
  return out
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 40))

test('hero / loads for the gate only and leaves with the gate assets', async (t) => {
  const b = bank()
  t.after(() => b.dispose())
  for (const mode of ['home', 'rescue', 'tower'] as const) {
    await b.ensure(mode)
    assert.equal(b.hero, undefined, mode)
  }
  assert.equal(b.ready('gate', 'high'), false)
  await b.ensure('gate')
  assert.ok(b.hero)
  assert.equal(b.ready('gate', 'high'), true)
  assert.equal(b.hero.runSpeed, 5.1)
  let freed = 0
  for (const mesh of skinned(b.hero.scene)) mesh.geometry.addEventListener('dispose', () => freed++)
  b.transition('gate', 'high')
  assert.ok(b.hero)
  assert.equal(freed, 0)
  b.transition('home', 'high')
  assert.equal(b.hero, undefined)
  assert.equal(freed, 4)
  assert.equal(b.texture(heroAtlas), null)
  await b.ensure('gate')
  assert.ok(b.hero)
  b.releaseGPU()
  assert.equal(b.hero, undefined)
})

test('hero / a second visit reuses the parsed captain until memory runs short', async (t) => {
  let reads = 0
  const b = bank(undefined, undefined, () => reads++)
  t.after(() => b.dispose())
  await b.ensure('gate')
  const geometry = skinned(b.hero!.scene)[0].geometry
  const clips = b.hero!.clips
  const atlas = b.hero!.atlas
  b.transition('home', 'high')
  await b.ensure('gate')
  assert.equal(reads, 1)
  assert.equal(skinned(b.hero!.scene)[0].geometry, geometry)
  assert.equal(b.hero!.clips, clips)
  // the picture and its GPU copy were dropped, so a fresh texture is bound
  assert.notEqual(b.hero!.atlas, atlas)
  assert.equal(b.hero!.atlas, b.texture(heroAtlas))
  // the path of a memory warning
  b.releaseExcept('home', 'high')
  await b.ensure('gate')
  assert.equal(reads, 2)
  assert.notEqual(skinned(b.hero!.scene)[0].geometry, geometry)
})

test('hero / a load that outlives the gate is dropped, and coming back keeps it', async (t) => {
  for (const back of [false, true]) {
    let open!: () => void
    const b = bank(undefined, new Promise<void>((resolve) => (open = resolve)))
    t.after(() => b.dispose())
    const first = b.ensure('gate')
    await pause()
    b.transition('home', 'high')
    const second = back ? b.ensure('gate') : undefined
    await pause()
    open()
    await Promise.all([first, second])
    assert.equal(!!b.hero, back)
    assert.equal(!!b.texture(heroAtlas), back)
    assert.equal(b.ready('gate', 'high'), back)
  }
})

test('hero / a damaged model or atlas leaves the plush cat on the road', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  for (const broken of ['model', 'atlas'] as const) {
    const b = bank(broken)
    await b.ensure('gate')
    assert.equal(b.hero, undefined, broken)
    assert.equal(b.ready('gate', 'high'), true, broken)
    const k = new Kit(720, 1280, 1, 'high', b)
    assert.equal(k.hero(), undefined)
    const g = create(mockCtx('gate', 1))
    const board = g.mount(k)
    for (let i = 0; i < 30; i++) {
      g.pilot()
      g.update(1 / 30)
      board.sync(g.clock, 1 / 30)
    }
    assert.ok(k.group.getObjectByName(plushName), broken)
    board.dispose?.()
    k.dispose()
    b.dispose()
  }
  assert.equal(warn.mock.callCount(), 2)
})

test('hero / a renderer that cannot skin never loads it and keeps the plush cat', async (t) => {
  const b = bank()
  t.after(() => b.dispose())
  b.skinning = false
  await b.ensure('gate', 'low')
  assert.equal(b.hero, undefined)
  assert.equal(b.ready('gate', 'low'), true)
  const k = new Kit(720, 1280, 1, 'low', b)
  const board = create(mockCtx('gate', 1)).mount(k)
  board.sync(0, 0)
  assert.ok(k.group.getObjectByName(plushName))
  board.dispose?.()
  k.dispose()
})

test('hero / equipped accessories survive the run and reset on the next mount at every detail level', async (t) => {
  const b = await ready(t)
  for (const tier of ['low', 'med', 'high'] as const) {
    function outfit(skin: number) {
      const k = new Kit(720, 1280, 1, tier, b)
      k.skin = skin
      const rig = k.hero()!
      k.group.add(rig.root)
      const part = (name: string) => rig.root.getObjectByName(name)!
      const body = part('hero_' + tier) as T.SkinnedMesh
      const shades = part('hero_shades')
      rig.drive(0, 5.9, false)
      rig.pose(0, 'run')
      rig.pose(0.1, 'run')
      const result = {
        costume: (body.material as T.ShaderMaterial).uniforms.costume.value,
        glasses: shades.visible,
        crown: part('crown').scale.x,
        medal: part('medal').scale.x,
        cape: part('cape_L_1').position.x - part('cape_R_1').position.x,
      }
      rig.face('panic_roll')
      for (let i = 2; i <= 5; i++) rig.pose(i / 10, 'run')
      assert.equal(shades.visible, false, 'leave the panic expression visible')
      rig.face('shades_jackpot')
      rig.pose(0.6, 'happy')
      assert.ok(shades.visible, 'every outfit keeps the victory glasses')
      k.dispose()
      return result
    }
    const plain = outfit(0)
    assert.equal(plain.glasses, false)
    assert.ok(outfit(2).glasses)
    assert.ok(outfit(3).medal > plain.medal)
    const cape = outfit(5)
    assert.ok(cape.cape > plain.cape && cape.costume === 5)
    const royal = outfit(7)
    assert.ok(royal.crown > plain.crown && royal.costume === 7)
    assert.deepEqual(outfit(0), plain)
  }
})

test('hero / each tier draws its own mesh and survives every behaviour with finite bones', async (t) => {
  const b = await ready(t)
  // a clip that still names a removed mesh or a missing bone makes three complain
  const warn = t.mock.method(console, 'warn', () => {})
  const error = t.mock.method(console, 'error', () => {})
  const tiers = [
    ['high', 'hero_high', 28000],
    ['med', 'hero_med', 15000],
    ['low', 'hero_low', 8000],
  ] as const
  for (const [quality, name, limit] of tiers) {
    const k = new Kit(720, 1280, 1, quality, b)
    const rig = k.hero()!
    const meshes = skinned(rig.root)
    assert.deepEqual(meshes.map((m) => m.name).sort(), [name, 'hero_shades'].sort())
    const body = meshes.find((m) => m.name === name)!
    assert.ok(body.geometry.index!.count / 3 <= limit, quality)
    assert.equal((body.material as T.ShaderMaterial).uniforms.map.value, b.hero!.atlas)
    const uv = body.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++)
      assert.ok(uv.getX(i) > -0.001 && uv.getX(i) < 1.001 && uv.getY(i) > -0.001 && uv.getY(i) < 1.001)
    const poses: CatPose[] = ['idle', 'run', 'happy', 'idle', 'run']
    const paw = new T.Vector3()
    for (let i = 0; i < 300; i++) {
      rig.drive(Math.sin(i / 9), i % 120 < 100 ? 5.9 : 10, i > 200)
      if (i % 4 === 0) rig.impulse!('fire', 0.7)
      if (i === 60) rig.hit()
      if (i === 90) rig.impulse!('evolve')
      if (i === 150) rig.impulse!('core')
      if (i === 120) rig.face!('shades_jackpot')
      if (i === 180) rig.face!('panic_roll')
      rig.pose((i + 1) / 30, poses[Math.floor(i / 60)])
      rig.root.updateMatrixWorld(true)
      for (const bone of body.skeleton.bones)
        assert.ok(bone.matrixWorld.elements.every(Number.isFinite), quality + ' ' + bone.name + ' ' + i)
      assert.ok(rig.anchor('hand_L', paw).toArray().every(Number.isFinite))
      assert.ok(Number.isFinite(rig.heading()))
    }
    rig.drive(NaN, NaN, false)
    rig.pose(NaN, 'run')
    rig.root.updateMatrixWorld(true)
    assert.ok(body.skeleton.bones.every((bone) => bone.matrixWorld.elements.every(Number.isFinite)))
    k.dispose()
  }
  assert.equal(warn.mock.callCount() + error.mock.callCount(), 0)
})

function run(rig: HeroRig, seconds: number, speed: number, from: number, each?: () => void) {
  const dt = 1 / 240
  let at = from
  for (let i = 0; i < seconds / dt; i++) {
    at += dt
    rig.drive(0, speed, false)
    rig.pose(at, 'run')
    rig.root.updateMatrixWorld(true)
    each?.()
  }
  return at
}

test('hero / a planted paw travels with the road at both road speeds and any scale', async (t) => {
  const b = await ready(t)
  for (const [speed, scale] of [
    [5.9, 0.57],
    [5.9, 0.7],
    [10, 0.66],
  ]) {
    const k = new Kit(720, 1280, 1, 'high', b)
    const rig = k.hero()!
    rig.root.scale.setScalar(scale)
    rig.root.rotation.y = Math.PI
    const foot = rig.root.getObjectByName('foot_L')!
    const trace: T.Vector3[] = []
    const start = run(rig, 1.5, speed, 0)
    run(rig, 1.2, speed, start, () => trace.push(foot.getWorldPosition(new T.Vector3())))
    const floor = Math.min(...trace.map((p) => p.y))
    const slides: number[] = []
    for (let i = 1; i < trace.length; i++)
      if (trace[i].y < floor + 0.02 * scale && trace[i - 1].y < floor + 0.02 * scale)
        slides.push((trace[i].z - trace[i - 1].z) * 240)
    slides.sort((p, q) => p - q)
    assert.ok(slides.length > 20, 'stance samples ' + slides.length)
    const median = slides[slides.length >> 1]
    assert.ok(Math.abs(median - speed) < speed * 0.12, [speed, scale, median.toFixed(2)].join(' '))
    k.dispose()
  }
})

test('hero / a hit gives a short flinch without tipping the running captain over', async (t) => {
  const b = await ready(t)
  for (const reduced of [false, true]) {
    const k = new Kit(720, 1280, 1, 'high', b)
    const runner = k.hero()!, struck = k.hero()!
    k.group.add(runner.root, struck.root)
    const peaks = { head: 0, chest: 0 }
    // Compare identical strides, so the normal waddle is not counted as recoil.
    for (let frame = -45; frame <= 24; frame++) {
      if (frame === 0) struck.hit()
      for (const rig of [runner, struck]) {
        rig.drive(0, 5.9, reduced)
        rig.pose((frame + 45) / 30, 'run')
      }
      for (const name of ['head', 'chest'] as const) {
        const a = runner.root.getObjectByName(name)!.getWorldQuaternion(new T.Quaternion())
        const z = struck.root.getObjectByName(name)!.getWorldQuaternion(new T.Quaternion())
        const degrees = T.MathUtils.radToDeg(a.angleTo(z))
        peaks[name] = Math.max(peaks[name], degrees)
        if (frame >= 22) assert.ok(degrees < 0.1, name + ' did not settle')
      }
    }
    for (const [name, peak] of Object.entries(peaks)) {
      assert.ok(peak > (reduced ? 1 : 5) && peak < (reduced ? 7 : 14), name + ' flinch ' + peak)
    }
    k.dispose()
  }
})

test('hero / victory brows curve up in the middle on all three meshes', async (t) => {
  const b = await ready(t)
  for (const tier of ['low', 'med', 'high']) {
    const body = b.hero!.scene.getObjectByName('hero_' + tier) as T.SkinnedMesh
    const { position, uv } = body.geometry.attributes
    const victory = body.geometry.morphAttributes.position[body.morphTargetDictionary!.shades_jackpot]
    // The brow swatch in hero_model.py, with glTF's top-down V axis.
    const brows: T.Vector3[][] = [[], []]
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) < 0.866 || uv.getX(i) > 0.928 || uv.getY(i) < 0.838 || uv.getY(i) > 0.89) continue
      const p = new T.Vector3().fromBufferAttribute(position, i)
      p.add(new T.Vector3().fromBufferAttribute(victory, i)).applyMatrix4(body.matrix)
      brows[Number(p.x > 0)].push(p)
    }
    for (const points of brows) {
      const { min, max } = new T.Box3().setFromPoints(points)
      const height = (region: number) => {
        const part = points.filter(p => Math.round((p.x - min.x) / (max.x - min.x) * 2) === region)
        return part.reduce((sum, p) => sum + p.y, 0) / part.length
      }
      assert.ok(height(1) > Math.max(height(0), height(2)) + 0.02, tier + ' victory arch')
    }
  }
})

test('hero / only a new weapon spins, and reduced motion never does', async (t) => {
  const b = await ready(t)
  const turn = (kind: 'evolve' | 'core', reduce: boolean) => {
    const k = new Kit(720, 1280, 1, 'low', b)
    const rig = k.hero()!
    let at = run(rig, 1, 5.9, 0)
    const rest = rig.heading()
    rig.impulse!(kind)
    let most = 0
    for (let i = 0; i < 24; i++) {
      rig.drive(0, 5.9, reduce)
      rig.pose((at += 1 / 30), 'run')
      const delta = rig.heading() - rest
      most = Math.max(most, Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))))
    }
    k.dispose()
    return most
  }
  assert.ok(turn('evolve', false) > 2)
  assert.ok(turn('core', false) < 0.5)
  assert.ok(turn('evolve', true) < 0.5)
})

test('hero / the heavier seasonal bridge takes one mesh step down', async (t) => {
  const b = await ready(t)
  for (const [theme, quality, mesh] of [
    ['vinyl', 'high', 'hero_high'],
    ['seasonal', 'high', 'hero_med'],
    ['seasonal', 'med', 'hero_low'],
    ['seasonal', 'low', 'hero_low'],
  ] as const) {
    const k = new Kit(720, 1280, 1, quality, b)
    k.theme = theme
    const g = create({ ...mockCtx('gate', 1), theme, quality })
    const board = g.mount(k)
    assert.ok(k.group.getObjectByName(mesh), theme + ' ' + quality)
    board.dispose?.()
    k.dispose()
  }
})

test('hero / scenes share geometry and material and free their own skeleton', async (t) => {
  const b = await ready(t)
  let freed = 0
  for (const mesh of skinned(b.hero!.scene)) mesh.geometry.addEventListener('dispose', () => freed++)
  const materials = new Set<T.Material>()
  for (let i = 0; i < 3; i++) {
    const k = new Kit(720, 1280, 1, 'med', b)
    const rig = k.hero()!
    k.group.add(rig.root)
    const body = skinned(rig.root)[0]
    materials.add(body.material as T.Material)
    const free = t.mock.method(body.skeleton, 'dispose')
    k.dispose()
    // once from the rig, and again from the tree for its two skinned meshes
    assert.ok(free.mock.callCount() >= 1)
  }
  assert.equal(materials.size, 1)
  assert.equal(freed, 0)
})

test('hero / the gate stage drops its own bob and keeps both barrels in the paws', async (t) => {
  const b = await ready(t)
  const k = new Kit(720, 1280, 1, 'high', b)
  const g = create({ ...mockCtx('gate', 1), level: campaign(1) })
  const board = g.mount(k)
  assert.equal(k.group.getObjectByName(plushName), undefined)
  const body = k.group.getObjectByName('hero_high') as T.SkinnedMesh
  const captain = k.group.getObjectByName('Royal Cat')!
  const metal = k.group.getObjectByName('gate:forged') as T.InstancedMesh
  const steel = new T.Color(0x31435c)
  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    colour = new T.Color()
  const heights = new Set<string>()
  let checked = 0
  for (let i = 0; i < 240; i++) {
    g.pilot()
    g.update(1 / 30)
    board.sync(g.clock, 1 / 30)
    if (!g.started || g.phase !== 'road') continue
    heights.add(captain.position.y.toFixed(4) + ' ' + captain.position.z.toFixed(4))
    assert.equal(captain.rotation.z, 0)
    k.group.updateMatrixWorld(true)
    const paws = ['hand_L', 'hand_R'].map((n) =>
      body.skeleton.getBoneByName(n)!.getWorldPosition(new T.Vector3()),
    )
    let barrels = 0
    for (let j = 0; j < metal.count; j++) {
      metal.getColorAt(j, colour)
      if (Math.abs(colour.r - steel.r) + Math.abs(colour.b - steel.b) > 1e-3) continue
      metal.getMatrixAt(j, matrix)
      at.setFromMatrixPosition(matrix).applyMatrix4(metal.matrixWorld)
      assert.ok(Math.min(...paws.map((p) => p.distanceTo(at))) < 0.25, 'loose barrel at frame ' + i)
      barrels++
    }
    assert.equal(barrels, 2, 'frame ' + i)
    checked++
  }
  assert.ok(checked > 150)
  assert.equal(heights.size, 1, [...heights].slice(0, 4).join(' | '))
  board.dispose?.()
  k.dispose()
})
