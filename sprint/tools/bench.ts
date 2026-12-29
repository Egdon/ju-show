// CPU-side scene budgets, sampled on every 30 Hz update. The draw list uses
// the packed variants selected by AssetBank. This does not measure device FPS.
import { readFileSync, writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { REVISION } from 'three'
import { Image } from '@napi-rs/canvas'
import { AssetBank, type Catalog } from '../src/world/assets'
import { heroAtlas } from '../src/world/hero'
import { Kit } from '../src/world/kit'
import { lights, measures } from '../src/world/render'
import { lobby } from '../src/world/lobby'
import { all } from '../src/core/all'
import { campaign, daily, dayKey } from '../src/campaign/director'
import { mockCtx, seasonFor } from '../src/core/config'
import { landmarks } from '../src/core/save'
import {
  modes,
  powers,
  type Quality,
  type ModeId,
  type Mode,
  type Level,
  type Power,
  type Board,
} from '../src/core/types'
import { fixture } from '../tests/fixture'
import { drawSet } from './bench-draw'
export { drawSet } from './bench-draw'

const shell = ['home', 'city', 'tour', 'won', 'lost'] as const
const scenes = [...modes, ...shell]
type Page = (typeof shell)[number]
type Scene = (typeof scenes)[number]
const qualities: Quality[] = ['low', 'med', 'high']
const limits: Record<Quality, { calls: number; triangles: number }> = {
  low: { calls: 20, triangles: 25000 },
  med: { calls: 28, triangles: 40000 },
  high: { calls: 35, triangles: 60000 },
}
const full = process.argv.includes('--full')
const stages = full ? Array.from({ length: 200 }, (_, i) => i + 1) : [1, 2, 3, 4, 8, 17, 104, 200]
// Keep the actual seed, difficulty and seasonal address for each channel.
const otherLevels = full
  ? [
      ...stages.map(campaign),
      ...Array.from({ length: 366 }, (_, i) => daily(dayKey(Date.UTC(2026, 0, 1 + i)))),
    ]
  : []
// Campaign chapters are five stages long. Stage 12 supplies the autumn
// chapter missing from the independent-mode level list.
const shellStages = full ? stages : [...stages, 12]
const widths = [720, 2277]
const dt = 1 / 30
type Run = 'pilot' | 'powers' | 'lobby' | 'rotation'
type Address = { channel: Level['channel']; stage: number; seed: number }
type SceneInfo = { id: Scene; n: number; q: Quality; width: number; run: Run; address?: Address }
type Counts = ReturnType<typeof drawSet>
type Sample = SceneInfo & {
  stretch: number
  season: number
  calls: number
  triangles: number
  drawAt: number
  worstT: number
  drawFrame: number
  worstFrame: number
  frames: number
  checkedFrames: number
  p95Ms: number
  first: Counts
  last: Counts
  unculled: { calls: number; triangles: number }
  status?: Mode['status']
  won?: boolean
  powerUps: Power[]
}
type Peak = { value: number; level: number; width: number; frame: number; run: Run; address?: Address }
type Summary = { runs: number; frames: number; calls: Peak; triangles: Peak }
type Failure = SceneInfo & { frame: number; calls: number; triangles: number; reason: string }

function select<T extends string>(key: string, available: readonly T[]) {
  const raw = process.env[key]
  if (raw === undefined) return [...available]
  const selected = raw
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  const values = available.filter((v) => selected.includes(v))
  if (!values.length || values.length !== new Set(selected).size)
    throw Error('Invalid ' + key + ' (choose from ' + available.join(',') + ')')
  return values
}
async function packedModels() {
  // Never scan assets/models directly. Its source GLBs include variants
  // stripped by the actual packager. The .mjs catalog is shared with build.
  type Asset = { id: string; dir: string; source: string }
  const { resources }: { resources: (platform: string, audio: boolean) => Promise<Asset[]> } = await import(
    new URL('./catalog.mjs', import.meta.url).href
  )
  const rows = await resources('wx', false)
  const catalog: Catalog = {}
  // The captain of the gate run also needs its atlas decoded, or the bank
  // falls back to the plush cat and the budget would measure the wrong hero.
  for (const r of rows) if (r.dir === 'models' || r.id === heroAtlas) catalog[r.id] = 'assets/' + r.source
  if (!catalog.mochi) throw Error('Packaged mochi.bin not found')
  if (!catalog[heroAtlas]) throw Error('Packaged hero atlas not found')
  return new AssetBank(
    catalog,
    { createImage: () => new Image() },
    async (_, path) => new Uint8Array(readFileSync(path)).buffer,
  )
}
function makeKit(bank: AssetBank, info: SceneInfo, level: Level, skin: number) {
  const v = measures({ width: info.width, height: 1280, x: 0, y: 0, scale: 1 })
  const k = new Kit(v.width, v.height, v.stretch, info.q, bank)
  const scene = info.id === 'tour' ? 'home' : info.id
  lights(k, scene)
  k.skin = skin
  k.dusk = [0.09, 0.38, 0.04, 1][seasonFor(level).index]
  return k
}
function heap() {
  global.gc?.()
  const m = process.memoryUsage()
  return { heap: m.heapUsed, arrays: m.arrayBuffers, rss: m.rss }
}
function describe(s: SceneInfo) {
  return s.id + '/' + s.q + '/L' + s.n + '/' + s.width + '/' + s.run
}
const failures: Failure[] = []
function measure(
  info: SceneInfo,
  k: Kit,
  board: Board,
  level: Level,
  advance: (frame: number) => { time: number; delta: number },
  status: () => boolean,
  cap: number,
): Sample {
  let frame = 0
  const cost: number[] = []
  const max = limits[info.q]
  let first!: Counts, last!: Counts
  let calls = 0,
    triangles = 0,
    drawFrame = 0,
    worstFrame = 0
  const unculled = { calls: 0, triangles: 0 }
  let reported = false
  try {
    for (;;) {
      const tick = performance.now()
      const { time, delta } = frame ? advance(frame) : { time: 0, delta: 0 }
      board.sync(time, delta)
      k.tick(delta)
      if (frame) cost.push(performance.now() - tick)
      last = drawSet(k)
      if (!frame) first = last
      if (last.calls > calls) {
        calls = last.calls
        drawFrame = frame
      }
      if (last.tris > triangles) {
        triangles = last.tris
        worstFrame = frame
      }
      unculled.calls = Math.max(unculled.calls, last.calls + last.culledCalls)
      unculled.triangles = Math.max(unculled.triangles, last.tris + last.culledTris)
      if (!reported && (calls > max.calls || triangles > max.triangles)) {
        reported = true
        const failure = { ...info, frame, calls: last.calls, triangles: last.tris, reason: 'budget' }
        failures.push(failure)
        console.error('Over budget', describe(info), frame, last.calls, last.tris)
      }
      // Do not skip the terminal update. A final burst or newly revealed
      // character can produce the highest submission count of the run.
      if (!status() || frame === cap) break
      frame++
    }
  } catch (error) {
    throw Error(describe(info) + ' frame ' + frame + ' — ' + String(error), { cause: error })
  }
  cost.sort((a, b) => a - b)
  return {
    ...info,
    stretch: k.stretch,
    season: seasonFor(level).index,
    calls,
    triangles,
    drawFrame,
    worstFrame,
    drawAt: drawFrame * dt,
    worstT: worstFrame * dt,
    frames: frame,
    checkedFrames: frame + 1,
    first,
    last,
    unculled,
    powerUps: [],
    p95Ms: +(cost[Math.max(0, Math.ceil(cost.length * 0.95) - 1)] ?? 0).toFixed(3),
  }
}

// Stress uses the same public actions as play, never mutates puzzle state.
// Issue a concentrated early burst and another on the final approach.
function burst(game: Mode, frame: number, events: Power[], late: Set<Power>) {
  const progress = game.progress
  const early = frame >= 3 && frame <= 240
  const near = progress >= 0.66 && progress < 1
  if (!(early || near) || frame % 4 !== 3) return
  for (const p of powers) {
    if (near ? late.has(p) : events.includes(p)) continue
    if (game.canUse && !game.canUse(p)) continue
    if (game.use(p)) {
      events.push(p)
      if (near) late.add(p)
      break
    }
  }
}
function gameplay(
  bank: AssetBank,
  id: ModeId,
  n: number,
  q: Quality,
  width: number,
  run: Run,
  level?: Level,
) {
  const powerUps: Power[] = [],
    late = new Set<Power>()
  const ctx = mockCtx(id, n)
  if (level) ctx.level = { ...level }
  ctx.quality = q
  const { channel, stage, seed } = ctx.level
  const info = { id, n, q, width, run, address: { channel, stage, seed } }
  const k = makeKit(bank, info, ctx.level, ctx.skin)
  const game: Mode = all[id].create(ctx)
  let board: Board | undefined
  try {
    board = game.mount(k)
    const sample = measure(
      info,
      k,
      board,
      ctx.level,
      (frame) => {
        game.pilot()
        if (run === 'powers') {
          burst(game, frame, powerUps, late)
        }
        game.update(dt)
        if (!Number.isFinite(game.score) || !Number.isFinite(game.progress))
          throw Error('Invalid simulation state')
        return { time: frame * dt, delta: dt }
      },
      () => game.status === 'playing',
      run === 'rotation' ? 56 : 9000,
    )
    sample.status = game.status
    sample.won = game.status === 'won'
    sample.powerUps = powerUps
    if (run !== 'rotation' && game.status === 'playing') throw Error('No terminal frame in ' + describe(info))
    if (run === 'powers' && !powerUps.length) throw Error('No power accepted in ' + describe(info))
    return sample
  } finally {
    board?.dispose?.()
    game.dispose?.()
    k.dispose()
  }
}

async function diorama(bank: AssetBank, id: Page, n: number, q: Quality, width: number) {
  const f = fixture(),
    g = f.game
  const info: SceneInfo = { id, n, q, width, run: 'lobby' }
  let k: Kit | undefined, board: Board | undefined
  try {
    g.quality = q
    g.save.campaignStage = n
    g.save.campaignClearedMax = n - 1
    const built = Math.min(10, Math.floor(n / 3))
    for (const house of landmarks) g.save.city.levels[house] = built
    if (n >= 104) {
      g.save.skins.equipped = 7
      g.save.skins.unlocked.push(7)
    }
    await g.boot()
    g.level = g.campaign
    g.page = id === 'tour' ? 'home' : id
    if (id === 'tour') {
      g.activate('tour:' + seasonFor(g.campaign).index)
      if (!g.tour) throw Error('Tour did not open')
      g.activate('lantern')
    }
    const level = g.page === 'home' || g.page === 'city' ? g.homeScene : g.level
    k = makeKit(bank, info, level, g.skin)
    board = lobby(k, g)
    const sample = measure(
      info,
      k,
      board,
      level,
      (frame) => {
        if (g.page === 'home' && frame <= 160 && frame % 40 === 20) g.activate('hero')
        f.tick()
        return { time: g.age, delta: g.frameDelta }
      },
      () => true,
      300,
    )
    if (id === 'won' || id === 'lost') {
      sample.status = id
      sample.won = id === 'won'
    }
    return sample
  } finally {
    board?.dispose?.()
    k?.dispose()
    g.destroy()
  }
}

function aggregate(samples: Sample[]) {
  const maxima: Record<string, Record<string, Summary>> = {}
  for (const s of samples) {
    const peak = (value: number, frame: number): Peak => ({
      value,
      level: s.n,
      width: s.width,
      frame,
      run: s.run,
      address: s.address,
    })
    const tier = (maxima[s.id] ??= {})
    const row = (tier[s.q] ??= { runs: 0, frames: 0, calls: peak(0, 0), triangles: peak(0, 0) })
    row.runs++
    row.frames += s.checkedFrames
    if (s.calls > row.calls.value) row.calls = peak(s.calls, s.drawFrame)
    if (s.triangles > row.triangles.value) row.triangles = peak(s.triangles, s.worstFrame)
  }
  return maxima
}

async function main() {
  const ids = select('CHECK_MODES', scenes),
    tiers = select('CHECK_QUALITY', qualities)
  const filtered = process.env.CHECK_MODES !== undefined || process.env.CHECK_QUALITY !== undefined
  const diagnostic = filtered || process.env.BENCH_DRY_RUN === '1'
  const bank = await packedModels()
  const samples: Sample[] = [],
    memory: ReturnType<typeof heap>[] = []
  try {
    for (const q of tiers)
      for (const id of ids) {
        const page = shell.find((p) => p === id)
        const mode = modes.find((m) => m === id)
        const pack = mode ?? 'home'
        await bank.ensure(pack, q)
        if (!bank.ready(pack, q) || !bank.mascot || (pack === 'gate' && !bank.hero))
          throw Error('Missing assets for ' + pack + '/' + q)
        const first = samples.length
        for (const width of widths) {
          if (page) {
            for (const n of shellStages) samples.push(await diorama(bank, page, n, q, width))
          } else if (mode) {
            for (const n of stages) samples.push(gameplay(bank, mode, n, q, width, 'pilot'))
            for (const level of otherLevels)
              if (level.mode === mode)
                samples.push(gameplay(bank, mode, level.index, q, width, 'pilot', level))
            samples.push(gameplay(bank, mode, 200, q, width, 'powers'))
          }
        }
        const result = aggregate(samples.slice(first))[id][q]
        console.log(
          id,
          q,
          'frames',
          result.frames,
          'max draws',
          result.calls.value,
          'max triangles',
          result.triangles.value,
          'at',
          result.triangles,
        )
        bank.releaseExcept('home')
      }
    if (!filtered) {
      for (let j = 0; j < 36; j++) {
        const id = modes[j % modes.length]
        await bank.ensure(id, 'low')
        gameplay(bank, id, 1 + (j % 2), 'low', 720, 'rotation')
        bank.releaseExcept('home')
        if ((j + 1) % 6 === 0) memory.push(heap())
      }
    }
  } finally {
    bank.dispose()
  }
  const result = {
    runtime: process.version,
    engine: REVISION,
    samples,
    memory,
    limits,
    maxima: aggregate(samples),
    failures,
    method:
      'CPU render-list audit at 30 Hz, first through terminal tick inclusive. p95Ms excludes renderer and instrumentation.',
  }
  if (!diagnostic) {
    if (full) {
      // One line per run makes multi-million-frame audits searchable.
      const { samples: rows, ...summary } = result
      const body = rows.map((row) => JSON.stringify(row)).join(',\n')
      writeFileSync(
        'qa/scene-full.json',
        JSON.stringify(summary, null, 2).slice(0, -1) + ',"samples":[\n' + body + '\n]}\n',
      )
    } else writeFileSync('qa/scene-benchmark.json', JSON.stringify(result, null, 2) + '\n')
  }
  if (failures.length) {
    console.error(failures.length + ' scene runs exceeded geometry budgets')
    process.exitCode = 1
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main()
