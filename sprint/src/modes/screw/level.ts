import { Euler, Quaternion, Vector3 } from 'three'
import { rng } from '../../core/config'
import type { Level } from '../../core/types'

export const candy = ['#ff254b', '#12b7ff', '#ffd221', '#08e596', '#ac52ff', '#ff8019', '#ff66c4']
export const blueprints = [
  'cat_cottage',
  'cat_castle',
  'fish_can',
  'gold_chariot',
  'peacock_throne',
  'lucky_cat',
  'crown_tower',
  'sushi_boat',
] as const
export type Blueprint = (typeof blueprints)[number]

export interface Face {
  face: number
  at: Vector3
  q: Quaternion
  normal: Vector3
  u: Vector3
  v: Vector3
  yaw: number
  tilt: number
  w: number
  h: number
}
export interface Plate extends Face {
  id: number
  layer: number
  strip: number
  parts: number
  pins: number[]
}
export interface Screw {
  id: number
  plate: number
  x: number
  y: number
  at: Vector3
  radius: number
  color: number
  blockers: number[]
}
export interface Plan {
  name: Blueprint
  plates: Plate[]
  pins: Screw[]
  queue: number[]
  slots: number
  route: number[]
  floor: number
  width: number
  depth: number
  rise: number
  height: number
  top: number
  scale: number
  seed: number
  tutorial: boolean
}

// Width, depth, eave height, pitched rise and tile overhang in board units.
const profiles = [
  [332, 306, 264, 176, 29],
  [342, 298, 328, 70, 18],
  [374, 374, 332, 0, 0],
  [388, 250, 230, 116, 35],
  [322, 256, 322, 104, 9],
  [342, 298, 345, 35, 8],
  [269, 263, 370, 91, 50],
  [412, 227, 196, 160, 18],
]
export const halfPi = Math.PI / 2
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))
export function local(f: Face, x: number, y: number, z: number) {
  return new Vector3(x, y, z).applyQuaternion(f.q).add(f.at)
}
function face(face: number, w: number, h: number, at: Vector3, yaw: number, tilt = 0): Face {
  const q = new Quaternion().setFromEuler(new Euler(-tilt, yaw, 0, 'YXZ'))
  const u = new Vector3(1, 0, 0).applyQuaternion(q),
    v = new Vector3(0, 1, 0).applyQuaternion(q)
  return { face, w, h, at, yaw, tilt, q, u, v, normal: new Vector3(0, 0, 1).applyQuaternion(q) }
}

// A ray from a head along its extraction axis gives a permanent constraint.
// The same rectangles are queried from the camera for temporary view occlusion.
export function intersects(p: Plate, start: Vector3, dir: Vector3, margin = 0) {
  const cos = p.normal.dot(dir)
  if (cos < 0.0001) return false
  const dx = p.at.x - start.x,
    dy = p.at.y - start.y,
    dz = p.at.z - start.z
  const t = (dx * p.normal.x + dy * p.normal.y + dz * p.normal.z + 9) / cos
  if (t < 0.01) return false
  const x = t * dir.x - dx,
    y = t * dir.y - dy,
    z = t * dir.z - dz
  return (
    Math.abs(x * p.u.x + y * p.u.y + z * p.u.z) <= p.w / 2 + margin &&
    Math.abs(x * p.v.x + y * p.v.y + z * p.v.z) <= p.h / 2 + margin
  )
}

function geometry(level: Level) {
  const random = rng(level.seed ^ 0xfe30)
  const n = level.index,
    shape = (n - 1) % blueprints.length
  const [w, d, h, rise, overhang] = profiles[shape]
  const width = w + (n > 8 ? Math.round(random() * 36 - 18) : 0)
  const depth = d + (n > 8 ? Math.round(random() * 26 - 13) : 0)
  const height = h + (n > 8 ? Math.round(random() * 28 - 14) : 0)
  const floor = -(height + rise) / 2,
    top = floor + height
  const name = blueprints[shape]
  const scale = Math.min(
    1.04,
    462 / (height + rise),
    (444 / Math.hypot(width / 2 + overhang, depth / 2 + overhang)) * 0.67,
  )
  const faces: Face[] = []
  if (name === 'fish_can') {
    const radius = width / 2
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      faces.push(
        face(
          i,
          2 * radius * Math.tan(Math.PI / 8),
          height,
          new Vector3(radius * Math.sin(a), floor + height / 2, radius * Math.cos(a)),
          a,
        ),
      )
    }
    faces.push(face(8, width * 0.94, width * 0.94, new Vector3(0, top + 9, 0), 0, halfPi))
  } else {
    for (let i = 0; i < 4; i++) {
      const a = i * halfPi,
        r = (i % 2 ? width : depth) / 2
      faces.push(
        face(
          i,
          (i % 2 ? depth : width) - 3,
          height,
          new Vector3(Math.sin(a) * r, floor + height / 2, Math.cos(a) * r),
          a,
        ),
      )
    }
    const run = width / 2 + overhang
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? 1 : -1
      faces.push(
        face(
          i + 4,
          depth + overhang * 2,
          Math.hypot(rise, run) + 2,
          new Vector3(sign * run * 0.5, top + rise * 0.5 + 8, 0),
          sign * halfPi,
          Math.atan2(run, rise),
        ),
      )
    }
  }

  const weight = [0.85, 1, 1.05, 1.22, 0.78][(n - 1) % 5]
  const total =
    n === 1
      ? 6
      : n === 2
        ? 18
        : n === 3
          ? level.channel === 'campaign' && level.stage === 8
            ? 19
            : 14
          : clamp(Math.round(Math.min(36, 12 + Math.floor(0.14 * n)) * weight), 10, 36)
  const plates: Plate[] = [],
    pins: Screw[] = []
  // Each extra strip belongs to a real face.  Balance the six or nine faces
  // before splitting them.  Thin triangular roofs are never split crosswise.
  const offset = Math.floor(random() * faces.length)
  for (const f of faces) {
    const count =
      Math.floor(total / faces.length) + Number((f.face + offset) % faces.length < total % faces.length)
    const layers = Math.min(count, 3)
    for (let layer = 0; layer < layers; layer++) {
      const parts = 1 + Number(count - layers > layer)
      const lid = name === 'fish_can' && f.face === 8,
        roof = name !== 'fish_can' && f.face >= 4
      const inset = layer * (name === 'fish_can' ? 39 : 43)
      const fw = Math.max(106, f.w - (lid ? inset * 2 : name === 'fish_can' ? inset * 0.65 : inset * 1.82))
      const fh = Math.max(112, f.h - (lid ? inset * 2 : roof ? inset * 0.76 : inset * 1.1))
      for (let strip = 0; strip < parts; strip++) {
        const w = fw,
          h = fh / parts - 2
        const shift = roof ? (f.h - fh) * 0.5 - inset / Math.tan(f.tilt) : 0
        const at = local(f, 0, (0.5 - (strip + 0.5) / parts) * fh + shift, -inset)
        const plate: Plate = { ...f, w, h, at, id: plates.length, layer, parts, strip, pins: [] }
        plates.push(plate)
        const tall = w < h * 0.72
        const r = Math.min(n === 1 ? 31 : 26, w * 0.135, h * 0.185, tall ? w * 0.165 : w * 0.14)
        const radius = clamp(r, 15, 32)
        const spread = tall ? h * 0.33 : w * 0.335
        const flip = strip % 2 === 0 ? 1 : -1
        for (let j = 0; j < 3; j++) {
          const k = j - 1
          let x = tall ? (k === 0 ? 1 : -1) * w * 0.17 : k * spread
          let y = tall ? k * spread : (k === 0 ? -1 : 1) * h * (parts === 1 ? 0.245 : 0.105) * flip
          if (!roof && !tall && layer === 0 && parts === 1 && f.face < 4) {
            x = k * w * 0.335
            y = k === 0 ? -h * 0.33 : h * 0.265
            if (name === 'lucky_cat' && f.face === 0) y = k === 0 ? -h * 0.32 : h * 0.33
          }
          // Tall strips already distribute their fasteners along Y. The wide
          // roof chevron would collapse both outside heads onto one point.
          if (roof && !tall && parts === 1) y = (k === 0 ? 0.225 : -0.2) * h
          if (roof && !tall && name === 'cat_castle' && layer === 0 && parts === 1) {
            x = k * w * 0.291
            y = (k === 0 ? -0.186 : 0.177) * h
          }
          if (lid) {
            x = k * w * 0.295
            y = (k === 0 ? -0.25 : 0.135) * h
          }
          x = clamp(x, -w / 2 + radius + 6, w / 2 - radius - 6)
          y = clamp(y, -h / 2 + radius + 6, h / 2 - radius - 6)
          const pin: Screw = {
            id: pins.length,
            x,
            y,
            plate: plate.id,
            at: local(plate, x, y, radius + 9),
            radius,
            color: 0,
            blockers: [],
          }
          plate.pins.push(pin.id)
          pins.push(pin)
        }
      }
    }
  }
  for (const pin of pins) {
    const p = plates[pin.plate]
    pin.blockers = plates
      .filter((other) => other.layer < p.layer && intersects(other, pin.at, p.normal, pin.radius * 0.45))
      .map((other) => other.id)
  }
  const slots =
    n <= 15 ? 3 : level.beat === 'carnival' || n % 5 === 0 ? 4 : level.beat === 'spike' || n % 5 === 4 ? 2 : 3
  return {
    name,
    plates,
    pins,
    slots,
    scale,
    floor,
    height,
    width,
    depth,
    rise,
    top,
    seed: level.seed,
    tutorial: n === 1,
  }
}

// Color a genuine topological peel.  Reordering within the next two boxes
// creates holes in the current order.  Never reserve the fifth buffer socket.
export function generate(level: Level): Plan {
  const g = geometry(level),
    { plates, pins, slots, name } = g
  const random = rng(level.seed ^ 0x65324)
  const colors = level.index === 2 ? 5 : Math.min(7, 4 + Math.floor(level.index / 18))
  const queue: number[] = g.tutorial ? [0, 1, 2, 3, 0, 1] : []
  const palette = Array.from({ length: colors }, (_, i) => i)
  for (let i = queue.length; i < pins.length / 3; i++) {
    const options = palette.filter((c) => !queue.slice(-Math.min(colors - 1, slots)).includes(c))
    queue.push(options[Math.floor(random() * options.length)])
  }
  const order = name === 'fish_can' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [0, 4, 1, 2, 5, 3]
  const route = [...plates]
    .sort((a, b) => a.layer - b.layer || order.indexOf(a.face) - order.indexOf(b.face) || a.strip - b.strip)
    .flatMap((p) => p.pins)
  const plan = { ...g, queue, route }
  if (g.tutorial) {
    // Green is the first replacement box. Two green pins flank the front
    // door. The other one is on the back. Finishing the red roof pair
    // after the door pulls both stored pins through the normal tray rules.
    const colorsByFace = [
      [3, 0, 3],
      [1, 2, 1],
      [3, 2, 2],
      [1, 1, 1],
      [0, 1, 0],
      [0, 0, 0],
    ]
    for (const plate of plates)
      plate.pins.forEach((id, j) => {
        pins[id].color = colorsByFace[plate.face][j]
      })
    return plan
  }
  // Two paired locks around the final courtyard. The six heads beneath
  // them carry exactly two of each active color. Completing either plate
  // opens a path to the next box. Splitting four removals evenly is risky.
  if (level.index === 2) {
    const palette = [0, 1, 2, 3, 4]
    for (let i = 4; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[palette[i], palette[j]] = [palette[j], palette[i]]
    }
    const [a, b, c, d, e] = palette
    for (let i = 0; i < 16; i++) queue[i] = palette[i % 3]
    queue[16] = d
    queue[17] = e
    const faces = random() < 0.5 ? [5, 3] : [2, 1]
    const locks = faces.map((f) => plates.filter((p) => p.face === f && p.layer > 0))
    const first = route.filter(
      (i) => !faces.includes(plates[pins[i].plate].face) || !plates[pins[i].plate].layer,
    )
    const early = queue.slice(0, 16).flatMap((x) => [x, x, x])
    for (const v of [a, b, c, a, b, c]) early.splice(early.lastIndexOf(v), 1)
    for (let i = 0; i < first.length; i++) {
      const j = Math.min(first.length - 1, i + Math.floor(random() * 6))
      ;[early[i], early[j]] = [early[j], early[i]]
      pins[first[i]].color = early[i]
    }
    const [[l, li], [r, ri]] = locks
    for (const [j, p] of [l, r, li, ri].entries()) {
      const prefix = [
        [d, e, d],
        [e, d, e],
        [a, a, b],
        [c, c, b],
      ][j]
      p.pins.forEach((id, i) => (pins[id].color = prefix[i]))
    }
    plan.route = [
      ...first,
      l.pins[0],
      r.pins[0],
      ...l.pins.slice(1),
      ...li.pins,
      ...r.pins.slice(1),
      ...ri.pins,
    ]
    return plan
  }
  if (colors >= slots + 2 && slots <= 3 && (slots === 2 || level.index % 7 === 0 || level.index % 5 === 3)) {
    const paired = pairedLocks(plan, colors, random)
    if (paired) return paired
  }
  const state = initial(plan)
  const supply = queue.map(() => 3)
  for (let i = 0; i < route.length; i++) {
    const s = pins[route[i]],
      first = state.boxes.filter((b) => b.serial >= 0).sort((a, b) => a.serial - b.serial)
    const late = i >= route.length * 0.67
    const ahead = state.next + Math.floor(random() * (late ? 3 : 2))
    let box = first[0].serial
    if (
      state.buffer.filter((b) => b >= 0).length < (late ? 4 : 2) &&
      i >= 5 &&
      random() < (late ? 0.65 : 0.29) &&
      ahead < queue.length &&
      supply[ahead] > 0 &&
      !first.some((b) => queue[b.serial] === queue[ahead])
    ) {
      box = ahead
    } else if (first.length > 1 && i % 3 !== 2 && random() < 0.48) {
      const alt = first[Math.floor(random() * first.length)]
      if (supply[alt.serial] > 0) box = alt.serial
    }
    // A duplicate color can have been consumed by an earlier active box.
    // Use counts by color as the accounting unit, independent of box order.
    if (supply[box] === 0) box = supply.findIndex((n, j) => n > 0 && queue[j] === queue[first[0].serial])
    s.color = queue[box]
    supply[box]--
    remove(plan, state, s.id)
  }
  return plan
}

// In later pressure stages, identify two independent terminal walls from
// the actual blocker graph. Never move a wall after one of its dependents.
function pairedLocks(g: Plan, colors: number, random: () => number) {
  const { plates, pins, slots } = g
  const possibilities: { lid: Plate; inner: Plate }[] = []
  for (const lid of plates) {
    const children = plates.filter((p) => p.pins.some((id) => pins[id].blockers.includes(lid.id)))
    if (children.length !== 1) continue
    const inner = children[0]
    if (!inner.pins.every((i) => pins[i].blockers.includes(lid.id))) continue
    if (pins.some((p) => p.blockers.includes(inner.id))) continue
    possibilities.push({ lid, inner })
  }
  if (possibilities.length < 2) return
  const left = possibilities.splice(Math.floor(random() * possibilities.length), 1)[0]
  const right = possibilities[Math.floor(random() * possibilities.length)]
  const { lid: l, inner: li } = left,
    { lid: r, inner: ri } = right
  const first = g.route.filter((id) => ![l, r, li, ri].includes(plates[pins[id].plate]))
  const pool = Array.from({ length: colors }, (_, i) => i)
  const pick = () => pool.splice(Math.floor(random() * pool.length), 1)[0]
  const d = pick(),
    e = pick()
  const prefix: number[] = []
  for (let i = 0; i < g.queue.length - slots - 2; i++) {
    const opts = pool.filter((c) => !prefix.slice(1 - slots).includes(c))
    prefix.push(opts[Math.floor(random() * opts.length)])
  }
  const a = pick(),
    b = pick(),
    c = slots === 3 ? pick() : a
  const last = slots === 3 ? [a, b, c] : [a, b]
  const early = prefix.flatMap((v) => [v, v, v])
  for (let i = 0; i + 5 < early.length; i += 6) {
    for (let j = 5; j > 0; j--) {
      const k = i + Math.floor(random() * (j + 1))
      ;[early[i + j], early[k]] = [early[k], early[i + j]]
    }
  }
  if (slots === 3) early.push(...last)
  first.forEach((id, i) => (pins[id].color = early[i]))
  const groups = [
    [d, e, d],
    [e, d, e],
    slots === 3 ? [a, a, b] : [a, a, a],
    slots === 3 ? [c, c, b] : [b, b, b],
  ]
  for (const [j, p] of [l, r, li, ri].entries()) p.pins.forEach((id, i) => (pins[id].color = groups[j][i]))
  const route = [
    ...first,
    l.pins[0],
    r.pins[0],
    ...l.pins.slice(1),
    ...li.pins,
    ...r.pins.slice(1),
    ...ri.pins,
  ]
  return { ...g, queue: [...prefix, ...last, d, e], route }
}

export interface Box {
  serial: number
  count: number
}
export interface State {
  gone: boolean[]
  remain: number[]
  boxes: Box[]
  next: number
  removed: number
  buffer: number[]
  reserve: number[]
  closed: number
}
export interface Transit {
  pin: number
  from: number // -1 model, -2 rescued bank, others buffer
  box: number // -1 buffer, -2 rescued bank
  serial: number
  hole: number
  full: boolean
}
export function initial(g: Plan): State {
  return {
    gone: g.pins.map(() => false),
    remain: g.plates.map((p) => p.pins.length),
    boxes: Array.from({ length: g.slots }, (_, serial) => ({ serial, count: 0 })),
    next: g.slots,
    removed: 0,
    buffer: Array<number>(5).fill(-1),
    reserve: [],
    closed: 0,
  }
}
export function exposed(g: Plan, s: State, id: number) {
  return !s.gone[id] && g.pins[id].blockers.every((i) => !s.remain[i])
}
export function boxFor(g: Plan, s: State, color: number) {
  let best = -1
  for (let i = 0; i < s.boxes.length; i++) {
    const b = s.boxes[i]
    if (g.queue[b.serial] === color && (best < 0 || b.count > s.boxes[best].count)) best = i
  }
  return best
}
export const full = (s: State) => s.buffer.every((x) => x >= 0)

// All destinations, including downstream chain pulls, are committed before
// returning to the caller.  Flights read an immutable receipt, never own slots.
export function remove(g: Plan, s: State, id: number, emit?: (t: Transit) => void, bank = false) {
  const pin = g.pins[id]
  if (!pin || s.gone[id] || full(s)) return false
  s.gone[id] = true
  s.removed++
  s.remain[pin.plate]--
  let from = -1
  const matches = (i: number) => i >= 0 && boxFor(g, s, g.pins[i].color) >= 0
  for (;;) {
    const box = boxFor(g, s, g.pins[id].color)
    if (box < 0) {
      const hole = bank ? -1 : s.buffer.indexOf(-1)
      if (bank) s.reserve.push(id)
      else s.buffer[hole] = id
      emit?.({ pin: id, from, box: bank ? -2 : -1, serial: -1, hole, full: false })
      break
    }
    const b = s.boxes[box],
      serial = b.serial,
      hole = b.count++
    const filled = b.count === 3
    emit?.({ pin: id, from, box, serial, hole, full: filled })
    if (filled) {
      s.closed++
      b.serial = s.next < g.queue.length ? s.next++ : -1
      b.count = 0
    } else if (from === -1) break
    // Matching the new box can immediately close it again. Always resolve
    // visible pockets before rescued overflow, using the new serial numbers.
    const slot = s.buffer.findIndex(matches)
    if (slot >= 0) {
      id = s.buffer[slot]
      s.buffer[slot] = -1
      from = slot
    } else {
      const i = s.reserve.findIndex(matches)
      if (i < 0) break
      id = s.reserve.splice(i, 1)[0]
      from = -2
    }
  }
  return true
}
