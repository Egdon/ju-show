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
import { verdict } from './verdict'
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
  const geo = k.geometry('prop_coin_star', true)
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
      const p = (v + clock * (win ? 0.54 + n * 0.44 : 0.115 + n * 0.08)) % 1
      const x = win ? (u - 0.5) * 987 * k.stretch : (258 + u * 390) * s * k.stretch + sin(p * 5 + m * 7) * 52
      const z = win ? -32 + 26 * m : 12 - 345 * m
      t.position.set(x, win ? 824 - 1590 * p * p : -410 + p * 1180, z)
      t.rotation.set(
        0.16 + sin(clock * 1.7 + v * 33) * 0.56,
        u * 9.31 + clock * (2.42 + w),
        s * clock * 1.92 + m * 7,
      )
      t.scale.setScalar((win ? 26 + 45 * w : 16 + w * 42) * Math.min(1, p * 12, (1 - p) * 10))
      t.updateMatrix()
      mesh.setMatrixAt(i, t.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

// Sleek modern blind-box vinyl display turntable podium for the studio lobby.
function vinylTurntable(k: Kit, end: boolean, won: boolean, lost: boolean) {
  const low = k.quality === 'low'
  const sides = low ? 22 : 56
  const hall = new T.Group(),
    porcelain = new T.Group(),
    champagne = new T.Group(),
    wings = new T.Group()
  const floorY = end ? -104 : -114
  let surfaceY = -Infinity
  const accent = won ? 0xffcc29 : lost ? 0xff5268 : 0x38bdf8
  const plinth: readonly [number, number, number, number, boolean][] = [
    [438, -134, 62, 0xdbe6f3, false],
    [402, -96, 26, 0xeef3f9, false],
    [378, -76, 16, 0xf2c968, true],
    [352, -52, 26, 0xf8fafd, false],
    [320, -28, 12, accent, true],
    [304, -18, 22, 0xffffff, false],
  ]
  for (const [r, y, d, col, metallic] of plinth) {
    surfaceY = max(surfaceY, floorY + y + d / 2)
    const geo = new T.CylinderGeometry(r, r + 9, d, sides)
    put(metallic ? champagne : porcelain, new T.Mesh(geo, k.mat(col)), 0, floorY + y, -46)
  }
  if (!end) {
    // Minimalist brushed-champagne & frosted studio halo framing the mascot
    const outer = new T.TorusGeometry(278, 7, low ? 5 : 8, low ? 36 : 64)
    put(champagne, new T.Mesh(outer, k.mat(0xf5d47a)), 0, 56, -188)
    const inner = new T.TorusGeometry(258, 12, low ? 5 : 8, low ? 36 : 64)
    put(porcelain, new T.Mesh(inner, k.mat(0xf3f7fc, 'acrylic')), 0, 56, -196)
    const rimRing = new T.TorusGeometry(304, 5, low ? 4 : 6, low ? 32 : 56)
    const deckRim = put(wings, new T.Mesh(rimRing, k.mat(accent)), 0, floorY - 7, -46)
    deckRim.rotation.x = PI * 0.5
    // Subtle precision turntable tick markers around the front bevel
    const ticks = low ? 7 : 13
    for (let i = -Math.floor(ticks / 2); i <= Math.floor(ticks / 2); i++) {
      const a = i * 0.21
      const pip = put(
        wings,
        new T.Mesh(new T.CylinderGeometry(7, 7, 10, 8), k.mat(i === 0 ? accent : 0xf4cd6c)),
        326 * sin(a),
        floorY - 38,
        326 * cos(a) - 46,
      )
      pip.rotation.x = PI * 0.5
    }
  }
  for (const g of [porcelain, champagne, wings]) {
    if (!g.children.length) continue
    k.batch(g)
    if (g === champagne) {
      for (const o of g.children)
        if (o instanceof T.Mesh) {
          o.material = applyMatcap(k.bank, 1, 0xfff4d6, true, 0.56)
          o.material.side = T.DoubleSide
        }
    }
    hall.add(g)
  }
  hall.position.z = -58
  k.group.add(hall)
  return { hall, wings, surfaceY }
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
  ) => put(parent, k.box(w, h, d, c, low || k.quality === 'med' || w < 45 ? 0 : r), x, y, z)
  const cx = 0
  const floorY = end ? -104 : -114
  let surfaceY = -Infinity
  const theme = [0xe2144c, 0x04978b, 0xcb2732, 0x334aa4][s.index]
  const trim = [0xff6288, 0x1cdec4, 0xff4814, 0x7796ff][s.index]
  for (const [r, y, d, col] of [
    [444, -132, 65, 0x334155],
    [399, -99, 32, amber],
    [375, -75, 23, theme],
    [342, -48, 23, ivory],
    [312, -26, 18, gold],
    [301, -17, 22, theme],
  ]) {
    surfaceY = max(surfaceY, floorY + y + d / 2)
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
      const ring = new T.TorusGeometry(radius, width, low ? 5 : 7, low ? 44 : 65)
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
  return { hall, wings, surfaceY }
}
function makeShadeMat(vinyl: boolean) {
  return new T.ShaderMaterial({
    uniforms: { fade: { value: 1 } },
    vertexShader:
      'varying vec2 q;void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: vinyl
      ? 'uniform float fade;varying vec2 q;void main(){float a=1.-smoothstep(.04,.50,length(q));gl_FragColor=vec4(.06,.11,.21,a*.42*fade);}'
      : 'uniform float fade;varying vec2 q;void main(){float a=1.-smoothstep(.012,.51,length(q));gl_FragColor=vec4(.12,.06,.16,a*.52*fade);}',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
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
  const inTour = !end && !!g.tour
  const vinyl = (k.theme ?? g.options.theme) === 'vinyl' && !inTour
  k.theme = vinyl ? 'vinyl' : 'seasonal'
  const sky = market(k, page, route)
  const tier = () => Object.values(g.save.city.levels).reduce((sum, v) => sum + v, 0)
  const districtLights = () => Math.min(1, 0.08 + ((route.stage - 1) % 5) * 0.205 + tier() / 168)
  const rain = coins(k, low ? (won ? 26 : 5) : won ? 67 : vinyl ? 8 : 11)
  const { hall, wings, surfaceY } = vinyl ? vinylTurntable(k, end, won, lost) : throne(k, end, sky.art)
  const showcase = g.overlay === 'signin' && !end
  const layout = lobbyLayout(!end && !inTour && !showcase ? k.width : 720)
  if (layout.wide) k.camera.setViewOffset(k.width, k.height, layout.shift, 0, k.width, k.height)
  const stageScale = showcase ? 0.612 : inTour ? Math.min(1.43, (1.225 * k.width) / 720) : layout.zoom
  const cat = createCat(k)
  const seat = new T.Group()
  seat.add(hall, cat.root)
  k.group.add(seat)
  seat.scale.setScalar(stageScale)
  seat.position.y = showcase ? 298 : layout.wide ? -86 : inTour ? -19 : 0
  // Crisp grounded soft slate contact shadow under the mascot
  const shadeMat = k.lease('lobby:shade:' + (vinyl ? 1 : 0), () => makeShadeMat(vinyl))
  const shadeUniforms = shadeMat.uniforms
  const shade = new T.Mesh(k.fixture('lobby:shade-plane', '1', () => new T.PlaneGeometry(390, 290)), shadeMat)
  shade.rotation.x = -PI / 2
  shade.position.set(0, surfaceY + 0.5, 9)
  seat.add(shade)
  let last: Face = 'smirk_scheming'
  const gear = new Spring()
  // Show celebratory gold reward chests in seasonal theme (keeps vinyl studio podium pure).
  const chest =
    low || vinyl
      ? null
      : new T.InstancedMesh(
          k.geometry('prop_chest_gold'),
          new T.MeshPhongMaterial({ vertexColors: true, shininess: 56, emissive: 0x261000 }),
          2,
        )
  if (chest) {
    const m = new T.Object3D()
    for (let i = 0; i < 2; i++) {
      const d = 2 * i - 1
      m.position.set(299 * d, won ? -190 : -232, -73)
      m.rotation.set(0.19, -d * 0.47, d * 0.073)
      m.scale.setScalar(won ? 120 : 135)
      m.updateMatrix()
      chest.setMatrixAt(i, m.matrix)
    }
    seat.add(chest)
  }
  const resolve = end ? verdict(k, g) : undefined
  const awake = new Spring(1)
  const entry = (amount: number) => max(0.3, min(1.22, amount))
  return {
    sync(t, dt) {
      resolve?.(t, dt)
      k.skin = showcase ? (g.previewSkin ?? g.skin) : g.skin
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
        won ? 1 : lost ? 0.48 : inTour ? g.tourGlow : districtLights(),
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
          : inTour || rubbing || (showcase && k.skin !== 2)
            ? 'smirk_scheming'
            : 'shades_jackpot'
      if (gesture && !rubbing)
        face = (['panic_roll', 'smirk_scheming', 'berserk_redeye', 'shades_jackpot'] as const)[
          g.gestureCount % 4
        ]
      if (last !== face) {
        cat.face(face)
        last = face
      }
      const s = gear.step(gesture || won ? 1 : 0, dt, 'charSquash')
      // Only lift the mascot on real interaction/celebration impulses; avoid
      // constant idle sine hover so feet stay planted flush on the turntable.
      const bounce = reduce ? 0 : g.wink.x * 68 + max(0, s - 1) * 92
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
      cat.root.rotation.set(
        -0.028 + (end ? 0 : g.toy.nod),
        (end ? 0 : g.toy.angle) + (reduce ? 0 : -0.091 + 0.113 * sin(1.95 * t)),
        (reduce ? 0 : sin(2.2 * t) * 0.036) + (lost ? 0.096 : 0),
      )
      const base = (won ? 119 : lost ? 123 : inTour ? 138 : vinyl ? 114 : 128) * (end ? entry(g.stamp.x) : 1)
      cat.root.scale.set(base * (1 + (1 - press) * 0.42), base * press, base)
      cat.root.position.set(3 + (reduce ? 0 : 2 * sin(t * 1.7)), surfaceY - cat.standingHeight() + bounce, 12)
      const shadowTight = Math.max(0.58, 1 - bounce * 0.0042)
      shade.scale.setScalar(shadowTight)
      shadeUniforms.fade.value = Math.max(0.35, shadowTight)
      hall.rotation.y = sin(t * 1.5) * (vinyl ? 0.04 : 0.061) + (rubbing ? 0.05 * sin(g.toy.angle) : 0)
      wings.scale.x = 1 + sin(2.1 * t) * (vinyl ? 0.012 : 0.023) + (extra && !vinyl ? 0.066 : 0)
      if (chest) chest.rotation.z = 0.007 * sin(3 * t)
    },
  }
}

function cityScene(k: Kit, g: Game): Board {
  k.theme = g.options.theme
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
