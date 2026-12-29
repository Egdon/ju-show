import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { setImmediate as flush } from 'node:timers/promises'
import {
  CuePlanner,
  SoundBoard,
  Mixer,
  ceilingCurve,
  sfxGain,
  duckTime,
  limitAmplitude,
  tempoRamp,
  computeComboVoices,
  duckGain,
  musicGain,
  musicId,
  pulseGain,
} from '../src/sound'

const at = (file: string) => new URL('../assets/' + file, import.meta.url)
const ids = (folder: string) =>
  readdirSync(at(folder))
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => f.slice(0, -4))
const sample = (id: string) => readFileSync(at((id.startsWith('bgm_') ? 'bgm/' : 'sfx/') + id + '.mp3'))
const embed = (id: string) => 'data:audio/mpeg;base64,' + sample(id).toString('base64')

test('audio • filename routing covers all 30 real SFX and three real loops', () => {
  const planner = new CuePlanner()
  assert.equal(ids('sfx').length, 30)
  for (const id of ids('sfx')) {
    planner.clear()
    assert.equal(planner.plan(id, 0, 0)?.layers[0].id, id)
    assert.ok(sample(id).length > 1000)
  }
  assert.equal(planner.plan('missing', 0, 0), undefined)
  assert.equal(planner.plan('__proto__', 0, 0), undefined)
  const scene = ['home', 'gate', 'harvest', 'screw', 'bus', 'rescue', 'tower'] as const
  assert.deepEqual(scene.map(musicId), [
    'bgm_chill_groove',
    'bgm_action_rush',
    'bgm_chill_groove',
    'bgm_chill_groove',
    'bgm_chill_groove',
    'bgm_crisis_tension',
    'bgm_action_rush',
  ])
  assert.deepEqual(new Set(scene.map(musicId)), new Set(ids('bgm')))
  assert.ok(ids('bgm').reduce((sum, id) => sum + sample(id).length, 0) <= 500000)
  const revised = new Set([
    'screw_ratchet_out',
    'screw_box_complete',
    'rescue_heartbeat',
    'combo_chime_c5',
    'bgm_action_rush',
  ])
  for (const group of ['sfx', 'bgm']) {
    for (const id of ids(group)) {
      const original = new URL(
        '../../research/redesign/real-assets/' + group + '/' + id + '.mp3',
        import.meta.url,
      )
      assert.equal(sample(id).equals(readFileSync(original)), !revised.has(id), id)
    }
  }
})

test('audio • pulse merging preserves the onset, accent and replay determinism', () => {
  const planner = new CuePlanner()
  const burst = () => {
    const cue = planner.plan('gate_shoot_pop', 0, 10)!
    for (let i = 1; i <= 12; i++) assert.equal(planner.plan(cue.id, 0, 10 + i), undefined)
    assert.equal(planner.plan(cue.id, 0, 54.99), undefined)
    assert.equal(cue.pulse, 14)
    assert.equal(pulseGain(cue.pulse), 1.35)
    assert.equal(pulseGain(1), 1)
    assert.equal(pulseGain(2), 1.08)
    assert.equal(cue.at, 10)
    const stream = [cue, ...[1, 2, 3].map((step) => planner.plan(cue.id, step, 10 + step * 45)!)]
    for (let i = 1; i < stream.length; i++) {
      assert.equal(stream[i].layers.length, 1)
      assert.ok(stream[i].layers[0].rate > stream[i - 1].layers[0].rate)
      assert.ok(stream[i].layers[0].rate < 1.15)
    }
    const tap = planner.plan('screw_ratchet_out', 1, 0)!
    assert.equal(planner.plan(tap.id, 1, 31), undefined)
    assert.ok(planner.plan(tap.id, 1, 32))
    return [...stream, tap]
  }
  const run = burst()
  planner.clear()
  assert.deepEqual(burst(), run)
})

test('audio • natural transient and discrete chime scale, then equal-power octave pairs', () => {
  const p = new CuePlanner()
  const steps = [0, 2, 4, 7, 9, 12, 14, 16, 17, 18, 19, 20, 21, 22]
  for (let i = 0; i < 14; i++) {
    const cue = p.plan('gate_pass_chord', i + 1, i * 75)!
    assert.equal(cue.layers[0].id, 'gate_pass_chord')
    assert.equal(cue.layers[1].id, 'combo_chime_c5')
    assert.equal(cue.layers[1].rate, 2 ** (steps[i] / 12))
    assert.equal(cue.duck, false)
  }
  for (let i = 15; i <= 80; i++) {
    const [a, b] = computeComboVoices(i)
    assert.ok(Math.abs(a.rate / b.rate - 2) < 1e-9)
    assert.ok(Math.abs(a.gain ** 2 + b.gain ** 2 - 0.92 ** 2) < 1e-9)
  }
  assert.equal(p.plan('combo_chime_c5', 3, 2000)?.layers.length, 1)
  assert.equal(p.plan('win_emperor_3hit', 0, 2000)?.duck, true)
})

test('audio • heartbeat threshold, adaptive interval and exponential opening', () => {
  const p = new CuePlanner()
  assert.equal(p.danger(0.649, 0), undefined)
  const low = p.danger(0.65, 0)!.layers[0]
  assert.equal(low.cutoff, 450)
  assert.equal(p.danger(0.65, 719), undefined)
  assert.ok(p.danger(0.65, 720))
  assert.equal(p.danger(1, 1049), undefined)
  const high = p.danger(1, 1050)!.layers[0]
  assert.equal(high.cutoff, 5000)
  assert.ok(high.gain > low.gain && high.rate > low.rate)
  assert.equal(p.danger(0, 1100), undefined)
  assert.ok(p.danger(0.825, 1110))
})

class Param {
  value = 0
  ramps: Array<[string, number, number]> = []
  cancelScheduledValues() {
    this.ramps.length = 0
  }
  setValueAtTime(value: number, t: number) {
    this.ramps.push(['set', value, t])
  }
  linearRampToValueAtTime(value: number, t: number) {
    this.ramps.push(['linear', value, t])
  }
  exponentialRampToValueAtTime(value: number, t: number) {
    this.ramps.push(['exponential', value, t])
  }
}

class Link {
  into?: Link
  gain = new Param()
  frequency = new Param()
  connect(to: Link) {
    this.into = to
  }
  disconnect() {
    this.into = undefined
  }
}

class Source extends Link {
  buffer?: { duration: number; bytes: number }
  playbackRate = new Param()
  loop = false
  onended?: () => void
  from = -1
  stopped?: number
  start(_: number, offset: number) {
    this.from = offset
  }
  stop(t = 0) {
    this.stopped = t
  }
}

class Context {
  currentTime = 0
  state = 'suspended'
  destination = new Link()
  nodes: Source[] = []
  loads: number[] = []
  pending: Array<() => void> = []
  defer = false
  fail = false
  resume() {
    this.state = 'running'
  }
  suspend() {
    this.state = 'suspended'
  }
  close() {
    this.state = 'closed'
  }
  createGain() {
    return new Link()
  }
  createBiquadFilter() {
    return new Link()
  }
  createBufferSource() {
    const node = new Source()
    this.nodes.push(node)
    return node
  }
  decodeAudioData(data: ArrayBuffer, done: (buffer: object) => void, fail: () => void) {
    const bytes = data.byteLength
    this.loads.push(bytes)
    const decode = () => (this.fail ? fail() : done({ duration: 25, bytes }))
    if (this.defer) this.pending.push(decode)
    else decode()
  }
  get live() {
    return this.nodes.filter((node) => node.stopped === undefined && node.into)
  }
  get song() {
    return this.live.find((node) => node.loop)!
  }
  get effects() {
    return this.live.filter((node) => !node.loop)
  }
}

class Inner {
  src = ''
  currentTime = 0
  loop = false
  volume = 0
  playbackRate = 0
  plays = 0
  playing = false
  destroyed = false
  error?: () => void
  end?: () => void
  play(): void | Promise<void> {
    this.playing = true
    this.plays++
  }
  pause() {
    this.playing = false
  }
  stop() {
    this.playing = false
    this.currentTime = 0
  }
  destroy() {
    this.destroyed = true
  }
  onError(fn: () => void) {
    this.error = fn
  }
  onEnded(fn: () => void) {
    this.end = fn
  }
}

function native(t: TestContext, target: 'wx' | 'tt', webAudio = true) {
  const contexts: Context[] = [],
    players: Inner[] = [],
    reads: string[] = [],
    options: object[] = []
  const events = new Map<string, () => void>()
  const api: Record<string, any> = {
    getFileSystemManager: () => ({
      readFile: (req: { filePath: string; success: (r: object) => void }) => {
        reads.push(req.filePath)
        req.success({ data: new Uint8Array(sample(req.filePath)).buffer })
      },
    }),
    createWebAudioContext: webAudio
      ? () => {
          const ctx = new Context()
          contexts.push(ctx)
          return ctx
        }
      : undefined,
    createInnerAudioContext: () => {
      const player = new Inner()
      players.push(player)
      return player
    },
    setInnerAudioOption: (o: object) => {
      options.push(o)
    },
  }
  for (const key of ['Hide', 'Show', 'AudioInterruptionBegin', 'AudioInterruptionEnd', 'MemoryWarning']) {
    api['on' + key] = (fn: () => void) => {
      events.set(key, fn)
    }
    api['off' + key] = (fn: () => void) => {
      if (events.get(key) === fn) events.delete(key)
    }
  }
  const board = new SoundBoard(api, target, String)
  t.after(() => board.dispose())
  return { board, contexts, players, events, options, reads, send: (e: string) => events.get(e)!() }
}

function mockGlobal(t: TestContext, key: string, value: unknown) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, value })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, key, old)
    else Reflect.deleteProperty(globalThis, key)
  })
}

test('audio • web embedded media, gesture unlock, loop offset and independent toggles', async (t) => {
  const ctx = new Context()
  mockGlobal(
    t,
    'AudioContext',
    class {
      constructor() {
        return ctx
      }
    },
  )
  const board = new SoundBoard(undefined, 'web', embed)
  t.after(() => board.dispose())
  board.musicFor('gate')
  board.play('ui_tap_crisp')
  await flush()
  assert.equal(ctx.live.length, 0)
  assert.ok(ctx.loads.includes(sample('bgm_action_rush').length))
  board.unlock()
  board.unlock()
  assert.equal(ctx.state, 'running')
  await flush()
  const song = ctx.song
  assert.equal(song.from, 0)
  assert.equal(song.into?.gain.value, musicGain)
  board.musicFor('tower')
  assert.equal(ctx.song, song)
  ctx.currentTime = 29.25
  board.pause()
  assert.equal(ctx.live.length, 0)
  board.settings(false, true)
  board.resume()
  board.play('ui_tap_crisp')
  await flush()
  assert.equal(ctx.live.length, 1)
  assert.equal(ctx.song.from, 4.25)
  board.settings(true, false)
  board.play('ui_tap_crisp')
  await flush()
  assert.equal(ctx.live.length, 1)
  assert.equal(ctx.song, undefined)
  assert.equal(ctx.effects[0].buffer?.bytes, sample('ui_tap_crisp').length)
  ctx.effects[0].onended?.()
  assert.equal(ctx.live.length, 0)
  board.dispose()
  assert.equal(ctx.state, 'closed')
})

test('audio • native WX priorities, 8 ms fade and pulse ramps, P0 sidechain', async (t) => {
  let time = 0
  mockGlobal(t, 'performance', { now: () => time })
  const { board, contexts, players, options } = native(t, 'wx')
  board.musicFor('gate')
  board.unlock()
  await flush()
  const ctx = contexts[0]
  assert.equal(players.length, 0)
  assert.deepEqual(options, [{ obeyMuteSwitch: true, mixWithOther: false }])
  board.play('gate_shoot_pop')
  await flush()
  const shot = ctx.effects[0],
    initialGain = shot.into!.gain.value
  for (let i = 0; i < 10; i++) board.play('gate_shoot_pop')
  assert.equal(ctx.effects.length, 1)
  assert.deepEqual(shot.into!.gain.ramps.at(-1), ['linear', initialGain * 1.35, 0.008])
  for (let i = 0; i < 15; i++) {
    time += 75
    board.play('combo_chime_c5', (i % 14) + 1)
    await flush()
  }
  assert.equal(ctx.effects.length, 16)
  assert.equal(ctx.nodes.length, 17)
  ctx.currentTime = 1
  board.play('gate_crate_smash')
  await flush()
  assert.equal(ctx.effects.length, 16)
  assert.equal(shot.stopped, 1.008)
  assert.deepEqual(shot.into!.gain.ramps.at(-1), ['linear', 0.0001, 1.008])
  assert.deepEqual(ctx.song.into!.gain.ramps.slice(-2), [
    ['linear', duckGain, 1.012],
    ['exponential', musicGain, 1 + duckTime],
  ])
  board.play('gate_shoot_pop')
  await flush()
  assert.equal(ctx.nodes.length, 18)
  assert.equal(ctx.live.length, 17)
  board.settings(false, true)
  assert.equal(ctx.live.length, 1)
  assert.equal(ctx.song.into!.gain.value, musicGain)
})

test('audio • one remaining voice favors the original clip over its own chime', async (t) => {
  let time = 0
  mockGlobal(t, 'performance', { now: () => time })
  const { board, contexts } = native(t, 'wx')
  board.unlock()
  const ctx = contexts[0]
  for (let i = 0; i < 15; i++) {
    time += 40
    board.play('win_emperor_3hit')
    await flush()
  }
  board.play('gate_pass_chord', 6)
  await flush()
  assert.equal(ctx.effects.length, 16)
  assert.equal(ctx.effects.at(-1)?.buffer?.bytes, sample('gate_pass_chord').length)
  assert.equal(ctx.effects.filter((v) => v.buffer?.bytes === sample('win_emperor_3hit').length).length, 15)
})

test('audio • partial WebAudio hosts still recover music without exponential gain automation', async (t) => {
  let time = 0
  mockGlobal(t, 'performance', { now: () => time })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { board, contexts } = native(t, 'wx')
  board.unlock()
  await flush()
  const ctx = contexts[0],
    gain = ctx.song.into!.gain
  ctx.currentTime = 1
  Object.defineProperty(gain, 'exponentialRampToValueAtTime', { value: undefined })
  board.play('powerup_epic_drop')
  assert.equal(gain.value, duckGain)
  time = 290
  t.mock.timers.tick(290)
  assert.equal(gain.value, musicGain)
  board.play('powerup_epic_drop')
  board.settings(true, false)
  board.settings(true, true)
  await flush()
  assert.equal(ctx.song.into?.gain.value, musicGain)
})

test('audio • ten overlapping WX interruption, ad and visibility cycles never stack loops', async (t) => {
  const { board, contexts, events, send } = native(t, 'wx')
  board.unlock()
  await flush()
  const ctx = contexts[0]
  for (let i = 0; i < 10; i++) {
    ctx.currentTime += 1
    board.pause()
    send('AudioInterruptionBegin')
    send('Hide')
    board.resume()
    send('Show')
    board.unlock()
    await flush()
    assert.equal(ctx.live.length, 0)
    send('AudioInterruptionEnd')
    send('Show')
    board.resume()
    await flush()
    assert.equal(ctx.live.length, 1)
    assert.equal(ctx.song.from, i + 1)
  }
  board.dispose()
  assert.equal(events.size, 0)
})

test('audio • canceled decodes stay silent after mute, mode change or disposal', async (t) => {
  const { board, contexts, players } = native(t, 'wx')
  board.musicFor('gate')
  const ctx = contexts[0]
  ctx.defer = true
  board.unlock()
  board.play('ui_tap_crisp')
  await flush()
  board.settings(false, true)
  board.settings(true, true)
  board.musicFor('rescue')
  board.play('rescue_rock_stream')
  await flush()
  board.pause()
  board.resume()
  for (const finish of ctx.pending.splice(0).reverse()) finish()
  await flush()
  assert.equal(ctx.live.length, 1)
  assert.equal(ctx.song.buffer?.bytes, sample('bgm_crisis_tension').length)
  board.play('cat_angry_hiss')
  board.dispose()
  await flush()
  for (const finish of ctx.pending) finish()
  await flush()
  assert.equal(ctx.live.length, 0)
  assert.equal(players.length, 0)
})

test('audio • WX stalled clock rebuild reuses MP3s, then memory pressure releases PCM', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { board, contexts, players, send, reads, options } = native(t, 'wx')
  board.musicFor('gate')
  board.unlock()
  await flush()
  contexts[0].currentTime = 2
  t.mock.timers.tick(250)
  assert.equal(contexts.length, 1)
  const count = reads.length
  send('Hide')
  send('Show')
  await flush()
  t.mock.timers.tick(249)
  assert.equal(contexts.length, 1)
  t.mock.timers.tick(1)
  await flush()
  assert.equal(contexts.length, 2)
  assert.equal(contexts[0].state, 'closed')
  assert.equal(contexts[1].song.from, 2)
  assert.equal(reads.length, count)
  send('MemoryWarning')
  send('MemoryWarning')
  assert.equal(contexts[1].state, 'closed')
  assert.deepEqual(options, [{ obeyMuteSwitch: true, mixWithOther: false }])
  assert.equal(players.filter((p) => p.playing).length, 1)
  assert.equal(players.find((p) => p.loop)?.src, 'bgm_action_rush')
  assert.equal(players.find((p) => p.loop)?.currentTime, 2)
})

test('audio • a second stalled WX clock falls back to a single native song', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { board, contexts, players } = native(t, 'wx')
  board.unlock()
  await flush()
  t.mock.timers.tick(250)
  await flush()
  t.mock.timers.tick(250)
  await flush()
  assert.equal(contexts.length, 2)
  assert.ok(contexts.every((c) => c.state === 'closed' && !c.live.length))
  assert.equal(players.filter((p) => p.playing && p.loop).length, 1)
  t.mock.timers.tick(5000)
  assert.equal(contexts.length, 2)
})

test('audio • dropped decoder callbacks recover music and never release a burst of old hits', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let time = 0
  mockGlobal(t, 'performance', { now: () => time })
  const { board, contexts, players } = native(t, 'wx')
  board.musicFor('gate')
  const ctx = contexts[0]
  ctx.defer = true
  board.unlock()
  ctx.currentTime = 1
  board.play('gate_shoot_pop')
  board.play('gate_pass_chord', 4)
  await flush()
  time = 3001
  t.mock.timers.tick(3001)
  await flush()
  assert.equal(players.length, 1)
  assert.equal(players[0].src, 'bgm_action_rush')
  for (const finish of ctx.pending) finish()
  await flush()
  assert.equal(ctx.live.length, 0)
  ctx.defer = false
  board.play('gate_shoot_pop')
  await flush()
  assert.equal(ctx.effects.length, 1)
})

test('audio • a rejected promise from a previous inner play cannot stop a reused slot', async (t) => {
  const { board, players } = native(t, 'tt', false)
  board.musicFor('gate')
  const song = players.find((p) => p.loop)!
  song.play = function () {
    this.playing = true
    if (++this.plays === 1) return Promise.reject(new Error('interrupted'))
  }
  board.unlock()
  board.pause()
  board.resume()
  await flush()
  assert.ok(song.playing && !song.destroyed)
  assert.equal(song.plays, 2)
})

test('audio • a single danger change sustains filtered beats until silence or pause', async (t) => {
  let time = 0
  mockGlobal(t, 'performance', { now: () => time })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { board, contexts } = native(t, 'wx')
  board.unlock()
  const ctx = contexts[0]
  ctx.currentTime = 1
  board.danger(0.65)
  await flush()
  assert.equal(ctx.effects[0].into?.frequency.value, 450)
  time = 100
  t.mock.timers.tick(100)
  board.danger(1)
  time = 330
  t.mock.timers.tick(230)
  await flush()
  assert.equal(ctx.effects.length, 2)
  assert.equal(ctx.effects[1].into?.frequency.value, 5000)
  const count = ctx.nodes.length
  board.danger(0)
  time += 1000
  t.mock.timers.tick(1000)
  assert.equal(ctx.nodes.length, count)
  assert.equal(ctx.effects.length, 0)
  board.danger(0.8)
  board.pause()
  time += 1000
  t.mock.timers.tick(1000)
  await flush()
  assert.equal(ctx.live.length, 0)
})

for (const target of ['wx', 'tt'] as const) {
  test('audio • ' + target + ' fallback reuses at most eight SFX players and one loop', async (t) => {
    const { board, players, send } = native(t, target, false)
    let time = 0
    mockGlobal(t, 'performance', { now: () => time })
    board.unlock()
    const song = players.find((p) => p.loop)!
    assert.equal(song.plays, 1)
    board.musicFor('gate')
    for (let i = 0; i < 30; i++) {
      time += 50
      board.play('gate_shoot_pop', i % 4)
    }
    assert.equal(players.length, 9)
    assert.equal(players.filter((p) => p.playing && !p.loop).length, 8)
    board.play('win_emperor_3hit')
    assert.equal(song.volume, duckGain)
    board.play('combo_chime_c5', 14)
    assert.ok(players.find((p) => p.src === 'combo_chime_c5')!.playbackRate < 2)
    assert.equal(players.length, 9)
    board.settings(false, true)
    assert.equal(song.volume, musicGain)
    assert.equal(players.filter((p) => p.playing).length, 1)
    send('Hide')
    assert.equal(players.filter((p) => p.playing).length, 0)
    send('Show')
    board.settings(true, false)
    assert.equal(players.filter((p) => p.playing).length, 0)
    board.play('cat_panic_yowl')
    const cat = players.find((p) => p.playing)!
    cat.end!()
    assert.equal(cat.playing, false)
    board.dispose()
    board.unlock()
    assert.ok(players.every((p) => p.destroyed && !p.playing))
  })
}

test('audio • failed decodes use streaming without losing future WebAudio playback', async (t) => {
  const { board, contexts, players } = native(t, 'wx')
  board.musicFor('gate')
  const ctx = contexts[0]
  board.unlock()
  await flush()
  ctx.fail = true
  board.play('tower_evolve_god')
  await flush()
  assert.equal(players.length, 1)
  assert.equal(players[0].src, 'tower_evolve_god')
  players[0].error!()
  ctx.fail = false
  board.pause()
  board.resume()
  board.play('tower_evolve_god')
  await flush()
  assert.equal(ctx.effects.length, 1)
  assert.equal(players[0].destroyed, true)
})

test('audio • absent platform APIs or rejected calls never break play', async () => {
  for (const api of [
    undefined,
    {},
    {
      setInnerAudioOption: async () => {
        throw new Error()
      },
      createWebAudioContext: () => {
        throw new Error()
      },
      createInnerAudioContext: () => {
        throw new Error()
      },
    },
  ]) {
    const board = new SoundBoard(api, 'wx', String)
    board.musicFor('rescue')
    board.unlock()
    board.play('ui_tap_crisp')
    board.pause()
    board.resume()
    board.lowMemory()
    board.dispose()
    board.dispose()
  }
  await flush()
})

test('audio • quick successive seat chimes retain pitch lift but leave headroom', () => {
  const planner = new CuePlanner()
  const a = planner.plan('combo_chime_c5', 2, 0)!,
    b = planner.plan('combo_chime_c5', 3, 49)!
  assert.ok(b.layers[0].rate > a.layers[0].rate)
  assert.ok(b.layers[0].gain < a.layers[0].gain * 0.64)
})

test('audio • four mechanical actions pitch themselves and never use a chime or the P0 music envelope', () => {
  const p = new CuePlanner()
  for (const sound of ['harvest_stack_suck', 'coin_rollup_tick', 'screw_ratchet_out', 'harvest_whirl_cut']) {
    for (let step = 0; step < 20; step++) {
      const cue = p.plan(sound, step, 100 * step, -0.4)!
      assert.equal(cue.layers.length, 1)
      assert.equal(cue.layers[0].id, sound)
      assert.equal(cue.layers[0].rate, 2 ** (Math.min(12, step) / 18))
      assert.equal(cue.duck, false)
      assert.equal(cue.pan, -0.4)
    }
  }
})
test('audio • cooldowns, 40% focus space, guard preheats, spatial clamps', () => {
  const p = new CuePlanner()
  const base = p.plan('gate_shoot_pop', 0, 0)!.layers[0].gain
  assert.ok(p.plan('gate_crate_smash', 0, 250)?.duck)
  assert.equal(p.plan('gate_shoot_pop', 0, 360)!.layers[0].gain, base * 0.6)
  assert.equal(p.plan('gate_shoot_pop', 0, 430)!.layers[0].gain, base)
  assert.equal(p.plan('cat_panic_yowl', 0, 599)?.duck, false)
  assert.equal(p.plan('powerup_epic_drop', 0, 600)?.duck, true)
  p.clear(true)
  assert.equal(p.plan('cat_smirk_heh', 0, 4098), undefined)
  assert.ok(p.plan('cat_jackpot_purr', 0, 4099))
  assert.ok(p.plan('bus_full_drift', 0, 4200))
  assert.equal(p.plan('bus_full_drift', 0, 5399), undefined)
  assert.ok(p.plan('bus_full_drift', 0, 5400))
  const notes = [1, 2, 3, 4].map((i) => p.plan('seal_tick', i, 5500, 2)!)
  assert.ok(
    notes.every(
      (c) => c.pan === 1 && !c.duck && c.layers.length === 1 && c.layers[0].id === 'coin_rollup_tick',
    ),
  )
  assert.deepEqual(
    notes.map((c) => c.delay ?? 0),
    [0, 24, 48, 72],
  )
  assert.ok(notes.every((c, i) => !i || notes[i - 1].layers[0].rate < c.layers[0].rate))
})
test('audio • soft transfer is odd, monotonic and bounded, with compressor before it and nine static panners', () => {
  const curve = ceilingCurve()
  assert.equal(curve[(curve.length - 1) / 2], 0)
  assert.ok(curve.at(-1)! <= limitAmplitude && curve.at(-1)! > 0.85)
  for (let i = 1; i < curve.length; i++) {
    assert.ok(curve[i] >= curve[i - 1])
    assert.ok(Math.abs(curve[i] + curve[curve.length - 1 - i]) < 1e-7)
  }
  const ctx = new Context()
  const out = Object.assign(ctx, {
    createWaveShaper: () => Object.assign(new Link(), { curve: undefined as unknown }),
    createStereoPanner: () => Object.assign(new Link(), { pan: new Param() }),
    createDynamicsCompressor: () =>
      Object.assign(new Link(), {
        threshold: new Param(),
        knee: new Param(),
        ratio: new Param(),
        attack: new Param(),
        release: new Param(),
      }),
  })
  const m = new Mixer(out as unknown as AudioContext)
  const f = (v: unknown) => v as Link
  assert.equal(m.sfx.gain.value, sfxGain)
  assert.equal(sfxGain, 0.85)
  assert.equal(f(m.sfx).into, m.compressor)
  assert.equal(f(m.bgm).into, m.compressor)
  assert.equal(m.compressor?.attack.value, 0.001)
  assert.equal(f(m.compressor).into, m.limiter)
  assert.equal(f(m.limiter).into, ctx.destination)
  assert.equal(m.limiter?.curve, curve)
  assert.deepEqual(
    m.pans.map((n) => n.pan.value),
    [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1],
  )
  const p = new CuePlanner()
  for (let i = 0; i < 47; i++) {
    const cue = p.plan('gate_shoot_pop', 1, i * 50, i % 2 ? -0.79 : 0.28)!
    m.start({ cue, layer: cue.layers[0] }, {} as AudioBuffer, 0, () => {})
    assert.equal(ctx.nodes.at(-1)!.into?.into, m.pans[i % 2 ? 1 : 5])
  }
  assert.equal(m.pans.length, 9)
  m.close()
})
test('audio • TT supports WebAudio when present and resumes from the integrated song position', async (t) => {
  const { board, contexts, players, reads } = native(t, 'tt')
  board.musicFor('gate')
  board.unlock()
  await flush()
  const ctx = contexts[0]
  assert.ok(ctx && ctx.song)
  assert.equal(players.length, 0)
  for (const id of ids('sfx').filter((s) => /^(cat_|coin_|powerup_)/.test(s)))
    assert.ok(reads.includes(id), id)
  ctx.currentTime = 1
  board.tempo(1.07)
  assert.deepEqual(ctx.song.playbackRate.ramps.at(-1), ['linear', 1.07, 1 + tempoRamp])
  ctx.currentTime = 2
  board.pause()
  board.resume()
  await flush()
  assert.ok(Math.abs(ctx.song.from - 2 - 0.07 * (1 - tempoRamp * 0.5)) < 1e-5)
  assert.equal(ctx.song.playbackRate.value, 1.07)
  board.tempo(1)
  assert.deepEqual(ctx.song.playbackRate.ramps.at(-1), ['linear', 1, 2 + tempoRamp])
})

for (const target of ['wx', 'tt'] as const) {
  test('audio • ' + target + ' hybrid mode streams BGM on InnerAudio while keeping WebAudio SFX', async (t) => {
    let time = 0
    mockGlobal(t, 'performance', { now: () => time })
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const contexts: Context[] = [],
      players: Inner[] = [],
      reads: string[] = [],
      options: object[] = []
    const events = new Map<string, () => void>()
    const api: Record<string, any> = {
      getFileSystemManager: () => ({
        readFile: (req: { filePath: string; success: (r: object) => void }) => {
          reads.push(req.filePath)
          req.success({ data: new Uint8Array(sample(req.filePath)).buffer })
        },
      }),
      createWebAudioContext: () => {
        const ctx = new Context()
        contexts.push(ctx)
        return ctx
      },
      createInnerAudioContext: () => {
        const player = new Inner()
        players.push(player)
        return player
      },
      setInnerAudioOption: (o: object) => {
        options.push(o)
      },
    }
    for (const key of ['Hide', 'Show', 'AudioInterruptionBegin', 'AudioInterruptionEnd', 'MemoryWarning']) {
      api['on' + key] = (fn: () => void) => events.set(key, fn)
      api['off' + key] = (fn: () => void) => {
        if (events.get(key) === fn) events.delete(key)
      }
    }
    const board = new SoundBoard(api, target, String, { streamMusic: true })
    t.after(() => board.dispose())
    board.musicFor('gate')
    board.unlock()
    await flush()
    const ctx = contexts[0]
    assert.ok(ctx)
    assert.equal(ctx.song, undefined)
    assert.ok(!reads.some((id) => id.startsWith('bgm_')))
    assert.equal(players.length, 1)
    const song = players[0]
    assert.equal(song.loop, true)
    assert.equal(song.playing, true)
    assert.equal(song.src, 'bgm_action_rush')
    if (target === 'wx') assert.deepEqual(options, [{ obeyMuteSwitch: true, mixWithOther: false }])
    board.play('gate_crate_smash')
    await flush()
    assert.equal(ctx.effects.length, 1)
    assert.equal(song.volume, duckGain)
    time = 290
    t.mock.timers.tick(290)
    assert.equal(song.volume, musicGain)
    board.tempo(1.06)
    assert.equal(song.playbackRate, 1.06)
    song.currentTime = 4.5
    events.get('Hide')!()
    assert.equal(song.playing, false)
    events.get('Show')!()
    assert.equal(song.playing, true)
    assert.equal(song.currentTime, 4.5)
    board.musicFor('rescue')
    assert.equal(song.src, 'bgm_crisis_tension')
    assert.ok(!reads.some((id) => id.startsWith('bgm_')))
    events.get('MemoryWarning')!()
    assert.equal(ctx.state, 'closed')
    assert.equal(song.playing, true)
    board.dispose()
    assert.equal(song.destroyed, true)
    assert.equal(events.size, 0)
  })
}

test('audio • wx hybrid BGM falls back to WebAudio on InnerAudio creation or runtime error without churn', async (t) => {
  for (const mode of ['throw', 'error'] as const) {
    const contexts: Context[] = [],
      players: Inner[] = []
    let createCalls = 0
    const api: Record<string, any> = {
      getFileSystemManager: () => ({
        readFile: (req: { filePath: string; success: (r: object) => void }) => {
          req.success({ data: new Uint8Array(sample(req.filePath)).buffer })
        },
      }),
      createWebAudioContext: () => {
        const ctx = new Context()
        contexts.push(ctx)
        return ctx
      },
      createInnerAudioContext: () => {
        createCalls++
        if (mode === 'throw') throw Error('inner audio unavailable')
        const player = new Inner()
        players.push(player)
        return player
      },
      setInnerAudioOption() {},
    }
    const board = new SoundBoard(api, 'wx', String, { streamMusic: true })
    t.after(() => board.dispose())
    board.musicFor('gate')
    board.unlock()
    await flush()
    const ctx = contexts[0]
    assert.ok(ctx)
    if (mode === 'error') {
      assert.equal(players.length, 1)
      players[0].error!()
      await flush()
      assert.equal(players[0].destroyed, true)
    }
    assert.ok(ctx.song, mode + ' should fall back BGM to WebAudio')
    assert.equal(ctx.song.buffer?.bytes, sample('bgm_action_rush').length)
    const callsAfterFallback = createCalls
    for (let i = 0; i < 6; i++) board.unlock()
    await flush()
    assert.equal(createCalls, callsAfterFallback)
    assert.equal(ctx.live.length, 1)
  }
})
