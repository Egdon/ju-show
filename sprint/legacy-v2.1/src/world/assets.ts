import * as T from 'three'
import { readMascot, type MascotKit } from './mascot'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { MeshoptDecoder } from '../../node_modules/meshoptimizer/meshopt_decoder_reference.js'
import { flatten, unpackLod } from './mesh'
import { images, setFont } from '../paint'
import type { ModeId, Bucket, Quality } from '../core/types'

export type Platform = 'web' | 'wx' | 'tt'
export type Catalog = Record<string, string>
export const matcaps = [
  '',
  '01_24k_gold',
  '02_candy_red',
  '03_candy_blue',
  '04_candy_yellow',
  '05_candy_emerald',
  '06_candy_purple',
  '07_royal_jewel',
  '08_frost_acrylic',
  '09_toon_fur_orange',
  '10_dark_steel',
].map((s) => 'matcap_' + s)
const core = [
  'char_kenney_cat',
  'prop_coin_star',
  'prop_crown_imperial',
  'prop_chest_gold',
  'prop_cottage_house',
]
export const groups: Record<ModeId | 'home', string[]> = {
  home: [],
  gate: [
    'enemy_rat_minion_rigged',
    'enemy_mecha_elite_rigged',
    'enemy_demon_boss_rigged',
    'char_kenney_tiger',
  ],
  harvest: [
    'enemy_rat_minion_rigged',
    'prop_axe_golden',
    'prop_tree_snow',
    'prop_turret_double',
    'prop_bonfire_furnace',
    'char_shiba_inu_rigged',
  ],
  screw: ['prop_screw_bolt', 'prop_screw_nut', 'char_redpanda_biped'],
  bus: [
    'veh_bus_delivery_12seat',
    'veh_car_hatchback_4seat',
    'veh_car_police_special',
    'veh_car_sedan_4seat',
    'veh_car_suv_6seat',
  ],
  rescue: ['enemy_serpent_boss_rigged', 'prop_bomb_super', 'prop_rock_boulder', 'char_orange_fox_rigged'],
  tower: [
    'enemy_demon_boss_rigged',
    'enemy_rat_minion_rigged',
    'enemy_mecha_elite_rigged',
    'prop_sword_golden',
    'prop_hammer_golden',
    'prop_axe_golden',
  ],
}
export function decoderCompat() {
  // The packed glTF JSON uses ASCII keys and escaped Unicode. Some mini-game
  // runtimes omit TextDecoder. Implement the UTF-8 path needed by GLTFLoader.
  if (typeof TextDecoder === 'undefined')
    (globalThis as any).TextDecoder = class {
      decode(input?: ArrayBuffer | ArrayBufferView) {
        if (!input) return ''
        const a = ArrayBuffer.isView(input)
          ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
          : new Uint8Array(input)
        let s = ''
        for (let i = 0; i < a.length;) {
          const c = a[i++]
          if (c < 128) {
            s += String.fromCharCode(c)
            continue
          }
          const count = c < 224 ? 1 : c < 240 ? 2 : 3
          let cp = c & (63 >> count)
          for (let j = 0; j < count; j++) cp = cp * 64 + (a[i++] & 63)
          s += String.fromCodePoint(cp)
        }
        return s
      }
    }
}
export async function loadRealGLB(data: ArrayBuffer) {
  decoderCompat()
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.parseAsync(data, '')
  gltf.scene.updateMatrixWorld(true)
  return gltf
}
export async function registerImperialFont(url: string, api: any) {
  if (!url) return false
  try {
    if (api?.loadFont) {
      const name = api.loadFont(url)
      if (!name) return false
      setFont(name)
    } else if (typeof FontFace !== 'undefined') {
      const font = new FontFace('ImperialOblique', 'url("' + url + '")')
      await font.load()
      document.fonts.add(font)
      setFont('ImperialOblique')
    } else return false
    return true
  } catch {
    return false
  }
}
export function readBytes(api: any, url: string): Promise<ArrayBuffer> {
  if (!url) return Promise.reject(Error('Resource unavailable'))
  if (url.startsWith('data:')) {
    const raw = atob(url.slice(url.indexOf(',') + 1))
    const out = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
    return Promise.resolve(out.buffer)
  }
  return new Promise((resolve, reject) => {
    if (!api?.getFileSystemManager) {
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then(resolve, reject)
      return
    }
    api.getFileSystemManager().readFile({
      filePath: url,
      success: (r: any) =>
        resolve(r.data instanceof ArrayBuffer ? r.data : new Uint8Array(r.data).slice().buffer),
      fail: reject,
    })
  })
}
export function playName(s: string) {
  return s
    .toLowerCase()
    .split('|')
    .pop()!
    .replace(/^(rat|snake|fox|dog)_/, '')
    .replace(/[- ._]/g, '')
}
export class AnimatedActor {
  readonly root = new T.Group()
  private mixer: T.AnimationMixer
  private actions = new Map<string, T.AnimationAction>()
  private current?: T.AnimationAction
  constructor(gltf: GLTF, anchor: number[], height: number, tint?: T.ColorRepresentation) {
    const obj = clone(gltf.scene)
    const socket = new T.Group()
    this.root.add(socket)
    socket.add(obj)
    socket.position.fromArray(anchor)
    socket.scale.setScalar(anchor[3])
    this.root.scale.setScalar(height)
    this.root.name = 'Actor'
    this.mixer = new T.AnimationMixer(obj)
    obj.traverse((m) => {
      if (!(m instanceof T.Mesh)) return
      if (m instanceof T.SkinnedMesh) m.frustumCulled = false
      const template = m.material as T.MeshStandardMaterial
      const col = template.color.clone()
      if (tint !== undefined) col.multiply(new T.Color(tint))
      m.material = new T.MeshPhongMaterial({
        name: template.name,
        color: col,
        shininess: 21,
        specular: 0x2d292b,
        vertexColors: template.vertexColors,
        side: template.side,
      })
    })
    for (const a of gltf.animations) this.actions.set(playName(a.name), this.mixer.clipAction(a))
    this.action('idle', 0)
  }
  action(name: string, fade = 0.16, loop = true) {
    const key = playName(name)
    const alias: Record<string, string> = {
      hit: 'hitreact',
      run: 'gallop',
      wave: 'gesturepositive',
      jump: 'gallopjump',
      attack: 'punch',
      happy: 'dance',
    }
    const next =
      this.actions.get(key) ??
      this.actions.get(alias[key]) ??
      (key === 'run' ? this.actions.get('walk') : undefined)
    if (!next || (next === this.current && next.isRunning())) return
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1)
    next.setLoop(loop ? T.LoopRepeat : T.LoopOnce, loop ? Infinity : 1)
    next.clampWhenFinished = !loop
    if (this.current && this.current !== next) this.current.crossFadeTo(next, Math.max(0.016, fade), false)
    next.play()
    this.current = next
  }
  tick(dt: number) {
    if (this.root.visible) this.mixer.update(dt)
  }
  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot() as T.Object3D)
    this.actions.clear()
  }
}
type ModelData = { model: GLTF; geo: T.BufferGeometry; low: T.BufferGeometry }
export class AssetBank {
  mascot?: MascotKit
  private heroReady?: Promise<void>
  readonly cache = new Map<string, ModelData>()
  private reduced = new Map<string, T.BufferGeometry>()
  private obsolete = false
  private queue = new Map<string, Promise<void>>()
  readonly globalPool = new Map<number, T.Texture>()
  readonly url: (id: string) => string
  constructor(
    readonly catalog: Catalog,
    readonly api: any,
    readonly read = readBytes,
  ) {
    this.url = (id: string) => catalog[id] || ''
  }
  private async image(id: string, src: string) {
    if (!src) return
    const img = this.api?.createImage ? this.api.createImage() : new Image()
    await new Promise<void>((resolve) => {
      img.onload = () => {
        img.onload = img.onerror = null
        const mat = matcaps.indexOf(id)
        if (mat > 0) {
          const tex = new T.Texture(img)
          tex.colorSpace = T.SRGBColorSpace
          tex.needsUpdate = true
          this.globalPool.set(mat, tex)
        } else images[id] = img
        resolve()
      }
      img.onerror = () => {
        img.onload = img.onerror = null
        resolve()
      }
      img.src = src
    })
  }
  async art() {
    const list = Object.entries(this.catalog).filter(
      ([id]) => id !== 'ui_tap_crisp' && /^(ui_|icon_|vfx_|matcap_|thumb_|poster_)/.test(id),
    )
    await Promise.all([
      registerImperialFont(this.url('font'), this.api),
      ...list.map(([id, path]) => this.image(id, path)),
    ])
  }
  private async load(id: string) {
    const [model, data] = await Promise.all([
      this.read(this.api, this.url(id)).then(loadRealGLB),
      this.url(id + '.lod') ? this.read(this.api, this.url(id + '.lod')) : undefined,
    ])
    const geo = flatten(model.scene),
      low = data ? unpackLod(data) : geo
    if (!this.obsolete) this.cache.set(id, { model, geo, low })
  }
  private readonly requiredLists = new Map<string, string[]>()
  private ids(mode: ModeId | 'home', quality: Quality) {
    const key = mode + quality
    const cached = this.requiredLists.get(key)
    if (cached) return cached
    const list = [...core, ...groups[mode]]
    if (this.url('hero_emperor_cat')) list.push('hero_emperor_cat')
    const included =
      quality === 'low' ? list.filter((id) => !id.startsWith('char_') || id === 'char_kenney_cat') : list
    this.requiredLists.set(key, included)
    return included
  }
  private compact(id: string, quality: Quality, mode: ModeId | 'home') {
    if (quality !== 'low' || !this.url(id + '.lod') || core.includes(id)) return false
    if (id === 'enemy_rat_minion_rigged' && mode === 'harvest' && !this.url(id + '.detail')) return false
    if (
      id === 'prop_screw_bolt' ||
      id === 'prop_screw_nut' ||
      id === 'prop_rock_boulder' ||
      (id === 'enemy_serpent_boss_rigged' && !this.url(id + '.detail')) ||
      id === 'hero_emperor_cat'
    )
      return false
    return true
  }
  private detail(id: string, mode: ModeId | 'home') {
    if (!this.url(id + '.detail')) return false
    return (
      (mode === 'harvest' && id === 'enemy_rat_minion_rigged') ||
      (mode === 'rescue' && id === 'enemy_serpent_boss_rigged')
    )
  }
  private compactLoad(id: string, path: string) {
    if (this.reduced.has(id)) return
    if (!this.queue.has(path)) {
      this.queue.set(
        path,
        this.read(this.api, this.url(path))
          .then((data) => {
            if (!this.obsolete) this.reduced.set(id, unpackLod(data))
          })
          .finally(() => this.queue.delete(path)),
      )
    }
    return this.queue.get(path)
  }
  ready(mode: ModeId | 'home', quality: Quality) {
    if (this.url('mochi') && !this.mascot) return false
    return this.ids(mode, quality).every(
      (id) =>
        this.cache.has(id) ||
        (this.compact(id, quality, mode) &&
          this.reduced.has(id) &&
          (!this.detail(id, mode) || this.reduced.has(id + '.detail'))),
    )
  }
  async ensure(mode: ModeId | 'home', quality: Quality = 'high') {
    if (this.obsolete) throw Error('Inactive asset bank')
    if (!this.mascot && this.url('mochi')) {
      this.heroReady ??= this.read(this.api, this.url('mochi'))
        .then((data) => {
          if (!this.obsolete) this.mascot = readMascot(data)
        })
        .finally(() => {
          this.heroReady = undefined
        })
      await this.heroReady
    }
    await Promise.all(
      this.ids(mode, quality).map((id) => {
        if (this.cache.has(id)) return
        const compact = this.compact(id, quality, mode)
        if (compact) {
          const light = this.compactLoad(id, id + '.lod')
          if (this.detail(id, mode))
            return Promise.all([light, this.compactLoad(id + '.detail', id + '.detail')])
          return light
        }
        if (!this.queue.has(id))
          this.queue.set(
            id,
            this.load(id).finally(() => this.queue.delete(id)),
          )
        return this.queue.get(id)
      }),
    )
  }
  geometry(id: string, lod = false) {
    const item = this.cache.get(id)
    if (item) return lod ? item.low : item.geo
    const light = (!lod && this.reduced.get(id + '.detail')) || this.reduced.get(id)
    if (light) return light
    throw Error('Unloaded mesh ' + id)
  }
  actor(id: string, height = 1, tint?: T.ColorRepresentation) {
    const item = this.cache.get(id)
    if (!item) throw Error('Unloaded actor ' + id)
    return new AnimatedActor(item.model, item.geo.userData.anchor, height, tint)
  }
  releaseExcept(mode?: ModeId | 'home') {
    const keep = mode ? [...core, ...groups[mode], 'hero_emperor_cat'] : []
    for (const [id, mesh] of this.reduced)
      if (!keep.includes(id.split('.')[0]) || this.cache.has(id.split('.')[0])) {
        mesh.dispose()
        this.reduced.delete(id)
      }
    for (const [id, data] of this.cache) {
      if (keep.includes(id)) continue
      data.geo.dispose()
      data.low.dispose()
      data.model.scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
        if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
      })
      this.cache.delete(id)
    }
  }
  dispose() {
    this.obsolete = true
    this.mascot?.high.dispose()
    this.mascot?.low.dispose()
    this.mascot = undefined
    this.releaseExcept()
    this.requiredLists.clear()
    for (const tx of this.globalPool.values()) tx.dispose()
    this.globalPool.clear()
    for (const id in images) delete images[id]
  }
}
export function applyMatcap(
  bank: AssetBank | undefined,
  index: number,
  color: T.ColorRepresentation,
  vertexColors = false,
  blend = 1,
) {
  const map = bank?.globalPool.get(index)
  if (!map) return new T.MeshPhongMaterial({ color, vertexColors, shininess: index === 1 ? 80 : 25 })
  const mat = new T.MeshMatcapMaterial({ color, matcap: map, vertexColors })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'diffuseColor.rgb * matcapColor.rgb',
      'diffuseColor.rgb * mix(vec3(1.0),matcapColor.rgb * 1.35,' + blend.toFixed(3) + ')',
    )
  }
  mat.customProgramCacheKey = () => String(blend)
  return mat
}
export function bucketTexture(kind: Bucket, col: T.Color) {
  if (kind === 'gold') return 1
  if (kind === 'jewel') return 7
  if (kind === 'acrylic') return 8
  if (kind === 'matte') return 10
  const { h } = col.getHSL({ h: 0, s: 0, l: 0 })
  return h < 0.05 || h > 0.88 ? 2 : h < 0.205 ? 4 : h < 0.48 ? 5 : h < 0.7 ? 3 : 6
}
