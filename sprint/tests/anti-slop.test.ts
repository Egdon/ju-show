import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { modes, powers } from '../src/core/types'
import { dict } from '../src/core/copy'
import { mockCtx, makeLevel } from '../src/core/config'
import { SPRING_PRESETS, SecondOrderDynamics, SecondOrderVec3 } from '../src/core/spring'
import { ZeroConfirmInputBus, JuiceController, levels, powerPulse } from '../src/core/juice'
import { create as runner } from '../src/modes/gate'
import { create as cottage } from '../src/modes/screw'
import { RewardGateV2 } from '../src/core/ad-manager'
import { runLevels } from '../tools/levels'
import { fixture } from './fixture'
import { startHUD, finishHUD, text as paintText, viralText } from '../src/paint'
import type { Canvas } from '../src/core/types'
const text = (file: string) => readFileSync(file, 'utf8')
const src = new Map(
  readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => [f, text(join('src', f))]),
)
const blacklist = dict.bannedAiPatterns.map((s) => new RegExp(s, 'u'))
const length = (s: string) => s.match(/[\u3400-\u9fff]/g)?.length ?? 0
const sources = (id: string) =>
  [...src]
    .filter(([k]) => k.startsWith('modes/' + id + '/'))
    .map(([k, v]) => v)
    .join('\n')
test('T1 / listed instruction and cringe patterns never enter a runtime module', () => {
  assert.equal(blacklist.length, 85)
  for (const cringe of [
    '三年之期已到',
    '不装了',
    '全款拿下',
    '全款升级',
    '脸疼不',
    '血压上来了',
    '大哥来送头',
    '真没用力',
    '降维打击',
    '朕的鱼雷雨',
    '玩脱了',
    '赢麻了',
    '真要寄了',
    '别笑，你试你也卡这',
    '大橘要变强',
  ])
    assert.ok(dict.bannedAiPatterns.includes(cringe), 'Missing banned pattern: ' + cringe)
  for (const [p, data] of src) for (const r of blacklist) assert.doesNotMatch(data, r, p + ' ' + r)
  assert.match(src.get('controls.ts')!, /ui_logo_title/)
  assert.match(src.get('view.ts')!, /option:theme|['"]theme['"]/)
})
test('T2 / no long Chinese copy in HUD and mode code', () => {
  for (const [path, code] of src)
    if (
      path.startsWith('modes/') ||
      [
        'controls.ts',
        'view.ts',
        'power-panel.ts',
        'city-ui.ts',
        'primitives.ts',
        'result.ts',
        'game.ts',
      ].includes(path)
    )
      assert.doesNotMatch(code, /[\u3400-\u9fff]{7,}/, path)
})
test('T3 / short and clean localized copy, power slots, literal HUD budget for all six', async () => {
  const { bannedAiPatterns, meta, ...used } = dict
  const serialized = JSON.stringify(used)
  for (const r of blacklist) {
    const at = serialized.search(r)
    assert.equal(at, -1, r.source + ' near ' + serialized.slice(Math.max(0, at - 24), at + 24))
  }
  assert.deepEqual(Object.keys(used.modes).sort(), [...modes].sort())
  const f = fixture()
  await f.game.boot()
  for (const id of modes) {
    const set = used.modes[id]
    assert.deepEqual(Object.keys(set.powerUps).sort(), [...powers].sort())
    for (const k of powers) assert.ok(length(set.powerUps[k].shortName) <= 4)
    for (const label of set.enterTaunts) assert.ok(length(label) <= 6)
    await f.game.begin(makeLevel(id, 1))
    for (const power of powers) f.save.powerUps[power] = 0
    f.game.fx.reset()
    f.game.fx.pop(280, 410, '第一条飘字')
    f.game.fx.pop(430, 640, '第二条飘字')
    f.draw()
    assert.equal(f.game.hudCount, 10, id + ' must render both captions in full')
    assert.equal(f.game.hotspots.filter((h) => h.id.startsWith('power:') && h.offer === 'video').length, 3)
    const c = f.canvas.getContext('2d') as unknown as Canvas
    startHUD()
    try {
      paintText(c, '第一条飘字', 50, 50, 20)
      viralText(c, '第二条飘字', 50, 100, 20)
      assert.throws(() => paintText(c, '溢', 50, 150, 20), /Han overflow/)
    } finally {
      finishHUD()
    }
    assert.throws(() => f.game.fx.pop(360, 330, '这条飘字确实超过十个汉字'), /Han overflow/)
    for (let i = 0; i < 7; i++) {
      f.tick(9, true)
      if (f.game.page !== 'play') break
      f.draw()
      assert.ok(f.game.hudCount <= 10, id)
    }
  }
  f.game.destroy()
})
test('T4 / second order dynamics are instantiated and used by the shell and every live mode', () => {
  for (const code of [src.get('view.ts')!, ...modes.map(sources)]) {
    assert.match(code, /import.+spring['"]/)
    assert.match(code, /new (?:Spring|SecondOrderDynamics)/)
    assert.match(code, /\.(?:step|update)\(/)
  }
  assert.equal(Object.keys(SPRING_PRESETS).length, 12)
})
test('T5 / spring stability including a 250 millisecond spike at 15, 30, 60 and 120 Hz', () => {
  for (const [name, p] of Object.entries(SPRING_PRESETS))
    for (const fps of [15, 30, 60, 120]) {
      const a = new SecondOrderDynamics(p, 0),
        b = new SecondOrderVec3(p, 0, 0, 0)
      let peak = 0
      for (let i = 0; i < 2.5 * fps; i++) {
        const dt = i === Math.floor(0.36 * fps) ? 0.25 : 1 / fps
        const v = a.update(dt, 1),
          q = b.update(dt, 1, -1, 2)
        assert.ok(Number.isFinite(v) && q.every(Number.isFinite), name)
        peak = Math.max(peak, Math.abs(v))
        assert.equal(v, q[0])
      }
      assert.ok(peak < 3.5 && Math.abs(a.y - 1) < 0.01, name + ' ' + fps + ' ' + a.y)
    }
})
test('T6 / tier one never stalls; charged impacts and climaxes scale; motion reduction suppresses shake and stops', () => {
  const service = (reduce = false) =>
    new JuiceController({
      sound() {},
      buzz() {},
      danger() {},
      silent: () => false,
      reduce: () => reduce,
      quality: () => 'high',
    })
  for (const mode of modes) assert.match(sources(mode), /\.hit\(/, mode)
  const a = service(),
    b = service(),
    c = service(),
    d = service(true)
  a.hit(100, 90, 1)
  b.hit(100, 90, 2)
  c.hit(100, 90, 3)
  d.hit(100, 90, 3)
  assert.equal(a.stop, 0)
  assert.equal(d.stop, 0)
  assert.ok(b.stop >= 0.025 && c.stop > b.stop && c.stop <= 0.08)
  assert.equal(c.stop, levels[3].stop)
  assert.ok(a.pending < b.pending && b.pending < c.pending && d.pending < c.pending)
  c.tick(0.016)
  d.tick(0.016)
  assert.ok(Math.hypot(...c.offset) > 0)
  assert.equal(Math.hypot(...d.offset), 0)
  for (let i = 0; i < 80; i++) c.tick(0.033)
  assert.equal(c.pending, 0)
  assert.equal(c.stop, 0)
  const advice = { slot: 'magnet' as const, badge: dict.powerUpBadges.readyHint }
  for (const pct of [0.09, 0.72, 0.85, 0.86, 0.99, 0.999]) {
    assert.deepEqual(
      powers.filter((slot) => powerPulse(pct, advice, slot, true)),
      ['magnet'],
    )
    assert.equal(powerPulse(pct, advice, 'magnet', false), false)
    assert.equal(powerPulse(pct, null, 'break', true), false)
  }
  assert.equal(powerPulse(1, advice, 'magnet', true), false)
})
test('T7 / four screws launch inside 0.2s, runner fires during the first finger move and input waits at most 120ms', () => {
  const s = cottage(mockCtx('screw', 1)),
    heads = s.targets().slice(0, 4)
  assert.equal(heads.length, 4)
  for (const [i, p] of heads.entries()) {
    s.down(p)
    assert.equal(s.m.pressed?.id, p.id)
    assert.equal(s.state.removed, i)
    s.update(1 / 60)
    s.up(p)
    assert.equal(s.state.removed, i + 1)
    for (let f = 0; f < 2; f++) s.update(1 / 60)
  }
  assert.ok(Math.abs(s.m.clock - 0.2) < 1e-9)
  assert.equal(s.m.flights.length, 4)
  const g = runner(mockCtx('gate', 1))
  g.down({ x: 302, y: 709 })
  g.move({ x: 360, y: 787 })
  for (let i = 0; i < 6; i++) g.update(1 / 60)
  assert.ok(g.totalShot > 0 && g.x > 0 && g.x < 1)
  let called = 0
  const down = () => called++,
    b = new ZeroConfirmInputBus()
  b.down({ x: 2, y: 22 }, 3)
  b.release({ x: 2, y: 22 })
  assert.ok(b.flush(123, down, down))
  assert.equal(called, 2)
  b.down({ x: 2, y: 22 }, 8)
  assert.ok(!b.flush(129, down, down))
  assert.equal(called, 2)
})
test('T8 / shipped assets all reach consumers, with model provenance and runtime glyph coverage', () => {
  for (const stale of ['curtain.jpg', 'fair.jpg', 'stage.jpg']) assert.ok(!existsSync('assets/' + stale))
  const audit = JSON.parse(
    execFileSync(process.execPath, ['--import', 'tsx', 'tools/asset_audit.mjs'], { encoding: 'utf8' }),
  )
  assert.ok(audit.uses.mochi?.length && audit.uses.font?.length)
  for (const platform of ['wx', 'tt', 'web'])
    assert.equal(audit.platforms[platform], Object.keys(audit.uses).length)
  const manifest = JSON.parse(text('assets/models.json'))
  const declared = new Set(manifest.map((row: { name: string }) => row.name))
  for (const [id, witnesses] of Object.entries(audit.uses) as [string, string[]][]) {
    if (witnesses.some((proof) => /^(actor|geometry):/.test(proof)))
      assert.ok(declared.has(id.split('.')[0]), 'Model missing provenance: ' + id)
  }
  for (const row of manifest) {
    const src = readFileSync('../research/redesign/real-assets/3d-models/' + row.name + '.glb')
    assert.equal(createHash('sha256').update(src).digest('hex'), row.originSHA256)
    assert.ok(row.lod > 0 && row.lod <= row.triangles)
    assert.equal(statSync('assets/models/' + row.name + '.glb').size, row.bytes)
    assert.equal(statSync('assets/models/' + row.name + '.lod').size, row.lodBytes)
    assert.ok(audit.uses[row.name]?.length || audit.uses[row.name + '.lod']?.length, row.name)
  }
  assert.match(src.get('world/assets.ts')!, /GLTFLoader/)
  assert.match(src.get('world/assets.ts')!, /MeshMatcapMaterial/)
  assert.match(src.get('power-panel.ts')!, /drawNineSlice\(/)
  assert.doesNotMatch([...src.values()].join(''), /createFestival|np\.sin/)
  execFileSync('python', ['tools/font_check.py'])
})
test('T9 / terminal frame already has equal retry and continue buttons, share fallback never grants', async () => {
  const f = fixture()
  await f.game.boot(makeLevel('gate', 2))
  f.game.down({ x: 360, y: 870 })
  for (let i = 0; i < 1800 && f.game.page === 'play'; i++) f.tick()
  assert.equal(f.game.page, 'lost')
  assert.equal(f.game.age, 0)
  f.draw()
  const a = f.game.hotspots.find((s) => s.id === 'retry')!,
    b = f.game.hotspots.find((s) => s.id === 'revive')!
  assert.ok(a && b)
  assert.equal(a.y, b.y)
  assert.equal(a.w, b.w)
  assert.equal(a.h, b.h)
  let loaded = (v: any) => {},
    close = (v: any) => {},
    config: any
  const api = {
    getSystemInfoSync: () => ({ SDKVersion: '3.10.4' }),
    createRewardedVideoAd: (opts: any) => {
      config = opts
      return {
        onLoad(f: typeof loaded) {
          loaded = f
        },
        onError() {},
        onClose(f: typeof close) {
          close = f
        },
        show() {
          return Promise.resolve()
        },
      }
    },
  }
  const ad = new RewardGateV2(api, 'wx', 'fixture')
  assert.equal(config.disableFallbackSharePage, true)
  loaded({ useFallbackSharePage: true })
  assert.equal(ad.available, false)
  assert.equal(await ad.play('revive'), 'unavailable')
  loaded({})
  const pending = ad.play('revive')
  loaded({ useFallbackSharePage: true })
  close({ isEnded: true })
  assert.notEqual(await pending, 'earned')
  ad.dispose()
  f.game.destroy()
})
test('T10 / all 1,200 free stages have legal solutions and the second has 3–5.5x real workload', () => {
  for (const row of runLevels()) {
    assert.ok(row.ratio >= 3 && row.ratio <= 5.5, row.id + ' ' + row.ratio)
    assert.equal(row.passed, 200)
    assert.ok(row.meanMs < 20, row.id + ' ' + row.meanMs)
  }
})
