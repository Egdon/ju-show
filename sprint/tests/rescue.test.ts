import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as T from 'three'
import { campaign, daily, dayKey } from '../src/campaign/director'
import { wallX } from '../src/modes/rescue/motion'
import { createCanvas } from '@napi-rs/canvas'
import { makeLevel, mockCtx } from '../src/core/config'
import type { Canvas, Context, Quality, Stage } from '../src/core/types'
import { Rescue, create, verify } from '../src/modes/rescue'
import {
  apply,
  at,
  BASE,
  COLS,
  COUNT,
  findRoute,
  generate,
  isBomb,
  isRocket,
  opener,
  pinX,
  pinY,
  REINFORCED,
  resolve,
  ROWS,
  suggest,
  TOP,
  WALL,
  X,
  Y,
} from '../src/modes/rescue/grid'
import { clearStonePile, StoneField, shelf } from '../src/modes/rescue/flow'
import { distance, gardenColor, optics } from '../src/modes/rescue/atmosphere'
import { exhibit, flyingCarp, island } from '../src/modes/rescue/treasury'
import { paintHUD } from '../src/modes/rescue/paint'
import { seasonPalette } from '../src/core/config'
import { AssetBank, type Catalog } from '../src/world/assets'
import { Kit } from '../src/world/kit'

const rates = [30, 60] as const
const tiers: Quality[] = ['low', 'med', 'high']
function context(n = 1, quality: Quality = 'high'): Context {
  const ctx = mockCtx('rescue', n)
  ctx.quality = quality
  return ctx
}
function tapCell(g: Rescue, i: number) {
  const p = { x: g.left(X(i)), y: Y(i) + g.fall[i] }
  g.down(p)
  g.up(p)
}
function tapPin(g: Rescue, i = 0) {
  const p = { x: g.left(pinX), y: g.pinHeight(i) }
  g.down(p)
  g.up(p)
}
function tick(g: Rescue, frames: number, hz = 60, auto = false) {
  for (let j = 0; j < frames && g.status === 'playing'; j++) {
    if (auto) g.pilot()
    g.update(1 / hz)
  }
}
function blank() {
  return Array<number>(COUNT).fill(0)
}

test('rescue • 200 distinct seeded boards have complete constructive routes and are playable under a mixed frame/quality sweep', () => {
  const layouts = new Set<string>(),
    skins = new Set<string>()
  for (let n = 1; n <= 200; n++) {
    const ctx = context(n, tiers[n % 3])
    const g = new Rescue(ctx),
      result = verify(ctx.level),
      hz = rates[n % 2]
    assert.deepEqual(g.cfg, generate(makeLevel('rescue', n)))
    layouts.add(g.cells.join('/'))
    skins.add(g.cfg.hazard)
    assert.equal(result.ok, true, 'failed proof ' + n)
    assert.ok(result.steps > 0 && result.steps <= COUNT * 2)
    assert.ok(result.size >= COUNT + 300)
    const route = findRoute(g.cells)
    assert.ok(route && route.corridor > 0)
    const copy = g.cells.slice()
    for (const action of route.steps) apply(copy, action, resolve(copy, action))
    assert.equal(copy.some(Boolean), false)
    tick(g, hz * (g.duration + 2), hz, true)
    assert.equal(g.status, 'won', 'failed playable route ' + n + ' @' + hz + ' ' + ctx.quality)
    assert.ok(g.field.drained >= g.field.target)
    assert.equal(g.progress, 1)
    assert.ok(g.score > 0)
  }
  assert.equal(layouts.size, 200)
  assert.deepEqual([...skins].sort(), ['press', 'serpent', 'tide'])
})

test('rescue • first 3 layouts win at both frame rates on every tier, including reduced motion', () => {
  for (const quality of tiers)
    for (const hz of rates)
      for (let n = 1; n <= 3; n++) {
        const ctx = context(n, quality)
        ctx.reduce = hz === 30
        const mode = create(ctx) as Rescue
        let open = -1,
          peak = 0
        for (let i = 0; i < (mode.duration + 2) * hz && mode.status === 'playing'; i++) {
          mode.pilot()
          mode.update(1 / hz)
          peak = Math.max(peak, mode.urgency)
          if (mode.phase === 'escape' && open < 0) open = mode.time
        }
        if (n <= 2) {
          assert.ok(open >= 15 && open < mode.duration, 'real escape ' + open)
          assert.ok(peak > 0.45)
        }
        assert.equal(mode.status, 'won', quality + ' / ' + hz + ' / ' + n)
        mode.dispose?.()
      }
})

test('rescue • crisis timers stay within the rescue budget, including long campaign slots and fragmented late seeds', () => {
  for (const [n, seconds, expected] of [
    [1, 28, 22],
    [2, 80, 28],
    [85, 67, 34],
  ]) {
    const level = { ...makeLevel('rescue', n), seconds }
    assert.equal(generate(level).duration, expected)
    assert.ok(verify(level).ok)
  }
  for (const n of [2498, 2570, 3347, 5127, 5399, 5545, 5632, 6242]) {
    const level = makeLevel('rescue', n)
    assert.ok(verify(level).ok)
    assert.ok(verify({ ...level, seconds: 1 }).ok)
  }
})

test('rescue • opening rocket breaks both iron collars but leaves the linked bomb and both gates meaningful', () => {
  const ctx = context(),
    audio: string[] = [],
    hits: number[] = []
  ctx.fx.sound = (s) => audio.push(s)
  ctx.fx.hit = (_x, _y, t) => hits.push(t)
  const g = new Rescue(ctx)
  const rocket = at(1, 2)
  assert.equal(g.hint, rocket)
  assert.ok(isRocket(g.cells[rocket]))
  tick(g, 300)
  assert.equal(g.timer, g.duration)
  assert.equal(g.running, false)
  tapCell(g, rocket)
  assert.equal(g.cleared, ROWS - 2)
  assert.equal(g.cells[at(1, 4)], WALL)
  assert.equal(g.cells[at(1, 5)], WALL)
  assert.notEqual(g.hint, COUNT)
  assert.deepEqual(hits, [2])
  tick(g, 65)
  assert.equal(g.field.drained, 0)
  assert.ok(Math.max(...g.field.y) > TOP + 150)
  assert.ok(Math.max(...g.field.y) <= g.pinHeight(0) - g.field.r + 0.01)
  assert.ok(audio.includes('rescue_rock_stream'))
  assert.ok(audio.includes('rescue_gem_break'))
  tapPin(g)
  assert.equal(g.pins, 3)
  tapCell(g, at(4, 3))
  assert.equal(hits.at(-1), 3)
  assert.equal(g.hint, COUNT)
  tapPin(g)
  assert.equal(g.pins, 2)
  tick(g, 60)
  assert.equal(g.field.drained, 0)
  tick(g, g.duration * 60, 60, true)
  assert.equal(g.status, 'won')
  assert.equal(hits.at(-1), 3)
  assert.ok(audio.includes('coin_shower_burst'))
})

test('rescue • pin, intact floor and single-column drain obey real contacts for all rock budgets', () => {
  for (const n of [140, 220, 300, 380, 400]) {
    const f = new StoneField(n, n + 413)
    const floor = blank().fill(1)
    f.resetFloor(floor, 1)
    for (let i = 0; i < 30; i++) f.step()
    assert.equal(f.drained, 0)
    assert.ok(Math.max(...f.y) <= pinY(0) - f.r + 0.01)
    f.resetFloor(floor, 0)
    for (let i = 0; i < 70; i++) f.step()
    assert.equal(f.drained, 0)
    assert.ok(Math.max(...f.y) <= TOP - f.r + 0.01)
    for (let i = 1; i < COUNT; i += COLS) floor[i] = 0
    f.resetFloor(floor, 0)
    for (let i = 0; i < 360 && f.drained < f.target; i++) f.step()
    assert.ok(f.drained >= f.target, 'single-column throughput ' + n + ' / ' + f.drained)
    for (let i = 0; i < f.live; i++) {
      assert.ok(Number.isFinite(f.x[i] + f.y[i]))
      assert.ok(f.y[i] < BASE + 33)
    }
  }
})

test('rescue • four and six create different specials, reached specials chain exactly once, crates take adjacent damage', () => {
  for (const n of [2, 4, 6]) {
    const cells = blank()
    for (let i = 0; i < n; i++) cells[at(i, 5)] = 3
    const q = at(0, 5)
    const blast = resolve(cells, q)
    assert.equal(blast.hits.length, n)
    apply(cells, q, blast)
    assert.equal(cells[q], n === 2 ? 0 : n === 4 ? 7 : 11)
  }
  const cells = blank().fill(1)
  const rocket = at(1, 4),
    bomb = at(1, 2),
    other = at(2, 2)
  cells[rocket] = 5
  cells[bomb] = 9
  cells[other] = 8
  const cascade = resolve(cells, rocket)
  assert.equal(cascade.chained, 3)
  assert.equal(cascade.removed.length, 15)
  assert.equal(cascade.hits.length, new Set(cascade.hits).size)
  apply(cells, rocket, cascade)
  assert.ok(!cells[at(1, 5)] && !cells[at(2, 5)])
  const surrounded = blank()
  const box = at(3, 5)
  surrounded[box] = REINFORCED
  for (const i of [at(2, 4), at(3, 4), at(4, 4), at(2, 5), at(4, 5)]) surrounded[i] = 2
  const impact = resolve(surrounded, at(3, 4))
  assert.ok(impact.hits.includes(box))
  assert.ok(!impact.removed.includes(box))
  apply(surrounded, at(3, 4), impact)
  assert.equal(surrounded[box], WALL)
  apply(surrounded, box, resolve(surrounded, box))
  assert.equal(surrounded[box], impact.made)
  assert.ok(isRocket(surrounded[box]))
  const last = blank()
  last[at(2, 5)] = 2
  last[at(1, 5)] = last[at(0, 5)] = 4
  apply(last, at(0, 5), resolve(last, at(0, 5)))
  assert.ok(isRocket(last[at(2, 5)]))
})

test('rescue • mirrored tap coordinates, invalid inputs, blocked pins and consecutive taps during collapse', () => {
  const ctx = context(2)
  if (!generate(ctx.level).flip) {
    for (let seed = 1; seed < 99; seed++) {
      ctx.level.seed = seed
      if (generate(ctx.level).flip) break
    }
  }
  const g = new Rescue(ctx)
  assert.equal(g.flip, true)
  const before = g.cells.slice()
  for (const p of [
    { x: 0, y: 0 },
    { x: NaN, y: 710 },
    { x: 720, y: 1111 },
    { x: 245, y: Infinity },
  ]) {
    g.down(p)
    g.move(p)
    g.up(p)
    g.cancel()
  }
  assert.deepEqual(g.cells, before)
  tapPin(g)
  assert.equal(g.pins, 7)
  assert.equal(g.running, false)
  const i = suggest(g.cells)
  const copy = g.cells.slice()
  apply(copy, i, resolve(copy, i))
  tapCell(g, i)
  assert.deepEqual(g.cells, copy)
  const first = new Rescue(context())
  const bomb = first.cells.findIndex(isBomb)
  tapCell(first, bomb)
  tick(first, 4)
  assert.ok(first.fall.some((v) => v < 0))
  const count = first.cleared
  let moving = 0
  for (let j = 0; j < COUNT; j++) {
    if (first.fall[j] < 0 && resolve(first.cells, j).removed.length) {
      moving = j
      break
    }
  }
  assert.ok(first.fall[moving] < 0)
  tapCell(first, moving)
  assert.ok(first.cleared > count)
  assert.ok(first.combo >= 2)
})

test('rescue • timer starts on a valid action, freeze lasts exactly 12 seconds, timeout allows one revive', () => {
  const ctx = context(2, 'low'),
    sounds: string[] = [],
    danger: number[] = []
  ctx.fx.danger = (n) => danger.push(n)
  ctx.fx.sound = (name) => sounds.push(name)
  const g = new Rescue(ctx)
  assert.equal(g.revive(), false)
  assert.equal(g.use('magnet'), true)
  assert.equal(g.use('magnet'), false)
  tick(g, 12 * 30, 30)
  assert.equal(g.frost, 0)
  assert.equal(g.timer, g.duration)
  tick(g, g.duration * 30, 30)
  assert.equal(g.phase, 'trapped')
  assert.equal(g.status, 'playing')
  assert.ok(!sounds.includes('rescue_heartbeat'))
  assert.ok(sounds.includes('cat_panic_yowl'))
  assert.ok(danger.some((n) => n > 0.9))
  assert.equal(danger.at(-1), 0)
  tick(g, 45)
  assert.equal(g.status, 'lost')
  assert.equal(g.use('smash'), false)
  assert.equal(g.life, 0)
  assert.ok(g.revive())
  assert.equal(g.life, 3)
  assert.equal(g.status, 'playing')
  assert.ok(g.timer > 0)
  const resumed = new Rescue({ ...ctx, saved: g.save() })
  tick(resumed, 60 * 60)
  assert.equal(resumed.status, 'lost')
  assert.equal(resumed.revive(), false)
  tick(g, g.duration * 30, 30, true)
  assert.equal(g.status, 'won')
  assert.ok(!g.canUse('break') && !g.canUse('magnet') && !g.canUse('smash'))
})

test('rescue • targeted powers act immediately, bypass reinforced wood, and cannot consume a use on an empty board', () => {
  const g = new Rescue(context(2))
  const n = g.cells.filter((v) => v >= WALL).length
  assert.ok(g.use('smash'))
  assert.equal(g.cells.filter((v) => v >= WALL).length, n - 1)
  const clear = g.cleared
  assert.ok(g.use('break'))
  assert.ok(g.cleared >= clear + 6)
  let taps = 0
  while (g.use('break')) assert.ok(++taps <= COUNT)
  assert.equal(g.cleared, COUNT)
  assert.equal(g.use('smash'), false)
  assert.equal(g.use('break'), false)
  for (let j = 0; j < g.cfg.pins - 1; j++) tapPin(g, j)
  tick(g, 4 * 60)
  assert.equal(g.field.drained, 0, 'closed final pin blocks the side route')
  tapPin(g, g.cfg.pins - 1)
  tick(g, 360)
  assert.equal(g.status, 'won')
})

test('rescue • save is under 48 KiB, replay is exact at equal quality, corrupt saves reset, tier changes preserve completion', () => {
  const ctx = context(11)
  const g = new Rescue(ctx)
  assert.ok(g.use('break'))
  tapPin(g)
  tick(g, 17)
  const json = JSON.stringify(g.save())
  assert.ok(Buffer.byteLength(json) < 48 * 1024)
  const restore = new Rescue({ ...ctx, saved: JSON.parse(json) })
  assert.deepEqual(restore.save(), g.save())
  for (let j = 0; j < 80; j++) {
    g.pilot()
    restore.pilot()
    g.update(1 / 60)
    restore.update(1 / 60)
  }
  assert.deepEqual(restore.save(), g.save())
  const stale = JSON.parse(json)
  stale.field.data[2] = 1e5
  const clean = new Rescue({ ...ctx, saved: stale })
  assert.equal(clean.running, false)
  assert.equal(clean.field.drained, 0)
  const other = new Rescue({ ...context(3), saved: g.save() })
  assert.equal(other.cleared, 0)
  for (let i = 0; g.phase === 'open' && i < 1500; i++) {
    g.pilot()
    g.update(1 / 60)
  }
  assert.equal(g.phase, 'escape')
  const downscale = new Rescue({ ...ctx, quality: 'low', saved: g.save() })
  assert.equal(downscale.phase, 'escape')
  assert.ok(downscale.field.drained >= downscale.field.target)
  tick(downscale, 120)
  assert.equal(downscale.status, 'won')
})

test('rescue • fixed step produces identical emitted stones at 30 and 60 Hz', () => {
  const a = new Rescue(context(1)),
    b = new Rescue(context(1))
  for (const g of [a, b]) {
    tapCell(g, at(1, 2))
    tapPin(g)
  }
  tick(a, 45, 30)
  tick(b, 90, 60)
  assert.equal(a.timer, b.timer)
  assert.deepEqual(a.field.save(), b.field.save())
})

function sceneHarness(quality: Quality, stretch: number) {
  const group = new T.Group()
  const source = new T.BoxGeometry(1, 1, 1)
  const requests: string[] = []
  const mat = new T.MeshPhongMaterial()
  const k = {
    quality,
    stretch,
    group,
    angle() {},
    geometry(name: string) {
      requests.push(name)
      return source
    },
    model(name: string) {
      requests.push(name)
      return new T.Group()
    },
    cat() {
      requests.push('cat')
      return { root: new T.Group(), pose() {}, face() {} }
    },
    action() {},
    mat() {
      return mat
    },
  } as unknown as Stage
  return { k, requests, group, source }
}
test('rescue • mounts use real asset ids, one instanced rock draw, stable geometry and no gameplay mutation across resize', () => {
  for (const quality of tiers)
    for (const level of [1, 2, 3]) {
      const g = new Rescue(context(level, quality))
      const { k, group, requests, source } = sceneHarness(quality, level === 1 ? 1 : 1.55)
      const initial = g.save()
      const board = g.mount(k)
      const meshes: T.Mesh[] = []
      group.traverse((m) => {
        if (m instanceof T.Mesh) meshes.push(m)
      })
      const rocks = meshes.filter((m) => m instanceof T.InstancedMesh && m.count === g.field.live)
      assert.equal(rocks.length, 1)
      assert.ok(requests.includes('prop_rock_boulder') && requests.includes('prop_bomb_super'))
      assert.ok(requests.includes('cat'))
      assert.ok(!requests.includes('char_kenney_cat'))
      if (level === 2) assert.ok(requests.includes('enemy_serpent_boss_rigged'))
      if (level === 3)
        assert.equal(
          requests.some((id) => id.startsWith('char_')),
          false,
        )
      assert.equal(source.attributes.position.getY(0), 0.5)
      const geometry = meshes.map((m) => m.geometry.uuid)
      assert.deepEqual(g.save(), initial)
      for (let j = 0; j < 90; j++) {
        g.pilot()
        g.update(1 / 30)
        board.sync(g.time, 1 / 30)
      }
      assert.deepEqual(
        meshes.map((m) => m.geometry.uuid),
        geometry,
      )
      assert.ok(meshes.filter((m) => m.visible).length <= 20)
      for (const m of meshes) {
        m.updateMatrix()
        assert.ok(m.matrix.elements.every(Number.isFinite))
        if (m instanceof T.InstancedMesh) assert.ok(Array.from(m.instanceMatrix.array).every(Number.isFinite))
      }
      const snapshot = g.save()
      board.sync(g.time, 0)
      const other = sceneHarness(quality, 1)
      g.mount(other.k)
      assert.deepEqual(g.save(), snapshot)
      board.dispose?.()
    }
})

test('rescue • jewel matcap keeps independent gem colors and the tide chamber stays clear of secondary actors', () => {
  const { k, group } = sceneHarness('high', 1)
  const stock = new T.MeshMatcapMaterial({ color: 0xffffff })
  const clips: string[] = []
  k.mat = () => stock
  k.action = (_model, name) => clips.push(name)
  const g = new Rescue(context(3))
  const board = g.mount(k)
  const materials = new Set<T.Material>()
  group.traverse((m) => {
    if (m instanceof T.Mesh && m.material instanceof T.MeshMatcapMaterial) materials.add(m.material)
  })
  const glass = [...materials].find((m) => m.customProgramCacheKey() === 'rescue-jewel')
  assert.ok(glass && glass.vertexColors)
  assert.equal(stock.vertexColors, false)
  const shader = { fragmentShader: T.ShaderLib.matcap.fragmentShader } as Parameters<
    T.Material['onBeforeCompile']
  >[0]
  glass.onBeforeCompile(shader, {} as T.WebGLRenderer)
  assert.match(shader.fragmentShader, /dot\(matcapColor\.rgb,vec3/)
  assert.deepEqual(clips, [])
  tick(g, 300, 30, true)
  board.sync(g.time, 0)
  assert.deepEqual(clips, [])
})

test('rescue • Canvas fallback and HUD cover all hazards, frozen, reduced, losing and escaping phases', () => {
  const canvas = createCanvas(360, 640)
  const c = canvas.getContext('2d')
  c.scale(0.5, 0.5)
  for (let n = 1; n <= 3; n++) {
    const ctx = context(n, 'low')
    ctx.reduce = n === 3
    const g = new Rescue(ctx)
    const draw = () => g.lite(c as unknown as Canvas, g.time)
    draw()
    const frame = c.getImageData(0, 0, 360, 640).data
    const pixels = new Set<number>()
    for (let j = 0; j < COUNT; j++) {
      const p = (Math.floor(Y(j) / 2) * 360 + Math.floor(X(j) / 2)) * 4
      assert.equal(frame[p + 3], 255)
      pixels.add(frame[p] * 65536 + frame[p + 1] * 256 + frame[p + 2])
    }
    assert.ok(pixels.size >= 3)
    g.use('magnet')
    draw()
    if (n === 2) {
      tick(g, 60 * (g.duration + 13))
      assert.equal(g.status, 'lost')
      draw()
      g.revive()
    }
    for (let j = 0; j < (g.duration + 2) * 60 && g.status === 'playing'; j++) {
      g.pilot()
      g.update(1 / 60)
      if (j % 60 === 0) draw()
    }
    draw()
    assert.equal(g.status, 'won')
    if (ctx.reduce) assert.equal(g.sparks.length, 0)
  }
})

test('rescue • the second chamber pours three full loads with no more than one live buffer', () => {
  for (const q of tiers) {
    const g = new Rescue(context(2, q)),
      f = g.field
    assert.equal(f.total, 3 * f.n)
    let accepted = false
    for (let i = 0; i < 1900 && g.status === 'playing'; i++) {
      g.pilot()
      g.update(1 / 60)
      assert.ok(f.live <= f.n)
      if (!accepted && f.drained > f.n && f.reserve > 0) {
        const state = g.save(),
          copy = new Rescue({ ...context(2, q), saved: state })
        assert.deepEqual(copy.field.save(), state.field)
        assert.equal(copy.field.drained, f.drained)
        assert.ok(JSON.stringify(state).length < 48 * 1024)
        accepted = true
      }
    }
    assert.ok(accepted)
    assert.equal(g.status, 'won')
    assert.ok(f.drained >= Math.ceil(f.total * 0.85))
  }
})

test('rescue • every season changes the miniature skyline without changing play or saves', () => {
  const views = new Set<number>()
  const first = new Rescue(context(1, 'low'))
  for (let i = 0; i < 4; i++) {
    const ctx = context(1, 'low')
    ctx.level = { ...ctx.level, channel: 'campaign', stage: 1 + i * 5 }
    const g = new Rescue(ctx)
    const { k, group, requests } = sceneHarness('low', 1)
    k.model = () => {
      throw Error('No animated model loading on low')
    }
    g.mount(k)
    assert.equal(g.art.index, i)
    assert.deepEqual(g.save(), first.save())
    assert.deepEqual(
      requests.filter((id) => id === 'cat'),
      ['cat'],
    )
    assert.ok(!requests.includes('char_kenney_cat'))
    const market = group.getObjectByName('rescue.harbor') as T.Mesh
    assert.ok(market instanceof T.Mesh)
    const pos = market.geometry.getAttribute('position')
    views.add(pos.count)
    for (const name of ['rescue.treasury', 'rescue.harbor']) {
      const part = group.getObjectByName(name) as T.Mesh
      assert.ok(part instanceof T.Mesh)
      for (const attr of ['position', 'normal', 'color']) {
        const data = part.geometry.getAttribute(attr)
        assert.equal(data.count, part.geometry.getAttribute('position').count)
        assert.ok(data.array.every(Number.isFinite))
      }
    }
  }
  assert.equal(views.size, 4)
})

test('rescue • physical release raises the island and lanterns, reduced motion holds the fin pose', () => {
  for (const reduce of [false, true]) {
    const ctx = context(1, 'low')
    ctx.reduce = reduce
    const g = new Rescue(ctx)
    const { k, group } = sceneHarness('low', 1)
    const room = g.mount(k)
    const market = group.getObjectByName('rescue.island')!
    const lamps = group.getObjectByName('rescue.lights')!
    const fish = group.getObjectByName('rescue.carp')!
    const harbor = group.getObjectByName('rescue.harbor') as T.Mesh
    const initial = [market.position.y, lamps.position.y, fish.scale.y]
    const fin = harbor.geometry.getAttribute('position')
    const points = fin.array.slice()
    tick(g, 42)
    room.sync(g.time, 1 / 60)
    assert.equal(
      points.every((v, i) => v === fin.array[i]),
      reduce,
    )
    assert.equal(g.field.drained, 0)
    tapCell(g, at(1, 2))
    tick(g, 60)
    tapPin(g)
    tick(g, g.duration * 60, 60, true)
    room.sync(g.time, 1 / 60)
    assert.equal(g.status, 'won')
    assert.ok(market.position.y > initial[0] + 75)
    assert.ok(lamps.position.y > initial[1] + 110)
    assert.ok(fish.scale.y > initial[2] + 0.15 && fish.scale.y <= 0.65)
    const held = fin.array.slice()
    room.sync(g.time, 0)
    assert.deepEqual(fin.array, held)
  }
})

test('rescue • wide market balconies leave play coordinates unchanged and keep the paper carp round', () => {
  const g = new Rescue(context(1, 'low'))
  const first = g.save()
  const widths = [720, 1744]
  const counts: number[] = []
  for (const width of widths) {
    const { k, group } = sceneHarness('low', width === 720 ? 1 : 1.72)
    k.width = width
    g.mount(k)
    const wall = group.getObjectByName('rescue.treasury') as T.Mesh
    counts.push(wall.geometry.getAttribute('position').count)
    const fish = group.getObjectByName('rescue.carp')!
    const ratio = (fish.scale.x * k.stretch) / fish.scale.y
    assert.ok(ratio >= 0.99 && ratio < 1.13)
    assert.deepEqual(g.save(), first)
  }
  assert.ok(counts[1] > counts[0])
})

function roomCost(kit: Kit) {
  let calls = 0,
    triangles = 0
  kit.group.traverseVisible((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const instances = obj instanceof T.InstancedMesh ? obj.count : 1
    if (!instances) return
    const geo = obj.geometry
    triangles += (instances * (geo.index?.count ?? geo.attributes.position.count)) / 3
    calls += Array.isArray(obj.material) ? geo.groups.length : 1
  })
  return { calls, triangles }
}

test('rescue • full mascot, uncapped stone counts and authored scenery fit every quality tier', async () => {
  const dir = new URL('../assets/models/', import.meta.url)
  const files: Catalog = {}
  for (const file of readdirSync(dir))
    files[file.replace(/\.(?:glb|bin)$/, '')] = fileURLToPath(new URL(file, dir))
  const bank = new AssetBank(files, null, async (_api, path) => new Uint8Array(readFileSync(path)).buffer)
  const limits = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }
  try {
    for (const quality of tiers) {
      await bank.ensure('rescue', quality)
      const source = bank.geometry('prop_rock_boulder')
      const positions = source.getAttribute('position').array.slice()
      let disposed = false
      source.addEventListener('dispose', () => {
        disposed = true
      })
      const [maxTriangles, maxCalls] = limits[quality]
      for (const level of [1, 2, 3, 4, 8, 17, 91, 104, 145, 183, 200])
        for (const wide of [false, true]) {
          const kit = new Kit(wide ? 2018 : 720, 1280, wide ? 1.55 : 1, quality, bank)
          const g = new Rescue(context(level, quality))
          const board = g.mount(kit)
          const label = [quality, level, wide ? 'wide' : 'portrait'].join('/')
          try {
            const hero = kit.group.getObjectByName('rescue.hero')!
            const stones = kit.group.getObjectByName('rescue.stones')
            const view = kit.group.getObjectByName('rescue.harbor')
            assert.ok(stones instanceof T.InstancedMesh && view instanceof T.Mesh, label)
            assert.notEqual(stones.geometry, source)
            assert.equal(stones.geometry.attributes.position.count, source.attributes.position.count)
            let fullRig = false
            hero.traverse((obj) => {
              if (obj instanceof T.Mesh && obj.geometry.getAttribute('plush')) fullRig = true
            })
            assert.ok(fullRig, label)
            const check = () => {
              const { calls, triangles } = roomCost(kit)
              assert.equal(stones.count, g.field.live, label)
              assert.equal(stones.visible, g.field.live > 0, label)
              assert.equal(view.visible, true)
              assert.ok(calls <= maxCalls, label + ' draws ' + calls)
              assert.ok(triangles <= maxTriangles, label + ' triangles ' + triangles)
            }
            check()
            if ([1, 2, 3, 183].includes(level) && wide) {
              let payoff = false
              for (let frame = 0; frame < 1500 && g.status === 'playing'; frame++) {
                if (level === 183) {
                  if (frame === 1) g.use('magnet')
                  if (frame === 8) g.use('smash')
                  if (frame === 41) g.use('break')
                }
                g.pilot()
                g.update(1 / 30)
                board.sync(g.time, 1 / 30)
                kit.tick(1 / 30)
                check()
                if (g.phase === 'escape') {
                  const coins = kit.group.getObjectByName('rescue.coins')
                  assert.ok(coins instanceof T.InstancedMesh && coins.visible && coins.count > 0, label)
                  payoff = true
                }
              }
              assert.ok(payoff, label)
              assert.equal(g.status, 'won', label)
            }
          } finally {
            board.dispose?.()
            g.dispose()
            kit.dispose()
          }
          assert.equal(disposed, false, label + ' shared boulder disposed')
          assert.deepEqual(source.getAttribute('position').array, positions, label)
        }
      bank.releaseExcept('home')
    }
  } finally {
    bank.dispose()
  }
})

test('rescue • seven exterior distances grade in order, with distinct seasonal air and unfiltered enamel', () => {
  const depths = Object.values(distance)
  assert.equal(new Set(depths).size, 7)
  let previous = -1
  for (const d of depths) {
    const grade = optics(d)
    assert.ok(grade.chroma >= 0.44 && grade.chroma <= 0.5)
    assert.ok(grade.exposure >= 0.65 && grade.exposure <= 0.76)
    assert.ok(grade.fog >= 0 && grade.fog <= 0.92 && grade.fog > previous)
    previous = grade.fog
  }
  assert.equal(optics(12).fog, 0)
  assert.equal(optics(62).fog, 0.92)
  assert.equal(optics(90).fog, 0.92)
  const colors = new Set<number>()
  let gem: ArrayLike<number> | undefined
  for (const s of seasonPalette) {
    const art = { ...s, chapter: s.index + 1 }
    const chip = 0xf48224
    colors.add(gardenColor(art, 'sky', chip))
    const ctx = context(1, 'low')
    ctx.level = { ...ctx.level, channel: 'campaign', stage: 1 + 5 * s.index }
    const { k, group } = sceneHarness('low', 1)
    const g = new Rescue(ctx)
    g.mount(k)
    const tile = group.getObjectByName('rescue.tile.0') as T.Mesh
    const color = tile.geometry.getAttribute('color').array
    if (gem) assert.deepEqual(color, gem)
    else gem = color
  }
  assert.equal(colors.size, 4)
})

test('rescue • animated koi stays inside the upper skylight, clear of clocks, pins, hero and jewel grid', () => {
  for (const quality of tiers)
    for (const level of [1, 2, 3, 4])
      for (const stretch of [1, 1.55]) {
        const g = new Rescue(context(level, quality))
        const { k, group } = sceneHarness(quality, stretch)
        const board = g.mount(k)
        const harbor = group.getObjectByName('rescue.harbor') as T.Mesh
        const points = harbor.geometry.getAttribute('position')
        const garden = island(g.art, g.low),
          carp = flyingCarp(g.art, g.low)
        const begin = garden.getAttribute('position').count,
          end = begin + carp.getAttribute('position').count
        garden.dispose()
        carp.dispose()
        let wmin = Infinity
        for (let j = 0; j < 1800 && g.status === 'playing'; j++) {
          if (j % 7 === 0) {
            board.sync(g.time, 1 / 30)
            const view = exhibit(g)
            assert.ok(view.fishSize <= 0.65)
            let left = Infinity,
              right = -Infinity
            for (let i = begin; i < end; i++) {
              // Room coordinates are mirrored only by the outer group. Project
              // in design space, so a reflected clock has the same safe margin.
              const z = points.getZ(i),
                q = 1 - z / 1680,
                x = 360 + points.getX(i) / q,
                y = 640 - points.getY(i) / q
              assert.ok(z < -124)
              assert.ok(x > 334 && x < 526 && y > 137 && y < shelf(x), [quality, level, j, x, y].join('/'))
              left = Math.min(left, x)
              right = Math.max(right, x)
            }
            wmin = Math.min(wmin, (right - left) * stretch)
          }
          g.pilot()
          g.update(1 / 30)
        }
        assert.ok(wmin > 59)
        assert.equal(g.status, 'won')
      }
})

test('rescue • red warning reaches the outer rails, clears on freeze and leaves the playfield center readable', () => {
  for (const reduce of [false, true]) {
    const ctx = context(2, 'low')
    ctx.reduce = reduce
    const g = new Rescue(ctx)
    const canvas = createCanvas(720, 1280)
    const c = canvas.getContext('2d')
    const draw = () => {
      c.clearRect(0, 0, 720, 1280)
      paintHUD(g, c as unknown as Canvas, g.time)
      const read = (x: number, y: number) => c.getImageData(x, y, 1, 1).data
      return {
        left: read(21, 603),
        right: read(699, 603),
        eyes: read(g.left(427), 362),
        centre: read(360, 632),
      }
    }
    assert.equal(draw().left[3], 0)
    assert.ok(g.use('smash'))
    for (let i = 0; i < 2500 && g.urgency < 0.8; i++) g.update(1 / 30)
    assert.ok(g.urgency >= 0.8 && g.active)
    const danger = draw()
    for (const pixel of [danger.left, danger.right]) {
      assert.ok(pixel[0] > 215 && pixel[1] < 60 && pixel[3] > 103)
    }
    assert.equal(danger.eyes[3], 0)
    assert.equal(danger.centre[3], 0)
    assert.ok(g.use('magnet'))
    assert.equal(draw().left[3], 0)
  }
})

test('rescue • two staggered steel courses and the final release quota apply to practice, campaign and daily boards', () => {
  const boards = [
    ...Array.from({ length: 200 }, (_, i) => makeLevel('rescue', i + 1)),
    ...Array.from({ length: 200 }, (_, i) => campaign(i + 1)),
    ...Array.from({ length: 366 }, (_, i) => daily(dayKey(Date.UTC(2026, 0, 1 + i)))),
  ].filter((l) => l.mode === 'rescue')
  for (const level of boards) {
    const layout = generate(level)
    const proof = verify(level)
    assert.ok(proof.ok, [level.channel, level.index, level.seed, proof.reason].join('/'))
    assert.ok(layout.duration >= 22 && layout.duration <= 34)
    for (let c = 0; c < 3; c++)
      for (const row of [2, 3]) {
        assert.equal(layout.cells[at(c, row + (c % 2))], REINFORCED)
      }
    assert.ok(layout.locks.at(-1)! >= 36)
    assert.ok(layout.locks.every((value, i) => i === 0 || value > layout.locks[i - 1]))
    if (level.index <= 3) assert.equal(layout.flip, true)
  }
  const ratio = verify(makeLevel('rescue', 2)).size / verify(makeLevel('rescue', 1)).size
  assert.ok(ratio >= 3 && ratio <= 5.5)
})

test('rescue • first two boards require the far flank, actual cascades and at least 15 s on uninterrupted ordinary touch routes', () => {
  for (const level of [makeLevel('rescue', 1), makeLevel('rescue', 2), campaign(11), campaign(14)]) {
    const ctx = context(level.index)
    ctx.level = level
    let crits = 0,
      hits = 0
    ctx.fx.crit = () => crits++
    ctx.fx.hit = () => hits++
    const g = new Rescue(ctx)
    let next = 0,
      taps = 0,
      peak = 0,
      release = -1,
      created = 0
    for (let j = 0; j < g.duration * 30 && g.active; j++) {
      if (j >= next && g.hint >= 0) {
        const cue = g.hint
        const prior = hits
        if (cue >= COUNT) tapPin(g, cue - COUNT)
        else {
          if (resolve(g.cells, cue).made) created++
          tapCell(g, cue)
        }
        assert.ok(hits > prior, 'every demonstrated tap has an immediate effect')
        next = j + (cue >= COUNT ? 17 : 26)
        taps++
        if (!g.pins && release < 0) {
          release = g.time
          const far = g.cells.filter((code, i) => !code && g.left(X(i)) < 360).length
          assert.ok(far >= Math.ceil(18 * 0.6))
        }
      }
      if (g.pins) assert.equal(g.field.drained, 0)
      g.update(1 / 30)
      peak = Math.max(peak, g.urgency)
    }
    assert.equal(g.phase, 'escape')
    assert.ok(g.time >= 15 && g.time < g.duration)
    assert.ok(release > 0 && taps >= 20)
    assert.ok(peak > 0.55)
    assert.ok(crits >= 1 && created >= 1)
    assert.ok(g.field.drained >= g.field.target)
  }
})

test('rescue • 60% pressure alarm, an earned heart absorbs contact, and revive restores time and life', () => {
  const ctx = context(1, 'low')
  const g = new Rescue(ctx)
  assert.ok(Math.abs(wallX(g) - (670 - 0.35 * (670 - 573))) < 0.01)
  assert.ok(Math.abs(wallX(new Rescue(context(2))) - wallX(g)) < 0.01)
  tapCell(g, opener)
  tick(g, 262, 30)
  assert.equal(g.urgency, 0)
  assert.equal(g.life, 3)
  tick(g, 6, 30)
  assert.ok(g.urgency > 0)
  assert.equal(g.life, 2)
  tapCell(g, at(4, 3))
  assert.equal(g.life, 3)
  tick(g, 22 * 30 - 268, 30)
  assert.equal(g.phase, 'open')
  assert.equal(g.life, 1)
  assert.ok(Math.abs(g.timer - 2) < 0.001)
  const state = g.save()
  assert.equal(state.v, 3)
  const restored = new Rescue({ ...ctx, saved: state })
  assert.deepEqual(restored.save(), state)
  const stale = new Rescue({ ...ctx, saved: { ...state, v: 2 } })
  assert.equal(stale.running, false)
  assert.equal(stale.cleared, 0)
  assert.equal(stale.timer, stale.duration)
  tick(restored, 90, 30)
  assert.equal(restored.status, 'lost')
  assert.equal(restored.life, 0)
  assert.ok(restored.revive())
  assert.equal(restored.life, 3)
  assert.ok(restored.timer >= 0.8 * restored.duration)
  assert.deepEqual(restored.cells, state.cells)
  assert.equal(restored.pins, state.pins)
  assert.equal(restored.urgency, 0)
  tick(restored, 22 * 30, 30, true)
  assert.equal(restored.status, 'won')
})

test('rescue • clearStonePile and StoneField.clearCache release the cached pile cleanly', () => {
  const a = new StoneField(140, 77)
  const expectedX = a.x.slice(),
    expectedY = a.y.slice()
  a.x.fill(0)
  clearStonePile()
  const b = new StoneField(140, 77)
  assert.deepEqual(b.x, expectedX)
  assert.deepEqual(b.y, expectedY)
  StoneField.clearCache()
  const c = new StoneField(140, 77)
  assert.deepEqual(c.x, expectedX)
  assert.deepEqual(c.y, expectedY)
  clearStonePile()
})
