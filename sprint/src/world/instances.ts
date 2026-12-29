import type { BufferAttribute, InstancedMesh } from 'three'

// r160 clears updateRanges after upload, but not after the first bufferData
// or a culled frame. Reuse one range per attribute and replace stale lengths.
const prefixes = new WeakMap<BufferAttribute, { start: number; count: number }>()
function upload(attribute: BufferAttribute, count: number) {
  attribute.clearUpdateRanges()
  if (count < attribute.count) {
    let range = prefixes.get(attribute)
    if (!range) {
      range = { start: 0, count: 0 }
      prefixes.set(attribute, range)
    }
    range.count = count * attribute.itemSize
    attribute.updateRanges.push(range)
  }
  attribute.needsUpdate = true
}

// Pools are filled densely from index zero. Static colours can stay on the GPU.
export function commitInstances(mesh: InstancedMesh, extra: BufferAttribute | null = mesh.instanceColor) {
  mesh.visible = mesh.count > 0
  if (!mesh.visible) return
  upload(mesh.instanceMatrix, mesh.count)
  if (extra) upload(extra, mesh.count)
}

// The boards stamp hundreds of YXZ props per frame. Compose the scaled
// axes directly, avoiding Object3D's Euler -> quaternion -> matrix round trip.
// The affine bottom row stays at the identity supplied by InstancedMesh.
export function stampYXZ(
  mesh: InstancedMesh,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  pitch: number,
  yaw: number,
  roll: number,
) {
  const a = mesh.instanceMatrix.array,
    i = mesh.count * 16
  const cy = yaw ? Math.cos(yaw) : 1,
    dy = yaw ? Math.sin(yaw) : 0
  if (pitch === 0 && roll === 0) {
    a[i] = cy * sx
    a[i + 2] = -dy * sx
    a[i + 5] = sy
    a[i + 8] = dy * sz
    a[i + 10] = cy * sz
    a[i + 1] = a[i + 4] = a[i + 6] = a[i + 9] = 0
  } else {
    const cx = Math.cos(pitch),
      dx = Math.sin(pitch),
      cz = Math.cos(roll),
      dz = Math.sin(roll)
    a[i] = (cy * cz + dy * dz * dx) * sx
    a[i + 1] = cx * dz * sx
    a[i + 2] = (cy * dz * dx - dy * cz) * sx
    a[i + 4] = (dy * cz * dx - cy * dz) * sy
    a[i + 5] = cx * cz * sy
    a[i + 6] = (dy * dz + cy * cz * dx) * sy
    a[i + 8] = cx * dy * sz
    a[i + 9] = -dx * sz
    a[i + 10] = cx * cy * sz
  }
  a[i + 12] = x
  a[i + 13] = y
  a[i + 14] = z
}
