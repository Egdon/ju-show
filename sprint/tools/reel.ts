import { recordMix, type Change } from './record-mix'
import type { Stampede } from '../src/modes/gate'
import { Game, type Port } from '../src/game'
import { fresh, loadSave, serialize } from '../src/core/save'
import { campaign } from '../src/campaign/director'
import { all } from '../src/core/all'
import { modes, type ModeId, type Level, type Quality } from '../src/core/types'
import { makeLevel } from '../src/core/config'
import { Telemetry } from '../src/core/telemetry'
import { RewardGateV2, InterstitialGate } from '../src/core/ad-manager'
import { CuePlanner, musicId, type Cue } from '../src/sound'
import { renderView } from '../src/view'
import { measures, WorldRenderer } from '../src/world/render'
import { layout } from '../src/host'
import { bank, canvas, c, output, button, send, jpeg } from './capture'
const { floor, round } = Math
const fps = 30,
  dt = 1 / fps
let clock = 0,
  q: Quality = 'high'
let engine: WorldRenderer
let engineTier: Quality | undefined
let cues: Cue[] = [],
  notes: Change[] = []
let g: Game
const planner = new CuePlanner()
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return
  g?.destroy()
  engine?.dispose()
  bank.dispose()
})

let stats: Record<string, any> = {}
let images = 0
let stageT = 0
let song = 'home' as ModeId | 'home',
  speed = 1,
  paused = false
function updateScore() {
  const latest = notes[notes.length - 1],
    id = musicId(song)
  if (!latest || id !== latest.id || speed !== latest.speed || paused !== latest.paused) {
    const note = { id, speed, t: clock, paused }
    if (latest && latest.t === clock) notes[notes.length - 1] = note
    else notes.push(note)
  }
}
const music = (id: ModeId | 'home') => {
  if (song !== id) planner.clear(true)
  song = id
  updateScore()
}
const now = Date.parse('2026-12-15T11:30:00+08:00')
const ann = (cue?: Cue) => {
  if (cue) cues.push(cue)
}
const v = (width: number, height: number) => layout({ width, height, dpr: 1, top: 0, bottom: 0 })
let bounds = v(720, 1280),
  view = measures(bounds)
function size(w: number, h: number) {
  canvas.width = w
  canvas.height = h
  bounds = v(w, h)
  view = measures(bounds)
}
function render(skip = false) {
  c.save()
  const { scale, x, y } = bounds
  c.setTransform(scale, 0, 0, scale, x, y)
  renderView(c, g, view, scale, engine, skip)
  c.restore()
}
function makeGame() {
  const port: Port = {
    host: 'web',
    telemetry: new Telemetry(),
    ads: new RewardGateV2(null, 'web'),
    interstitial: new InterstitialGate(null, ''),
    clock: () => now + floor(clock * 1000),
    save: () => true,
    enter: async (id) => {
      await bank.ensure(id, q)
      return id === 'home' ? undefined : all[id]
    },
    soundSettings() {},
    buzz() {},
    music,
    tempo(value) {
      speed = value
      updateScore()
    },
    suspend(value) {
      paused = value
      updateScore()
    },
    share: async () => '',
    heartbeat: (n) => ann(planner.danger(n, clock * 1000)),
    audio: (id, combo, pan) => {
      if (!paused) ann(planner.plan(id, combo || 0, clock * 1000, pan))
    },
  }
  const data = fresh(now)
  const game = new Game(data, port, q)
  return game
}
async function reset(quality: Quality = 'high') {
  q = quality
  clock = 0
  stageT = 0
  stats = {}
  images = 0
  g?.destroy()
  engine?.free()
  song = 'home'
  speed = 1
  paused = false
  notes = []
  cues = []
  planner.clear()
  if (engineTier !== quality) {
    engine?.dispose()
    engineTier = quality
    engine = new WorldRenderer(document.createElement('canvas'), bank, quality)
  }
  g = makeGame()
  await g.boot()
}
function steps(n: number, auto = true, skip = true) {
  for (let i = 0; i < n; i++) {
    g.tick(dt, auto)
    stageT += dt
    render(skip)
    clock += dt
  }
}
async function level(l: Level) {
  await g.begin(l)
  stageT = 0
  steps(16, false)
}
async function snap(name: string) {
  render()
  const s = engine.stats()
  stats[name] = { ...s, page: g.page, t: g.gameTime, score: g.mode?.score, progress: g.mode?.progress }
  await send(name + '.jpg', jpeg(canvas, 0.96))
  output.innerText = name + '  ' + ++images
}
const scenes: Record<ModeId, number[]> = {
  gate: [0, 1.02, 3.72, 5.83, 6.42, 12.47, 19.58, 20.73, 25.66],
  screw: [0, 0.93, 2.14, 3.35],
  harvest: [0, 3.77, 11.2, 24, 45, 73],
  bus: [0, 1.77, 3.3, 6.5],
  rescue: [0, 4.87, 11.51, 15.26],
  tower: [0, 1.25, 3.2, 6.24],
}
async function album(quality: Quality, landscape = false) {
  await reset(quality)
  const prefix = landscape ? 'wide' : quality
  size(...((landscape ? [1366, 768] : quality === 'low' ? [540, 1020] : [720, 1280]) as [number, number]))
  steps(24, false)
  await snap(prefix + '-home')
  if (!landscape && quality === 'high') {
    for (const b of [
      'menu',
      'choose:gate',
      'back',
      'back',
      'daily',
      'back',
      'settings',
      'back',
      'signin',
      'gift',
      'back',
      'rank',
      'province:SC',
      'back',
      'city',
      'build',
    ]) {
      g.activate(b)
      steps(16, false)
      if (!['back', 'gift'].includes(b)) await snap('ui-' + b.toLowerCase().replace(':', '-'))
    }
    g.home()
    await g.opened
    for (let i = 0; i < 4; i++) {
      g.activate('hero')
      steps(12, false)
      await snap('hero-' + i)
    }
  }
  for (const id of modes) {
    const n = id === 'tower' || id === 'bus' ? 2 : 1
    await level(id === 'gate' ? campaign(1) : makeLevel(id, n))
    const schedule = landscape ? [0.88] : quality === 'low' ? [0, 1.45] : scenes[id]
    for (const [i, at] of schedule.entries()) {
      steps(Math.max(0, round(at * fps) - round(stageT * fps) + 16))
      await snap(prefix + '-' + id + '-' + i)
    }
    if (quality === 'high' && !landscape) {
      for (let i = 0; i < fps * 155 && g.page === 'play'; i++) steps(1)
      if (g.page !== 'won') throw Error('Unfinished ' + id + ' ' + g.page)
      steps(45, false)
      await snap('clear-' + id)
      if (id === 'gate') await snap('ui-win')
    }
  }
  if (quality === 'high' && !landscape) {
    await level(makeLevel('gate', 2))
    g.down({ x: 360, y: 800 })
    for (let i = 0; i < fps * 20 && g.page === 'play'; i++) steps(1, false)
    steps(39, false)
    await snap('ui-fail')
    g.down({ x: 196, y: 995 })
    g.up({ x: 196, y: 995 })
    steps(12, false)
    await snap('ui-ad')
    g.port.ads.cancel()
    await Promise.resolve()
    await level(campaign(4))
    g.activate('pause')
    await snap('ui-pause')
  }
  await send(prefix + '-stills.json', JSON.stringify(stats))
}
async function film(tag: ModeId | 'intro' | 'endless', dry = false) {
  await reset()
  size(540, 960)
  let count = 0
  const id = tag === 'endless' ? 'gate' : tag
  const events: Record<string, number> = {}
  const event = (key: string) => {
    if (!(key in events)) events[key] = count
  }
  const frame = async (auto: boolean) => {
    g.tick(dt, auto)
    if (!paused && g.fx.dangerLevel >= 0.65) ann(planner.danger(g.fx.dangerLevel, clock * 1000))
    render(dry)
    const index = tag + '-' + String(count).padStart(4, '0')
    const run = g.level.mode === 'gate' ? (g.mode as Stampede) : undefined
    if (run) {
      const w = run.wave + '-'
      if (run.preview === 36) event(w + 'preview')
      if (
        run.track.rows.some(
          (a) => a.kind === 'crowd' && a.reaction >= 0 && run.clock - a.reaction < 0.065 && !a.done,
        )
      )
        event(w + 'impact')
      if (run.shatters.some((a) => a.kind === 'gate' && run.clock - a.t < 0.1)) event(w + 'glass')
      if (run.arsenal.resonance >= 0) event(w + 'resonance')
      if (run.arsenal.auxiliary >= 0) event(w + 'aux')
      if (run.lastLink >= 0 && run.clock - run.lastLink < 0.1) event(w + 'linked')
      if (run.cores.every((x) => x <= 0)) event(w + 'both-cores')
      if (run.mult === 10) event(w + 'x10')
      if (run.shatters.some((a) => a.kind === 'ruby')) event(w + 'red')
      if (run.cats >= 24) event(w + 'formation')
      if (run.rank > 0) event(w + 'guard')
      if (run.warning) event(w + 'warning')
      if (run.lastEscape >= 0 && run.clock - run.lastEscape < 0.1) event(w + 'dodge')
      if (run.lastCounter >= 0 && run.clock - run.lastCounter < 0.1) event(w + 'counter')
      if (run.lastCore >= 0 && run.clock - run.lastCore < 0.1) event(w + 'core')
      if (run.lastBlast >= 0 && run.clock - run.lastBlast < 0.12) event(w + 'ult')
      if (run.enraged) event(w + 'enraged')
      if (run.phase === 'bonus') event(w + 'walls')
      if (run.draft) event(w + 'draft')
    }
    if (g.page === 'won') event('won')
    if (g.fx.dangerLevel >= 0.65) event('pressure')
    if (count % 30 === 0) {
      stats[index] = {
        ...engine.stats(),
        page: g.page,
        stage: g.level.stage,
        mode: g.level.mode,
        t: g.gameTime,
        score: g.mode?.score,
        progress: g.mode?.progress,
        warning: run?.warning,
        cats: run?.cats,
        cores: run?.cores.slice(),
        wave: run?.wave,
        charge: g.mode?.charge,
        phase: run?.phase,
        danger: g.fx.dangerLevel,
      }
      output.innerText = tag + '  ' + count
    }
    if (!dry) await send(index + '.jpg', jpeg(canvas, 0.938))
    count++
    clock += dt
  }
  if (id === 'intro') {
    for (let i = 0; i < 54; i++) {
      if (i === 17) g.activate('hero')
      await frame(false)
    }
    for (const id of modes) {
      await g.begin(makeLevel(id, id === 'bus' ? 2 : 1))
      for (let i = 0; i < 61; i++) await frame(i > 5)
    }
    for (let i = 0; i < 30; i++) await frame(true)
  } else if (id === 'gate') {
    const endless = tag === 'endless'
    await g.begin(endless ? makeLevel('gate', 1) : campaign(1))
    const run = g.mode as Stampede
    let draftFrames = 0,
      casts = 0
    while (count < 3200 && !(g.page === 'won' && g.age > 1.8)) {
      if (g.page === 'lost') throw Error('Runner lost ' + run.captain.reason + ' at ' + run.time)
      let auto = count >= 9 && g.page === 'play' && !run.draft
      if (run.draft && !g.adActive) {
        draftFrames++
        if (run.wave === 1) {
          if (draftFrames === 57) press('draft:reroll')
          if (draftFrames === 99) press('draft:all')
        } else if (draftFrames === 59) press('draft:bank')
      } else if (!run.draft) draftFrames = 0
      if (endless && run.wave === 1 && run.phase === 'road') {
        if (run.time > 8.35 && run.time < 9.84) {
          run.drive(-1)
          auto = false
        }
        if (run.time > 11.3 && run.time < 12.43) {
          run.drive(1)
          auto = false
        }
      }
      if (
        run.phase === 'boss' &&
        run.charge === 1 &&
        run.canUse('smash') &&
        casts < run.wave &&
        run.casts > 0 &&
        run.clock - run.lastCounter > 0.035
      ) {
        const prev = g.save.powerUps.smash
        press('power:smash')
        if (Number(run.charge) !== 0 || g.save.powerUps.smash !== prev || g.adActive)
          throw Error('Bad charged cast')
        casts++
      }
      await frame(auto)
    }
    if (
      g.page !== 'won' ||
      !casts ||
      (endless &&
        (run.wave !== 2 || run.deck.counts.reduce((s, v) => s + v) !== 3 || g.save.adStats.rewardToday !== 2))
    )
      throw Error('Incomplete runner capture ' + JSON.stringify({ events, casts, wave: run.wave }))
    for (const mark of [
      'preview',
      'formation',
      'guard',
      'impact',
      'glass',
      'linked',
      'both-cores',
      'x10',
      'red',
      'core',
      'counter',
      'dodge',
      'ult',
      'walls',
      'enraged',
    ])
      if (events['1-' + mark] === undefined && (!endless || mark !== 'preview'))
        throw Error('Missing ' + mark + ' ' + tag)
  } else {
    await g.begin(makeLevel(id, id === 'harvest' ? 1 : 2))
    const limit = id === 'screw' ? 753 : id === 'rescue' ? 795 : 465
    for (let i = 0; i < limit; i++) {
      if (id === 'rescue' && g.page === 'won' && g.age > 0.78) break
      if (g.page === 'won' && g.age > 1.56) await g.begin(makeLevel(id, g.level.index + 1))
      if (g.page === 'lost') throw Error(id + ' recording lost')
      if (id === 'harvest' && i === 76) press('power:break')
      if (id === 'harvest' && i === 254) press('power:smash')
      await frame(g.age > 0.295)
    }
    if (id === 'rescue' && (count < 450 || events.pressure === undefined || events.won === undefined))
      throw Error('Missing timed rescue pressure')
  }
  stats.events = events
  const file = (dry ? 'probe-' : '') + tag
  await recordMix(file, count, fps, cues, notes, stats)
  output.innerText = tag + '  ' + count
}
// Confirm the CPU audit with real WebGLRenderer.info samples, including all
// intermediate frames. Vary only the render density on the same GL context.
async function tierAudit() {
  const rows = []
  const limit = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }
  for (const quality of ['low', 'med', 'high'] as const) {
    for (const [w, h] of [
      [540, 960],
      [960, 540],
    ]) {
      size(w, h)
      await reset(quality)
      const context = engine.gl.getContext()
      const max = limit[quality]
      const scene: Record<string, { frames: number; triangles: number; calls: number }> = {}
      const record = {
        quality,
        w,
        h,
        scene,
        msaa: context.getContextAttributes()?.antialias,
        density: [] as { factor: number; width: number; height: number }[],
        cleared: [] as ModeId[],
        changes: 0,
        checked: 0,
      }
      async function submit(auto: boolean) {
        steps(1, auto, false)
        const id = g.page === 'play' ? g.level.mode : g.page
        if (!engine.kit || engine.gl.getContext() !== context || context.isContextLost())
          throw Error('Context lost in ' + id)
        const { triangles, calls } = engine.stats()
        if (!triangles || !calls || triangles > max[0] || calls > max[1])
          throw Error([quality, w, h, id, triangles, calls, g.gameTime].join(' / '))
        const item = (scene[id] ??= { frames: 0, triangles: 0, calls: 0 })
        item.triangles = Math.max(triangles, item.triangles)
        item.calls = Math.max(calls, item.calls)
        item.frames++
        record.checked++
        if (record.checked % 18 === 0) await new Promise<void>((r) => requestAnimationFrame(() => r()))
        if (record.checked % 180 === 0) output.innerText = [quality, w, h, id, record.checked].join(' ')
      }
      if (quality !== 'high' && record.msaa) throw Error('Unexpected antialiasing')
      for (let i = 0; i < 75; i++) await submit(false)
      for (const id of modes) {
        await g.begin(id === 'gate' ? campaign(1) : makeLevel(id, id === 'harvest' ? 1 : 2))
        for (let j = 0; j < 6200 && g.page === 'play'; j++) {
          if (id === 'gate' && [0, 48, 96, 144, 192].includes(j)) {
            const factor = [1, 0.84, 0.7, 0.84, 1][j / 48]
            engine.resolutionFactor = factor
            await submit(true)
            record.density.push({ factor, width: engine.surface.width, height: engine.surface.height })
            if (j > 0) record.changes++
          } else await submit(true)
        }
        if (g.page !== 'won') throw Error('Unfinished ' + quality + ' ' + id + ' ' + g.page)
        record.cleared.push(id)
        for (let i = 0; i < 60; i++) await submit(false)
      }
      if (
        record.density[0].width !== record.density[4].width ||
        record.density[0].width <= record.density[1].width ||
        record.density[1].width <= record.density[2].width ||
        record.density[1].width !== record.density[3].width
      )
        throw Error('Density step failed')
      if (context.getError() !== context.NO_ERROR) throw Error('WebGL error in ' + quality)
      rows.push(record)
      await send('tiers-' + quality + '-' + w + '.json', JSON.stringify(record))
    }
  }
  await send('webgl-tiers.json', JSON.stringify({ agent: navigator.userAgent, fps, rows }))
  output.innerText = '三档绘制 · ' + rows.reduce((n, r) => n + r.checked, 0)
}

async function stress() {
  await reset('low')
  size(540, 960)
  const result: any[] = []
  const before = Number((performance as any).memory?.usedJSHeapSize || 0)
  const gl = engine.gl.getContext(),
    link = gl.linkProgram
  let links = 0,
    peakHeap = 0
  gl.linkProgram = function (p) {
    links++
    return link.call(gl, p)
  }
  const readHeap = () => Number((performance as any).memory?.usedJSHeapSize || 0)
  let peakCalls = 0,
    peakTris = 0
  for (let i = 0; i < 36; i++) {
    const id = modes[i % 6]
    await level(makeLevel(id, 1 + (Math.floor(i / 6) % 4)))
    let cpu = 0
    const latencies: number[] = []
    const heapSeries: number[] = []
    for (let j = 0; j < 31; j++) {
      const start = performance.now()
      steps(1, true, false)
      const cost = performance.now() - start
      cpu += cost
      latencies.push(cost)
      heapSeries.push(readHeap())
      const s = engine.stats()
      peakCalls = Math.max(peakCalls, s.calls)
      peakTris = Math.max(peakTris, s.triangles)
    }
    const at = engine.stats()
    engine.free()
    const stage = engine.stats()
    bank.transition('home', 'low')
    const ram = (performance as any).memory
    peakHeap = Math.max(peakHeap, ...heapSeries, readHeap())
    result.push({
      i,
      links,
      peakHeap: Math.max(...heapSeries),
      id,
      at,
      stage,
      heap: ram?.usedJSHeapSize,
      ms: cpu / 31,
      frameMs: latencies.map((x) => Number(x.toFixed(3))),
      p95: latencies.sort((a, b) => a - b)[29],
    })
    output.innerText = '切关 ' + (i + 1)
    // Present the completed frame before constructing the next full scene.
    await new Promise<void>((r) => requestAnimationFrame(() => r()))
  }
  gl.linkProgram = link
  engine.releaseGPU()
  const after = engine.stats()
  await send(
    'webgl-stress.json',
    JSON.stringify({
      result,
      peakCalls,
      peakTris,
      peakHeap,
      links,
      after,
      before,
      agent: navigator.userAgent,
    }),
  )
  output.innerText = '36轮 ' + peakCalls + ' / ' + peakTris
}
async function cleanPlates() {
  await reset('high')
  size(450, 800)
  // Export the four distinct seasonal worlds for the 4-card poster_home atlas
  // used by the diorama selector and seasonal 2D fallback.
  g.options.theme = 'seasonal'
  for (const n of [1, 6, 11, 16]) {
    g.save.campaignStage = n
    engine.free()
    g.age = 0
    steps(32, false)
    engine.frame(g.age, dt, bounds.scale)
    await send('poster-home-' + n + '.png', engine.surface.toDataURL('image/png'))
  }
  g.options.theme = 'vinyl'
  g.save.campaignStage = 1
  for (const page of ['won', 'lost'] as const) {
    g.page = page
    g.age = 0
    steps(39, false)
    engine.frame(g.age, dt, bounds.scale)
    await send('poster-' + page + '.png', engine.surface.toDataURL('image/png'))
  }
  output.innerText = '背景已导出'
}
async function controls() {
  await reset()
  size(720, 1280)
  await level(makeLevel('gate', 1))
  g.activate('power:magnet')
  steps(12, true)
  await snap('action-shield')
  g.activate('power:break')
  steps(43, true)
  await snap('action-gold')
  await level(makeLevel('gate', 2))
  for (let i = 0; i < 1500 && g.page === 'play' && !(g.mode as any).warning; i++) steps(1)
  steps(11, true)
  await snap('action-warning')
  g.activate('power:smash')
  steps(4, true)
  await snap('action-thunder')
  await level(makeLevel('gate', 1))
  while (!g.mode?.draft && g.page === 'play' && g.gameTime < 52) steps(1)
  if (!g.mode?.draft) throw Error('Draft missing')
  await snap('action-hand')
  press('draft:all')
  steps(46, false)
  await new Promise<void>((resolve) => queueMicrotask(resolve))
  steps(27, true)
  if ((g.mode as Stampede).wave !== 2) throw Error('No draft continuation')
  await snap('action-next')
  // The unmodified new-account clock and kitchen. Accrue one night, then
  // reopen a new game instance, using the same persistence boundary.
  await reset()
  const restored = loadSave(serialize(fresh(now - 13 * 3600_000)), undefined, now)
  Object.assign(g.save, restored)
  await g.boot()
  steps(21, false)
  if (g.overlay !== 'offline' || g.offlineQuote <= 0) throw Error('Missing offline settlement')
  const grant = g.offlineQuote * 3
  await snap('action-offline')
  press('collect:triple')
  steps(46, false)
  await new Promise<void>((resolve) => queueMicrotask(resolve))
  steps(7, false)
  if (g.save.fishCoins !== grant || g.save.adStats.rewardToday !== 1) throw Error('Settlement not 3x')
  await snap('action-paid')

  await level(makeLevel('rescue', 2))
  steps(536, true)
  await snap('action-rescue')
  await level(makeLevel('rescue', 3))
  steps(44, true)
  await snap('action-tide')
  await level(makeLevel('screw', 2))
  steps(99, true)
  await snap('action-house')
  await level(makeLevel('harvest', 1))
  g.activate('power:break')
  steps(307, true)
  await snap('action-storm')
}
async function seasonAlbum(quality: Quality = 'high', landscape = false) {
  await reset(quality)
  size(...((landscape ? [1366, 768] : [720, 1280]) as [number, number]))
  const label = landscape ? 'panorama' : quality === 'high' ? 'season' : 'simple'
  // Showcase the preserved 4-season home theme skin for the Four Seasons gallery,
  // then restore default vinyl theme for all 3.0 gameplay captures.
  g.options.theme = 'seasonal'
  for (const stage of [1, 3, 5, 6, 11, 16, 26]) {
    g.save.campaignStage = stage
    g.save.campaignClearedMax = stage - 1
    g.save.fishCoins = (stage - 1) * 204
    g.save.crowns = 2 * (stage - 1)
    engine.free()
    steps(24, false)
    await snap(label + '-home-' + stage)
  }
  g.activate('tour')
  for (let i = 0; i < 4; i++) {
    g.activate('tour:' + i)
    steps(21, false)
    await snap(label + '-tour-' + i)
  }
  g.activate('lantern')
  steps(75, false)
  await snap(label + '-tour-lit')
  g.back()
  g.options.theme = 'vinyl'
  if (!landscape) {
    g.activate('city')
    steps(35, false)
    await snap(label + '-city')
    g.home()
    await g.opened
  }
  for (const id of modes) {
    for (let n = 1; n <= 4; n++) {
      await level(makeLevel(id, n))
      const start = g.gameTime
      await snap(label + '-' + id + '-' + n + '-0')
      const values = quality === 'low' ? [0.53] : [0.47, 0.81]
      for (const [j, goal] of values.entries()) {
        let stepsTaken = 0
        while (g.page === 'play' && g.mode!.progress < goal && stepsTaken++ < fps * 158) steps(1)
        if (g.page === 'play') await snap(label + '-' + id + '-' + n + '-' + (j + 1))
      }
      if (g.gameTime === start) throw Error('Paused capture ' + id)
    }
  }
  await send(label + '-studio.json', JSON.stringify(stats))
}
async function rotation() {
  await reset()
  size(540, 960)
  let count = 0
  async function frame(auto: boolean) {
    g.tick(dt, auto)
    render()
    const index = 'tour-' + String(count++).padStart(4, '0')
    await send(index + '.jpg', jpeg(canvas, 0.94))
    if (count % 30 === 1) {
      stats[index] = { ...engine.stats(), page: g.page, level: g.level, progress: g.mode?.progress }
      output.innerText = 'tour ' + count
    }
    clock += dt
  }
  // Same game input as a user. The close-up, turn, lamp release and
  // alternate seasons are all available without a preset save.
  const tap = (id: string) => {
    const spot = g.hotspots.find((h) => h.id === id)
    if (!spot) throw Error('Missing control ' + id)
    const pt = { x: spot.x + spot.w * 0.5, y: spot.y + spot.h * 0.5 }
    g.down(pt)
    g.up(pt)
  }
  for (let i = 0; i < 45; i++) await frame(false)
  tap('tour')
  for (let i = 0; i < 60; i++) {
    if (i === 2) g.down({ x: 168, y: 572 })
    if (i >= 3 && i <= 41)
      g.move({
        x: 168 + 492 * (0.5 - 0.5 * Math.cos(((i - 2) / 39) * Math.PI)),
        y: 572 - 48 * Math.sin(((i - 2) / 39) * Math.PI),
      })
    if (i === 42) g.up({ x: 660, y: 572 })
    if (i === 50) tap('hero')
    await frame(false)
  }
  for (const [n, count] of [
    [1, 45],
    [2, 45],
    [3, 75],
  ]) {
    tap('tour:' + n)
    for (let i = 0; i < count; i++) {
      if (i === 3 && n === 2) tap('hero')
      if (i === 4 && n === 3) tap('lantern')
      await frame(false)
    }
  }
  tap('back')
  for (const [id, n, t] of [
    ['gate', 1, 2.94],
    ['screw', 2, 1.17],
    ['harvest', 3, 3.35],
    ['bus', 4, 3.51],
    ['rescue', 3, 2.4],
    ['tower', 4, 1.24],
  ] as const) {
    await g.begin(makeLevel(id, n))
    const at = clock
    const cueCount = cues.length
    steps(round(t * fps), true)
    clock = at
    planner.clear()
    cues.length = cueCount
    for (let i = 0; i < 75; i++) await frame(true)
  }
  if (count !== 720) throw Error('Tour length')
  await recordMix('tour', count, fps, cues, notes, stats)
  output.innerText = 'tour ' + count
}

function press(id: string) {
  render()
  const h = g.hotspots.find((s) => s.id === id)
  if (!h) throw Error('missing control ' + id + ' on ' + g.page)
  const spot = { x: h.x + h.w * 0.5, y: h.y + h.h * 0.5 }
  g.down(spot)
  g.up(spot)
}
async function runnerReview() {
  size(720, 1280)
  await reset()
  await g.begin(makeLevel('gate', 1))
  let run = g.mode as Stampede
  const saved = new Set<string>()
  const mark = async (id: string) => {
    if (saved.has(id)) return
    saved.add(id)
    await snap('run-' + id)
    Object.assign(stats['run-' + id], {
      time: run.time,
      volley: run.volley,
      cats: run.cats,
      queue: g.hudCount,
      charge: run.charge,
      hp: run.hp,
      cores: run.cores.slice(),
      wave: run.wave,
    })
  }
  await mark('first')
  const times = [0.25, 1.4, 2.4, 3.6, 4.22, 5.84, 6.2, 7.31, 9.1, 10.7, 12.09, 13.75, 15.3, 16.65, 18.69]
  for (let i = 0; i < 1350 && g.page === 'play'; i++) {
    steps(1)
    const t = run.time,
      clock = run.clock
    if (t >= times[0]) {
      await mark('at-' + round(100 * times[0]))
      times.shift()
    }
    if (run.warning && t - run.warningAt > 0.28) await mark('warning')
    if (run.lastCounter >= 0 && clock - run.lastCounter < 0.11) await mark('dodge')
    if (run.lastCore >= 0 && clock - run.lastCore > 0.05 && clock - run.lastCore < 0.22) await mark('crack')
    if (run.enraged && clock - run.lastPhase > 0.31) await mark('rage')
    if (run.mult === 2) await mark('pay')
    if (run.mult === 5) await mark('wall')
    if (
      run.time > 5.86 &&
      run.time < 6.1 &&
      run.shatters.some((a) => a.kind === 'gate' && clock - a.t < 0.25)
    )
      await mark('crystal')
    if (run.draft) {
      await mark('cards')
      press('draft:0')
      steps(37)
      await mark('selected')
      break
    }
  }
  await level(makeLevel('gate', 2))
  run = g.mode as Stampede
  g.save.powerUps = { break: 0, magnet: 0, smash: 0 }
  steps(64, true)
  await mark('empty')
  await send('runner-review.json', JSON.stringify(stats))
}

async function setup() {
  button('百猫验收', runnerReview)
  await bank.art()
  button('美术复查', async () => {
    await cleanPlates()
    await album('high')
    await album('low')
    await album('high', true)
    await controls()
    await seasonAlbum('high')
  })
  button('四季验收', async () => {
    await stress()
    await album('high')
    await album('low')
    await album('high', true)
    await controls()
    await seasonAlbum('high')
    await seasonAlbum('low')
    await seasonAlbum('high', true)
    await rotation()
  })
  button('大厅试镜', async () => {
    await reset('high')
    for (const [w, h] of [
      [720, 1280],
      [1366, 768],
      [390, 844],
      [980, 945],
    ]) {
      size(w, h)
      steps(30, false)
      await snap('test-home-' + w)
      g.activate('tour')
      steps(31, false)
      await snap('test-tour-' + w)
      g.activate('tour:3')
      g.activate('lantern')
      steps(85, false)
      await snap('test-lit-' + w)
      g.back()
    }
  })
  button('四季大厅', () => seasonAlbum())
  button('四季低配', () => seasonAlbum('low'))
  button('四季全景', () => seasonAlbum('high', true))
  button('巡游', rotation)
  button('整包竖屏', () => album('high'))
  button('横向检查', () => album('high', true))
  button('低配抽查', () => album('low'))
  button('切关压力', stress)
  button('三档完整绘制', tierAudit)
  button('道具反馈', controls)
  button('导出底图', cleanPlates)
  button('开场合集', () => film('intro'))
  for (const id of modes) button(id, () => film(id))
  button('无尽演示', () => film('endless'))
  button('混音复查', async () => {
    for (const id of [...modes, 'endless'] as const) await film(id, true)
  })
  button('六段连录', async () => {
    for (const id of modes) await film(id)
  })
  const groups: Record<string, () => Promise<void>> = {
    stress,
    tiers: tierAudit,
    runner: runnerReview,
    plates: cleanPlates,
    stills: async () => {
      await runnerReview()
      await album('high')
      await album('low')
      await album('high', true)
      await controls()
      await seasonAlbum('high')
      await seasonAlbum('low')
      await seasonAlbum('high', true)
    },
    sound: async () => {
      for (const id of [...modes, 'endless'] as const) await film(id, true)
    },
    tour: rotation,
    endless: () => film('endless'),
  }
  for (const id of modes) groups[id] = () => film(id)
  async function batch(keys: string[]) {
    const result: Record<string, string> = {}
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(groups, key)) throw Error('Unknown scene')
      try {
        await groups[key]()
        result[key] = 'ok'
      } catch (e) {
        result[key] = String(e) + ' ' + (e as Error).stack
      }
      await send(
        'result-' + key + '.json',
        JSON.stringify({ result: result[key], when: new Date().toISOString() }),
      )
    }
    const failures = Object.entries(result).filter(([, v]) => v !== 'ok')
    if (failures.length) throw Error(JSON.stringify(failures))
    output.innerText = keys.length + ' 项已复核'
  }
  const review = ['stress', 'plates', 'stills', ...modes, 'endless', 'tour']
  button('完整验收', () => batch(review))
  output.innerText = '可以录制'
  if (location.search.startsWith('?batch=')) {
    const group = location.search.slice(7)
    await batch(group === 'all' ? review : group.split(','))
    output.innerText += ' · 完成'
  }
}
setup().catch((e) => {
  output.innerText = String(e)
})
