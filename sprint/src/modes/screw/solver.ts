import { rng } from '../../core/config'
import { boxFor, exposed, full, initial, remove, type Plan, type State } from './level'

function clone(s: State): State {
  return {
    ...s,
    boxes: s.boxes.map((b) => ({ ...b })),
    gone: s.gone.slice(),
    remain: s.remain.slice(),
    buffer: s.buffer.slice(),
    reserve: s.reserve.slice(),
  }
}

interface Node {
  s: State
  path: number[]
  score: number
}
function choices(g: Plan, s: State, random?: () => number) {
  const moves: { id: number; rank: number }[] = []
  for (const p of g.pins) {
    if (!exposed(g, s, p.id)) continue
    const b = boxFor(g, s, p.color)
    const finish = s.remain[p.plate] === 1
    const rank =
      (b >= 0 ? 100 + s.boxes[b].count * 3 : 0) +
      (finish && (!random || b >= 0) ? 8 : 0) +
      (random ? random() * 20 : 3 - g.plates[p.plate].layer + (g.queue[s.next] === p.color ? 6 : 0))
    moves.push({ id: p.id, rank })
  }
  return moves.sort((a, b) => b.rank - a.rank)
}

// Independent of the constructive coloring witness. Fast greedy pass, then
// widen only when needed. Canonicalize equivalent histories from the beam.
function search(g: Plan, state: State, width: number) {
  let frontier: Node[] = [{ s: clone(state), path: [], score: 0 }]
  for (let depth = state.removed; depth < g.pins.length; depth++) {
    const seen = new Set<string>(),
      next: Node[] = []
    for (const node of frontier) {
      for (const { id, rank } of choices(g, node.s).slice(0, width === 1 ? 1 : 6)) {
        const s = width === 1 ? node.s : clone(node.s)
        if (!remove(g, s, id) || full(s)) continue
        if (width > 1) {
          const key = s.gone.map(Number).join('') + '/' + s.boxes.map((b) => b.serial * 4 + b.count).join('.')
          if (seen.has(key)) continue
          seen.add(key)
        }
        const score = s.closed * 25 + s.buffer.filter((v) => v < 0).length * 10 + rank * 0.02
        next.push({ s, path: node.path.concat(id), score })
      }
    }
    if (!next.length) return
    frontier = next.sort((a, b) => b.score - a.score).slice(0, width)
  }
  return frontier.find((n) => n.s.closed === g.queue.length)?.path
}
export function solve(g: Plan, state = initial(g)) {
  return search(g, state, 1) ?? search(g, state, 24)
}

// This is a seeded simulation of a greedy policy, not a player win rate.
export function estimate(g: Plan, runs = 40) {
  const random = rng(g.seed ^ 0x37),
    n = g.pins.length
  let wins = 0
  for (let i = 0; i < runs; i++) {
    const s = initial(g)
    while (!full(s) && s.removed < n) {
      const first = choices(g, s, random)[0]
      if (!first) break
      remove(g, s, first.id)
    }
    if (s.closed === g.queue.length) wins++
  }
  return wins / runs
}
