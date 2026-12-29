import * as T from 'three'
import type { Board, Stage } from '../../core/types'
import { commitInstances, stampYXZ } from '../../world/instances'
import {
  clamp,
  COUNT,
  ease,
  iceColors,
  isBomb,
  isRocket,
  pigment,
  REINFORCED,
  rockColors,
  stoneTint,
  WALL,
  X,
  Y,
} from './grid'
import type { Rescue } from './index'
import { pinPosition, rescuePose, tileScale, wallX } from './motion'
import { paintHUD } from './paint'
import { booster, crate, jewel, pin, piston } from './sculpt'
import { doors, enclosure, flyingCarp, island, lanterns, exhibit } from './treasury'

const lens = 1680
const perspective = (z: number) => 1 - z / lens
const uv = (n: number) => n - Math.floor(n)

function set(a: T.Object3D, x: number, y: number, z: number, size = 1) {
  const q = perspective(z)
  a.position.set((x - 360) * q, (640 - y) * q, z)
  a.scale.setScalar(q * size)
}

function group(p: T.Object3D) {
  const g = new T.Group()
  p.add(g)
  return g
}

function reuse<M extends T.Material>(k: Stage, id: string, make: () => M) {
  return k.lease?.('rescue:' + id, make) ?? make()
}

function shape(k: Stage, key: string, make: () => T.BufferGeometry, version: string = k.quality) {
  return k.fixture?.('rescue:' + key, version, make) ?? make()
}
function finish(k: Stage, kind: 'gold' | 'jewel' | 'matte') {
  const source = k.mat(0xffffff, kind)
  const texture = source instanceof T.MeshMatcapMaterial ? source.matcap?.uuid : null
  return reuse(k, kind + ':' + (texture ?? 'plain'), () => {
    const mat = source.clone()
    mat.userData = {}
    mat.vertexColors = true
    if (mat instanceof T.MeshMatcapMaterial) {
      // Sample studio illumination independently of pigment. A ruby lens
      // must not shift emerald and sapphire faces toward brown.
      const mix =
        kind === 'jewel'
          ? 'diffuseColor.rgb * (.84 + .31 * dot(matcapColor.rgb,vec3(.299,.587,.114))) + vec3(.065 * smoothstep(.52,.98,matcapColor.g))'
          : kind === 'matte'
            ? 'diffuseColor.rgb * (0.79 + 0.71 * matcapColor.r)'
            : 'diffuseColor.rgb * mix(vec3(1.0), matcapColor.rgb, 0.42)'
      mat.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb * matcapColor.rgb', mix)
      }
      mat.customProgramCacheKey = () => 'rescue-' + kind
    }
    return mat
  })
}

function stoneModel(k: Stage) {
  // Normalise the actual faceted boulder around its centre, without mutating
  // the source shared with the other games. Contact radius = 1.
  const geo = k.geometry('prop_rock_boulder').clone()
  // Three r160 carries over the source userData by reference. Detach it
  // before centering so the original asset remains owned by the bank.
  geo.userData = {}
  geo.center()
  geo.computeBoundingBox()
  const size = geo.boundingBox!.getSize(new T.Vector3())
  geo.scale(2.2 / (size.x || 1), 2.12 / (size.y || 1), 2 / (size.z || 1))
  return geo
}

function spawns(k: Stage, g: Rescue, room: T.Group) {
  const emissive = reuse(
    k,
    'actors',
    () =>
      new T.MeshPhongMaterial({
        color: 0xffffff,
        vertexColors: true,
        specular: 0x353535,
        shininess: 24,
      }),
  )
  const critter = group(room),
    stage = group(critter)
  critter.name = 'rescue.hero'
  const rig = k.cat()
  const fit = group(stage)
  fit.scale.setScalar(1 / 3.2)
  fit.add(rig.root)
  const shutters = new T.InstancedMesh(
    shape(k, 'doors', () => doors()),
    emissive,
    2,
  )
  shutters.frustumCulled = false
  room.add(shutters)
  const pistonArm =
    g.cfg.hazard === 'press'
      ? new T.Mesh(
          shape(k, 'piston', () => piston()),
          finish(k, 'matte'),
        )
      : null
  if (pistonArm) room.add(pistonArm)
  const snake = g.cfg.hazard === 'serpent' ? group(room) : null
  const riggedSnake = !g.low && k.skinning !== false
  const monster = snake
    ? riggedSnake
      ? k.model('enemy_serpent_boss_rigged', 1)
      : new T.Mesh(k.geometry('enemy_serpent_boss_rigged'), emissive)
    : null
  if (snake && monster) {
    snake.add(monster)
    monster.rotation.y = -0.91
  }
  let playing = '',
    face = ''
  const coins = new T.InstancedMesh(
    k.geometry('prop_coin_star', k.quality !== 'high'),
    k.mat('#ffd12f', 'gold'),
    g.low ? 7 : 24,
  )
  coins.name = 'rescue.coins'
  coins.frustumCulled = false
  coins.visible = false
  coins.instanceMatrix.setUsage(T.DynamicDrawUsage)
  room.add(coins)
  const proxy = new T.Object3D()
  return () => {
    const a = g.ambient,
      r = rescuePose(g)
    // Face escalates with urgency — calm worry early, panic only when the wall closes in.
    const mode = r.lost
      ? 'wronged_tears'
      : r.win
        ? r.reach > 0.6
          ? 'throne_rain'
          : 'shades_jackpot'
        : g.frozen || g.rushing > 0.3
          ? 'smirk_scheming'
          : g.urgency > 0.35
            ? 'panic_roll'
            : 'smirk_scheming'
    if (face !== mode) {
      face = mode
      rig.face(mode)
    }
    rig.pose(
      a,
      r.win ? (r.reach < 0.86 ? 'jump' : 'happy') : g.frozen ? 'wave' : 'worried',
      g.ctx.reduce ? 0 : 1,
    )
    set(critter, r.x, r.y, 61 + r.reach * 182, 193 * r.size)
    critter.scale.x /= k.stretch
    stage.scale.set(1 + 0.36 * r.dive - 0.2 * r.impact, 1 - 0.38 * r.dive + 0.25 * r.impact, 1)
    stage.rotation.set(
      0.03 - 0.24 * r.jump,
      (0.18 + 0.09 * Math.sin(a * 3.1)) * (1 - r.reach),
      r.tilt + 0.12 * r.jump,
    )
    const swing = r.win ? ease(g.elapsed / 0.28) : 0
    shutters.visible = swing < 0.99
    if (shutters.visible) {
      for (let i = 0; i < 2; i++) {
        const d = i ? 1 : -1
        set(proxy, 433 + d * (48 + 94 * swing), 375 - 62 * swing, -22 + 33 * swing)
        proxy.rotation.set(-0.47 * swing, d * swing * 1.2, d * 0.58 * swing)
        proxy.updateMatrix()
        shutters.setMatrixAt(i, proxy.matrix)
      }
      shutters.instanceMatrix.needsUpdate = true
    }
    const x = wallX(g)
    if (pistonArm) {
      pistonArm.visible = x < 755
      set(pistonArm, x, 355, 58)
      pistonArm.rotation.z = g.ctx.reduce ? 0 : 0.012 * Math.sin(a * 6)
    }
    if (snake && monster) {
      const name = g.frozen ? 'Snake_Idle' : g.urgency > 0.37 || r.lost ? 'Snake_Attack' : 'Snake_Walk'
      if (riggedSnake && name !== playing) {
        playing = name
        k.action(monster as T.Group, 'SnakeArmature|' + name, 0.16, true)
      }
      const lunge = g.frozen ? 0 : Math.sin(a * 5) * 7
      set(snake, x - 53 - lunge, 474, 13, 204)
      snake.scale.x /= k.stretch
      snake.rotation.z = -0.1 + (g.frozen ? 0 : 0.08 * Math.sin(a * 4))
      snake.visible = !r.win || g.elapsed < 0.35
    }
    coins.visible = r.win && !g.ctx.reduce
    if (coins.visible) {
      const n = coins.instanceMatrix.count
      for (let j = 0; j < n; j++) {
        const u = uv(j * 0.618 + 0.4),
          v = uv(j * 0.923 + 0.5)
        const age = clamp((g.elapsed - (j % 5) * 0.05) / 1.32)
        const dx = (u - 0.5) * 910 * age
        const y = 392 - (280 + 270 * v) * Math.sin(Math.PI * age) + age * 520
        set(proxy, 430 + dx, y, 180, Math.max(0.0001, Math.sin(age * Math.PI)) * (31 + 30 * v))
        proxy.rotation.set(0.8 * Math.cos(a * 6 + j), a * 9 + j, 1.7 * j + a * 3)
        proxy.updateMatrix()
        coins.setMatrixAt(j, proxy.matrix)
      }
      coins.instanceMatrix.needsUpdate = true
    }
  }
}

// Keep all three moving pieces in one draw. The island and lanterns are
// rigid translations, so only the bending carp needs a vertex upload.
function harborMaterial() {
  return new T.ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    uniforms: {
      islandAt: { value: new T.Vector3() },
      lampsAt: { value: new T.Vector3() },
    },
    vertexShader: `
      attribute float sceneryPart;
      uniform vec3 islandAt, lampsAt;
      varying vec3 pigment;
      void main() {
        vec3 p = position;
        if (sceneryPart < .5) p += islandAt;
        if (sceneryPart > 1.5) p += lampsAt;
        pigment = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec3 pigment;
      void main() {
        gl_FragColor = vec4(pigment, 1.);
        #include <colorspace_fragment>
      }`,
  })
}

function harbor(k: Stage, game: Rescue, room: T.Group) {
  const low = game.low
  const parts = [island, flyingCarp, lanterns].map((build, i) =>
    shape(k, 'harbor' + i, () => build(game.art, low), game.art.index + '/' + low),
  )
  const pivots = parts.map(() => group(room))
  const [market, fish, lamps] = pivots
  market.name = 'rescue.island'
  fish.name = 'rescue.carp'
  lamps.name = 'rescue.lights'
  const size = parts.reduce((sum, p) => sum + p.getAttribute('position').count * 3, 0)
  const xyz = new Float32Array(size),
    labels = new Uint8Array(size / 3)
  const local = parts[1].getAttribute('position').array
  const colors = new Float32Array(size),
    normals = new Float32Array(size)
  const starts = [0]
  for (const [i, part] of parts.entries()) {
    const off = starts[starts.length - 1]
    const attr = part.getAttribute('position')
    labels.fill(i, off / 3, off / 3 + attr.count)
    if (i !== 1) {
      const scale = perspective(i === 0 ? -106 : -54)
      for (let j = 0; j < attr.count * 3; j++) xyz[off + j] = attr.array[j] * scale
    }
    colors.set(part.getAttribute('color').array, off)
    normals.set(part.getAttribute('normal').array, off)
    starts.push(off + attr.count * 3)
    if (!part.userData.shared) part.dispose()
  }
  const coords = new T.BufferAttribute(xyz, 3).setUsage(T.DynamicDrawUsage)
  const moving = { start: starts[1], count: starts[2] - starts[1] }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', coords)
  geo.setAttribute('sceneryPart', new T.BufferAttribute(labels, 1))
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  geo.setAttribute('normal', new T.BufferAttribute(normals, 3))
  const sky = reuse(k, 'sky', harborMaterial)
  const scenery = new T.Mesh(geo, sky)
  scenery.name = 'rescue.harbor'
  scenery.frustumCulled = false
  room.add(scenery)
  const aspect = Math.pow(k.stretch, 0.8)
  let lastTime = -1,
    lastProgress = -1
  return () => {
    const a = game.ambient,
      progress = game.progress
    if (lastTime === a && lastProgress === progress) return
    lastTime = a
    lastProgress = progress
    const view = exhibit(game)
    set(market, view.islandX, view.islandY, -106)
    set(fish, view.fishX, view.fishY, -161, view.fishSize)
    fish.scale.x /= aspect
    fish.rotation.set(view.roll * 0.22, view.roll * 0.8, view.roll)
    set(lamps, view.lampX, view.lampY, -54)
    sky.uniforms.islandAt.value.copy(market.position)
    sky.uniforms.lampsAt.value.copy(lamps.position)
    fish.updateMatrix()
    const m = fish.matrix.elements
    for (let j = 0, n = moving.start; j < moving.count; j += 3, n += 3) {
      const x = local[j]
      let y = local[j + 1],
        z = local[j + 2]
      if (!game.ctx.reduce && x < -46) {
        const bend = (-x - 46) / 50,
          phase = a * 4.2 - 1.7 * bend
        y += bend * 7 * Math.sin(phase)
        z += bend * 14 * Math.cos(phase)
      }
      xyz[n] = m[0] * x + m[4] * y + m[8] * z + m[12]
      xyz[n + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
      xyz[n + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
    }
    coords.updateRanges[0] = moving
    coords.needsUpdate = true
  }
}

export function mountRoom(game: Rescue, k: Stage): Board {
  k.angle(0, 0, lens)
  const room = group(k.group)
  room.scale.x = k.stretch * (game.flip ? -1 : 1)
  const low = game.low,
    medium = k.quality === 'med'
  const wood = reuse(
    k,
    'timber',
    () => new T.MeshPhongMaterial({ vertexColors: true, specular: 0x131012, shininess: 10 }),
  )
  const gold = finish(k, 'gold'),
    glass = finish(k, 'jewel')
  const chamber = new T.Mesh(
    shape(
      k,
      'chamber',
      () => enclosure(game.art, low, k.width / k.stretch > 726, game.cfg.hazard === 'tide'),
      [game.art.index, low, k.width / k.stretch > 726, game.cfg.hazard].join('/'),
    ),
    wood,
  )
  chamber.name = 'rescue.treasury'
  room.add(chamber)
  const drift = harbor(k, game, room)
  // The hopper has a short pin. Each downstream sluice covers every
  // column and has its own inextensible handle, even on a wide viewport.
  const rails = [
    new T.InstancedMesh(
      shape(k, 'long-pin', () => pin(low, true)),
      gold,
      2,
    ),
  ]
  if (!game.cfg.tutorial)
    rails.push(
      new T.InstancedMesh(
        shape(k, 'short-pin', () => pin(low)),
        gold,
        1,
      ),
    )
  rails.forEach((bar, i) => {
    bar.name = i ? 'rescue.hopper' : 'rescue.pins'
    bar.frustumCulled = false
    room.add(bar)
  })
  const actor = spawns(k, game, room)
  const f = game.field
  const stoneMaterial = reuse(
    k,
    'stone',
    () => new T.MeshPhongMaterial({ flatShading: true, specular: 0x252936, shininess: 17 }),
  )
  const rocks = new T.InstancedMesh(
    shape(k, 'stone', () => stoneModel(k)),
    stoneMaterial,
    f.n,
  )
  rocks.name = 'rescue.stones'
  rocks.instanceMatrix.setUsage(T.DynamicDrawUsage)
  rocks.frustumCulled = false
  room.add(rocks)
  const colors = game.cfg.hazard === 'tide' ? iceColors : rockColors
  const shade = new T.Color()
  for (let i = 0; i < f.n; i++) rocks.setColorAt(i, shade.set(colors[stoneTint(i, game.cfg.seed)]))
  const layer = (geometry: T.BufferGeometry, m: T.Material, count = COUNT) => {
    const mesh = new T.InstancedMesh(geometry, m, count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    room.add(mesh)
    return mesh
  }
  const layers = [
    ...Array.from({ length: 4 }, (_, i) =>
      layer(
        shape(k, 'jewel' + i, () => jewel(i, low, medium)),
        glass,
      ),
    ),
    layer(
      shape(k, 'crate', () => crate(false, low, medium)),
      wood,
    ),
    layer(
      shape(k, 'armored', () => crate(true, low, medium)),
      wood,
    ),
    layer(
      shape(k, 'booster', () => booster(low)),
      wood,
    ),
    layer(k.geometry('prop_bomb_super', low || medium), wood),
  ]
  layers.forEach((mesh, i) => (mesh.name = 'rescue.tile.' + i))
  const submit = (
    mesh: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    scale: number,
    roll = 0,
    stretch = 1,
  ) => {
    const p = perspective(z),
      s = p * scale
    stampYXZ(mesh, (x - 360) * p, (640 - y) * p, z, s, s * stretch, s, 0, 0, roll)
    mesh.count++
  }
  const draw = () => {
    actor()
    drift()
    for (const bar of rails) bar.count = 0
    for (let i = 0; i < game.cfg.pins; i++) {
      const age = game.pullAge[i]
      if (!(game.pins & (1 << i)) && (age < 0 || age >= 0.23)) continue
      const kick = game.ctx.reduce ? 0 : game.ringKick[i].x
      submit(
        rails[game.longPin(i) ? 0 : 1],
        pinPosition(game, i),
        game.pinHeight(i),
        60,
        1,
        0.024 * kick,
        1 + 0.18 * kick,
      )
    }
    for (const bar of rails) commitInstances(bar)
    for (const mesh of layers) mesh.count = 0
    for (let i = 0; i < COUNT; i++) {
      const code = game.cells[i]
      if (!code) continue
      const x = X(i),
        y = Y(i) + game.fall[i]
      const q = tileScale(game, i)
      const layerId = code === REINFORCED ? 5 : code === WALL ? 4 : pigment(code)
      submit(layers[layerId], x, y, 10, q)
      if (isRocket(code)) {
        submit(layers[6], x, y, 32, q, Math.sin(game.ambient * 6 + i) * 0.065)
      } else if (isBomb(code)) {
        submit(layers[7], x, y + 37, 58, q * 85, -0.19 + Math.sin(game.ambient * 5 + i) * 0.07)
      }
    }
    for (const mesh of layers) commitInstances(mesh)
    rocks.count = f.live
    const matrix = rocks.instanceMatrix.array
    const p = perspective(22),
      r = f.r * p
    // Set the 2D rotations in-place. No per-particle matrices or vectors.
    for (let i = 0; i < f.live; i++) {
      const t = i * 16,
        a = i * 1.761 + (f.x[i] - f.y[i] * 0.33) / f.r
      // Screen Y increases downward, so positive downward velocity is f.y - f.py.
      const fall = Math.max(0, (f.y[i] - f.py[i]) / Math.max(1e-3, f.r))
      const stretch = 1 + 0.35 * Math.min(1.4, fall)
      const rx = r / stretch,
        ry = r * stretch
      const ca = Math.cos(a),
        sa = Math.sin(a)
      matrix[t] = rx * ca
      matrix[t + 1] = ry * sa
      matrix[t + 4] = -rx * sa
      matrix[t + 5] = ry * ca
      matrix[t + 10] = r
      matrix[t + 12] = (f.x[i] - 360) * p
      matrix[t + 13] = (640 - f.y[i]) * p
      matrix[t + 14] = 22 + (i % 5) * 0.31
    }
    commitInstances(rocks, null)
  }
  draw()
  return {
    sync: draw,
    hud: (c, t) => paintHUD(game, c, t),
  }
}
