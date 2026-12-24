// Inspect the low-tier draw lists in the first second and, for the screw
// house, right through the appearance of the keeper. This does not measure FPS.
import * as T from 'three'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { AssetBank, type Catalog } from '../src/world/assets'
import { Kit } from '../src/world/kit'
import { all } from '../src/core/all'
import { mockCtx, seasonFor } from '../src/core/config'
import { modes, type ModeId, type Mode } from '../src/core/types'

const catalog: Catalog = {}
for (const file of readdirSync('assets/models'))
  catalog[file.replace(/\.(?:glb|bin)$/, '')] = 'assets/models/' + file
const bank = new AssetBank(catalog, null, async (_, p) => new Uint8Array(readFileSync(p)).buffer)
const spans = [720, 2277]
const budget = { calls: 20, triangles: 25000 }
const failures: { id: ModeId; n: number; width: number; frame: number; calls: number; triangles: number }[] =
  []
type Peak = { n: number; frame: number; value: number }
const blank = () => ({ n: 0, frame: 0, value: 0 })
const summary: {
  id: ModeId
  width: number
  seasons: number[]
  runs: number
  samples: number
  calls: Peak
  triangles: Peak
}[] = []
const selected = process.argv.slice(2)
const ids = selected.length ? modes.filter((id) => selected.includes(id)) : modes
if (!ids.length) throw Error('Expected a mode id')
for (const id of ids) {
  await bank.ensure(id, 'low')
  for (const width of spans) {
    const calls = blank(),
      triangles = blank(),
      seasons = [0, 0, 0, 0]
    let samples = 0
    for (let n = 1; n <= 200; n++) {
      const k = new Kit(width, 1280, width === 720 ? 1 : 1.55, 'low', bank)
      const ctx = mockCtx(id, n)
      ctx.quality = 'low'
      seasons[seasonFor(ctx.level).index]++
      const game: Mode = all[id].create(ctx)
      const board = game.mount(k)
      let reported = false
      function inspect(frame: number) {
        let num = 0,
          f = 0
        k.group.traverseVisible((o) => {
          if (!(o instanceof T.Mesh)) return
          const m = o instanceof T.InstancedMesh ? o.count : 1
          if (!m) return
          num += Array.isArray(o.material) ? o.geometry.groups.length : 1
          f += m * (o.geometry.index?.count ?? o.geometry.getAttribute('position').count)
        })
        const t = Math.ceil(f / 3)
        if (num > calls.value) Object.assign(calls, { value: num, n, frame })
        if (t > triangles.value) Object.assign(triangles, { value: t, n, frame })
        if (!reported && (num > budget.calls || t > budget.triangles)) {
          failures.push({ id, n, width, frame, calls: num, triangles: t })
          reported = true
        }
        samples++
      }
      board.sync(0, 0)
      inspect(0)
      for (let j = 1; j <= (id === 'screw' ? 1600 : 36) && game.status === 'playing'; j++) {
        game.pilot()
        game.update(1 / 30)
        if (j === 1 || j % 6 === 0 || j === 14) {
          board.sync(j / 30, 1 / 30)
          inspect(j)
        }
      }
      board.dispose?.()
      game.dispose?.()
      k.dispose()
    }
    const sample = { id, width, runs: 200, seasons, samples, calls, triangles }
    summary.push(sample)
    console.log(
      id,
      width,
      'draws',
      calls.value,
      'triangles',
      triangles.value,
      'peak',
      triangles.n,
      'failures',
      failures.length,
    )
  }
  bank.releaseExcept('home')
}
bank.dispose()
if (!selected.length)
  writeFileSync('qa/scenery.json', JSON.stringify({ budget, summary, failures }, null, 2) + '\n')
if (failures.length) {
  console.error(failures.slice(0, 3))
  process.exitCode = 1
}
