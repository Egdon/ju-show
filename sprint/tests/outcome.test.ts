import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import * as T from 'three'
import { fixture } from './fixture'
import { Interface } from '../src/controls'
import type { Game } from '../src/game'
import { all } from '../src/core/all'
import { mockCtx, makeLevel } from '../src/core/config'
import { dict, fmt, number, ui } from '../src/core/copy'
import { REWARD_CAP } from '../src/core/save'
import { modes, type Canvas, type Mode, type ModeId, type NearMiss } from '../src/core/types'
import { cost, owe } from '../src/meta/cat-city'
import { images } from '../src/paint'
import { offlinePage, outcome } from '../src/result'
import { AssetBank, type Catalog } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { lobby } from '../src/world/lobby'
import { stampMotion } from '../src/world/verdict'

// Observe final canvas calls, including video icon composition. Checking
// only the source strings would miss a hidden label or an empty draw.
async function capture(g: Game) {
  const canvas = createCanvas(360, 640)
  const c = canvas.getContext('2d') as unknown as Canvas
  const lines: string[] = []
  let videos = 0
  c.scale(0.5, 0.5)
  const sprite = await loadImage(
    fileURLToPath(new URL('../assets/vfx-ui/icon_ad_video.png', import.meta.url)),
  )
  const previous = images.icon_ad_video
  const write = c.fillText,
    draw = c.drawImage
  c.fillText = ((...args: Parameters<Canvas['fillText']>) => {
    if (c.globalAlpha > 0) lines.push(String(args[0]))
    Reflect.apply(write, c, args)
  }) as typeof c.fillText
  c.drawImage = ((...args: Parameters<Canvas['drawImage']>) => {
    if (c.globalAlpha > 0 && args[0] === (sprite as unknown)) videos++
    Reflect.apply(draw, c, args)
  }) as typeof c.drawImage
  return (offline = false) => {
    lines.length = 0
    videos = 0
    g.hotspots.length = 0
    images.icon_ad_video = sprite as unknown as typeof previous
    try {
      const u = new Interface(c, g)
      if (offline) offlinePage(u)
      else outcome(u, false)
      return { labels: [...lines], videos, buttons: new Map(g.hotspots.map((h) => [h.id, h])) }
    } finally {
      if (previous) images.icon_ad_video = previous
      else delete images.icon_ad_video
    }
  }
}

function lose(g: Game, id: ModeId, meta: NearMiss) {
  g.page = 'lost'
  g.age = 0
  g.level = makeLevel(id, 2)
  const real = all[id].create(mockCtx(id, 2)) as Mode
  real.nearMissMeta = () => meta
  g.mode = real
}

test('loss / six cases show the live near miss, short reason, exact revive benefit and equal first-frame choices', async () => {
  const { game: g } = fixture()
  const draw = await capture(g)
  const fail = dict.nearMissFail
  for (const id of modes) {
    const meta = { left: 7, pct: 83, reason: '通道被堵' }
    lose(g, id, meta)
    const { labels, buttons, videos } = draw()
    const revive = buttons.get('revive')!,
      retry = buttons.get('retry')!
    assert.ok(revive && retry, id)
    assert.deepEqual([revive.w, revive.h, retry.w, retry.h], [292, 99, 292, 99])
    assert.equal(revive.y, retry.y)
    assert.ok(revive.x + revive.w < retry.x)
    assert.equal(revive.offer, 'video')
    assert.equal(retry.offer, undefined)
    assert.equal(videos, 1)
    assert.ok(labels.includes(meta.reason))
    assert.ok(labels.includes('83%'))
    assert.ok(labels.includes(fmt(fail.progressTemplates[id], meta)))
    assert.ok(labels.includes(fail.badgePrefix))
    assert.ok(labels.includes(fail.retryBtn))
    for (const part of fail.reviveBenefits[id].split('·')) assert.ok(labels.includes(part), id + ' ' + part)
    assert.ok(fail.taunts.some((s) => labels.includes(s)))
    assert.ok(labels.includes(ui.simulate))
    assert.equal(g.age, 0)
    g.mode?.dispose?.()
  }
})

test('loss / alternate templates do not invent boss HP, 65% is inclusive and city requires an affordable unlocked upgrade', async () => {
  const { game: g, save } = fixture()
  const meta = { reason: '误撞红门减员', left: 3, template: '剩 {left} 道门', pct: 64 }
  lose(g, 'gate', meta)
  const draw = await capture(g)
  const firstPrice = cost(save, 0)
  save.fishCoins = firstPrice - 1
  let view = draw()
  assert.ok(view.labels.includes(fmt(meta.template, meta)))
  assert.ok(!view.labels.some((t) => t.includes('Boss')))
  assert.ok(!view.labels.includes(dict.nearMissFail.badgePrefix))
  assert.ok(!view.labels.includes(dict.nearMissFail.stamp))
  assert.ok(view.labels.includes(ui.reclaim))
  assert.ok(!view.buttons.has('city'))
  meta.pct = 65
  save.fishCoins = firstPrice
  view = draw()
  assert.ok(view.labels.includes(dict.nearMissFail.badgePrefix))
  assert.ok(view.labels.includes(dict.nearMissFail.stamp))
  assert.ok(view.buttons.has('city'))
  save.city.levels.kitchen = 10
  save.fishCoins = 100000
  assert.ok(!draw().buttons.has('city'))
  g.revived = true
  view = draw()
  assert.equal(view.videos, 0)
  assert.ok(!view.buttons.has('revive'))
  assert.ok(view.buttons.has('retry') && view.buttons.has('home'))
  g.mode?.dispose?.()
})

test('loss / a real closed chamber reports its undrained target, and does not pretend waiting would save it', async () => {
  const { game: g } = fixture()
  const ctx = mockCtx('rescue', 2)
  ctx.quality = 'low'
  const m = all.rescue.create(ctx)
  assert.ok(m.use('smash'))
  for (let i = 0; i < 2400 && m.status === 'playing'; i++) m.update(1 / 30)
  assert.equal(m.status, 'lost')
  g.page = 'lost'
  g.level = ctx.level
  g.mode = m
  const info = m.nearMissMeta()
  assert.equal(info.pct, 0)
  assert.ok(info.left > 0)
  assert.ok(info.reason.length <= 8)
  const view = (await capture(g))()
  assert.ok(view.labels.includes(info.reason))
  assert.ok(view.labels.includes(fmt(ctx.copy.fail.pending, { left: info.left, pct: 0 })))
  assert.ok(!view.labels.includes(dict.nearMissFail.badgePrefix))
  g.destroy()
})

test('victory / free next on the left, exact total and incremental reward on the right, one claim', async () => {
  const f = fixture(),
    g = f.game
  await g.boot()
  g.page = 'won'
  g.award = { fish: 127, crowns: 3, extra: 271 }
  g.save.fishCoins = 127
  const draw = await capture(g)
  let frame = draw()
  const next = frame.buttons.get('next')!,
    more = frame.buttons.get('triple')!
  assert.ok(next && more && next.x + next.w < more.x)
  assert.equal(next.offer, undefined)
  assert.equal(more.offer, 'video')
  assert.equal(frame.videos, 1)
  assert.ok(frame.labels.includes('+127'))
  assert.ok(frame.labels.includes(dict.victory.nextBtn))
  assert.ok(frame.labels.includes(number(dict.victory.tripleAmount, 398)))
  assert.ok(frame.labels.includes(number(dict.victory.bonusAmount, 271)))
  assert.ok(dict.victory.taunts.some((s) => frame.labels.includes(s)))
  assert.ok(frame.labels.includes(ui.simulate))
  g.activate('triple')
  assert.equal(g.adActive, false)
  f.tap('triple')
  assert.ok(g.adActive)
  f.tick(50)
  await Promise.resolve()
  assert.equal(g.triple, true)
  assert.equal(g.save.fishCoins, 398)
  frame = draw()
  assert.ok(!frame.buttons.has('triple') && frame.buttons.has('next'))
  assert.equal(frame.videos, 0)
  assert.ok(frame.labels.includes('+398'))
  g.activate('triple', true)
  assert.equal(g.adActive, false)
  assert.equal(g.save.fishCoins, 398)
  g.destroy()
})

test('result / no phantom ad, replay payment or preview label when the offer is unavailable', async () => {
  const { game: g, save } = fixture()
  const draw = await capture(g)
  Object.defineProperty(g, 'simulated', { value: false })
  lose(g, 'screw', { reason: '暂存孔已满', left: 5, pct: 81 })
  assert.ok(!draw().labels.includes(ui.simulate))
  save.adStats.rewardToday = REWARD_CAP
  let view = draw()
  assert.equal(view.videos, 0)
  assert.equal(view.buttons.get('revive')?.offer, 'wait')
  assert.ok(view.labels.includes(ui.noVideo))
  g.page = 'won'
  g.award = { fish: 125, crowns: 1, extra: 250 }
  assert.ok(!draw().buttons.has('triple'))
  save.adStats.rewardToday = 0
  g.award = { fish: 0, crowns: 0, extra: 0 }
  view = draw()
  assert.equal(view.videos, 0)
  assert.ok(view.labels.includes(g.noPayout))
  assert.ok(view.buttons.has('next') && !view.buttons.has('triple'))
  g.mode?.dispose?.()
})

test('offline / the displayed base and video amounts remain quoted through clock drift and settlement', async () => {
  for (const triple of [false, true]) {
    const f = fixture(),
      g = f.game
    await g.boot()
    f.advance(2 * 3600000)
    g.dialog('offline')
    const base = g.offlineQuote
    assert.ok(base > 0)
    f.advance(3600000)
    const accrued = owe(g.save, g.port.clock())
    assert.ok(accrued > base)
    const draw = await capture(g),
      frame = draw(true)
    const words = dict.lobby.offlineTribute
    assert.ok(frame.labels.includes(fmt(words.amount, { coins: base })))
    assert.ok(frame.labels.includes(number(words.claimBaseAmount, base)))
    assert.ok(frame.labels.includes(number(dict.victory.tripleAmount, base * 3)))
    assert.equal(frame.buttons.get('collect:base')?.offer, undefined)
    assert.equal(frame.buttons.get('collect:triple')?.offer, 'video')
    assert.equal(frame.videos, 1)
    const balance = g.save.fishCoins
    f.tap(triple ? 'collect:triple' : 'collect:base')
    if (triple) {
      assert.ok(g.adActive)
      f.tick(50)
      await Promise.resolve()
    }
    assert.equal(g.save.fishCoins, balance + base * (triple ? 3 : 1))
    assert.equal(g.overlay, '')
    assert.ok(owe(g.save, g.port.clock()) >= accrued - base)
    g.destroy()
  }
})

test('verdict / the beveled stamp is solid, projection follows the title and the depth-tested lighting sits behind the cat', async () => {
  const dir = new URL('../assets/models/', import.meta.url)
  const files: Catalog = {}
  for (const file of readdirSync(dir))
    files[file.replace(/\.(?:glb|bin)$/, '')] = fileURLToPath(new URL(file, dir))
  const bank = new AssetBank(files, null, async (_, p) => new Uint8Array(readFileSync(p)).buffer)
  const { game: g } = fixture()
  try {
    for (const [quality, maxTris, maxCalls] of [
      ['low', 25000, 20],
      ['med', 40000, 28],
      ['high', 60000, 35],
    ] as const) {
      await bank.ensure('home', quality)
      for (const page of ['won', 'lost'] as const)
        for (const wide of [false, true]) {
          const k = new Kit(wide ? 2018 : 720, 1280, wide ? 1.55 : 1, quality, bank)
          g.age = 0
          g.page = page
          g.options.reduce = false
          g.quality = quality
          g.stamp.reset(1)
          const world = lobby(k, g)
          try {
            world.sync(0, 0)
            const veil = k.group.getObjectByName('Verdict vignette') as T.Mesh<
              T.BufferGeometry,
              T.ShaderMaterial
            >
            const mark = k.group.getObjectByName('Verdict cross') as T.Mesh | undefined
            assert.ok(veil && veil.position.z < 0 && veil.material.depthTest && !veil.material.depthWrite)
            assert.equal(veil.material.uniforms.win.value, page === 'won' ? 1 : 0)
            assert.equal(!!mark, page === 'lost')
            if (mark) {
              mark.geometry.computeBoundingBox()
              const box = mark.geometry.boundingBox!
              assert.ok(box.max.z - box.min.z >= 30)
              const initial = mark.position.y
              g.age = 0.2
              world.sync(0.2, 0.03)
              assert.ok(mark.position.y < initial)
              const anchor = k.project(mark.position)
              assert.ok(Math.abs(360 + (anchor.x - 360) * k.stretch - stampMotion(0.2, false).x) < 0.01)
            }
            g.options.reduce = true
            g.age = 0.55
            world.sync(0.55, 0.03)
            const resting = mark?.position.toArray()
            g.age = 2
            world.sync(2, 0.03)
            assert.equal(veil.material.uniforms.tick.value, 0)
            assert.deepEqual(mark?.position.toArray(), resting)
            let tris = 0,
              calls = 0
            k.group.traverseVisible((obj) => {
              if (!(obj instanceof T.Mesh)) return
              const count = obj instanceof T.InstancedMesh ? obj.count : 1
              if (!count) return
              tris += (count * (obj.geometry.index?.count ?? obj.geometry.getAttribute('position').count)) / 3
              calls += Array.isArray(obj.material) ? obj.geometry.groups.length : 1
            })
            assert.ok(tris <= maxTris && calls <= maxCalls, [page, quality, wide, tris, calls].join('/'))
          } finally {
            world.dispose?.()
            k.dispose()
          }
        }
    }
  } finally {
    bank.dispose()
    g.destroy()
  }
})
