import { mix, rng } from '../../core/config'
import type { Level, Point } from '../../core/types'

// Coordinates are expressed in a chamber with its hopper on the left.
// Mirror the input and camera placements for the right-hand variant.
export const COLS = 7,
  ROWS = 6,
  STEP = 90,
  EDGE = 45,
  TOP = 516
export const COUNT = COLS * ROWS,
  BASE = TOP + ROWS * STEP
export const X = (i: number) => EDGE + (0.5 + (i % COLS)) * STEP
export const Y = (i: number) => TOP + (0.5 + Math.floor(i / COLS)) * STEP
export const at = (x: number, y: number) => x + y * COLS
export const pinY = (i: number) => (i ? TOP + i * 2 * STEP : 482)
export const pinX = 58
export const CHUTE = EDGE + STEP * 3
export const mirrored = (x: number, flip: boolean) => (flip ? 720 - x : x)
export const clamp = (v: number) => Math.max(0, Math.min(1, v))
export const ease = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
export const gems = ['#ff2453', '#1596ff', '#19c879', '#ffb215']
export const rockColors = ['#a9b6ca', '#e6e3d9', '#728299', '#b8b6b5', '#d5ddea']
export const iceColors = ['#4ec7ff', '#c3efff', '#55a6ff', '#70e7ed', '#fbfbff']
export const stoneTint = (i: number, seed: number) => mix(seed ^ i) % rockColors.length
export const WALL = 13,
  REINFORCED = 14
// 0 denotes empty, 1..4 a gem, 5..8 a column rocket, 9..12 a bomb,
// and the last two codes are a cracked and a reinforced crate.
export const pigment = (code: number) => (code - 1) % 4
export const isRocket = (code: number) => code > 4 && code < 9
export const isBomb = (code: number) => code > 8 && code < WALL
export type Threat = 'press' | 'serpent' | 'tide'
export type Move = {
  hits: number[]
  removed: number[]
  made: number
  kind: 'group' | 'rocket' | 'bomb' | 'crate' | 'miss'
  chained: number
}
export type Config = {
  seed: number
  flip: boolean
  hazard: Threat
  duration: number
  rocks: number
  batches: number
  pins: number
  cells: number[]
  tutorial: boolean
}
export const drainBudget = (taps: number, pins: number) => taps * 1.15 + pins * 0.8 + 6
const adjacent = Array.from({ length: COUNT }, (_, i) => {
  const a: number[] = []
  if (i >= COLS) a.push(i - COLS)
  if (i < COUNT - COLS) a.push(i + COLS)
  if (i % COLS > 0) a.push(i - 1)
  if (i % COLS < COLS - 1) a.push(i + 1)
  return a
})

export function generate(level: Level): Config {
  const seed = mix(level.seed ^ Math.imul(level.index, 0x735a17))
  const f = rng(seed)
  const d = clamp(level.difficulty)
  const tutorial = level.index === 1 || level.beat === 'tutorial'
  const hazard: Threat = tutorial
    ? 'press'
    : level.index === 2
      ? 'serpent'
      : level.index === 3
        ? 'tide'
        : (['press', 'serpent', 'tide'] as const)[seed % 3]
  const colors = tutorial ? 3 : 4
  const cells = new Array<number>(COUNT).fill(0)
  // The three columns below the hopper always contain contiguous pairs.
  // Other columns can link to them to form larger single-tap cascades.
  for (let c = 0; c < COLS; c++) {
    let r = 0
    while (r < ROWS) {
      const n = c < 3 ? 2 : f() < 0.56 - d * 0.24 ? 2 : 1
      const above = r > 0 ? cells[at(c, r - 1)] : 0
      let color =
        c > 0 && f() < (tutorial ? 0.34 : 0.3 - d * 0.28) ? cells[at(c - 1, r)] : 1 + Math.floor(f() * colors)
      if (above === color && f() < 0.84) color = (color % colors) + 1
      for (let j = 0; j < n && r < ROWS; j++) cells[at(c, r++)] = color
    }
  }
  const pins = tutorial
    ? 1
    : level.index === 2
      ? 1
      : level.index === 3
        ? 2
        : Math.min(3, 1 + Math.floor(d * 2.15 + f() * 0.95))
  if (tutorial) {
    cells[at(1, 2)] += 4
    cells[at(5, 4)] += 8
  } else {
    const budget = level.index === 2 ? 4 : Math.max(2, Math.round(2 + d * 8))
    const positions = [
      at(0, 5),
      at(2, 4),
      at(1, 5),
      at(2, 5),
      at(4, 4),
      at(5, 2),
      at(4, 3),
      at(6, 5),
      at(3, 2),
      at(5, 5),
      at(0, 0),
      at(3, 1),
      at(6, 3),
      at(2, 0),
    ]
    if (level.index > 3)
      for (let i = positions.length - 1; i > 0; i--) {
        const j = Math.floor(f() * (i + 1))
        ;[positions[i], positions[j]] = [positions[j], positions[i]]
      }
    for (let n = 0; n < budget; n++) cells[positions[n]] = f() < 0.25 || n < 2 ? REINFORCED : WALL
    // At least one pre-lit special in a different position on each layout.
    const halo = at(3 + Math.floor(f() * 4), 0)
    cells[halo] += f() > 0.5 ? 4 : 8
    if (level.index === 2) {
      cells[at(0, 1)] = cells[at(1, 1)] = 1
      cells[at(0, 0)] = cells[at(1, 0)] = 1
    }
  }
  const base = tutorial ? 40 : level.index === 2 ? 48 : Math.round(52 - 19 * d + f() * 3)
  const timed = Number.isFinite(level.seconds) && level.seconds > 0
  const ratio = tutorial ? 0.5 : level.beat === 'spike' || level.beat === 'climax' ? 0.84 : 0.72
  // Highly fragmented late-game seeds can need extra time. Budget the
  // actual guaranteed route, including physical fall, before exposing them.
  const taps = tutorial ? 1 : (findRoute(cells)?.steps.length ?? COUNT)
  const batches = tutorial
    ? 1
    : level.index === 2
      ? 3
      : level.beat === 'climax'
        ? 3
        : level.index % 4 === 0
          ? 2
          : 1
  const safe = drainBudget(taps, pins) + (batches - 1) * 4
  const duration = timed
    ? Math.max(level.seconds, Math.ceil(safe + 0.01))
    : Math.max(base, Math.ceil(safe / ratio))
  const rocks = tutorial
    ? 300
    : level.index === 2
      ? 380
      : Math.min(400, 300 + Math.floor(96 * d) + (seed % 12))
  return { seed, flip: !tutorial && !!(seed & 32), hazard, duration, rocks, batches, pins, cells, tutorial }
}

export function toCell(p: Point): number {
  const c = Math.floor((p.x - EDGE) / STEP),
    r = Math.floor((p.y - TOP) / STEP)
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS || !Number.isFinite(c + r)) return -1
  return at(c, r)
}

function flood(cells: number[], id: number) {
  const todo = [id],
    color = cells[id],
    seen = new Set(todo)
  for (let j = 0; j < todo.length; j++)
    for (const other of adjacent[todo[j]]) {
      if (!seen.has(other) && cells[other] === color) {
        seen.add(other)
        todo.push(other)
      }
    }
  return todo
}
const miss = (): Move => ({ hits: [], removed: [], made: 0, kind: 'miss', chained: 0 })
export function connected(cells: number[], i: number) {
  const color = cells[i]
  return color > 4 || (color > 0 && adjacent[i].some((j) => cells[j] === color))
}

// A move resolves atomically. Each crate receives at most one blow from a
// single cluster, even if that cluster wraps around several sides.
export function resolve(cells: number[], i: number, tool?: 'break' | 'smash'): Move {
  const code = cells[i]
  if (i < 0 || i >= COUNT || !Number.isInteger(i) || (!code && !tool)) return miss()
  let kind: Move['kind'] = 'group'
  const hits = new Set<number>()
  let made = 0
  const bomb = (q: number) => {
    const x = q % COLS,
      y = Math.floor(q / COLS)
    for (let r = Math.max(0, y - 1); r <= Math.min(ROWS - 1, y + 1); r++)
      for (let c = Math.max(0, x - 1); c <= Math.min(COLS - 1, x + 1); c++) hits.add(at(c, r))
  }
  if (tool === 'break') {
    kind = 'bomb'
    bomb(i)
  } else if (tool === 'smash' || code >= WALL) {
    kind = 'crate'
    hits.add(i)
  } else if (code > 4) {
    kind = isRocket(code) ? 'rocket' : 'bomb'
    hits.add(i)
  } else {
    const group = flood(cells, i)
    if (group.length < 2) return miss()
    made = group.length >= 6 ? code + 8 : group.length >= 4 ? code + 4 : 0
    for (const q of group) hits.add(q)
  }
  let chained = 0
  // Set iteration includes newly reached power gems. Each goes off once.
  for (const q of hits) {
    const gem = cells[q]
    if (isRocket(gem)) {
      chained++
      for (let c = q % COLS; c < COUNT; c += COLS) hits.add(c)
    } else if (isBomb(gem)) {
      chained++
      bomb(q)
    }
    if (gem > 0 && gem < WALL) for (const n of adjacent[q]) if (cells[n] >= WALL) hits.add(n)
  }
  const removed = [...hits].filter((q) => cells[q] && (tool || cells[q] !== REINFORCED))
  return { hits: [...hits].filter((q) => !!cells[q]), removed, made, kind, chained }
}

export type Fall = (from: number, to: number) => void
export function apply(cells: number[], i: number, m: Move, fall?: Fall) {
  for (const q of m.hits) cells[q] = WALL
  for (const q of m.removed) cells[q] = 0
  if (m.made) cells[i] = m.made
  for (let c = 0; c < COLS; c++) {
    let dst = c + (ROWS - 1) * COLS
    for (let src = dst; src >= 0; src -= COLS) {
      if (!cells[src]) continue
      if (src !== dst) {
        fall?.(src, dst)
        cells[dst] = cells[src]
        cells[src] = 0
      }
      dst -= COLS
    }
  }
  // An orphaned gem cannot be matched after its neighbours have gone.
  // Give one orphan a visible rescue spark; this also guarantees liveness
  // for the last unmatched gem instead of silently changing its colour.
  if (!cells.some((_, j) => connected(cells, j))) {
    let orphan = -1
    for (let q = 0; q < COUNT; q++) if (cells[q] && (orphan < 0 || q % COLS < orphan % COLS)) orphan = q
    if (orphan >= 0) cells[orphan] += 4
  }
}

export function suggest(cells: number[]): number {
  let best = -1,
    high = -1
  const visited = new Set<number>()
  for (let i = 0; i < COUNT; i++) {
    if (!cells[i] || visited.has(i) || !connected(cells, i)) continue
    const move = resolve(cells, i)
    if (move.kind === 'group') for (const q of move.hits) if (cells[q] === cells[i]) visited.add(q)
    const value =
      (move.kind === 'rocket' ? 20 : move.kind === 'bomb' ? 10 : 0) +
      move.removed.reduce((sum, q) => sum + (q % COLS < 3 ? 5 : 1), 0) +
      (move.made ? 4 : 0) +
      (i % COLS < 3 ? 4 : 0) +
      (i % COLS === 1 ? 2 : 0)
    if (value > high) {
      best = i
      high = value
    }
  }
  return best
}

// A bounded, constructive route on the actual board. The sum of remaining
// gem and crate HP decreases after each accepted move. Reach the end of the
// whole corridor to prove that no remnant can permanently trap the stream.
export function findRoute(initial: number[]) {
  const cells = initial.slice(),
    steps: number[] = []
  let corridor = -1
  while (steps.length <= COUNT * 2) {
    if (!cells.some(Boolean)) break
    const i = suggest(cells)
    if (i < 0) return null
    const move = resolve(cells, i)
    if (!move.hits.length) return null
    apply(cells, i, move)
    steps.push(i)
    if (corridor < 0 && [0, 1, 2].filter((c) => !cells[at(c, ROWS - 1)]).length >= 2) corridor = steps.length
  }
  return cells.some(Boolean) || corridor < 0 ? null : { steps, corridor }
}

export function targetCell(cells: number[], tool: 'break' | 'smash', last: number) {
  if (last >= 0 && cells[last] && tool === 'smash' && cells[last] >= WALL) return last
  let best = -1,
    score = -1
  for (let i = 0; i < COUNT; i++) {
    if (!cells[i]) continue
    if (tool === 'smash') {
      const s = (cells[i] >= WALL ? 100 : 0) + (i % COLS < 3 ? 40 : 0) + Math.floor(i / COLS)
      if (s > score) {
        score = s
        best = i
      }
    } else {
      const burst = resolve(cells, i, tool)
      const s = burst.removed.reduce((sum, q) => sum + (q % COLS < 3 ? 3 : 1) + (cells[q] >= WALL ? 2 : 0), 0)
      if (s > score) {
        score = s
        best = i
      }
    }
  }
  return best
}
