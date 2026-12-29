import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { Arsenal, pairs, upgrades } from '../src/modes/gate/cards'
import { dict } from '../src/core/copy'
import { breakthrough } from '../src/breakthrough'
import { Interface } from '../src/controls'
import { images, type Ctx } from '../src/paint'
import { fixture } from './fixture'
import { makeLevel } from '../src/core/config'
import { REWARD_CAP } from '../src/core/save'

const ids = (deck: Arsenal) => deck.cards.map((c) => c.id)
const clone = (deck: Arsenal) => {
  const d = new Arsenal(0)
  d.restore(JSON.parse(JSON.stringify(deck.save())))
  assert.deepEqual(d.save(), deck.save())
  assert.deepEqual(d.cards, deck.cards)
  assert.deepEqual(d.buff, deck.buff)
  assert.deepEqual(d.links, deck.links)
  return d
}
const empty = { heal: 0, cats: 0, armor: 0, charge: 0 }

test('draft / 24 reachable distinct rewards and their exact payouts for a single free card', () => {
  const copy = dict.breakthrough
  assert.equal(upgrades.length, 24)
  assert.equal(new Set(upgrades.map((e) => JSON.stringify(e))).size, 24)
  assert.equal(new Set(copy.names).size, 24)
  assert.equal(copy.schools.length, 4)
  const seen = new Set<number>()
  for (let seed = 0; seed < 500 && seen.size < 24; seed++) {
    const hand = new Arsenal(seed)
    hand.offer(1, 0.7)
    for (const [i, card] of hand.cards.entries()) {
      if (seen.has(card.id)) continue
      seen.add(card.id)
      assert.ok(copy.names[card.id].trim())
      const deck = clone(hand),
        reward = deck.apply(i, 0.7)
      assert.ok(reward)
      assert.equal(deck.counts[card.school], 1)
      assert.equal(deck.cards.length, 0)
      assert.equal(deck.links.length, 0)
      assert.equal(deck.apply('all', 0.7), undefined)
      deck.offer(1, 0.7)
      assert.equal(deck.cards.length, 0, 'resolved wave reopened')
      const gains = { ...deck.buff, ...reward }
      for (const [key, amount] of Object.entries(gains)) {
        assert.equal(amount, card.effect[key as keyof typeof gains] ?? 0, key + ' for ' + card.id)
      }
    }
  }
  assert.deepEqual(
    [...seen].sort((a, b) => a - b),
    upgrades.map((_, id) => id),
  )
})

test('draft / first lane follows the main build, no repeats or capped stats, repair at low health even after rerolls', () => {
  for (const seed of [0, 91, 339, 0xffff_ffff]) {
    const d = new Arsenal(seed)
    for (let wave = 0; wave < 250; wave++) {
      const hp = [1, 0.479, 0.79, 0.08][wave % 4]
      d.offer(wave, hp)
      const before = d.save()
      d.offer(wave + 1, 1)
      assert.deepEqual(d.save(), before)
      for (let roll = 0; roll <= 2; roll++) {
        const options = ids(d)
        assert.equal(options.length, 3)
        assert.equal(new Set(d.cards.map((c) => c.school)).size, 3)
        assert.equal(d.counts[d.cards[0].school], Math.max(...d.counts))
        if (hp < 0.48) assert.ok(d.cards.some((c) => c.effect.heal))
        if (hp === 1) assert.ok(!d.cards.some((c) => c.effect.heal))
        for (const { id, school, level, effect } of d.cards) {
          assert.equal(Math.floor(id / 6), school)
          assert.equal(level, before.levels[id] + 1)
          assert.ok((effect.columns ?? 0) + d.buff.columns <= 2)
          assert.ok((effect.crit ?? 0) + d.buff.crit <= 0.500001)
          assert.ok((effect.shield ?? 0) + d.buff.shield <= 0.400001)
          assert.ok(!d.save().last.includes(id))
        }
        if (roll === 2) break
        assert.deepEqual(d.apply('reroll', hp), empty)
        assert.deepEqual(d.save().levels, before.levels)
        assert.ok(ids(d).every((id) => !options.includes(id)))
      }
      const old = { ...d.buff }
      const reward = d.apply(wave % 5 === 0 ? 'all' : wave % 3, hp)
      assert.ok(reward)
      assert.ok(JSON.stringify(old) !== JSON.stringify(d.buff) || reward.heal > 0)
    }
    assert.ok(JSON.stringify(d.save()).length < 512)
    clone(d)
  }
})

test('draft / all six pairs pay exactly once, bought-together and sequential school unlocks match', () => {
  assert.equal(pairs.length, 6)
  assert.equal(new Set(pairs.map((p) => [p.a, p.b].sort().join('/'))).size, 6)
  const deck = new Arsenal(71)
  for (let wave = 1; wave <= 24; wave++) {
    deck.offer(wave, 0.3)
    const before = clone(deck),
      chosen = deck.cards
    const expected = { ...empty }
    for (const { effect: e } of chosen)
      for (const field of Object.keys(expected) as (keyof typeof empty)[]) expected[field] += e[field] ?? 0
    assert.deepEqual(deck.apply('all', 0.3), expected)
    assert.deepEqual(before.apply('all', 0.3), expected)
    assert.deepEqual(deck.buff, before.buff)
    if (wave === 1) assert.equal(deck.links.length, 3)
    const got = deck.counts.filter(Boolean).length
    assert.equal(deck.links.length, (got * (got - 1)) / 2)
    for (const field of Object.keys(deck.buff) as (keyof typeof deck.buff)[]) {
      let sum = 0
      deck.save().levels.forEach((n, i) => (sum += n * (upgrades[i][field] ?? 0)))
      for (const p of pairs) if (deck.counts[p.a] && deck.counts[p.b]) sum += p.effect[field] ?? 0
      assert.ok(Math.abs(deck.buff[field] - sum) < 1e-8)
    }
  }
  assert.equal(deck.links.length, 6)
  assert.ok(pairs.every((p) => p.a !== p.b))
  for (let seed = 0; seed < 20; seed++) {
    const d = new Arsenal(seed)
    d.offer(1, 0.9)
    d.apply(1, 0.9)
    d.offer(2, 0.9)
    const preview = d.preview(d.cards[1].school)
    assert.equal(preview.length, 1)
    d.apply(1, 0.9)
    assert.deepEqual(d.links, preview)
  }
})

test('draft / checkpoints retain a pending reroll and reject corrupt inputs or repeated clicks', () => {
  const d = new Arsenal(512)
  d.offer(1, 0.07)
  d.apply(0, 0.07)
  d.offer(2, 0.1)
  d.apply('reroll', 0.1)
  const saved = d.save(),
    other = clone(d)
  assert.deepEqual(d.apply(2, 0.1), other.apply(2, 0.1))
  d.offer(3, 0.55)
  other.offer(3, 0.55)
  assert.deepEqual(ids(d), ids(other))
  const now = d.save()
  for (const choice of [-1, 3, 99, 0.5, NaN, Infinity]) assert.equal(d.apply(choice, 0.5), undefined)
  for (const bad of [
    null,
    {},
    { wave: null },
    { wave: -2 },
    { wave: Infinity },
    { levels: [1] },
    { levels: Array(24).fill(100) },
    { last: [0, 1, 2] },
    { last: [33, 18, 12] },
    { seed: -2 },
    { pending: 'yes' },
    { health: -1 },
    { rolls: 0.1 },
  ]) {
    d.restore(bad && Object.keys(bad).length ? { ...saved, ...bad } : bad)
    assert.deepEqual(d.save(), now)
  }
  const detached = d.save()
  detached.levels.fill(90)
  detached.last.length = 0
  assert.deepEqual(d.save(), now)
})

test('draft / full card targets, free cashout and explicit opt-in video labels on first frame', async () => {
  const { game } = fixture()
  const cv = createCanvas(720, 1280),
    c = cv.getContext('2d') as unknown as Ctx
  const u = new Interface(c, game)
  const d = new Arsenal(292)
  d.offer(1, 0.34)
  const labels: string[] = []
  const draw = c.fillText.bind(c)
  c.fillText = (s, ...args) => {
    labels.push(s)
    draw(s, ...args)
  }
  const previous = images.icon_ad_video
  const video = await loadImage('assets/vfx-ui/icon_ad_video.png')
  images.icon_ad_video = video as unknown as NonNullable<typeof images.icon_ad_video>
  let stamps = 0
  const original = c.drawImage.bind(c)
  c.drawImage = ((im: CanvasImageSource, ...args: number[]) => {
    if (im === images.icon_ad_video) stamps++
    Reflect.apply(original, c, [im, ...args])
  }) as Ctx['drawImage']
  let bankY: number | undefined
  try {
    for (const enabled of [false, true, false]) {
      labels.length = 0
      stamps = 0
      Object.defineProperty(game, 'mayUseAd', { value: enabled, configurable: true })
      breakthrough(u, d, 1)
      const spots = game.hotspots
      assert.deepEqual(
        new Set(spots.map((h) => h.id)),
        new Set([
          'draft:0',
          'draft:1',
          'draft:2',
          'draft:bank',
          ...(enabled ? ['draft:all', 'draft:reroll'] : []),
        ]),
      )
      for (const [i, a] of spots.entries()) {
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 720 && a.y + a.h <= 1280)
        for (const b of spots.slice(i + 1))
          assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)
      }
      const bank = spots.find((h) => h.id === 'draft:bank')!
      bankY ??= bank.y
      assert.equal(bank.y, bankY)
      assert.equal(stamps, enabled ? 2 : 0)
      assert.equal(labels.filter((s) => s === dict.breakthrough.choose).length, 3)
      for (const card of d.cards) assert.ok(labels.includes(dict.breakthrough.names[card.id]))
      assert.ok(labels.includes(dict.breakthrough.bank))
      for (const word of [dict.breakthrough.all, dict.breakthrough.reroll]) {
        assert.ok(word.includes('看视频'))
        assert.equal(labels.includes(word), enabled)
      }
    }
  } finally {
    if (previous) images.icon_ad_video = previous
    else delete images.icon_ad_video
    game.destroy()
  }

  // No inventory left: both free actions must work on real winning waves.
  const f = fixture()
  const run = f.game
  await run.boot(makeLevel('gate', 1))
  run.save.adStats.rewardToday = REWARD_CAP
  for (const wave of [1, 2]) {
    for (let frame = 0; frame < 2400 && run.page === 'play' && !run.mode?.draft; frame++) f.tick(1, true)
    assert.equal(run.mode?.draft?.cards.length, 3)
    assert.equal(run.mode?.wave, wave)
    f.draw()
    assert.equal(run.hudCount, 0)
    assert.deepEqual(
      run.hotspots.map((p) => p.id),
      ['draft:0', 'draft:1', 'draft:2', 'draft:bank'],
    )
    f.tap(wave === 1 ? 'draft:1' : 'draft:bank')
    assert.equal(run.adActive, false)
    assert.equal(run.save.adStats.rewardToday, REWARD_CAP)
  }
  assert.equal(run.page, 'won')
  run.destroy()
})
