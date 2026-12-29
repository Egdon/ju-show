import * as T from 'three'
import type { Board, Stage } from '../../core/types'
import { commitInstances } from '../../world/instances'
import type { Tower } from './index'
import { canEat, foe } from './levels'
import { paintHUD } from './paint'
import { temple } from './temple'
import { regalia } from './regalia'

const { sin, cos, PI } = Math
const face = (PI * 17) / 180
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const mix = (a: number, b: number, s: number) => a + (b - a) * s
const white = 0xffffff
const costume = { rat: 0xffdace, armor: 0xff9455, boss: 0xff8558, cache: white, relic: white }
const bossEmber = 0x570b25
const prop = {
  rat: 'enemy_rat_minion_rigged',
  armor: 'enemy_mecha_elite_rigged',
  boss: 'enemy_demon_boss_rigged',
  cache: 'prop_chest_gold',
  relic: 'prop_sword_golden',
  crown: 'prop_crown_imperial',
  coin: 'prop_coin_star',
  wood: 'prop_hammer_golden',
  gold: 'prop_axe_golden',
}

// One GPU draw per model species even at the 22-room cap. Source geometry
// belongs to the common cache. Transform and color buffers are board-local.
class Copies {
  readonly object: T.InstancedMesh
  private tint = new T.Color()
  constructor(k: Stage, id: string, geometry: T.BufferGeometry, material: T.Material, size: number) {
    const group = new T.InstancedMesh(geometry, material, size)
    group.name = 'tower:' + id
    group.count = 0
    group.frustumCulled = false
    group.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.setColorAt(0, this.tint)
    group.instanceColor!.setUsage(T.DynamicDrawUsage)
    k.group.add(group)
    this.object = group
  }
  stamp(pose: T.Object3D, color = white, flare = 0, marker = 0) {
    const obj = this.object
    pose.updateMatrix()
    obj.setMatrixAt(obj.count, pose.matrix)
    this.tint.setHex(color)
    if (flare > 0) this.tint.addScalar(flare)
    if (marker) this.tint.r += marker * 2
    obj.setColorAt(obj.count++, this.tint)
  }
  done() {
    commitInstances(this.object)
  }
}

// The supplied angelic axe has two equal blades. Warp one side of its real
// vertex-colored mesh into a long crescent, preserving the gilded relief,
// handle, end cap and bevels. Never write into the package's shared buffers.
function crescent(source: T.BufferGeometry) {
  const copy = source.clone()
  const pos = copy.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const u = clamp((y - 0.43) / 0.18)
    const curve = Math.max(0, x - 0.026) * u
    const tail = Math.max(0, -x - 0.03) * u
    pos.setXYZ(i, x + curve * 1.95 + tail * 0.65, y - curve * curve * 8 + Math.min(0, y - 0.5) * u * 0.22, z)
  }
  pos.needsUpdate = true
  copy.computeVertexNormals()
  copy.computeBoundingSphere()
  copy.computeBoundingBox()
  return copy
}

// A single two-triangle footprint handles rings, paw prints, and contact
// shadows. Instance RGB is linear. The unused ranges [2,3] and [4,5] in
// the red component encode the mark kind, leaving the actual color intact.
const chalk = 0,
  paw = 1,
  shade = 2
const footprintMaterial = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
    varying vec2 point;
    varying vec4 paint;
    void main() {
      point=position.xy;
      float kind=floor(instanceColor.r*.5);
      paint=vec4(instanceColor.r-kind*2.,instanceColor.gb,kind);
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec2 point;
    varying vec4 paint;
    float pad(vec2 v) {return 1.-smoothstep(.88,1.06,dot(v,v));}
    void main() {
      float dist2=dot(point,point);
      float alpha;
      if(paint.a>1.5) {
        alpha=.57*(1.-smoothstep(.65,1.,dist2));
      } else if (paint.a>.5) {
        vec2 p=vec2(abs(point.x),point.y);
        float center=pad((p-vec2(0.,-.26))/vec2(.59,.47));
        float outer=pad((p-vec2(.62,.15))/vec2(.196,.26));
        float inner=pad((p-vec2(.236,.54))/vec2(.201,.288));
        alpha=max(center,max(inner,outer));
      } else {
        alpha=smoothstep(.835,.9,dist2)*(1.-smoothstep(.955,1.,dist2));
      }
      gl_FragColor=vec4(paint.rgb,alpha);
      #include <colorspace_fragment>
    }`,
  })

// The halo's light is strongest near its center. A dark subject hides
// the core, leaving a narrow colored silhouette behind the real mesh.
function softHalo(low: boolean) {
  const disk = new T.CircleGeometry(1, low ? 14 : 24)
  const colors = new Float32Array(3 * disk.getAttribute('position').count)
  colors[0] = colors[1] = colors[2] = 1
  disk.setAttribute('color', new T.BufferAttribute(colors, 3))
  return disk
}

function makeGuardianSkin() {
  const uniforms = { uTime: { value: 0 }, uMotion: { value: 1 } }
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 35,
    specular: 0x44394b,
    emissive: 0x50131f,
  })
  mat.userData.guardianUniforms = uniforms
  mat.customProgramCacheKey = () => 'tower-guardian-v1'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime
    shader.uniforms.uMotion = uniforms.uMotion
    shader.vertexShader =
      'uniform float uTime,uMotion;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat gP=instanceMatrix[3].x*.04+instanceMatrix[3].y*.03;float gTop=smoothstep(.45,.88,transformed.y)*uMotion;float gArm=smoothstep(.22,.65,abs(transformed.x))*uMotion;transformed.z+=gTop*.055*sin(uTime*5.2+gP);transformed.y+=gArm*.065*sin(uTime*6.8+gP+sign(transformed.x));',
      )
  }
  return mat
}

function makeAuraGeo() {
  return new T.RingGeometry(0.54, 1.0, 28, 1).rotateX(-PI / 2)
}
function makeAuraMat() {
  return new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    fog: false,
    vertexShader: `
      varying vec2 vP;
      varying vec3 vCol;
      void main(){
        vP = position.xz;
        vCol = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vP;
      varying vec3 vCol;
      void main(){
        float r = length(vP);
        float a = atan(vP.y, vP.x);
        float outer = smoothstep(0.84, 0.90, r) * (1.0 - smoothstep(0.95, 1.0, r));
        float inner = smoothstep(0.56, 0.62, r) * (1.0 - smoothstep(0.68, 0.74, r));
        float segOuter = smoothstep(0.05, 0.25, sin((a + uTime * 1.1) * 8.0));
        float segInner = smoothstep(-0.15, 0.2, cos((a - uTime * 1.8) * 6.0));
        float glow = outer * (0.45 + 0.55 * segOuter) + inner * (0.35 + 0.65 * segInner);
        float alpha = glow * 0.78;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vCol * 1.25 + vec3(0.18, 0.14, 0.08) * outer, alpha);
      }`,
  })
}
function makeTowerSlashGeo() {
  return new T.RingGeometry(0.42, 1.06, 24, 1)
}
function makeTowerSlashMat() {
  return new T.ShaderMaterial({
    uniforms: { uSweep: { value: 0 }, uAlpha: { value: 0 }, uCol: { value: new T.Color(0xffd24a) } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    fog: false,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uSweep, uAlpha;
      uniform vec3 uCol;
      varying vec2 vP;
      void main(){
        float r = length(vP);
        float band = smoothstep(0.42, 0.66, r) * (1.0 - smoothstep(0.92, 1.06, r));
        float ang = atan(vP.y, vP.x) - uSweep;
        float arc = mod(ang + 6.2831853, 6.2831853);
        float blade = smoothstep(0.0, 0.18, arc) * (1.0 - smoothstep(0.35, 2.05, arc));
        float edge = smoothstep(0.76, 0.90, r) * (1.0 - smoothstep(0.92, 1.04, r)) * blade;
        float a = band * blade * uAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(uCol, vec3(1.0, 0.98, 0.88), edge * 0.85), a);
      }`,
  })
}

export function towerScene(k: Stage, g: Tower): Board {
  const { ground, portal, market, lightPath } = temple(k, g.map, g.ctx.level)
  for (const lamp of k.scene.children) {
    if (lamp instanceof T.HemisphereLight) {
      lamp.color.setHex(0x8fa8ff)
      lamp.groundColor.setHex(0x120d24)
      lamp.intensity = 0.58
    } else if (lamp instanceof T.DirectionalLight && lamp.position.x < 0) {
      lamp.position.set(-3, 5.5, 4.8)
      lamp.color.setHex(0xffeac2)
      lamp.intensity = 2.25
    }
  }
  const low = k.quality === 'low'
  const high = k.quality === 'high'
  const count = ground.length
  // Keep the animated guardian for closeups on WebGL2 skinning devices.
  const riggedBoss = !low && k.skinning !== false
  const source = (id: string) => {
    const detailed = high && ((id === prop.relic && count <= 14) || id === prop.wood || id === prop.crown)
    return k.geometry(id, !detailed)
  }
  const actorMat = low
    ? new T.MeshPhongMaterial({
        vertexColors: true,
        shininess: 35,
        specular: 0x44394b,
        emissive: 0x50131f,
      })
    : (k.lease?.('tower:guardian-skin', makeGuardianSkin) ?? makeGuardianSkin())
  const guardianUniforms = low
    ? undefined
    : (actorMat.userData.guardianUniforms as { uTime: { value: number }; uMotion: { value: number } })
  const treasureMat = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 78,
    specular: 0x92592c,
    emissive: 0x512303,
  })
  const pools: Copies[] = []
  const pool = (id: string, cap = count, mat: T.Material = treasureMat, geo = source(id)) => {
    const copies = new Copies(k, id, geo, mat, cap)
    pools.push(copies)
    return copies
  }
  const cast = {
    rat: pool(prop.rat, count, actorMat),
    armor: pool(prop.armor, count, actorMat),

    cache: pool(prop.cache),
    relic: pool(prop.relic, count + 3),
  }
  const prints = pool('footprints', 3 * count + 2, footprintMaterial(), new T.PlaneGeometry(2, 2))
  const halos = pool(
    'coronas',
    count + 2,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
      fog: false,
    }),
    softHalo(low),
  )
  const weapons = [
    pool(prop.wood, 1),
    pool(prop.gold, 1),
    cast.relic,
    pool('crescent', 2, treasureMat, crescent(source(prop.gold))),
  ]
  const crown = pool(prop.crown, 1)
  const coins = pool(prop.coin, low ? 16 : 42)
  const auraMat = low ? undefined : (k.lease?.('tower:aura-3d', makeAuraMat) ?? makeAuraMat())
  const auras = auraMat
    ? pool('auras-3d', Math.max(4, count), auraMat, k.fixture?.('tower:aura-3d', '1', makeAuraGeo) ?? makeAuraGeo())
    : undefined
  const slashMat = low ? undefined : (k.lease?.('tower:slash-3d', makeTowerSlashMat) ?? makeTowerSlashMat())
  const slashMesh = slashMat
    ? new T.Mesh(k.fixture?.('tower:slash-3d', '1', makeTowerSlashGeo) ?? makeTowerSlashGeo(), slashMat)
    : undefined
  if (slashMesh) {
    slashMesh.name = 'tower:slash-3d'
    slashMesh.renderOrder = 4
    slashMesh.visible = false
    k.group.add(slashMesh)
  }
  function makeGuardian() {
    const pose = new T.Group()
    pose.name = 'tower:rig:' + g.map.boss
    k.group.add(pose)
    const crest = regalia(k)
    const materials: T.MeshPhongMaterial[] = []
    if (!riggedBoss) {
      const shell = new T.MeshPhongMaterial({
        vertexColors: true,
        color: costume.boss,
        emissive: bossEmber,
        shininess: 43,
      })
      materials.push(shell)
      const model = new T.Mesh(source(prop.boss), shell)
      model.name = 'tower:' + prop.boss
      pose.add(model, crest)
      return { pose, materials, crest, clip: 'Idle' }
    }
    const model = k.model(prop.boss, 1, costume.boss)
    model.traverse((m) => {
      if (m instanceof T.Mesh && m.material instanceof T.MeshPhongMaterial) materials.push(m.material)
    })
    pose.add(model)
    k.action(model, 'Idle')
    const head = model.getObjectByName('Head')
    if (head) {
      // Native clips turn and recoil the head independently of the legs.
      // Convert the normalized mask into that joint's scaled local space.
      const unit = 1 / head.getWorldScale(new T.Vector3()).x
      crest.position.set(0, -0.346, 0.022).multiplyScalar(unit)
      crest.scale.setScalar(unit)
      head.add(crest)
    } else pose.add(crest)
    return { model, pose, materials, crest, clip: 'Idle' }
  }
  const guardian = makeGuardian()
  const cat = k.cat()
  const hero = new T.Group()
  hero.name = 'tower:emperor'
  hero.add(cat.root)
  k.group.add(hero)
  const glow = high ? new T.PointLight(0xffcf3e, 0, 604, 0) : undefined
  if (glow) k.group.add(glow)
  const temp = new T.Object3D()
  const view = new T.Vector3()
  const center = new T.Vector3()
  const camera = k.camera
  const behind = camera.getWorldDirection(new T.Vector3())
  const restZoom = camera.zoom
  let zoom = 1

  function ellipse(
    p: T.Vector3,
    w: number,
    depth: number,
    angle: number,
    height: number,
    color: number,
    kind: number,
  ) {
    temp.position.copy(p)
    temp.position.y += height
    temp.scale.set(w, depth, 1)
    temp.rotation.set(-PI * 0.5, angle, 0, 'YXZ')
    prints.stamp(temp, color, 0, kind)
  }
  function corona(p: T.Vector3, r: number, y: number, color: number) {
    temp.position.copy(p).addScaledVector(behind, r * 0.63)
    temp.position.y += y
    temp.quaternion.copy(camera.quaternion)
    temp.scale.set(r, r * 0.89, 1)
    halos.stamp(temp, color)
  }

  function place(time: number) {
    const a = g.shot
    for (const d of ground) {
      const { r, p, peak, unit, span, depth, yaw } = d
      const rig = r.type === 'boss' ? guardian : undefined
      if (rig) {
        rig.pose.visible = false
        if (rig.model) rig.model.visible = false
      }
      const cleared = g.cleared(r.id)
      const live = g.live(r)
      const focus = g.hover === r.id
      const isTarget = a?.to === r.id
      const hit = isTarget && a?.type !== 'boost' && a?.type !== 'return'
      const age = hit ? g.contactAge : -1
      const vanish = cleared && !g.movingAt(r)
      const dying = hit && vanish && age >= 0 && age < 0.21
      const bad = hit && a?.type === 'fail'
      const strike = hit && g.contactAge >= 0 && g.contactAge < 0.047
      if (cleared && r.id !== g.state.at) {
        const stamp = r.id === a?.prev && !g.ctx.reduce ? clamp(g.jumpAge / 0.128) : 1
        const size = stamp * Math.min(depth * 0.49, span * 0.24)
        ellipse(p, size, size, yaw, 3.1 * unit, r.type === 'relic' ? 0xffd044 : 0x4ed6ba, paw)
      }
      const boss = r.type === 'boss'
      const threat = !canEat(g.score, r) || r.type === 'mist'
      const phase = sin(time * 4 + r.id * 3.96)
      const glimmer = focus ? 0xffffff : r.type === 'mist' ? 0xe851ff : threat ? 0xff275b : 0x62ff93
      if ((live || boss || focus) && !vanish) {
        const s = focus ? 0.495 : 0.434 + 0.013 * phase
        ellipse(p, span * s, depth * s, yaw, 2.4 * unit, glimmer, chalk)
        if (boss || focus)
          ellipse(
            p,
            span * (s - 0.061),
            depth * (s - 0.061),
            yaw,
            2.7 * unit,
            boss ? 0xff8929 : 0xfff789,
            chalk,
          )
      }
      if (auras && !vanish && (boss || r.type === 'relic' || r.type === 'mist')) {
        temp.position.copy(p)
        temp.position.y += 4.2 * unit
        const rad = span * (boss ? 0.56 : 0.46)
        temp.scale.set(rad, 1, depth * (boss ? 0.56 : 0.46))
        temp.rotation.set(0, yaw, 0, 'YXZ')
        auras.stamp(temp, boss ? 0xff2950 : r.type === 'mist' ? 0xd255ff : 0xffcb3b)
      }
      if ((vanish && !dying) || r.type === 'start' || r.type === 'mist') continue
      const rat = r.type === 'rat'
      const relic = r.type === 'relic'
      const treasure = !foe(r)
      const dir = r.x > 360 ? -1 : 1
      const focusSize = focus ? (boss ? 1.04 : 1.09) : 1
      const bio = rat ? 0.91 : boss ? 0.8 : r.type === 'armor' ? 0.93 : relic ? 0.905 : 0.84
      const death = dying ? clamp(age / 0.205) : 0
      const hop = dying ? sin(death * PI) : 0
      const beat = g.ctx.reduce ? 0 : sin(time * (rat ? 6 : 3.4) + r.id * 2.89)
      const pulse = bad ? g.swat : 0
      const challenge = boss ? g.teaser * (0.028 + 0.018 * phase) : 0
      const size =
        r.size *
        peak *
        bio *
        focusSize *
        (1 - death ** 2 * 0.98) *
        (1 + pulse * 0.21 + challenge) *
        (boss ? 1 + (g.reveal - 1) * 0.47 : g.reveal)
      const h = size * (1 + beat * (rat ? 0.038 : 0.023))
      const w = boss
        ? Math.min(span * 0.589, 1.57 * r.size * unit * Math.sqrt(k.stretch)) *
          (size / (r.size * peak * bio)) *
          (1 - 0.011 * beat)
        : size * (1 - beat * 0.016) * (rat ? 1.21 : 1.07)
      const spin = treasure ? (relic ? 0.49 : 0.14) * phase : rat ? 0.84 : 0.16
      const arc = dying ? dir * death * 2.72 : 0
      const bob = relic ? 10 + phase * 6 : treasure ? 2 + phase * 2 : boss ? 4 + phase * 5 : 0
      const yaw2 = boss
        ? Math.atan2(camera.position.x - p.x, camera.position.z - p.z) + arc + 0.057 * phase
        : face + dir * spin + arc + (rat ? 0.091 * phase : 0)
      const m = rig?.pose ?? temp
      corona(
        p,
        size * (boss ? 0.96 : relic ? 0.81 : 0.77),
        size * 0.44,
        treasure ? 0xffbd28 : boss ? 0xff233d : rat ? 0xf63665 : 0xff5d20,
      )
      ellipse(
        p,
        Math.min(span * 0.35, size * (rat ? 0.57 : 0.5)),
        Math.min(depth * 0.38, w * 0.39),
        yaw,
        1.65 * unit,
        0x070822,
        shade,
      )
      if (pulse > 0) {
        const move = g.swatOffset(r)
        m.position.copy(k.point(r.x + move.x, r.y + move.y, r.z + 80 * pulse))
      } else m.position.copy(p)
      m.position.y += bob * unit + hop * r.size * 0.38 * unit
      // The rig pitches up during the opening challenge. Lower its center
      // just for that pose so the glare does not rise behind the number.
      if (boss && riggedBoss) m.position.y -= g.teaser * r.size * unit * 0.104
      m.position.x -= dir * death * unit * 49
      m.scale.set(w * (relic ? 1.44 : 1), h, boss ? h * 0.88 : w * (rat ? 0.516 : 1))
      m.rotation.set(
        -pulse * 0.38 - (rat ? 0.245 : boss ? 0.255 : 0.055),
        yaw2,
        arc + (relic ? -0.33 : 0.036 * beat) + pulse * dir * 0.395,
        'YXZ',
      )
      if (rig) {
        rig.pose.visible = true
        if (rig.model) rig.model.visible = true
        rig.crest.material.color.setScalar(strike ? 5 : 1 + Math.max(0, phase) * 0.25)
        for (const material of rig.materials) material.emissive.setHex(strike ? white : bossEmber)
        const clip = dying ? 'Death' : pulse > 0 || focus || (boss && g.teaser > 0.3) ? 'Attack' : 'Idle'
        if (rig.model && rig.clip !== clip) {
          k.action(rig.model, clip, 0.05, clip !== 'Death')
          rig.clip = clip
        }
      } else if (r.type !== 'boss') cast[r.type].stamp(m, costume[r.type], strike ? 7.5 : 0)
    }
  }

  let signaled: Tower['shot']
  function emperor(time: number) {
    const pt = g.hero(),
      a = g.shot
    const tier = g.poseTier,
      flare = g.equipPulse
    if (a && a.fired && a.evolved && !g.ctx.reduce && signaled !== a) {
      cat.impulse?.('evolve', 0.78 + tier * 0.12)
      signaled = a
    }
    const age = g.contactAge
    const flying = age < 0
    const leap = flying && a ? sin(PI * clamp(g.jumpAge / a.impact)) : 0
    const reduced = g.ctx.reduce
    const hit = g.shot?.type === 'fail'
    const landing = g.dramatic
    const poseClock = time
    const bounce = hit && age >= 0 ? sin(PI * clamp(age / 0.43)) : 0
    const upset = hit && age >= 0
    const squish = g.flattened
    const swell = clamp(g.shine.x)
    const hop = landing > 0 && !reduced ? Math.sin(PI * landing) : 0
    const swing = reduced ? 0 : flying ? leap * 0.87 : Math.sin(clamp((age + 0.044) / 0.26) * PI)
    const pos = k.point(pt.x, pt.y, pt.z)
    const unit = -view.copy(pos).applyMatrix4(camera.matrixWorldInverse).z / 2000
    const peak = unit / Math.max(0.55, (pt.y - k.project(view.copy(pos).setY(pos.y + 100 * unit)).y) / 100)
    const dir = pt.x > 364 ? -1 : 1
    const tease = g.teaser
    const body = pt.size * peak * mix(1.025 + tier * 0.017 + tease * 0.085, 0.94, landing) * g.reveal
    const lean = dir * (1 - landing) * (0.24 + leap * 0.41 + tease * 0.14 * sin(time * 6))
    const squash = Math.min(0.4, Math.max(-0.31, g.squash.x))
    const scaleY = Math.max(0.2, 1 + squash - squish * 0.73)
    const invRootY = Math.min(1.65, 1 / Math.sqrt(scaleY))
    hero.position.copy(pos)
    hero.position.y += hop * 44 * unit + tease * unit * (4 + sin(8 * time) * 4)
    hero.rotation.set(
      -0.07 - landing * 0.15,
      face + lean + hop * 0.44,
      bounce * dir * 0.87 - leap * dir * 0.24 + tease * 0.063 * cos(7 * time),
      'YXZ',
    )
    hero.scale.set((body * invRootY) / 3.2, (body * scaleY) / 3.2, (body * invRootY) / 3.2)
    cat.face(
      upset
        ? 'wronged_tears'
        : g.riskyHover
          ? 'panic_roll'
          : landing > 0.62
            ? 'throne_rain'
            : flying || swing > 0.22
              ? 'berserk_redeye'
              : tier === 3
                ? 'shades_jackpot'
                : 'smirk_scheming',
    )
    cat.pose(
      poseClock,
      upset
        ? 'worried'
        : landing > 0.63
          ? 'happy'
          : flying
            ? 'jump'
            : age < 0.27
              ? 'happy'
              : tease > 0.12
                ? 'wave'
                : 'idle',
      Math.max(0.58, swing, tease),
    )
    corona(
      hero.position,
      body * (0.83 + 0.08 * swell + 0.21 * flare),
      body * 0.46,
      tier ? 0xffac1e : 0x22cfff,
    )
    if (tier > 0 && landing < 0.4) {
      corona(hero.position, body * (0.65 + 0.33 * flare + 0.04 * tier), body * 0.67, 0xffd335)
      if (flare > 0.02)
        ellipse(pos, body * (0.52 + 0.36 * (1 - flare)), body * 0.47, face, 4.25 * unit, 0xffc421, chalk)
    }
    if (landing < 0.11) ellipse(pos, body * 0.45, body * 0.26, face, 2.15 * unit, 0x060622, shade)
    if (tier > 0 && landing < 0.1 && (!flying || reduced))
      ellipse(
        pos,
        body * (0.47 + 0.03 * sin(time * 5)),
        body * 0.35,
        face,
        3.2 * unit,
        tier === 3 ? 0xffd934 : 0x59fcff,
        chalk,
      )
    // Gear follows the hero on a separate socket so the legacy rig and a
    // future replacement rig can share attack arcs without mutating bones.
    const size = body * [0.71, 1.05, 1.24, 1.27][tier] * (1 + 0.09 * swell + 0.21 * flare)
    const arm = body * (0.41 + 0.042 * tier)
    const angle = face + 0.14 * dir
    const z = body * 0.18
    const twist = reduced ? 0 : cos(time * 4.1) * 0.067 + tease * sin(time * 8) * 0.31 + flare * 0.23
    temp.position.set(
      pos.x + cos(face) * arm * dir + z * sin(face),
      hero.position.y + body * (0.15 + 0.105 * swing) * scaleY,
      pos.z - sin(face) * arm * dir + z * cos(face),
    )
    temp.rotation.set(0.04, angle + (dir > 0 ? 0 : PI), -(0.315 + 1.7 * swing + twist), 'YXZ')
    temp.scale.set(size * (tier === 2 ? 1.46 : 1), size * scaleY, size)
    weapons[tier].stamp(temp, tier === 0 ? 0xe2bb73 : white, 0.25 * swell + 0.32 * flare + 0.085 * tier)
    if (glow) {
      glow.position.copy(pos)
      glow.position.y += body
      glow.position.z += 84
      glow.intensity = 0.65 + 3.85 * Math.max(swell, flare, landing * 0.715)
    }
    if (g.finishTime > 0) {
      // The emperor already wears a crown. The stolen trophy bursts out
      // of the portal and lands beside him, never stacked on his head.
      const r = g.map.rooms[g.map.boss]
      const x = mix(r.x, 153, landing) - hop * 125
      const y = mix(r.y - r.size * 0.3, 686, landing) - hop * 183 + sin(time * 5) * 8
      temp.position.copy(k.point(x, y, 496))
      temp.rotation.set(-0.15, face + time * 0.95, 0.17 * cos(time * 3.2), 'YXZ')
      temp.scale.setScalar(mix(54, 77, landing) * clamp(g.finishTime / 0.16))
      crown.stamp(temp)
    }
    // Next-hit weapon stamp from tier 1 (axe) upward — reuse existing relic pool.
    if (!reduced && tier >= 1 && age >= 0 && age < 0.28 && !upset && a?.type !== 'return') {
      const full = clamp(age / 0.07) * clamp((0.28 - age) / 0.135)
      const h = body * full * (tier === 3 ? 2.4 : tier === 2 ? 1.8 : 1.45)
      temp.position.copy(pos)
      temp.position.y += h * 1.08 + (1 - full) * body * 0.49
      temp.rotation.set(0.1, face, PI - 0.15 * dir, 'YXZ')
      temp.scale.set(h * 2.1, h, h)
      cast.relic.stamp(temp, white, 1.22)
    }
  }

  function shower(time: number) {
    const age = g.finishTime
    if (age < 0.024 || age > 1.56 || g.ctx.reduce) return
    const r = g.map.rooms[g.map.boss]
    const n = low ? 16 : 42
    for (let i = 0; i < n; i++) {
      const a = age - (i % 7) * 0.04
      if (a <= 0) continue
      const speed = 190 + ((i * 83) % 416)
      const theta = i * 2.39994
      const gain = clamp(a / 0.12) * clamp((1.52 - age) / 0.22)
      const px = mix(r.x, 360, clamp(a * 1.6)) + cos(theta) * a * speed
      const py = r.y - 47 - (94 + sin(theta) * 267) * a + 598 * a * a
      if (px < -80 || px > 800 || py > 1280) continue
      const z = 185 + (i % 5) * 103
      center.copy(k.point(px, py, z))
      const size = (19 + ((i * 7) % 22)) * gain
      temp.position.copy(center)
      temp.rotation.set(time * 3.9 + theta, time * 6.1 + theta, theta + a * 3.7, 'YXZ')
      temp.scale.setScalar(size)
      coins.stamp(temp, white, 0.12)
    }
  }
  return {
    sync(_time, dt) {
      if (camera.zoom !== restZoom) {
        camera.zoom = restZoom
        camera.updateProjectionMatrix()
      }
      for (const pool of pools) pool.object.count = 0
      const t = g.timeScale
      if (guardianUniforms) {
        guardianUniforms.uTime.value = g.ctx.reduce ? 0 : t
        guardianUniforms.uMotion.value = g.ctx.reduce ? 0 : 1
      }
      if (auraMat) auraMat.uniforms.uTime.value = g.ctx.reduce ? 0 : t
      if (slashMesh && slashMat) {
        slashMesh.visible = false
        if (!g.ctx.reduce) {
          if (g.shot && g.swat > 0) {
            const to = g.map.rooms[g.shot.to]
            const off = g.swatOffset(to)
            slashMesh.visible = true
            slashMesh.position.copy(k.point(to.x + off.x, to.y + off.y - to.size * 0.34, to.z + 45))
            slashMesh.quaternion.copy(camera.quaternion)
            const sc = to.size * 0.86
            slashMesh.scale.set(sc, sc, 1)
            slashMat.uniforms.uSweep.value = -1.2 + clamp((g.bounceTime + 0.067) / 0.184) * 2.2
            slashMat.uniforms.uAlpha.value = g.swat * 0.92
            slashMat.uniforms.uCol.value.setHex(0xff425c)
          } else {
            for (let i = g.trails.length - 1; i >= 0; i--) {
              const strike = g.trails[i]
              const st = g.time - strike.time - strike.impact
              if (st < 0 || st > 0.215) continue
              const shock = clamp(1 - st / 0.215)
              const pt = g.map.rooms[strike.to]
              slashMesh.visible = true
              slashMesh.position.copy(k.point(pt.x, pt.y - pt.size * 0.44, pt.z + 55))
              slashMesh.quaternion.copy(camera.quaternion)
              const sc = pt.size * (strike.type === 'finish' ? 1.55 : 1.05)
              slashMesh.scale.set(sc, sc, 1)
              slashMat.uniforms.uSweep.value = st * 6.5 - 0.8
              slashMat.uniforms.uAlpha.value = shock * 0.95
              slashMat.uniforms.uCol.value.setHex(strike.type === 'fail' ? 0xff3b58 : 0xffdb58)
              break
            }
          }
        }
      }
      market(t, g.progress, dt, g.ctx.reduce)
      lightPath(g.state.mask)
      const destruction = g.finishTime < 0 ? 0 : clamp(g.contactAge / 0.27)
      portal.visible = destruction < 1
      portal.scale.setScalar(
        (1 + 0.025 * sin(3.1 * t) + 0.25 * sin(destruction * PI)) * (1 - destruction ** 2),
      )
      portal.rotation.z = 0.046 * sin(t * 1.8) + destruction * 0.74
      place(t)
      emperor(t)
      if (g.finishTime >= 0.024) shower(t)
      for (const pool of pools) pool.done()
      // Evolve/finish push-in up to ~6%; idle stays at rest zoom for projection tests.
      const cap = !g.ctx.reduce && (g.shot?.evolved || g.shot?.type === 'finish') ? 0.06 : 0.038
      zoom =
        1 +
        (g.ctx.reduce ? 0 : Math.max(-0.012, Math.min(cap, g.camera.x * 0.5)) + g.dramatic * 0.057)
      if (zoom !== 1) {
        camera.zoom = restZoom * zoom
        camera.updateProjectionMatrix()
      }
    },
    hud(c) {
      paintHUD(c, g, zoom)
    },
    dispose() {
      camera.zoom = restZoom
      camera.updateProjectionMatrix()
    },
  }
}
