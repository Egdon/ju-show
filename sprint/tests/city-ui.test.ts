import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { fixture } from './fixture'
import { Interface } from '../src/controls'
import { city, signinPage } from '../src/city-ui'
import { dict, number } from '../src/core/copy'
import { landmarks } from '../src/core/save'
import { benefitValues, cost, income, unlockAt } from '../src/meta/cat-city'
import { canWear, nextGift } from '../src/meta/signin-skins'
import { images, type Ctx } from '../src/paint'

const day = 86400000
const gifts = dict.lobby.signIn7Days,
  wardrobe = gifts.preview,
  compare = dict.catCity.compare

async function setup() {
  const f = fixture(),
    g = f.game
  await g.boot()
  const ctx = createCanvas(720, 1280).getContext('2d') as unknown as Ctx
  const labels: { s: string; x: number; y: number }[] = []
  const draw = ctx.fillText.bind(ctx)
  ctx.fillText = (s, x, y) => {
    const p = ctx.getTransform()
    labels.push({ s: String(s), x: p.e + p.a * x + p.c * y, y: p.f + p.b * x + p.d * y })
    draw(s, x, y)
  }
  const screen = (page: 'city' | 'signin', webgl = true) => {
    labels.length = 0
    g.hotspots.length = 0
    ctx.clearRect(0, 0, 720, 1280)
    const u = new Interface(ctx, g)
    if (page === 'city') city(u, webgl)
    else signinPage(u, webgl)
    return { copy: labels.map((o) => o.s), ids: g.hotspots.map((h) => h.id) }
  }
  return { ...f, screen, ctx, labels }
}

test('city • all six panels agree with combat and economy at every adjacent level', async () => {
  const { game: g, save: s, labels, screen } = await setup()
  g.activate('city')
  s.fishCoins = 500000
  s.campaignClearedMax = 50
  for (const [i, id] of landmarks.entries()) {
    g.activate('select:' + i)
    for (let level = 0; level <= 10; level++) {
      s.city.levels[id] = level
      const before = JSON.stringify(s)
      const { copy, ids } = screen('city')
      assert.equal(JSON.stringify(s), before)
      assert.equal(ids.filter((v) => v.startsWith('select:')).length, 6)
      assert.ok(copy.includes(dict.catCity.landmarks[id].name))
      const nameLabel = labels.find((l) => l.s === dict.catCity.landmarks[id].name && Math.abs(l.y - 881) < 18)!
      const descLabel = labels.find((l) => l.s === dict.catCity.landmarks[id].shortDesc && Math.abs(l.y - 932) < 18)!
      assert.ok(nameLabel && descLabel && Math.abs(nameLabel.x - descLabel.x) < 1)
      assert.ok(copy.includes(number(compare.earnings, income(s))))
      assert.equal(ids.includes('build'), level < 10)
      assert.equal(copy.includes(dict.catCity.maxBadge), level === 10)
      assert.equal(copy.includes(dict.catCity.upgradeBtn), level < 10)
      if (level < 10) assert.ok(copy.includes(String(cost(s, i))))
      for (const [j, t] of dict.catCity.landmarks[id].benefits.entries()) {
        const values = benefitValues(s, id),
          after = benefitValues(s, id, Math.min(10, level + 1))
        const row = labels.filter((l) => Math.abs(l.y - (980 + 56 * j)) < 18).sort((a, b) => a.x - b.x)
        assert.ok(Math.abs(row[0].x - nameLabel.x) < 1, id + ' left baseline aligned')
        const normalized = (v: string) => v.replace(/\s/g, '')
        const actual = normalized(row[0].s + row[1].s)
        assert.equal(actual, normalized(number(t, values[j])), id + ' current ' + level)
        if (level < 10) {
          assert.equal(
            normalized(row[0].s + row.at(-1)!.s),
            normalized(number(t, after[j])),
            id + ' next ' + level,
          )
          assert.equal(
            row.some((x) => x.s === '='),
            values[j] === after[j],
          )
        }
      }
    }
  }
  g.destroy()
})

test('city • locked and max landmarks have no build action, shortfall and successful payment are exact', async () => {
  const { game: g, save: s, screen, tap } = await setup()
  g.activate('city')
  tap('select:5')
  const locked = screen('city')
  assert.ok(!locked.ids.includes('build'))
  assert.ok(locked.copy.includes(number(compare.unlocks, unlockAt[5])))
  s.campaignClearedMax = 20
  const price = cost(s, 5)
  s.fishCoins = price - 1
  assert.ok(screen('city', false).copy.includes(number(compare.need, 1)))
  tap('build')
  assert.equal(s.city.levels.beacon, 0)
  assert.equal(s.fishCoins, price - 1)
  s.fishCoins = price
  tap('build')
  assert.equal(s.city.levels.beacon, 1)
  assert.equal(s.fishCoins, 0)
  s.city.levels.beacon = 10
  assert.ok(!screen('city').ids.includes('build'))
  g.destroy()
})

test('signin • the WebGL mascot is unobstructed and all locked outfits preview without granting anything', async () => {
  const { game: g, save: s, screen, ctx, tap } = await setup()
  tap('signin')
  const { ids } = screen('signin', true)
  const pixels = ctx.getImageData(198, 136, 324, 310).data
  for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 0)
  assert.ok(!ids.includes('go') && !ids.includes('city'))
  assert.equal(ids.filter((x) => x.startsWith('preview:')).length, 5)
  const before = JSON.stringify(s)
  for (const id of [2, 3, 5, 7]) {
    tap('preview:' + id)
    assert.equal(g.previewSkin, id)
    const page = screen('signin')
    assert.ok(page.copy.includes(number(wardrobe.locked, id)))
    assert.ok(page.copy.includes(wardrobe.previewing))
    assert.ok(page.ids.includes('gift'))
    assert.ok(!page.ids.includes('wear:' + id))
    assert.equal(JSON.stringify(s), before)
  }
  tap('back')
  assert.equal(g.previewSkin, undefined)
  assert.equal(g.skin, 0)
  g.destroy()
})

test('signin • gift is independent of preview, one-day trial expires and day two grants permanent wear', async () => {
  const { game: g, save: s, screen, tap, advance, port } = await setup()
  tap('signin')
  tap('preview:7')
  const balance = s.fishCoins
  tap('gift')
  assert.equal(s.fishCoins, balance + 300)
  assert.equal(g.previewSkin, undefined)
  assert.equal(g.skin, 2)
  assert.equal(s.skins.unlocked.includes(2), false)
  assert.ok(!screen('signin').ids.includes('gift'))
  assert.ok(screen('signin').copy.includes(number(wardrobe.trial, '24:00')))
  tap('wear:0')
  tap('preview:2')
  assert.ok(screen('signin').ids.includes('wear:2'))
  tap('wear:2')
  assert.equal(g.skin, 2)
  advance(day - 30000)
  assert.ok(screen('signin').copy.includes(number(wardrobe.trial, '00:01')))
  advance(30000)
  assert.equal(g.skin, 0)
  assert.equal(canWear(s, 2, port.clock()), false)
  tap('preview:2')
  assert.ok(!screen('signin').ids.includes('wear:2'))
  tap('gift')
  assert.equal(s.signIn.dayCount, 2)
  assert.ok(s.skins.unlocked.includes(2))
  assert.ok(screen('signin').copy.includes(wardrobe.owned))
  advance(2 * day)
  assert.equal(g.skin, 2)
  g.destroy()
})

test('signin • days seven and fourteen keep all checks until midnight, then weekly gifts start on slot one', async () => {
  const { game: g, save: s, screen, tap, advance, port } = await setup()
  tap('signin')
  for (let count = 1; count <= 15; count++) {
    if (count > 1) advance(day)
    const offer = nextGift(s, port.clock())
    const before = screen('signin')
    assert.ok(before.copy.includes(count <= 7 ? gifts.title : gifts.weeklyTitle))
    assert.ok(before.copy.includes(number(wardrobe.week, Math.ceil(count / 7))))
    assert.ok(before.ids.includes('gift'))
    if (count > 7) assert.ok(before.copy.includes(offer.label))
    tap('gift')
    const after = screen('signin')
    assert.equal(s.signIn.dayCount, count)
    assert.ok(!after.ids.includes('gift'))
    assert.ok(after.copy.includes(number(wardrobe.week, Math.ceil(count / 7))))
    assert.ok(after.copy.includes(count % 7 === 0 ? wardrobe.nextWeek : wardrobe.comeBack))
    if (count === 7 || count === 14) {
      assert.ok(after.copy.includes(count === 7 ? gifts.days[6].label : gifts.weeklyDays[6].label))
      assert.ok(!after.copy.includes(wardrobe.today))
    }
  }
  assert.deepEqual(s.skins.unlocked, [0, 2, 3, 5, 7])
  g.destroy()
})

test('signin • Canvas-only preview draws the project poster and distinguishes accessories', async () => {
  const { game: g, screen, ctx } = await setup()
  const prev = images.poster_home
  try {
    const jpg = readFileSync(new URL('../assets/posters/poster_home.jpg', import.meta.url))
    const pic = await loadImage(jpg)
    images.poster_home = pic as unknown as typeof images.poster_home
    g.activate('signin')
    screen('signin', false)
    const rect = () => ctx.getImageData(270, 206, 180, 100).data
    const normal = rect()
    assert.ok(normal.some((x, i) => i % 4 === 3 && x > 0))
    g.activate('preview:2')
    screen('signin', false)
    assert.notDeepEqual(rect(), normal)
  } finally {
    if (prev) images.poster_home = prev
    else delete images.poster_home
    g.destroy()
  }
})
