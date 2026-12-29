// node --import tsx tools/asset_audit.mjs
// Probe the public package catalog rather than all intermediate bake files.
// A registry entry, a preload or a matching string in a comment is not usage.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'esbuild'
import ts from 'typescript'
import { Image } from '@napi-rs/canvas'
import { resources } from './catalog.mjs'
import { all } from '../src/core/all.ts'
import { modes } from '../src/core/types.ts'
import { mockCtx } from '../src/core/config.ts'
import { CuePlanner, musicId } from '../src/sound.ts'
import { images } from '../src/paint.ts'
import { AssetBank, matcaps } from '../src/world/assets.ts'
import { Kit } from '../src/world/kit.ts'
import { lobby } from '../src/world/lobby.ts'
import { fixture } from '../tests/fixture.ts'

const evidence = new Map()
function consume(id, reason) {
  if (!evidence.has(id)) evidence.set(id, new Set())
  evidence.get(id).add(reason)
}

// Follow direct image and sound calls in production modules. Side-effect-free
// declarations disappear from the tree-shaken program. Dynamic keys, models
// and materials below instead require a concrete runtime witness.
async function literals() {
  const { metafile, outputFiles } = await build({
    entryPoints: ['src/web.ts'],
    bundle: true,
    platform: 'browser',
    write: false,
    metafile: true,
    minifySyntax: true,
    charset: 'utf8',
  })
  const code = outputFiles[0].text
  const inputs = Object.values(metafile.outputs)[0].inputs
  const planner = new CuePlanner()
  const audio = (cue, why) => {
    assert.ok(cue, 'No playable clip for ' + why)
    for (const layer of cue.layers) consume(layer.id, why)
  }
  for (const [name, { bytesInOutput }] of Object.entries(inputs)) {
    if (!bytesInOutput || !name.startsWith('src/') || !name.endsWith('.ts')) continue
    const file = ts.createSourceFile(name, readFileSync(name, 'utf8'), ts.ScriptTarget.ESNext)
    function literal(expr, record) {
      if (!expr) return
      if (ts.isConditionalExpression(expr)) {
        literal(expr.whenTrue, record)
        literal(expr.whenFalse, record)
      } else if (ts.isStringLiteralLike(expr) && code.includes(expr.text)) record(expr.text)
    }
    function scan(node) {
      if (ts.isCallExpression(node)) {
        const call = node.expression
        const why = name + ':' + (file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1)
        if (ts.isIdentifier(call) && ['image', 'drawNineSlice'].includes(call.text)) {
          literal(node.arguments[1], (id) => consume(id, why))
        }
        if (ts.isPropertyAccessExpression(call) && call.name.text === 'sound') {
          literal(node.arguments[0], (id) => {
            planner.clear()
            audio(planner.plan(id, 0, 1), id + ' at ' + why)
          })
        }
      }
      ts.forEachChild(node, scan)
    }
    scan(file)
  }
  planner.clear()
  audio(planner.danger(1, 1000), 'CuePlanner.danger')
  for (const id of ['home', ...modes]) consume(musicId(id), 'musicId:' + id)
}

// Tag the product of each geometry lookup, not the files opened by ensure().
// In particular a .detail binary and a distant .lod need independent uses.
async function runtime(rows) {
  const catalog = Object.fromEntries(rows.map((r) => [r.id, 'assets/' + r.source]))
  const bank = new AssetBank(
    catalog,
    {
      createImage: () => new Image(),
      loadFont: (p) => {
        assert.equal(p, catalog.font)
        consume('font', 'AssetBank.art → loadFont')
        return 'ImperialOblique'
      },
    },
    async (_, path) => new Uint8Array(readFileSync(path)).buffer,
  )
  await bank.art()
  const f = fixture(),
    g = f.game
  let context = 'start'
  const pictures = new Map(Object.entries(images).map(([key, pic]) => [pic, key]))
  const c = f.canvas.getContext('2d'),
    draw = c.drawImage.bind(c)
  c.drawImage = (pic, ...args) => {
    if (pictures.has(pic)) consume(pictures.get(pic), 'drawImage:' + context)
    return draw(pic, ...args)
  }
  const geometry = bank.geometry.bind(bank),
    actor = bank.actor.bind(bank)
  bank.geometry = (id, low) => {
    const result = geometry(id, low)
    const full = bank.cache.get(id)
    const suffix =
      result === full?.geo ? '' : result === bank.reduced.get(id + '.detail') ? '.detail' : '.lod'
    consume(id + suffix, 'geometry:' + context)
    return result
  }
  bank.actor = (id, ...args) => {
    const result = actor(id, ...args)
    consume(id, 'actor:' + context)
    return result
  }
  const get = bank.globalPool.get.bind(bank.globalPool)
  bank.globalPool.get = (index) => {
    const texture = get(index)
    if (texture) consume(matcaps[index], 'material:' + context)
    return texture
  }
  await g.boot()
  // Include flat fallback backgrounds, all four button skins and mode cards.
  for (const [page, overlay] of [
    ['home', ''],
    ['home', 'single'],
    ['home', 'settings'],
    ['won', ''],
    ['lost', ''],
  ]) {
    context = overlay || page
    if (page === 'won') await g.begin(mockCtx('gate', 1).level)
    g.page = page
    g.overlay = overlay
    g.age = 1
    f.draw()
  }
  g.overlay = ''
  for (const quality of ['low', 'med', 'high']) {
    for (const id of ['home', ...modes]) {
      context = id + ':' + quality
      await bank.ensure(id, quality)
      const samples = id === 'home' ? ['home', 'city', 'won', 'lost'] : [1, 2, 3, 8]
      const themes = ['home', 'gate', 'screw'].includes(id) ? ['vinyl', 'seasonal'] : ['vinyl']
      for (const theme of themes)
        for (const sample of samples) {
          context = id + ':' + quality + ':' + theme
          const k = new Kit(720, 1280, 1, quality, bank, theme)
          let board, mode
          if (id === 'home') {
            g.page = sample
            g.options.theme = theme
            board = lobby(k, g)
          } else {
            const ctx = mockCtx(id, sample)
            ctx.quality = quality
            ctx.theme = theme
            mode = all[id].create(ctx)
            board = mode.mount(k)
          }
          board.sync(0, 1 / 30)
          // The panda's animation rig is instantiated only after a panel
          // falls. Drive the first puzzle instead of claiming its preload.
          if (id === 'screw' && sample === 1) {
            for (let frame = 1; frame <= 360 && mode.status === 'playing'; frame++) {
              mode.pilot()
              mode.update(1 / 30)
              board.sync(frame / 30, 1 / 30)
              k.tick(1 / 30)
              if (mode.state.remain.includes(0)) break
            }
          }
          k.group.traverse((item) => {
            // Only an attached map or a shader sampler counts. A successful
            // preload or an unused kit.pbr() call is insufficient evidence.
            if (
              item.isMesh &&
              item.visible &&
              (!item.isInstancedMesh || item.count > 0) &&
              item.geometry.getAttribute('position')?.count > 0
            ) {
              const materials = Array.isArray(item.material) ? item.material : [item.material]
              for (const m of materials) {
                const witness = (tex, input) => {
                  if (tex?.isTexture && tex.name.startsWith('tex_'))
                    consume(tex.name, 'texture:' + context + ':' + item.name + '/' + input)
                }
                witness(m.map, 'map')
                witness(m.normalMap, 'normalMap')
                for (const [input, sampler] of Object.entries(m.uniforms ?? {})) witness(sampler.value, input)
              }
            }
            const name = item.geometry?.userData?.template
            if (item.isMesh && name && item.geometry.getAttribute('position')?.count > 0)
              consume(name, 'template:' + context + ':' + item.name)
            if (item.isMesh && (item.geometry === bank.mascot?.low || item.geometry === bank.mascot?.high))
              consume('mochi', 'mesh:' + context)
            // The skinned captain: a drawn mesh that shares its GLB geometry.
            if (item.isSkinnedMesh && bank.hero?.scene.getObjectByProperty('geometry', item.geometry))
              consume('hero_emperor_cat', 'hero:' + context)
          })
          board.dispose?.()
          mode?.dispose?.()
          k.dispose()
        }
      bank.releaseExcept()
    }
  }
  g.destroy()
  bank.dispose()
}

function check(rows) {
  const ids = new Set(rows.map((r) => r.id))
  const unused = rows.filter((r) => !evidence.has(r.id)).map((r) => r.path)
  const missing = [...evidence.keys()].filter((id) => !ids.has(id))
  assert.deepEqual({ unused, missing }, { unused: [], missing: [] }, JSON.stringify({ unused, missing }))
}

// Source tests precede the build. Use --packages after export to independently
// check every physical file, including copies shared by two feature packages.
function checkNative(dir, rows) {
  const seen = new Set()
  const byPath = new Map(rows.map((item) => [item.path, item]))
  const main = readFileSync(join(dir, 'game.js'), 'utf8')
  let count = 0
  for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name)
    const rel = path.slice(dir.length + 1)
    if (/^(?:subpackages\/[^/]+\/)?game\.js$|^(?:game|project.config)\.json$/.test(rel)) continue
    const match = /^(?:subpackages\/([^/]+)\/)?assets\/(.+)$/.exec(rel)
    assert.ok(match, 'Unexpected payload ' + rel)
    const [, owner, origin] = match
    const row = byPath.get(origin)
    assert.ok(row, 'Uncatalogued payload ' + rel)
    assert.ok(main.includes(JSON.stringify(rel)), 'Unmapped payload ' + rel)
    assert.ok(readFileSync(path).equals(row.data), 'Stale payload ' + rel)
    if (owner) {
      const reasons = evidence.get(row.id)
      assert.ok(
        [...reasons].some(
          (item) =>
            item.includes('src/modes/' + owner + '/') ||
            item.includes(':' + owner + ':') ||
            item.endsWith(':' + owner),
        ),
        'No consuming scene for ' + rel,
      )
    }
    seen.add(row.id)
    count++
  }
  assert.deepEqual(
    rows.filter((row) => !seen.has(row.id)).map((row) => row.id),
    [],
    'Catalog missing from ' + dir,
  )
  return count
}
const wx = await resources('wx')
await literals()
await runtime(wx)
const report = {}
for (const platform of ['wx', 'tt', 'web']) {
  const rows = platform === 'wx' ? wx : await resources(platform)
  check(rows)
  report[platform] = rows.length
  if (platform !== 'web' && process.argv.includes('--packages')) {
    const dir = platform === 'wx' ? 'wxgame' : 'bytedancegame'
    report[dir] = checkNative('dist/' + dir, rows)
  }
}
// A synthetic row in any ID family must fail without an application consumer.
for (const id of [
  'vfx_never_drawn',
  'thumb_unused',
  'poster_unused',
  'ui_btn_unused_gloss',
  'prop_unknown.lod',
  'bgm_unknown',
  'tex_never_sampled',
])
  assert.throws(() => check([...wx, { id, path: id }]), new RegExp(id))
console.log(
  JSON.stringify({
    platforms: report,
    uses: Object.fromEntries([...evidence].map(([key, why]) => [key, [...why]])),
  }),
)
