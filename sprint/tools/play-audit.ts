// Repeatable QA driven through public inputs, real scenes and production FX.
// Nothing here is imported by the game. No changes to enemy health or timers.
import { strict as assert } from 'node:assert'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { setImmediate as nextTick } from 'node:timers/promises'
import type { InstancedMesh } from 'three'
import { fixture } from '../tests/fixture'
import { campaign, daily, dayKey } from '../src/campaign/director'
import { mockCtx, makeLevel } from '../src/core/config'
import { modes, type ModeId, type Level, type Quality } from '../src/core/types'
import { boosts } from '../src/meta/cat-city'
import { fresh, landmarks } from '../src/core/save'
import { Kit } from '../src/world/kit'
import { AssetBank } from '../src/world/assets'
import { drawSet } from './bench-draw'
import { create as house } from '../src/modes/screw'
import { Rescue } from '../src/modes/rescue'
import { X, Y, pinX, COUNT } from '../src/modes/rescue/grid'
import { type Stampede, solve } from '../src/modes/gate'
import { Tower, flattenDuration } from '../src/modes/tower'
import { powerText, foe } from '../src/modes/tower/levels'

const qualities: Quality[] = ['low', 'med', 'high']
const round = (n: number) => Number(n.toFixed(4))
const dates = Array.from({ length: 366 }, (_, i) => daily(dayKey(Date.UTC(2026, 0, i + 1))))
const main = Array.from({ length: 200 }, (_, i) => campaign(i + 1))
const levels = (mode: ModeId) => [
  ...Array.from({ length: 200 }, (_, i) => makeLevel(mode, i + 1)),
  ...main.filter((l) => l.mode === mode),
  ...dates.filter((l) => l.mode === mode),
]
function checkDrag() {
  const corpus = levels('screw')
  let rotations = 0,
    errors = 0
  const dist = [12.01, 15, 24, 60, 98]
  for (const level of corpus) {
    const g = house({ ...mockCtx('screw', level.index), level })
    for (let i = 0; i < 15; i++) {
      const visible = g.targets().filter((h) => h.cover < 0 && g.m.hit(g.state, h)?.id === h.id)
      if (!visible.length) break
      const p = visible[i % visible.length]
      const sign = p.x > 360 ? -1 : 1
      g.down(p)
      assert.equal(g.m.pressed?.id, p.id)
      g.move({ x: p.x + dist[i % dist.length] * sign, y: p.y })
      if (i % 2 === 0) g.move(p)
      g.up(p)
      if (g.state.removed || g.save().actions.length) errors++
      rotations++
      g.update(1 / 60)
    }
  }
  assert.ok(rotations >= corpus.length * 10)
  assert.equal(errors, 0)
  return {
    layouts: corpus.length,
    distances: dist,
    rotations,
    errors,
    first: house(mockCtx('screw', 1)).g.pins.length,
    stage8: house({ ...mockCtx('screw', 1), level: campaign(8) }).g.pins.length,
  }
}
function checkEscape() {
  const corpus = levels('rescue')
  const summary = qualities.map((quality) => {
    let min = Infinity,
      max = 0,
      cleared = 0,
      farMin = 1,
      alarms = 0
    const first: { level: number; duration: number; unlock: number; solve: number; pressure: number }[] = []
    for (const level of corpus) {
      const g = new Rescue({ ...mockCtx('rescue', level.index), level, quality })
      let tapAt = 0,
        release = -1,
        pressure = 0
      for (let t = 0; t < 38 * 30 && g.active; t++) {
        if (t >= tapAt && g.hint >= 0) {
          const n = g.hint
          const p =
            n >= COUNT
              ? { x: g.left(pinX), y: g.pinHeight(n - COUNT) }
              : { x: g.left(X(n)), y: Y(n) + g.fall[n] }
          g.down(p)
          g.up(p)
          tapAt = t + (n >= COUNT ? 17 : 26)
          if (!g.pins && release < 0) {
            release = g.time
            const far = g.cells.filter((v, index) => !v && g.left(X(index)) < 360).length
            farMin = Math.min(farMin, far / 18)
          }
        }
        g.update(1 / 30)
        if (g.urgency > 0 && !pressure) pressure = g.time
      }
      assert.equal(g.phase, 'escape', quality + ' ' + level.index)
      assert.ok(g.time >= 15 && release > 0)
      if (pressure) alarms++
      if (first.length < 2)
        first.push({
          level: level.index,
          duration: g.duration,
          unlock: round(release),
          solve: round(g.time),
          pressure: round(pressure),
        })
      max = Math.max(max, g.time)
      min = Math.min(min, g.time)
      cleared++
    }
    assert.ok(farMin >= 0.6 && alarms > 0)
    return {
      quality,
      cleared,
      alarms,
      first,
      earliest: round(min),
      latest: round(max),
      leftFraction: round(farMin),
    }
  })
  return { layouts: corpus.length, tilesEvery: 26, pinsEvery: 17, hz: 30, summary }
}
function checkRunner() {
  const story = Array.from({ length: 1000 }, (_, i) => campaign(i + 1)).filter((l) => l.mode === 'gate')
  return [30, 60, 120].map((hz) => {
    let min = Infinity,
      max = 0,
      cleared = 0,
      uncapped = 0
    for (const level of [...story, ...levels('gate').slice(0, 200)]) {
      const run = solve(level, hz)
      assert.equal(run.status, 'won')
      assert.ok(run.hp === 0 && run.mult === 10 && run.cores.every((v) => v === 0))
      min = Math.min(min, run.elapsed)
      max = Math.max(max, run.elapsed)
      if (!run.lost) uncapped++
      cleared++
    }
    assert.ok(min >= 25 && max <= 45)
    return { hz, cleared, withoutLoss: uncapped, minSeconds: round(min), maxSeconds: round(max) }
  })
}
async function runnerFX() {
  const paths = Object.fromEntries(
    readdirSync('assets/models').map((x) => [x.replace(/\.(glb|bin)$/, ''), 'assets/models/' + x]),
  )
  const bank = new AssetBank(paths, null, async (_, path) => new Uint8Array(readFileSync(path)).buffer)
  const summary = []
  for (const q of qualities) {
    await bank.ensure('gate', q)
    const f = fixture()
    f.game.quality = q
    await f.game.boot(campaign(1))
    const g = f.game.mode as Stampede
    const kit = new Kit(720, 1280, 1, q, bank)
    const board = g.mount(kit)
    const mesh = (name: string) => kit.group.getObjectByName('gate:' + name) as InstancedMesh | undefined
    const count = (name: string) => mesh(name)?.count ?? 0
    const peak = {
      cats: 0,
      helmets: 0,
      beamGroups: 0,
      lightStreaks: 0,
      shards: 0,
      koi: 0,
      extraFov: 0,
      triangles: 0,
      calls: 0,
    }
    let used = false,
      preview = false,
      counters = 0,
      escaped = 0,
      charged = 0,
      heldAt = 0,
      freeze = 0
    const stopDurations = new Set<number>()
    for (let frame = 0; frame < 1410 && f.game.page === 'play'; frame++) {
      if (!used && g.casts > 0 && g.charge === 1 && g.clock - g.lastCounter > 0.035) {
        const stock = f.save.powerUps.smash
        f.tap('power:smash')
        assert.ok(f.save.powerUps.smash === stock && Number(g.charge) === 0 && !f.game.adActive)
        used = true
      }
      f.tick(1, true)
      if (f.game.page !== 'play') break
      board.sync(f.game.age, f.game.frameDelta)
      kit.tick(f.game.frameDelta)
      const visible = drawSet(kit)
      peak.triangles = Math.max(peak.triangles, visible.tris)
      peak.calls = Math.max(peak.calls, visible.calls)
      const formations = 1 + count('gold squad') + count('front kittens')
      assert.equal(formations, Math.min(24, g.cats))
      peak.cats = Math.max(peak.cats, formations)
      peak.helmets = Math.max(peak.helmets, count('gold guard'))
      peak.koi = Math.max(peak.koi, count('festival-koi'))
      peak.shards = Math.max(peak.shards, count('cut crystal'))
      peak.lightStreaks = Math.max(peak.lightStreaks, count('royal crossfire'))
      peak.beamGroups = Math.max(
        peak.beamGroups,
        kit.group.getObjectsByProperty('name', 'gate:royal crossfire').length,
      )
      if (g.preview === 36) preview = true
      if (g.charge === 1) charged++
      if (g.lastCounter === g.clock) counters++
      if (g.slow > 0) escaped++
      if (f.game.fx.stop > 0) stopDurations.add(round(f.game.fx.stop * 1000))
      if (g.lastCore === g.clock && f.game.fx.stop > 0) {
        heldAt = kit.camera.fov
        freeze = Math.max(freeze, f.game.fx.stop)
      } else if (heldAt && g.clock - g.lastCore < 0.101)
        peak.extraFov = Math.max(peak.extraFov, kit.camera.fov - heldAt)
    }
    peak.extraFov = round(peak.extraFov)
    assert.equal(f.game.page, 'won')
    assert.ok(
      peak.cats === 24 && peak.helmets > 0 && peak.beamGroups === 1 && peak.shards >= 10 && peak.koi === 7,
    )
    assert.ok(used && charged && preview && counters && escaped && freeze === 0.055)
    assert.ok(peak.extraFov > 5.8 && peak.extraFov < 6.2)
    const limits = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }[q]
    assert.ok(peak.triangles <= limits[0] && peak.calls <= limits[1])
    summary.push({
      q,
      peak,
      stopSamplesMs: [...stopDurations],
      time: round(f.game.gameTime),
      gatesPreview36: preview,
      freeCast: used,
      dodgeFrames: escaped,
      coreHold: freeze,
    })
    board.dispose?.()
    kit.dispose()
    f.game.destroy()
  }
  bank.dispose()
  return summary
}
async function economy() {
  const f = fixture()
  const g = f.game
  const initial = { ...f.save.powerUps }
  f.save.city.lastCollectAt = f.base - 13 * 3600000
  await g.boot()
  assert.equal(g.overlay, 'offline')
  const quote = g.offlineQuote
  f.tap('collect:triple')
  f.tick(46)
  await nextTick()
  const paid = g.save.fishCoins
  assert.equal(paid, 3 * quote)
  assert.ok(quote > 0)
  await g.begin(makeLevel('gate', 2))
  g.down({ x: 360, y: 750 })
  for (let j = 0; j < 1200 && g.page === 'play'; j++) f.tick()
  assert.equal(g.page, 'lost')
  assert.equal(g.age, 0)
  f.draw()
  const actions = g.hotspots.filter((b) => b.id === 'revive' || b.id === 'retry')
  assert.equal(actions.length, 2)
  assert.ok(actions.every((b) => b.w === 292 && b.h === 99 && b.y === actions[0].y))
  const loss = g.mode!.nearMissMeta()
  f.tap('retry')
  await g.opened
  assert.equal(g.page, 'play')
  const stock = g.save.powerUps
  const slots = []
  for (const id of modes) {
    await g.begin(makeLevel(id, 1))
    stock.break = stock.magnet = stock.smash = 0
    g.fx.reset()
    g.fx.pop(250, 415, '一二三四五')
    g.fx.pop(343, 521, '六七八九十')
    f.draw()
    const names = g.hotspots.filter((h) => h.id.startsWith('power:') && h.offer === 'video').map((h) => h.id)
    assert.equal(g.hudCount, 10)
    assert.equal(names.length, 3)
    slots.push({ id, count: g.hudCount, names })
  }
  const s = fresh(f.base),
    start = boosts(s)
  for (const label of landmarks) s.city.levels[label] = 10
  const end = boosts(s)
  f.game.destroy()
  const bank = []
  for (const wave of [1, 2, 3]) {
    const next = fixture(),
      game = next.game
    await game.boot(makeLevel('gate', 1))
    for (let w = 1; w <= wave; w++) {
      for (let i = 0; i < 1500 && !game.mode?.draft; i++) next.tick(1, true)
      assert.equal(game.mode?.wave, w)
      assert.equal(game.mode?.draft?.cards.length, 3)
      if (w === wave) next.tap('draft:bank')
      else next.tap('draft:0')
    }
    assert.equal(game.page, 'won')
    assert.equal(game.award.crowns, 1)
    bank.push({ wave, ...game.award })
    game.destroy()
  }
  assert.ok(bank[2].fish > bank[1].fish && bank[1].fish > bank[0].fish)
  return { initial, quote, paid, actions, loss, slots, start, end, bank }
}

async function mainAudit() {
  const tower = new Tower(mockCtx('tower', 2)),
    high = new Tower(mockCtx('tower', 200))
  const result = {
    screw: checkDrag(),
    escape: checkEscape(),
    runner: checkRunner(),
    graphics: await runnerFX(),
    economy: await economy(),
    tower: {
      right: tower.map.rooms.filter((r) => r.lane === 1 && foe(r) && r.type !== 'boss').map((r) => r.value),
      high: powerText(high.score),
      boss: powerText(high.map.rooms[high.map.boss].value),
      flattenDuration,
    },
  }
  writeFileSync('qa/play-2.2.json', JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify(result))
}
mainAudit().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
