import { clamp, ease, pinX } from './grid'
import type { Rescue } from './index'

function lunge(g: Rescue) {
  if (g.ctx.reduce || g.frozen || g.phase !== 'open' || g.cfg.hazard === 'tide') return 0
  const u = (g.ambient * (1 + 0.35 * g.urgency) + 0.28) % 2.25
  const q = ease((u - 0.42) / 0.19) * (1 - ease((u - 0.65) / 0.48))
  return q * (1 - 0.7 * g.urgency)
}

export function rescuePose(g: Rescue) {
  const win = g.phase === 'escape',
    lost = g.phase === 'trapped',
    a = g.ambient
  const reach = win ? ease((g.elapsed - 0.1) / 0.55) : 0
  const jump = win ? Math.sin(clamp((g.elapsed - 0.07) / 0.68) * Math.PI) : 0
  const worried = lost ? 1 : g.urgency
  const impact = g.ctx.reduce ? 0 : g.catBounce.x
  const bob = Math.abs(Math.sin(a * (5 + 5 * worried)))
  const tension = lunge(g)
  const tilt = g.ctx.reduce ? 0 : Math.sin(a * (6 + worried * 13)) * (0.045 + worried * 0.045)
  const size = 1 + 0.77 * reach
  return {
    win,
    lost,
    reach,
    jump,
    size,
    impact,
    tilt,
    x: 427 - 64 * reach - 9 * worried + Math.sin(a * 3) * 2 - 8 * tension,
    y:
      475 +
      (160 * reach - 97 * jump) * (g.ctx.reduce ? 0.67 : 1) -
      (5 + 11 * worried) * bob -
      16 * Math.max(0, impact) -
      11 * tension,
    dive: lost ? ease(g.elapsed / 0.22) : 0,
  }
}
export function wallX(g: Rescue) {
  const p = clamp(1 - g.timer / g.duration)
  // Stronger shove so each heartbeat kick reads as a metal piston punch.
  const kick = g.ctx.reduce || g.frozen ? 0 : Math.sin(g.ambient * 6) * 2 + g.pressureKick.x * 48
  const exit =
    g.phase === 'escape'
      ? ease(g.elapsed / 0.4) * 235
      : g.phase === 'trapped'
        ? -37 * ease(g.elapsed / 0.15)
        : 0
  const travel = 670 - 573
  return Math.max(573, 670 - travel * (0.35 + 0.65 * p) - kick - 19 * lunge(g)) + exit
}
export function pinPosition(g: Rescue, i: number) {
  const p = g.pullAge[i]
  return p < 0 ? pinX : pinX - (g.longPin(i) ? 711 : 351) * ease(p / (g.ctx.reduce ? 0.016 : 0.22))
}
export function tileScale(g: Rescue, i: number) {
  if (g.ctx.reduce) return 1
  const bounce = g.hitAge[i]
  // Frame-0 pop: expand immediately, then settle (was sin(0)=1 flat).
  if (bounce < 0.3) {
    const u = Math.min(1, bounce / 0.06)
    return 1 + Math.sin(u * Math.PI) * 0.22 * (1 - bounce / 0.3)
  }
  return g.cells[i] > 4 && g.cells[i] < 13 ? 0.975 + 0.035 * Math.sin(g.time * 6 + i) : 1
}
