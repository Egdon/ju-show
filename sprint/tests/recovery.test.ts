import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settle } from 'node:timers/promises'
import { createCanvas } from '@napi-rs/canvas'
import { InterstitialGate } from '../src/core/ad-manager'
import { clearRetryLayouts, makeLevel, retryLayout } from '../src/core/config'
import { dict } from '../src/core/copy'
import { benchmark, chooseQuality } from '../src/core/quality'
import { campaign } from '../src/campaign/director'
import { fresh, loadSave, restartsBoard } from '../src/core/save'
import { modes } from '../src/core/types'
import { layout, mount } from '../src/host'
import { AssetBank } from '../src/world/assets'
import { WorldRenderer } from '../src/world/render'
import { fixture } from './fixture'

const base = Date.parse('2026-12-15T11:12:00+08:00')
test('round trip / actual 2.1 saves keep compatible play, flag a new board and no stale inventory or revival state', async () => {
  const { all: legacy } = await import(new URL('../legacy-v2.1/src/core/all.ts', import.meta.url).href)
  const { makeLevel: free, mockCtx } = await import(
    new URL('../legacy-v2.1/src/core/config.ts', import.meta.url).href
  )
  for (const id of modes) {
    const old = legacy[id].create(mockCtx(id, 1))
    for (let j = 0; j < 65; j++) {
      old.pilot()
      old.update(1 / 30)
    }
    const parsed = {
      ...fresh(base),
      checkpoint: { level: free(id, 1), state: old.save(), elapsed: 2167, used: 0, revived: false },
    }
    const changed = ['gate', 'rescue', 'screw'].includes(id)
    if (changed) Object.assign(parsed.checkpoint, { elapsed: 12009, used: 2, revived: true })
    Object.assign(parsed, {
      fishCoins: 222,
      crowns: 72,
      skins: { unlocked: [0, 2, 7], equipped: 2 },
      powerUps: { break: 0, magnet: 3, smash: 0 },
    })
    const f = fixture(base),
      g = f.game
    Object.assign(f.save, loadSave(parsed, undefined, base))
    assert.ok(f.save.checkpoint)
    assert.equal(restartsBoard(f.save.checkpoint), changed)
    await g.boot()
    f.tap('go')
    await g.opened
    assert.equal(g.page, 'play')
    assert.equal(g.level.mode, id)
    assert.equal(g.level.index, 1)
    assert.equal(f.save.fishCoins, 222)
    assert.equal(f.save.crowns, 72)
    assert.equal(g.skin, 2)
    assert.deepEqual(f.save.powerUps, parsed.powerUps)
    if (changed) {
      assert.equal(g.revived, false)
      assert.equal(g['used'], 0)
      assert.equal(g.gameTime, 0)
      assert.equal(g.overlay, '')
      assert.equal(g.toast, dict.system.boardChanged)
      assert.ok(!f.save.checkpoint)
      if (id === 'gate') {
        f.tick(45)
        assert.ok(g.mode!.progress > 0)
        assert.equal(JSON.parse(f.encoded()).checkpoint?.state !== undefined, true)
      }
    } else {
      assert.equal(g.overlay, 'pause', id)
      assert.ok(g.context?.restored, id)
      assert.equal(g.gameTime, parsed.checkpoint.elapsed / 1000)
      assert.ok(g.mode!.progress >= old.progress - 0.04)
    }
    g.destroy()
    old.dispose?.()
  }
})
test('round trip / every current gameplay mode explicitly accepts valid checkpoints and rejects stale metadata for invalid state', async () => {
  for (const id of modes) {
    const f = fixture(),
      g = f.game
    await g.boot()
    f.tap('menu')
    f.tap('free:' + id)
    await g.opened
    f.tick(53, true)
    g.checkpoint()
    const cp = JSON.parse(f.encoded()).checkpoint
    assert.ok(cp?.state, id)
    await g.begin(cp.level, cp)
    assert.ok(g.context?.restored, id)
    assert.equal(g.overlay, 'pause')
    const bad = { ...cp, state: { v: 3, format: 22, seed: -80 }, elapsed: 5203, revived: true, used: 77 }
    f.save.checkpoint = bad
    await g.begin(cp.level, bad)
    assert.equal(g.overlay, '')
    assert.equal(g.gameTime, 0)
    assert.equal(g['used'], 0)
    assert.equal(g.revived, false)
    assert.equal(g.toast, dict.system.boardChanged)
    assert.equal(f.save.checkpoint, undefined)
    g.destroy()
  }
})

test('interstitial / pending show, missing close, errors, dismissal, disposal and late callbacks settle exactly once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const event of ['error', 'close', 'dispose', 'pending', 'shown-no-close', 'throw']) {
    let close = () => {},
      error = () => {},
      removed = 0
    const api = {
      createInterstitialAd: () => ({
        show() {
          if (event === 'throw') throw Error('no fill')
          if (event === 'shown-no-close') return Promise.resolve()
          return new Promise(() => {})
        },
        onClose(cb: () => void) {
          close = cb
        },
        onError(cb: () => void) {
          error = cb
        },
        offClose() {
          removed++
        },
        offError() {
          removed++
        },
      }),
    }
    const ig = new InterstitialGate(api, 'unit', base - 1e6),
      s = fresh(base)
    const pending = ig.tryShow(s, 9, base)
    await settle()
    if (event === 'error') {
      error()
      close()
    }
    if (event === 'close') close()
    if (event === 'dispose') ig.dispose()
    if (event === 'pending') t.mock.timers.tick(8001)
    if (event === 'shown-no-close') t.mock.timers.tick(90001)
    assert.equal(await pending, event === 'close' ? 'shown' : 'err')
    const before = JSON.stringify(s.adStats)
    close()
    error()
    assert.equal(removed, 2)
    assert.equal(JSON.stringify(s.adStats), before)
    assert.equal(s.adStats.interstitialToday, Number(event === 'close'))
    assert.equal(ig.eligible(s, 9, base + 1e6), true)
    ig.dispose()
  }
})
test('interstitial / an error before show settles cannot leave the win page locked', async () => {
  const f = fixture(),
    g = f.game
  let error = () => {}
  Object.assign(f.port, {
    interstitial: new InterstitialGate(
      {
        createInterstitialAd: () => ({
          show: () => new Promise(() => {}),
          onError: (cb: () => void) => (error = cb),
          onClose() {},
        }),
      },
      'fixture',
      f.base,
    ),
  })
  f.save.campaignStage = 4
  f.save.campaignClearedMax = 3
  await g.boot(campaign(4))
  for (let i = 0; i < 3000 && g.page === 'play'; i++) f.tick(1, true)
  assert.equal(g.page, 'won')
  f.advance(240000)
  f.tap('next')
  error()
  await g.opened
  assert.equal(g.level.stage, 5)
  assert.equal(g.page, 'play')
  assert.equal(f.save.adStats.interstitialToday, 0)
  f.tap('pause')
  assert.equal(g.overlay, 'pause')
  g.destroy()
})

test('interstitial / failed show triggers ad.load() recovery while close and dispose do not', async () => {
  for (const kind of ['reject', 'throw', 'close', 'dispose'] as const) {
    let loads = 0
    let onClose = () => {}
    const ad = {
      load: () => {
        loads++
        return Promise.resolve()
      },
      show: () => {
        if (kind === 'throw') throw Error('sync fail')
        if (kind === 'reject') return Promise.reject(Error('no fill'))
        return new Promise<void>(() => {})
      },
      onClose: (cb: () => void) => {
        onClose = cb
      },
      onError() {},
      offClose() {},
      offError() {},
      destroy() {},
    }
    const gate = new InterstitialGate({ createInterstitialAd: () => ad }, 'unit', base - 1e6)
    const s = fresh(base)
    const p = gate.tryShow(s, 6, base)
    await settle()
    if (kind === 'close') onClose()
    if (kind === 'dispose') gate.dispose()
    assert.equal(await p, kind === 'close' ? 'shown' : 'err')
    assert.equal(loads, kind === 'reject' || kind === 'throw' ? 1 : 0, kind)
    gate.dispose()
  }
})

test('runtime / quality parsing, iOS tiering, capsule layout, retryLayout clear, and native ecosystem hooks', async () => {
  assert.equal(benchmark({ memorySize: '2048 MB', benchmarkLevel: 35 }), 'low')
  assert.equal(benchmark({ memorySize: '6 GB', platform: 'ios', benchmarkLevel: -1 }), 'high')
  assert.equal(
    benchmark({ platform: 'ios', benchmarkLevel: -1, model: 'iPhone 15 Pro<iPhone16,1>' }),
    'high',
  )
  assert.equal(
    benchmark({ platform: 'ios', benchmarkLevel: -1, screenWidth: 390, screenHeight: 844, pixelRatio: 3 }),
    'high',
  )
  assert.equal(
    benchmark({ platform: 'ios', benchmarkLevel: -1, model: 'iPhone 11<iPhone12,1>', screenWidth: 414, screenHeight: 896, pixelRatio: 2 }),
    'med',
  )
  assert.equal(
    benchmark({ platform: 'ios', benchmarkLevel: -1, model: 'iPhone 7<iPhone9,1>', screenWidth: 375, screenHeight: 667, pixelRatio: 2 }),
    'low',
  )
  assert.equal(
    await chooseQuality({
      getDeviceInfo: () => ({ platform: 'ios', benchmarkLevel: -1 }),
      getWindowInfo: () => ({ screenWidth: 390, screenHeight: 844, pixelRatio: 3 }),
    }),
    'high',
  )

  // Tall phone clears capsule via vertical slack without squeezing top down to cap.bottom + 3.
  const tall = layout({
    width: 390,
    height: 844,
    dpr: 3,
    top: 54,
    bottom: 34,
    cap: { top: 51, bottom: 83, left: 296, right: 383 },
  })
  assert.equal(tall.cap?.bottom, 83)
  assert.ok(tall.y + 14 * tall.scale >= 86)
  assert.ok(tall.scale > 0.54)
  // Compact 16:9 screen shifts just enough so top HUD clears the capsule.
  const compact = layout({
    width: 375,
    height: 667,
    dpr: 2,
    top: 20,
    bottom: 0,
    cap: { top: 26, bottom: 58, left: 281, right: 368 },
  })
  assert.ok(compact.y + 14 * compact.scale >= 60.5)

  // retryLayout registry clears cached blueprints on demand and MemoryWarning.
  let builds = 0
  const cached = retryLayout((lvl) => ({ n: ++builds, id: lvl.index }))
  const lvl = makeLevel('gate', 1)
  const first = cached(lvl)
  assert.equal(cached(lvl), first)
  clearRetryLayouts()
  assert.notEqual(cached(lvl), first)
  assert.equal(builds, 2)

  // Native host wires WX ecosystem hooks and suspends/blocks input during home-return interstitial.
  const calls: string[] = []
  let timelineCb: (() => { title: string; query: string }) | undefined
  let updateReadyCb: (() => void) | undefined
  let appliedUpdate = 0
  let closeInterstitial: (() => void) | undefined
  const events = new Map<string, Set<(e: any) => void>>()
  let frameCb: FrameRequestCallback | undefined
  const origRaf = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame')
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    value: (cb: FrameRequestCallback) => {
      frameCb = cb
      return 1
    },
  })
  const api: any = {
    getWindowInfo: () => ({ windowWidth: 360, windowHeight: 640, pixelRatio: 1, safeArea: { top: 0, bottom: 640 } }),
    getDeviceInfo: () => ({ modelLevel: 3 }),
    setStorageSync() {},
    showShareMenu: () => calls.push('showShareMenu'),
    setKeepScreenOn: () => calls.push('setKeepScreenOn'),
    onShareTimeline: (fn: () => { title: string; query: string }) => {
      timelineCb = fn
    },
    offShareTimeline: (fn: () => { title: string; query: string }) => {
      if (timelineCb === fn) timelineCb = undefined
    },
    getUpdateManager: () => ({
      onUpdateReady: (cb: () => void) => {
        updateReadyCb = cb
      },
      applyUpdate: () => {
        appliedUpdate++
      },
    }),
    showModal: (opts: any) => {
      calls.push('showModal')
      opts.success?.({ confirm: true })
    },
    createInterstitialAd: () => ({
      onClose: (cb: () => void) => {
        closeInterstitial = cb
      },
      offClose: () => {
        closeInterstitial = undefined
      },
      onError() {},
      offError() {},
      show: () => Promise.resolve(),
      destroy() {},
    }),
  }
  for (const key of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'MemoryWarning', 'Hide', 'Show']) {
    const set = new Set<(e: any) => void>()
    events.set(key, set)
    api['on' + key] = (fn: (e: any) => void) => set.add(fn)
    api['off' + key] = (fn: (e: any) => void) => set.delete(fn)
  }
  const app = mount({
    canvas: createCanvas(360, 640),
    api,
    target: 'wx',
    packs: {},
    assets: {},
    interstitial: 'unit-home',
    present() {},
  })
  try {
    await app.ready
    assert.ok(calls.includes('showShareMenu'))
    assert.ok(calls.includes('setKeepScreenOn'))
    assert.ok(timelineCb && typeof timelineCb().title === 'string' && typeof timelineCb().query === 'string')
    // Update during play must pause before showModal, and must not force-restart if showModal throws or is missing.
    app.game.page = 'play'
    app.game.overlay = ''
    const origShowModal = api.showModal
    api.showModal = () => {
      throw Error('modal unavailable')
    }
    updateReadyCb?.()
    assert.equal(app.game.overlay, 'pause')
    assert.equal(appliedUpdate, 0)
    api.showModal = undefined
    updateReadyCb?.()
    assert.equal(appliedUpdate, 0)
    api.showModal = origShowModal
    app.game.overlay = ''
    updateReadyCb?.()
    assert.equal(app.game.overlay, 'pause')
    assert.ok(calls.includes('showModal'))
    assert.equal(appliedUpdate, 1)
    app.game.page = 'home'
    app.game.overlay = ''

    // Trigger MemoryWarning -> clears retryLayout cache.
    const beforeMem = cached(lvl)
    events.get('MemoryWarning')!.forEach((fn) => fn({ level: 10 }))
    assert.notEqual(cached(lvl), beforeMem)

    // Returning from won -> home triggers eligible interstitial and blocks touch until closed.
    app.game.level = { ...app.game.level, stage: 5 }
    app.game.page = 'won'
    frameCb!(1000)
    app.game.page = 'home'
    app.game.actionCount++
    // Make interstitial eligible by advancing clock past 180s boot protection.
    const future = Date.now() + 240_000
    ;(app.game.port as any).clock = () => future
    frameCb!(1040)
    await settle()
    assert.ok(closeInterstitial, 'home-return interstitial should be active')
    // Touch start on primary CTA while interstitial is active must be ignored.
    const actionsBefore = app.game.actionCount
    events.get('TouchStart')!.forEach((fn) => fn({ changedTouches: [{ identifier: 1, clientX: 180, clientY: 444 }] }))
    events.get('TouchEnd')!.forEach((fn) => fn({ changedTouches: [{ identifier: 1, clientX: 180, clientY: 444 }] }))
    assert.equal(app.game.actionCount, actionsBefore)
    closeInterstitial!()
    await settle()
  } finally {
    app.dispose()
    if (origRaf) Object.defineProperty(globalThis, 'requestAnimationFrame', origRaf)
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  }
  assert.equal(timelineCb, undefined)
})

test('runtime / stale asset upgrade rejection ignores superseded tier and active failure invokes fallbackQuality', async (t) => {
  const realReady = AssetBank.prototype.ready
  const realEnsure = AssetBank.prototype.ensure
  const realWorldReady = WorldRenderer.prototype.ready
  const realWorldFrame = WorldRenderer.prototype.frame
  const origWarn = console.warn
  const rejectors: Array<(err: Error) => void> = []
  let readyOverride: (mode: string, q: string) => boolean = () => true
  let ensureImpl: (mode: string, q: string) => Promise<void> = () => Promise.resolve()
  AssetBank.prototype.ready = function (mode, q) {
    return readyOverride(mode, q)
  }
  AssetBank.prototype.ensure = function (mode, q = 'high') {
    return ensureImpl(mode, q)
  }
  WorldRenderer.prototype.ready = () => ({ sync() {} })
  WorldRenderer.prototype.frame = () => ({ sync() {} })
  console.warn = () => {}

  let frameCb: FrameRequestCallback | undefined
  const origRaf = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame')
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    value: (cb: FrameRequestCallback) => {
      frameCb = cb
      return 1
    },
  })
  const secondary = createCanvas(4, 4) as any
  const api: any = {
    getWindowInfo: () => ({ windowWidth: 360, windowHeight: 640, pixelRatio: 1, safeArea: { top: 0, bottom: 640 } }),
    getDeviceInfo: () => ({ modelLevel: 3 }),
    setStorageSync() {},
    createCanvas: () => secondary,
  }
  void frameCb
  try {
    // Minimal WebGL1 test double sufficient for Three.js WebGLRenderer construction & draw() upgrade path.
    let nextEnum = 0x10000
    const glTarget: Record<string, any> = {
      canvas: secondary,
      getContextAttributes: () => ({ alpha: false }),
      isContextLost: () => false,
      getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
      getExtension: (name: string) =>
        name === 'ANGLE_instanced_arrays'
          ? { vertexAttribDivisorANGLE() {}, drawElementsInstancedANGLE() {}, drawArraysInstancedANGLE() {} }
          : name === 'OES_element_index_uint' || name === 'OES_standard_derivatives'
            ? {}
            : null,
      getParameter: (id: number) => {
        if (id === fakeGl.VERSION) return 'WebGL 1.0'
        if (id === fakeGl.SHADING_LANGUAGE_VERSION) return 'WebGL GLSL ES 1.0'
        if (id === fakeGl.SCISSOR_BOX || id === fakeGl.VIEWPORT) return [0, 0, secondary.width, secondary.height]
        return 256
      },
      getShaderInfoLog: () => '',
      getProgramInfoLog: () => '',
      getShaderParameter: () => true,
      getProgramParameter: (_: unknown, id: number) => (id === fakeGl.LINK_STATUS ? true : 0),
      getUniformLocation: () => ({}),
      getAttribLocation: () => 0,
      getSupportedExtensions: () => ['ANGLE_instanced_arrays', 'OES_element_index_uint'],
    }
    const fakeGl: any = new Proxy(glTarget, {
      get(obj, key) {
        if (typeof key !== 'string') return
        if (!(key in obj)) {
          if (/^[A-Z][A-Z0-9_]*$/.test(key)) obj[key] = nextEnum++
          else if (key.startsWith('create')) obj[key] = () => ({})
          else obj[key] = () => {}
        }
        return obj[key]
      },
    })
    secondary.getContext = (kind: string) => (kind === 'webgl' ? fakeGl : null)

    const app = mount({
      canvas: createCanvas(360, 640),
      api,
      target: 'wx',
      packs: {},
      assets: {},
    })
    try {
      await app.ready
      assert.ok(app.stats(), 'mock WebGL engine should be active')
      const fallbackCalls: string[] = []
      ;(app.game as any).fallbackQuality = (q: 'low' | 'med' | 'high') => {
        fallbackCalls.push(q)
        app.game.quality = q
      }

      // Case 1: stale 'high' rejection after switching to 'med' must NOT overwrite 'med' to 'low'.
      readyOverride = (_, q) => q !== 'high'
      ensureImpl = (_, q) =>
        q === 'high'
          ? new Promise<void>((_, reject) => {
              rejectors.push(reject)
            })
          : Promise.resolve()
      app.game.quality = 'high'
      app.redraw()
      assert.equal(rejectors.length, 1)
      app.game.quality = 'med'
      rejectors.shift()!(Error('stale high fail'))
      await settle()
      await settle()
      assert.equal(app.game.quality, 'med')
      assert.deepEqual(fallbackCalls, [])

      // Case 2: active 'high' rejection invokes fallbackQuality('low') and preserves WebGL engine.
      app.game.quality = 'high'
      app.redraw()
      assert.equal(rejectors.length, 1)
      rejectors.shift()!(Error('active high fail'))
      await settle()
      await settle()
      assert.equal(app.game.quality, 'low')
      assert.deepEqual(fallbackCalls, ['low'])
      assert.ok(app.stats(), 'WebGL engine should stay active after low-tier fallback')
    } finally {
      app.dispose()
    }
  } finally {
    AssetBank.prototype.ready = realReady
    AssetBank.prototype.ensure = realEnsure
    WorldRenderer.prototype.ready = realWorldReady
    WorldRenderer.prototype.frame = realWorldFrame
    console.warn = origWarn
    if (origRaf) Object.defineProperty(globalThis, 'requestAnimationFrame', origRaf)
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  }
})
