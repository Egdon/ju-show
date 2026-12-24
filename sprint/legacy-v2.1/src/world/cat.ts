import * as T from 'three'
import { Spring } from '../core/spring'
import type { CatPose, CatRig, Face } from '../core/types'
import type { Kit } from './kit'
import { plush } from './mascot'
import { pocketCat } from './kittens'

const { sin, cos, PI, abs, min, max } = Math
const up = new T.Vector3(0, 1, 0)
const side = [-1, 1] as const
function joint(name: string, p?: T.Group, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.name = name
  node.position.set(x, y, z)
  if (p) p.add(node)
  return node
}
function accessory(kit: Kit, parent: T.Group, name: string) {
  const g = joint(name, parent)
  return {
    g,
    bake() {
      kit.batch(g)
      for (const m of g.children)
        if (m instanceof T.Mesh) {
          m.material = new T.MeshPhongMaterial({
            vertexColors: true,
            shininess: 88,
            specular: 0x353442,
            side: T.DoubleSide,
          })
        }
      return g
    },
  }
}
function glasses(kit: Kit, head: T.Group) {
  const a = accessory(kit, head, 'Drop shades'),
    g = a.g
  const bridge = kit.box(0.42, 0.065, 0.059, 0xffc736, 0.024)
  bridge.position.set(0, 0.106, 0.071)
  g.add(bridge)
  for (const s of side) {
    const shell = joint('Lens', g, s * 0.431, 0.008, 0)
    shell.rotation.y = 0.29 * s
    const shape = new T.Shape()
    shape.moveTo(-0.36, 0.12)
    shape.quadraticCurveTo(-0.36, 0.22, -0.18, 0.222)
    shape.lineTo(0.238, 0.222)
    shape.quadraticCurveTo(0.38, 0.217, 0.364, 0.121)
    shape.lineTo(0.334, -0.063)
    shape.quadraticCurveTo(0.299, -0.239, 0.082, -0.244)
    shape.lineTo(-0.064, -0.244)
    shape.quadraticCurveTo(-0.281, -0.238, -0.316, -0.074)
    shape.closePath()
    const lens = new T.ExtrudeGeometry(shape, {
      depth: 0.038,
      bevelEnabled: true,
      bevelSize: 0.023,
      bevelThickness: 0.014,
      bevelSegments: 2,
      curveSegments: 6,
    })
    const ring = new T.Mesh(lens, kit.mat(0xffbf16))
    ring.scale.set(1.083, 1.142, 0.85)
    ring.position.z = -0.034
    const pane = new T.Mesh(lens, kit.mat(0x171333))
    shell.add(pane, ring)
    for (let i = 0; i < 2; i++) {
      const gleam = kit.box(i ? 0.031 : 0.085, 0.298, 0.009, i ? 0x8ac6fa : 0xfffbf8, 0.003)
      gleam.position.set(-0.116 + i * 0.119, 0.024, 0.058)
      gleam.rotation.z = -0.53
      shell.add(gleam)
    }
    const hinge = kit.box(0.057, 0.087, 0.84, 0xffc717, 0.022)
    hinge.position.set(0.92 * s, 0.099, -0.482)
    hinge.rotation.y = -0.295 * s
    g.add(hinge)
  }
  return a.bake()
}
function smileLine(kit: Kit, eye: T.Group, s: number) {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(-0.196 * s, -0.048, 0.141),
    new T.Vector3(-0.047 * s, 0.06, 0.154),
    new T.Vector3(0.068 * s, 0.079, 0.145),
    new T.Vector3(0.216 * s, -0.02, 0.124),
  ])
  const mesh = new T.Mesh(new T.TubeGeometry(curve, 10, 0.038, 7, false), kit.mat(0x2a0d28))
  const node = joint('Closed lid', eye)
  node.add(mesh)
  return node
}
function getJointData(array: Float32Array, i: number, matrix: T.Matrix4, show: boolean) {
  const off = i * 12,
    me = matrix.elements
  for (let q = 0; q < 3; q++) {
    const row = off + q * 4
    array[row] = show ? me[q] : 0
    array[row + 1] = show ? me[q + 4] : 0
    array[row + 2] = show ? me[q + 8] : 0
    array[row + 3] = show ? me[q + 12] : 0
  }
}
// World transforms are written into a uniform palette in local cat space.
// Never multiply the external scene scale into an animated hand or eye.
export function createCat(kit: Kit): CatRig {
  if (kit.bank?.cache.has('hero_emperor_cat')) {
    const actor = kit.model('hero_emperor_cat', 3.2)
    let expression: Face = 'smirk_scheming'
    return {
      root: actor,
      face(f) {
        expression = f
      },
      pose(t, act = 'idle') {
        kit.action(actor, act)
        actor.traverse((o) => {
          if (!(o instanceof T.Mesh) || !o.morphTargetDictionary || !o.morphTargetInfluences) return
          for (const [key, i] of Object.entries(o.morphTargetDictionary)) {
            o.morphTargetInfluences[i] += (Number(key === expression) - o.morphTargetInfluences[i]) * 0.22
          }
        })
      },
    }
  }
  const bundle = kit.bank?.mascot
  if (!bundle) return pocketCat(kit)
  const root = joint('Royal Cat')
  const palette = new Float32Array(24 * 12)
  const coat = plush(palette)
  const mesh = new T.Mesh(kit.quality === 'high' ? bundle.high : bundle.low, coat)
  mesh.name = 'Orange mochi · 24 joints'
  mesh.frustumCulled = false
  root.add(mesh)
  const body = joint('Spine', root),
    head = joint('Head', body)
  const crown = joint('Crown', head),
    cape = joint('Flying cape', body, 0, 1.24, -0.27)
  const tail = joint('Tiger tail', body, -0.32, 0.5, -0.265)
  const mouth = joint('Grin', head, 0, -0.3, 0),
    cheek = joint('Mochi cheeks', head, 0, -0.206, 0)
  const medal = joint('Lucky star', body, 0, 1.058, 0.66)
  const gasp = accessory(kit, head, 'Gasp')
  const yaw = kit.ball(0.194, 0.194, 0.051, 0x33152d),
    tongue = kit.ball(0.135, 0.074, 0.034, 0xff5c8a)
  yaw.position.set(0, -0.441, 0.804)
  tongue.position.set(0, -0.536, 0.84)
  gasp.g.add(yaw, tongue)
  gasp.bake()
  const shades = glasses(kit, head)
  const limbs = side.map((s) => {
    const ear = joint('Ear', head, s * 0.652, 0.522, -0.001)
    const eye = joint('Eye', head, 0.409 * s, 0.047, 0.696)
    const pupil = joint('Pupil', eye, -s * 0.04, 0.005, 0.101)
    const brow = joint('Brow', head, s * 0.464, 0.31, 0.837)
    const lid = smileLine(kit, head, s)
    const paw = joint('Paw', body),
      arm = joint('Sleeve', body),
      foot = joint('Snow boot', body),
      leg = joint('Leg', body)
    const tears = accessory(kit, head, 'Tear')
    const drop = kit.ball(0.064, 0.132, 0.071, 0x26e6ff),
      bead = kit.ball(0.021, 0.043, 0.017, 0xffffff)
    bead.position.set(-0.021, 0.033, 0.063)
    tears.g.add(drop, bead)
    tears.bake()
    const hot = joint('Hot eyes', eye, -s * 0.04, 0, 0.207)
    hot.add(kit.ball(0.107, 0.063, 0.044, 0xff351d))
    const shoulder = new T.Vector3(s * 0.409, 1.132, 0),
      hip = new T.Vector3(s * 0.221, 0.647, 0)
    return { ear, eye, pupil, brow, lid, paw, arm, foot, leg, tears: tears.g, hot, s, shoulder, hip }
  })
  const joints = [
    body,
    head,
    ...limbs.map((o) => o.ear),
    ...limbs.map((o) => o.eye),
    ...limbs.map((o) => o.pupil),
    ...limbs.map((o) => o.brow),
    crown,
    ...limbs.map((o) => o.paw),
    ...limbs.map((o) => o.arm),
    ...limbs.map((o) => o.foot),
    ...limbs.map((o) => o.leg),
    tail,
    cape,
    mouth,
    medal,
    cheek,
  ]
  const relation = joints.map((o) => joints.indexOf(o.parent as T.Group))
  const frames = joints.map(() => new T.Matrix4())
  const crownTilt = new Spring(-0.158),
    tailLag = new Spring(),
    glide = new Spring(),
    ears = new Spring(),
    lift = new Spring()
  const jump = new Spring(),
    cheers = new Spring(),
    scared = new Spring(),
    reach = new Spring(),
    pace = new Spring()
  let last = -1,
    expression: Face = 'smirk_scheming'
  function face(f: Face) {
    if (expression === f) return
    expression = f
    crownTilt.kick(-2.2)
    ears.kick(4)
    lift.kick(2.3)
  }
  const diff = new T.Vector3()
  function bone(node: T.Group, origin: T.Vector3, end: T.Vector3, length: number, r: number) {
    node.position.lerpVectors(origin, end, 0.5)
    diff.subVectors(end, origin)
    node.scale.set(r, (diff.length() + 0.195) / length, r)
    node.quaternion.setFromUnitVectors(up, diff.normalize())
  }
  function pose(time: number, action: CatPose = 'idle', amount = 1) {
    const t = Number.isFinite(time) ? time : 0,
      amp = Number.isFinite(amount) ? min(1, max(0, amount)) : 1
    const dt = last < 0 ? 1 / 60 : max(0, min(0.083, t - last))
    last = t
    const happy = expression === 'throne_rain',
      panic = expression === 'panic_roll',
      sad = expression === 'wronged_tears',
      angry = expression === 'berserk_redeye'
    const worried = min(
      1,
      max(0, scared.step(panic || sad ? 1 : action === 'worried' ? amp : 0, dt, 'charSquash')),
    )
    const laugh = min(1, max(0, cheers.step(action === 'happy' || happy ? amp : 0, dt, 'charSquash')))
    const wave = reach.step(action === 'wave' ? amp : 0, dt, 'uiBtnPress')
    const run = pace.step(action === 'run' ? amp : 0, dt, 'crowdBoids')
    const spring = jump.step(action === 'jump' ? amp : 0, dt, 'charSquash')
    const sal = lift.step(0, dt, 'charSquash')
    const breath = sin(t * 3.2),
      pulse = sin(t * 10.7),
      stride = sin(t * 12.8) * run,
      bob = (0.5 - 0.5 * cos(25.6 * t)) * run
    const gesture = (0.5 + 0.5 * sin(10.23 * t)) * laugh
    const blink = (a: number) => 1 - T.MathUtils.smoothstep(abs(a), 0.008, 0.082)
    const attitude = ears.step(0, dt, 'crownFollow')
    const s1 = max(
      0.86,
      1 + breath * 0.018 + 0.037 * sal + 0.068 * gesture - 0.037 * worried - 0.022 * bob + 0.048 * spring,
    )
    body.scale.set(1 / sqrt(s1), s1, 1 / sqrt(s1))
    body.position.set(
      0.04 * stride + 0.017 * worried * sin(t * 22),
      0.059 + 0.12 * bob + 0.066 * gesture + 0.208 * spring,
      0,
    )
    body.rotation.y = 0.13 * stride + 0.092 * sin(t * 1.97)
    head.position.set(
      -0.037 * wave + 0.024 * sin(t * 2.5),
      1.835 + 0.026 * breath + 0.024 * gesture - 0.033 * worried,
      0.035,
    )
    head.rotation.set(
      -0.044 +
        0.051 * cos(t * 3.27) -
        0.086 * laugh +
        0.109 * Number(sad) -
        0.148 * Number(panic) +
        0.076 * bob,
      0.031 + 0.081 * sin(t * 1.89) - 0.083 * stride - 0.185 * wave,
      0.078 +
        0.067 * sin(t * 2.3) +
        0.079 * wave -
        0.159 * laugh +
        0.121 * worried +
        0.085 * attitude +
        0.039 * stride,
    )
    head.scale.set(1.068 + 0.017 * worried, 1.075 + 0.016 * breath, 1.052)
    const costume = kit.skin
    const fall = glide.step(
      expression === 'shades_jackpot' || (costume === 2 && action === 'run' && !sad && !panic) ? 1 : 0,
      dt,
    )
    shades.visible = fall > 0.012
    shades.position.set(-0.01, 0.045 + 1.12 * (1 - fall), 0.985 - 0.39 * (1 - fall))
    shades.rotation.set(-0.07 - 0.49 * (1 - fall), 0, -0.046 + (1 - fall) * 0.27)
    shades.scale.setScalar(0.93 + 0.04 * min(1, fall))
    const tilt = crownTilt.step(
      happy
        ? -0.025
        : (costume === 2 ? -0.31 : -0.19) - 0.32 * head.rotation.z - 0.129 * stride - 0.09 * gesture,
      dt,
      'crownFollow',
    )
    crown.rotation.set(0.125 + 0.067 * bob, -0.165 + 0.09 * cos(t * 3.1), tilt)
    crown.position.set(
      -0.049,
      0.719 + 0.041 * gesture + 0.052 * bob + 0.074 * max(0.0, attitude) + 0.11 * Number(panic),
      0,
    )
    crown.scale.setScalar(costume === 7 ? 1.024 : 0.902)
    const sway = tailLag.step(stride * 0.34 + head.rotation.z * 0.57, dt, 'capeTailLag')
    tail.rotation.set(
      sin(t * 3.9) * 0.23,
      0.24 * cos(t * 3.9) + sway,
      0.146 * sin(t * 4.6) - 0.25 * laugh + 0.25 * worried + 0.069 * gesture,
    )
    cape.rotation.set(
      0.067 * sin(t * 4.12) + 0.51 * run + 0.21 * spring,
      0.08 * sin(t * 3.1) + sway * 0.33,
      0.08 * sway,
    )
    cape.scale.set((costume === 5 ? 1.29 : 1) * (1 - 0.14 * run), 1, 1 + 0.34 * run)
    medal.position.y = 0.871 + 0.03 * breath + 0.038 * bob
    medal.rotation.z = -0.16 * head.rotation.z - 0.073 * stride
    medal.scale.setScalar(costume === 3 ? 1.15 : 0.965)
    mouth.visible = worried < 0.52
    gasp.g.visible = !mouth.visible
    mouth.scale.set(1 + 0.125 * laugh, 0.972 + 0.056 * breath + 0.089 * gesture + 0.056 * run, 1)
    cheek.scale.set(1 + 0.053 * laugh, 1 + 0.128 * gesture, 1.012)
    cheek.position.y = -0.205 + 0.009 * breath + 0.014 * gesture
    for (const l of limbs) {
      const { s, ear, eye, pupil, brow, lid, paw, arm, leg, foot, hot, tears, shoulder, hip } = l
      const twitch = Math.pow(max(0, cos(2.93 * t + s * 1.332)), 17)
      ear.rotation.set(
        0.046 * sin(t * 5.6 + s) + 0.35 * run + 0.211 * worried,
        s * (0.13 * twitch + 0.172),
        -s * (0.275 + 0.17 * twitch + 0.391 * worried + 0.139 * attitude + 0.091 * bob),
      )
      ear.scale.set(1.001, 1.044, 1.06)
      const close = max(
        blink((t % 3.821) - 2.15),
        blink((t % 8.23) - 7.664),
        happy ? 0.98 : laugh,
        (s < 0 ? 0.96 : 0) * wave,
      )
      eye.visible = close < 0.84
      eye.rotation.set(0.01, s * 0.367, 0)
      eye.scale.set(1.057, 1.034 * (1 - 0.92 * close) + worried * 0.09, 1)
      lid.visible = !eye.visible
      lid.position.copy(eye.position)
      lid.rotation.y = s * 0.367
      pupil.visible = eye.visible
      pupil.position.set(
        -s * 0.03 + 0.024 * sin(t * 2.15 + 0.27) - 0.026 * wave - 0.006,
        0.002 + 0.012 * cos(t * 3.5) + worried * 0.037 + (panic ? 0.097 : 0),
        0.102 + 0.022 * worried,
      )
      pupil.scale.setScalar((panic ? 0.5 : sad ? 0.962 : 1.044) - Number(angry) * 0.148)
      brow.visible = true
      brow.position.set(
        s * 0.447,
        0.346 + 0.014 * sin(t * 3.31 + s) + 0.046 * worried + 0.027 * gesture + (s > 0 ? 0.013 : 0),
        0.743 - 0.029 * worried,
      )
      brow.rotation.set(
        0,
        s * 0.367,
        -s * (0.284 + worried * 0.527 + wave * 0.14 + laugh * 0.13) + (angry ? s * 0.31 : 0),
      )
      // Eyebrows have their own rest offset; keep them outside the blink.
      brow.scale.set(0.816, 0.82, 1)
      hot.visible = angry
      tears.visible = sad
      const tearPhase = (t * 2.24 + (s > 0 ? 0.3 : 0)) % 1
      tears.position.set(s * (0.49 + 0.24 * tearPhase), -0.083 - 0.62 * tearPhase, 0.85)
      tears.rotation.z = s * 0.32
      tears.scale.setScalar(0.51 + sin(PI * tearPhase) * 0.74)
      const step = -s * stride,
        blend = min(1, max(0, run + laugh + wave + spring + worried)),
        lifted = s > 0 ? wave : 0
      const cheer = laugh + spring * 0.69
      const offer = s > 0 ? 1 - blend : 0
      const pump = 0.5 * (run + s * stride)
      paw.position.set(
        s *
          (0.747 +
            0.211 * offer +
            0.177 * pump +
            0.302 * cheer +
            0.278 * lifted +
            0.097 * sin(t * 9.2) * lifted),
        0.936 +
          0.04 * sin(3.05 * t + s) +
          0.351 * offer +
          0.373 * pump +
          0.203 * worried +
          (0.67 + 0.102 * s) * cheer +
          (0.834 + 0.127 * sin(t * 8.86)) * lifted,
        0.624 + 0.302 * offer + 0.28 * pump + 0.067 * worried + 0.074 * cheer + 0.14 * lifted,
      )
      const palm = T.MathUtils.smoothstep(cheer + pump + offer + lifted + worried, 0.08, 0.7)
      paw.rotation.set(
        0.083 - 0.095 * cos(t * 5.17 + s),
        s * (0.273 - 0.178 * cheer - (1 - palm) * 2.92),
        -0.281 * s + 0.553 * sin(t * 9.2) * lifted + 0.098 * stride,
      )
      paw.scale.setScalar(
        0.324 + 0.103 * offer + 0.087 * pump + 0.049 * lifted + 0.076 * cheer + 0.028 * worried,
      )
      bone(arm, shoulder, paw.position, s < 0 ? 0.958 : 1.303, 1.04)
      foot.position.set(
        s * (0.348 + 0.022 * spring),
        0.209 + max(0, s * cos(t * 12.8)) * 0.185 * run + 0.137 * spring + 0.036 * max(0, s * pulse) * laugh,
        0.105 + step * 0.38 + s * (0.055 + 0.148 * spring),
      )
      foot.rotation.set(-step * 0.34 - 0.15 * spring, s * 0.11, -s * 0.044 + 0.15 * step)
      bone(leg, hip, foot.position, s < 0 ? 0.737 : 0.852, 1)
    }
    coat.uniforms.tick.value = t
    coat.uniforms.dusk.value = kit.dusk
    coat.uniforms.goldLevel.value = costume === 7 ? 1 : 0
    coat.uniforms.fury.value = angry ? 1 : 0
    for (let i = 0; i < joints.length; i++) {
      const bone = joints[i],
        parent = relation[i]
      bone.updateMatrix()
      if (parent < 0) frames[i].copy(bone.matrix)
      else frames[i].multiplyMatrices(frames[parent], bone.matrix)
      getJointData(palette, i, frames[i], bone.visible)
    }
  }
  pose(0)
  return { root, pose, face }
}
const sqrt = Math.sqrt
