import { owned, shared } from './lifetime'
import { kitten, type Detail } from './kittens'
import { contactShadows } from './shadows'
import { softMatte, surface, type SurfaceOptions } from './stylized'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createCat } from './cat'
import { createHero } from './hero'
import { createDario, darioMesh } from './dario'
import type { Stage, Quality, Bucket, SurfaceKind, VisualTheme } from '../core/types'
import { AnimatedActor, AssetBank, applyMatcap, bucketTexture } from './assets'
export class Kit implements Stage {
  readonly scene = new T.Scene()
  readonly actors = new Map<T.Group, AnimatedActor>()
  readonly stagePool = new Map<string, T.Material>()
  // Teardown of per scene animation state (mixers, skeletons).
  readonly retire = new Set<() => void>()
  skin = 0
  dusk = 0
  private readonly leases = new Set<T.Material>()
  lease<M extends T.Material>(key: string, make: () => M) {
    const m = this.bank?.materials.borrow(key, make) ?? shared(make())
    this.leases.add(m)
    return m
  }
  readonly group = new T.Group()
  readonly camera = new T.PerspectiveCamera(50, 1, 8, 8500)
  private readonly materials = new Map<string, T.MeshPhongMaterial>()
  private readonly geometries = new Map<string, T.BufferGeometry>()
  private readonly temp = new T.Vector3()
  get skinning() {
    return this.bank?.skinning !== false
  }
  constructor(
    readonly width = 720,
    readonly height = 1280,
    readonly stretch = 1,
    readonly quality: Quality = 'high',
    readonly bank?: AssetBank,
    public theme: VisualTheme = 'vinyl',
  ) {
    this.scene.add(this.group)
    this.angle(0, 0)
  }
  angle(yaw: number, pitch: number, distance = 1330) {
    const a = T.MathUtils.degToRad(yaw),
      b = T.MathUtils.degToRad(pitch)
    const cam = this.camera
    cam.aspect = this.width / this.height
    cam.fov = 2 * T.MathUtils.radToDeg(Math.atan((this.height * 0.5) / distance))
    cam.position.set(
      distance * Math.sin(a) * Math.cos(b),
      distance * Math.sin(b),
      distance * Math.cos(a) * Math.cos(b),
    )
    cam.lookAt(0, 0, 0)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  point(x: number, y: number, z = 0) {
    const eye = this.camera.position
    const v = new T.Vector3((2 * (x - 360) * this.stretch) / this.width, (2 * (640 - y)) / this.height, 0.1)
    v.unproject(this.camera).sub(eye)
    return v.multiplyScalar((z - eye.z) / v.z).add(eye)
  }
  project(p: T.Vector3, out?: { x: number; y: number }) {
    const v = this.temp.copy(p).project(this.camera)
    const x = 360 + (v.x * this.width) / (2 * this.stretch),
      y = 640 - v.y * this.height * 0.5
    if (out) {
      out.x = x
      out.y = y
      return out
    }
    return { x, y }
  }
  private material(c: T.ColorRepresentation) {
    const k = c instanceof T.Color ? '#' + c.getHexString() : String(c)
    let m = this.materials.get(k)
    if (!m) {
      m = this.lease('matte:' + k, () => softMatte(c))
      this.materials.set(k, m)
    }
    return m
  }
  private getShape(key: string, make: () => T.BufferGeometry) {
    let g = this.geometries.get(key)
    if (!g) {
      g = make()
      this.geometries.set(key, g)
    }
    return g
  }
  box(w: number, h: number, d: number, col: T.ColorRepresentation, r = 0): T.Mesh {
    const k = 'b' + [w, h, d, r].join(',')
    const g = this.getShape(k, () =>
      r > 0
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * 0.49, h * 0.49, d * 0.49))
        : new T.BoxGeometry(w, h, d),
    )
    return new T.Mesh(g, this.material(col))
  }
  ball(rx: number, ry: number, rz: number, col: T.ColorRepresentation): T.Mesh {
    const g = this.getShape('s' + [rx, ry, rz].join(','), () =>
      new T.SphereGeometry(1, 14, 9).scale(rx, ry, rz),
    )
    return new T.Mesh(g, this.material(col))
  }
  disc(r: number, d: number, col: T.ColorRepresentation): T.Mesh {
    const g = this.getShape('c' + [r, d].join(','), () =>
      new T.CylinderGeometry(r, r, d, 32).rotateX(Math.PI * 0.5),
    )
    return new T.Mesh(g, this.material(col))
  }
  geometry(id: string, lod = false) {
    if (!this.bank) throw Error('Missing model bank ' + id)
    return this.bank.geometry(id, lod, this.quality)
  }
  pbr(kind: SurfaceKind, color: T.ColorRepresentation = 0xffffff, opts: SurfaceOptions = {}) {
    return surface(this, kind, color, opts)
  }
  shadows(limit = 64) {
    return contactShadows(this, limit)
  }
  mat(c: T.ColorRepresentation, kind: Bucket = 'matte') {
    const col = new T.Color(c),
      key = kind + col.getHexString()
    let m = this.stagePool.get(key)
    if (!m) {
      if (kind === 'matte') m = this.material(c)
      else {
        const cap = bucketTexture(kind, col)
        const tint =
          kind === 'gold' ? 0xfff7e8 : kind === 'gloss' ? col.clone().lerp(new T.Color(0xffffff), 0.55) : col
        m = applyMatcap(
          this.bank,
          cap,
          tint,
          false,
          kind === 'acrylic' ? 0.53 : kind === 'jewel' ? 0.32 : 0.93,
        )
      }
      m.name = kind
      m.userData.bucket = kind
      this.stagePool.set(key, m)
    }
    return m
  }
  model(id: string, height = 1, tint?: T.ColorRepresentation) {
    if (!this.bank) throw Error('Missing model bank ' + id)
    const actor = this.bank.actor(id, height, tint)
    this.actors.set(actor.root, actor)
    return actor.root
  }
  action(group: T.Group, name: string, fade = 0.16, loop = true) {
    const a = this.actors.get(group)
    if (!a) return
    a.action(name, fade, loop)
    a.tick(0)
  }
  tick(dt: number) {
    for (const a of this.actors.values()) a.tick(dt)
  }
  fixture(slot: string, version: string, make: () => T.BufferGeometry) {
    return this.bank ? this.bank.fixture(slot, version, make) : make()
  }
  cub(detail: Detail, paintable = false) {
    return this.fixture('mochi' + detail + paintable, '', () => kitten(detail, paintable))
  }
  darioFollower(tiny: boolean) {
    return this.bank?.dario ? darioMesh(this, tiny ? 'tiny' : 'mini') : undefined
  }
  cat(portrait = false) {
    return this.bank?.dario ? createDario(this) : createCat(this, portrait)
  }
  hero(spare = false) {
    return this.bank?.dario ? createDario(this, true, spare) : createHero(this, spare)
  }
  // Flatten opaque, static primitives into one position/normal/color draw call.
  // Preserve indices. Work in the destination group's coordinate system.
  batch(parent: T.Group) {
    parent.updateWorldMatrix(true, true)
    const inv = parent.matrixWorld.clone().invert(),
      v = new T.Vector3(),
      n = new T.Vector3(),
      col = new T.Color()
    // A textured finish has its own repeat, tint and lighting parameters.
    // Batch like surfaces together while retaining their local UV islands.
    type BatchKey = Bucket | T.MeshStandardMaterial
    const buckets = new Map<BatchKey, T.Mesh[]>()
    const used = new Set<T.BufferGeometry>()
    parent.traverseVisible((o) => {
      if (
        !(o instanceof T.Mesh) ||
        o instanceof T.InstancedMesh ||
        Array.isArray(o.material) ||
        o.material.transparent ||
        !o.geometry.getAttribute('position')
      )
        return
      const kind: BatchKey = o.material.userData.surface
        ? o.material
        : (o.material.userData.bucket ?? 'matte')
      const group = buckets.get(kind) ?? []
      group.push(o)
      buckets.set(kind, group)
      used.add(o.geometry)
    })
    for (const [kind, sources] of buckets) {
      let verts = 0,
        indices = 0
      for (const o of sources) {
        verts += o.geometry.getAttribute('position').count
        indices += o.geometry.index?.count ?? o.geometry.getAttribute('position').count
      }
      const positions = new Float32Array(verts * 3),
        normals = new Float32Array(verts * 3),
        colors = new Float32Array(verts * 3),
        uv = typeof kind === 'string' ? null : new Float32Array(verts * 2)
      const index = verts >= 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
      let offset = 0,
        count = 0
      const mat = new T.Matrix4(),
        normal = new T.Matrix3()
      for (const o of sources) {
        mat.multiplyMatrices(inv, o.matrixWorld)
        normal.getNormalMatrix(mat)
        const g = o.geometry
        if (!g.attributes.normal) g.computeVertexNormals()
        const pos = g.getAttribute('position'),
          norm = g.getAttribute('normal'),
          tint = g.getAttribute('color')
        const material = o.material as T.MeshPhongMaterial
        const base = material.color ?? new T.Color(0xffffff)
        for (let i = 0; i < pos.count; i++) {
          const j = (offset + i) * 3
          v.fromBufferAttribute(pos, i).applyMatrix4(mat).toArray(positions, j)
          n.fromBufferAttribute(norm, i).applyNormalMatrix(normal).toArray(normals, j)
          if (uv) {
            const coords = g.attributes.uv
            uv[(offset + i) * 2] = coords ? coords.getX(i) : pos.getX(i)
            uv[(offset + i) * 2 + 1] = coords ? coords.getY(i) : pos.getY(i)
            col.setRGB(1, 1, 1)
          } else col.copy(base)
          if (tint && material.vertexColors) {
            col.r *= tint.getX(i)
            col.g *= tint.getY(i)
            col.b *= tint.getZ(i)
          }
          col.toArray(colors, j)
        }
        const length = g.index?.count ?? pos.count
        const invert = mat.determinant() < 0
        for (let i = 0; i < length; i += 3) {
          for (const j of [i, i + (invert ? 2 : 1), i + (invert ? 1 : 2)])
            index[count++] = offset + (g.index ? g.index.getX(j) : j)
        }
        offset += pos.count
        o.removeFromParent()
      }
      const buffer = new T.BufferGeometry()
      buffer.setAttribute('position', new T.BufferAttribute(positions, 3))
      buffer.setAttribute('normal', new T.BufferAttribute(normals, 3))
      buffer.setAttribute('color', new T.BufferAttribute(colors, 3))
      if (uv) buffer.setAttribute('uv', new T.BufferAttribute(uv, 2))
      buffer.setIndex(new T.BufferAttribute(index, 1))
      const m =
        typeof kind !== 'string'
          ? kind
          : kind === 'matte'
            ? this.lease('matte:batch', () => softMatte(0xffffff, true))
            : applyMatcap(
                this.bank,
                bucketTexture(kind, new T.Color(0.94, 0.94, 0.94)),
                0xffffff,
                true,
                kind === 'gold' ? 0.75 : kind === 'jewel' ? 0.48 : 0.59,
              )
      if (typeof kind === 'string') {
        m.side = T.DoubleSide
        m.userData.bucket = kind
      }
      const obj = new T.Mesh(buffer, m)
      obj.name = 'batch:' + (m.userData.surface ?? kind)
      parent.add(obj)
    }
    for (const [key, g] of this.geometries) if (used.has(g)) this.geometries.delete(key)
    for (const g of used) if (!owned(g)) g.dispose()
  }
  dispose() {
    for (const stop of this.retire) stop()
    this.retire.clear()
    for (const a of this.actors.values()) a.dispose()
    this.actors.clear()
    disposeTree(this.scene)
    for (const m of this.leases) {
      if (this.bank) this.bank.materials.put(m)
      else m.dispose()
    }
    this.leases.clear()
    for (const m of this.stagePool.values()) if (!owned(m)) m.dispose()
    this.stagePool.clear()
    for (const a of this.geometries.values()) a.dispose()
    for (const m of this.materials.values()) if (!owned(m)) m.dispose()
    this.geometries.clear()
    this.materials.clear()
  }
}
export const createKit = (width = 720, height = 1280, stretch = 1) => new Kit(width, height, stretch)
export function disposeTree(group: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>(),
    textures = new Set<T.Texture>()
  group.traverse((o) => {
    if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite) {
      if (o.geometry) geometries.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.map) textures.add(m.map)
        materials.add(m)
      }
    }
  })
  for (const m of materials) if (!owned(m)) m.dispose()
  for (const g of geometries) if (!owned(g)) g.dispose()
  for (const t of textures) if (!owned(t)) t.dispose()
  group.clear()
}
