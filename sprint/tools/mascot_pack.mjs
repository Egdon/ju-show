// Compact each sculpt separately so the decimator cannot collapse a bright
// catchlight into an iris, or a curved whisker into the cream muzzle.
import { MeshoptEncoder as E } from 'meshoptimizer/encoder'
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'
import { MeshoptDecoder as D } from '../node_modules/meshoptimizer/meshopt_decoder_reference.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.argv[2]
const { meshes, hash, palette } = JSON.parse(readFileSync(resolve(folder, 'source.json')))
const data = new Uint8Array(readFileSync(resolve(folder, 'source.bin'))).buffer
await Promise.all([E.ready, S.ready])
const packed = [],
  detail = [],
  lite = [],
  audit = []
let vertices = 0
for (const { nv, ni, at, name, group, mat, target, original } of meshes) {
  const p = new Float32Array(data, at, nv * 3),
    n = new Float32Array(data, at + nv * 12, nv * 3),
    a = new Float32Array(data, at + nv * 24, nv)
  const idx = new Uint32Array(data, at + nv * 28, ni)
  const simplify = (input, goal) => {
    const limit = Math.min(input.length, 3 * Math.round(goal))
    if (limit === input.length) return input.slice()
    const [out] = S.simplifyWithAttributes(input, p, 3, n, 3, [0.047, 0.047, 0.047], null, limit, 0.75, [
      'Permissive',
      'RegularizeLight',
    ])
    return out.length > 2 ? out : input.slice()
  }
  const high = simplify(idx, target),
    low = simplify(high, Math.max(14, 0.39 * target))
  const [map, count] = S.compactMesh(high)
  for (const j of low) assert.ok(map[j] < count)
  const buf = Buffer.alloc(count * 12)
  let bounds = [999, 999, 999, -999, -999, -999]
  for (let j = 0; j < map.length; j++)
    if (map[j] < count) {
      const i = 12 * map[j]
      for (let u = 0; u < 3; u++) {
        const x = p[3 * j + u]
        bounds[u] = Math.min(bounds[u], x)
        bounds[u + 3] = Math.max(bounds[u + 3], x)
        buf.writeInt16LE(Math.round(x * 8192), i + 2 * u)
        buf.writeInt8(Math.round(n[3 * j + u] * 127), i + 6 + u)
      }
      buf[i + 9] = mat
      buf[i + 10] = Math.round(255 * a[j])
      buf[i + 11] = group
    }
  for (const j of high) detail.push(j + vertices)
  for (const j of low) lite.push(map[j] + vertices)
  if (
    [
      'Sleeve',
      'Leg',
      'Snow boot',
      'Mochi cheeks',
      'Pupil.001',
      'Brows',
      'Smile',
      'Crooked crown',
      'Mitten',
      'Flying cape',
      'Gold trim',
    ].includes(name)
  )
    console.log(name, bounds.map((n) => +n.toFixed(2)).join('/'))
  audit.push({
    name,
    group,
    mat,
    source: original,
    sculpted: ni / 3,
    high: high.length / 3,
    low: low.length / 3,
  })
  packed.push(buf)
  vertices += count
}
assert.ok(vertices < 65536)
const vs = Buffer.concat(packed)
const compressed = E.encodeVertexBufferLevel(vs, vertices, 12, 2, 0)
const packIndices = (idx) => E.encodeIndexBuffer(new Uint8Array(Uint16Array.from(idx).buffer), idx.length, 2)
const front = packIndices(detail),
  rear = packIndices(lite)
const decoded = new Uint8Array(vs.length)
D.decodeVertexBuffer(decoded, vertices, 12, compressed)
assert.ok(vs.equals(decoded))
for (const [input, source] of [
  [detail, front],
  [lite, rear],
]) {
  const plain = new Uint16Array(input.length)
  D.decodeIndexBuffer(new Uint8Array(plain.buffer), input.length, 2, source)
  for (let i = 0; i < plain.length; i += 3) {
    const rotated = [input[i], input[i + 1], input[i + 2]].indexOf(plain[i])
    assert.ok(rotated >= 0)
    assert.equal(plain[i + 1], input[i + ((rotated + 1) % 3)])
    assert.equal(plain[i + 2], input[i + ((rotated + 2) % 3)])
  }
}
const header = Buffer.alloc(32)
header.write('MEOW')
for (const [i, v] of [
  vertices,
  compressed.length,
  detail.length,
  front.length,
  lite.length,
  rear.length,
  24,
].entries())
  header.writeUInt32LE(v, 4 + i * 4)
const bytes = Buffer.concat([header, compressed, front, rear])
const info = {
  source: 'concept/design/mascot.blend',
  sourceSHA256: hash,
  sourceTriangles: audit.reduce((s, it) => s + it.source, 0),
  sculptedTriangles: audit.reduce((s, it) => s + it.sculpted, 0),
  sha256: createHash('sha256').update(bytes).digest('hex'),
  bytes: bytes.length,
  vertices,
  high: detail.length / 3,
  low: lite.length / 3,
  joints: 24,
}
console.log(info)
writeFileSync('assets/models/mochi.bin', bytes)
writeFileSync('assets/mascot.json', JSON.stringify({ ...info, palette, meshes: audit }, null, 2) + '\n')
