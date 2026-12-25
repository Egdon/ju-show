import type { Stampede } from './index'
import { clamp } from './level'

// Use the global slot, even when the front row is drawn separately.
export function coatIndex(slot: number) {
  return slot % 4
}

// The two front ranks leave a notch behind the leader's cape. At either
// edge compress only the outside half, then shift the remaining span inward.
export function station(i: number, count: number, center: number) {
  const row = i < 6 ? 0 : i < 14 ? 1 : 2
  const first = [0, 6, 14][row],
    n = Math.min([6, 8, 9][row], count - first)
  const mid = i - first - (n - 1) * 0.5
  const sign = mid === 0 ? (center > 0 ? -1 : 1) : Math.sign(mid)
  const spread = 0.516 + row * 0.015
  const notch = row === 0 ? 0.43 : row === 1 ? 0.145 : 0
  const halfWidth = spread * (n - 1) * 0.5 + notch
  const edge = clamp((Math.abs(center) - 0.52) / 1.76, 0, 1)
  const squeeze = 1 - (Math.sign(center) === sign ? 0.24 : 0.05) * edge
  const base = clamp(center, -2.82 + halfWidth * (1 - 0.24 * edge), 2.82 - halfWidth * (1 - 0.24 * edge))
  const x = clamp(base + (mid * spread + sign * notch) * squeeze, -3.022, 3.022)
  const z = 0.91 + row * 0.64 + Math.abs(mid) * 0.058
  return { x, z, row }
}
export function helmetCount(rank: number) {
  return rank === 0 ? 0 : Math.min(23, 2 + Math.floor(Math.sqrt(rank) * 3.4))
}

// Driven by the last crossing, so a replay, paused frame or remount cannot
// re-trigger the turn on a pickup or at the beginning of the vault run.
export function victoryTurn(g: Stampede) {
  if (g.status === 'won' || g.phase === 'draft') return 1
  if (g.phase !== 'bonus') return 0
  const wall = g.track.rows[g.track.rows.length - 1]
  if (!wall.done) return 0
  const t = clamp((g.time - wall.at) / 0.46, 0, 1)
  return t * t * (3 - 2 * t)
}
