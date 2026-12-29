import assert from 'node:assert/strict'
import test from 'node:test'
import { createCanvas } from '@napi-rs/canvas'
import { TimeBank, FramePacer, DisplayRefresh, RenderDensity } from '../src/core/quality'
import { mount } from '../src/host'
import type { Packs } from '../src/core/registry'
import { SoundBoard } from '../src/sound'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)

test('time bank • an isolated stall advances one safe step, then pays back at most four milliseconds', () => {
  for (const dt of [1000 / 60, 1000 / 30]) {
    const bank = new TimeBank()
    const first = bank.advance(125)
    near(first, 1000 / 30)
    near(first + bank.owedMs, 125)
    let actual = first
    for (let i = 1; i <= 30; i++) {
      const before = bank.owedMs,
        step = bank.advance(dt)
      assert.ok(step >= dt && step <= dt + 4)
      near(step - dt, before - bank.owedMs)
      actual += step
    }
    near(bank.owedMs, 0)
    near(actual, 125 + dt * 30)
  }
})

test('time bank • bounded debt, no background catch-up and no permanent slow motion on 20 Hz hardware', () => {
  const bank = new TimeBank()
  near(bank.advance(4000), 1000 / 30)
  assert.equal(bank.owedMs, 104)
  for (const value of [0, Number.NaN, -16, Number.POSITIVE_INFINITY]) {
    assert.equal(bank.advance(value), 0)
    assert.equal(bank.owedMs, 104)
  }
  bank.reset()
  near(bank.advance(16), 16)
  let elapsed = 0
  for (let i = 0; i < 60; i++) elapsed += bank.advance(50)
  near(elapsed, 3000)
  assert.equal(bank.owedMs, 0)
})

test('time bank • alternating mobile GC and normal callbacks conserve all admitted time even at capacity', () => {
  const bank = new TimeBank()
  let elapsed = 0,
    raw = 0,
    peak = 0
  for (let i = 0; i < 100; i++) {
    const dt = i % 2 === 0 ? 86 : 16
    raw += dt
    elapsed += bank.advance(dt)
    near(elapsed + bank.owedMs, raw)
    peak = Math.max(peak, bank.owedMs)
  }
  assert.equal(peak, 104)
  for (let i = 0; i < 26; i++) elapsed += bank.advance(16)
  near(elapsed, raw + 26 * 16)
  assert.equal(bank.owedMs, 0)
})

test('frame pacing • timestamps starting at zero and quantized 60/90/120/144 Hz callbacks keep the target cadence', () => {
  for (const capped of [false, true])
    for (const rate of [60, 90, 120, 144]) {
      const pace = new FramePacer()
      const accepted: number[] = []
      for (let i = 0; i <= rate * 5; i++) {
        const frame = pace.sample(Math.round((1000 * i) / rate), capped)
        if (frame !== undefined) accepted.push(frame)
      }
      assert.equal(accepted[0], 0)
      assert.equal(accepted.length, (capped ? 30 : 60) * 5 + 1, 'display ' + rate + ' capped ' + capped)
      near(
        accepted.reduce((a, b) => a + b, 0),
        5000,
      )
      assert.equal(pace.sample(4, capped), 0)
      assert.equal(pace.sample(5, capped), undefined)
      pace.reset()
      assert.equal(pace.sample(60000, capped), 0)
    }
  // Explicit 90/120 Hz pacing eliminates alternating 22/11 ms intervals on high-refresh H5 displays.
  for (const rate of [60, 90, 120] as const) {
    const det = new DisplayRefresh()
    const pace = new FramePacer()
    const intervals: number[] = []
    for (let i = 0; i <= rate * 2; i++) {
      const ts = (1000 * i) / rate
      det.observe(ts)
      const frame = pace.sample(ts, false, rate)
      if (frame !== undefined && frame > 0) intervals.push(frame)
    }
    assert.equal(det.target, rate)
    assert.equal(intervals.length, rate * 2)
    for (const dt of intervals) assert.ok(Math.abs(dt - 1000 / rate) < 0.25, rate + 'Hz dt=' + dt)
  }
})

test('resolution • adapt to sustained missed deadlines, cool down and recover one step at a time in each tier', () => {
  for (const q of ['low', 'med', 'high'] as const) {
    const d = new RenderDensity()
    const normal = 1000 / (q === 'low' ? 30 : 60)
    const frames = (ms: number, dt: number, cost: number) => {
      for (let j = 0; j < ms / dt; j++) d.observe(dt, cost, q)
    }
    frames(3000, normal, normal * 0.39)
    d.observe(176, 94, q)
    frames(2100, normal, normal * 0.39)
    assert.equal(d.factor, 1)
    frames(1600, normal * 1.62, 2)
    assert.equal(d.factor, 0.84)
    frames(900, normal * 1.62, 2)
    assert.equal(d.factor, 0.84)
    frames(3400, normal * 1.62, 2)
    assert.equal(d.factor, 0.7)
    frames(2000, normal, 3)
    assert.equal(d.factor, 0.7)
    frames(3350, normal, 3)
    assert.equal(d.factor, 0.84)
    frames(4600, normal, 3)
    assert.equal(d.factor, 1)
    frames(2100, normal, normal * 0.91)
    assert.equal(d.factor, 0.84)
  }
})

test('resolution • pressure recovery waits for multiple healthy windows and ignores invalid measurements', () => {
  const d = new RenderDensity()
  d.pressure()
  for (let i = 0; i < 500; i++) {
    d.observe(Number.POSITIVE_INFINITY, 0, 'low')
    d.observe(33, Number.NaN, 'low')
    d.observe(0, -1, 'low')
  }
  assert.equal(d.factor, 0.7)
  for (let i = 0; i < 170; i++) d.observe(1000 / 30, 3, 'low')
  assert.equal(d.factor, 0.7)
  d.interrupt()
  for (let i = 0; i < 60; i++) d.observe(1000 / 30, 3, 'low')
  assert.equal(d.factor, 0.7)
  for (let i = 0; i < 110; i++) d.observe(1000 / 30, 3, 'low')
  assert.equal(d.factor, 0.84)
})

test('native host • low tier keeps audio, hides discard debt, delayed GC coalesces warnings and cannot run after disposal', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const memory = t.mock.method(SoundBoard.prototype, 'lowMemory', () => {})
  const events = new Map<string, Set<(e: unknown) => void>>()
  let collected = 0
  const api: any = {
    getSystemInfoSync: () => ({ windowWidth: 360, windowHeight: 640, pixelRatio: 1, modelLevel: 3 }),
    triggerGC: () => {
      collected++
    },
    setStorageSync() {},
  }
  for (const key of ['MemoryWarning', 'Show', 'Hide']) {
    const listeners = new Set<(e: unknown) => void>()
    events.set(key, listeners)
    api['on' + key] = (fn: (e: unknown) => void) => listeners.add(fn)
    api['off' + key] = (fn: (e: unknown) => void) => listeners.delete(fn)
  }
  function emit(name: string) {
    events.get(name)!.forEach((fn) => fn({ level: 10 }))
  }
  let frame: FrameRequestCallback
  const original = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame')
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    value: (cb: FrameRequestCallback) => {
      frame = cb
      return 1
    },
  })
  const app = mount({
    canvas: createCanvas(360, 640),
    api,
    target: 'wx',
    packs: {},
    assets: {},
    present() {},
  })
  try {
    await app.ready
    assert.equal(app.game.quality, 'low')
    assert.equal(memory.mock.callCount(), 0)
    frame!(0)
    frame!(100)
    near(app.game.now * 1000, 1000 / 30)
    frame!(134)
    near(app.game.now * 1000, 1000 / 30 + 38)
    emit('Hide')
    const paused = app.game.now
    frame!(6000)
    emit('Show')
    frame!(6600)
    frame!(6634)
    near((app.game.now - paused) * 1000, 34)
    emit('MemoryWarning')
    assert.equal(memory.mock.callCount(), 1)
    t.mock.timers.tick(170)
    emit('MemoryWarning')
    t.mock.timers.tick(299)
    assert.equal(collected, 0)
    t.mock.timers.tick(1)
    assert.equal(collected, 1)
    emit('MemoryWarning')
  } finally {
    app.dispose()
    if (original) Object.defineProperty(globalThis, 'requestAnimationFrame', original)
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  }
  t.mock.timers.tick(500)
  assert.equal(collected, 1)
  for (const listeners of events.values()) assert.equal(listeners.size, 0)
})

test('native Canvas2D • wait for feature art after opening its subpackage and before resolving enter', async () => {
  const packs: Packs = {}
  const steps: string[] = []
  let complete: () => void = () => {
    throw Error('no image')
  }
  const api = {
    getSystemInfoSync: () => ({ windowWidth: 360, windowHeight: 640, modelLevel: 2 }),
    loadSubpackage({ name, success }: { name: string; success: () => void }) {
      steps.push(name)
      packs.bus = {
        create() {
          throw Error('not mounted')
        },
      }
      success()
    },
    createImage() {
      const image: any = {
        set src(name: string) {
          steps.push(name)
          complete = () => image.onload()
        },
      }
      return image
    },
    setStorageSync() {},
  }
  const src = 'subpackages/bus/vfx_bus_test.png'
  const app = mount({
    canvas: createCanvas(360, 640),
    api,
    target: 'tt',
    packs,
    assets: { 'bus:vfx_bus_test': src },
    present() {},
  })
  try {
    await app.ready
    assert.equal(steps.length, 0)
    const wait = app.game.port.enter('bus').then((pack) => {
      steps.push('entered')
      return pack
    })
    await new Promise<void>((resolve) => setImmediate(resolve))
    assert.deepEqual(steps, ['pkg-bus', src])
    complete()
    assert.equal(await wait, packs.bus)
    assert.deepEqual(steps, ['pkg-bus', src, 'entered'])
  } finally {
    app.dispose()
  }
})
