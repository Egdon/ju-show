import * as T from 'three'
import type { Season } from '../../core/config'
import type { Stage } from '../../core/types'
import { Fabric, type V } from './craft'
import { clamp, shop, tau, type Valley } from './sim'
import { popScale, ramp, stack, visual } from './motion'

const brass = 0xffb623
const lemon = 0xffea72
const wine = 0x86172b
const vermilion = 0xdf221b
const ink = 0x241034

export function pavilion(g: T.BufferGeometry, art: Season, low: boolean) {
  const h = new Fabric(),
    light = new T.Color(0xffbe67)
  h.copy(g, 0xffdb8b, (v, c) => {
    v[1] *= 0.69
    if (v[1] > 0.47) c.set(art.roof)
    else if (v[1] > 0.058) c.lerp(light, 0.48)
  })
  h.roof(0, 0.49, 0, 0.651, 0.603, 0.42, art.roof, low)
  // Lighted shoji front, wooden jambs and tiny vermilion side posts.
  for (const sign of [-1, 1]) {
    const x = sign * 0.31
    h.quad(
      [x - 0.09, 0.153, 0.541],
      [x + 0.09, 0.153, 0.541],
      [x + 0.09, 0.416, 0.541],
      [x - 0.09, 0.416, 0.541],
      0xff980b,
      0xfffa9c,
    )
    h.quad(
      [x - 0.012, 0.153, 0.547],
      [x + 0.012, 0.153, 0.547],
      [x + 0.012, 0.416, 0.547],
      [x - 0.012, 0.416, 0.547],
      wine,
    )
    h.lathe(sign * 0.488, 0.04, 0.503, 4, [
      [0, 0.036, 0.036, wine],
      [0.49, 0.036, 0.036, vermilion],
    ])
  }
  return h.seal()
}

export function watchtower(g: T.BufferGeometry, art: Season, low: boolean) {
  const h = new Fabric()
  const glaze = new T.Color(art.roof).multiplyScalar(1.21)
  // Keep the supplied articulated silhouette, tint the clay surfaces and
  // leave dark recesses unlit so barrel direction is obvious when it turns.
  h.copy(g, art.roof, (p, c) => {
    const y = p[1],
      z = p[2],
      light = c.r > 0.216
    if (c.r < 0.05) c.set(0x2f203a)
    else if (c.r > c.g * 1.45) c.set(0xffb31c)
    else if (y < 0.16) c.set(light ? 0xffb328 : 0x994b20)
    else if (y > 0.47 && z > 0.48) c.set(light ? 0xffcf43 : 0x824023)
    else if (y > 0.924) c.set(light ? 0xffcf4b : 0xe5611f)
    else if (y > 0.54) c.copy(glaze).multiplyScalar(light ? 1.2 : 0.44)
    else c.set(light ? 0xffedb2 : 0xe48b37)
  })
  h.lathe(0, 0, 0, low ? 8 : 16, [
    [0.016, 0.777, 0.777, 0x743124],
    [0.082, 0.817, 0.817, brass],
    [0.151, 0.76, 0.76, lemon],
  ])
  return h.seal()
}

export function counterRoof(art: Season, low: boolean) {
  const h = new Fabric()
  h.roof(0, 1.65, -0.11, 1.52, 0.788, 0.563, art.roof, low)
  // Seven dyed silk tabs under the copper drip edge.
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.367
    const color = i % 2 === 0 ? art.accent : 0xffedd2
    const d = 0.09 * (i / 3) ** 2
    h.plate(
      [
        [x - 0.174, 1.72 + d, 0.562],
        [x + 0.174, 1.72 + d, 0.562],
        [x + 0.174, 1.446 + d, 0.576],
        [x, 1.37 + d, 0.58],
        [x - 0.174, 1.446 + d, 0.576],
      ],
      [x, 1.56 + d, 0.61],
      color,
      0xffcb71,
    )
  }
  for (const sign of [-1, 1]) {
    h.lathe(1.264 * sign, 1, 0.556, low ? 5 : 8, [
      [0, 0, 0, brass],
      [0.076, 0.094, 0.09, vermilion],
      [0.265, 0.146, 0.126, 0xff7e13],
      [0.399, 0.1, 0.084, 0xffc34d],
      [0.441, 0, 0, brass],
    ])
    h.lathe(1.264 * sign, 0.836, 0.556, 4, [
      [0, 0.045, 0.039, brass],
      [0.21, 0.024, 0.038, vermilion],
    ])
  }
  return new T.Mesh(h.seal(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
}

export function lampMesh(low = false) {
  const g = new Fabric()
  g.lathe(0, 0, 0, low ? 4 : 6, [
    [0, 0.052, 0.052, brass],
    [0.24, 0.036, 0.036, vermilion],
    [0.267, 0.159, 0.159, brass],
    [0.35, 0.296, 0.296, 0xff3615],
    [0.595, 0.343, 0.343, 0xff8a14],
    [0.82, 0.266, 0.266, 0xe92817],
    [0.887, 0.132, 0.132, brass],
    [0.98, 0, 0, lemon],
  ])
  return g.seal()
}

// An articulated paper carp built from silk hoops. Its broad side faces
// the player. Split caudal fins and the lower streamers flex in the shader.
function carpHead(g: Fabric, low: boolean) {
  const swatches: [number, number, number][] = [
    [-1.438, 0.087, 0xffce54],
    [-1.34, 0.39, 0xff7528],
    [-1.039, 0.618, 0xf84623],
    [-0.678, 0.707, 0xff6521],
    [-0.428, 0.724, 0xffbf36],
    [-0.343, 0.733, 0xd0361b],
    [-0.246, 0.723, 0xff791e],
    [0.06, 0.672, 0xffbd26],
    [0.267, 0.593, 0xf24b1e],
    [0.48, 0.532, 0xffc329],
    [0.71, 0.412, 0xf43915],
    [0.944, 0.263, 0xff8f14],
    [1.17, 0.205, brass],
  ]
  const rings: number[][] = []
  const sides = low ? 9 : 15
  for (const [x, r, tint] of swatches) {
    const row: number[] = []
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides
      const u = Math.cos(a),
        v = Math.sin(a)
      const color = u < -0.56 ? 0xffeca3 : tint
      const h = r * u + 0.063 * Math.cos(1.82 * x)
      row.push(g.vertex([x, h, r * v * 0.86], color, 0.89 + 0.13 * u + 0.11 * v))
    }
    rings.push(row)
  }
  g.sections(rings)
  // A bulging cream eye lacquered with a pair of glints.
  const eyeX = -0.922,
    eyeY = 0.167
  g.puff(eyeX, eyeY, 0.522, 0.283, 0.286, 0.11, wine, 0x9c3528, low ? 7 : 12, 2)
  g.puff(eyeX, eyeY, 0.56, 0.247, 0.248, 0.11, 0xffeb86, 0xfff7cb, low ? 7 : 12, 2)
  g.puff(eyeX - 0.037, eyeY + 0.004, 0.637, 0.154, 0.175, 0.086, ink, 0x4e1a21, low ? 6 : 10, 2)
  g.puff(eyeX - 0.074, eyeY + 0.092, 0.724, 0.065, 0.065, 0.024, 0xffffff, 0xffffff, 5, 1)
  g.puff(-0.815, -0.167, 0.606, 0.126, 0.068, 0.035, 0xef1542, 0xff8372, 6, 1)
  g.puff(-1.392, -0.055, 0.063, 0.124, 0.11, 0.16, wine, brass, 6, 2)
  // Warm lacquer scales picked out in gold thread between the ribs.
  for (let i = 0; i < 3; i++)
    for (const j of [0, 1]) {
      const x = -0.143 + i * 0.29 + j * 0.048
      const y = 0.135 - j * 0.237
      const d = 0.676 - (0.136 * i) / 2 - 0.039 * j
      const r = 0.126 - i * 0.009
      g.plate(
        [
          [x - r, y, d],
          [x - r * 0.46, y - 0.078, d + 0.009],
          [x + 0.018, y - 0.108, d + 0.013],
          [x + r, y - 0.023, d - 0.015],
          [x + 0.012, y - 0.061, d + 0.01],
          [x - r * 0.45, y - 0.048, d + 0.006],
        ],
        [x - 0.028, y - 0.061, d + 0.025],
        0xffb51c,
        0xfff8a5,
      )
    }
  // A slightly tipsy crown on the forehead.
  const tips: V[] = [
    [-1.12, 0.593, 0.21],
    [-1.34, 1.032, 0.177],
    [-0.982, 0.85, 0.184],
    [-0.91, 1.22, 0.189],
    [-0.714, 0.88, 0.191],
    [-0.466, 1.075, 0.188],
    [-0.526, 0.683, 0.2],
  ]
  g.plate(tips, [-0.862, 0.806, 0.268], brass, 0xffff8b)
  g.quad(
    [-1.154, 0.572, 0.222],
    [-0.545, 0.64, 0.222],
    [-0.54, 0.742, 0.243],
    [-1.147, 0.666, 0.243],
    0xd17514,
    0xffeb5b,
  )
  g.puff(-0.875, 0.754, 0.282, 0.089, 0.101, 0.046, 0xc71837, 0xff445c, 5, 1)
  g.puff(-0.914, 1.22, 0.189, 0.081, 0.081, 0.081, brass, lemon, 5, 1)
  for (let j = 0; j < 3; j++) {
    const r = j === 0 ? 0.101 : j === 1 ? 0.056 : 0.077
    g.puff(-1.66 - 0.17 * j, 0.052 + 0.147 * j, 0.118, r, r, r, 0x3dbadb, 0xfff9d8, 5, 2)
  }
}
function tails(g: Fabric) {
  for (const side of [-1, 1]) {
    // The upper lobe wraps in a curl. The lower lobe trails below it.
    const offset = side === 1 ? 0 : 0.14
    const t = (x: number, y: number, z: number): V => [x + offset, side * y, z]
    g.plate(
      [
        t(0.89, 0.16, 0.037),
        t(1.41, 0.67, 0.019),
        t(1.806, 0.832, -0.02),
        t(2.107, 0.754, -0.021),
        t(1.936, 0.643, 0.047),
        t(1.715, 0.196, 0.186),
        t(1.444, 0.037, 0.127),
        t(1.136, 0.004, 0.041),
      ],
      t(1.535, 0.413, 0.232),
      0xdc2a18,
      0xffad15,
    )
    g.plate(
      [
        t(1.065, 0.172, 0.076),
        t(1.673, 0.648, 0.117),
        t(2.02, 0.73, 0.037),
        t(1.74, 0.608, 0.101),
        t(1.327, 0.21, 0.239),
      ],
      t(1.455, 0.408, 0.248),
      0xff9328,
      lemon,
    )
    g.plate(
      [t(-0.27, 0.536, 0.037), t(0.074, 0.917, 0.012), t(0.381, 0.932, 0.026), t(0.669, 0.467, 0.035)],
      t(0.174, 0.612, 0.162),
      0xd71c24,
      0xffb91a,
    )
  }
  g.plate(
    [
      [-0.352, -0.118, 0.617],
      [0.134, -0.213, 0.64],
      [0.513, -0.49, 0.531],
      [0.147, -0.611, 0.45],
      [-0.128, -0.538, 0.483],
    ],
    [-0.045, -0.358, 0.74],
    0xe52819,
    0xffbf25,
  )
  g.plate(
    [
      [-0.278, -0.181, 0.68],
      [0.025, -0.288, 0.744],
      [0.417, -0.478, 0.592],
    ],
    [-0.003, -0.336, 0.782],
    0xf96714,
    lemon,
  )
  // Trim strips and bell.
  for (const sign of [-1, 1]) {
    const ax = 0.042 * sign
    g.quad(
      [ax - 0.04, -0.67, 0.09],
      [ax + 0.04, -0.67, 0.09],
      [ax * 2 + 0.04, -1.033, 0.117],
      [ax * 2 - 0.04, -1.033, 0.117],
      brass,
      vermilion,
    )
  }
  g.puff(0, -0.735, 0.11, 0.109, 0.104, 0.082, 0xf9891a, 0xffff72, 6, 1)
}
const silkVert = `
uniform float uClock;
uniform float uWarm;
varying vec3 ink;
void main(){
  vec3 p=position;
  float f=smoothstep(.83,2.23,p.x);
  float wave=sin(uClock*4.-p.x*1.78+p.y*.57);
  float pearl=step(1.524,-p.x);
  p.y+=pearl*.13*sin(uClock*2.7-p.x*4.);
  p.x+=pearl*.06*cos(uClock*1.9);
  p.z+=f*wave*.31;
  p.y+=f*wave*.12;
  p.x+=smoothstep(.74,1.12,-p.y)*.106*sin(uClock*6.+p.y*2.);
  float light=.84+.16*normal.y+.084*normal.z;
  ink=color*light*(.89+.21*uWarm);
  ink+=vec3(.124,.048,.005)*uWarm*max(0.,color.r-.26)*(.85+.15*sin(uClock*4.));
  float linen=dot(ink,vec3(.213,.715,.072));
  ink=mix(vec3(linen),ink,.50)*.76;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const silkFrag = `
varying vec3 ink;
void main(){
  gl_FragColor=vec4(ink,1.);
  #include <colorspace_fragment>
}`

// Hold the left quay until the king actually enters that stretch of water.
// The other side stays latched for the encounter, so the lamp does not
// chatter between banks when a moving target brushes the edge.
const eastBank = new WeakSet<Valley>()
const mark = { x: 0, y: 0 }
const loadTip = visual()
export function lanternPose(s: Valley, time: number, out: { x: number; y: number; z: number }) {
  const t = s.reduced ? 0 : time
  const warm = s.lit ? ramp((s.clock + s.ending - s.lit) / 0.84) : 0
  const boss = s.boss
  if (boss) {
    const p = s.project(boss.x, boss.z, 2.23 + Math.sin(s.jump * Math.PI) * 2.54, mark)
    if (p.y > 56 && p.y < 488) {
      if (p.x < 286) eastBank.add(s)
      if (p.x > 438) eastBank.delete(s)
    }
  } else eastBank.delete(s)
  const east = eastBank.has(s)
  let x = (east ? 627 : 87) + Math.sin(0.83 * t) * 4
  const y = 273 + Math.sin(1.72 * t) * 3 - 2 * warm
  const crowded = (u: number, v: number, rx: number, ry: number) => {
    const p = s.project(u, v, 0, mark)
    return Math.abs(p.x - x) < rx && Math.abs(p.y - y) < ry
  }
  if (!boss) {
    // Remote camera corners can project a side pad into the mooring.
    // Shift to the opposite rim only for a real occupied price panel.
    for (let i = 0; i < s.plan.pads.length; i++) {
      const pad = s.plan.pads[i]
      if ((i === 0 || s.available(i)) && crowded(pad.x, pad.z, 146, 105)) {
        x = 626
        break
      }
    }
    if (crowded(shop.x, shop.z, 163, 109)) x = x < 360 ? 626 : 87
  }
  let gap = 28
  for (let i = s.stackCount - 1; i >= 0; i -= 2) {
    stack(s, i, t, loadTip)
    const p = s.project(loadTip.x, loadTip.z, loadTip.y, mark)
    if (Math.abs(p.y - y) < 67) gap = Math.min(gap, Math.max(19, (Math.abs(x - p.x) - 53) * 0.43))
  }
  // Invert the same perspective as the floor controls. The travelling
  // lantern stays above the canopy and never sinks below the northern ridge.
  const { pitch, focus, stretch, distance } = s.view
  const d = distance / s.zoom.x,
    sn = Math.sin(pitch),
    cs = Math.cos(pitch),
    v = y - 640
  const altitude = 3.39 + 0.59 * warm
  const dz = Math.max(
    -11.5 - s.cameraZ.x,
    (v * (d - altitude * sn) + focus * altitude * cs) / (focus * sn + v * cs),
  )
  const h = (focus * dz * sn - v * (d - dz * cs)) / (focus * cs - v * sn)
  const depth = d - dz * cs - h * sn
  out.x = s.cameraX.x + ((x - 360) * stretch * depth) / focus
  out.z = s.cameraZ.x + dz
  out.y = h
  // Keep both tail lobes and the bubbling mouth inside a 156px berth.
  return Math.min(0.573 + 0.047 * warm, (gap * depth) / focus)
}

export function mooredCarp(k: Stage, s: Valley) {
  const g = new Fabric()
  carpHead(g, k.quality === 'low')
  tails(g)
  const uniforms = { uClock: { value: 0 }, uWarm: { value: 0 } }
  const silk = new T.ShaderMaterial({
    uniforms,
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: silkVert,
    fragmentShader: silkFrag,
  })
  const luck = new T.Mesh(g.seal(), silk)
  luck.name = 'harvest-lantern-carp'
  k.group.add(luck)
  return (time: number) => {
    const t = s.reduced ? 0 : time
    const scale = lanternPose(s, t, luck.position)
    const fire = s.lit ? popScale(s.clock - s.lit) : 0
    const a = s.reduced ? 0 : Math.sin(t * 1.76)
    luck.scale.set(scale, scale * (1 + 0.023 * a), scale)
    luck.rotation.set(-0.712 + 0.028 * a, 0.073 * Math.sin(1.7 * t), 0.048 * a - 0.065)
    uniforms.uClock.value = t
    uniforms.uWarm.value = fire
  }
}
