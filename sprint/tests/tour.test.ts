import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture'
import { Turntable, lobbyLayout } from '../src/core/toy'
import { seasonFor } from '../src/core/config'
import { renderView } from '../src/view'
import { campaign } from '../src/campaign/director'
import type { WorldRenderer } from '../src/world/render'
import type { Canvas } from '../src/core/types'

test('home / short tap, deliberate swipe, held turn, cancel and manual reduced motion', () => {
  const toy = new Turntable(),
    base = { x: 124, y: 414 }
  toy.down(base, 0, 406)
  assert.equal(toy.move({ x: 129, y: 415 }, 0.02), false)
  assert.equal(toy.up(0.026), false)
  toy.down(base, 1, 406)
  assert.equal(toy.move({ x: 270, y: 483 }, 1.08), true)
  assert.equal(toy.move({ x: 320, y: 506 }, 1.15), false)
  for (let i = 0; i < 36; i++) toy.step(1 / 60)
  assert.ok(toy.angle > 3 && toy.angle < 3.3)
  assert.ok(toy.nod > 0.2 && toy.nod < 0.4)
  assert.equal(toy.up(2), true)
  for (let i = 0; i < 120; i++) toy.step(1 / 60)
  assert.equal(toy.angle, 0)
  assert.ok(Math.abs(toy.nod) < 0.01)
  toy.down(base, 5, 512)
  toy.move({ x: 340, y: 850 }, 5.15)
  toy.step(1 / 60, true)
  assert.ok(toy.angle > 2)
  assert.equal(toy.nod, 0.39)
  assert.equal(toy.up(5.151, true), true)
  assert.equal(toy.angle, 0)
  assert.equal(toy.nod, 0)
  toy.down(base, 9, 200)
  toy.cancel()
  assert.ok(!toy.active)
  assert.equal(toy.up(10), false)
})
test('home / dragging over Play or gifts and losing pointer capture cannot activate a control', async () => {
  const { game: g, tap, draw, tick, played } = fixture()
  await g.boot()
  try {
    draw()
    const pt = { x: 365, y: 556 }
    g.down(pt)
    g.move({ x: 561, y: 664 })
    tick(3)
    assert.ok(Math.abs(g.toy.angle) > 1)
    const play = { x: 383, y: 884 }
    g.move(play)
    tick(2)
    g.up(play)
    await g.opened
    assert.equal(g.page, 'home')
    assert.equal(g.gestureCount, 0)
    assert.ok(!g.toy.active)
    assert.equal(played.filter((id) => id === 'cat_jackpot_purr').length, 1)
    g.down(pt)
    g.move({ x: 70, y: 510 })
    g.pauseOnHide()
    assert.ok(!g.toy.active)
    g.up({ x: 70, y: 510 })
    assert.equal(g.overlay, '')
    assert.equal(g.page, 'home')
    tick(60)
    tap('hero')
    assert.equal(g.gestureCount, 1)
    tap('go')
    await g.opened
    assert.equal(g.page, 'play')
    assert.equal(g.level.stage, 1)
  } finally {
    g.destroy()
  }
})
test('home / fish-lantern diorama never writes to the regular save and closes on Back', async () => {
  const { game: g, tap, draw, tick, save } = fixture()
  save.campaignStage = 13
  save.campaignClearedMax = 12
  await g.boot()
  try {
    draw()
    const prior = JSON.stringify(save)
    tap('tour')
    assert.equal(seasonFor(g.homeScene).index, 2)
    for (const i of [0, 3, 2, 1]) {
      const last = g.sceneToken
      tap('tour:' + i)
      assert.notEqual(g.sceneToken, last)
      assert.equal(seasonFor(g.homeScene).index, i)
      assert.equal(g.page, 'home')
      assert.deepEqual(g.campaign, campaign(13))
      draw()
      assert.ok(!g.hotspots.some((h) => ['go', 'main', 'gift', 'city', 'triple'].includes(h.id)))
    }
    tap('lantern')
    tick(27)
    assert.ok(g.tourGlow > 0.35 && g.tourGlow < 0.6)
    tick(50)
    assert.equal(g.tourGlow, 1)
    tap('lantern')
    tick(54)
    assert.equal(g.tourGlow, 0)
    tap('back')
    assert.deepEqual(g.homeScene, g.campaign)
    assert.equal(g.tour, undefined)
    assert.equal(JSON.stringify(save), prior)
    tap('tour')
    g.options.reduce = true
    tap('lantern')
    tick(1)
    assert.equal(g.tourGlow, 1)
    g.back()
    assert.ok(!g.tour)
    assert.equal(g.tourGlow, 0)
    assert.equal(g.overlay, '')
  } finally {
    g.destroy()
  }
})
test('home / a suspended campaign can still be resumed from its exact checkpoint after visiting other seasons', async () => {
  const { game: g, save, tick, tap } = fixture()
  await g.boot()
  try {
    tap('go')
    await g.opened
    tick(70, true)
    g.pauseOnHide()
    const state = JSON.stringify(save.checkpoint)
    assert.ok(state)
    g.home()
    await g.opened
    tap('tour')
    tap('tour:3')
    tap('lantern')
    tick(60)
    tap('back')
    assert.equal(JSON.stringify(save.checkpoint), state)
    tap('go')
    await g.opened
    assert.equal(g.page, 'play')
    assert.equal(g.overlay, 'pause')
    assert.equal(g.level.stage, JSON.parse(state).level.stage)
    assert.ok(Math.abs(g.gameTime - JSON.parse(state).elapsed / 1000) < 0.001)
  } finally {
    g.destroy()
  }
})
test('home / narrow and wide spatial layouts use matching touch regions and never clip primary controls', async () => {
  const { game: g, canvas } = fixture()
  await g.boot()
  try {
    const c = canvas.getContext('2d') as unknown as Canvas
    const layer = {
      ready() {},
      frame() {
        return { sync() {} }
      },
    } as unknown as WorldRenderer
    for (const width of [720, 878, 1280, 1383, 1384, 1720, 2277, 2818]) {
      const view = { width, height: 1280, stretch: 1 }
      renderView(c, g, view, 1, layer, false, true)
      const layout = lobbyLayout(width)
      const test = (name: string, x: number, y: number) => {
        const spot = g.zone({ x, y })
        assert.equal(spot?.id, name, 'width ' + width + ' / ' + name)
        assert.ok(spot && spot.x >= 360 - width / 2 && spot.x + spot.w <= 360 + width / 2)
        return spot
      }
      test('hero', 360 - layout.shift, layout.wide ? 593 : 548)
      test('go', 360 + layout.right, layout.wide ? 604 : 888)
      test('tour', layout.wide ? 360 - layout.shift : 96, layout.wide ? 1011 : 368)
      if (!layout.wide) assert.notEqual(g.zone({ x: 652, y: 397 })?.id, 'tour')
      test('menu', 145 + layout.right, layout.wide ? 833 : 1064)
      test('settings', 657 + layout.right, 47)
      const pt = { x: layout.wide ? 360 - layout.shift : 96, y: layout.wide ? 1011 : 368 }
      g.down(pt)
      g.up(pt)
      renderView(c, g, view, 1, layer, false, true)
      assert.ok(g.tour)
      test('hero', 360, 489)
      test('tour:3', 609, 1043)
      test('back', 65, 72)
      g.back()
    }
  } finally {
    g.destroy()
  }
})
