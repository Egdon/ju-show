import { decodeTemplates, fromTemplate, type Templates } from './templates'
import * as T from 'three'
import { finishMascot, readMascot, type MascotKit } from './mascot'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { MeshoptDecoder } from '../../node_modules/meshoptimizer/meshopt_decoder_reference.js'
import { flatten, unpackLod } from './mesh'
import { disposeHero, heroAtlas, heroModel, prepareHero, type HeroAsset } from './hero'
import { Materials, shared } from './lifetime'
import { images, setFont } from '../paint'
import type { ModeId, Bucket, Quality } from '../core/types'

export type Platform = 'web' | 'wx' | 'tt'
export type Catalog = Record<string, string>
const anisotropyFor: Record<Quality, number> = { low: 1, med: 2, high: 4 }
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
  '',
].map((s) => (s ? 'matcap_' + s : ''))
const core = ['prop_coin_star', 'prop_crown_imperial', 'prop_chest_gold', 'prop_cottage_house']
export const groups: Record<ModeId | 'home', string[]> = {
  home: [],
  gate: ['enemy_rat_minion_rigged', 'enemy_mecha_elite_rigged', 'enemy_demon_boss_rigged'],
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
  rescue: ['enemy_serpent_boss_rigged', 'prop_bomb_super', 'prop_rock_boulder'],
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
    const payload = url.slice(url.indexOf(',') + 1)
    const bytes = Uint8Array as typeof Uint8Array & { fromBase64?(s: string): Uint8Array<ArrayBuffer> }
    if (bytes.fromBase64) return Promise.resolve(bytes.fromBase64(payload).buffer)
    const raw = atob(payload)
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
  constructor(gltf: AnimationSource, anchor: number[], height: number, tint?: T.ColorRepresentation) {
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
type AnimationSource = Pick<GLTF, 'scene' | 'animations'>
type ModelData = { model: AnimationSource; geo: T.BufferGeometry; low: T.BufferGeometry }
type Requirement = { id: string; compact: boolean; detail?: string }
export class AssetBank {
  readonly materials = new Materials()
  // The slots are semantic (not per seed/level). A geometry is replaced on
  // a view or season change, never accumulated in a history of levels.
  private tower?: Templates
  dario?: Templates
  private darioLoad?: Promise<void>
  private generation = 0
  private async loadTower() {
    const id = 'tower_fixtures',
      url = this.url(id)
    if (!url || this.tower) return
    if (!this.queue.has(id)) {
      const generation = this.generation
      this.queue.set(
        id,
        this.read(this.api, url)
          .then((bytes) => {
            if (!this.obsolete && generation === this.generation) this.tower = decodeTemplates(bytes)
          })
          .catch(() => {
            /* Optimisation only. Generate the real layout on a miss. */
          })
          .finally(() => this.queue.delete(id)),
      )
    }
    await this.queue.get(id)
  }
  private fixtures = new Map<string, { version: string; mesh: T.BufferGeometry }>()
  fixture(slot: string, version: string, build: () => T.BufferGeometry) {
    const current = this.fixtures.get(slot)
    if (current?.version === version) return current.mesh
    const actor = slot.startsWith('dario:')
    const row = actor ? this.dario?.get(version) : this.tower?.get(slot + '/' + version)
    const mesh = shared(row ? fromTemplate(row, actor ? 'dario' : 'tower_fixtures') : build())
    current?.mesh.dispose()
    this.fixtures.set(slot, { version, mesh })
    return mesh
  }
  trim() {
    for (const { mesh } of this.fixtures.values()) mesh.dispose()
    this.fixtures.clear()
    this.tower = undefined
    this.generation++
  }
  releaseGPU() {
    this.trim()
    this.materials.dispose()
    this.mascot?.high.dispose()
    this.mascot?.low.dispose()
    this.mascot = undefined
    this.releaseExcept()
    for (const tx of this.globalPool.values()) {
      tx.dispose()
      tx.needsUpdate = true
    }
    // Retain decoded PNGs for a fast resume, discard all GPU samplers.
    for (const tx of this.textures.values()) tx.dispose()
    this.textures.clear()
  }
  mascot?: MascotKit
  // The skinned captain of the gate run. It loads with that mode only, and a
  // failure leaves the plush cat in charge.
  hero?: HeroAsset
  // The parsed captain between two visits of the gate, with its GPU copies freed.
  private heroParked?: HeroAsset
  private heroLoad?: Promise<void>
  private heroFailed = false
  private heroWanted = false
  // Cleared by a WebGL 1 renderer. The skinning shader of three r160 needs
  // GLSL 3, so the plush cat stays on those devices.
  skinning = true
  private wantsHero(mode: ModeId | 'home') {
    return (
      mode === 'gate' &&
      this.skinning &&
      !this.heroFailed &&
      !!this.url(heroModel) &&
      !!this.url(heroAtlas)
    )
  }
  private loadHero() {
    this.heroWanted = true
    const parked = this.heroParked
    this.heroLoad ??= Promise.all([
      parked ? undefined : this.read(this.api, this.url(heroModel)),
      this.image(heroAtlas, this.url(heroAtlas)),
    ])
      .then(async ([data]) => {
        const gltf = data && (await loadRealGLB(data))
        // The player may have left the gate while this was decoding.
        if (this.obsolete || !this.heroWanted) return this.releaseHero(true)
        // Leaving and coming back drops the picture, so ask for it again.
        await this.image(heroAtlas, this.url(heroAtlas))
        const atlas = this.texture(heroAtlas)
        if (!atlas) throw Error('The atlas did not decode')
        this.hero = gltf ? prepareHero(gltf, atlas) : { ...parked!, atlas }
        this.heroParked = undefined
      })
      .catch((error) => {
        this.heroFailed = true
        this.releaseHero()
        console.warn('Hero unavailable:', error instanceof Error ? error.message : 'n/a')
      })
      .finally(() => {
        this.heroLoad = undefined
      })
    return this.heroLoad
  }
  // Leaving the gate frees the atlas and every GPU copy. Like the plush mochi,
  // the parsed model and its clips stay for the next visit, which saves reading
  // and decoding them again each time. A memory warning (keep false) drops them.
  private releaseHero(keep = false) {
    this.heroWanted = false
    // dispose() only frees GPU resources, the arrays stay good for a new upload
    if (this.hero) disposeHero(this.hero)
    this.heroParked = keep ? (this.hero ?? this.heroParked) : undefined
    this.hero = undefined
    for (const [key, tx] of this.textures)
      if (key.startsWith(heroAtlas + '/')) {
        tx.dispose()
        this.textures.delete(key)
      }
    this.surfaceImages.delete(heroAtlas)
    this.decodedImages.delete(heroAtlas)
  }
  private readonly decodedImages = new Set<string>()
  private readonly loadingImages = new Map<string, Promise<void>>()
  private mascotLoad?: Promise<void>
  readonly cache = new Map<string, ModelData>()
  private reduced = new Map<string, T.BufferGeometry>()
  private obsolete = false
  private queue = new Map<string, Promise<void>>()
  readonly globalPool = new Map<number, T.Texture>()
  private readonly surfaceImages = new Map<string, HTMLImageElement>()
  private readonly textures = new Map<string, T.Texture>()
  private qualityTier: Quality = 'high'
  readonly url: (id: string) => string
  constructor(
    readonly catalog: Catalog,
    readonly api: any,
    readonly read = readBytes,
  ) {
    this.url = (id: string) => catalog[id] || ''
  }
  setQuality(quality: Quality) {
    if (this.qualityTier === quality) return
    this.qualityTier = quality
    const level = anisotropyFor[quality]
    for (const [key, tx] of this.textures) {
      if (key.startsWith('tex_contact_shadow/')) continue
      if (tx.anisotropy !== level) {
        tx.anisotropy = level
        tx.needsUpdate = true
      }
    }
  }
  texture(id: string, repeatX = 1, repeatY = 1, quality = this.qualityTier): T.Texture | null {
    const image = this.surfaceImages.get(id)
    if (!image) return null
    const key = id + '/' + repeatX + '/' + repeatY
    const cached = this.textures.get(key)
    if (cached) return cached
    // Three r160 deduplicates GL uploads by Source. Clones share the pixels
    // but keep independent UV transforms for e.g. long planks and short rails.
    const base = repeatX === 1 && repeatY === 1
    const tx = base ? new T.Texture(image) : this.texture(id, 1, 1, quality)!.clone()
    const level = anisotropyFor[quality]
    tx.name = id
    tx.colorSpace = id.endsWith('_albedo') ? T.SRGBColorSpace : T.NoColorSpace
    if (id === heroAtlas) {
      // glTF coordinates start at the top left and the charts never tile.
      tx.flipY = false
      tx.anisotropy = level
    } else if (id !== 'tex_contact_shadow') {
      tx.wrapS = tx.wrapT = T.RepeatWrapping
      tx.anisotropy = level
      tx.repeat.set(repeatX, repeatY)
    }
    tx.needsUpdate = true
    this.textures.set(key, shared(tx))
    return tx
  }
  private image(id: string, src: string) {
    if (!src || this.decodedImages.has(id)) return
    if (!this.loadingImages.has(id)) {
      this.loadingImages.set(
        id,
        this.readImage(id, src).finally(() => this.loadingImages.delete(id)),
      )
    }
    return this.loadingImages.get(id)
  }
  private async readImage(id: string, src: string) {
    if (!src) return
    const img = this.api?.createImage ? this.api.createImage() : new Image()
    await new Promise<void>((resolve) => {
      img.onload = () => {
        img.onload = img.onerror = null
        if (this.obsolete) {
          resolve()
          return
        }
        this.decodedImages.add(id)
        const mat = matcaps.indexOf(id)
        if (mat > 0) {
          const tex = new T.Texture(img)
          tex.colorSpace = T.SRGBColorSpace
          tex.needsUpdate = true
          this.globalPool.set(mat, shared(tex))
        } else if (id.startsWith('tex_')) {
          this.surfaceImages.set(id, img)
          this.texture(id)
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
      ([id, path]) =>
        !path.startsWith('subpackages/') &&
        !id.includes(':') &&
        id !== heroAtlas &&
        id !== 'ui_tap_crisp' &&
        /^(ui_|icon_|vfx_|matcap_|tex_|thumb_|poster_)/.test(id),
    )
    await Promise.all([
      registerImperialFont(this.url('font'), this.api),
      ...list.map(([id, path]) => this.image(id, path)),
    ])
  }
  async featureArt(mode: ModeId | 'home') {
    if (mode === 'home' || !this.api) return
    const root = 'subpackages/' + mode + '/'
    await Promise.all(
      Object.entries(this.catalog)
        .filter(
          ([id, url]) =>
            url.startsWith(root) &&
            /^(?:\w+:)?(?:vfx_|ui_|icon_|tex_)/.test(id) &&
            /\.(png|jpg|webp)$/.test(url),
        )
        .map(([id, url]) => this.image(id.split(':').pop()!, url)),
    )
  }
  private async load(id: string) {
    const [model, data] = await Promise.all([
      this.read(this.api, this.url(id)).then(loadRealGLB),
      this.url(id + '.lod') ? this.read(this.api, this.url(id + '.lod')) : undefined,
    ])
    const geo = shared(flatten(model.scene)),
      low = data ? shared(unpackLod(data)) : geo
    // The source hardware uses palette lookups instead of a surface unwrap.
    // Project each hard face independently in the normalized bind pose.
    if (id === 'prop_screw_nut' || id === 'prop_screw_bolt') {
      const { position: p, normal: n } = geo.attributes
      const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
      for (let i = 0; i < p.count; i++) {
        const nx = Math.abs(n.getX(i)),
          ny = Math.abs(n.getY(i)),
          nz = Math.abs(n.getZ(i))
        const top = ny > nx && ny > nz
        uv.setXY(
          i,
          0.5 + (top || nz > nx ? p.getX(i) : p.getZ(i)) * 0.44,
          top ? 0.5 - p.getZ(i) * 0.44 : 0.06 + p.getY(i) * 0.88,
        )
      }
      geo.setAttribute('uv', uv)
    }
    // Drop parser caches, binary chunks and intermediate render scenes.
    const { scene, animations } = model
    scene.traverse((o) => {
      if (o instanceof T.Mesh) shared(o.geometry)
    })
    if (!this.obsolete) this.cache.set(id, { model: { scene, animations }, geo, low })
  }
  private readonly requiredLists = new Map<string, Requirement[]>()
  private requirements(mode: ModeId | 'home', quality: Quality) {
    const key = mode + quality
    const cached = this.requiredLists.get(key)
    if (cached) return cached
    const list = [...core, ...groups[mode]]
    const included = quality === 'low' ? list.filter((id) => !id.startsWith('char_')) : list
    const plan = included.map((id) => ({
      id,
      compact: this.compact(id, quality, mode),
      detail: this.detail(id, mode) ? id + '.detail' : undefined,
    }))
    this.requiredLists.set(key, plan)
    return plan
  }
  private compact(id: string, quality: Quality, mode: ModeId | 'home') {
    if (id === 'enemy_serpent_boss_rigged' && quality === 'low' && this.url(id + '.detail')) return true
    if (!this.url(id + '.lod')) return false
    if (
      !this.url(id) ||
      id === 'enemy_mecha_elite_rigged' ||
      id.startsWith('veh_') ||
      id === 'prop_axe_golden' ||
      id === 'prop_tree_snow'
    )
      return true
    if (id === 'enemy_rat_minion_rigged' && mode !== 'harvest') return true
    if (
      (quality !== 'low' &&
        !(quality === 'med' && id === 'enemy_rat_minion_rigged' && this.url(id + '.detail'))) ||
      core.includes(id)
    )
      return false
    if (id === 'enemy_rat_minion_rigged' && mode === 'harvest' && !this.url(id + '.detail')) return false
    if (
      id === 'prop_screw_bolt' ||
      id === 'prop_screw_nut' ||
      id === 'prop_rock_boulder' ||
      (id === 'enemy_serpent_boss_rigged' && !this.url(id + '.detail'))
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
  private compactLoad(id: string, path: string, mode: ModeId | 'home') {
    if (this.reduced.has(id)) return
    if (!this.queue.has(path)) {
      this.queue.set(
        path,
        this.read(this.api, this.url(mode + ':' + path) || this.url(path))
          .then((data) => {
            if (!this.obsolete) this.reduced.set(id, shared(unpackLod(data)))
          })
          .finally(() => this.queue.delete(path)),
      )
    }
    return this.queue.get(path)
  }
  ready(mode: ModeId | 'home', quality: Quality) {
    if (this.url('dario') && !this.dario) return false
    if (this.url('mochi') && !this.mascot) return false
    if (this.wantsHero(mode) && !this.hero) return false
    // The catalog and LOD choices are fixed for the lifetime of this bank.
    // Only residency changes while drawing, including after a memory warning.
    for (const { id, compact, detail } of this.requirements(mode, quality)) {
      if (this.cache.has(id) && !(compact && detail)) continue
      if (!compact || (detail && !this.reduced.has(detail))) return false
      if (!this.reduced.has(id) && !(detail && id === 'enemy_serpent_boss_rigged')) return false
    }
    return true
  }
  async ensure(mode: ModeId | 'home', quality: Quality = 'high') {
    if (this.obsolete) throw Error('Inactive asset bank')
    this.setQuality(quality)
    const pending: (Promise<void> | undefined)[] = []
    if (!this.dario && this.url('dario')) {
      this.darioLoad ??= this.read(this.api, this.url('dario'))
        .then((bytes) => {
          if (this.obsolete) return
          const models = decodeTemplates(bytes)
          for (const key of ['high', 'med', 'low', 'mini', 'tiny'])
            if (!models.has(key)) throw Error('Missing Dario mesh: ' + key)
          this.dario = models
        })
        .finally(() => { this.darioLoad = undefined })
      pending.push(this.darioLoad)
    }
    if (mode === 'tower' && quality === 'low') pending.push(this.loadTower())
    if (!this.mascot && this.url('mochi')) {
      this.mascotLoad ??= this.read(this.api, this.url('mochi'))
        .then((data) => {
          if (!this.obsolete) {
            this.mascot = readMascot(data)
            finishMascot(this.mascot)
            shared(this.mascot.high)
            shared(this.mascot.low)
          }
        })
        .finally(() => {
          this.mascotLoad = undefined
        })
      pending.push(this.mascotLoad)
    }
    if (this.wantsHero(mode) && !this.hero) pending.push(this.loadHero())
    for (const { id, compact, detail } of this.requirements(mode, quality)) {
      // The close silhouette needed for memory-pressure demotion can load
      // alongside its GLB, the mascot, and the level's independent props.
      if (detail) pending.push(this.compactLoad(detail, detail, mode))
      if (this.cache.has(id) && !(compact && detail)) continue
      if (compact) {
        if (id !== 'enemy_serpent_boss_rigged') pending.push(this.compactLoad(id, id + '.lod', mode))
        continue
      }
      if (!this.queue.has(id)) this.queue.set(id, this.load(id).finally(() => this.queue.delete(id)))
      pending.push(this.queue.get(id))
    }
    await Promise.all(pending)
  }
  geometry(id: string, lod = false, quality?: Quality) {
    if (!lod && quality && (quality === 'low' || (quality === 'med' && id === 'enemy_rat_minion_rigged'))) {
      const detail = this.reduced.get(id + '.detail')
      if (detail) return detail
    }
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
  transition(mode: ModeId | 'home', quality: Quality) {
    this.setQuality(quality)
    this.releaseExcept(mode, quality, true)
  }
  releaseExcept(mode?: ModeId | 'home', quality?: Quality, warm = false) {
    if (mode !== 'gate') this.releaseHero(warm)
    const keep = mode ? [...core, ...groups[mode]] : []
    // A fixed set of compact shapes costs less than rebuilding the parser,
    // JS objects and GL buffers on every visit. Evict all on memory pressure.
    if (warm) keep.push('prop_screw_bolt', 'prop_screw_nut', 'prop_rock_boulder')
    for (const [id, mesh] of this.reduced)
      if (
        !warm &&
        (!keep.includes(id.split('.')[0]) ||
          (this.cache.has(id.split('.')[0]) &&
            !(mode && quality && this.compact(id.split('.')[0], quality, mode))))
      ) {
        mesh.dispose()
        this.reduced.delete(id)
      }
    for (const [id, data] of this.cache) {
      if (
        keep.includes(id) &&
        !(mode && quality && this.compact(id, quality, mode) && this.reduced.has(id + '.detail'))
      )
        continue
      data.geo.dispose()
      if (data.low !== data.geo) data.low.dispose()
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
    this.dario = undefined
    this.trim()
    this.materials.dispose()
    this.decodedImages.clear()
    this.loadingImages.clear()
    this.mascot?.high.dispose()
    this.mascot?.low.dispose()
    this.mascot = undefined
    this.releaseExcept()
    this.requiredLists.clear()
    for (const tx of this.globalPool.values()) tx.dispose()
    this.globalPool.clear()
    for (const tx of this.textures.values()) tx.dispose()
    this.textures.clear()
    this.surfaceImages.clear()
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
  function build(): T.Material {
    const map = bank?.globalPool.get(index)
    if (!map) return new T.MeshPhongMaterial({ color, vertexColors, shininess: index === 1 ? 80 : 25 })
    const mat = new T.MeshMatcapMaterial({ color, matcap: map, vertexColors })
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        'diffuseColor.rgb * matcapColor.rgb',
        'diffuseColor.rgb * mix(vec3(1.0),matcapColor.rgb,' + blend.toFixed(3) + ')',
      )
    }
    mat.customProgramCacheKey = () => String(blend)
    return mat
  }
  return bank
    ? bank.materials.immutable(
        'matcap:' +
          index +
          ':' +
          new T.Color(color).getHexString() +
          ':' +
          Number(vertexColors) +
          ':' +
          blend +
          ':' +
          Number(bank.globalPool.has(index)),
        build,
      )
    : build()
}
export function bucketTexture(kind: Bucket, col: T.Color) {
  if (kind === 'gold') return 1
  if (kind === 'jewel') return 7
  if (kind === 'acrylic') return 8
  if (kind === 'matte') return 8
  const { h } = col.getHSL({ h: 0, s: 0, l: 0 })
  return h < 0.05 || h > 0.88 ? 2 : h < 0.205 ? 4 : h < 0.48 ? 5 : h < 0.7 ? 3 : 6
}
