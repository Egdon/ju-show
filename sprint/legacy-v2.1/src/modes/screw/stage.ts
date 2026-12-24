import * as T from 'three'
import type { Board, Stage } from '../../core/types'
import { bellKeeper } from './panda'
import { market } from '../../world/market'
import { paths, plateArt, type Shape } from './art'
import type { Game } from './index'
import { candy, clamp, exposed } from './level'
import { eye, flightPose, headRotation, platePose } from './motion'
import { hud } from './hud'

function extrusion(kind: Shape, low: boolean) {
  const path =
    low && (kind === 'seal' || kind === 'deck' || kind === 'shade')
      ? paths[kind].filter((_, i) => i % 4 !== 3)
      : paths[kind]
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const n = path.length
  const flat =
    kind === 'trim' || kind === 'seal' || kind === 'shade' || (low && kind !== 'pane' && kind !== 'glass')
  const levels = flat
    ? [
        [0, 0.98, 0.53],
        [0.75, 1, 0.81],
        [1, 0.955, 1],
      ]
    : [
        [0, 0.966, 0.48],
        [0.16, 1, 0.66],
        [0.73, 1, 0.85],
        [0.94, 0.987, 1.34],
        [1, 0.954, 1.03],
      ]
  for (let j = 0; j < levels.length; j++) {
    const [z, scale, light] = levels[j]
    for (let i = 0; i < n; i++) {
      const [x, y] = path[i]
      pos.push(x * 0.5 * scale, y * 0.5 * scale, z)
      const v = light * (1 + y * 0.097)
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
    if (kind !== 'deck' && kind !== 'shade') indices.push(0, i + 1, i)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function mount(game: Game, k: Stage): Board {
  const { g, m } = game,
    low = k.quality === 'low'
  k.scene.background = new T.Color('#10183b')
  k.angle(0, 0, eye)
  const room = new T.Group()
  const o = k.point(360, 640, 0)
  room.position.copy(o)
  room.scale.set(k.point(460, 640, 0).distanceTo(o) / 100, k.point(360, 540, 0).distanceTo(o) / 100, 1)
  k.group.add(room)
  const sky = market(k, 'screw', game.ctx.level)
  const paint = new T.MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    shininess: 76,
    specular: 0x776859,
    emissive: 0x0a0408,
  })
  const acrylic = k.mat('#ffffff', 'acrylic')
  const glass = acrylic.clone()
  glass.onBeforeCompile = acrylic.onBeforeCompile
  glass.customProgramCacheKey = acrylic.customProgramCacheKey
  glass.vertexColors = true
  glass.transparent = true
  glass.opacity = 0.81
  glass.depthWrite = false
  glass.side = T.FrontSide
  const shade = new T.MeshBasicMaterial({
    color: '#0b1235',
    transparent: true,
    opacity: 0.29,
    depthWrite: false,
  })
  const detail = g.plates.map((p) => plateArt(g, p, low))
  const pools = new Map<string, T.InstancedMesh>()
  const counts = new Map<string, number>()
  for (const shapes of detail) for (const d of shapes) counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1)
  counts.set('deck', 6)
  counts.set('shade', 7 + g.plates.length)
  const add = (key: string, geo: T.BufferGeometry, mat: T.Material, count: number) => {
    const inst = new T.InstancedMesh(geo, mat, count)
    inst.frustumCulled = false
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    room.add(inst)
    pools.set(key, inst)
    return inst
  }
  for (const [type, n] of counts) {
    const mesh = add(
      type,
      extrusion(type as Shape, low),
      type === 'glass' ? glass : type === 'shade' ? shade : paint,
      n,
    )
    if (type === 'shade') mesh.renderOrder = -1
    if (type === 'glass') mesh.renderOrder = 1
  }
  const bolt = k.geometry('prop_screw_bolt'),
    nut = k.geometry('prop_screw_nut')
  const hidden = new T.MeshPhongMaterial({ color: '#9da0c4', shininess: 80 })
  add(
    'nut',
    nut,
    new T.MeshPhongMaterial({ color: '#ffc35c', shininess: 100, specular: 0xffffff }),
    g.pins.length,
  )
  add('hidden', bolt, hidden, g.pins.length)
  if (low) {
    // Instance colour avoids a separate material per visible screw colour.
    add(
      'bolt',
      bolt,
      new T.MeshPhongMaterial({ color: 0xffffff, shininess: 90, specular: 0x827365 }),
      g.pins.length,
    )
  } else for (const i of new Set(g.queue)) add('bolt' + i, bolt, k.mat(candy[i], 'gloss'), g.pins.length)
  const dummy = new T.Object3D(),
    base = new T.Matrix4(),
    temp = new T.Matrix4()
  const col = new T.Color(),
    scl = new T.Vector3(),
    q = new T.Quaternion(),
    v = new T.Vector3()
  const deckQ = new T.Quaternion()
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
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    if (rot) dummy.quaternion.copy(rot)
    else dummy.rotation.set(0, 0, a)
    dummy.updateMatrix()
    temp.multiplyMatrices(base, dummy.matrix)
    obj.setMatrixAt(obj.count, temp)
    if (color) obj.setColorAt(obj.count, col.set(color))
    obj.count++
  }
  let cat: ReturnType<Stage['cat']> | undefined
  let friend: ReturnType<typeof bellKeeper> | undefined
  const friendSocket = new T.Group()
  room.add(friendSocket)
  return {
    sync(time) {
      sky.update(time, game.progress, game.ctx.reduce, 0, Math.sin(m.yaw))
      for (const obj of pools.values()) obj.count = 0
      const ground = Math.max(0.001, clamp((m.pitch + 0.08) * 9, 0, 1))
      deckQ.setFromAxisAngle(new T.Vector3(1, 0, 0), m.pitch - Math.PI / 2)
      const foot = m.world(v.set(0, g.floor - 10, 0))
      base.compose(foot, deckQ, scl.setScalar(m.scale * ground))
      put('deck', 0, 0, -41, 584, 584, 23, '#143766')
      put('deck', 0, 0, -24, 590, 590, 12, '#57d3ed')
      put('deck', 0, 0, -17, 599, 599, 15, '#1660a3')
      put('deck', 0, 0, -8, 576, 576, 11, '#6499d3')
      put('deck', 0, 0, 2, 558, 558, 4, '#4269b1')
      put('deck', 0, 0, 6, 521, 521, 2, '#375ea6')
      for (let i = 0; i < 4; i++) {
        const factor = 0.48 + 0.52 * (1 - game.progress)
        put('shade', 0, 0, 9 + i * 0.2, (505 - i * 38) * factor, (491 - i * 38) * factor, 1)
      }
      for (const d of m.drops) {
        const s = 0.82 - clamp((d.pos.y - d.floor) / 540, 0, 1) * 0.58
        put('shade', d.pos.x, 0, 10, Math.max(0.1, (1 - d.t) * 234 * s), 132 * s, 1)
      }

      for (const p of g.plates) {
        const detached = !game.state.remain[p.id]
        if (detached && !m.drops.some((d) => d.id === p.id)) continue
        if (
          low &&
          p.layer > 0 &&
          !detached &&
          p.pins.every((i) => g.pins[i].blockers.some((k) => game.state.remain[k] && g.plates[k].layer > 0))
        )
          continue
        const pose = platePose(m, p.id)
        base.compose(pose.pos, pose.q, scl.setScalar(pose.s))
        const flash = m.flash === p.id && m.flashTime > 0
        for (const d of detail[p.id]) {
          put(d.kind, d.x, d.y, d.z, d.w, d.h, d.d, flash ? '#ff415a' : d.color, d.a)
        }
        if (detached) continue
        for (const i of p.pins) {
          const pin = g.pins[i],
            r = pin.radius
          const free = exposed(g, game.state, i)
          if (game.state.gone[i]) continue
          const bounce = m.reveal[p.id]
          const rise = free && bounce > 0 ? Math.sin((bounce / 0.31) * Math.PI) * 9 : 0
          // The GLB head is at local y=0, not at the tip of the shank.
          q.setFromAxisAngle(v.set(0, 0, 1), i * 1.71).multiply(headRotation)
          if (free) put('nut', pin.x, pin.y, 15, r * 1.085, r * 1.085, r * 1.085, undefined, 0, q)
          const size = r * 2.6
          put(
            free ? (low ? 'bolt' : 'bolt' + pin.color) : 'hidden',
            pin.x,
            pin.y,
            r + 9 + rise,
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
        if (f.time < 0 || f.time >= 0.178 || f.from !== -1) continue
        const pose = flightPose(f)
        const size = pose.size * 2.6
        q.copy(pose.q)
          .multiply(new T.Quaternion().setFromAxisAngle(v.set(0, 0, 1), f.pin * 1.71 + f.time * 43))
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
      for (const obj of pools.values()) {
        obj.visible = obj.count > 0
        obj.instanceMatrix.needsUpdate = true
        if (obj.instanceColor) obj.instanceColor.needsUpdate = true
      }
      const open = game.state.remain.includes(0)
      friendSocket.visible = open
      if (open) {
        if (!friend) {
          friend = bellKeeper(k, paint)
          friendSocket.add(friend.root)
        }
        const recent = m.drops[m.drops.length - 1]
        const action =
          game.progress === 1
            ? 'Jump'
            : game.state.buffer.filter((v) => v < 0).length <= 1
              ? 'No'
              : recent && recent.t < 0.68
                ? 'Wave'
                : 'Idle'
        const reveal = game.progress === 1 ? clamp((recent?.t ?? 1) * 2.6, 0, 1) : 0
        friend.pose(time, action, game.ctx.reduce, reveal)
        const height = g.tutorial ? 219 : 145
        friendSocket.position.copy(m.world(v.set(0, g.tutorial ? g.floor + 5 : -height * 0.67, 0)))
        friendSocket.position.lerp(v.set(150, foot.y, foot.z + 11), reveal)
        friendSocket.rotation.set(m.pitch * 0.44 * (1 - reveal), -0.14, 0)
        friendSocket.scale.setScalar(height * m.scale * (1 + 0.23 * reveal))
      }
      if (game.progress === 1 && !low) {
        if (!cat) {
          cat = k.cat()
          room.add(cat.root)
          cat.face('throne_rain')
        }
        const t = m.drops[m.drops.length - 1]?.t ?? 1
        const jump = clamp(t * 2.4, 0, 1)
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
      for (const obj of pools.values()) obj.dispose()
    },
  }
}
