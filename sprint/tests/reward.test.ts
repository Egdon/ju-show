import test from 'node:test'
import assert from 'node:assert/strict'
import { RewardGate } from '../src/reward'

type Callback = (notice?: unknown) => void
function deferred() {
  let resolve!: () => void
  let reject!: () => void
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

function host(sdk = '3.7.7') {
  const options: unknown[] = []
  const loads = new Set<Callback>(),
    closes = new Set<Callback>(),
    errors = new Set<Callback>()
  let pulls = 0,
    shows = 0,
    destroyed = 0
  const ad = {
    onLoad: (f: Callback) => loads.add(f),
    offLoad: (f: Callback) => loads.delete(f),
    onError: (f: Callback) => errors.add(f),
    offError: (f: Callback) => errors.delete(f),
    onClose: (f: Callback) => closes.add(f),
    offClose: (f: Callback) => closes.delete(f),
    load() {
      pulls++
      return Promise.resolve()
    },
    show() {
      shows++
      return Promise.resolve()
    },
    destroy() {
      destroyed++
      return Promise.resolve()
    },
  }
  const api = {
    getSystemInfoSync() {
      return { SDKVersion: sdk }
    },
    createRewardedVideoAd(params: unknown) {
      options.push(params)
      return ad
    },
  }
  return {
    api,
    ad,
    options,
    closes,
    loads,
    errors,
    get shows() {
      return shows
    },
    get pulls() {
      return pulls
    },
    get destroyed() {
      return destroyed
    },
    load(info?: unknown) {
      for (const f of [...loads]) f(info)
    },
    close(info?: unknown) {
      for (const f of [...closes]) f(info)
    },
    error() {
      for (const f of [...errors]) f({ errCode: 1004 })
    },
  }
}

test('reward stays off without an explicit native configuration, compatible host and real load', async () => {
  const h = host()
  for (const gate of [
    new RewardGate(h.api, 'web', 'mock'),
    new RewardGate(h.api, 'wx', '  '),
    new RewardGate(h.api, 'tt', ''),
    new RewardGate({}, 'tt', 'mock'),
    new RewardGate(undefined, 'wx', 'mock'),
    new RewardGate(
      {
        createRewardedVideoAd() {
          throw Error()
        },
      },
      'tt',
      'mock',
    ),
    new RewardGate(
      {
        ...h.api,
        getSystemInfoSync() {
          throw Error()
        },
      },
      'wx',
      'mock',
    ),
  ]) {
    assert.equal(gate.available, false)
    assert.equal(await gate.play(), 'unavailable')
    gate.dispose()
  }
  assert.deepEqual(h.options, [])
  assert.equal(h.shows + h.pulls, 0)
  const wx = new RewardGate(h.api, 'wx', 'mock')
  assert.equal(wx.available, false)
  assert.equal(await wx.play(), 'unavailable')
  assert.equal(h.shows, 0)
  h.load()
  assert.ok(wx.available)
  wx.dispose()
})

test('reward WX guards compatibility and disables share fallback at 3.7.7 and above', async () => {
  for (const version of ['2.0.4', '2.0.99', 'missing', '', '3.7', 'other']) {
    const h = host(version)
    const gate = new RewardGate(h.api, 'wx', 'mock')
    assert.equal(gate.available, false)
    assert.deepEqual(h.options, [])
  }
  for (const [sdk, guarded] of [
    ['2.1.0', false],
    ['3.7.6', false],
    ['3.7.7', true],
    ['3.7.12', true],
    ['3.10.0', true],
    ['4.0.0', true],
  ] as const) {
    const h = host(sdk)
    const gate = new RewardGate(h.api, 'wx', '  mock ')
    assert.deepEqual(h.options, [
      guarded ? { adUnitId: 'mock', disableFallbackSharePage: true } : { adUnitId: 'mock' },
    ])
    h.load({ useFallbackSharePage: true })
    assert.equal(await gate.play(), 'unavailable')
    h.load()
    h.error()
    assert.equal(await gate.play(), 'unavailable')
    assert.equal(h.shows, 0)
    h.load({ useFallbackSharePage: false })
    const play = gate.play()
    h.load({ useFallbackSharePage: true })
    h.close({ isEnded: true })
    assert.equal(await play, 'unavailable')
    gate.dispose()
  }
})

test('reward WX accepts only explicit completed video, deduplicates and handles stale closures', async () => {
  const h = host(),
    gate = new RewardGate(h.api, 'wx', 'mock')
  for (const event of [
    undefined,
    null,
    {},
    { isEnded: false },
    { count: 2 },
    { isEnded: 1 },
    { isEnded: true, useFallbackSharePage: true },
  ]) {
    h.load()
    const p = gate.play()
    assert.equal(gate.available, false)
    assert.equal(await gate.play(), 'unavailable')
    h.close(event)
    h.close({ isEnded: true })
    assert.equal(await p, 'skipped')
    assert.equal(h.closes.size, 0)
    assert.equal(gate.available, false)
  }
  h.load()
  const p = gate.play(),
    stale = [...h.closes][0]
  h.close({ isEnded: true })
  h.close({ isEnded: false })
  assert.equal(await p, 'earned')
  h.load()
  const next = gate.play()
  stale({ isEnded: true })
  h.close({ isEnded: false })
  assert.equal(await next, 'skipped')
  assert.equal(h.shows, 9)
  assert.equal(h.pulls, 0)
  gate.dispose()
})

test('reward TT subscribes before loading, prioritizes count and never enables multi-reward mode', async () => {
  const h = host()
  const load = h.ad.load
  h.ad.load = () => {
    assert.equal(h.loads.size, 1)
    assert.equal(h.errors.size, 1)
    return load()
  }
  const gate = new RewardGate(h.api, 'tt', 'mock')
  assert.deepEqual(h.options, [{ adUnitId: 'mock' }])
  assert.equal(gate.available, false)
  await Promise.resolve()
  const rows = [
    [{ count: 0, isEnded: true }, 'skipped'],
    [{ count: 1, isEnded: false }, 'earned'],
    [{ count: 3 }, 'earned'],
    [{ isEnded: true }, 'earned'],
    [{ isEnded: false }, 'skipped'],
    [{ count: '1', isEnded: true }, 'skipped'],
    [{ count: -1 }, 'skipped'],
    [{ count: 0.5 }, 'skipped'],
    [{ count: Infinity }, 'skipped'],
    [{ count: null, isEnded: true }, 'skipped'],
  ] as const
  for (const [event, verdict] of rows) {
    assert.ok(gate.available)
    const p = gate.play()
    h.close(event)
    assert.equal(await p, verdict)
    await Promise.resolve()
  }
  assert.equal(h.pulls, rows.length + 1)
  assert.equal(h.shows, rows.length)
  gate.dispose()
})

test('reward rejects load errors, stale preloads, failed shows, and conflicting callback order', async () => {
  for (const failure of [
    () => {
      throw Error()
    },
    () => Promise.reject(Error()),
  ]) {
    const h = host()
    h.ad.load = failure
    const gate = new RewardGate(h.api, 'tt', 'mock')
    await Promise.resolve()
    assert.equal(await gate.play(), 'unavailable')
    assert.equal(h.shows, 0)
    gate.dispose()
    const wx = host()
    wx.ad.show = failure
    const offered = new RewardGate(wx.api, 'wx', 'mock')
    wx.load()
    const p = offered.play()
    wx.close({ isEnded: true })
    assert.equal(await p, 'unavailable')
    assert.equal(wx.closes.size, 0)
    offered.dispose()
  }
  const h = host(),
    delayed = deferred()
  h.ad.load = () => delayed.promise
  const gate = new RewardGate(h.api, 'tt', 'mock')
  h.error()
  delayed.resolve()
  await Promise.resolve()
  assert.equal(gate.available, false)
  h.load()
  const p = gate.play()
  h.error()
  h.close({ count: 1 })
  assert.equal(await p, 'unavailable')
  gate.dispose()
})

test('reward cancellation and disposal revoke active plays without retries or late grants', async () => {
  const h = host(),
    showing = deferred()
  h.ad.show = () => showing.promise
  const gate = new RewardGate(h.api, 'wx', 'mock')
  h.load()
  gate.cancel()
  assert.ok(gate.available)
  const p = gate.play(),
    late = [...h.closes][0]
  gate.cancel()
  gate.cancel()
  showing.resolve()
  late({ isEnded: true })
  assert.equal(await p, 'skipped')
  assert.equal(h.closes.size, 0)
  h.load()
  const next = gate.play()
  late({ isEnded: true })
  gate.dispose()
  gate.dispose()
  assert.equal(await next, 'skipped')
  assert.equal(h.destroyed, 1)
  assert.equal(h.closes.size + h.loads.size + h.errors.size, 0)
  h.load()
  h.close({ isEnded: true })
  assert.equal(await gate.play(), 'unavailable')
  assert.equal(h.pulls, 0)
})

test('reward never replays after explicit TT cancellation or a rejected show racing a close', async () => {
  for (const cancel of [true, false]) {
    const h = host(),
      delayed = deferred()
    h.ad.show = () => delayed.promise
    const gate = new RewardGate(h.api, 'tt', 'mock')
    await Promise.resolve()
    const result = gate.play()
    if (cancel) gate.cancel()
    h.close({ count: 0 })
    delayed.reject()
    assert.equal(await result, cancel ? 'skipped' : 'unavailable')
    assert.equal(h.pulls, 1)
    assert.equal(h.closes.size, 0)
    assert.equal(gate.available, false)
    gate.dispose()
  }
})

test('reward never settles on show alone, times out both stages, ignores later completion', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = host()
  const gate = new RewardGate(h.api, 'wx', 'mock')
  h.load()
  const p = gate.play()
  await Promise.resolve()
  const stale = [...h.closes][0]
  t.mock.timers.tick(119_999)
  assert.equal(h.closes.size, 1)
  t.mock.timers.tick(1)
  assert.equal(await p, 'unavailable')
  const delayed = deferred()
  h.ad.show = () => delayed.promise
  h.load()
  const next = gate.play()
  stale({ isEnded: true })
  t.mock.timers.tick(15_000)
  assert.equal(await next, 'unavailable')
  delayed.resolve()
  h.close({ isEnded: true })
  assert.equal(h.closes.size, 0)
  gate.dispose()
})

test('reward tolerates failed listener setup and sync or async teardown failure', async () => {
  const h = host()
  h.ad.onClose = () => {
    throw Error()
  }
  h.ad.destroy = () => Promise.reject(Error())
  const gate = new RewardGate(h.api, 'wx', 'mock')
  h.load()
  assert.equal(await gate.play(), 'unavailable')
  assert.equal(h.shows, 0)
  gate.dispose()
  const other = host()
  other.ad.destroy = () => {
    throw Error()
  }
  const interrupted = new RewardGate(other.api, 'tt', 'mock')
  interrupted.dispose()
  await Promise.resolve()
  assert.equal(interrupted.available, false)
})

test('reward WX prefers getAppBaseInfo SDKVersion, retries with backoff on error/show failure, and cleans up on dispose', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = host('2.0.1')
  const api = {
    ...h.api,
    getAppBaseInfo: () => ({ SDKVersion: '3.7.7' }),
  }
  const gate = new RewardGate(api, 'wx', 'mock')
  assert.deepEqual(h.options, [{ adUnitId: 'mock', disableFallbackSharePage: true }])

  let shouldFail = true
  const baseLoad = h.ad.load
  h.ad.load = () => {
    baseLoad()
    if (shouldFail) return Promise.reject(Error('1004'))
    h.load({ useFallbackSharePage: false })
    return Promise.resolve()
  }
  h.error()
  assert.equal(gate.available, false)
  t.mock.timers.tick(2_999)
  assert.equal(h.pulls, 0)
  t.mock.timers.tick(1)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(h.pulls, 1)
  assert.equal(gate.available, false)

  // Second retry backs off to 10s and recovers availability once fill returns.
  shouldFail = false
  t.mock.timers.tick(9_999)
  assert.equal(h.pulls, 1)
  t.mock.timers.tick(1)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(h.pulls, 2)
  assert.equal(gate.available, true)

  // A transient show() rejection reloads on the spot and awards only on confirmed completion.
  let failedOnce = false
  const baseShow = h.ad.show
  h.ad.show = () => {
    if (!failedOnce) {
      failedOnce = true
      return Promise.reject(Error('expired'))
    }
    return baseShow()
  }
  const p = gate.play()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(h.pulls, 3)
  assert.equal(h.shows, 1)
  h.close({ isEnded: true })
  assert.equal(await p, 'earned')

  // On-demand play() while !ready loads and shows only when non-fallback onLoad confirms.
  h.error()
  const onDemand = gate.play()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(h.shows, 2)
  h.close({ isEnded: true })
  assert.equal(await onDemand, 'earned')

  // Fallback share page during on-demand load must never show.
  h.ad.load = () => {
    baseLoad()
    h.load({ useFallbackSharePage: true })
    return Promise.resolve()
  }
  h.error()
  const blocked = gate.play()
  await Promise.resolve()
  assert.equal(await blocked, 'unavailable')
  assert.equal(h.shows, 2)

  // dispose() clears pending backoff retry timers.
  const pullsBeforeDispose = h.pulls
  gate.dispose()
  t.mock.timers.tick(120_000)
  assert.equal(h.pulls, pullsBeforeDispose)
})
