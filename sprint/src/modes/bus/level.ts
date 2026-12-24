import { rng } from '../../core/config'
import type { Check, Level } from '../../core/types'

export const models = [
  'veh_car_sedan_4seat',
  'veh_car_hatchback_4seat',
  'veh_car_suv_6seat',
  'veh_bus_delivery_12seat',
  'veh_car_police_special',
] as const
export const colors = ['#ff214c', '#167aff', '#ffcb0c', '#00d675', '#a74dff', '#ff6412']
export const sealedColor = '#465273'
export type Rect = { x: number; y: number; w: number; h: number }
export type Tile = Rect & {
  dx: number
  dy: number
  lanes: [number[], number[]]
  stack: number[]
  front: number[]
  back: number[]
}
export type Car = {
  id: number
  tile: number
  depth: number
  type: number
  seats: number
  color: number
  mystery: boolean
  ice: number[]
  blocks: number[]
  priority: number
}
export interface City {
  key: string
  width: number
  height: number
  tiles: Tile[]
  cars: Car[]
  queue: number[]
  colors: number
  order: number[]
}
export function shuffle<T>(a: T[], next: () => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function squareEdges(n: number, add: (x: number, y: number, w: number, h: number) => void, r: () => number) {
  for (let j = 0; j < n - 1; j += 2)
    for (let i = 0; i < n - 1; i += 2) {
      if (r() < 0.5) {
        add(i, j, 1, 2)
        add(i + 1, j, 1, 2)
      } else {
        add(i, j, 2, 1)
        add(i, j + 1, 2, 1)
      }
    }
  for (let i = 0; i < n - 1; i += 2) {
    add(n - 1, i, 1, 2)
    add(i, n - 1, 2, 1)
  }
}

function sample(level: Level) {
  const n = level.index
  const first = level.channel === 'campaign' && n === 1 && level.stage === 6
  if (n === 1 && level.channel !== 'daily')
    return {
      w: 5,
      h: 5,
      count: first ? 10 : 8,
      cats: first ? 50 : 48,
      colors: 3,
      mystery: 0,
      garages: 0,
      ice: 0,
    }
  if (n === 2) return { w: 7, h: 8, count: 32, cats: 240, colors: 5, mystery: 4, garages: 2, ice: 0 }
  // The campaign's third visit follows the 32-car rush. Keep the smaller
  // standalone third practice layout as a recovery level.
  if (n === 3 && level.channel === 'campaign' && level.stage === 17)
    return { w: 9, h: 9, count: 36, cats: 252, colors: 5, mystery: 5, garages: 2, ice: 0 }
  if (n === 3) return { w: 7, h: 7, count: 24, cats: 180, colors: 4, mystery: 0, garages: 0, ice: 0 }
  const factor =
    level.beat === 'climax' ? 1.11 : level.beat === 'spike' ? 1.07 : level.beat === 'breeze' ? 0.92 : 1
  const count = Math.max(21, Math.min(52, Math.round((22 + 0.18 * n) * factor)))
  const w = count < 25 ? 7 : count < 34 ? 8 : 9
  const h = count < 25 ? 7 : count < 31 ? 8 : count < 37 ? 9 : 10
  const cats = 4 * Math.round(Math.min(260, count * (1.64 + 0.22 * level.difficulty) * 4) / 4)
  return {
    w,
    h,
    count,
    cats,
    colors: Math.min(6, 4 + Math.floor(n / 25)),
    mystery: Math.min(7, Math.floor(n * 0.12) + 1),
    garages: n >= 6 ? 2 : 0,
    ice: n >= 15 ? Math.min(4, 1 + Math.floor((n - 15) / 30)) : 0,
  }
}

// Tile the lot in strips, then turn individual 2x2 intersections. The first
// lot has two useful gaps; late lots reuse two garage footprints in depth.
function layout(level: Level, w: number, h: number, count: number, garages: number, r: () => number) {
  const blocks: Rect[] = []
  const add = (x: number, y: number, w: number, h: number) => blocks.push({ x, y, w, h })
  if (w === 5 && count === 8) {
    add(0, 0, 2, 1)
    add(2, 0, 1, 3)
    add(3, 0, 2, 1)
    add(0, 1, 1, 3)
    add(1, 1, 1, 3)
    add(4, 1, 1, 3)
    add(2, 3, 2, 1)
    add(1, 4, 2, 1)
  } else if (w === 5) {
    add(0, 0, 2, 1)
    add(2, 0, 1, 3)
    add(3, 0, 2, 1)
    add(0, 1, 1, 3)
    add(1, 1, 1, 3)
    add(3, 1, 1, 3)
    add(4, 1, 1, 3)
    add(2, 3, 1, 2)
    add(0, 4, 2, 1)
    add(3, 4, 2, 1)
  } else if (w === 7 && h === 7) {
    squareEdges(7, add, r)
    if (count - garages < blocks.length) {
      shuffle(blocks, r)
      blocks.length = count - garages
    }
  } else {
    // The lot is wider than it is tall. Vertical cars generally span
    // three cells and horizontal ones two, so both read as toy vehicles.
    const bands = h === 8 ? [3, 3, 2] : h === 9 ? [3, 3, 3] : [3, 3, 2, 2]
    let y = 0
    for (const band of shuffle(bands, r)) {
      const columns = Array<number>(Math.floor(w / 2)).fill(2)
      if (w % 2) columns.splice(Math.floor((columns.length + 1) * r()), 0, 1)
      if (band === 2 && w % 2 && r() < 0.45) {
        columns.splice(columns.indexOf(1), 1)
        columns[Math.floor(columns.length * r())] = 3
      }
      let x = 0
      for (const width of columns) {
        const horizontal =
          width > 1 &&
          (width === 3 || r() < (band === 3 ? 0.46 : 0.71) || (!garages && band === 3 && x === 0))
        if (horizontal) for (let j = 0; j < band; j++) add(x, y + j, width, 1)
        else for (let i = 0; i < width; i++) add(x + i, y, 1, band)
        x += width
      }
      y += band
    }
    // In chapter two alternate garages need a minimum of one reserve car.
    const target = count - garages
    if (blocks.length > target) {
      shuffle(blocks, r)
      blocks.length = target
    }
  }
  const flipX = r() < 0.5,
    flipY = r() < 0.5
  const tiles: Tile[] = blocks.map((b) => ({
    ...b,
    x: flipX ? w - b.x - b.w : b.x,
    y: flipY ? h - b.y - b.h : b.y,
    dx: b.w > 1 ? 1 : 0,
    dy: b.h > 1 ? 1 : 0,
    lanes: [[], []],
    stack: [],
    front: [],
    back: [],
  }))
  const occupied = Array(w * h).fill(-1)
  tiles.forEach((t, i) => {
    for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) occupied[y * w + x] = i
  })
  for (const [i, t] of tiles.entries()) {
    for (const side of [0, 1] as const) {
      let x = t.x,
        y = t.y
      const sign = side ? 1 : -1
      while (x >= 0 && x < w && y >= 0 && y < h) {
        const id = occupied[y * w + x]
        if (id >= 0 && id !== i && !t.lanes[side].includes(id)) t.lanes[side].push(id)
        x += sign * t.dx
        y += sign * t.dy
      }
    }
    t.front = t.lanes[1]
    t.back = t.lanes[0]
  }
  // +X/+Y is acyclic. Subsequent reversals are committed only after a DFS
  // rules out mutual dependencies, including ones through other rows.
  const mark = new Uint8Array(tiles.length)
  const cycle = (id: number): boolean => {
    if (mark[id] === 1) return true
    if (mark[id] === 2) return false
    mark[id] = 1
    for (const k of tiles[id].front) if (cycle(k)) return true
    mark[id] = 2
    return false
  }
  for (const i of shuffle(
    tiles.map((_, i) => i),
    r,
  )) {
    const t = tiles[i]
    const want = t.back.length < t.front.length ? 0.92 : t.front.length === 0 ? 0.06 : 0.49
    if (r() > want) continue
    t.front = t.lanes[0]
    mark.fill(0)
    if (cycle(i)) {
      t.front = t.lanes[1]
      continue
    }
    t.dx = -t.dx
    t.dy = -t.dy
    t.back = t.lanes[1]
  }
  return tiles
}

function orderCars(cars: Car[]): number[] {
  const indegree = cars.map((c) => c.blocks.length)
  const next: number[][] = cars.map(() => [])
  for (const c of cars) for (const b of c.blocks) next[b].push(c.id)
  const available = cars.filter((c) => !indegree[c.id])
  const order: number[] = []
  while (available.length) {
    let best = 0
    for (let j = 1; j < available.length; j++) if (available[j].priority < available[best].priority) best = j
    const car = available.splice(best, 1)[0]
    order.push(car.id)
    for (const k of next[car.id]) if (--indegree[k] === 0) available.push(cars[k])
  }
  if (order.length !== cars.length) throw Error('Cyclic lot')
  return order
}

const near = (a: Rect, b: Rect) =>
  Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w) + Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h)

function candidate(level: Level, attempt: number): City {
  const { w, h, count, cats, colors, mystery, ice, garages } = sample(level)
  const next = rng((level.seed ^ Math.imul(level.index, 0x72ad2317) ^ Math.imul(attempt, 0x324d3e27)) >>> 0)
  const tiles = layout(level, w, h, count, garages, next)
  const cars: Car[] = []
  function make(tile: number) {
    const t = tiles[tile],
      id = cars.length
    cars.push({
      id,
      tile,
      depth: t.stack.length,
      type: 0,
      seats: 4,
      color: 0,
      mystery: false,
      ice: [],
      blocks: [],
      priority: next() + t.stack.length * 0.6,
    })
    t.stack.push(id)
  }
  tiles.forEach((t, i) => make(i))
  const spawns = shuffle(
    tiles.map((_, i) => i),
    next,
  ).sort((a, b) => tiles[a].front.length - tiles[b].front.length)
  // Tutorial lots always pack without garage doors.
  for (let i = 0; cars.length < count; i++) make(spawns[i % Math.max(2, garages)])
  for (const t of tiles)
    for (const id of t.stack) {
      const c = cars[id]
      c.blocks = t.front.flatMap((k) => tiles[k].stack)
      if (c.depth) c.blocks.push(t.stack[c.depth - 1])
    }
  const order = orderCars(cars)
  const sizeRank = shuffle(cars.slice(), next).sort((a, b) => {
    const aa = tiles[a.tile],
      bb = tiles[b.tile]
    return bb.w + bb.h - aa.w - aa.h
  })
  let extra = cats - 4 * count
  if (extra % 4) {
    sizeRank[sizeRank.length - 1].seats = 6
    extra -= 2
  }
  const large = level.index === 1 ? 0 : Math.min(Math.floor(extra / 12), 1 + Math.floor(count / 12))
  for (let i = 0; extra > 0 && i < cars.length; i++) {
    const step = Math.min(extra, i === 0 && level.index >= 40 ? 20 : i < large ? 12 : i < large * 2 ? 8 : 4)
    sizeRank[i].seats += step
    extra -= step
  }
  for (const c of cars) {
    c.type = c.seats >= 12 ? 3 : c.seats >= 6 ? 2 : next() < 0.11 ? 4 : next() < 0.5 ? 0 : 1
  }
  const wheel = shuffle(
    Array.from({ length: colors }, (_, i) => i),
    next,
  )
  let shown = 0
  for (const [i, id] of order.entries()) {
    if (i % colors === 0) shuffle(wheel, next)
    const c = cars[id]
    c.color = wheel[i % colors]
    // Start with a visible match. Mystery paint peels as soon as a car exits.
    if (i >= Math.min(6, count / 3) && shown < mystery && (next() < 0.32 || count - i <= mystery - shown)) {
      c.mystery = true
      shown++
    }
  }
  let frozen = 0
  for (let i = order.length - 1; i >= 5 && frozen < ice; i--) {
    const c = cars[order[i]],
      t = tiles[c.tile]
    if (c.depth || c.mystery || t.stack.length > 1) continue
    const neighbors = order.slice(0, i).filter((id) => {
      const u = tiles[cars[id].tile]
      return u.stack.length === 1 && near(t, u) === 0
    })
    if (neighbors.length < 2) continue
    c.ice = shuffle(neighbors, next).slice(0, 2)
    for (const prev of c.ice) if (!c.blocks.includes(prev)) c.blocks.push(prev)
    frozen++
  }
  const queue: number[] = []
  let index = 0
  while (index < count) {
    const dense = level.index !== 1 && (index > count * 0.6 || next() < level.difficulty)
    const n = dense ? Math.min(count - index, index > count * 0.72 ? 4 : 2 + Math.floor(next() * 2)) : 1
    const group = order.slice(index, index + n).map((i) => cars[i])
    const remaining = group.map((c) => c.seats)
    while (remaining.some((v) => v > 0)) {
      group.forEach((c, j) => {
        const block = Math.min(remaining[j], n === 1 ? c.seats : 2 + Math.floor(next() * 3))
        for (let k = 0; k < block; k++) queue.push(c.color)
        remaining[j] -= block
      })
    }
    index += n
  }
  const key = [level.index, level.seed, level.channel, level.stage, level.difficulty, level.beat].join('/')
  return { key, tiles, cars, width: w, height: h, queue, colors, order }
}

// Measure physical freedom independently from the passengers. At least
// four different visible cars should be tap-ready through most of the
// opening, before the five-bay queue introduces pressure of its own.
export function clearShare(city: City) {
  const seen = new Uint8Array(city.cars.length)
  const first = Math.floor(city.cars.length * 0.6)
  let open = 0
  for (let step = 0; step < first; step++) {
    let ready = 0
    for (const car of city.cars)
      if (!seen[car.id] && car.blocks.every((i) => seen[i]) && ++ready >= 4) {
        open++
        break
      }
    seen[city.order[step]] = 1
  }
  return open / first
}
export function generate(level: Level): City {
  let city = candidate(level, 0),
    share = clearShare(city)
  for (let attempt = 1; share < 0.75 && attempt < 12; attempt++) {
    const alt = candidate(level, attempt),
      score = clearShare(alt)
    if (score > share) {
      city = alt
      share = score
    }
  }
  return city
}

// Independent bounded search. State holds stack exposure, remaining capacity
// in the five parking spots and the first still waiting passenger. The beam
// keeps one geometry-only topological path even when a greedy detour scores
// better. The rank of a hidden car never depends on its unrevealed color.
type Node = { moved: Uint8Array; parked: number[]; q: number; score: number; witness: boolean }
export function solve(city: City) {
  const { cars, queue } = city
  const n = cars.length
  let states: Node[] = [{ moved: new Uint8Array(n), parked: [], q: 0, score: 0, witness: true }]
  for (let depth = 0; depth < n; depth++) {
    const next: Node[] = []
    for (const s of states) {
      if (s.parked.length >= 5) continue
      const candidates = cars.filter((c) => !s.moved[c.id] && c.blocks.every((i) => s.moved[i]))
      const head = queue[s.q]
      let first: Car | undefined, greedy: Car | undefined
      for (const candidate of candidates) {
        if (!first || candidate.priority < first.priority) first = candidate
        if (
          !candidate.mystery &&
          candidate.color === head &&
          (!greedy || candidate.priority < greedy.priority)
        )
          greedy = candidate
      }
      if (!first) continue
      for (const car of greedy && greedy !== first ? [first, greedy] : [first]) {
        const moved = s.moved.slice()
        moved[car.id] = 1
        const parked = s.parked.concat(car.color * 32 + car.seats)
        let q = s.q
        while (q < queue.length) {
          const pick = parked.findIndex((rem) => rem >> 5 === queue[q])
          if (pick === -1) break
          if ((--parked[pick] & 31) === 0) parked.splice(pick, 1)
          q++
        }
        next.push({ q, parked, moved, score: q - parked.length * 8, witness: s.witness && car === first })
      }
    }
    if (!next.length) return false
    next.sort((a, b) => Number(b.witness) - Number(a.witness) || b.score - a.score)
    states = next.slice(0, 4)
  }
  return states.some((s) => s.q === queue.length && s.parked.length === 0)
}

export function verify(level: Level): Check {
  const city = generate(level)
  const valid = solve(city),
    free = clearShare(city) >= 0.75
  return {
    ok: valid && free,
    steps: city.cars.length,
    size: city.cars.length,
    reason: !valid ? 'No legal dispatch path' : !free ? 'Opening is too congested' : undefined,
  }
}
