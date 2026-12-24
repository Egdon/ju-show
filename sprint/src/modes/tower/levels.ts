import type { Level, Point, Check } from '../../core/types'
import { rng } from '../../core/config'

export type Kind = 'start' | 'rat' | 'armor' | 'cache' | 'relic' | 'mist' | 'boss'
export type Room = Point & {
  id: number
  floor: number
  lane: number
  type: Kind
  value: number
  neighbors: number
  z: number
  width: number
  size: number
}
export interface MapSpec {
  rooms: Room[]
  boss: number
  initial: number
  gates: [number, number, number]
  towers: number
  levels: number
  theme: number
}

export const bit = (id: number) => 1 << id
export const foe = (r: Room) => r.type === 'rat' || r.type === 'armor' || r.type === 'boss'
export const canEat = (p: number, r: Room) => !foe(r) || p >= r.value
export const reachable = (r: Room, mask: number) => !(mask & bit(r.id)) && Boolean(mask & r.neighbors)
// All operations stay integral. The ceiling leaves room for late-game
// multipliers without allowing runaway boosts to leave safe-number space.
export const powerCap = 999_999_999

// Never round two adjacent strengths to the same label: equality decides
// whether a jump wins. Omit only zeroes at the end of the decimal part.
export function powerText(value: number) {
  if (value < 1000) return String(value)
  const millions = value >= 1_000_000
  const unit = millions ? 1_000_000 : 1000
  const whole = Math.floor(value / unit)
  const part = String(value % unit)
    .padStart(millions ? 6 : 3, '0')
    .replace(/0+$/, '')
  return whole + (part ? '.' + part : '') + (millions ? 'M' : 'K')
}
export function eat(p: number, r: Room) {
  if (r.type === 'mist') return Math.max(1, Math.floor(p / r.value))
  return Math.min(powerCap, r.type === 'relic' ? p * r.value : p + r.value)
}
export function rank(spec: MapSpec, p: number) {
  return Number(p >= spec.gates[0]) + Number(p >= spec.gates[1]) + Number(p >= spec.gates[2])
}

function room(id: number, lane: number, floor: number): Room {
  return { id, lane, floor, type: 'rat', value: 1, neighbors: 0, x: 0, y: 0, z: 0, width: 0, size: 0 }
}
function link(rr: Room[], a: number, b: number) {
  rr[a].neighbors |= bit(b)
  rr[b].neighbors |= bit(a)
}

// The tutorial follows one staircase. A vertical shortcut becomes visible
// after the first encounter: take the relic before challenging the armor.
function tutorial(): MapSpec {
  const rooms: Room[] = []
  const types: Kind[] = ['start', 'rat', 'relic', 'armor', 'boss']
  const points = [
    [181, 958, 215, 298, 156],
    [512, 829, 116, 267, 133],
    [197, 665, 38, 266, 126],
    [516, 527, -66, 283, 135],
    [270, 354, -174, 338, 188],
  ]
  for (let i = 0; i < 5; i++) {
    const [x, y, z, width, size] = points[i]
    rooms.push({ ...room(i, 0, i), type: types[i], value: [0, 3, 2, 14, 25][i], x, y, z, width, size })
    if (i > 0) link(rooms, i - 1, i)
  }
  link(rooms, 1, 3)
  return { rooms, boss: 4, initial: 5, gates: [8, 16, 30], towers: 1, levels: 5, theme: 0 }
}

function arrange(rooms: Room[], cols: number, mirrored: boolean) {
  const rows = Math.ceil(rooms.length / cols)
  const top = Math.max(258, Math.min(317, 160 + (528 / (rows - 1)) * 1.29))
  const pitch = (990 - top) / (rows - 1)
  const size = Math.min(cols === 2 ? 121 : 112, pitch * 0.72)
  const width = cols === 2 ? 256 : 190
  for (const r of rooms) {
    const left = r.floor % 2 === 0 ? -1 : 1
    const far = mirrored ? cols - 1 - r.lane : r.lane
    const offset = far - (cols - 1) * 0.5
    const center = 360 + offset * (cols === 2 ? 310 : 216)
    const upstairs = r.type === 'boss'
    r.x = center + left * (cols === 2 ? 28 : 12)
    r.y = 990 - pitch * r.floor + offset * 13
    r.z = 156 - (r.floor * 304) / (rows - 1) + offset * 52
    r.width = width + (upstairs ? 11 : 0)
    r.size = size * (upstairs ? 1.29 : r.type === 'start' ? 1.09 : r.type === 'relic' ? 0.95 : 1)
  }
  return rows
}

function hand(index: number, seed: number): MapSpec {
  const first = index === 2
  const pairs: [Kind, number][] = first
    ? [
        ['start', 0],
        ['relic', 2],
        ['rat', 8],
        ['armor', 38],
        ['rat', 14],
        ['relic', 3],
        ['cache', 8],
        ['rat', 225],
        ['mist', 2],
        ['armor', 381],
        ['relic', 2],
        ['armor', 890],
        ['armor', 1480],
        ['boss', 4520],
      ]
    : [
        ['start', 0],
        ['rat', 6],
        ['cache', 25],
        ['relic', 2],
        ['armor', 42],
        ['rat', 17],
        ['rat', 34],
        ['mist', 2],
        ['relic', 2],
        ['armor', 101],
        ['boss', 362],
      ]
  const rooms = pairs.map(([type, value], id) => ({ ...room(id, id % 2, Math.floor(id / 2)), type, value }))
  link(rooms, 0, 1)
  link(rooms, 2, 3)
  if (first) {
    // The two visible bottom choices meet at the 38 gate. Saving the
    // opening multiplier for this guard leaves enough power upstairs.
    // At 381 the upper fork opens. Fight 890 before taking the next
    // multiplier for a bigger return, or cross early for immediate relief.
    // The final ascent always leaves the right tower and crosses back.
    for (const [a, b] of [
      [0, 2],
      [2, 4],
      [4, 6],
      [1, 3],
      [3, 5],
      [5, 7],
      [6, 7],
      [7, 9],
      [6, 8],
      [8, 9],
      [9, 10],
      [9, 11],
      [10, 11],
      [10, 12],
      [12, 13],
    ])
      link(rooms, a, b)
  } else {
    for (let i = 2; i < rooms.length; i++) link(rooms, i - 2, i)
    link(rooms, 6, 7)
    link(rooms, 8, 9)
  }
  const levels = arrange(rooms, 2, !!(seed & 1))
  return {
    rooms,
    boss: rooms.length - 1,
    initial: first ? 8 : 9,
    gates: first ? [16, 76, 1850] : [15, 80, 202],
    towers: 2,
    levels,
    theme: first ? 1 : 2,
  }
}

/** A connected ladder whose lower two floors offer a value-vs-timing choice.
 * A branch off the spine is mist; the rest can be solved without touching it.
 * Floors are laid out BEFORE values are assigned. The witness is discarded:
 * verification and QA search only the resulting visible board. */
export function generate(level: Level): MapSpec {
  const { index, seed, difficulty } = level
  if (index === 1 && level.channel !== 'daily') return tutorial()
  if ((index === 2 || index === 3) && level.channel !== 'daily') return hand(index, seed)
  const rand = rng((seed ^ Math.imul(0x2b6f4ad5, index)) >>> 0)
  const n = Math.min(22, 10 + Math.floor(index / 10) + (level.channel === 'daily' ? 5 : 0))
  const cols = index >= 20 || n >= 13 ? 3 : 2
  const rows = Math.ceil(n / cols)
  const rooms = Array.from({ length: n }, (_, i) => room(i, i % cols, Math.floor(i / cols)))
  const initial = 5 + Math.floor(rand() * 7) + Math.floor(index / 5)
  const late = index >= 80
  const boss = n - 1
  const cursed = n === 10 ? 8 : cols === 2 ? cols * 3 : cols * 2 + 2
  const spike =
    level.beat === 'spike' || level.beat === 'climax' || level.channel === 'daily' || difficulty >= 0.61
  rooms[0].type = 'start'
  rooms[0].value = 0
  rooms[boss].type = 'boss'
  rooms[cursed].type = 'mist'
  rooms[cursed].value = 2
  // A solid wall on floor three keeps the x3 shrine behind the armor.
  // There is no diagonal shortcut from the easy branch into the shrine.
  for (let id = 1; id < n; id++) if (rooms[id].lane > 0 && id !== 2 * cols + 1) link(rooms, id - 1, id)
  for (let row = 1; row < rows; row++) {
    const choices: number[] = []
    for (let j = 0; j < cols && row * cols + j < n; j++) {
      const p = row * cols + j
      if (row === 3 && j !== 1) continue
      if (n === 10 && p === cursed) {
        link(rooms, p - cols, p)
        continue
      }
      if (p === cursed || p - cols === cursed) continue
      choices.push(p)
    }
    const last = choices.length > 1 && choices[choices.length - 1] === boss
    const bridge = choices[Math.floor(rand() * (choices.length - Number(last)))]
    for (const i of choices) if (i === bridge || row <= 2 || rand() < 0.23) link(rooms, i - cols, i)
  }
  // Adjacent stairways remain connected even when the last floor is narrow.
  const order: number[] = [cols, 2 * cols, 1, 1 + cols, 1 + 2 * cols]
  let mask = 1
  for (const i of order) mask |= bit(i)
  while (order.length < n - 3) {
    const next = rooms.filter((r) => r.id !== cursed && r.id !== boss && reachable(r, mask))
    if (!next.length) break
    const id = next[Math.floor(rand() * Math.min(2, next.length))].id
    order.push(id)
    mask |= bit(id)
  }
  const trace: number[] = []
  let p = initial,
    sum = 0,
    mult = 1
  for (const [i, id] of order.entries()) {
    const node = rooms[id]
    // Late play opens in the hundreds of thousands. Space out the relics
    // and taper gains after the first shrine to preserve real headroom.
    const ratio = late && i > 4 ? 0.104 + rand() * 0.052 : 0.53 + rand() * 0.3
    if (i === 2 || i === 4 || (late ? i === 8 : i > 5 && (i + 2) % 5 === 0)) {
      node.type = 'relic'
      node.value = i === 4 ? 3 : 2
    } else if (i === 3) {
      node.type = 'armor'
      node.value = Math.min(initial * mult + sum, Math.ceil(trace[1] * (spike ? 1.19 : 1.08)))
    } else {
      node.type =
        (i === 1 && index % 3 === 0) || (i > 4 && i % 5 === 1)
          ? 'cache'
          : i > 4 && rand() < 0.34
            ? 'armor'
            : 'rat'
      // Regardless of pickup timing, the same cleared set always yields at
      // least initial*product + sum. Keep the tower traversable up to the
      // boss even after an early relic. Stepping in mist remains a true risk.
      node.value = Math.max(1, Math.round(Math.min(p * ratio, (initial * mult + sum) * 0.88)))
    }
    if (node.type === 'relic') mult *= node.value
    else sum += node.value
    p = eat(p, node)
    trace.push(p)
  }
  // On spike stages calibrate a narrow miss for spending multipliers first.
  // Both estimates walk only visible, connected rooms. The independent
  // solver below still has to prove the published map without a boost.
  const early = sweep(rooms, initial, true)
  const patient = sweep(rooms, initial, false)
  const ceiling = Math.max(p, patient)
  rooms[boss].value = spike
    ? Math.min(ceiling, Math.ceil(early / (0.89 + rand() * 0.048)))
    : Math.ceil(ceiling * (0.76 + Math.min(0.13, difficulty * 0.16)))
  const gates: [number, number, number] = [
    trace[0],
    trace[3],
    Math.min(rooms[boss].value, trace[Math.max(4, Math.floor(trace.length * 0.68))]),
  ]
  const levels = arrange(rooms, cols, rand() < 0.5)
  // Scale the actual starting strength, all additive rooms, thresholds
  // and boss together. Multipliers, mist and the search retain their units.
  const denomination =
    index < 20
      ? 1
      : index < 40
        ? 10
        : index < 60
          ? 100
          : index < 80
            ? 1000
            : index < 120
              ? 5000
              : index < 170
                ? 10000
                : 25000
  const budget = (initial + sum) * mult + rooms[boss].value
  const peak =
    budget * denomination > powerCap ? bestUnboosted(rooms, 1, initial) + rooms[boss].value : budget
  const available = Math.min(denomination, Math.floor(1_500_000 / initial), Math.floor(powerCap / peak))
  const factor = available >= 1000 ? 1000 * Math.floor(available / 1000) : Math.max(1, available)
  if (factor > 1) {
    for (const r of rooms) if (r.type !== 'relic' && r.type !== 'mist') r.value *= factor
    for (let i = 0; i < gates.length; i++) gates[i] *= factor
  }
  return {
    rooms,
    boss,
    initial: initial * factor,
    gates,
    towers: cols,
    levels,
    theme: Math.floor(rand() * 3),
  }
}

// Bound voluntary, tool-free detours before scaling a large board.
// Taking a reachable additive pickup before a multiplier can only help.
// Thus only the order of reachable relics branches (three in late maps).
function bestUnboosted(rooms: Room[], mask: number, p: number): number {
  let more = true
  while (more) {
    more = false
    for (const r of rooms) {
      if (
        r.type === 'mist' ||
        r.type === 'boss' ||
        r.type === 'relic' ||
        !reachable(r, mask) ||
        !canEat(p, r)
      )
        continue
      p += r.value
      mask |= bit(r.id)
      more = true
    }
  }
  let best = p
  for (const r of rooms)
    if (r.type === 'relic' && reachable(r, mask)) {
      best = Math.max(best, bestUnboosted(rooms, mask | bit(r.id), p * r.value))
    }
  return best
}

function sweep(rooms: Room[], initial: number, early: boolean) {
  let mask = 1,
    p = initial
  while (true) {
    let next: Room | undefined,
      lowest = Infinity
    for (const r of rooms) {
      if (r.type === 'boss' || r.type === 'mist' || !reachable(r, mask) || !canEat(p, r)) continue
      const cost = r.value + (!early && r.type === 'relic' ? powerCap : 0)
      if (cost < lowest) {
        next = r
        lowest = cost
      }
    }
    if (!next) return p
    p = eat(p, next)
    mask |= bit(next.id)
  }
}

/** If two orders reach the same captures, higher power dominates lower power.
 * Monotone rules allow pruning minus branches and saving free multipliers
 * until after any free additive room. No hidden generator path is read. */
export function solve(spec: MapSpec, mask = 1, power = spec.initial): number[] | null {
  const best = new Map<number, number>()
  const path: number[] = []
  const search = (seen: number, p: number): boolean => {
    if ((seen & bit(spec.boss)) !== 0) return true
    if ((best.get(seen) ?? -1) >= p) return false
    best.set(seen, p)
    const options = spec.rooms.filter((r) => r.type !== 'mist' && reachable(r, seen) && canEat(p, r))
    const finish = options.find((r) => r.type === 'boss')
    if (finish) {
      path.push(finish.id)
      return true
    }
    const simple = options.find((r) => r.type !== 'relic')
    for (const r of simple ? [simple] : options) {
      path.push(r.id)
      if (search(seen | bit(r.id), eat(p, r))) return true
      path.pop()
    }
    return false
  }
  return search(mask, power) ? path : null
}
export function verify(level: Level): Check {
  const spec = generate(level)
  const size = spec.rooms.length - 1
  const actions = solve(spec)
  if (!actions) return { ok: false, steps: 0, size, reason: 'no path' }
  let mask = 1,
    p = spec.initial
  for (const id of actions) {
    const r = spec.rooms[id]
    if (mask & bit(id) || !(mask & r.neighbors) || (foe(r) && p < r.value))
      return { ok: false, steps: actions.length, size, reason: 'illegal move' }
    p = Math.min(powerCap, r.type === 'relic' ? p * r.value : p + r.value)
    mask |= bit(id)
  }
  return { ok: !!(mask & bit(spec.boss)), steps: actions.length, size }
}
