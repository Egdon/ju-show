import * as T from 'three'
import type { Board, Quality, Stage } from '../../core/types'
import { commitInstances } from '../../world/instances'
import { bellKeeper } from './panda'
import { market } from '../../world/market'
import { paths, plateArt, type Shape } from './art'
import type { Game } from './index'
import { candy, clamp, exposed } from './level'
import {
  eye,
  flightDuration,
  flightPose,
  headRotation,
  platePose,
  pressDepth,
  type FlightPose,
  type PlatePose,
} from './motion'
import { hud } from './hud'

// Calm luxurious deep slate-teal studio cyclorama sweep for vinyl blind-box mode.
// Zero floating lanterns, zero distant roofs — pure tactile product-photography focus.
const studioVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`
const studioFragment = `
varying vec2 vUv;
uniform float aspect;
uniform float yaw;
uniform float progress;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  p.x *= aspect;
  // Soft overhead studio key-light sweep behind the toy
  float glow = exp(-1.55 * dot(p - vec2(0.0, 0.05), p - vec2(0.0, 0.05)));
  float warmRim = exp(-3.4 * dot(p - vec2(-0.32 + sin(yaw) * 0.08, 0.42), p - vec2(-0.32 + sin(yaw) * 0.08, 0.42)));
  vec3 topCol = vec3(0.095, 0.178, 0.232);
  vec3 midCol = vec3(0.132, 0.242, 0.308);
  vec3 botCol = vec3(0.062, 0.118, 0.160);
  vec3 col = mix(botCol, topCol, smoothstep(-0.85, 0.85, p.y));
  col = mix(col, midCol, glow * (0.68 + 0.14 * progress));
  // Subtle studio tabletop horizon transition
  float horizon = 1.0 - smoothstep(-0.58, -0.22, p.y);
  col = mix(col, vec3(0.078, 0.150, 0.198), horizon * 0.55);
  col += vec3(0.11, 0.17, 0.19) * warmRim * 0.34;
  // Gentle edge vignette keeps focus locked on the collectible toy
  float vig = smoothstep(0.45, 1.65, length(p * vec2(0.85, 0.92)));
  col *= 1.0 - vig * 0.34;
  gl_FragColor = vec4(col, 1.0);
}
`

// The outer contour carries the silhouette. Planar UVs wrap PBR wood, tile,
// metal, acrylic and vinyl micro-grain maps cleanly across every plate with zero stretching.
function extrusion(kind: Shape | 'rail', quality: Quality) {
  if (kind === 'shade') {
    const geo = new T.PlaneGeometry(1, 1)
    geo.translate(0, 0, 1)
    geo.name = 'screw.shade'
    return geo
  }
  const low = quality === 'low',
    high = quality === 'high'
  const face = kind === 'pane' || kind === 'glass'
  const circle = kind === 'seal' || kind === 'socket' || kind === 'deck'
  const sides =
    kind === 'deck'
      ? low
        ? 24
        : high
          ? 36
          : 28
      : low || kind === 'socket'
        ? 8
        : 10
  const path =
    kind === 'rail'
      ? [
          [1, 1],
          [-1, 1],
          [-1, -1],
          [1, -1],
        ]
      : circle
        ? Array.from({ length: sides }, (_, i) => {
            const a = (i * 2 * Math.PI) / sides
            return [Math.cos(a), Math.sin(a)]
          })
        : low && face
          ? paths[kind].filter((_, i) => i % 3 !== 1)
          : paths[kind]
  const pos: number[] = [],
    uvs: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const n = path.length
  const bevel = [
    [0, 0.98, 0.56],
    [0.75, 1, 0.84],
    [1, 0.955, 1.02],
  ]
  const frosted = [
    [0, 0.972, 0.7],
    [0.18, 1, 0.86],
    [0.72, 1, 1.02],
    [0.92, 0.988, 1.48],
    [1, 0.954, 1.12],
  ]
  const enamel = [
    [0, 0.966, 0.5],
    [0.16, 1, 0.68],
    [0.73, 1, 0.88],
    [0.94, 0.987, 1.32],
    [1, 0.954, 1.04],
  ]
  const trim = [
    [0, 1, 0.74],
    [1, 0.964, 1.06],
  ]
  // Machined circular countersink: raised metallic bevel collar + deep recessed bore
  const socketLevels = low
    ? [[0.4, 1, 0.78]]
    : [
        [1, 1, 1.2],
        [0.26, 0.6, 0.28],
      ]
  const levels =
    kind === 'socket'
      ? socketLevels
      : kind === 'glass'
        ? high
          ? frosted
          : [
              [0, 0.978, 0.72],
              [0.84, 1, 1.36],
              [1, 0.955, 1.08],
            ]
        : face || kind === 'deck'
          ? high
            ? enamel
            : bevel
          : high
            ? kind === 'seal' || kind === 'trim' || kind === 'rail'
              ? trim
              : enamel
            : trim
  for (let j = 0; j < levels.length; j++) {
    const [z, scale, light] = levels[j]
    for (let i = 0; i < n; i++) {
      const [x, y] = path[i]
      const px = x * 0.5 * scale,
        py = y * 0.5 * scale
      pos.push(px, py, z)
      // Clean planar UV mapped to [0, 1] across the entire face and bevel
      uvs.push(clamp(0.5 + px, 0, 1), clamp(0.5 + py, 0, 1))
      const v = light * (1 + y * 0.095)
      colors.push(v, v, v)
      if (!j) continue
      const a = n * (j - 1) + i,
        b = n * (j - 1) + ((i + 1) % n)
      indices.push(a, b, b + n, a, b + n, a + n)
    }
  }
  const k = n * (levels.length - 1)
  for (let i = 1; i < n - 1; i++) {
    indices.push(k, k + i, k + i + 1)
    if (kind !== 'deck' && kind !== 'socket') indices.push(0, i + 1, i)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.name = 'screw.' + kind
  return geo
}

const detailsFor = (g: Game['g'], low: boolean) =>
  g.plates.map((p) =>
    plateArt(g, p, low, true).map((d) =>
      d.kind === 'trim' && Math.min(d.w, d.h) < (low ? 32 : 24) ? { ...d, kind: 'rail' as const } : d,
    ),
  )
function layoutSig(g: Game['g'], low: boolean) {
  let s = g.name + ':' + g.plates.length + ':' + g.pins.length + ':' + (low ? 1 : 0)
  for (let i = 0; i < g.plates.length; i++) {
    const p = g.plates[i]
    s += '|' + p.w + ',' + p.h + ',' + p.face + ',' + p.layer + ',' + (p.strip ?? 0) + ',' + p.pins.length
  }
  for (let i = 0; i < g.pins.length; i++) {
    const pin = g.pins[i]
    s += ';' + Math.round(pin.x) + ',' + Math.round(pin.y)
  }
  return s
}
let decorative: { key: string; pieces: ReturnType<typeof detailsFor> } | undefined

function makeBoltSlotMat(k: Stage, color: string) {
  const base = k.mat(color, 'gloss')
  const mat = base.clone()
  mat.userData = {}
  const prevCompile = base.onBeforeCompile
  const prevKey = base.customProgramCacheKey?.() ?? 'bolt'
  mat.customProgramCacheKey = () => prevKey + ':screw-slot-v1'
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer)
    shader.vertexShader =
      'varying vec2 vBoltXZ;varying float vBoltCap;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBoltXZ=position.xz;vBoltCap=step(0.65,-normal.y)*step(position.y,0.08);',
      )
    shader.fragmentShader =
      'varying vec2 vBoltXZ;varying float vBoltCap;\n' +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `if(vBoltCap>0.5){
          vec2 bp=abs(vBoltXZ);
          float r=length(vBoltXZ);
          float armA=max(bp.x-0.215,bp.y-0.056);
          float armB=max(bp.y-0.215,bp.x-0.056);
          float crossD=min(armA,armB);
          float slot=1.-smoothstep(-0.014,0.012,crossD);
          float grooveBevel=smoothstep(-0.008,0.018,crossD)*(1.-smoothstep(0.018,0.052,crossD));
          float outerRim=smoothstep(0.245,0.295,r)*(1.-smoothstep(0.315,0.365,r));
          float dome=clamp(1.-r*1.85,0.,1.);
          gl_FragColor.rgb=mix(gl_FragColor.rgb*(0.96+0.14*dome),gl_FragColor.rgb*0.20+vec3(0.015),slot);
          gl_FragColor.rgb+=vec3(0.24,0.26,0.30)*grooveBevel*clamp(0.45-vBoltXZ.x*1.8+vBoltXZ.y*1.8,0.15,1.);
          gl_FragColor.rgb+=vec3(0.18,0.19,0.22)*outerRim;
        }
        #include <dithering_fragment>`,
      )
  }
  return mat
}

export function mount(game: Game, k: Stage): Board {
  const { g, m } = game,
    low = k.quality === 'low',
    vinyl = (k.theme ?? game.ctx.theme ?? 'vinyl') === 'vinyl'
  k.scene.background = new T.Color(vinyl ? '#162733' : '#10183b')
  k.angle(0, 0, eye)
  const room = new T.Group()
  const o = k.point(360, 640, 0)
  room.position.copy(o)
  room.scale.set(k.point(460, 640, 0).distanceTo(o) / 100, k.point(360, 540, 0).distanceTo(o) / 100, 1)
  k.group.add(room)

  // Calm slate-teal studio sweep in vinyl mode; preserve seasonal canal market when seasonal
  let sky: ReturnType<typeof market> | undefined
  let studioUniforms: { aspect: { value: number }; yaw: { value: number }; progress: { value: number } } | undefined
  if (vinyl) {
    studioUniforms = {
      aspect: { value: (k.width || 720) / (k.height || 1280) },
      yaw: { value: m.yaw },
      progress: { value: game.progress },
    }
    const makeBg = () =>
      new T.ShaderMaterial({
        uniforms: studioUniforms,
        vertexShader: studioVertex,
        fragmentShader: studioFragment,
        depthTest: false,
        depthWrite: false,
      })
    const bgMat = k.lease ? k.lease('screw:studio-bg', makeBg) : makeBg()
    Object.assign(bgMat.uniforms, studioUniforms)
    bgMat.uniformsNeedUpdate = true
    const bg = new T.Mesh(new T.PlaneGeometry(2, 2), bgMat)
    bg.frustumCulled = false
    bg.renderOrder = -1e6
    bg.name = 'Vinyl studio · backdrop'
    k.group.add(bg)
  } else {
    sky = market(k, 'screw', game.ctx.level)
  }

  // PBR surface materials with graceful defensive fallbacks
  const fallbackPaint = () =>
    new T.MeshPhongMaterial({
      color: 0xffffff,
      vertexColors: true,
      shininess: 82,
      specular: 0x7b7166,
      emissive: 0x09060a,
    })
  const woodMat =
    k.pbr?.('wood', 0xffffff, { vertexColors: true, roughness: 0.56, metalness: 0.04, repeatX: 2, repeatY: 2 }) ??
    fallbackPaint()
  const tileMat =
    k.pbr?.('tile', 0xffffff, { vertexColors: true, roughness: 0.42, metalness: 0.06, repeatX: 2, repeatY: 2 }) ??
    fallbackPaint()
  const vinylMat =
    k.pbr?.('vinyl', 0xffffff, { vertexColors: true, roughness: 0.34, metalness: 0.05 }) ?? fallbackPaint()
  const metalMat =
    k.pbr?.('metal', 0xffffff, { vertexColors: true, roughness: 0.26, metalness: 0.68, repeatX: 2, repeatY: 2 }) ??
    new T.MeshPhongMaterial({
      color: 0xffffff,
      vertexColors: true,
      shininess: 112,
      specular: 0xd9e4ee,
      emissive: 0x080c12,
    })

  // True satin-frosted translucent acrylic for outer plates (opacity 0.72).
  // Reuse Kit's studio PBR acrylic material directly to preserve its Fresnel rim + softbox shader.
  const pbrAcrylic = k.pbr?.('acrylic', 0xffffff, {
    transparent: true,
    opacity: 0.72,
    roughness: 0.24,
    metalness: 0.04,
    vertexColors: true,
    repeatX: 2,
    repeatY: 2,
  })
  let glass: T.Material
  if (pbrAcrylic) {
    glass = pbrAcrylic
  } else {
    const acrylic = k.mat('#ffffff', 'acrylic')
    glass = acrylic.clone()
    glass.userData = {}
    glass.onBeforeCompile = acrylic.onBeforeCompile
    glass.customProgramCacheKey = acrylic.customProgramCacheKey
    glass.vertexColors = true
    glass.transparent = true
    glass.opacity = 0.72
    glass.depthWrite = false
    glass.side = T.FrontSide
  }

  const makeShade = () =>
    new T.ShaderMaterial({
      uniforms: {
        color: { value: new T.Color(vinyl ? '#0c1824' : '#0b1235') },
        opacity: { value: vinyl ? 0.56 : 0.66 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 color;
        uniform float opacity;
        void main() {
          float r2 = dot(vUv, vUv);
          float a = exp(-3.4 * r2) * max(0.0, 1.0 - r2);
          gl_FragColor = vec4(color, opacity * a);
          #include <colorspace_fragment>
        }
      `,
    })
  const shade = k.lease ? k.lease('screw:shade:' + (vinyl ? 'v' : 's'), makeShade) : makeShade()

  // Soft studio contact shadow flush underneath turntable pedestal & bouncing plates
  const contactShadows = vinyl ? k.shadows?.(16) : undefined
  const shadowRig = new T.Group()
  if (contactShadows) {
    shadowRig.add(contactShadows.mesh)
    room.add(shadowRig)
    contactShadows.mesh.renderOrder = -2
  }

  const dKey = layoutSig(g, low)
  if (decorative?.key !== dKey) decorative = { key: dKey, pieces: detailsFor(g, low) }
  const detail = decorative.pieces
  const pools = new Map<string, T.InstancedMesh>()
  const counts = new Map<string, number>()
  for (const shapes of detail) for (const d of shapes) counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1)
  counts.set('deck', vinyl ? 7 : 6)
  counts.set('shade', 2 + g.plates.length)
  const tickCount = low ? 12 : 24
  if (vinyl) counts.set('rail', (counts.get('rail') ?? 0) + tickCount)

  const add = (key: string, geo: T.BufferGeometry, mat: T.Material, count: number) => {
    const inst = new T.InstancedMesh(geo, mat, count)
    inst.name = 'screw.' + key
    inst.frustumCulled = false
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    room.add(inst)
    pools.set(key, inst)
    return inst
  }
  const materialFor = (type: string): T.Material => {
    if (type === 'glass') return glass
    if (type === 'shade') return shade
    if (type === 'trim' || type === 'rail') return woodMat
    if (type === 'triangle' || type === 'arch') return tileMat
    if (type === 'deck' || type === 'socket' || type === 'gem') return metalMat
    return vinylMat // pane, seal
  }
  for (const [type, n] of counts) {
    const mesh = add(
      type,
      k.fixture?.('screw:' + type, k.quality + ':v3', () => extrusion(type as Shape | 'rail', k.quality)) ??
        extrusion(type as Shape | 'rail', k.quality),
      materialFor(type),
      n,
    )
    if (type === 'shade') mesh.renderOrder = -1
    if (type === 'glass') mesh.renderOrder = 2
  }

  const bolt = k.geometry('prop_screw_bolt'),
    nut = k.geometry('prop_screw_nut')
  const hiddenMat = new T.MeshPhongMaterial({
    color: '#b5c2d9',
    shininess: 88,
    specular: 0xd8e2f0,
  })
  const nutMat =
    k.pbr?.('metal', '#f4d386', { roughness: 0.22, metalness: 0.78 }) ??
    new T.MeshPhongMaterial({ color: '#f6cf78', shininess: 118, specular: 0xffffff })
  add('nut', nut, nutMat, g.pins.length)
  add('hidden', bolt, hiddenMat, g.pins.length)
  if (low) {
    add(
      'bolt',
      bolt,
      new T.MeshPhongMaterial({ color: 0xffffff, shininess: 96, specular: 0x8f8274 }),
      g.pins.length,
    )
  } else
    for (const i of new Set(g.queue))
      add(
        'bolt' + i,
        bolt,
        k.lease ? k.lease('screw:bolt-3d:' + i, () => makeBoltSlotMat(k, candy[i])) : makeBoltSlotMat(k, candy[i]),
        g.pins.length,
      )

  const local = new T.Matrix4(),
    base = new T.Matrix4(),
    temp = new T.Matrix4()
  const scl = new T.Vector3(),
    q = new T.Quaternion(),
    v = new T.Vector3(),
    foot = new T.Vector3()
  const plateOut: PlatePose = { pos: new T.Vector3(), q: new T.Quaternion(), s: 1 }
  const flightOut: FlightPose = {
    t: 0,
    phase: 'unscrew',
    glint: 0,
    spinAngle: 0,
    x: 0,
    y: 0,
    r: 0,
    q: new T.Quaternion(),
    at: new T.Vector3(),
    size: 0,
  }
  const paints = new Map<string, T.Color>()
  const deckQ = new T.Quaternion(),
    deckSpinQ = new T.Quaternion(),
    spin = new T.Quaternion(),
    axis = new T.Vector3(1, 0, 0),
    flatQ = new T.Quaternion().setFromAxisAngle(axis, -Math.PI / 2)

  function put(
    key: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color?: string,
    a = 0,
    rot?: T.Quaternion,
  ) {
    const obj = pools.get(key)!
    if (rot) local.makeRotationFromQuaternion(rot).scale(scl.set(w, h, d))
    else if (a) local.makeRotationZ(a).scale(scl.set(w, h, d))
    else local.makeScale(w, h, d)
    temp.multiplyMatrices(base, local.setPosition(x, y, z))
    obj.setMatrixAt(obj.count, temp)
    if (color) {
      let tint = paints.get(color)
      if (!tint) {
        tint = new T.Color(color)
        paints.set(color, tint)
      }
      obj.setColorAt(obj.count, tint)
    }
    obj.count++
  }

  let cat: ReturnType<Stage['cat']> | undefined
  let finaleStart: number | undefined
  const friend = bellKeeper(k, vinylMat)
  const friendSocket = new T.Group()
  friendSocket.add(friend.root)
  room.add(friendSocket)

  return {
    guard: { x: 360, y: 650, rx: 190, ry: 215, laneX: 0, laneY: 0, halfW: 0, halfH: 0 },
    sync(time) {
      if (sky) sky.update(time, game.progress, game.ctx.reduce, 0, Math.sin(m.yaw))
      if (studioUniforms) {
        studioUniforms.yaw.value = m.yaw
        studioUniforms.progress.value = game.progress
      }
      for (const obj of pools.values()) obj.count = 0
      const ground = Math.max(0.001, clamp((m.pitch + 0.08) * 9, 0, 1))
      deckQ.setFromAxisAngle(axis, m.pitch - Math.PI / 2)
      deckSpinQ.copy(m.rotation).multiply(flatQ)
      m.world(v.set(0, g.floor - 10, 0), foot)

      if (vinyl) {
        // Tier 1: Stationary weighted brushed-metal turntable base
        base.compose(foot, deckQ, scl.setScalar(m.scale * ground))
        put('deck', 0, 0, -46, 616, 616, 20, '#273847')
        put('deck', 0, 0, -30, 628, 628, 14, '#9ab0bf')
        put('deck', 0, 0, -19, 598, 598, 6, '#1a2733')
        // Tier 2: Rotating matte-ivory vinyl platter + 24 rim tick notches synced to m.yaw
        base.compose(foot, deckSpinQ, scl.setScalar(m.scale * ground))
        put('deck', 0, 0, -14, 592, 592, 13, '#cfd9e2')
        put('deck', 0, 0, -3, 574, 574, 11, '#f4efe4')
        put('deck', 0, 0, 6.5, 512, 512, 3, '#e7e0d2')
        put('deck', 0, 0, 8.8, 386, 386, 1.4, '#dac7a3')
        for (let i = 0; i < tickCount; i++) {
          const a = (i * Math.PI * 2) / tickCount
          const major = i % (tickCount / 4) === 0
          put(
            'rail',
            Math.cos(a) * (major ? 263 : 267),
            Math.sin(a) * (major ? 263 : 267),
            7.2,
            major ? 22 : 13,
            major ? 6.5 : 3.8,
            2.6,
            major ? '#d4aa52' : '#9aa6b3',
            a,
          )
        }
        // Single smooth radial platter contact shadow on the ivory turntable surface
        base.compose(foot, deckQ, scl.setScalar(m.scale * ground))
        const factor = 0.46 + 0.54 * (1 - game.progress)
        put('shade', 0, 0, 10.2, 516 * factor, 500 * factor, 1)
        for (const d of m.drops) {
          const s = 0.82 - clamp((d.pos.y - d.floor) / 540, 0, 1) * 0.58
          put('shade', d.pos.x, 0, 11, Math.max(0.1, (1 - d.t) * 224 * s), 126 * s, 1)
        }
        if (contactShadows) {
          shadowRig.position.copy(foot)
          shadowRig.rotation.set(m.pitch, 0, 0)
          contactShadows.clear()
          const baseOff = -48 * m.scale * ground
          contactShadows.put(0, baseOff, 0, 344 * m.scale * ground, 344 * m.scale * ground, 0.44)
          contactShadows.put(0, baseOff + 1, 0, 294 * m.scale * ground, 294 * m.scale * ground, 0.26)
          for (const d of m.drops) {
            if (d.t > 0.78) continue
            const s = Math.max(0.1, (1 - d.t / 0.84) * (0.85 - clamp((d.pos.y - d.floor) / 540, 0, 1) * 0.55))
            contactShadows.put(d.pos.x - foot.x, baseOff + 3, d.pos.z - foot.z, 128 * s, 94 * s, 0.26 * s)
          }
          contactShadows.commit()
        }
      } else {
        base.compose(foot, deckQ, scl.setScalar(m.scale * ground))
        put('deck', 0, 0, -41, 584, 584, 23, '#143766')
        put('deck', 0, 0, -24, 590, 590, 12, '#57d3ed')
        put('deck', 0, 0, -17, 599, 599, 15, '#1660a3')
        put('deck', 0, 0, -8, 576, 576, 11, '#6499d3')
        put('deck', 0, 0, 2, 558, 558, 4, '#4269b1')
        put('deck', 0, 0, 6, 521, 521, 2, '#375ea6')
        const factor = 0.48 + 0.52 * (1 - game.progress)
        put('shade', 0, 0, 9.2, 532 * factor, 516 * factor, 1)
        for (const d of m.drops) {
          const s = 0.82 - clamp((d.pos.y - d.floor) / 540, 0, 1) * 0.58
          put('shade', d.pos.x, 0, 10, Math.max(0.1, (1 - d.t) * 234 * s), 132 * s, 1)
        }
      }

      for (const p of g.plates) {
        const detached = !game.state.remain[p.id]
        if (detached) {
          let dropping = false
          for (let di = 0; di < m.drops.length; di++) {
            if (m.drops[di].id === p.id) {
              dropping = true
              break
            }
          }
          if (!dropping) continue
        }
        if (
          low &&
          p.layer > 0 &&
          !detached &&
          p.pins.every((i) => g.pins[i].blockers.some((k) => game.state.remain[k] && g.plates[k].layer > 0))
        )
          continue
        const pose = platePose(m, p.id, plateOut)
        base.compose(pose.pos, pose.q, scl.setScalar(pose.s))
        const flash = m.flash === p.id && m.flashTime > 0
        for (const d of detail[p.id]) {
          if (d.pin !== undefined) {
            const gone = game.state.gone[d.pin]
            // On outer plates (or once extracted), render the machined circular countersink
            if (!gone && (low || p.layer > 0)) continue
            put(
              d.kind,
              d.x,
              d.y,
              d.z,
              d.w,
              d.h,
              d.d,
              flash ? '#ff415a' : gone ? d.color : '#c7d4e0',
              d.a,
            )
            continue
          }
          put(d.kind, d.x, d.y, d.z, d.w, d.h, d.d, flash ? '#ff415a' : d.color, d.a)
        }
        if (detached) continue
        for (const i of p.pins) {
          const pin = g.pins[i],
            r = pin.radius
          const free = exposed(g, game.state, i)
          if (game.state.gone[i]) continue
          const pressed = m.pressed?.id === i && m.pressed.cover < 0 && free
          const bounce = m.reveal[p.id]
          const rise = free && bounce > 0 ? Math.sin((bounce / 0.31) * Math.PI) * 9 : 0
          q.setFromAxisAngle(v.set(0, 0, 1), i * 1.71 - (pressed ? 0.14 : 0)).multiply(headRotation)
          // Gleaming metallic washer collar around every exposed screw (and outer frosted-plate screws)
          if (free || (!low && p.layer === 0))
            put('nut', pin.x, pin.y, 15.2, r * 1.15, r * 1.15, r * 1.15, undefined, 0, q)
          const size = r * 2.6
          put(
            free ? (low ? 'bolt' : 'bolt' + pin.color) : 'hidden',
            pin.x,
            pin.y,
            r + 9 + rise - (pressed ? pressDepth : 0),
            size,
            size,
            size,
            free && !low ? undefined : candy[pin.color],
            0,
            q,
          )
        }
      }
      base.identity()
      for (const f of m.flights) {
        if (f.time < 0 || f.time >= flightDuration(f) || f.from !== -1) continue
        const pose = flightPose(f, flightOut)
        const size = pose.size * 2.6
        q.copy(pose.q)
          .multiply(spin.setFromAxisAngle(v.set(0, 0, 1), f.pin * 1.71 + pose.spinAngle))
          .multiply(headRotation)
        put(
          low ? 'bolt' : 'bolt' + g.pins[f.pin].color,
          pose.at.x,
          pose.at.y,
          pose.at.z,
          size,
          size,
          size,
          low ? candy[g.pins[f.pin].color] : undefined,
          0,
          q,
        )
      }
      for (const obj of pools.values()) commitInstances(obj)

      // Inside collectible surprise: always visible peeking softly through the
      // frosted acrylic outer shell, then leaps out in celebration on final panel release!
      const trapped = game.progress < 1
      const recent = m.drops[m.drops.length - 1]
      let freeSlots = 0
      for (let bi = 0; bi < game.state.buffer.length; bi++) if (game.state.buffer[bi] < 0) freeSlots++
      const action =
        game.progress === 1
          ? 'Jump'
          : freeSlots <= 1
            ? 'No'
            : recent && recent.t < 0.72
              ? 'Wave'
              : 'Idle'
      const reveal = game.progress === 1 ? clamp((recent?.t ?? 1) * 2.6, 0, 1) : 0
      friendSocket.visible = true
      friend.pose(time, action, game.ctx.reduce, reveal, trapped)
      const height = g.tutorial ? 214 : 142
      m.world(v.set(0, g.tutorial ? g.floor + 6 : -height * 0.65, 0), friendSocket.position)
      friendSocket.position.lerp(v.set(148, foot.y + 4, foot.z + 12), reveal)
      friendSocket.rotation.set(m.pitch * 0.42 * (1 - reveal), m.yaw * 0.18 * (1 - reveal) - 0.14, 0)
      friendSocket.scale.setScalar(height * m.scale * (1 + 0.25 * reveal))

      // Victory mascot hops onto the turntable right as the final screws settle
      if (game.progress === 1) {
        finaleStart ??= m.clock - (m.drops[m.drops.length - 1]?.t ?? 0)
        const t = m.clock - finaleStart - 0.2
        if (t < 0) return
        if (!cat) {
          cat = k.cat()
          room.add(cat.root)
          cat.face('throne_rain')
        }
        const jump = clamp(t * 2.65, 0, 1)
        cat.root.position.copy(foot)
        cat.root.position.x -= 53 * jump
        cat.root.position.y += Math.sin(jump * Math.PI) * 88
        cat.root.scale.setScalar((jump + 0.12 * Math.sin(jump * Math.PI)) * 107)
        cat.pose(time, t < 0.4 ? 'jump' : 'happy', game.ctx.reduce ? 0 : 1)
      }
    },
    hud(c, t) {
      hud(game, c, t)
    },
    dispose() {
      // Single-entry `decorative` holds only plain shape data keyed by layoutSig
      // (no reference to `g`), so retries and revisits reuse it without leaks.
    },
  }
}
