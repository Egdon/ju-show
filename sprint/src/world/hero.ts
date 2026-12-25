import * as T from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Spring } from '../core/spring'
import type { CatPose, Face, HeroRig, Quality } from '../core/types'
import { shared } from './lifetime'
import type { Kit } from './kit'

// The skinned emperor of the gate run. One GLB (three detail meshes, shades,
// 41 bones, clips) plus one atlas loaded as an ordinary image, so no runtime
// ever has to decode a picture out of a binary blob. tools/hero_bake.py writes
// both; its UVs are plain floats in 0..1.
export const heroModel = 'hero_emperor_cat'
export const heroAtlas = 'tex_hero_emperor_albedo'

const { min, max, abs, sin, PI } = Math
const faces: Face[] = [
  'panic_roll',
  'smirk_scheming',
  'shades_jackpot',
  'berserk_redeye',
  'wronged_tears',
  'throne_rain',
]
const base = ['idle', 'run_start', 'run', 'turn_cheer', 'cheer'] as const
type Base = (typeof base)[number]
const layers = ['lean_left', 'lean_right', 'fire_a', 'fire_b', 'hit', 'evolve'] as const
type Layer = (typeof layers)[number]
// Seconds to blend into each base state.
const fade: Record<Base, number> = { idle: 0.22, run_start: 0.1, run: 0.1, turn_cheer: 0.12, cheer: 0.16 }
const startRate = 1.6
const turnRate = 1.6

export type HeroAsset = {
  scene: T.Group
  clips: Record<string, T.AnimationClip>
  atlas: T.Texture
  runSpeed: number
}

const upper = /^(spine|chest|neck|head|jaw|ear_|crown|shoulder_|upper_arm_|forearm_|hand_|medal)/
const boneOf = (track: T.KeyframeTrack) => track.name.slice(0, track.name.lastIndexOf('.'))

// The stage drives faces and blink itself. A channel that never leaves its
// reference (the rest pose, or frame 0 for an additive layer) changes nothing,
// but costs a binding and an interpolant in every action of every mount.
function moves(track: T.KeyframeTrack, reference: ArrayLike<number>) {
  if (track.name.endsWith('.morphTargetInfluences')) return false
  const size = track.getValueSize(),
    values = track.values
  for (let i = 0; i < values.length; i++) if (abs(values[i] - reference[i % size]) > 1e-4) return true
  return false
}

// Additive layers are deltas against their own first frame. The legs stay with
// the run cycle underneath, so a recoil or a flinch never makes a paw skate.
// makeClipAdditive writes in place, hence the copies.
function additive(clip: T.AnimationClip, name: string, keep: (track: T.KeyframeTrack) => boolean) {
  const tracks = clip.tracks.filter((t) => keep(t) && moves(t, t.values)).map((t) => t.clone())
  return T.AnimationUtils.makeClipAdditive(new T.AnimationClip(name, clip.duration, tracks), 0)
}

// The victory clips are authored around a front facing model. In the game the
// root stays turned away from the camera, so turn the clip root by half a turn.
function turned(clip: T.AnimationClip) {
  const half = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -PI)
  const at = clip.tracks.findIndex((t) => t.name === 'root.quaternion')
  const root =
    at < 0 ? new T.QuaternionKeyframeTrack('root.quaternion', [0], [0, 0, 0, 1]) : clip.tracks[at].clone()
  const q = new T.Quaternion(),
    last = new T.Quaternion(),
    values = root.values
  for (let i = 0; i < values.length; i += 4) {
    q.fromArray(values, i).premultiply(half)
    if (i && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
    q.toArray(values, i)
    last.copy(q)
  }
  const tracks = clip.tracks.slice()
  tracks[at < 0 ? tracks.length : at] = root
  return new T.AnimationClip(clip.name, clip.duration, tracks)
}

export function prepareHero(gltf: Pick<GLTF, 'scene' | 'animations'>, atlas: T.Texture): HeroAsset {
  let runSpeed = 0
  gltf.scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    runSpeed ||= Number((o.material as T.Material).userData.runSpeed) || 0
    shared(o.geometry)
  })
  const source = Object.fromEntries(gltf.animations.map((a) => [a.name, a]))
  for (const name of [...base, 'lean_left', 'lean_right', 'fire', 'hit', 'evolve'])
    if (!source[name]) throw Error('Hero clip missing: ' + name)
  if (!(runSpeed > 0)) throw Error('Hero run speed missing')
  for (const name of ['hero_high', 'hero_med', 'hero_low', 'hero_shades'])
    if (!(gltf.scene.getObjectByName(name) instanceof T.SkinnedMesh)) throw Error('Hero mesh missing: ' + name)
  const rest = (t: T.KeyframeTrack) => {
    const node = gltf.scene.getObjectByName(boneOf(t))!
    const key = t.name.slice(t.name.lastIndexOf('.') + 1) as 'position' | 'quaternion' | 'scale'
    return node[key].toArray() as number[]
  }
  const posed = (clip: T.AnimationClip) => {
    clip.tracks = clip.tracks.filter(
      (t) => !t.name.endsWith('.morphTargetInfluences') && moves(t, rest(t)),
    )
    return clip
  }
  const lean = (t: T.KeyframeTrack) => upper.test(boneOf(t)) || /^(tail_|cape_)/.test(boneOf(t))
  const above = (t: T.KeyframeTrack) => upper.test(boneOf(t))
  const fire = additive(source.fire, 'fire', above)
  // the hop and the spin of the tier up ride on the root
  const evolve = additive(source.evolve, 'evolve', (t) => above(t) || boneOf(t) === 'root')
  const clips: Record<string, T.AnimationClip> = {
    idle: posed(source.idle),
    run_start: posed(source.run_start),
    run: posed(source.run),
    turn_cheer: posed(turned(source.turn_cheer)),
    cheer: posed(turned(source.cheer)),
    lean_left: additive(source.lean_left, 'lean_left', lean),
    lean_right: additive(source.lean_right, 'lean_right', lean),
    fire,
    // Two actions need two clips. Their tracks are read only, so one set serves
    // both, and the same goes for the calm tier up without the root.
    fire_b: new T.AnimationClip('fire_b', fire.duration, fire.tracks, fire.blendMode),
    hit: additive(source.hit, 'hit', above),
    evolve,
    evolve_calm: new T.AnimationClip(
      'evolve_calm',
      evolve.duration,
      evolve.tracks.filter((t) => boneOf(t) !== 'root'),
      evolve.blendMode,
    ),
  }
  return { scene: gltf.scene as T.Group, clips, atlas, runSpeed }
}

export function disposeHero(asset: HeroAsset) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>()
  asset.scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    geometries.add(o.geometry)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
    if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) m.dispose()
}

// The same soft velvet response as the plush shader of the other cats, driven
// by the painted atlas. It is lit in view space and not tone mapped, so the
// authored orange and gold survive both themes.
function velvet() {
  return new T.ShaderMaterial({
    name: 'Hero velvet',
    uniforms: {
      map: { value: null as T.Texture | null },
      dusk: { value: 0.12 },
      costume: { value: 0 },
      unpack: { value: new T.Matrix4() },
    },
    vertexShader: `
    #include <common>
    #include <morphtarget_pars_vertex>
    #include <skinning_pars_vertex>
    uniform mat4 unpack;
    varying vec3 rest;
    varying vec2 coord;
    varying vec3 facing;
    varying vec3 seen;
    void main(){
      coord=uv;
      rest=(unpack*vec4(position,1.)).xyz;
      #include <beginnormal_vertex>
      #include <morphnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <defaultnormal_vertex>
      facing=transformedNormal;
      #include <begin_vertex>
      #include <morphtarget_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      seen=-mvPosition.xyz;
    }`,
    fragmentShader: `
    uniform sampler2D map;
    uniform float dusk;
    uniform int costume;
    varying vec3 rest;
    varying vec2 coord;
    varying vec3 facing;
    varying vec3 seen;
    void main(){
      vec3 N=normalize(facing),V=normalize(seen);
      vec3 paint=texture2D(map,coord).rgb;
      // The camera follows from behind. Continue the temples around the
      // head in bind space so the strap follows every turn and flinch.
      if(costume==2 && coord.y<.70 && rest.z<.10){
        float d=abs(rest.y-2.09+.10*rest.z);
        float clasp=abs(rest.x)+d;
        vec3 band=mix(vec3(.013,.019,.044),vec3(1.,.66,.095),1.-smoothstep(.085,.115,clasp));
        paint=mix(paint,band,1.-smoothstep(.085,.115,d));
      }
      // See CAPE_OUT and the gold swatch in tools/hero_model.py. glTF
      // stores V from the top, unlike the Blender atlas coordinates.
      if(costume==5 && coord.x<.50 && coord.y>.71){
        float braid=abs(coord.y-.92+.21*abs(coord.x-.25));
        paint*=vec3(1.55,.64,1.1);
        paint=mix(paint,vec3(1.,.65,.10),1.-smoothstep(.009,.016,braid));
      }
      if(costume==7 && coord.x>.668 && coord.x<.73 && coord.y>.946)
        paint=paint*vec3(1.3,1.35,1.)+vec3(.33,.17,.02);
      float w=clamp(.44+.56*dot(N,vec3(-.49,.73,.47)),0.,1.);
      float f=dot(N,vec3(.85,.25,.465))*.5+.5;
      float rim=pow(1.-clamp(dot(N,V),0.,1.),2.1);
      float back=pow(clamp(dot(N,vec3(.64,.62,-.45)),0.,1.),2.2);
      vec3 light=mix(vec3(.66,.50,.50),vec3(1.29,1.20,1.11),smoothstep(.0,1.,w))+f*vec3(.08,.095,.12);
      vec3 sky=mix(vec3(1.,.77,.48),vec3(.69,.86,1.),dusk);
      vec3 c=paint*light+sky*rim*(.085+.11*back)*(.35+.65*paint);
      vec3 R=reflect(-V,N);
      c+=vec3(.11)*pow(clamp(dot(R,vec3(-.51,.62,.60)),0.,1.),36.);
      vec3 top=max(c-.82,vec3(0.));
      gl_FragColor=vec4(min(c,vec3(.82))+top/(1.+top*5.5),1.);
      #include <colorspace_fragment>
    }`,
  })
}

const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt))
const approach = (from: number, to: number, step: number) =>
  from < to ? min(to, from + step) : max(to, from - step)

export function createHero(kit: Kit, spare = false): HeroRig | undefined {
  const asset = kit.bank?.hero
  if (!asset) return
  // A heavier set, such as the seasonal bridge, takes one mesh step down so
  // that the gate stays inside the triangle budget of its tier.
  const tier: Record<Quality, string> = spare
    ? { high: 'hero_med', med: 'hero_low', low: 'hero_low' }
    : { high: 'hero_high', med: 'hero_med', low: 'hero_low' }
  const root = new T.Group()
  root.name = 'Royal Cat'
  const model = clone(asset.scene) as T.Group
  root.add(model)
  const bones = new Map<string, T.Object3D>()
  const meshes: T.SkinnedMesh[] = []
  model.traverse((o) => {
    if (o instanceof T.SkinnedMesh) meshes.push(o)
    else if ((o as T.Bone).isBone) bones.set(o.name, o)
  })
  const body = meshes.find((m) => m.name === tier[kit.quality])!
  const shades = meshes.find((m) => m.name === 'hero_shades')!
  const material = kit.lease('hero-velvet', velvet)
  material.uniforms.map.value = asset.atlas
  material.uniforms.unpack.value.copy(body.matrix)
  const costume = kit.skin
  material.uniforms.costume.value = costume
  // Only the cloned skeleton is dressed. Keep the shared GLB untouched
  // and let the existing animation tracks drive the crown and cape.
  if (costume === 3) bones.get('medal')!.scale.multiplyScalar(1.15)
  if (costume === 5) {
    for (const name of ['cape_L_1', 'cape_R_1']) {
      const side = bones.get(name)!
      side.position.x *= 1.55
      side.scale.x *= 1.35
    }
  }
  if (costume === 7) bones.get('crown')!.scale.multiplyScalar(1.3)
  for (const mesh of meshes) {
    if (mesh !== body && mesh !== shades) {
      mesh.removeFromParent()
      continue
    }
    mesh.material = material
    mesh.frustumCulled = false
  }
  // one skeleton, one bone texture
  shades.skeleton = body.skeleton
  shades.visible = false

  const mixer = new T.AnimationMixer(model)
  const actions = new Map<Base | Layer, T.AnimationAction>()
  function action(key: Base | Layer, clip: T.AnimationClip) {
    const a = mixer.clipAction(clip)
    a.setEffectiveWeight(0)
    a.play()
    actions.set(key, a)
    return a
  }
  for (const name of base) action(name, asset.clips[name])
  action('lean_left', asset.clips.lean_left)
  action('lean_right', asset.clips.lean_right)
  action('fire_a', asset.clips.fire)
  action('fire_b', asset.clips.fire_b)
  action('hit', asset.clips.hit)
  action('evolve', asset.clips.evolve)
  const calmEvolve = mixer.clipAction(asset.clips.evolve_calm)
  calmEvolve.setEffectiveWeight(0)
  calmEvolve.play()

  const weight: Record<Base, number> = { idle: 1, run_start: 0, run: 0, turn_cheer: 0, cheer: 0 }
  const clock: Record<Base, number> = { idle: 0, run_start: 0, run: 0, turn_cheer: 0, cheer: 0 }
  let state: Base = 'idle'
  let last = NaN
  let started = false
  let steer = 0,
    road = 0,
    calm = false
  const lean = new Spring()
  const sway = new Spring()
  let kickA = 9,
    kickB = 9,
    newest: 'fire_a' | 'fire_b' = 'fire_b',
    flinch = 9,
    bloom = 9,
    grand = false
  let expression: Face = 'smirk_scheming'
  const mix = new Float32Array(faces.length)
  mix[faces.indexOf(expression)] = 1
  let glasses = 0

  // Secondary motion from steering, on top of whatever the clips do.
  const trailing = (
    [
      ['cape_L_2', 0.3],
      ['cape_C_2', 0.3],
      ['cape_R_2', 0.3],
      ['cape_L_3', 0.55],
      ['cape_C_3', 0.55],
      ['cape_R_3', 0.55],
      ['cape_L_4', 0.7],
      ['cape_C_4', 0.7],
      ['cape_R_4', 0.7],
      ['tail_2', 0.45],
      ['tail_3', 0.7],
      ['tail_4', 0.9],
    ] as const
  ).flatMap(([name, share]) => {
    const bone = bones.get(name)
    return bone ? [{ bone, share, cape: name[0] === 'c', rest: bone.quaternion.clone() }] : []
  })
  const frame = new T.Quaternion(),
    parent = new T.Quaternion(),
    offset = new T.Quaternion(),
    swing = new T.Euler()

  const rootScale = () => max(0.05, root.scale.y)

  // the way the chest faces, measured against the bind pose
  const chest = bones.get('chest')!
  model.updateWorldMatrix(true, true)
  const unbound = chest.getWorldQuaternion(new T.Quaternion()).invert()
  const facing = new T.Quaternion(),
    ahead = new T.Vector3()

  function update(dt: number, want: Base) {
    if (want !== state) {
      if (want === 'run' && (state === 'run' || state === 'run_start')) want = state
      else if (want === 'run') {
        want = 'run_start'
        clock.run_start = 0
        clock.run = 0
      } else if (want === 'turn_cheer' && (state === 'turn_cheer' || state === 'cheer')) want = state
      else if (want === 'turn_cheer') {
        clock.turn_cheer = 0
        clock.cheer = 0
      }
      state = want
    }
    const duration = (name: Base) => asset!.clips[name].duration
    clock.idle = (clock.idle + dt) % duration('idle')
    if (state === 'run_start') {
      clock.run_start = min(duration('run_start'), clock.run_start + dt * startRate)
      if (clock.run_start >= duration('run_start')) state = 'run'
    }
    if (state === 'run') {
      // The stride rate follows the road, so that a planted paw stays put.
      const rate = min(3.2, road / rootScale() / asset!.runSpeed)
      clock.run = (clock.run + dt * rate) % duration('run')
    }
    if (state === 'turn_cheer') {
      clock.turn_cheer = min(duration('turn_cheer'), clock.turn_cheer + dt * turnRate)
      if (clock.turn_cheer >= duration('turn_cheer')) state = 'cheer'
    }
    if (state === 'cheer') clock.cheer = (clock.cheer + dt) % duration('cheer')

    let total = 0
    for (const name of base) {
      weight[name] = started ? approach(weight[name], +(name === state), dt / fade[name]) : +(name === state)
      total += weight[name]
    }
    for (const name of base) {
      const a = actions.get(name)!
      a.time = clock[name]
      a.weight = weight[name] / total
    }

    // lean: smoothed steering, one additive pose per side
    const bank = lean.step(max(-1, min(1, steer)), dt, 'camFollow') * (calm ? 0.4 : 1)
    for (const [key, w] of [
      ['lean_left', max(0, -bank)],
      ['lean_right', max(0, bank)],
    ] as const) {
      const a = actions.get(key)!
      a.time = asset!.clips[key].duration
      a.weight = min(1, w)
    }

    // fire: two copies take turns, the older one fades out as the newer one
    // kicks, so that a stream of shots never snaps back to the start pose.
    kickA += dt
    kickB += dt
    const force = calm ? 0.25 : 0.62
    for (const [key, age] of [
      ['fire_a', kickA],
      ['fire_b', kickB],
    ] as const) {
      const a = actions.get(key)!
      const length = a.getClip().duration
      const goal = age < length && key === newest ? force : 0
      a.weight = approach(a.weight, goal, (dt * force) / (goal ? 0.035 : 0.09))
      a.time = min(length - 1e-3, age)
    }

    flinch += dt
    bloom += dt
    for (const [a, age, strength] of [
      [actions.get('hit')!, flinch, calm ? 0.45 : 1],
      [actions.get('evolve')!, bloom, grand && !calm ? 1 : 0],
      [calmEvolve, bloom, calm ? 0.5 : grand ? 0 : 1],
    ] as const) {
      const length = a.getClip().duration
      a.time = min(length - 1e-3, age)
      a.weight = age < length ? strength * min(1, (age + 1e-3) / 0.05, (length - age) / 0.12) : 0
    }

    for (const t of trailing) t.bone.quaternion.copy(t.rest)
    mixer.update(0)
    // cape and tail trail behind a slide and swing through when it stops
    const drag = sway.step(max(-1, min(1, steer)), dt, 'capeTailLag') * (calm ? 0.3 : 1)
    root.updateWorldMatrix(true, true)
    root.getWorldQuaternion(frame).invert()
    for (const t of trailing) {
      t.rest.copy(t.bone.quaternion)
      if (abs(drag) < 1e-4) continue
      // Screen right is the cat's right, so the cloth trails to its left.
      swing.set(0, -0.26 * drag * t.share, (t.cape ? 0.2 : 0.08) * drag * t.share)
      offset.setFromEuler(swing)
      t.bone.parent!.getWorldQuaternion(parent).premultiply(frame)
      offset.premultiply(parent.clone().invert()).multiply(parent)
      t.bone.quaternion.premultiply(offset)
    }
  }

  function express(dt: number, time: number) {
    const shaded =
      expression === 'shades_jackpot' ||
      (costume === 2 && (expression === 'smirk_scheming' || expression === 'berserk_redeye'))
    glasses = approach(glasses, +shaded, dt * 6)
    if (costume === 2) material.uniforms.costume.value = glasses > 0.5 ? 2 : 0
    shades!.visible = glasses > 0.001
    if (shades!.visible) shades!.morphTargetInfluences![0] = (1 - glasses) ** 2
    const slots = body!.morphTargetDictionary!,
      out = body!.morphTargetInfluences!
    for (let i = 0; i < faces.length; i++) {
      mix[i] = approach(mix[i], +(faces[i] === expression), dt * 9)
      out[slots[faces[i]]] = mix[i]
    }
    // a quick blink whenever the eyes are open and visible
    const phase = (time + 1.1) % 3.2
    const open = expression !== 'throne_rain' && !shaded
    out[slots.blink] = open && phase < 0.15 ? sin((PI * phase) / 0.15) : 0
  }

  function pose(time: number, pose_: CatPose = 'idle') {
    const t = Number.isFinite(time) ? time : 0
    const dt = Number.isNaN(last) ? 0 : max(0, min(0.1, t - last))
    last = t
    update(
      dt,
      pose_ === 'run' ? 'run' : pose_ === 'happy' || pose_ === 'jump' || pose_ === 'wave' ? 'turn_cheer' : 'idle',
    )
    express(started ? dt : 9, t)
    started = true
  }

  const rig: HeroRig = {
    root,
    pose,
    face(f: Face) {
      expression = f
    },
    impulse(kind, strength = 1) {
      if (!(strength > 0)) return
      if (kind === 'fire') {
        if (newest === 'fire_a') {
          newest = 'fire_b'
          kickB = 0
        } else {
          newest = 'fire_a'
          kickA = 0
        }
      } else if (kind !== 'jump' && (bloom > 0.8 || (kind === 'evolve' && !grand))) {
        // a new weapon earns the spin, anything smaller only the pop
        grand = kind === 'evolve'
        bloom = 0
      }
    },
    hit() {
      if (flinch > 0.3) flinch = 0
    },
    drive(lateral, groundSpeed, reduce) {
      steer = Number.isFinite(lateral) ? lateral : 0
      road = Number.isFinite(groundSpeed) ? max(0, groundSpeed) : 0
      calm = reduce
    },
    anchor(name, out) {
      const bone = bones.get(name)
      if (!bone) return out.set(0, 0, 0)
      bone.updateWorldMatrix(true, false)
      return out.setFromMatrixPosition(bone.matrixWorld)
    },
    heading() {
      chest.updateWorldMatrix(true, false)
      ahead.set(0, 0, 1).applyQuaternion(chest.getWorldQuaternion(facing).multiply(unbound))
      return Math.atan2(ahead.x, ahead.z)
    },
  }
  kit.retire.add(() => {
    mixer.stopAllAction()
    mixer.uncacheRoot(model)
    body.skeleton.dispose()
    // the pooled material must not keep the released atlas alive
    material.uniforms.map.value = null
  })
  rig.pose(0)
  // the first pose of a mount snaps, it does not blend from the bind pose
  started = false
  last = NaN
  return rig
}
