// Compact each sculpt separately so the decimator cannot collapse a bright
// catchlight into an iris, or a curved whisker into the cream muzzle.
import { MeshoptEncoder as E } from 'meshoptimizer/encoder'
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'
import { MeshoptDecoder as D } from '../node_modules/meshoptimizer/meshopt_decoder_reference.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { weaveCape } from '../src/world/mascot.ts'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.argv[2]
const { meshes, palette } = JSON.parse(readFileSync(resolve(folder, 'source.json')))
const data = new Uint8Array(readFileSync(resolve(folder, 'source.bin'))).buffer
await Promise.all([E.ready, S.ready])
const stride = 16
const packed = [],
  detail = [],
  lite = [],
  seams = {}
let vertices = 0
for (const { nv, ni, at, name, group, mat, target } of meshes) {
  const p = new Float32Array(data, at, nv * 3),
    n = new Float32Array(data, at + nv * 12, nv * 3),
    a = new Float32Array(data, at + nv * 24, nv)
  const j2 = new Uint8Array(data, at + nv * 28, nv)
  const w2 = new Uint8Array(data, at + nv * 29, nv)
  const idx = new Uint32Array(data, at + Math.ceil((nv * 30) / 4) * 4, ni)
  // Preserve the transition across a moving joint, even on the low index stream.
  const skin = w2.some(Boolean)
  const attrs = skin ? new Float32Array(4 * nv) : n
  if (skin)
    for (let i = 0; i < nv; i++) {
      attrs[4 * i] = n[3 * i]
      attrs[4 * i + 1] = n[3 * i + 1]
      attrs[4 * i + 2] = n[3 * i + 2]
      attrs[4 * i + 3] = w2[i] / 255
    }
  const weights = [0.047, 0.047, 0.047]
  if (skin) weights.push(0.16)
  const simplify = (input, goal) => {
    const limit = Math.min(input.length, 3 * Math.round(goal))
    if (limit === input.length) return input.slice()
    const [out] = S.simplifyWithAttributes(input, p, 3, attrs, weights.length, weights, null, limit, 0.75, [
      'Permissive',
      'RegularizeLight',
    ])
    return out.length > 2 ? out : input.slice()
  }
  const high = simplify(idx, target),
    low = simplify(high, Math.max(14, 0.39 * target))
  // Reorder for the post-transform vertex cache. Both tiers share one vertex buffer.
  const [map, count] = E.reorderMesh(high, true, false)
  for (const j of low) assert.ok(map[j] < count)
  const buf = Buffer.alloc(count * stride)
  let blended = 0
  for (let j = 0; j < map.length; j++)
    if (map[j] < count) {
      const i = stride * map[j]
      for (let u = 0; u < 3; u++) {
        const x = p[3 * j + u]
        buf.writeInt16LE(Math.round(x * 8192), i + 2 * u)
        buf.writeInt8(Math.round(n[3 * j + u] * 127), i + 6 + u)
      }
      buf[i + 9] = mat
      buf[i + 10] = Math.round(255 * a[j])
      buf[i + 11] = group
      buf[i + 12] = j2[j]
      buf[i + 13] = w2[j]
      if (w2[j]) blended++
    }
  for (const j of high) detail.push(j + vertices)
  for (const j of low) lite.push(map[j] + vertices)
  if (blended) seams[name] = blended
  packed.push(buf)
  vertices += count
}
// The runtime receives a closed, double-sided cape with a continuous gold hem.
const columns = 24
const cape = Buffer.alloc((columns + 1) * 18 * stride)
weaveCape(
  columns,
  (column, ring) => vertices + column * 18 + ring,
  (index, p, n, mat, ao) => {
    const i = (index - vertices) * stride
    for (let axis = 0; axis < 3; axis++) {
      cape.writeInt16LE(Math.round(p.getComponent(axis) * 8192), i + 2 * axis)
      cape.writeInt8(Math.round(n.getComponent(axis) * 127), i + 6 + axis)
    }
    cape[i + 9] = mat
    cape[i + 10] = ao
    cape[i + 11] = 20
  },
  detail,
  lite,
)
vertices += cape.length / stride
packed.push(cape)
assert.ok(vertices < 65536)
const vs = Buffer.concat(packed)
const compressed = E.encodeVertexBufferLevel(vs, vertices, stride, 2, 0)
const packIndices = (idx) => E.encodeIndexBuffer(new Uint8Array(Uint16Array.from(idx).buffer), idx.length, 2)
const front = packIndices(detail),
  rear = packIndices(lite)
const decoded = new Uint8Array(vs.length)
D.decodeVertexBuffer(decoded, vertices, stride, compressed)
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
header.write('MEO2')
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
  version: 2,
  source: 'concept/design/mascot.blend',
  seams,
  bytes: bytes.length,
  vertices,
  high: detail.length / 3,
  low: lite.length / 3,
  joints: 24,
}
console.log(info)
// Keep the original MEOW authoring model separate from its runtime export.
writeFileSync('assets/models/mochi.meo2', bytes)
writeFileSync('assets/mascot-v2.json', JSON.stringify({ ...info, palette }, null, 2) + '\n')
