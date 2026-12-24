import * as T from 'three'
import type { Kit } from '../src/world/kit'

// Match Three r160's projectObject and renderBufferDirect for these single-
// camera scenes. This is a CPU submission audit, not a GPU timing test.
const clip = new T.Matrix4()
const frustum = new T.Frustum()
const checked = new WeakMap<object, number>()

function finite(values: ArrayLike<number>, count: number, label: string) {
  for (let i = 0; i < count; i++)
    if (!Number.isFinite(values[i])) throw Error('Nonfinite ' + label + ' at ' + i)
}
function integer(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid ' + label + ' ' + value)
}

// Recheck dynamic geometry on every version change, while never retaining
// discarded geometry. Bounds checks include non-indexed and interleaved data.
function verifyGeometry(g: T.BufferGeometry, label: string) {
  const p = g.getAttribute('position')
  if (!p || p.itemSize < 3) throw Error('Missing or invalid position ' + label)
  integer(p.count, 'vertex count ' + label)
  const source = p instanceof T.InterleavedBufferAttribute ? p.data : p
  if (checked.get(source) !== source.version) {
    finite(source.array, source.array.length, label + ' positions')
    checked.set(source, source.version)
  }
  if (g.index && checked.get(g.index) !== g.index.version) {
    const a = g.index
    integer(a.count, 'index count ' + label)
    for (let i = 0; i < a.count; i++) {
      const index = a.getX(i)
      if (!Number.isInteger(index) || index < 0 || index >= p.count)
        throw Error('Index out of bounds ' + label + ' ' + index + '/' + p.count)
    }
    checked.set(a, a.version)
  }
  const { start, count } = g.drawRange
  integer(start, 'range start ' + label)
  if (count !== Infinity) integer(count, 'range count ' + label)
}
function instanceCount(o: T.Mesh | T.Line | T.Points | T.Sprite, g: T.BufferGeometry, label: string) {
  if (o instanceof T.InstancedMesh) {
    const n = o.count
    integer(n, 'instance count ' + label)
    if (n > o.instanceMatrix.count || (o.instanceColor && n > o.instanceColor.count))
      throw Error('Instance buffer overflow ' + label + ' ' + n)
    finite(o.instanceMatrix.array, n * 16, label + ' matrix')
    if (o.instanceColor) finite(o.instanceColor.array, n * 3, label + ' color')
    return n
  }
  if (g instanceof T.InstancedBufferGeometry) {
    let n = g.instanceCount
    for (const a of Object.values(g.attributes)) {
      if (a instanceof T.InstancedBufferAttribute) n = Math.min(n, a.count * a.meshPerAttribute)
    }
    integer(n, 'geometry instances ' + label)
    return n
  }
  return 1
}
export function drawSet(k: Kit) {
  let tris = 0,
    calls = 0,
    culledCalls = 0,
    culledTris = 0
  const camera = k.camera
  k.scene.updateMatrixWorld(true)
  camera.updateMatrixWorld()
  finite(camera.projectionMatrix.elements, 16, 'camera projection')
  finite(camera.matrixWorldInverse.elements, 16, 'view transform')
  frustum.setFromProjectionMatrix(
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    camera.coordinateSystem,
  )
  k.scene.traverseVisible((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Line || o instanceof T.Points))
      return
    if (!o.layers.test(camera.layers)) return
    const label = o.name || o.parent?.name || o.type
    finite(o.matrixWorld.elements, 16, label)
    const geo = o.geometry as T.BufferGeometry
    const n = instanceCount(o, geo, label)
    if (!n) return
    verifyGeometry(geo, label)
    const clipped =
      o.frustumCulled && !(o instanceof T.Sprite ? frustum.intersectsSprite(o) : frustum.intersectsObject(o))
    const count = geo.index?.count ?? geo.attributes.position.count
    const lo = geo.drawRange.start,
      hi = Math.min(count, lo + geo.drawRange.count)
    function submit(material: T.Material, first: number, end: number) {
      if (!material?.visible) return
      const span = Math.min(end, hi) - Math.max(first, lo)
      if (span < 0) return
      // Three renders transparent double-sided geometry back first, then
      // front, unless the material explicitly requests a single pass.
      const passes =
        material.transparent && material.side === T.DoubleSide && !material.forceSinglePass ? 2 : 1
      const filled =
        o instanceof T.Sprite || (o instanceof T.Mesh && !(material as T.MeshBasicMaterial).wireframe)
      if (filled && span % 3 !== 0) throw Error('Incomplete triangle ' + label + ' ' + span)
      const triangles = filled ? (passes * n * span) / 3 : 0
      if (clipped) {
        culledCalls += passes
        culledTris += triangles
      } else {
        calls += passes
        tris += triangles
      }
    }
    if (Array.isArray(o.material)) {
      for (const group of geo.groups) {
        integer(group.start, 'group start ' + label)
        integer(group.count, 'group count ' + label)
        submit(o.material[group.materialIndex ?? 0], group.start, group.start + group.count)
      }
    } else submit(o.material, 0, count)
  })
  integer(tris, 'drawn triangles')
  if (!calls || !tris) throw Error('Empty scene submission')
  return { calls, tris, culledCalls, culledTris }
}
