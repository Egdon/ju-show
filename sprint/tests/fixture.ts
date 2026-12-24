import { createCanvas } from '@napi-rs/canvas'
import { Game, type Port } from '../src/game'
import { fresh } from '../src/core/save'
import { all } from '../src/core/all'
import { Telemetry } from '../src/core/telemetry'
import { RewardGateV2, InterstitialGate } from '../src/core/ad-manager'
import { renderView } from '../src/view'
import type { Canvas } from '../src/core/types'
export function fixture(base = Date.parse('2026-12-15T11:12:00+08:00')) {
  let encoded = '',
    at = base
  const played: string[] = []
  const port: Port = {
    host: 'web',
    ads: new RewardGateV2(null, 'web'),
    interstitial: new InterstitialGate(null, '', at),
    audio: (id) => played.push(id),
    heartbeat() {},
    music() {},
    soundSettings() {},
    buzz() {},
    suspend() {},
    share: async () => 'ok',
    telemetry: new Telemetry(),
    clock: () => at,
    save: (data) => {
      encoded = data
      return true
    },
    enter: async (id) => (id === 'home' ? undefined : all[id]),
  }
  const save = fresh(at)
  const game = new Game(save, port)
  const canvas = createCanvas(360, 640),
    c = canvas.getContext('2d') as unknown as Canvas
  const draw = () => {
    c.save()
    c.scale(0.5, 0.5)
    renderView(c, game, { width: 720, height: 1280, stretch: 1 }, 0.5)
    c.restore()
  }
  const tick = (frames = 1, pilot = false) => {
    for (let i = 0; i < frames; i++) {
      at += 1000 / 30
      game.tick(1 / 30, pilot)
    }
  }
  function tap(id: string) {
    draw()
    const h = game.hotspots.find((h) => h.id === id)
    if (!h) throw Error('Missing ' + id + ' on ' + game.page + '/' + game.overlay)
    const p = { x: h.x + h.w * 0.5, y: h.y + h.h * 0.5 }
    game.down(p)
    game.up(p)
  }
  return {
    game,
    port,
    played,
    draw,
    tick,
    tap,
    canvas,
    save,
    base,
    advance: (t: number) => (at += t),
    encoded: () => encoded,
  }
}
