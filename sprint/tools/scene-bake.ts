// Authored low-tier environments for the opening tower boards. Both host
// packages and web use the same art. Wider cameras or changed seeds compile
// procedurally rather than stretching or reusing a different arrangement.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import type * as T from 'three'
import { mockCtx, makeLevel } from '../src/core/config'
import { campaign } from '../src/campaign/director'
import { Kit } from '../src/world/kit'
import { AssetBank } from '../src/world/assets'
import { decodeTemplates, fromTemplate } from '../src/world/templates'
import { create } from '../src/modes/tower'
import { darioMeshes } from './dario-mesh'

function compress(data: Buffer) {
  const items: number[] = [],
    lookup = new Map<number, number>()
  let start = 0
  function flush(last: number) {
    while (start < last) {
      const end = Math.min(start + 128, last)
      items.push(end - start - 1)
      for (; start < end; start++) items.push(data[start])
    }
  }
  for (let i = 0; i < data.length - 3;) {
    const word = data.readUInt32LE(i)
    const origin = lookup.get(word)
    lookup.set(word, i)
    if (origin === undefined || i - origin > 65535) {
      i++
      continue
    }
    const distance = i - origin
    let len = 4
    while (len < 131 && i + len < data.length && data[origin + len] === data[i + len]) len++
    flush(i)
    items.push(124 + len, distance & 255, distance >>> 8)
    for (let j = i + 1; j < i + len && j + 3 < data.length; j++) lookup.set(data.readUInt32LE(j), j)
    i += len
    start = i
  }
  flush(data.length)
  const head = Buffer.alloc(8)
  head.writeUInt32LE(0x324d544a)
  head.writeUInt32LE(data.length, 4)
  return Buffer.concat([head, Buffer.from(items)])
}

async function main() {
  if (!process.argv.includes('--check')) mkdirSync('assets/actors', { recursive: true })
  saveTemplates('dario', 'assets/actors/dario.bin', await darioMeshes())
  if (process.argv.includes('--dario')) return
  const { resources } = await import(new URL('./catalog.mjs', import.meta.url).href)
  const catalog: Record<string, string> = {}
  for (const r of await resources('wx', false)) {
    if ((r.dir === 'models' || r.dir === 'actors') && !r.id.endsWith('_fixtures')) catalog[r.id] = 'assets/' + r.source
  }
  const bank = new AssetBank(catalog, null, async (_, p) => new Uint8Array(readFileSync(p)).buffer)
  const geometry = new Map<string, T.BufferGeometry>()
  await bank.ensure('tower', 'low')
  for (const level of [makeLevel('tower', 1), campaign(12)]) {
    assert.equal(level.mode, 'tower')
    const k = new Kit(720, 1280, 1, 'low', bank)
    const fixture = k.fixture.bind(k)
    k.fixture = (slot, version, fn) => {
      const g = fixture(slot, version, fn)
      if (slot.startsWith('tower:')) geometry.set(slot + '/' + version, g)
      return g
    }
    const game = create({ ...mockCtx('tower', level.index), quality: 'low', level })
    const board = game.mount(k)
    board.sync(0, 0)
    board.dispose?.()
    k.dispose()
  }
  saveTemplates('tower', 'assets/models/tower_fixtures.bin', geometry)
  bank.dispose()
}

function saveTemplates(label: string, path: string, geometry: Map<string, T.BufferGeometry>) {
  const records = [],
    blocks: Buffer[] = [],
    offsets = new Map<string, number>()
  let length = 0
  function place(a: ArrayBufferView) {
    const type = [Float32Array, Uint16Array, Uint32Array, Uint8Array].findIndex((ctor) => a instanceof ctor)
    assert.ok(type >= 0)
    const data = Buffer.from(a.buffer, a.byteOffset, a.byteLength)
    const hash = createHash('sha256').update(data).digest('hex')
    if (!offsets.has(hash)) {
      offsets.set(hash, length)
      const pad = (4 - (data.byteLength % 4)) % 4
      blocks.push(data, Buffer.alloc(pad))
      length += data.byteLength + pad
    }
    return { $: [type, offsets.get(hash), (a as Float32Array).length] }
  }
  for (const [id, g] of geometry) {
    const attributes = Object.fromEntries(
      Object.entries(g.attributes).map(([key, a]) => [key, [a.itemSize, place(a.array)]]),
    )
    if (g.index) attributes.index = [1, place(g.index.array)]
    const { shared, owner, ...meta } = g.userData
    if (meta.inlays)
      meta.inlays = {
        paths: meta.inlays.paths,
        buffers: Object.fromEntries(
          Object.entries(meta.inlays.buffers).map(([k, v]) => [k, place(v as ArrayBufferView)]),
        ),
      }
    records.push([id, { meta, name: g.name, attributes }])
  }
  const header = Buffer.from(JSON.stringify(records))
  const index = Buffer.alloc((header.length + 7) & ~3)
  index.writeUInt32LE(header.length)
  header.copy(index, 4)
  const packed = compress(Buffer.concat([index, ...blocks]))
  const restored = decodeTemplates(new Uint8Array(packed).buffer)
  assert.equal(restored.size, geometry.size)
  for (const [id, g] of geometry) {
    const copy = fromTemplate(restored.get(id)!, label)
    for (const [name, a] of Object.entries(g.attributes))
      assert.deepEqual(copy.getAttribute(name).array, a.array, id + ' ' + name)
    assert.deepEqual(copy.index?.array, g.index?.array, id + ' index')
    const { owner, shared, ...meta } = g.userData
    const { template, ...actual } = copy.userData
    assert.deepEqual(actual, meta, id + ' tags')
    copy.dispose()
  }
  if (process.argv.includes('--check')) assert.deepEqual(readFileSync(path), packed)
  else writeFileSync(path, packed)
  console.log('Verified', restored.size, label, 'templates', length, 'raw bytes,', packed.length, 'stored')
}
void main()
