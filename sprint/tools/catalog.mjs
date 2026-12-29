import { readFile, readdir } from 'node:fs/promises'
import { extname, basename } from 'node:path'
const mimes = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.lod': 'application/octet-stream',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}
// The offline mesh pipeline and its provenance tests keep both products in
// assets/models. Only export the exact variants the live scene code draws.
const offlineOnly = new Set([
  'mochi.bin',
  'veh_bus_delivery_12seat.glb',
  'veh_car_hatchback_4seat.glb',
  'veh_car_police_special.glb',
  'veh_car_sedan_4seat.glb',
  'veh_car_suv_6seat.glb',
  'enemy_mecha_elite_rigged.glb',
  'prop_axe_golden.glb',
  'prop_tree_snow.glb',
  'char_shiba_inu_rigged.lod',
  'char_redpanda_biped.lod',
  'char_orange_fox_rigged.lod',
  'char_orange_fox_rigged.glb',
  'prop_rock_boulder.lod',
  'prop_screw_bolt.lod',
  'prop_screw_nut.lod',
  'enemy_serpent_boss_rigged.lod',
])
export async function resources(platform = 'web', audio = true) {
  const assets = []
  const ids = new Set()
  for (const dir of [
    'fonts',
    'models',
    'vfx-ui',
    'matcaps',
    'textures',
    'posters',
    ...(audio ? ['sfx', 'bgm'] : []),
  ]) {
    for (const original of (await readdir('assets/' + dir)).sort()) {
      if (dir === 'models' && offlineOnly.has(original)) continue
      // The original MEOW mesh stays in the project. Export just MEO2 using
      // the same asset id and file extension on all three targets.
      const file = original === 'mochi.meo2' ? 'mochi.bin' : original
      const ext = extname(file)
      if (!mimes[ext] || ext === (platform === 'web' ? '.ttf' : '.woff2')) continue
      const id = dir === 'fonts' ? 'font' : ext === '.lod' ? file : basename(file, ext)
      const path = dir + '/' + file
      const source = dir + '/' + original
      const data = await readFile('assets/' + source)
      if (!data.length || ids.has(id)) throw Error('Empty or colliding asset: ' + path)
      ids.add(id)
      assets.push({ id, file, path, source, dir, ext, data, mime: mimes[ext] })
    }
  }
  return assets
}
export async function browserAssets(audio = true) {
  const rows = await resources('web', audio)
  return Object.fromEntries(
    rows.map((a) => [a.id, 'data:' + a.mime + ';base64,' + a.data.toString('base64')]),
  )
}

// Keep asset text and executable code separate in the playable and QA pages.
// Base64 cannot contain an HTML close tag. Refuse unexpected application IDs.
export function embedAssets(catalog) {
  return Object.entries(catalog)
    .map(([id, url]) => {
      if (!/^[a-z0-9_.-]+$/i.test(id) || !/^data:[^<>]+;base64,[a-z0-9+/=]+$/i.test(url))
        throw Error('Bad offline asset ' + id)
      return '<script type="application/octet-stream" data-asset="' + id + '">' + url + '</script>'
    })
    .join('\n')
}
