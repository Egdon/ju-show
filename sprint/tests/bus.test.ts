import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { createCanvas } from '@napi-rs/canvas'
import { makeLevel, mockCtx, seasonFor } from '../src/core/config'
import { kitten } from '../src/world/kittens'
import { ferryPose } from '../src/modes/bus/ferry'
import { harborColor } from '../src/modes/bus/grade'
import { onTrack, trackLength, dockY, dockAngle, garage, bayX, turnAngle } from '../src/modes/bus/space'
import { coveredBayLabels } from '../src/modes/bus/hud'
import type { Canvas, Context, Quality, Stage } from '../src/core/types'
import { Bus, create, driveTime, verify, type Ride } from '../src/modes/bus'
import { generate, clearShare, models, solve, type City } from '../src/modes/bus/level'
import { flyer, vehicle, drivePose, planDrive } from '../src/modes/bus/motion'
import { unpackLod } from '../src/world/mesh'

function tap(bus: Bus, r: Ride) {
  bus.down(r.pad)
  bus.up(r.pad)
}
function pilot(bus: Bus, hz = 60, maxSeconds = 58) {
  for (let i = 0; i < hz * maxSeconds && bus.status === 'playing'; i++) {
    bus.pilot()
    bus.update(1 / hz)
  }
}
function inspect(city: City) {
  const cells = new Int32Array(city.width * city.height).fill(-1)
  for (const [i, t] of city.tiles.entries()) {
    assert.ok(t.x >= 0 && t.x + t.w <= city.width && t.y >= 0 && t.y + t.h <= city.height)
    assert.equal(Math.abs(t.dx) + Math.abs(t.dy), 1)
    assert.equal(t.w > 1, !!t.dx)
    assert.equal(t.h > 1, !!t.dy)
    for (let x = t.x; x < t.x + t.w; x++)
      for (let y = t.y; y < t.y + t.h; y++) {
        const j = y * city.width + x
        assert.equal(cells[j], -1)
        cells[j] = i
      }
  }
  const used = new Set<number>()
  const seats = Array<number>(city.colors).fill(0)
  for (const id of city.order) {
    const car = city.cars[id],
      t = city.tiles[car.tile]
    assert.equal(used.has(id), false)
    assert.equal(
      car.blocks.every((block) => used.has(block)),
      true,
    )
    assert.equal(t.stack[car.depth], id)
    assert.ok([4, 6, 8, 12, 16, 24].includes(car.seats))
    assert.equal(car.ice.length === 0 || car.ice.length === 2, true)
    seats[car.color] += car.seats
    // Reconstruct visibility by tracing cells, without using the solver's
    // graph, to catch missing blockers and premature garage releases.
    for (let x = t.x, y = t.y; x >= 0 && y >= 0 && x < city.width && y < city.height; x += t.dx, y += t.dy) {
      const j = cells[y * city.width + x]
      if (j < 0 || j === car.tile) continue
      assert.ok(city.tiles[j].stack.every((i) => used.has(i)))
    }
    used.add(id)
  }
  assert.equal(used.size, city.cars.length)
  for (const color of city.queue) seats[color]--
  assert.ok(seats.every((x) => x === 0))
  assert.ok(clearShare(city) >= 0.75)
}

test('bus • 200 seeded layouts, independent parking proof and real 30/60 Hz play agree', () => {
  const fingerprints = new Set<string>()
  for (let i = 1; i <= 200; i++) {
    const ctx = mockCtx('bus', i)
    ctx.quality = (['high', 'med', 'low'] as const)[i % 3]
    ctx.reduce = i % 5 === 0
    ctx.buff = i % 7 === 0 ? 0.1 : 0
    const b = create(ctx)
    assert.deepEqual(b.city, generate(makeLevel('bus', i)))
    inspect(b.city)
    fingerprints.add(
      JSON.stringify(b.city.tiles.map((t) => [t.x, t.y, t.w, t.h, t.dx, t.dy, t.stack.length])),
    )
    const check = verify(ctx.level)
    assert.ok(check.ok, check.reason)
    assert.equal(check.steps, b.rides.length)
    assert.ok(b.queue.length >= 48 && b.queue.length <= 260)
    pilot(b, i % 2 ? 30 : 60)
    assert.equal(b.status, 'won', 'pilot failed at ' + i)
    assert.equal(b.progress, 1)
    assert.equal(b.score, b.queue.length)
    assert.equal(b.free, 5)
    assert.ok(b.rides.every((r) => r.phase === 'gone'))
  }
  assert.equal(fingerprints.size, 200)
})

test('bus • early lots, campaign override, color conservation and stable alternate seeds', () => {
  const first = new Bus(mockCtx('bus', 1)),
    second = new Bus(mockCtx('bus', 2)),
    third = new Bus(mockCtx('bus', 3))
  assert.deepEqual(
    [first, second, third].map((b) => [
      b.city.width,
      b.city.height,
      b.rides.length,
      b.queue.length,
      b.city.colors,
    ]),
    [
      [5, 5, 8, 48, 3],
      [7, 8, 32, 240, 5],
      [7, 7, 24, 180, 4],
    ],
  )
  assert.equal(second.rides.filter((r) => r.car.mystery).length, 4)
  assert.equal(second.city.tiles.filter((t) => t.stack.length > 1).length, 2)
  assert.ok(second.rides.some((r) => r.car.seats === 16))
  const story = mockCtx('bus', 1, 3312136524)
  story.level = { ...story.level, stage: 6, channel: 'campaign', seconds: 28, difficulty: 0.2 }
  const bus = new Bus(story)
  assert.equal(bus.rides.length, 10)
  assert.equal(bus.city.tiles.length, 10)
  assert.equal(bus.queue.length, 50)
  assert.ok(bus.suggested)
  assert.equal(bus.suggested.car.color, bus.head)
  pilot(bus)
  assert.equal(bus.status, 'won')
  for (const n of [1, 2, 3, 4, 5, 6, 14, 15, 35, 90, 150, 200, 1000000]) {
    for (const seed of [0, 55, 772, 12345, 0xffffffff]) {
      const city = generate(makeLevel('bus', n, seed))
      inspect(city)
      assert.equal(solve(city), true)
      assert.equal(city.tiles.filter((t) => t.stack.length > 1).length, n === 2 || n >= 6 ? 2 : 0)
      assert.equal(
        city.cars.some((c) => c.ice.length === 2),
        n >= 15,
      )
    }
  }
  first.city.cars[0].blocks.push(0)
  assert.equal(solve(first.city), false)
})

test('bus • blocked taps rebound without consuming a bay, four valid taps reserve four distinct spaces synchronously', () => {
  const ctx = mockCtx('bus', 1)
  const sounds: string[] = [],
    chimes: number[] = [],
    pops: string[] = []
  ctx.fx.sound = (name, n = 0) => {
    sounds.push(name)
    if (name === 'combo_chime_c5') chimes.push(n)
  }
  ctx.fx.pop = (_x, _y, p) => pops.push(String(p))
  const b = create(ctx)
  const blocked = b.rides.find((r) => b.visible(r) && b.blocker(r))!
  const blocker = b.blocker(blocked)!
  tap(b, blocked)
  assert.equal(b.free, 5)
  assert.equal(blocker.flash, 0)
  assert.equal(b.status, 'playing')
  assert.ok(sounds.includes('bus_blocked_bonk'))
  assert.ok(pops.includes(ctx.copy.milestonePops.blockedHonk))
  b.update(0.043)
  const recoil = vehicle(b, blocked)
  assert.ok(Math.hypot(recoil.x - blocked.pad.x, recoil.y - blocked.pad.y) > 3)
  b.down({ x: NaN, y: Infinity })
  b.down({ x: -300, y: -300 })
  const cells = b.city.order.slice(0, 4).map((id) => b.rides[id])
  for (const r of cells) {
    assert.ok(b.available(r))
    b.down(r.pad)
    b.move({ x: 360, y: 10 })
    b.up(r.pad)
    b.cancel()
    b.update(0.036)
  }
  assert.equal(b.free, 1)
  assert.equal(new Set(b.slots.filter((id) => id >= 0)).size, 4)
  assert.ok(cells.every((r) => r.phase === 'moving'))
  b.update(driveTime)
  assert.ok(cells.every((r) => r.phase === 'docked'))
  assert.ok(b.flight.length > 1)
  assert.equal(b.score, 0)
  const flying = flyer(b, b.flight[0])
  assert.ok(flying.air > 0 && Number.isFinite(flying.x + flying.y))
  b.update(1.9)
  assert.ok(chimes.length >= 4)
  assert.deepEqual(chimes.slice(0, 4), [1, 2, 3, 4])
  assert.ok(sounds.includes('bus_tire_park') && sounds.includes('bus_full_drift'))
  assert.equal(b.score, chimes.length)
  pilot(b)
  assert.equal(b.status, 'won')
  assert.equal(b.score, 48)
  assert.equal(chimes.length, 48)
})

function jam() {
  const b = create(mockCtx('bus', 2))
  for (let n = 0; n < 5; n++) {
    const r = b.rides.find((r) => b.available(r) && r.car.color !== b.head)
    assert.ok(r)
    tap(b, r)
  }
  b.update(0.44)
  assert.equal(b.free, 0)
  assert.equal(b.status, 'playing')
  assert.equal(b.statusDanger, 1)
  return b
}
test('bus • warning period allows an extra bay or a 20-passenger reorder, revival preserves every passenger', () => {
  const b = jam()
  assert.equal(b.revive(), false)
  assert.equal(b.use('smash'), false)
  assert.equal(b.use('break'), true)
  assert.equal(b.capacity, 6)
  b.update(1)
  assert.equal(b.status, 'playing')
  assert.equal(b.use('break'), true)
  assert.equal(b.capacity, 7)
  assert.equal(b.use('break'), false)
  const stalled = jam(),
    old = stalled.queue.slice()
  assert.equal(stalled.use('magnet'), true)
  assert.equal(stalled.use('magnet'), false)
  assert.deepEqual(stalled.queue.slice(20), old.slice(20))
  assert.deepEqual(stalled.queue.slice().sort(), old.sort())
  stalled.update(0.58)
  assert.ok(stalled.score > 0)
  const failed = jam(),
    all = failed.queue.slice().sort()
  failed.update(0.72)
  assert.equal(failed.status, 'lost')
  const held = failed.save()
  tap(failed, failed.suggested!)
  assert.deepEqual(failed.save(), held)
  assert.equal(failed.revive(), true)
  assert.equal(failed.revive(), false)
  assert.equal(failed.status, 'playing')
  assert.deepEqual(failed.queue.slice().sort(), all)
  failed.update(2.6)
  assert.ok(failed.score > 0 && failed.free > 0)
})

test('bus • tow remembers the blocked car, stacked bays emerge in order and two ice neighbors release their lock', () => {
  const b = create(mockCtx('bus', 2))
  const target = b.rides.find((r) => b.visible(r) && b.blocker(r))!
  tap(b, target)
  assert.equal(b.use('smash'), true)
  assert.equal(target.phase, 'moving')
  assert.ok(target.tow)
  b.update(0.18)
  assert.ok(vehicle(b, target).air > 60)
  b.update(0.21)
  assert.equal(target.phase, 'docked')
  const g = create(mockCtx('bus', 2)),
    stack = g.city.tiles.find((t) => t.stack.length > 1)!.stack
  const first = g.rides[stack[0]],
    next = g.rides[stack[1]]
  assert.ok(g.visible(first) && !g.visible(next))
  const firstIndex = g.city.order.indexOf(first.car.id)
  for (const id of g.city.order.slice(0, firstIndex + 1)) {
    tap(g, g.rides[id])
    g.update(1)
  }
  assert.ok(!g.visible(first) && g.visible(next) && next.reveal >= 0)
  const late = create(mockCtx('bus', 55))
  const frozen = late.rides.find((r) => r.car.ice.length === 2)!
  assert.equal(late.ice(frozen.car), 2)
  for (const id of late.city.order) {
    const r = late.rides[id]
    assert.ok(late.available(r))
    tap(late, r)
    if (!late.ice(frozen.car)) break
    late.update(1)
  }
  assert.equal(late.ice(frozen.car), 0)
  assert.ok(frozen.thaw >= 0)
})

test('bus • saves during dispatch, flight and last-seat departure are stable, malformed checkpoints restart cleanly', () => {
  const c = mockCtx('bus', 2)
  const bus = create(c)
  bus.use('break')
  tap(bus, bus.rides[bus.city.order[0]])
  const load = (saved: unknown) => new Bus({ ...c, saved })
  const roundtrip = () => {
    const data = JSON.stringify(bus.save())
    assert.ok(data.length < 48 * 1024)
    const other = load(JSON.parse(data))
    assert.deepEqual(other.save(), bus.save())
    return other
  }
  const moving = roundtrip()
  assert.equal(moving.capacity, 6)
  assert.equal(moving.rides.filter((r) => r.phase === 'docked').length, 1)
  bus.update(0.34)
  assert.ok(bus.flight.length > 0)
  const flight = roundtrip()
  assert.equal(flight.score, bus.cursor)
  pilot(flight)
  assert.equal(flight.status, 'won')
  const raw = bus.save()
  for (const data of [
    undefined,
    null,
    {},
    true,
    { ...raw, key: 'other' },
    { ...raw, cursor: -1 },
    { ...raw, cursor: bus.queue.length + 1 },
    { ...raw, slots: [0, 0, -1, -1, -1] },
    { ...raw, queue: raw.queue.map(() => 4) },
    { ...raw, order: raw.order.map(() => 7) },
    { ...raw, left: raw.left.map(() => 999) },
  ]) {
    const fresh = load(data)
    assert.equal(fresh.score, 0)
    assert.equal(fresh.free, 5)
  }
  for (let i = 0; i < 3000 && bus.cursor !== bus.queue.length; i++) {
    bus.pilot()
    bus.update(1 / 60)
  }
  assert.equal(bus.cursor, bus.queue.length)
  const last = roundtrip()
  last.update(1)
  assert.equal(last.status, 'won')
})

function stage(quality: Quality, stretch: number) {
  const width = 720 * stretch,
    height = 1280
  const camera = new T.PerspectiveCamera(45, width / height, 1, 17000)
  const scene = new T.Scene(),
    group = new T.Group()
  scene.add(group)
  const log: string[] = []
  const base = new T.BoxGeometry(1, 1, 1, 2, 2, 2).translate(0, 0.5, 0)
  base.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      Array.from({ length: base.getAttribute('position').count * 3 }, () => 0.48),
      3,
    ),
  )
  const k = {
    group,
    scene,
    camera,
    width,
    height,
    stretch,
    quality,
    angle(yaw: number, pitch: number, d = 1330) {
      camera.fov = (2 * Math.atan((height * 0.5) / d) * 180) / Math.PI
      camera.position.setFromSphericalCoords(d, ((90 - pitch) * Math.PI) / 180, (yaw * Math.PI) / 180)
      camera.lookAt(0, 0, 0)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
    },
    geometry(name: string, lod: boolean) {
      log.push(name)
      assert.equal(lod, true)
      if (lod) {
        const file = new URL('../assets/models/' + name + '.lod', import.meta.url)
        return unpackLod(Uint8Array.from(readFileSync(file)).buffer)
      }
      return base
    },
    mat() {
      return new T.MeshMatcapMaterial({ matcap: new T.Texture() })
    },
  } as unknown as Stage
  return { k, log, base }
}

test('bus • canvas fallback, high and low instancing, wide phones and resize use the same input and model anchors', () => {
  for (const [level, q, stretch] of [
    [1, 'high', 1],
    [2, 'med', 1.53],
    [154, 'low', 1],
  ] as const) {
    const ctx: Context = mockCtx('bus', level)
    ctx.reduce = q === 'low'
    ctx.quality = q
    const bus = create(ctx),
      canvas = createCanvas(720, 1280)
    const c = canvas.getContext('2d') as unknown as Canvas
    const saved = bus.save()
    const { k, log, base } = stage(q, stretch)
    const board = bus.mount(k)
    assert.deepEqual(bus.save(), saved)
    assert.deepEqual(log, [...models])
    assert.ok(!base.getAttribute('finish'))
    let visible = 0,
      triangles = 0
    k.group.traverseVisible((o) => {
      if (!(o instanceof T.Mesh)) return
      visible++
      triangles +=
        ((o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3) *
        (o instanceof T.InstancedMesh ? o.count : 1)
      if (o instanceof T.InstancedMesh) {
        const matrix = new T.Matrix4()
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, matrix)
          assert.ok(matrix.elements.every(Number.isFinite))
        }
      }
    })
    assert.ok(visible <= 20)
    if (q === 'low') assert.ok(triangles <= 25000)
    const initial = bus.rides.find((r) => bus.visible(r))!
    const model = k.group.children[initial.car.type + 1] as T.InstancedMesh
    const matrix = new T.Matrix4()
    model.getMatrixAt(0, matrix)
    const projected = new T.Vector3(0, 0.49, 0).applyMatrix4(matrix).project(k.camera)
    assert.ok(Math.abs(projected.x * 360 + 360 - initial.pad.x) < 0.02)
    assert.ok(Math.abs(640 - projected.y * 640 - initial.pad.y) < 0.02)
    const first = bus.rides[bus.city.order[0]]
    tap(bus, first)
    for (const dt of [0.12, 0.15, 0.32, 0.37]) {
      bus.update(dt)
      board.sync(bus.clock, dt)
      board.hud?.(c, bus.clock)
      bus.lite(c, bus.clock)
    }
    assert.ok(canvas.toBuffer('image/png').byteLength > 20000)
    assert.ok(bus.score > 0)
    board.dispose?.()
  }
})

function sceneCount(k: Stage) {
  let calls = 0,
    triangles = 0
  k.group.traverseVisible((o) => {
    if (!(o instanceof T.Mesh)) return
    calls++
    triangles +=
      ((o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3) *
      (o instanceof T.InstancedMesh ? o.count : 1)
  })
  return { calls, triangles }
}

test('bus • four seasonal docks, real round kitten tiers and the departing paper carp respond to progression', () => {
  const docks = new Set<string>()
  for (let season = 0; season < 4; season++) {
    const ctx = mockCtx('bus', 1, 3312136524)
    ctx.level = { ...ctx.level, channel: 'campaign', stage: season * 5 + 1 }
    const bus = create(ctx),
      { k, log } = stage('high', 1)
    const source = kitten('near', true)
    const original = Array.from(source.getAttribute('color').array)
    k.cub = (detail, paintable) => {
      if (detail !== 'near') return kitten(detail, true)
      assert.equal(paintable, true)
      return source
    }
    const board = bus.mount(k)
    assert.equal(seasonFor(ctx.level).index, season)
    docks.add((k.scene.background as T.Color).getHexString())
    assert.deepEqual(log, [...models])
    const ferry = k.group.getObjectByName('Lantern carp ferry') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    const flower = k.group.getObjectByName('Opening lotus') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    const cats = k.group.getObjectByName('Kittens near') as T.InstancedMesh
    assert.equal(cats.count, bus.queue.length)
    assert.equal(ferry.material.uniforms.sail.value, 0)
    assert.equal(flower.material.uniforms.bloom.value, 0)
    const initial = ferry.scale.x
    const run = cats.instanceMatrix.array.slice(0, 16)
    bus.update(0.15)
    board.sync(bus.clock, 0.15)
    assert.notDeepEqual(cats.instanceMatrix.array.slice(0, 16), run)
    assert.ok(ferryPose(0.86, 0).x < ferryPose(0, 0).x)
    pilot(bus)
    board.sync(bus.clock, 0)
    assert.equal(ferry.material.uniforms.sail.value, 1)
    assert.equal(flower.material.uniforms.bloom.value, 1)
    assert.equal(cats.count, 0)
    assert.ok(ferry.scale.x > initial && ferry.scale.x <= 0.65)
    assert.deepEqual(Array.from(source.getAttribute('color').array), original)
    assert.equal(source.getAttribute('color').itemSize, 3)
    assert.ok(source.getAttribute('fur'))
  }
  assert.equal(docks.size, 4)
})

test('bus • every passenger, car and contact shadow fits all three quality budgets through a seven-slot rush', () => {
  for (const quality of ['low', 'med', 'high'] as const)
    for (const n of [1, 2, 3, 4, 8, 17, 104, 196, 200]) {
      const ctx = mockCtx('bus', n)
      ctx.quality = quality
      ctx.reduce = n === 196
      const bus = create(ctx),
        { k } = stage(quality, n % 2 ? 1 : 1.55)
      if (n % 2 === 0) k.width = 1500
      k.cub = kitten
      const board = bus.mount(k)
      const cubs = ['Pocket kittens', 'Kittens tiny', 'Kittens far', 'Kittens near']
        .map((name) => k.group.getObjectByName(name))
        .filter((p): p is T.InstancedMesh => p instanceof T.InstancedMesh)
      const vehicles = k.group.children.slice(1, 6) as T.InstancedMesh[]
      const shadows = k.group.children.find(
        (o) => o instanceof T.InstancedMesh && o.material.transparent,
      ) as T.InstancedMesh
      const [maxTriangles, maxDraws] = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }[quality]
      if (ctx.reduce) {
        const matrices = cubs.map((c) => c.instanceMatrix.array.slice())
        bus.update(0.26)
        board.sync(bus.clock, 0.26)
        for (const [i, c] of cubs.entries()) assert.deepEqual(c.instanceMatrix.array, matrices[i])
      }
      const check = () => {
        const { calls, triangles } = sceneCount(k)
        assert.ok(
          calls <= maxDraws && triangles <= maxTriangles,
          quality + ' level ' + n + ' ' + calls + ' draws, ' + triangles + ' triangles',
        )
        const total = bus.queue.length - bus.score
        assert.equal(
          cubs.reduce((n, c) => n + c.count, 0),
          total,
        )
        const present = bus.rides.filter(
          (r) => r.phase !== 'gone' && (r.phase !== 'lot' || bus.visible(r)) && vehicle(bus, r).size > 0.005,
        )
        assert.equal(
          vehicles.reduce((n, c) => n + c.count, 0),
          present.length,
        )
        assert.equal(shadows.count, total + present.length)
        assert.ok(cubs[cubs.length - 1].count >= Math.min(5, total))
        if (quality !== 'low') assert.equal(cubs[0].count, 0)
      }
      check()
      assert.ok(bus.use('break') && bus.use('break'))
      for (const id of bus.city.order.slice(0, 7)) tap(bus, bus.rides[id])
      assert.equal(bus.free, 0)
      for (let i = 0; i < 1400 && bus.status === 'playing'; i++) {
        bus.pilot()
        bus.update(1 / 30)
        if (i < 40 || i % 5 === 0) {
          board.sync(bus.clock, 1 / 30)
          check()
        }
      }
      assert.equal(bus.status, 'won')
    }
})

test('bus • the animated lantern including crown, silk tails and ribbons clears the whole outside rail in every tier and aspect', () => {
  // Radius includes the full two-sided platform (widest curb is 52 px),
  // with extra tolerance for antialiasing and the cat bob at the edge.
  const bottom = new Float64Array(720)
  const radius = 56
  for (let s = 0; s < trackLength; s += 0.5) {
    const p = onTrack(s, 0, { x: 0, y: 0, size: 0, heading: 0 })
    for (let x = Math.max(0, Math.ceil(p.x - radius)); x <= Math.min(719, p.x + radius); x++)
      bottom[x] = Math.max(bottom[x], p.y + Math.sqrt(radius * radius - (x - p.x) ** 2))
  }
  const v = new T.Vector3()
  for (const quality of ['low', 'med', 'high'] as const)
    for (const stretch of [1, 1.55]) {
      const { k } = stage(quality, stretch)
      if (stretch > 1) k.width = 1500
      k.camera.aspect = k.width / k.height
      const game = create({ ...mockCtx('bus', 2), quality }),
        board = game.mount(k)
      const fish = k.group.getObjectByName('Lantern carp ferry') as T.Mesh
      const { position, color } = fish.geometry.attributes
      for (let step = 0; step <= 34; step++) {
        const t = step * 0.917
        game.clock = t
        game.cursor = Math.floor((step * game.queue.length) / 34)
        board.sync(t, 0)
        fish.updateMatrixWorld(true)
        assert.ok(fish.position.y < 0 && fish.scale.x <= 0.65)
        let left = 720,
          right = 0
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i)
          if (color.getW(i) === 1) {
            const bend = Math.sin(t * 4.5 - v.x * 0.058)
            v.z += 0.22 * bend * Math.max(0, v.x - 39)
            v.y += 0.126 * Math.cos(t * 3.9 - v.x * 0.066) * Math.max(0, v.x - 36)
            v.x += 0.52 * bend * Math.max(0, -v.y - 30)
          }
          v.applyMatrix4(fish.matrixWorld).project(k.camera)
          const x = 360 + (v.x * k.width * 0.5) / stretch,
            y = 640 - v.y * k.height * 0.5
          assert.ok(
            x > 600 && x < 713 && y < 373 && y > bottom[Math.round(x)],
            'carp crossed a rail: ' + x + ',' + y,
          )
          left = Math.min(left, x)
          right = Math.max(right, x)
        }
        assert.ok((right - left) * stretch > 60, 'lantern silhouette must remain readable')
      }
    }
})

test('bus • distant grade preserves foreground paint and only attenuates distant contrast', () => {
  const a = new T.Color().setRGB(1, 0, 0),
    b = new T.Color().setRGB(0, 1, 0)
  const contrast = (depth: number) => {
    const x = harborColor(a.clone(), depth, false),
      y = harborColor(b.clone(), depth, false)
    return (x.r - x.g - (y.r - y.g)) * 0.5
  }
  assert.ok(Math.abs(contrast(12) - 0.76 * 0.5) < 1e-6)
  assert.ok(Math.abs(contrast(62) - 0.65 * 0.44 * 0.08) < 1e-6)
  assert.ok(contrast(12) > contrast(36) && contrast(36) > contrast(62))
  const game = create(mockCtx('bus', 1)),
    { k } = stage('high', 1)
  game.mount(k)
  for (const mesh of k.group.children.slice(1, 6) as T.InstancedMesh[])
    assert.ok(!(mesh.material as T.ShaderMaterial).fragmentShader.includes('harborColor'))
})

test('bus • an exiting car temporarily covers the bay lettering underneath, without occupying the next bay', () => {
  const game = create(mockCtx('bus', 1)),
    first = game.rides[game.city.order[0]]
  tap(game, first)
  let passed = false
  for (let i = 0; i < 180; i++) {
    game.update(1 / 60)
    if (first.phase === 'leaving' && coveredBayLabels(game) & 2) {
      passed = true
      assert.equal(game.slots[1], -1)
    }
  }
  assert.ok(passed)
  assert.equal(coveredBayLabels(game), 0)
})

test('bus • overlapping touch areas prefer a free exit within 0.22 but never extend the outside hit radius', () => {
  const bus = create(mockCtx('bus', 2))
  const [open, blocked] = [bus.rides[2], bus.rides[3]]
  assert.ok(bus.available(open) && bus.visible(blocked) && bus.blocker(blocked))
  const y = blocked.pad.y
  // At the common edge, moving 22% of one combined normalized radius
  // towards the blocked car changes the winner. Both remain in range.
  const edge = open.pad.x + open.pad.w / 2
  const limit = 0.22 / (2 / open.pad.w + 2 / blocked.pad.w)
  const preferred = { x: edge + limit - 0.05, y },
    deliberate = { x: edge + limit + 0.05, y }
  assert.equal(bus.pick(preferred), open)
  assert.equal(bus.pick(deliberate), blocked)
  assert.equal(bus.pick(blocked.pad), blocked)
  const first = bus.rides[0].pad
  // Outside the shared 1.20 hot-zone (half-extent 0.60 of pad width).
  assert.equal(bus.pick({ x: first.x - first.w * 0.601, y: first.y }), undefined)
  bus.down(deliberate)
  assert.equal(bus.free, 5)
  assert.equal(blocked.bumped, bus.clock)
  bus.down(preferred)
  assert.equal(open.phase, 'moving')
  assert.equal(bus.free, 4)
  const next = bus.rides[bus.city.tiles[open.car.tile].stack[1]]
  assert.ok(bus.available(next))
  assert.equal(bus.pick(preferred), next)
  assert.equal(bus.pick(deliberate), blocked)
})

test('bus • every direction and all seven bays have continuous Bézier velocity, clear aisle centres and a forward docking tangent', () => {
  const seen = new Set<string>()
  const sample = { x: 0, y: 0, angle: 0 },
    left = { ...sample },
    right = { ...sample }
  const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-7)
  for (const n of [1, 2, 3, 8, 17, 104, 200]) {
    const bus = create(mockCtx('bus', n))
    for (const { pad } of bus.rides)
      for (const [slot, x] of bayX.entries()) {
        const route = planDrive(pad, slot)
        const dx = Math.sin(pad.angle),
          dy = Math.cos(pad.angle)
        seen.add([Math.round(dx), Math.round(dy), slot].join('/'))
        drivePose(route, 0, sample)
        near(sample.x, pad.x)
        near(sample.y, pad.y)
        near(sample.angle, pad.angle)
        let bends = 0
        for (const [i, span] of route.spans.entries()) {
          if (!i) continue
          const previous = route.spans[i - 1]
          const v1 = (previous.end.x - previous.second.x) / previous.duration
          const v2 = (previous.end.y - previous.second.y) / previous.duration
          near(previous.end.x, span.start.x)
          near(previous.end.y, span.start.y)
          near(v1, (span.first.x - span.start.x) / span.duration)
          near(v2, (span.first.y - span.start.y) / span.duration)
          assert.ok(Math.hypot(v1, v2) > 1e-4)
          const u = span.startTime / route.duration
          drivePose(route, u - 1e-7, left)
          drivePose(route, u + 1e-7, right)
          assert.ok(Math.abs(left.angle - right.angle) < 0.001)
          if (Math.abs(span.heading - previous.heading) > 0.5) bends++
        }
        assert.ok(bends >= 2)
        for (let i = 1; i < 44; i++) {
          const u = i / 44
          drivePose(route, u, sample)
          assert.ok(Number.isFinite(sample.x + sample.y + sample.angle))
          if (
            sample.x > garage.x &&
            sample.x < garage.x + garage.w &&
            sample.y > garage.y &&
            sample.y < garage.y + garage.h
          ) {
            near((sample.x - pad.x) * dy - (sample.y - pad.y) * dx, 0)
            near(turnAngle(sample.angle, pad.angle), 0)
            assert.ok((sample.x - pad.x) * dx + (sample.y - pad.y) * dy >= -1e-6)
          }
          drivePose(route, u - 1e-6, left)
          drivePose(route, u + 1e-6, right)
          const tangent = Math.atan2(right.x - left.x, right.y - left.y)
          assert.ok(Math.abs(turnAngle(tangent, sample.angle)) < 0.001)
        }
        drivePose(route, 1, sample)
        near(sample.x, x)
        near(sample.y, dockY)
        near(turnAngle(sample.angle, dockAngle), 0)
      }
  }
  assert.equal(seen.size, 28)
})

test('bus • a moving car’s actual 3D steering and HUD pose agree in portrait and wide shots without changing its reservation or travel time', () => {
  for (const stretch of [1, 1.55]) {
    const ctx = mockCtx('bus', 2)
    ctx.quality = 'low'
    const bus = create(ctx),
      { k } = stage('low', stretch)
    const board = bus.mount(k)
    const r = bus.rides.find((r) => bus.available(r) && Math.cos(r.pad.angle) > 0.5)!
    tap(bus, r)
    const route = r.route
    assert.ok(route)
    const mesh = k.group.children[1 + r.car.type] as T.InstancedMesh
    const index = bus.rides.filter(
      (x) => x.car.id < r.car.id && x.car.type === r.car.type && bus.visible(x),
    ).length
    const matrix = new T.Matrix4()
    for (let i = 0; i < 47; i++) {
      bus.update(driveTime / 48)
      assert.equal(r.phase, 'moving')
      assert.equal(r.route, route)
      assert.equal(bus.slots[r.slot], r.car.id)
      board.sync(bus.clock, driveTime / 48)
      mesh.getMatrixAt(index, matrix)
      const center = new T.Vector3(0, 0.49, 0).applyMatrix4(matrix)
      const front = new T.Vector3(0, 0, 1).transformDirection(matrix)
      front.y = 0
      front.multiplyScalar(35).add(center).project(k.camera)
      center.project(k.camera)
      const p = vehicle(bus, r)
      assert.ok(Math.abs(center.x * 360 + 360 - p.x) < 0.02)
      assert.ok(Math.abs(640 - center.y * 640 - p.y) < 0.02)
      const heading = Math.atan2((front.x - center.x) * 360, (center.y - front.y) * 640)
      assert.ok(Math.abs(turnAngle(heading, p.angle)) < 0.001)
    }
    bus.update(driveTime / 48 + 0.000001)
    assert.equal(r.phase, 'docked')
    assert.equal(r.route, undefined)
    assert.equal(bus.slots[r.slot], r.car.id)
  }
})

test('bus • combo and full-bus floating captions start clear of the conductor bubble and waiting queue', () => {
  const ctx = mockCtx('bus', 1)
  const comboYs: number[] = [],
    popYs: number[] = []
  ctx.fx.combo = (_n, _x, y = 0) => comboYs.push(y)
  ctx.fx.pop = (_x, y) => popYs.push(y)
  const bus = create(ctx)
  pilot(bus)
  assert.equal(bus.status, 'won')
  assert.ok(comboYs.length > 0 && popYs.length > 0)
  // Conductor bubble sits at (360, 273) (tail y=319); heart queue reaches y=341.
  // JuiceController floats labels upward by 157px plus ~32px half-height (189px total).
  for (const y of [...comboYs, ...popYs]) {
    assert.ok(y - 189 > 341, 'caption start y=' + y + ' overlaps conductor/queue zone')
  }
})
