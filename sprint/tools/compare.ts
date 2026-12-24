// Deterministic capture of campaign gate level 1 for side by side reviews.
// Run with `node tools/studio.mjs compare` and open the page with
// ?q=high|med|low&save=1&theme=seasonal. The same file builds against an older
// tree.
import { Game, type Port } from '../src/game'
import { fresh } from '../src/core/save'
import { campaign } from '../src/campaign/director'
import { all } from '../src/core/all'
import type { Quality } from '../src/core/types'
import { Telemetry } from '../src/core/telemetry'
import { RewardGateV2, InterstitialGate } from '../src/core/ad-manager'
import { renderView } from '../src/view'
import { measures, WorldRenderer } from '../src/world/render'
import { layout } from '../src/host'
import { bank, canvas, c, output, send, jpeg } from './capture'

const fps = 30,
  dt = 1 / fps
// One deliberate mistake, so the run also shows the captain losing troops.
const mistake = [10.1, 10.75]
const query = new URLSearchParams(location.search)
const quality = (query.get('q') || 'high') as Quality
const save = query.get('save') === '1'
const theme = query.get('theme')

async function run() {
  canvas.width = 720
  canvas.height = 1280
  const bounds = layout({ width: 720, height: 1280, dpr: 1, top: 0, bottom: 0 })
  const view = measures(bounds)
  const engine = new WorldRenderer(document.createElement('canvas'), bank, quality)
  let clock = 0
  const port: Port = {
    host: 'web',
    telemetry: new Telemetry(),
    ads: new RewardGateV2(null, 'web'),
    interstitial: new InterstitialGate(null, ''),
    clock: () => Date.parse('2026-12-15T11:30:00+08:00') + Math.floor(clock * 1000),
    save: () => true,
    enter: async (id) => {
      await bank.ensure(id, quality)
      return id === 'home' ? undefined : all[id]
    },
    soundSettings() {},
    buzz() {},
    music() {},
    tempo() {},
    suspend() {},
    share: async () => '',
    heartbeat() {},
    audio() {},
  }
  const game = new Game(fresh(Date.parse('2026-12-15T11:30:00+08:00')), port, quality)
  const render = () => {
    c.save()
    const { scale, x, y } = bounds
    c.setTransform(scale, 0, 0, scale, x, y)
    renderView(c, game, view, scale, engine, false)
    c.restore()
  }
  await game.boot()
  if (theme === 'seasonal') game.options.theme = theme
  await game.begin(campaign(1))
  const gl = engine.gl.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const frames: Record<string, unknown>[] = []
  let peak = { triangles: 0, calls: 0 },
    last = 0
  for (let i = 0; i < fps * 45; i++) {
    const mode = game.mode as any
    if (game.page === 'play' && mode.time > mistake[0] && mode.time < mistake[1]) {
      ;(game as any).markPlaying()
      mode.drive(0)
      game.tick(dt, false)
    } else game.tick(dt, true)
    clock += dt
    render()
    if (game.page !== 'play') break
    const s = engine.stats()
    peak = {
      triangles: Math.max(peak.triangles, s.triangles),
      calls: Math.max(peak.calls, s.calls),
    }
    const now = game.mode as any
    frames.push({
      i,
      time: now.time,
      clock: now.clock,
      cats: now.cats,
      weapon: now.weapon,
      tier: now.tier,
      lost: now.lost,
      steer: now.steer.v,
      phase: now.phase,
      triangles: s.triangles,
      calls: s.calls,
    })
    if (save) await send('f-' + String(i).padStart(4, '0') + '.jpg', jpeg(canvas, 0.93))
    else if (i % 30 === 0) await new Promise<void>((r) => requestAnimationFrame(() => r()))
    if (i % 60 === 0) output.innerText = quality + ' ' + i
    last = i
  }
  await send(
    'done.json',
    JSON.stringify({
      quality,
      page: game.page,
      last,
      peak,
      error: gl.getError(),
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      version: gl.getParameter(gl.VERSION),
      hero: !!(bank as any).hero,
      agent: navigator.userAgent,
      frames,
    }),
  )
  output.innerText = 'done ' + last
}

bank
  .art()
  .then(run)
  .catch(async (error) => {
    output.innerText = String(error) + ' ' + error.stack
    await send('done.json', JSON.stringify({ failed: output.innerText }))
  })
