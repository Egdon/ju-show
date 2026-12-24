// Measure retained JS state in the actual packaged programs. Does not pretend
// N-API canvas allocations or desktop RSS are a phone process or GPU.
import { getHeapCodeStatistics, getHeapSpaceStatistics } from 'node:v8'
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { launch, platforms, tickMicro } from './device.mjs'
import assert from 'node:assert/strict'
const ids = ['gate', 'screw', 'harvest', 'bus', 'rescue', 'tower']
const report = {}
const selected = process.argv[2]
const rounds = 30
const self = fileURLToPath(import.meta.url)
if (!selected) {
  const control = {}
  // Same six public input sequences in fresh isolates. Always report the
  // default V8 process first. Interpreter-only is a diagnostic control and
  // never changes the result of the stock heap test.
  for (const [tag, extra, target] of [
    ['stock', [], report],
    ['jitless', ['--jitless'], control],
  ]) {
    for (const [, name] of platforms) {
      const child = spawnSync(process.execPath, [...extra, '--expose-gc', self, name], { encoding: 'utf8' })
      if (child.status !== 0) throw Error(child.stderr || String(child.error))
      const result = (target[name] = JSON.parse(child.stdout))
      result.pass =
        result.newLinksAfter12 === 0 &&
        result.coldGrowth < 0.1 &&
        result.growth < 0.1 &&
        result.peak < 60_000_000
      console.log(
        tag,
        name,
        'peak',
        result.peak,
        'turns 5/30/180',
        ...[4, 29, 179].map((i) => result.samples[i].heapUsed),
        '5→30',
        (100 * result.coldGrowth).toFixed(2) + '%',
        '30→180',
        (100 * result.growth).toFixed(2) + '%',
        'new links',
        result.newLinksAfter12,
      )
    }
  }
  writeFileSync('qa/retained.json', JSON.stringify(report, null, 2) + '\n')
  writeFileSync('qa/retained-jitless.json', JSON.stringify(control, null, 2) + '\n')
  for (const r of [...Object.values(report), ...Object.values(control)]) {
    assert.equal(r.turns, 180)
    assert.equal(r.newLinksAfter12, 0, r.platform + ' unexpected shader links')
    assert.ok(r.peak < 60_000_000)
  }
  assert.ok(
    Object.values(report).every((r) => r.pass),
    'Stock V8 retained growth exceeds 10%. See qa/retained.json',
  )
  process.exit(0)
}

if (!global.gc) throw Error('Run node --expose-gc tools/retained.mjs')
for (const [channel, platform] of platforms) {
  if (platform !== selected) continue
  const a = await launch(channel, platform, 'webgl2')
  const samples = []
  for (let i = 0; i < rounds * ids.length; i++) {
    const slot = i % 6
    a.tap(145, 1064)
    a.tick()
    a.tap(216 + 287 * (slot % 2), 352 + 302 * Math.floor(slot / 2))
    await a.settle()
    a.tick(4)
    const calls = a.stats().calls
    assert.ok(calls > 0 && calls <= 20)
    a.tap(57, 52)
    a.tick()
    a.tap(360, 793)
    await a.settle()
    a.tick()
    // Flush queued commands as the display would before releasing its frame.
    a.screen.getContext('2d').getImageData(0, 0, 1, 1)
    assert.deepEqual(a.logs, [])
    a.played.length = 0
    a.signals.length = 0
    a.touched.length = 0
    await tickMicro()
    global.gc()
    await tickMicro()
    global.gc()
    const { heapUsed, external, rss } = process.memoryUsage()
    samples.push({
      turn: i + 1,
      round: Math.floor(i / ids.length) + 1,
      nativeCodeBytes: getHeapCodeStatistics().code_and_metadata_size,
      codeSpaceBytes: getHeapSpaceStatistics().find((x) => x.space_name === 'code_space')?.space_used_size,
      links: a.trace.programs,
      id: ids[slot],
      heapUsed,
      external,
      rss,
      activeCalls: calls,
      home: a.stats(),
    })
  }
  const peak = Math.max(...samples.map((v) => v.heapUsed))
  const coldGrowth = samples[29].heapUsed / samples[4].heapUsed - 1
  const start = samples[5 * ids.length - 1],
    finish = samples[rounds * ids.length - 1]
  const growth = finish.heapUsed / start.heapUsed - 1
  if (a.queries.length !== 5) throw Error('unexpected package reload')
  for (const key of ['Buffer', 'Texture', 'Program']) assert.equal(start.home[key], finish.home[key])
  const newLinksAfter12 = finish.links - samples[11].links
  process.stdout.write(
    JSON.stringify({
      platform,
      peak,
      coldGrowth,
      growth,
      newLinksAfter12,
      turns: samples.length,
      rounds,
      samples,
    }),
  )
}
