import * as T from 'three'

// Produce an immutable instancing mesh in the actor's bind pose. Keep source
// materials, skeletons and clips intact for high detail, animated foreground use.
export function flatten(root: T.Object3D, normalized = true) {
  root.updateMatrixWorld(true)
  let capacity = 0,
    elementCount = 0
  root.traverseVisible((o) => {
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh) return
    const count = o.geometry.attributes.position.count
    capacity += count
    elementCount += o.geometry.index?.count ?? count
  })
  const p = new Float32Array(3 * capacity),
    n = new Float32Array(p.length),
    c = new Float32Array(p.length)
  const indices = capacity < 65536 ? new Uint16Array(elementCount) : new Uint32Array(elementCount)
  let vertices = 0,
    cursor = 0
  const vertex = new T.Vector3(),
    normal = new T.Vector3(),
    normalMatrix = new T.Matrix3(),
    base = new T.Color()
  root.traverseVisible((o) => {
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh) return
    const g = o.geometry as T.BufferGeometry
    if (!g.attributes.normal) g.computeVertexNormals()
    const { position, color } = g.attributes
    const start = vertices
    normalMatrix.getNormalMatrix(o.matrixWorld)
    const mat = Array.isArray(o.material) ? o.material[0] : o.material
    base.copy(mat.color || new T.Color(0xffffff))
    for (let i = 0; i < position.count; i++) {
      o.getVertexPosition(i, vertex).applyMatrix4(o.matrixWorld)
      normal.fromBufferAttribute(g.attributes.normal, i).applyNormalMatrix(normalMatrix)
      const offset = vertices++ * 3
      vertex.toArray(p, offset)
      normal.toArray(n, offset)
      if (color && mat.vertexColors) {
        c[offset] = color.getX(i) * base.r
        c[offset + 1] = color.getY(i) * base.g
        c[offset + 2] = color.getZ(i) * base.b
      } else base.toArray(c, offset)
    }
    const mirror = o.matrixWorld.determinant() < 0
    const count = g.index?.count ?? position.count,
      idx = (i: number) => start + (g.index ? g.index.getX(i) : i)
    for (let i = 0; i < count; i += 3) {
      indices[cursor++] = idx(i)
      indices[cursor++] = idx(i + (mirror ? 2 : 1))
      indices[cursor++] = idx(i + (mirror ? 1 : 2))
    }
  })
  const geo = new T.BufferGeometry()
  if (!p.length) throw Error('Empty mesh')
  geo.setAttribute('position', new T.BufferAttribute(p, 3))
  geo.setAttribute('normal', new T.BufferAttribute(n, 3))
  geo.setAttribute('color', new T.BufferAttribute(c, 3))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  geo.computeBoundingBox()
  const b = geo.boundingBox!,
    ctr = b.getCenter(new T.Vector3())
  const height = b.max.y - b.min.y
  if (!Number.isFinite(height) || height < 1e-8) throw Error('Invalid mesh')
  geo.userData.anchor = [-ctr.x / height, -b.min.y / height, -ctr.z / height, 1 / height]
  if (normalized) geo.translate(-ctr.x, -b.min.y, -ctr.z).scale(1 / height, 1 / height, 1 / height)
  return geo
}

export function unpackLod(data: ArrayBuffer) {
  const header = new Uint16Array(data, 0, 2)
  const count = header[0],
    idx = header[1]
  // Positions, normals and colors are packed in a single 12-byte record.
  if (data.byteLength !== 4 + 12 * count + 2 * idx || idx % 3 !== 0) throw Error('Invalid LOD')
  const pos = new Float32Array(count * 3),
    n = new Float32Array(count * 3),
    c = new Float32Array(count * 3)
  const d = new DataView(data)
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 3; j++) {
      const off = 4 + 12 * i
      pos[3 * i + j] = d.getInt16(off + 2 * j, true) / 4096
      n[3 * i + j] = d.getInt8(off + 6 + j) / 127
      c[3 * i + j] = (d.getUint8(off + 9 + j) / 255) ** 2
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(n, 3))
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  g.setIndex(new T.BufferAttribute(new Uint16Array(data, 4 + 12 * count, idx), 1))
  return g
}
