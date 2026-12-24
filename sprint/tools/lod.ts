import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { flatten, unpackLod } from '../src/world/mesh'
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
await S.ready
const rows = JSON.parse(readFileSync('assets/models.json', 'utf8'))
const limits: Record<string, number> = {
  enemy_demon_boss_rigged: 472,
  enemy_rat_minion_rigged: 92,
  enemy_mecha_elite_rigged: 310,
  enemy_serpent_boss_rigged: 284,
  prop_crown_imperial: 96,
  prop_coin_star: 54,
  prop_tree_snow: 88,
  prop_axe_golden: 90,
  prop_cottage_house: 74,
  prop_chest_gold: 128,
  prop_bomb_super: 104,
  prop_bonfire_furnace: 162,
  prop_turret_double: 182,
  prop_hammer_golden: 112,
  prop_sword_golden: 88,
}
for (const row of rows) {
  const name = row.name
  const input = readFileSync('assets/models/' + name + '.glb')
  const model = await loader.parseAsync(new Uint8Array(input).buffer, '')
  const g = flatten(model.scene)
  const { position, color, normal } = g.attributes
  const pos = position.array as Float32Array
  const source = Uint32Array.from(g.index!.array)
  const distant = limits[name] ?? (name.startsWith('veh_') ? 262 : 500)
  const near = name === 'enemy_rat_minion_rigged' ? 844 : name === 'enemy_serpent_boss_rigged' ? 748 : 0
  for (const limit of near ? [distant, near] : [distant]) {
    let [idx] = S.simplifyWithAttributes(
      source,
      pos,
      3,
      color.array as Float32Array,
      3,
      [0.045, 0.045, 0.045],
      null,
      Math.min(source.length, limit * 3),
      0.95,
      ['Permissive', 'Prune', 'RegularizeLight'],
    )
    if (idx.length > limit * 3.3) [idx] = S.simplifySloppy(source, pos, 3, null, limit * 3, 0.99)
    const [remap, count] = S.compactMesh(idx)
    if (count >= 65536 || !idx.length || idx.length >= 65536) throw Error(name)
    const out = Buffer.alloc(4 + count * 12 + 2 * idx.length)
    out.writeUInt16LE(count, 0)
    out.writeUInt16LE(idx.length, 2)
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] >= count) continue
      for (let j = 0; j < 3; j++) {
        box[j] = Math.min(box[j], pos[i * 3 + j])
        box[j + 3] = Math.max(box[j + 3], pos[i * 3 + j])
      }
    }
    const scale = 1 / (box[4] - box[1]),
      center = [(box[0] + box[3]) / 2, box[1], (box[2] + box[5]) / 2]
    for (let i = 0; i < remap.length; i++) {
      const t = remap[i]
      if (t >= count) continue
      const start = 4 + t * 12
      for (let j = 0; j < 3; j++) {
        const a = i * 3 + j
        out.writeInt16LE(Math.round((pos[a] - center[j]) * scale * 4096), start + 2 * j)
        out.writeInt8(Math.round(normal.array[a] * 127), start + 6 + j)
        out[start + 9 + j] = Math.round(Math.sqrt(Math.min(1, color.array[a])) * 255)
      }
    }
    for (let i = 0; i < idx.length; i++) out.writeUInt16LE(idx[i], 4 + count * 12 + i * 2)
    const test = unpackLod(new Uint8Array(out).buffer)
    test.computeBoundingBox()
    if (test.boundingBox!.max.y !== 1) throw Error(name)
    if (near && limit === near) {
      row.closeTriangles = idx.length / 3
      row.closeBytes = out.length
      writeFileSync('assets/models/' + name + '.detail.bin', out)
      continue
    }
    row.lod = idx.length / 3
    row.lodBytes = out.length
    const b = g.boundingBox!
    console.log(name, row.lod, Math.round(200 * b.max.x), Math.round(200 * b.max.z), out.length)
    writeFileSync('assets/models/' + name + '.lod', out)
  }
}
writeFileSync('assets/models.json', JSON.stringify(rows, null, 2) + '\n')
