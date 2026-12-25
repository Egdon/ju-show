import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as T from 'three'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import { kitten, packKitten } from '../src/world/kittens'

// Rebuild only the squad with: node --import tsx tools/scene-bake.ts --gate
// Cats - Rigged and Posed, Bunnyyyy (CC BY 4.0). All four meshes have the
// same bind positions and topology. Use one silhouette and paint in local
// coordinates, so the whole row can be instanced even on WebGL 1.
function sourceMesh() {
  const file = '../research/redesign/real-assets/3d-models/cats-v31/meow-town-cats.glb'
  const bytes = readFileSync(file)
  const digest = createHash('sha256').update(bytes).digest('hex')
  assert.equal(digest, '985a881ec6f1ae10225a19b71acc66d89a4cce1eb876ebc25ddacf6dd0921e4a')
  const length = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + length))
  const primitive = gltf.meshes[0].primitives[0]
  function offset(id: number) {
    const a = gltf.accessors[id]
    return bytes.byteOffset + 28 + length + gltf.bufferViews[a.bufferView].byteOffset + (a.byteOffset ?? 0)
  }
  const pos = primitive.attributes.POSITION
  const idx = primitive.indices

  const vertices = new Float32Array(bytes.buffer, offset(pos), gltf.accessors[pos].count * 3)
  const faces = new Uint32Array(bytes.buffer, offset(idx), gltf.accessors[idx].count)
  // Extract the shared head above the neck. Split the large flat facets
  // before rounding so the cheeks stay smooth on the near rows.
  const head = new T.BufferGeometry()
  head.setAttribute('position', new T.BufferAttribute(vertices, 3))
  const keep: number[] = []
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.subarray(i, i + 3)
    if (Math.min(vertices[3 * a + 1], vertices[3 * b + 1], vertices[3 * c + 1]) > -42) keep.push(a, b, c)
  }
  head.setIndex(keep)
  const dense = new TessellateModifier(12, 8).modify(head)
  const points = dense.getAttribute('position').array as Float32Array
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i], y = points[i + 1], z = points[i + 2]
    const dx = x / 87, dy = (y - 18) / 62, dz = (z - 4) / 62
    const r = Math.hypot(dx, dy, dz)
    const ear = T.MathUtils.smoothstep(y, 53, 90) * Math.exp(-(((Math.abs(x) - 68) / 27) ** 2))
    points[i] = 0.398 * dx / r * (1 - 0.09 * dy) + 0.092 * Math.sign(x) * ear
    points[i + 1] = 0.602 + 0.283 * dy / r + 0.18 * ear
    points[i + 2] = 0.012 + 0.311 * dz / r - 0.01 * ear
  }
  const indices = MeshoptSimplifier.generatePositionRemap(points, 3)
  dense.setIndex(new T.BufferAttribute(indices, 1))
  dense.computeVertexNormals()
  return { points, indices, normal: dense.getAttribute('normal'), digest }
}

export async function gateKittens() {
  await MeshoptSimplifier.ready
  const { points, indices, normal, digest } = sourceMesh()
  const result = new Map<string, T.BufferGeometry>()
  for (const [detail, limit] of [['near', 480], ['far', 194], ['tiny', 42]] as const) {
    const [triangles] = MeshoptSimplifier.simplify(indices, points, 3, limit * 3, 1, ['Sparse', 'RegularizeLight'])
    assert.ok(triangles.length > 0 && triangles.length <= limit * 3, detail + ' ' + triangles.length / 3)
    // Retain the game's chubby paws, bell and curled tail. Compact both
    // meshes into one submission, omitting the old head (bodyPart 1).
    const body = kitten(detail, true)
    const { position, bodyPart } = body.attributes
    const rest = body.index!.array.filter((i) => bodyPart.getX(i) !== 1)
    const all = new Uint32Array([...rest, ...triangles.map((i) => i + position.count)])
    const [remap, count] = MeshoptSimplifier.compactMesh(all)
    const geo = new T.BufferGeometry()
    for (const [key, attr] of Object.entries(body.attributes)) {
      const dest = new T.BufferAttribute(new Float32Array(count * attr.itemSize), attr.itemSize)
      for (let i = 0; i < remap.length; i++) {
        if (remap[i] >= count) continue
        if (i < position.count) {
          dest.copyAt(remap[i], attr as T.BufferAttribute, i)
          if (detail === 'tiny' && key === 'position' && bodyPart.getX(i) === 0)
            dest.setY(remap[i], 1.22 * attr.getY(i))
        } else {
          const j = i - position.count
          if (key === 'position') dest.setXYZ(remap[i], points[3 * j], points[3 * j + 1], points[3 * j + 2])
          if (key === 'normal') dest.copyAt(remap[i], normal as T.BufferAttribute, j)
          if (key === 'bodyPart' || key === 'fur') dest.setX(remap[i], 1)
        }
      }
      geo.setAttribute(key, dest)
    }
    geo.setIndex(new T.BufferAttribute(new Uint16Array(all), 1))
    geo.name = 'Meow Town ' + detail
    geo.userData.originSHA256 = digest
    result.set('gate:kitten:' + detail + '/1', packKitten(geo))
  }
  return result
}
