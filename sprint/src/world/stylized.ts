import * as T from 'three'
import type { Stage, SurfaceKind } from '../core/types'
import type { Kit } from './kit'

export type SurfaceOptions = NonNullable<Parameters<NonNullable<Stage['pbr']>>[2]>

// Boards clone acrylic to alter depth sorting. The r160 base copy omits hooks.
class StudioMaterial extends T.MeshStandardMaterial {
  override copy(source: T.MeshStandardMaterial) {
    super.copy(source)
    this.onBeforeCompile = source.onBeforeCompile
    this.customProgramCacheKey = source.customProgramCacheKey
    return this
  }
}

// Rim and softbox are linear radiances. Tints and surface coefficients are
// uniforms so they don't create additional shader variants.
const presets: Record<
  SurfaceKind,
  {
    roughness: number
    metalness: number
    relief: number
    rim: number
    box: number
  }
> = {
  wood: { roughness: 0.62, metalness: 0, relief: 0.51, rim: 0.055, box: 0.035 },
  metal: { roughness: 0.32, metalness: 0.65, relief: 0.43, rim: 0.32, box: 0.54 },
  road: { roughness: 0.78, metalness: 0, relief: 0.37, rim: 0.018, box: 0.016 },
  tile: { roughness: 0.48, metalness: 0, relief: 0.76, rim: 0.12, box: 0.095 },
  acrylic: { roughness: 0.34, metalness: 0, relief: 0.22, rim: 0.65, box: 0.31 },
  vinyl: { roughness: 0.52, metalness: 0, relief: 0.18, rim: 0.12, box: 0.095 },
  candy: { roughness: 0.24, metalness: 0.04, relief: 0.08, rim: 0.28, box: 0.46 },
}

const studioLight = `
  vec3 studioView = normalize(vViewPosition);
  float facing = saturate(dot(normal, studioView));
  float fresnel = pow(1. - facing, 3.);
  vec3 reflection = reflect(-studioView, normal);
  // Broad tilted strip on the left and a cool rim on the right.
  vec2 along = reflection.xy - vec2(-.46, .66);
  along = mat2(.94, .342, -.342, .94) * along;
  float panel = exp(-dot(along * vec2(3.6, 21.), along)) * smoothstep(-.35, .38, reflection.z);
  float hem = saturate(.5 - .5 * normal.y);
  vec3 bounce = mix(vec3(.042, .066, .105), vec3(.144, .078, .061), hem);
  outgoingLight += diffuseColor.rgb * (bounce + studio.z * (.23 + .17 * normal.y));
  vec3 border = mix(vec3(.83, .92, 1.), vec3(.35, .91, 1.), studio.w);
  outgoingLight += border * studio.x * fresnel * (.73 + .27 * normal.y);
  outgoingLight += vec3(1., .978, .943) * studio.y * panel;
  #include <opaque_fragment>
`

function studio<M extends T.MeshStandardMaterial | T.MeshPhongMaterial>(m: M, params: T.Vector4) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.studio = { value: params }
    shader.fragmentShader =
      'uniform vec4 studio;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', studioLight)
  }
  m.customProgramCacheKey = () => 'toy-studio'
  return m
}

export function softMatte(color: T.ColorRepresentation, vertexColors = false) {
  const m = new T.MeshPhongMaterial({
    color,
    vertexColors,
    shininess: 15,
    specular: 0x292631,
    side: vertexColors ? T.DoubleSide : T.FrontSide,
  })
  return studio(m, new T.Vector4(0.086, 0.047, 0, 0))
}

export function surface(k: Kit, kind: SurfaceKind, color: T.ColorRepresentation, opts: SurfaceOptions) {
  const spec = presets[kind]
  const acrylic = kind === 'acrylic'
  const opacity = opts.opacity ?? (acrylic ? 0.68 : 1)
  const transparent = opts.transparent ?? (acrylic || opacity < 1)
  const roughness = opts.roughness ?? spec.roughness
  const metalness = opts.metalness ?? spec.metalness
  const vertexColors = opts.vertexColors ?? false
  const fine = acrylic || kind === 'vinyl' || kind === 'candy'
  const x = opts.repeatX ?? 1,
    y = opts.repeatY ?? 1
  const prefix = 'tex_vinyl_' + kind
  const map = fine ? null : (k.bank?.texture(prefix + '_albedo', x, y) ?? null)
  const normalMap = k.bank?.texture(fine ? 'tex_detail_micro_normal' : prefix + '_normal', x, y) ?? null
  const tint = new T.Color(color)
  const key = [
    'surface',
    kind,
    tint.r,
    tint.g,
    tint.b,
    opacity,
    transparent,
    roughness,
    metalness,
    vertexColors,
    x,
    y,
    !!map,
    !!normalMap,
  ].join('/')
  const cached = k.stagePool.get(key)
  if (cached) return cached as T.MeshStandardMaterial
  const material = k.lease(key, () => {
    const m = new StudioMaterial({
      name: 'Studio ' + kind,
      color: tint,
      map,
      normalMap,
      vertexColors,
      normalScale: new T.Vector2(spec.relief, spec.relief),
      metalness,
      roughness,
      transparent,
      opacity,
      depthWrite: !transparent,
    })
    m.userData.surface = kind
    return studio(m, new T.Vector4(spec.rim, spec.box, metalness, +acrylic))
  })
  k.stagePool.set(key, material)
  return material
}
