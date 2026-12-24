import * as T from 'three'
import type { ContactShadows } from '../core/types'
import type { Kit } from './kit'

function shadowMaterial(map: T.Texture | null) {
  const m = new T.MeshBasicMaterial({
    color: 0x101b33,
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    toneMapped: false,
    fog: false,
  })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float shadowAlpha; varying float fade; varying vec2 foot;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        fade = shadowAlpha;
        foot = 2. * uv - 1.;
      `,
      )
    shader.fragmentShader =
      'varying float fade; varying vec2 foot;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        #ifndef USE_MAP
          float r2 = dot(foot, foot);
          diffuseColor.a *= exp(-4.8 * r2) * saturate(4. * (1. - r2));
        #endif
        diffuseColor.a *= fade;
      `,
      )
  }
  m.customProgramCacheKey = () => 'contact-shadow'
  return m
}

// Each pool owns its dynamic attributes. The PNG and linked material belong
// to the asset bank. No matrices, colours or update ranges are allocated per put.
export function contactShadows(k: Kit, limit: number): ContactShadows {
  const capacity = Math.max(0, Math.floor(limit))
  const geometry = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const opacity = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
  geometry.setAttribute('shadowAlpha', opacity.setUsage(T.DynamicDrawUsage))
  const map = k.bank?.texture('tex_contact_shadow') ?? null
  const material = k.lease('contacts:' + !!map, () => shadowMaterial(map))
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.name = 'Contact shadows'
  mesh.frustumCulled = false
  mesh.renderOrder = -2
  mesh.count = 0
  mesh.visible = false
  const data = mesh.instanceMatrix.setUsage(T.DynamicDrawUsage).array
  k.group.add(mesh)
  return {
    mesh,
    clear() {
      mesh.count = 0
    },
    put(x, y, z, rx, rz = rx, alpha = 0.55) {
      if (mesh.count >= capacity || rx <= 0 || rz <= 0 || alpha <= 0) return
      if (!Number.isFinite(x + y + z + rx + rz + alpha)) return
      const i = mesh.count++
      // InstancedMesh initializes each slot to the identity matrix.
      const offset = i * 16
      data[offset] = rx
      data[offset + 10] = rz
      data[offset + 12] = x
      data[offset + 13] = y
      data[offset + 14] = z
      opacity.array[i] = Math.min(alpha, 1)
    },
    commit() {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) return
      mesh.instanceMatrix.needsUpdate = true
      opacity.needsUpdate = true
    },
  }
}
