import { build } from 'esbuild'
import { mkdir, readFile, writeFile, readdir, rename, rm, mkdtemp } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'
import { resources, browserAssets, embedAssets } from './catalog.mjs'
import { execFileSync } from 'node:child_process'
import ts from 'typescript'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const release = process.env.RELEASE === '1'
if (release) {
  for (const key of ['WX_REWARD_UNIT', 'TT_REWARD_UNIT']) {
    if (!(process.env[key] || '').trim()) throw Error('Production build requires ' + key)
  }
}
const out = await mkdtemp(resolve('.build-'))
const ids = ['screw', 'harvest', 'bus', 'rescue', 'tower']
const gameNames = ['LICENSES.txt', 'index.html', 'wxgame', 'bytedancegame', 'budget.json']
import { credits } from './credits.mjs'
const license = await credits()
const comments = '/*! @license\n' + license.replace(/\*\//g, '* /') + '\n*/'
const opts = {
  platform: 'browser',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2019',
  charset: 'utf8',
  legalComments: 'inline',
  write: false,
  metafile: true,
}
const runtimeCopy = {
  name: 'strip-authoring-copy',
  setup(b) {
    b.onLoad({ filter: /copy-zh\.json$/ }, async ({ path }) => {
      const { meta, bannedAiPatterns, $schema, ...runtime } = JSON.parse(await readFile(path, 'utf8'))
      return { contents: JSON.stringify(runtime), loader: 'json' }
    })
  },
}
const mainConfig = { ...opts, plugins: [runtimeCopy], banner: { js: comments } }
const bytes = Buffer.byteLength
async function write(name, data) {
  const p = resolve(out, name)
  await mkdir(dirname(p), { recursive: true })
  await writeFile(p, data)
}
const pretty = (x) => JSON.stringify(x, null, 2) + '\n'
const budget = { main: 3_800_000, total: 12_000_000, feature: 3_000_000, featureJS: 120_000 }
export function packFor(name) {
  // Any mode may be a cold entry. The common surface library lives beside Kit.
  if (name.startsWith('tex_')) return 'main'
  if (name === 'rescue_heartbeat' || name === 'bus_blocked_bonk') return 'main'
  if (
    [
      'enemy_rat_minion_rigged',
      'enemy_rat_minion_rigged.detail',
      'vfx_flame_furnace',
      'vfx_slash_whirl_wide',
    ].includes(name) ||
    name.startsWith('prop_axe_golden')
  )
    return 'harvest'
  if (name === 'vfx_slash_arc_thin') return 'tower'
  if (name.startsWith('veh_')) return 'bus'
  if (/^(char_redpanda|prop_screw_)/.test(name)) return 'screw'
  if (/^(char_shiba_|prop_(bonfire|tree|turret))/.test(name)) return 'harvest'
  if (/^(char_orange_|enemy_serpent|prop_(rock|bomb)|bgm_crisis)/.test(name)) return 'rescue'
  if (/^(prop_(sword|hammer))/.test(name)) return 'tower'
  for (const id of ids) if (name.startsWith(id + '_')) return id
  return 'main'
}
// Bind only named exports actually consumed by a feature. A CommonJS
// namespace wrapper would clone getters for every shared member per mode.
const sharedEntries = [
  'core/spring',
  'core/config',
  'core/types',
  'core/shared-three',
  'world/market',
  'world/instances',
  'paint',
]
const api = await build({
  ...opts,
  entryPoints: sharedEntries.map((e) => 'src/' + e + '.ts'),
  outdir: 'api',
  bundle: false,
  format: 'esm',
})
const bindings = Object.fromEntries(
  Object.entries(api.metafile.outputs)
    .filter(([, item]) => item.entryPoint)
    .map(([, item]) => [
      item.entryPoint.split('/').pop().replace('.ts', '').replace('shared-three', 'three'),
      item.exports,
    ]),
)
const bridge = {
  name: 'cat-core',
  setup(b) {
    b.onResolve(
      { filter: /^(three|\.\.\/\.\.\/(?:core\/(?:spring|config|types)|world\/(?:market|instances)|paint))$/ },
      (args) => ({
        path: args.path.split('/').pop(),
        namespace: 'cat-core',
      }),
    )
    b.onLoad({ filter: /.*/, namespace: 'cat-core' }, (args) => ({
      contents: bindings[args.path]
        .map((n) => 'export const ' + n + '=globalThis.__CAT_CORE__.' + args.path + '.' + n)
        .join(';'),
      loader: 'js',
    }))
  },
}
async function feature(id) {
  const { metafile, outputFiles } = await build({
    ...opts,
    stdin: {
      resolveDir: process.cwd(),
      contents:
        'import {create} from "./src/modes/' +
        id +
        '/index.ts";globalThis.__CAT_CORE__.registerModeFactory("' +
        id +
        '",{create});',
    },
    plugins: [bridge],
  })
  const imports = Object.keys(metafile.inputs)
  for (const path of imports)
    if (!path.startsWith('src/modes/' + id + '/') && !path.startsWith('cat-core:') && path !== '<stdin>')
      throw Error('Leaked import in ' + id + ': ' + path)
  const js = outputFiles[0].text
  const ast = ts.createSourceFile('game.js', js, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS)
  let register = 0
  function visit(n) {
    if (ts.isPropertyAccessExpression(n) && n.name.text === 'registerModeFactory') register++
    ts.forEachChild(n, visit)
  }
  visit(ast)
  if (register !== 1 || /WebGLRenderer|three\.module\.js/.test(js) || bytes(js) > budget.featureJS)
    throw Error('Bad subpackage ' + id + ' ' + bytes(js))
  return js
}
async function mini(target, features) {
  const wx = target === 'wx',
    dir = wx ? 'wxgame' : 'bytedancegame'
  const env = (name) => (process.env[target.toUpperCase() + '_' + name] || '').trim()
  const subpackages = ids.map((id) => ({ name: 'pkg-' + id, root: 'subpackages/' + id + '/' }))
  const manifest = {
    deviceOrientation: 'portrait',
    showStatusBar: false,
    [wx ? 'subpackages' : 'subPackages']: subpackages,
  }
  const project = {
    projectname: 'ju-show-v3',
    compileType: 'game',
    setting: { es6: false, minified: true, urlCheck: true },
    ...(wx ? { libVersion: 'latest' } : {}),
  }
  if (env('APPID')) project.appid = env('APPID')
  const content = {},
    files = []
  for (const item of await resources(target)) {
    const owner = packFor(item.id)
    const path = (owner === 'main' ? '' : 'subpackages/' + owner + '/') + 'assets/' + item.path
    files.push({ owner, path, data: item.data })
    content[item.id] = path
    // Both packages must support cold links without loading a sibling's JS.
    if (item.id === 'prop_axe_golden.lod' || item.id === 'vfx_slash_whirl_wide') {
      const alt = 'subpackages/tower/assets/' + item.path
      files.push({ owner: 'tower', path: alt, data: item.data })
      content['tower:' + item.id] = alt
    }
  }
  const { outputFiles, metafile } = await build({
    ...mainConfig,
    entryPoints: ['src/native.ts'],
    define: {
      BOOT_SCENE: JSON.stringify(wx ? Math.max(0, Number(env('BOOT_SCENE')) || 0) : 0),
      CONTENT: JSON.stringify(content),
      PLATFORM: JSON.stringify(target),
      PRODUCTION_BUILD: JSON.stringify(release),
      REWARD_UNIT: JSON.stringify(env('REWARD_UNIT')),
      INTERSTITIAL_UNIT: JSON.stringify(env('INTERSTITIAL_UNIT')),
    },
  })
  if (
    Object.keys(metafile.inputs).some((f) => f.startsWith('src/modes/') && !f.startsWith('src/modes/gate/'))
  )
    throw Error('Main contains secondary mode')
  const code = outputFiles[0].text
  files.push(
    ...Object.entries(features).map(([id, js]) => ({
      owner: id,
      path: 'subpackages/' + id + '/game.js',
      data: js,
    })),
    { owner: 'main', path: 'game.js', data: code },
    { owner: 'main', path: 'game.json', data: pretty(manifest) },
    { owner: 'main', path: 'project.config.json', data: pretty(project) },
  )
  let total = 0
  const groups = {}
  for (const f of files) {
    const n = bytes(f.data)
    const row = (groups[f.owner] ??= { bytes: 0, sound: 0, code: 0, files: 0 })
    row.bytes += n
    row.files++
    total += n
    if (f.path.endsWith('.mp3')) row.sound += n
    if (f.path.endsWith('.js')) row.code += n
    await write(dir + '/' + f.path, f.data)
  }
  console.log(
    dir,
    'total',
    total,
    'main',
    groups.main.bytes,
    'JS',
    groups.main.code,
    'sound',
    groups.main.sound,
  )
  if (
    groups.main.bytes > budget.main ||
    total > budget.total ||
    ids.some((id) => groups[id].bytes > budget.feature || groups[id].code > budget.featureJS) ||
    groups.main.sound > 450000
  )
    throw Error('Budget ' + JSON.stringify(groups))
  return { total, ...groups }
}
async function h5() {
  const CONTENT = await browserAssets()
  const { outputFiles } = await build({
    ...mainConfig,
    entryPoints: ['src/web.ts'],
    define: { PRODUCTION_BUILD: JSON.stringify(release) },
  })
  const icon = CONTENT.icon_crown_emperor
  const page = (await readFile('web/index.html', 'utf8'))
    .replace('__ICON__', icon)
    .replace('__ASSETS__', () => embedAssets(CONTENT))
    .replace('__BUNDLE__', () => outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  await write('index.html', page)
  console.log('H5 single file', bytes(page))
  return bytes(page)
}
try {
  const spec = JSON.parse(await readFile('assets/mascot-v2.json', 'utf8'))
  const model = await readFile('assets/models/mochi.meo2')
  if (
    model.length !== spec.bytes ||
    model.toString('ascii', 0, 4) !== 'MEO2' ||
    model.readUInt32LE(4) !== spec.vertices ||
    model.readUInt32LE(12) !== spec.high * 3 ||
    model.readUInt32LE(20) !== spec.low * 3 ||
    model.readUInt32LE(28) !== spec.joints
  )
    throw Error('Unexpected cat model. Check assets/mascot-v2.json or run tools/mascot_bake.py')
  if (!process.argv.includes('--fast')) execFileSync('python', ['tools/prepare.py'], { stdio: 'inherit' })
  const features = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await feature(id)])))
  await write('LICENSES.txt', license)
  const web = await h5()
  const wx = await mini('wx', features)
  const tt = await mini('tt', features)
  await write('budget.json', pretty({ web, wx, tt }))
  await mkdir('dist', { recursive: true })
  for (const name of gameNames) {
    const dest = 'dist/' + name
    const old = out + '/old-' + name
    let replaced = false
    try {
      await rename(dest, old)
      replaced = true
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
    try {
      await rename(out + '/' + name, dest)
    } catch (e) {
      if (replaced) await rename(old, dest)
      throw e
    }
  }
} finally {
  await rm(out, { recursive: true, force: true })
}
