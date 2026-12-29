import * as T from 'three'
import { Spring } from '../core/spring'
import type { CatPose, CatRig, Face } from '../core/types'
import type { Kit } from './kit'
import { plush } from './mascot'

const { sin, cos, PI, abs, min, max } = Math
const up = new T.Vector3(0, 1, 0)
const side = [-1, 1] as const
const restLift = 0.059
function joint(name: string, p?: T.Group, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.name = name
  node.position.set(x, y, z)
  if (p) p.add(node)
  return node
}
// All accessories use the same palette as the body. A scene keeps the
// original 24-joint mesh plus one shared, indexed trim mesh. Each expression
// carries only the pieces it needs; no extra actors or per-frame buffers.
type Look = 'collar' | 'lids' | 'wink' | 'shades' | 'panic' | 'roar' | 'tears'
function trimGeometry(look: Look) {
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    tags: number[] = [],
    indices: number[] = []
  const gold = new T.Color(0xffbb13),
    champagne = new T.Color(0xffd745)
  const ink = new T.Color(0x260e22),
    iris = new T.Color(0x102040)
  const append = (g: T.BufferGeometry, tag: number, tint: T.Color, bone = 1) => {
    const start = positions.length / 3
    const pos = g.getAttribute('position'),
      n = g.getAttribute('normal')
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      normals.push(n.getX(i), n.getY(i), n.getZ(i))
      colors.push(tint.r, tint.g, tint.b)
      tags.push(tag, 255, bone)
    }
    for (let j = 0; j < (g.index?.count ?? pos.count); j++) indices.push(start + (g.index?.getX(j) ?? j))
    g.dispose()
  }
  // Alternating curb links. Orient every ring along the tangent of the
  // collar so the last links turn behind the neck at both shoulders.
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.273,
      steep = 0.97 * Math.sin(a)
    const link = new T.TorusGeometry(0.105, 0.049, 5, 8)
    link.scale(1, 0.78, 1)
    link.rotateX(i % 2 === 0 ? -0.44 : 0.83)
    link.rotateZ(0.45 * steep)
    link.rotateY(a * 0.88)
    link.translate(0.622 * sin(a), 0.952 + 0.37 * (1 - cos(a)), 0.638 - 0.39 * (1 - cos(a)))
    append(link, 14, i % 2 === 0 ? champagne : gold, 0)
  }
  if (look === 'lids' || look === 'wink') {
    for (const s of side) {
      if (look === 'wink' && s === 1) continue
      // A narrow arched lid with five radial facets. Extrude directly in
      // the tangent plane of the eye and follow its curvature in depth.
      const base = positions.length / 3
      const tilt = s * 0.367
      for (let j = 0; j <= 7; j++) {
        const u = (2 * j) / 7 - 1
        const x = s * (0.01 + 0.206 * u),
          y = 0.08 + 0.014 * u - 0.114 * u * u,
          z = 0.064 - 0.022 * u * u - 0.009 * u
        const a = Math.atan((0.014 - 0.228 * u) / 0.206)
        for (let n = 0; n < 5; n++) {
          const t = (n * 2 * PI) / 5,
            nx = -s * sin(a) * cos(t),
            ny = cos(a) * cos(t),
            nz = sin(t)
          const px = x + 0.038 * nx,
            py = y + 0.038 * ny,
            pz = z + 0.038 * nz
          positions.push(
            0.409 * s + px * cos(tilt) + pz * sin(tilt),
            0.047 + py,
            0.684 + pz * cos(tilt) - px * sin(tilt),
          )
          normals.push(nx * cos(tilt) + nz * sin(tilt), ny, nz * cos(tilt) - nx * sin(tilt))
          colors.push(ink.r, ink.g, ink.b)
          tags.push(9, 255, 1)
          if (j) {
            const l = base + (j - 1) * 5 + n,
              r = base + (j - 1) * 5 + ((n + 1) % 5)
            if (s > 0) indices.push(l, r, l + 5, r, r + 5, l + 5)
            else indices.push(l, l + 5, r, r, l + 5, r + 5)
          }
        }
      }
    }
  }
  if (look === 'shades') {
    const arc = (points: number[][], r: number, segments: number) =>
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z))),
        segments,
        r,
        4,
      )
    append(
      arc(
        [
          [-0.138, 0.115, 1.057],
          [0, 0.153, 1.085],
          [0.138, 0.115, 1.057],
        ],
        0.038,
        4,
      ),
      20,
      gold,
    )
    const segments = 14
    // A bulged lens under a soft rolled frame, with an inset champagne bead.
    const path = new T.CatmullRomCurve3(
      [
        [-0.344, 0.129],
        [-0.302, 0.219],
        [-0.14, 0.242],
        [0.196, 0.242],
        [0.334, 0.203],
        [0.352, 0.102],
        [0.313, -0.083],
        [0.217, -0.204],
        [0.016, -0.245],
        [-0.192, -0.209],
        [-0.296, -0.111],
      ].map(([x, y]) => new T.Vector3(x, y, 0.05 - 0.2 * x * x)),
      true,
    )
    for (const s of side) {
      const place = (g: T.BufferGeometry, tag: number, tint: T.Color) => {
        g.rotateY(s * 0.29).translate(s * 0.432, 0.048, 0.963)
        append(g, tag, tint)
      }
      const points = [0, 0, 0.093],
        triangles = []
      for (let i = 0; i < segments; i++) {
        const { x, y, z } = path.getPointAt(i / segments)
        points.push(x, y, z)
        triangles.push(0, ((i + 1) % segments) + 1, i + 1)
      }
      const lens = new T.BufferGeometry()
      lens.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      lens.setIndex(triangles)
      lens.computeVertexNormals()
      place(lens, 19, iris)
      place(new T.TubeGeometry(path, segments, 0.057, 5, true), 21, ink)
      place(
        new T.TubeGeometry(path, 12, 0.017, 3, true)
          .scale(0.914, 0.857, 1)
          .translate(0, 0, 0.039),
        20,
        champagne,
      )
      place(new T.SphereGeometry(0.031, 4, 3).translate(0.348 * s, 0.139, 0.087), 20, gold)
      append(
        arc(
          [
            [0.747 * s, 0.188, 0.873],
            [0.914 * s, 0.17, 0.665],
            [1.029 * s, 0.127, 0.263],
            [1.048 * s, 0.038, 0.056],
          ],
          0.042,
          4,
        ),
        21,
        ink,
      )
    }
  }
  if (look === 'roar' || look === 'panic' || look === 'tears') {
    // A curved mouth against the muzzle. The square roar, oval gasp and
    // trembling frown share the same surface and follow the head joint.
    const roar = look === 'roar',
      sad = look === 'tears'
    const w = roar ? 0.316 : sad ? 0.17 : 0.141,
      h = roar ? 0.169 : sad ? 0.064 : 0.147
    const exponent = roar ? 0.52 : 1
    const xy = (t: number) => Math.sign(t) * Math.pow(abs(t), exponent)
    const start = positions.length / 3
    for (let i = -1; i < 24; i++) {
      const a = (i * PI) / 12,
        x = i < 0 ? 0 : xy(cos(a)),
        y = i < 0 ? 0 : xy(sin(a))
      positions.push(
        w * x,
        (roar ? -0.489 : -0.464) + h * y - (sad ? 0.064 * x * x : 0),
        0.873 - 0.05 * x * x + 0.035 * y,
      )
      normals.push(0.25 * x, 0.04 * y - 0.13, 1)
      colors.push(ink.r, ink.g, ink.b)
      tags.push(roar ? 22 : sad ? 24 : 23, 255, 1)
      if (i >= 0) indices.push(start, start + 1 + i, start + 1 + ((i + 1) % 24))
    }
  }
  const out = new T.BufferGeometry()
  out.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  out.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  out.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  out.setAttribute('plush', new T.Uint8BufferAttribute(tags, 3))
  out.setAttribute('seam', new T.BufferAttribute(new Uint8Array((positions.length / 3) * 2), 2))
  out.setIndex(indices)
  out.name = 'Royal trim ' + look
  return out
}

// A single transparent draw for the water. The swollen lower rims follow the
// eye sockets. The other four lobes are independent cheek beads in head space.
function waterGeometry(low: boolean) {
  const positions: number[] = [],
    normals: number[] = [],
    drops: number[] = [],
    indices: number[] = []
  const n = new T.Vector3()
  for (const s of side) {
    for (const part of [0, 1, 2]) {
      const bead = part !== 0,
        small = part === 2
      const sphere = new T.SphereGeometry(1, low ? 7 : 8, bead ? (low ? 4 : 5) : low ? 8 : 9)
      const offset = positions.length / 3,
        p = sphere.attributes.position
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i),
          u = p.getY(i),
          z = p.getZ(i)
        if (bead) {
          const r = small ? 0.047 : 0.077
          const taper = 1 - 0.23 * u
          positions.push(a * r * taper, u * r * 1.24, z * r * taper)
          n.set(a, u * 0.82 + 0.23 * (1 - u * u), z)
          drops.push(s, (small ? 0.49 : 0) + (s === 1 ? 0.17 : 0))
        } else {
          const x = 0.221 * u,
            y = -0.153 + 0.111 * u * u - 0.068 * a
          const depth = 0.105 - 0.047 * u * u + 0.052 * z
          const angle = s * 0.367
          positions.push(
            0.409 * s + x * cos(angle) + depth * sin(angle),
            0.047 + y,
            0.684 + depth * cos(angle) - x * sin(angle),
          )
          n.set(0.31 * u + u * (a + 0.425 * z), -a, z)
          n.applyAxisAngle(up, angle)
          drops.push(0, 0)
        }
        n.normalize()
        normals.push(n.x, n.y, n.z)
      }
      for (const index of sphere.index!.array) indices.push(offset + index)
      sphere.dispose()
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('drop', new T.Float32BufferAttribute(drops, 2))
  g.setIndex(indices)
  g.name = 'Water · two crescents and four beads'
  return g
}
function waterMaterial() {
  return new T.ShaderMaterial({
    uniforms: { tick: { value: 0 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec2 drop;
      uniform float tick;
      varying vec3 shine;
      varying float fade;
      void main(){
        vec3 p=position;
        fade=1.;
        if(drop.x!=0.){
          float t=fract(.94*tick+drop.y);
          float swell=smoothstep(0.,.14,t)*(1.-smoothstep(.74,1.,t));
          float stretch=.86+.51*t+.12*sin(13.*t);
          p*=vec3(1./sqrt(stretch),stretch,1.)*(.25+.75*swell);
          p+=vec3(drop.x*(.632+.45*t),-.126+.41*t-.96*t*t,.81+.12*sin(t*3.14));
          fade=swell;
        }else{
          p.y+=.007*sin(9.8*tick+12.*p.x);
        }
        shine=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform float tick;
      varying vec3 shine;
      varying float fade;
      void main(){
        vec3 n=normalize(shine);
        float rim=pow(1.-max(0.,n.z),1.7);
        float flash=pow(max(0.,dot(n,normalize(vec3(-.41+.08*sin(tick*8.),.53,.85)))),35.);
        float fleck=pow(max(0.,dot(n,normalize(vec3(.29,.45,.86)))),83.);
        vec3 c=mix(vec3(.04,.49,.97),vec3(.52,.975,1.),smoothstep(.72,1.66,1.-n.y));
        c+=vec3(.57,.82,1.)*rim+vec3(1.)*(1.45*flash+.92*fleck);
        gl_FragColor=vec4(c,fade*min(1.,.71+.25*rim+.58*flash+.41*fleck));
        #include <colorspace_fragment>
      }`,
  })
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
export function createCat(kit: Kit, portrait = true): CatRig & { standingHeight(): number } {
  const bundle = kit.bank?.mascot
  if (!bundle) throw Error('The emperor requires assets/models/mochi.bin')
  const root = joint('Royal Cat')
  const palette = new Float32Array(24 * 12)
  const coat = kit.lease('plush', () => plush(palette))
  coat.uniforms.rig.value = palette
  coat.uniformsNeedUpdate = true
  const mesh = new T.Mesh(portrait && kit.quality === 'high' ? bundle.high : bundle.low, coat)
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
  const medal = joint('Jade seal', body, 0, 0.825, 0.657)
  const wardrobe = joint('Gold chain', root)
  let look: Look = 'collar'
  const trim = (name: Look) => kit.fixture('royal-trim:' + name, '', () => trimGeometry(name))
  const ornaments = new T.Mesh(trim(look), coat)
  ornaments.frustumCulled = false
  wardrobe.add(ornaments)
  let water: T.Mesh<T.BufferGeometry, T.ShaderMaterial> | undefined
  const limbs = side.map((s) => {
    const ear = joint('Ear', head, s * 0.652, 0.522, -0.001)
    const eye = joint('Eye', head, 0.409 * s, 0.047, 0.684)
    const pupil = joint('Pupil', eye, -s * 0.04, 0.005, 0.097)
    const brow = joint('Brow', head, s * 0.464, 0.31, 0.618)
    const paw = joint('Paw', body),
      arm = joint('Sleeve', body),
      foot = joint('Snow boot', body),
      leg = joint('Leg', body)
    const shoulder = new T.Vector3(s * 0.409, 1.132, 0),
      hip = new T.Vector3(s * 0.221, 0.647, 0)
    return { ear, eye, pupil, brow, paw, arm, foot, leg, s, shoulder, hip }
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
  // pose() composes these local matrices once for both the palette and scene.
  for (const bone of joints) bone.matrixAutoUpdate = false
  const frames = joints.map(() => new T.Matrix4())
  const stitches = (bundle.stitches ?? []).map(([child, parent]) => ({
    child: frames[child],
    parent: frames[parent],
    bind: new T.Matrix4(),
  }))
  const stitched = new T.Matrix4()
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
  const recoil = new Spring(),
    springHeight = new Spring(),
    strain = new Spring(),
    crownHop = new Spring()
  let contact = false
  function impulse(kind: 'jump' | 'fire' | 'evolve' | 'core', strength = 1) {
    const force = Number.isFinite(strength) ? min(1.5, max(0, strength)) : 0
    if (!force) return
    if (kind === 'fire') {
      recoil.v = min(21, recoil.v + 12 * force)
      crownTilt.kick(-0.46 * force)
      return
    }
    const energy = force * (kind === 'core' ? 1.25 : kind === 'evolve' ? 0.78 : 1)
    contact = true
    crownTilt.kick(-3.2 * energy)
    crownHop.v = min(11, crownHop.v + 6.4 * energy)
    springHeight.v = min(20, springHeight.v + 14 * energy)
    strain.reset(-min(0.26, 0.22 * energy))
    strain.kick(13.2 * energy)
  }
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
    const still = last === 0 && t > 0.5
    const binding = last < 0
    const dt = binding ? 1 / 60 : max(0, min(0.083, t - last))
    last = t
    const happy = expression === 'throne_rain',
      panic = expression === 'panic_roll',
      sad = expression === 'wronged_tears',
      angry = expression === 'berserk_redeye'
    const kick = min(0.32, max(-0.07, recoil.step(0, dt, 'charSquash')))
    // Sample the initial compression at contact, even when the next render
    // is 33 ms away. Pose never stalls the scene or its collision clock.
    const springDt = contact ? 0 : dt
    contact = false
    const loft = min(0.32, max(0, springHeight.step(0, springDt, 'charSquash')))
    const swing = min(0.38, max(-0.038, crownHop.step(0, dt, 'crownFollow')))
    const stretch = max(-0.25, min(0.18, strain.step(0, springDt, 'charSquash')))
    const shiver = sad ? sin(t * 33.2) : 0
    const worried = min(
      1,
      max(0, scared.step(panic || sad ? 1 : action === 'worried' ? amp : 0, dt, 'charSquash')),
    )
    const laugh = min(
      1,
      max(
        0,
        cheers.step((action === 'happy' || happy) && !panic && !sad && !angry ? amp : 0, dt, 'charSquash'),
      ),
    )
    const wave = reach.step(action === 'wave' && !panic && !sad && !angry ? amp : 0, dt, 'uiBtnPress')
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
    const s1 =
      (1 + stretch) *
      (1 -
        0.062 * kick +
        breath * 0.018 +
        0.037 * sal +
        0.068 * gesture -
        0.037 * worried -
        0.022 * bob +
        0.048 * spring)
    body.scale.set(1 / sqrt(s1), s1, 1 / sqrt(s1))
    body.position.set(
      0.04 * stride + 0.017 * worried * sin(t * 22) + 0.012 * shiver,
      restLift + 0.12 * bob + 0.066 * gesture + 0.208 * spring + loft,
      -0.09 * kick,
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
        (sad ? -0.06 + 0.026 * shiver : 0.121 * worried) +
        0.085 * attitude +
        0.039 * stride,
    )
    head.scale.set(1.068 + 0.017 * worried, 1.075 + 0.016 * breath, 1.052)
    const costume = kit.skin
    const showShades =
      expression === 'shades_jackpot' ||
      (costume === 2 && action === 'run' && !happy && !sad && !panic && !angry)
    if (still) glide.reset(showShades ? 1 : 0)
    const fall = max(0, min(1.055, glide.step(showShades ? 1 : 0, dt, 'crownFollow')))
    coat.uniforms.shadesLift.value = 1 - fall
    const tilt = crownTilt.step(
      happy
        ? -0.025
        : (sad ? -0.52 : costume === 2 ? -0.31 : -0.19) -
            0.32 * head.rotation.z -
            0.129 * stride -
            0.09 * gesture,
      dt,
      'crownFollow',
    )
    crown.rotation.set(0.125 + 0.067 * bob, -0.165 + 0.09 * cos(t * 3.1), tilt)
    crown.position.set(
      -0.049,
      0.719 +
        0.041 * gesture +
        0.052 * bob +
        0.074 * max(0.0, attitude) +
        (panic ? 0.324 + 0.056 * pulse : sad ? -0.038 : 0) +
        swing,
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
    medal.position.y = 0.801 + 0.015 * breath + 0.029 * bob
    medal.rotation.z = -0.16 * head.rotation.z - 0.073 * stride
    medal.scale.setScalar(costume === 3 ? 1.13 : 1.018)
    const startled = panic || (!angry && !sad && action === 'worried' && worried > 0.52)
    if (sad && !water) {
      const low = kit.quality === 'low'
      water = new T.Mesh(
        kit.fixture('royal-water:' + low, '', () => waterGeometry(low)),
        kit.lease('royal-water', waterMaterial),
      )
      water.name = 'Watery eyes'
      water.frustumCulled = false
      head.add(water)
    }
    if (water) {
      water.visible = sad
      water.material.uniforms.tick.value = t
    }
    mouth.visible = !sad && !angry && !startled
    const bothClosed = max(blink((t % 3.821) - 2.15), blink((t % 8.23) - 7.664), happy ? 0.98 : laugh)
    const nextLook: Look = sad
      ? 'tears'
      : angry
        ? 'roar'
        : startled
          ? 'panic'
          : showShades || fall > 0.028
            ? 'shades'
            : bothClosed > 0.84
              ? 'lids'
              : wave > 0.88
                ? 'wink'
                : 'collar'
    if (look !== nextLook) {
      look = nextLook
      ornaments.geometry = trim(look)
      wardrobe.name =
        look === 'shades'
          ? 'Drop shades'
          : look === 'tears'
            ? 'Tear'
            : look === 'roar'
              ? 'Roar'
              : look === 'panic'
                ? 'Gasp'
                : look === 'collar'
                  ? 'Gold chain'
                  : 'Closed lid'
    }
    mouth.scale.set(1 + 0.125 * laugh, 0.972 + 0.056 * breath + 0.089 * gesture + 0.056 * run, 1)
    cheek.scale.set(1 + 0.053 * laugh, 1 + 0.128 * gesture, 1.012)
    cheek.position.y = -0.205 + 0.009 * breath + 0.014 * gesture
    for (const l of limbs) {
      const { s, ear, eye, pupil, brow, paw, arm, leg, foot, shoulder, hip } = l
      const twitch = Math.pow(max(0, cos(2.93 * t + s * 1.332)), 17)
      ear.position.y = sad ? 0.323 + 0.021 * shiver : 0.522
      ear.rotation.set(
        0.046 * sin(t * 5.6 + s) + 0.35 * run + 0.211 * worried,
        s * (0.13 * twitch + 0.172),
        -s *
          ((sad ? 1.246 + 0.043 * shiver : 0.275 + 0.17 * twitch + 0.391 * worried) +
            0.139 * attitude +
            0.091 * bob),
      )
      ear.scale.set(1.001, 1.044, 1.06)
      const close = look === 'collar' ? max(bothClosed, s < 0 ? 0.96 * wave : 0) : 0
      eye.visible = !(look === 'lids' || (look === 'wink' && s < 0))
      eye.rotation.set(-0.14, s * 0.367, 0)
      eye.scale.set(1.057, 1.034 * (1 - 0.92 * close) + worried * 0.09, 0.5)
      if (panic) eye.scale.set(1.185, 1.185, 0.5)
      if (sad) eye.scale.set(1.1, 1.075, 0.5)
      pupil.name = angry ? 'Hot eyes' : 'Pupil'
      pupil.visible = eye.visible
      pupil.position.set(
        -s * 0.03 + 0.024 * sin(t * 2.15 + 0.27) - 0.026 * wave - 0.006,
        0.002 + 0.012 * cos(t * 3.5) + (panic ? 0.112 + 0.016 * pulse : sad ? 0.05 : worried * 0.034),
        panic ? 0.118 : 0.097,
      )
      pupil.scale.setScalar(panic ? 0.31 : sad ? 1.012 : angry ? 1.07 : 1.044)
      brow.visible = true
      brow.position.set(
        s * 0.447,
        (angry ? 0.28 : panic ? 0.436 : 0.346) +
          0.014 * sin(t * 3.31 + s) +
          0.046 * worried +
          0.027 * gesture +
          (s > 0 ? 0.013 : 0),
        (angry ? 0.654 : panic ? 0.562 : 0.618) - (panic || angry ? 0 : 0.018 * worried) - 0.014 * gesture,
      )
      brow.rotation.set(
        -0.22,
        s * 0.367,
        angry ? s * 0.56 : -s * (0.284 + worried * 0.355 + wave * 0.14 + laugh * 0.13),
      )
      // Eyebrows have their own rest offset; keep them outside the blink.
      brow.scale.set(angry ? 0.96 : 0.816, angry ? 1.03 : 0.82, 0.82)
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
      if (sad) {
        paw.position.set(
          s * (0.257 + 0.008 * shiver),
          0.912 + 0.026 * shiver + 0.017 * s,
          0.948 + 0.016 * pulse,
        )
        paw.rotation.set(-0.22, s * 0.537, -s * 0.736 + 0.026 * shiver)
        paw.scale.setScalar(0.287)
      } else {
        paw.position.y += 0.544 * kick
        paw.position.z -= 0.328 * kick
        paw.rotation.x -= 0.7 * kick
      }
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
    coat.uniforms.dusk.value = kit.theme === 'seasonal' ? kit.dusk : 0.12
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
    // Positions are child-local, not model-local. At rest both influences
    // must land on the same point, including the rotated, stretched sleeves.
    for (let i = 0; i < stitches.length; i++) {
      const { child, parent, bind } = stitches[i]
      if (binding) bind.copy(parent).invert().multiply(child)
      stitched.multiplyMatrices(parent, bind)
      getJointData(coat.uniforms.stitchRig.value, i, stitched, true)
    }
  }
  // Project just the two boot soles onto the turntable's vertical axis.
  // Exclude intentional jumps so grounding follows tilt and breathing only.
  const orientation = new T.Matrix4()
  const { soles } = bundle
  function standingHeight() {
    orientation.makeRotationFromQuaternion(root.quaternion).scale(root.scale)
    const points = mesh.geometry.attributes.position.array
    let lowest = Infinity
    for (let foot = 0; foot < 2; foot++) {
      const m = stitched.multiplyMatrices(orientation, frames[15 + foot]).elements
      for (const i of soles[foot]) {
        const y = m[1] * points[i] + m[5] * points[i + 1] + m[9] * points[i + 2] + m[13]
        lowest = min(lowest, y)
      }
    }
    return lowest - (body.position.y - restLift) * orientation.elements[5]
  }
  pose(0)
  return { root, pose, face, impulse, standingHeight }
}
const sqrt = Math.sqrt
