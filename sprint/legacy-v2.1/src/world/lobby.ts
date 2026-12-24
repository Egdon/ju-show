import { lobbyLayout } from '../core/toy'
import * as T from 'three'
import { rng, type Season } from '../core/config'
import { Paper } from './paper'
import { garland } from './flowers'
import { market } from './market'
import type { Game } from '../game'
import type { Kit } from './kit'
import { createCat } from './cat'
import { applyMatcap } from './assets'
import type { Board, Face } from '../core/types'
import { Spring } from '../core/spring'
import { district } from './landmarks'
const { PI, sin, cos, max, min } = Math
const gold = 0xffc01a,
  amber = 0xff8f06,
  ivory = 0xffef83,
  ruby = 0xd40744
function put<TObj extends T.Object3D>(parent: T.Object3D, obj: TObj, x = 0, y = 0, z = 0) {
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}
function coins(k: Kit, count: number) {
  const geo = k.geometry('prop_coin_star', k.quality !== 'high')
  const mat = applyMatcap(k.bank, 1, 0xffdf41, false, 0.64)
  const mesh = new T.InstancedMesh(geo, mat, count)
  mesh.frustumCulled = false
  k.group.add(mesh)
  const t = new T.Object3D(),
    r = rng(1666)
  const a = Array.from({ length: count }, () => [r(), r(), r(), r(), r()])
  return (clock: number, win = false) => {
    for (let i = 0; i < count; i++) {
      const [u, v, w, m, n] = a[i],
        s = i % 2 ? 1 : -1
      const p = (v + clock * (win ? 0.54 + n * 0.44 : 0.137 + n * 0.095)) % 1
      const x = win ? (u - 0.5) * 987 * k.stretch : (232 + u * 438) * s * k.stretch + sin(p * 5 + m * 7) * 65
      const z = win ? 159 * m - 235 : 12 - 345 * m
      t.position.set(x, win ? 824 - 1590 * p * p : -410 + p * 1180, z)
      t.rotation.set(
        0.16 + sin(clock * 1.7 + v * 33) * 0.56,
        u * 9.31 + clock * (2.62 + w),
        s * clock * 2.16 + m * 7,
      )
      t.scale.setScalar((win ? 26 + 45 * w : 18 + w * 55) * Math.min(1, p * 12, (1 - p) * 10))
      t.updateMatrix()
      mesh.setMatrixAt(i, t.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}
function throne(k: Kit, end: boolean, s: Season) {
  const low = k.quality === 'low'
  const hall = new T.Group(),
    cushion = new T.Group(),
    metal = new T.Group(),
    wings = new T.Group()
  const band = (
    parent: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    r = 0,
  ) => put(parent, k.box(w, h, d, c, low ? 0 : r), x, y, z)
  const cx = 0
  const floorY = end ? -104 : -160
  const theme = [0xe2144c, 0x04978b, 0xcb2732, 0x334aa4][s.index]
  const trim = [0xff6288, 0x1cdec4, 0xff4814, 0x7796ff][s.index]
  for (const [r, y, d, col] of [
    [444, -132, 65, 0x431260],
    [399, -99, 32, amber],
    [375, -75, 23, theme],
    [342, -48, 23, ivory],
    [312, -26, 18, gold],
    [301, -17, 22, theme],
  ]) {
    const layer = new T.CylinderGeometry(r, r + 11, d, low ? 19 : 52)
    put(
      col === amber || col === gold || col === ivory ? metal : cushion,
      new T.Mesh(layer, k.mat(col)),
      cx,
      floorY + y,
      -72,
    )
  }
  if (!end) {
    // Red lacquer moon gate, jade and gold inlays and two cat-ear finials.
    for (const [parent, radius, width, color, z] of [
      [cushion, 273, 19, theme, -204],
      [metal, 288, 7, 0xffba0e, -194],
      [metal, 256, 5, 0xffda43, -194],
    ] as const) {
      const ring = new T.TorusGeometry(radius, width, low ? 5 : 8, low ? 44 : 88)
      put(parent, new T.Mesh(ring, k.mat(color)), 0, 59, z)
    }
    for (let i = 0; i < (low ? 16 : 36); i++) {
      const a = (2 * PI * i) / (low ? 16 : 36)
      const lamp = put(
        wings,
        new T.Mesh(new T.OctahedronGeometry(10, low ? 0 : 1), k.mat(i % 3 ? 0xfff6ba : 0x1ef2df)),
        273 * cos(a),
        59 + 273 * sin(a),
        -185,
      )
      lamp.scale.y = 1.15
    }
    for (const d of [-1, 1]) {
      for (const [col, w, h, z] of [
        [0xf6ad05, 61, 111, -194],
        [trim, 45, 89, -182],
      ]) {
        const shape = new T.Shape()
        shape.moveTo(-w, 0)
        shape.lineTo(0, h)
        shape.quadraticCurveTo(w * 0.16, h * 1.08, w * 0.27, h * 0.89)
        shape.lineTo(w, 0)
        shape.closePath()
        const geo = new T.ExtrudeGeometry(shape, {
          depth: 23,
          bevelEnabled: !low,
          bevelSize: 6,
          bevelThickness: 6,
          bevelSegments: 1,
          curveSegments: 5,
        })
        const ear = put(wings, new T.Mesh(geo, k.mat(col)), d * 183, 251, z)
        ear.rotation.z = -d * 0.503
        ear.scale.x = d
      }
      for (const v of [-1, 1]) band(metal, d * (234 + 14 * v), -151, -28, 17, 118, 33, gold, 5)
      band(cushion, d * 252, -89, -29, 74, 32, 39, ruby, 6)
      band(metal, d * 251, -64, -29, 86, 16, 40, ivory, 5)
    }
    for (let i = -6; i <= 6; i++) {
      const u = i * 0.197
      band(metal, 317 * sin(u), floorY - 37, 317 * cos(u) - 72, 30, 25, 19, ivory, 7).rotation.z = PI * 0.25
    }
  }
  for (const g of [cushion, metal, wings])
    if (g.children.length) {
      k.batch(g)
      if (g !== cushion) {
        for (const o of g.children)
          if (o instanceof T.Mesh) {
            o.material = applyMatcap(k.bank, 1, 0xffffff, true, 0.62)
            o.material.side = T.DoubleSide
          }
      }
      hall.add(g)
    }
  if (!end) {
    const paper = new Paper(low, s, rng(32576), 3072)
    garland(paper)
    const flowers = new T.Mesh(
      paper.geo(),
      new T.ShaderMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        vertexShader: `varying vec3 c;void main(){
        c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
        fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}',
      }),
    )
    flowers.name = 'Moon gate · seasonal brocade'
    hall.add(flowers)
  }
  hall.position.z = -89
  k.group.add(hall)
  return { hall, wings }
}
export const tones = { home: 0, won: 1, lost: 2, city: 3 }
export function lobby(k: Kit, g: Game): Board {
  const page = g.page === 'play' ? 'home' : g.page
  if (page === 'city') return cityScene(k, g)
  const end = page !== 'home',
    won = page === 'won',
    lost = page === 'lost',
    low = k.quality === 'low'
  const route = end ? g.level : g.homeScene
  const sky = market(k, page, route)
  const tier = Object.values(g.save.city.levels).reduce((sum, v) => sum + v, 0)
  const districtLights = Math.min(1, 0.08 + ((route.stage - 1) % 5) * 0.205 + tier / 168)
  const rain = coins(k, low ? (won ? 26 : 5) : won ? 67 : 11)
  const { hall, wings } = throne(k, end, sky.art)
  const inTour = !end && !!g.tour
  const layout = lobbyLayout(!end && !inTour ? k.width : 720)
  if (layout.wide) k.camera.setViewOffset(k.width, k.height, layout.shift, 0, k.width, k.height)
  const stageScale = inTour ? Math.min(1.43, (1.225 * k.width) / 720) : layout.zoom
  const cat = createCat(k)
  const seat = new T.Group()
  seat.add(hall, cat.root)
  k.group.add(seat)
  seat.scale.setScalar(stageScale)
  seat.position.y = layout.wide ? -86 : inTour ? -19 : 0
  const shade = new T.Mesh(
    new T.PlaneGeometry(425, 318),
    new T.ShaderMaterial({
      vertexShader:
        'varying vec2 q;void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 q;void main(){float a=1.-smoothstep(.012,.51,length(q));gl_FragColor=vec4(.235,.031,.115,a*.61);}',
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  shade.rotation.x = -PI / 2
  shade.position.set(0, end ? -110 : -158, 9)
  seat.add(shade)
  let last: Face = 'smirk_scheming'
  const gear = new Spring()
  const chest = low
    ? null
    : new T.InstancedMesh(
        k.geometry('prop_chest_gold'),
        new T.MeshPhongMaterial({ vertexColors: true, shininess: 53, emissive: 0x311200 }),
        2,
      )
  if (chest) {
    const m = new T.Object3D()
    for (let i = 0; i < 2; i++) {
      const d = 2 * i - 1
      m.position.set(299 * d, -232, -73)
      m.rotation.set(0.19, -d * 0.47, d * 0.073)
      m.scale.setScalar(135)
      m.updateMatrix()
      chest.setMatrixAt(i, m.matrix)
    }
    seat.add(chest)
  }
  const awake = new Spring(1)
  const entry = (amount: number) => max(0.3, min(1.22, amount))
  return {
    sync(t, dt) {
      k.skin = g.skin
      const reduce = g.options.reduce
      if (reduce) t = 1.18
      const age = g.age
      const rubbing = !end && g.toy.active && g.toy.moved
      const held = g.pressed === 'hero' && !rubbing ? 0.934 : 1
      const press = awake.step(held, dt, 'charSquash')
      const extra = g.skin === 5 || g.skin === 7
      const salute = !end ? sin(PI * min(1, max(0, age - g.gestureAt) / 0.91)) : 0
      sky.update(
        t,
        won ? 1 : lost ? 0.48 : inTour ? g.tourGlow : districtLights,
        reduce,
        0,
        0.32 * sin(t * 1.03) + 0.89 * sin(g.toy.angle),
        salute,
      )
      rain(t, won)
      const loop = t % 9.4,
        gesture = !end && age - g.gestureAt < 1.1
      let face: Face = lost
        ? 'wronged_tears'
        : won
          ? 'throne_rain'
          : (loop > 7.9 && loop < 8.93 && !reduce) || (g.skin === 2 && loop > 4.9 && loop < 7.1 && !reduce)
            ? 'shades_jackpot'
            : 'smirk_scheming'
      if (!end && gesture)
        face = (['panic_roll', 'smirk_scheming', 'berserk_redeye', 'shades_jackpot'] as const)[
          g.gestureCount % 4
        ]
      if (last !== face) {
        cat.face(face)
        last = face
      }
      const s = gear.step(gesture || won ? 1 : 0, dt, 'charSquash')
      const bounce = reduce ? 0 : sin(t * 3.3) * 6 + g.wink.x * 84 + max(0, s - 1) * 115
      const active = rubbing
        ? 'wave'
        : won
          ? 'happy'
          : lost
            ? 'worried'
            : gesture || (loop > 7.9 && loop < 8.93)
              ? 'happy'
              : loop > 1.88 && loop < 3.41
                ? 'wave'
                : 'idle'
      cat.pose(t, active, active === 'wave' ? 0.96 : active === 'happy' ? 0.86 : 0.9)
      cat.root.position.set(3 + 3 * sin(t * 1.7), end ? -109 + bounce : -155 + bounce, 12)
      cat.root.rotation.set(
        -0.028 + (end ? 0 : g.toy.nod),
        (end ? 0 : g.toy.angle) + (reduce ? 0 : -0.091 + 0.113 * sin(1.95 * t)),
        sin(2.2 * t) * 0.044 + (lost ? 0.096 : 0),
      )
      const base = (won ? 124 : lost ? 130 : 141) * (end ? entry(g.stamp.x) : 1)
      cat.root.scale.set(base * (1 + (1 - press) * 0.42), base * press, base)
      shade.scale.setScalar(Math.max(0.64, 1 - bounce * 0.003))
      hall.rotation.y = sin(t * 1.93) * 0.061 + (rubbing ? 0.03 * sin(g.toy.angle) : 0)
      wings.scale.x = 1 + sin(2.3 * t) * 0.023 + (extra ? 0.066 : 0)
      if (chest) chest.rotation.z = 0.007 * sin(3 * t)
    },
  }
}

function cityScene(k: Kit, g: Game): Board {
  const sky = market(k, 'city', g.campaign),
    blocks = district(k, g)
  return {
    sync(t, dt) {
      sky.update(
        t,
        Math.min(
          1,
          0.1 +
            g.save.campaignClearedMax * 0.026 +
            Object.values(g.save.city.levels).reduce((s, n) => s + n, 0) * 0.031,
        ),
        g.options.reduce,
      )
      blocks.sync(t, dt)
    },
  }
}
