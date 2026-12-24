// Build in an isolated copy, with deliberately invalid local identifiers.
// No real ad SDK or network calls. Never replace the playable demo.
import { mkdtemp, symlink, cp, rm, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const temp = await mkdtemp(join(tmpdir(), 'ju-release-check-'))
const cwd = join(temp, 'sprint')
const options = { ...process.env, RELEASE: '1' }
for (const prefix of ['TT', 'WX']) {
  for (const key of ['REWARD_UNIT', 'INTERSTITIAL_UNIT', 'APPID', 'BOOT_SCENE'])
    delete options[prefix + '_' + key]
}
const report = { rejected: [], native: {}, interstitialRequired: false, network: false }
try {
  await cp('tools', join(cwd, 'tools'), { recursive: true })
  await cp('src', join(cwd, 'src'), { recursive: true })
  for (const name of ['assets', 'web', 'node_modules', 'tsconfig.json', 'package.json'])
    await symlink(resolve(name), join(cwd, name))
  await symlink(resolve('../research'), join(temp, 'research'))
  const build = () =>
    spawnSync(process.execPath, ['tools/build.mjs', '--fast'], {
      cwd,
      env: options,
      encoding: 'utf8',
      timeout: 60000,
    })
  for (const key of ['WX_REWARD_UNIT', 'TT_REWARD_UNIT']) {
    options[key] = '  '
    const missing = build()
    assert.notEqual(missing.status, 0)
    assert.ok(missing.stderr.includes('Production build requires ' + key), missing.stderr)
    report.rejected.push(key)
    options[key] = 'LOCAL_ONLY_' + key
  }
  const trial = build()
  assert.equal(trial.status, 0, trial.stderr)
  const { launch, platforms } = await import(pathToFileURL(join(cwd, 'tools/device.mjs')).href)
  for (const [channel, host] of platforms) {
    const a = await launch(channel, host, 'webgl2', { mode: 'gate', level: 1 })
    a.tap(225, 1165)
    a.tick(4)
    assert.equal(a.state().powerUps.magnet, 0)
    assert.ok(a.words.every((w) => !w.includes('模拟视频') && !w.includes('看视频')))
    a.tap(225, 1165)
    a.tick(58)
    assert.equal(a.state().powerUps.magnet, 0)
    assert.equal(a.state().adStats.rewardToday, 0)
    assert.ok(a.words.every((w) => !w.includes('模拟视频')))
    assert.deepEqual(a.logs, [])
    const js = await readFile(join(cwd, 'dist', channel, 'game.js'), 'utf8')
    assert.ok(js.includes(options[host.toUpperCase() + '_REWARD_UNIT']))
    assert.ok(!(await readFile('dist/' + channel + '/game.js', 'utf8')).includes('LOCAL_ONLY_'))
    report.native[host] = { showsDemo: false, unsupportedRewardCount: a.state().adStats.rewardToday }
  }
  await writeFile('qa/release-smoke.json', JSON.stringify(report, null, 2) + '\n')
  console.log(report)
} finally {
  await rm(temp, { recursive: true, force: true })
}
