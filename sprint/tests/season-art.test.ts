import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as T from 'three'
import mascot from '../assets/mascot.json'
import { campaign, daily } from '../src/campaign/director'
import { all } from '../src/core/all'
import { makeLevel, mockCtx, seasonFor, seasonPalette } from '../src/core/config'
import { modes, type Mode } from '../src/core/types'
import { AssetBank, type Catalog } from '../src/world/assets'
import { createCat } from '../src/world/cat'
import { Kit } from '../src/world/kit'
import { kitten } from '../src/world/kittens'
import { market } from '../src/world/market'
import { readMascot } from '../src/world/mascot'

const models = new URL('../assets/models/', import.meta.url)
const bytes = () => new Uint8Array(readFileSync(new URL('mochi.bin', models)))
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
const tiers = ['high', 'low'] as const

function localBank() {
  const files: Catalog = {}
  for (const file of readdirSync(models)) {
    files[file.replace(/\.(?:glb|bin)$/, '')] = fileURLToPath(new URL(file, models))
  }
  return new AssetBank(files, null, async (_api, path) => new Uint8Array(readFileSync(path)).buffer)
}

test('seasons / a five-stage chapter uses one palette and the fifth chapter returns to spring', () => {
  const looks = new Set<string>()
  for (const [chapter, start] of [1, 6, 11, 16, 21].entries()) {
    const first = seasonFor(campaign(start))
    assert.equal(first.chapter, chapter + 1)
    assert.equal(first.index, chapter % 4)
    assert.equal(first.night, chapter === 3)
    for (let stage = start; stage < start + 5; stage++) {
      const level = campaign(stage),
        before = structuredClone(level)
      assert.deepEqual(seasonFor(level), first)
      assert.deepEqual(level, before)
    }
    const colors = [first.sky, first.haze, first.water, first.roof, first.bloom, first.accent, first.leaves]
    assert.ok(colors.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffffff))
    looks.add(colors.join('/'))
    assert.deepEqual(first, { ...seasonPalette[chapter % 4], chapter: chapter + 1 })
  }
  assert.equal(looks.size, 4)
  assert.deepEqual(seasonFor(campaign(21)), { ...seasonFor(campaign(1)), chapter: 5 })
})

test('seasons / practice follows the local round while a daily puzzle follows its shared seed', () => {
  for (const mode of modes)
    for (let n = 1; n <= 9; n++) {
      const level = makeLevel(mode, n, 0)
      const art = seasonFor(level)
      assert.equal(art.index, (n - 1) % 4)
      assert.equal(art.chapter, n)
      assert.deepEqual(seasonFor({ ...level, stage: 999, seed: 0xffffffff }), art)
    }
  const days = new Set<number>()
  for (let d = 1; d <= 31; d++) {
    const day = String(20261200 + d)
    const level = daily(day),
      art = seasonFor(level)
    assert.equal(level.channel, 'daily')
    assert.deepEqual(seasonFor(daily(day)), art)
    assert.deepEqual(seasonFor({ ...level, index: 1, stage: 999 }), art)
    days.add(art.index)
  }
  assert.equal(days.size, 4)
})

test('mascot / Blender provenance, packed byte lengths, 24-joint header and both SHA-256 digests agree', () => {
  const data = bytes()
  assert.equal(mascot.source, 'concept/design/mascot.blend')
  assert.equal(hash(readFileSync(new URL('../../' + mascot.source, import.meta.url))), mascot.sourceSHA256)
  assert.equal(data.byteLength, mascot.bytes)
  assert.equal(hash(data), mascot.sha256)
  assert.equal(Buffer.from(data.subarray(0, 4)).toString('ascii'), 'MEOW')
  const [, vertices, vr, hi, ir, lo, lr, joints] = new Uint32Array(data.buffer, 0, 8)
  assert.equal(vertices, mascot.vertices)
  assert.equal(32 + vr + ir + lr, mascot.bytes)
  assert.equal(joints, 24)
  assert.equal(joints, mascot.joints)
  assert.equal(hi, 3 * mascot.high)
  assert.equal(lo, 3 * mascot.low)
  assert.ok(mascot.sourceTriangles > mascot.high && mascot.high > mascot.low && mascot.low > 0)
  assert.equal(
    mascot.meshes.reduce((n, part) => n + part.source, 0),
    mascot.sourceTriangles,
  )
  assert.equal(new Set(mascot.palette).size, mascot.palette.length)
  assert.equal(mascot.meshes.filter((x) => x.source > 0).length, 115)
  assert.equal(mascot.meshes.filter((x) => x.source === 0).length, 6)
  assert.equal(
    mascot.meshes.reduce((n, p) => n + p.sculpted, 0),
    mascot.sculptedTriangles,
  )
  for (const part of mascot.meshes) {
    if (!part.source) {
      assert.match(part.name, /^Left Beans/)
      assert.equal(part.group, 11)
      assert.equal(part.mat, mascot.palette.indexOf('melon'))
    }
    assert.ok(part.sculpted >= part.high && part.high >= part.low && part.low > 0, part.name)
    assert.ok(part.group >= 0 && part.group < joints && Number.isInteger(part.group), part.name)
    assert.ok(mascot.palette[part.mat], part.name)
  }
  assert.throws(() => readMascot(data.buffer.slice(0, 31)))
  assert.throws(() => readMascot(data.buffer.slice(0, -1)))
  const broken = data.slice()
  new DataView(broken.buffer).setUint32(28, 23, true)
  assert.throws(() => readMascot(broken.buffer))
})

function indexAudit(g: T.BufferGeometry) {
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    index = g.index
  assert.ok(index && index.count > 0 && index.count % 3 === 0)
  assert.equal(index.itemSize, 1)
  for (const attr of Object.values(g.attributes)) {
    assert.equal(attr.count, p.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  for (let i = 0; i < n.count; i++) {
    assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.012)
  }
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    const u = index.getX(i),
      v = index.getX(i + 1),
      w = index.getX(i + 2)
    assert.ok(u < p.count && v < p.count && w < p.count && u >= 0 && v >= 0 && w >= 0)
    a.fromBufferAttribute(p, u)
    b.fromBufferAttribute(p, v)
    c.fromBufferAttribute(p, w)
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 0, 'collapsed triangle ' + i / 3)
  }
  return index
}

test('mascot / every triangle in both detail streams belongs to the recorded joint and pigment', () => {
  const kit = readMascot(bytes().buffer)
  for (const tier of tiers) {
    const mesh = kit[tier],
      tags = mesh.getAttribute('plush'),
      index = indexAudit(mesh)
    assert.equal(tags.itemSize, 3)
    assert.equal(tags.count, mascot.vertices)
    assert.equal(index.count, mascot[tier] * 3)
    const pigments = new Set<number>(),
      used = new Set<number>()
    // The exporter appends each authored mesh in order. A legal cyclic
    // permutation within an encoded triangle does not change its owner.
    let offset = 0
    for (const part of mascot.meshes) {
      const end = offset + 3 * part[tier]
      for (; offset < end; offset++) {
        const vertex = index.getX(offset)
        assert.equal(tags.getZ(vertex), part.group, part.name)
        assert.equal(tags.getX(vertex), part.mat, part.name)
        used.add(tags.getZ(vertex))
        pigments.add(tags.getX(vertex))
      }
    }
    assert.equal(offset, index.count)
    assert.equal(used.size, 24)
    assert.equal(pigments.size, mascot.palette.length)
    mesh.dispose()
  }
})

test('mascot / both rig detail levels animate independently of external stage placement and scale', async () => {
  const bank = localBank()
  await bank.ensure('home', 'low')
  assert.ok(bank.mascot)
  const kits = tiers.map((q) => new Kit(720, 1280, 1, q, bank))
  try {
    const rigs = kits.map((k) => createCat(k))
    const palettes = rigs.map((actor, i) => {
      const kit = kits[i]
      kit.group.add(actor.root)
      actor.root.scale.setScalar(i ? 26 : 0.3)
      actor.root.position.set(i * 141, -55 * i, 3 + i)
      const mesh = actor.root.children.find(
        (o) => o instanceof T.Mesh && o.geometry === bank.mascot![tiers[i]],
      )
      assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.ShaderMaterial)
      const rig = mesh.material.uniforms.rig.value as Float32Array
      assert.equal(rig.length, 24 * 12)
      return rig
    })
    assert.notEqual(palettes[0], palettes[1])
    const initial = palettes[0].slice()
    for (let j = 0; j < 30; j++) {
      for (const actor of rigs) {
        actor.face(j < 16 ? 'panic_roll' : 'throne_rain')
        actor.pose(j / 30, j < 16 ? 'worried' : 'happy')
        actor.root.updateMatrixWorld(true)
      }
      assert.ok(palettes[0].every(Number.isFinite))
      assert.deepEqual(palettes[0], palettes[1])
    }
    assert.notDeepEqual(palettes[0], initial)
    const held = palettes[1].slice()
    rigs[0].pose(1.2, 'run')
    assert.deepEqual(palettes[1], held)
    assert.notDeepEqual(palettes[0], held)
  } finally {
    for (const k of kits) k.dispose()
    bank.dispose()
  }
})

test('kittens / three normalized indexed silhouettes recolor only tagged fur, retaining eyes and cream accents', () => {
  let previous = Infinity
  for (const detail of ['near', 'far', 'tiny'] as const) {
    const original = kitten(detail),
      dye = kitten(detail, true)
    const index = indexAudit(original)
    assert.ok(index.count < previous)
    previous = index.count
    assert.deepEqual(dye.index?.array, index.array)
    for (const attr of ['position', 'normal', 'fur', 'bodyPart']) {
      assert.deepEqual(dye.getAttribute(attr).array, original.getAttribute(attr).array)
    }
    original.computeBoundingBox()
    assert.ok(Math.abs(original.boundingBox!.min.y) < 1e-6)
    assert.ok(Math.abs(original.boundingBox!.max.y - 1) < 1e-6)
    const fur = dye.getAttribute('fur'),
      source = original.getAttribute('color'),
      target = dye.getAttribute('color')
    const groups = new Set<number>(),
      pigments = new Set<string>()
    let changed = 0
    for (let i = 0; i < fur.count; i++) {
      groups.add(dye.getAttribute('bodyPart').getX(i))
      const before = [source.getX(i), source.getY(i), source.getZ(i)]
      const after = [target.getX(i), target.getY(i), target.getZ(i)]
      if (fur.getX(i) === 1) {
        assert.deepEqual(after, [1, 1, 1])
        assert.ok(before[0] > before[2])
        changed++
      } else {
        assert.equal(fur.getX(i), 0)
        assert.deepEqual(after, before)
        pigments.add(after.join('/'))
      }
    }
    assert.ok(changed > 0 && changed < fur.count)
    assert.ok(pigments.size >= 2)
    assert.ok([0, 1, 2, 3].every((part) => groups.has(part)))
    original.dispose()
    dye.dispose()
  }
})

function signature(geo: T.BufferGeometry) {
  const sum = createHash('sha256')
  for (const name of ['position', 'color', 'thread']) {
    const attr = geo.getAttribute(name)
    assert.ok(attr.count > 0 && attr.array.every(Number.isFinite))
    sum.update(Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength))
  }
  const index = geo.index!.array
  sum.update(Buffer.from(index.buffer, index.byteOffset, index.byteLength))
  return sum.digest('hex')
}

test('market / identical geometry on replay, distinct seasons, frozen ambient motion and live progress', () => {
  for (const quality of tiers) {
    const signatures = new Set<string>()
    for (const start of [1, 6, 11, 16]) {
      const k = new Kit(720, 1280, 1, quality),
        replay = new Kit(720, 1280, 1, quality)
      try {
        // Vary only the chapter, keeping the location of seeded props fixed.
        const level = { ...campaign(1), stage: start }
        const view = market(k, 'home', level),
          again = market(replay, 'home', structuredClone(level))
        const geometry = view.mesh.geometry
        const baseline = signature(geometry)
        signatures.add(baseline)
        assert.equal(signature(again.mesh.geometry), baseline)
        assert.deepEqual(view.art, seasonFor(level))
        assert.equal(view.mesh.userData.season, view.art.index)
        const uniforms = view.mesh.material.uniforms
        view.update(1, 0.2, true, 0, 0.7)
        const time = uniforms.time.value
        assert.equal(uniforms.motion.value, 0)
        assert.equal(uniforms.focus.value, 0)
        assert.equal(view.progress.value, 0.2)
        view.update(9, 0.86, true, 0, -0.3)
        assert.equal(uniforms.time.value, time)
        assert.equal(view.progress.value, 0.86)
        assert.equal(uniforms.lit.value, 0.86)
        view.update(12, 1.4, false, 0, 0.27)
        assert.equal(uniforms.time.value, 12)
        assert.equal(uniforms.motion.value, 1)
        assert.equal(uniforms.focus.value, 0.27)
        assert.equal(view.progress.value, 1)
        view.update(16, -0.1, true)
        assert.equal(view.progress.value, 0)
        assert.equal(view.mesh.geometry, geometry)
        assert.equal(signature(geometry), baseline)
      } finally {
        k.dispose()
        replay.dispose()
      }
    }
    assert.equal(signatures.size, 4)
  }
})

const shot = (game: Mode) => JSON.stringify([game.progress, game.score, game.status, game.save()])
test('art integration / rendering and remounting cannot change pilot play or serialized checkpoints in six modes', async () => {
  const bank = localBank()
  const stages = [1, 2, 5, 6, 11, 12]
  assert.equal(new Set(stages.map((n) => campaign(n).mode)).size, modes.length)
  try {
    for (const quality of ['low', 'med', 'high'] as const)
      for (const stage of stages) {
        const level = campaign(stage),
          id = level.mode,
          label = id + ' ' + quality
        await bank.ensure(id, quality)
        const make = (saved?: unknown): Mode =>
          all[id].create({
            ...mockCtx(id, level.index),
            level: structuredClone(level),
            quality,
            reduce: quality === 'low',
            saved,
          })
        const rendered = make(),
          control = make()
        const kit = new Kit(720, 1280, 1, quality, bank)
        const board = rendered.mount(kit)
        try {
          assert.equal(shot(rendered), shot(control), label + ' initial mount')
          const dt = 1 / 30
          for (let step = 1; step <= 48; step++) {
            for (const game of [rendered, control]) {
              game.pilot()
              game.update(dt)
            }
            board.sync(step * dt, dt)
            kit.tick(dt)
            if (step % 12 === 0) {
              board.sync(step * dt, 0)
              assert.equal(shot(rendered), shot(control), label + ' frame ' + step)
            }
          }
          assert.ok(rendered.progress > 0 && rendered.progress <= 1, label)
          const saved = JSON.stringify(rendered.save())
          assert.ok(Buffer.byteLength(saved) < 48 * 1024, label)
          const restored = make(JSON.parse(saved))
          // Bus saves committed seats; a rider in flight is already on board
          // at restore. Compare stable checkpoints rather than visual counters.
          assert.equal(JSON.stringify(restored.save()), saved, label + ' reload')
          restored.dispose?.()
          const wide = new Kit(1700, 1280, 1.5, quality, bank),
            resized = rendered.mount(wide)
          try {
            resized.sync(48 * dt, 0)
            assert.equal(shot(rendered), shot(control), label + ' landscape')
          } finally {
            resized.dispose?.()
            wide.dispose()
          }
        } finally {
          board.dispose?.()
          kit.dispose()
          rendered.dispose?.()
          control.dispose?.()
        }
      }
  } finally {
    bank.dispose()
  }
})

test('screw / the friendly keeper has its own soft mesh and low tier never promotes the animation pack', async () => {
  const { bellKeeper } = await import('../src/modes/screw/panda')
  for (const quality of tiers) {
    const bank = localBank()
    await bank.ensure('screw', quality)
    const k = new Kit(720, 1280, 1, quality, bank)
    try {
      const paint = new T.MeshPhongMaterial({ vertexColors: true })
      const actor = bellKeeper(k, paint)
      k.group.add(actor.root)
      let seen = 0,
        faces = 0
      actor.root.traverseVisible((o) => {
        if (o instanceof T.Mesh) {
          seen++
          assert.ok(!(o instanceof T.SkinnedMesh))
          assert.ok(o instanceof T.InstancedMesh && o.count === 1 && o.instanceColor)
          assert.equal(o.material, paint)
          faces += indexAudit(o.geometry).count / 3
        }
      })
      if (quality === 'low') {
        assert.equal(seen, 1)
        assert.ok(faces < 1500)
        assert.equal(k.actors.size, 0)
      } else {
        assert.ok(seen >= 5)
        assert.ok(faces > 4500)
        assert.equal(k.actors.size, 1)
      }
      for (const action of ['Idle', 'Wave', 'No', 'Jump'] as const) {
        for (let j = 0; j < 35; j++) {
          k.tick(1 / 60)
          actor.pose(j / 60, action, false, j / 36)
        }
        actor.root.updateWorldMatrix(true, true)
        actor.root.traverseVisible((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
      }
      const still = (t: number) => {
        actor.pose(t, 'Idle', true, 0)
        actor.root.updateWorldMatrix(true, true)
        const out: number[] = []
        actor.root.traverseVisible((o) => {
          if (o instanceof T.Mesh) out.push(...o.matrixWorld.elements)
        })
        return out
      }
      assert.deepEqual(still(1), still(4))
    } finally {
      k.dispose()
      bank.dispose()
    }
  }
})
