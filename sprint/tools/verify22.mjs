// Rebuild first. Never bless a stale bundle, an empty test run or a
// diagnostic subset. Browser captures are an independent evidence source.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  mkdirSync,
  readFileSync as read,
  writeFileSync as write,
  renameSync,
  statSync,
  readdirSync,
} from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const json = (p) => JSON.parse(read(p, 'utf8'))
const digest = (p) => createHash('sha256').update(read(p)).digest('hex')
const sha = (path) => {
  const files = readdirSync(path, { recursive: true })
    .filter((f) => statSync(path + '/' + f).isFile())
    .sort()
  return createHash('sha256')
    .update(files.map((f) => f + ' ' + digest(path + '/' + f) + '\n').join(''))
    .digest('hex')
}
const dir = 'qa/checks'
mkdirSync(dir, { recursive: true })
const full = process.argv.includes('--full')
const env = { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '2' }
for (const k of Object.keys(env))
  if (
    /^(?:RELEASE|CHECK_MODES|CHECK_QUALITY|BENCH_DRY_RUN|PYTHONOPTIMIZE|(?:WX|TT)_(?:APPID|REWARD_UNIT|INTERSTITIAL_UNIT|BOOT_SCENE))$/.test(
      k,
    )
  )
    delete env[k]
const commands = []
function run(name, cmd, file = dir + '/' + name + '.log') {
  console.log('> ' + cmd)
  const [exe, ...args] = cmd.split(' ')
  const p = spawnSync(exe, args, { encoding: 'utf8', env, maxBuffer: 16 * 1024 * 1024 })
  if (p.error) throw p.error
  if (p.status !== 0) {
    console.error((p.stdout + '\n' + p.stderr).slice(-4400))
    throw new Error(cmd + ' failed, status ' + p.status)
  }
  write(file, file.endsWith('.json') ? p.stdout : p.stdout + p.stderr)
  commands.push({ cmd, log: file, sha256: digest(file), exit: p.status })
  return p.stdout
}
function suite(name, cmd) {
  const tap = run(name, cmd)
  const count = (k) => Number(tap.match(new RegExp('^# ' + k + ' (\\d+)$', 'm'))?.[1])
  assert.ok(count('pass') > 0 && count('tests') === count('pass'))
  for (const field of ['cancelled', 'fail', 'todo', 'skipped']) assert.equal(count(field), 0)
  if (name === 'test')
    for (const code of ['T3', 'T8']) assert.match(tap, new RegExp('^ok [0-9]+ - ' + code + ' /', 'm'))
  return count('pass')
}
run('types', 'npx tsc --noEmit')
const sourceTests = suite('test', 'npm test')
run('levels', 'npm run verify:levels')
run('build', 'npm run build')
const packageTests = suite('packages', 'npm run test:packages')
run('retained', 'npm run test:retained')
run('budget', 'npm run verify:budget')
run('scenery', 'npm run verify:scenery')
run('inventory', 'node --import tsx tools/asset_audit.mjs --packages', 'qa/assets-2.2.json')
run('bake', 'node --import tsx tools/scene-bake.ts --check')
run('projection', 'node --import tsx tools/projection.ts')
run('font', 'python tools/font_check.py')
run('masters', 'python tools/mastering.py --check')
run('play', 'npm run verify:play')
run('release', 'npm run verify:release')
run('media', 'npm run verify:media')
if (full) run('full', 'npm run verify:full')
const budget = json('dist/budget.json')
const assets = json('qa/assets-2.2.json'),
  programs = json('qa/retained.json')
const packageHashes = {}
for (const [host, name] of [
  ['wx', 'wxgame'],
  ['tt', 'bytedancegame'],
]) {
  const { main, total } = budget[host]
  assert.ok(main.bytes <= 3800000 && total <= 12000000 && 4000000 - main.bytes >= 200000)
  assert.ok(
    assets.platforms[name] >= assets.platforms[host] &&
      assets.platforms[host] === Object.keys(assets.uses).length,
  )
  const m = programs[host],
    s = m.samples
  assert.equal(s.length, 180)
  for (const [i, j] of [
    [4, 29],
    [29, 179],
  ])
    assert.ok(s[j].heapUsed / s[i].heapUsed - 1 < 0.1)
  assert.ok(m.pass && m.newLinksAfter12 === 0 && s.slice(11).every((v) => v.links === s[11].links))
  packageHashes[name] = sha('dist/' + name)
}
assert.ok(Object.values(assets.uses).every((v) => v.length))
const lvl = json('qa/levels.json'),
  scenes = json('qa/scenery.json')
assert.equal(lvl.rows.length, 6)
assert.ok(lvl.rows.every((x) => x.passed === 200))
assert.deepEqual(lvl.checks, { campaign: 200, daily: 366 })
assert.deepEqual(scenes.failures, [])
const sum = (a, key) => a.reduce((s, x) => s + x[key], 0)
const auditDraws = (path, extended) => {
  const a = json(path)
  assert.deepEqual(a.failures, [])
  const max = { low: [25000, 20], med: [40000, 28], high: [60000, 35] }
  const ids = [...lvl.rows.map((r) => r.id), 'home', 'won', 'lost', 'tour', 'city']
  for (const [q, [t, c]] of Object.entries(max))
    for (const id of ids) {
      const item = a.maxima[id][q]
      assert.ok(
        item.triangles.value > 0 &&
          item.triangles.value <= t &&
          item.calls.value > 0 &&
          item.calls.value <= c,
      )
      for (const w of [720, 2277]) {
        const list = a.samples.filter((s) => s.id === id && s.q === q && s.width === w)
        assert.ok(
          list.length > 0 &&
            list.every((s) => s.checkedFrames === s.frames + 1 && s.triangles <= t && s.calls <= c),
        )
        if (extended && list[0].run === 'pilot') {
          assert.equal(
            new Set(list.filter((s) => s.run === 'pilot' && s.address?.channel === 'endless').map((s) => s.n))
              .size,
            200,
          )
        }
      }
    }
  assert.equal(a.samples.length, extended ? 6 * (1200 + 200 + 366 + 6 + 5 * 200) : 594)
  if (extended) {
    for (const q of Object.keys(max))
      for (const width of [720, 2277]) {
        const runs = a.samples.filter((s) => s.q === q && s.width === width)
        for (const [channel, expected] of [
          ['endless', 1200],
          ['campaign', 200],
          ['daily', 366],
        ]) {
          const rows = runs.filter((s) => s.run === 'pilot' && s.address?.channel === channel)
          assert.equal(rows.length, expected)
          assert.equal(
            new Set(rows.map((s) => [s.id, s.n, s.address.stage, s.address.seed].join('/'))).size,
            expected,
          )
          assert.ok(rows.every((s) => s.won && s.status === 'won'))
        }
      }
  }
  return { runs: a.samples.length, frames: sum(a.samples, 'checkedFrames'), sha256: digest(path) }
}
const sample = auditDraws('qa/scene-benchmark.json', false)
const expanded = full ? auditDraws('qa/scene-full.json', true) : undefined
const projection = json('qa/projection.json')
for (const field of ['wrongPixels', 'canvasMismatches', 'float32Mismatches', 'hudMismatches'])
  assert.equal(sum(projection, field), 0)
assert.ok(projection.length >= 5 && sum(projection, 'count') >= 21600)
const w = json('qa/webgl-stress.json')
assert.equal(w.result.length, 36)
assert.ok(w.result.every((v, i) => v.frameMs.length === 31 && v.id === lvl.rows[i % 6].id))
assert.ok(w.peakHeap > 0 && w.peakHeap < 45000000 && w.links > 0)
assert.ok(w.result.slice(11).every((v) => v.links === w.links))
assert.ok(w.after.geometries === 0 && w.after.textures === 0)
const photos = [
  '四季大厅',
  '大厅与结算',
  '六玩法竖屏',
  '橘猫试镜',
  '流畅档',
  '首关关键帧',
  '奖励与续波',
  '百猫实战九连拍',
]
const stills = Object.fromEntries(photos.map((n) => [n + '.jpg', digest('media/' + n + '.jpg')]))
const recordings = json('qa/media-audit.json')
const evidence = [
  'play-2.2',
  'release-smoke',
  'assets-2.2',
  'projection',
  'retained',
  'webgl-stress',
  'levels',
  'scenery',
  'media-audit',
  'visual-audit',
  'masters-2.2',
  'mix-2.2',
]
const report = {
  version: json('package.json').version,
  node: process.version,
  sourceTests,
  packageTests,
  failures: 0,
  freeLevels: sum(lvl.rows, 'passed'),
  ...lvl.checks,
  scenes: sum(scenes.summary, 'runs'),
  sceneSamples: sum(scenes.summary, 'samples'),
  sample,
  expanded,
  webglSwitches: w.result.length,
  webglFrames: w.result.reduce((a, v) => a + v.frameMs.length, 0),
  webglPeak: w.peakHeap,
  movies: Object.keys(recordings).length,
  stills,
  h5: digest('dist/index.html'),
  model: digest('assets/models/mochi.bin'),
  budget: digest('dist/budget.json'),
  packages: packageHashes,
  source: sha('src'),
  evidence: Object.fromEntries(evidence.map((n) => [n, digest('qa/' + n + '.json')])),
  checks: commands,
}
assert.equal(report.version, '3.0.0')
assert.equal(report.movies, 10)
assert.equal(report.scenes, 2400)
assert.equal(report.model, json('assets/mascot.json').sha256)
write('qa/verification.tmp', JSON.stringify(report, null, 2) + '\n')
renameSync('qa/verification.tmp', 'qa/verification.json')
console.log(report.version, sourceTests, packageTests, sample, expanded, report.h5)
