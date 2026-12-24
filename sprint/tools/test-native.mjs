import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { resources } from './catalog.mjs'
import { launch, platforms, tickMicro } from './device.mjs'
const shipped = await resources('wx')
const glbs = shipped.filter((i) => i.ext === '.glb')
const list = ['gate', 'screw', 'harvest', 'bus', 'rescue', 'tower']
const title = ['百猫狂飙', '3D拆猫屋', '猫王大丰收', '疯狂大堵车', '密室救猫', '战力吞噬塔']
const json = (p) => JSON.parse(readFileSync(p, 'utf8'))
for (const [channel, host] of platforms) {
  const dir = 'dist/' + channel
  test(host + ' / package budgets, legal headers, assets, correct manifest case', () => {
    const rules = json(join(dir, 'game.json')),
      pins = rules[host === 'wx' ? 'subpackages' : 'subPackages']
    assert.equal(rules.deviceOrientation, 'portrait')
    assert.deepEqual(
      pins.map((i) => i.name),
      list.slice(1).map((id) => 'pkg-' + id),
    )
    const index = json('dist/budget.json')[host]
    const sizes = { main: 0 }
    let total = 0
    const files = readdirSync(dir, { recursive: true })
    for (const path of files) {
      const st = statSync(join(dir, path))
      if (st.isDirectory()) continue
      const id = path.startsWith('subpackages') ? path.split('/')[1] : 'main'
      sizes[id] = (sizes[id] || 0) + st.size
      total += st.size
    }
    assert.equal(total, index.total)
    assert.ok(total <= 12000000 && index.main.bytes <= 3800000)
    assert.ok(4000000 - index.main.bytes >= 200000, 'main package must keep >= 200 KB headroom under WeChat 4MB limit')
    assert.ok(index.main.sound < 450000)
    assert.deepEqual(
      files
        .filter((f) => f.endsWith('.glb'))
        .map((f) => f.split('/').pop())
        .sort(),
      glbs.map((g) => g.file).sort(),
    )
    assert.equal(files.filter((f) => f.endsWith('.mp3')).length, 33)
    assert.equal(files.filter((f) => f.endsWith('.ttf')).length, 1)
    assert.ok(!files.some((f) => /\.woff2|curtain\.jpg|stage\.jpg|fair\.jpg/.test(f)))
    const main = readFileSync(join(dir, 'game.js'), 'utf8')
    assert.doesNotMatch(main, /bannedAiPatterns|短剧暴富霸总|banned_ai_patterns/)
    for (const path of [
      'enemy_rat_minion_rigged.glb',
      'enemy_rat_minion_rigged.detail.bin',
      'prop_axe_golden.lod',
    ])
      assert.ok(files.includes('subpackages/harvest/assets/models/' + path))
    assert.ok(files.includes('assets/models/enemy_rat_minion_rigged.lod'))
    for (const f of ['vfx_flame_furnace.png', 'vfx_slash_whirl_wide.png', 'vfx_slash_arc_thin.png'])
      assert.ok(files.some((path) => path.startsWith('subpackages/') && path.endsWith('/' + f)))
    for (const fragment of ['__CAT_CORE__', 'SIL OPEN FONT LICENSE', 'meshoptimizer', 'THREE'])
      assert.ok(main.includes(fragment), fragment)
    for (const id of list) {
      const key = id === 'gate' ? 'main' : id
      assert.equal(index[key].bytes, sizes[key], id)
      assert.ok(sizes[key] < (key === 'main' ? 3800000 : 3000000))
    }
    for (const row of pins) {
      const file = join(dir, row.root, 'game.js')
      assert.ok(existsSync(file))
      assert.ok(statSync(file).size <= 120000)
      const src = readFileSync(file, 'utf8')
      assert.match(src, /__CAT_CORE__/)
      assert.doesNotMatch(src, /three\.module|WebGLRenderer/)
      assert.equal((src.match(/registerModeFactory/g) || []).length, 1)
    }
  })
  test(
    host + ' / Canvas fallback, all six live modes and shared settings, no automatic media playback',
    async () => {
      const a = await launch(channel, host)
      assert.equal(a.played.length, 0)
      assert.ok(a.words.includes('开始第1关'))
      assert.equal(a.blits(), 0)
      assert.ok(a.files.has('assets/posters/poster_home.jpg'))
      assert.ok(![...a.files].some((f) => f.startsWith('subpackages/')))
      assert.ok(![...a.files].some((f) => /char_kenney|09_toon|ui_medal|icon_trophy/.test(f)))
      assert.ok(a.loadedFont.endsWith('.ttf'))
      for (let i = 0; i < list.length; i++) {
        a.tap(145, 1064)
        a.tick()
        for (const str of title) assert.ok(a.words.includes(str), str)
        a.tap(216 + (i % 2) * 287, 352 + 302 * Math.floor(i / 2))
        await a.settle()
        a.tick(2)
        assert.ok(a.words.includes('1'), a.words.join(' '))
        assert.equal(a.state().v, 2)
        a.tap(57, 52)
        a.tick()
        assert.ok(a.words.includes('继续玩'), a.words.join(' '))
        a.tap(360, 793)
        await a.settle()
        a.tick()
        assert.ok(a.words.includes('开始第1关'))
      }
      assert.deepEqual(
        a.queries,
        list.slice(1).map((id) => 'pkg-' + id),
      )
      assert.ok(a.played.some((id) => id.endsWith('.mp3')))
      assert.equal(a.logs.length, 1)
      assert.match(a.logs[0], /GL init/)
    },
  )
  test(host + ' / launch query, settings migration, multitouch power and pause checkpoint', async () => {
    const raw = JSON.stringify({
      v: 1,
      clears: ['water-0', 'tower-1'],
      options: { sound: false, vibrate: true, music: false },
      runs: 13,
    })
    const store = new Map([['ju-rescue-v1', raw]])
    const a = await launch(channel, host, 'fallback', { mode: 'split', track: '1' }, 3, { storage: store })
    assert.equal(a.state().options.music, false)
    assert.equal(a.state().runs, 13)
    assert.equal(a.state().endlessLevel.rescue, 2)
    assert.equal(a.state().endlessLevel.tower, 3)
    a.touch('Start', 360, 812, 1)
    a.touch('Move', 481, 812, 1)
    a.touch('Start', 225, 1163, 2)
    a.touch('End', 225, 1163, 2)
    a.tick(9)
    a.emit('TouchCancel', { changedTouches: [{ identifier: 7 }] })
    a.emit('Hide', {})
    const s = a.state()
    assert.equal(s.checkpoint.level.mode, 'gate')
    assert.deepEqual(s.powerUps, { break: 1, magnet: 0, smash: 1 })
    assert.ok(s.checkpoint.state.state.cats >= 32)
    assert.ok(s.checkpoint.state.state.target > 0)
    assert.equal(store.get('ju-rescue-v1'), raw)
    a.emit('Show', {})
    a.tick()
    assert.ok(a.words.includes('继续玩'))
    assert.equal(a.played.length, 0)
    const reload = await launch(channel, host, 'fallback', {}, 3, { storage: store })
    assert.ok(reload.words.some((w) => w.startsWith('继续上局')))
    reload.tap(360, 888)
    await reload.settle()
    reload.tick()
    assert.ok(reload.words.includes('继续玩'))
    reload.tap(360, 498)
    reload.tick(3)
    reload.emit('Hide', {})
    assert.ok(reload.state().checkpoint.elapsed > s.checkpoint.elapsed)
  })
  test(host + ' / invalid shared state never unlocks a level or grants inventory', async () => {
    const a = await launch(channel, host, 'fallback', {
      mode: 'tower',
      stage: '199',
      seed: '0',
      coins: 123456,
      power: 'break',
    })
    assert.equal(a.state().fishCoins, 0)
    assert.equal(a.state().campaignStage, 1)
    assert.deepEqual(a.queries, [])
    assert.ok(a.words.includes('开始第1关'))
    const callback = [...a.events.ShareAppMessage][0]
    assert.ok(callback().title.includes('闪开'))
  })
  test(host + ' / unavailable split pack can be retried or left, no save or reward lost', async () => {
    const settings = { fail: 'pkg-bus' }
    const a = await launch(channel, host, 'fallback', { mode: 'bus', level: '2' }, 3, settings)
    assert.ok(a.words.includes('再试一次'))
    settings.fail = null
    a.tap(360, 596)
    await a.settle()
    a.tick()
    assert.ok(a.words.includes('2'))
    assert.deepEqual(a.queries, ['pkg-bus', 'pkg-bus'])
    assert.equal(a.state().fishCoins, 0)
  })
  test(host + ' / primary route preloads the next mode once and emits only approved event data', async () => {
    const a = await launch(channel, host, 'fallback')
    a.tap(360, 888)
    await a.settle()
    a.tick(2)
    a.touch('Start', 354, 782)
    a.tick(30, 91)
    await a.settle()
    assert.deepEqual(a.queries, ['pkg-screw'])
    a.tick(12, 75)
    assert.equal(a.signals.filter((e) => e.name === 'stage_start').length, 1)
    assert.ok(a.signals.find((s) => s.name === 'subpkg_load' && s.data.preload))
    assert.ok(a.signals.every((s) => !JSON.stringify(s).includes('openid')))
  })
}
test('Standalone H5 distribution embeds all inputs and only local assets', () => {
  const app = readFileSync('dist/index.html', 'utf8')
  assert.ok(app.includes('data:font/woff2;base64,'))
  assert.equal((app.match(/data:audio\/mpeg;base64,/g) || []).length, 33)
  assert.equal((app.match(/data:model\/gltf-binary;base64,/g) || []).length, glbs.length)
  assert.doesNotMatch(app, /<script[^>]+src=/i)
  assert.doesNotMatch(app, /__BUNDLE__|__ICON__|__ASSETS__/)
  const inventory = new Map(
    [...app.matchAll(/data-asset="([^"]+)">([^<]+)<\/script>/g)].map((m) => [m[1], m[2]]),
  )
  assert.equal(inventory.size, shipped.length)
  for (const item of shipped) {
    assert.ok(inventory.has(item.id))
    if (item.dir !== 'fonts')
      assert.ok(Buffer.from(inventory.get(item.id).split(',')[1], 'base64').equals(item.data), item.id)
  }
})

for (const [channel, host] of platforms) {
  test(host + ' / only a first-finger confirmed tap can start an empty-slot video', async () => {
    const a = await launch(channel, host, 'fallback', { mode: 'gate', level: 1 })
    a.tap(225, 1165)
    a.tick()
    assert.equal(a.state().powerUps.magnet, 0)
    a.touch('Start', 316, 752, 11)
    a.touch('Start', 225, 1165, 12)
    a.touch('End', 225, 1165, 12)
    a.tick()
    assert.ok(!a.words.includes('模拟视频'))
    assert.equal(a.state().adStats.rewardToday, 0)
    a.touch('End', 316, 752, 11)
    a.tick(65)
    assert.equal(a.state().adStats.rewardToday, 0)
    assert.ok(a.words.some((w) => w.includes('看视频')))
  })
}
