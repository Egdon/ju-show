import type { Board, Canvas, Check, Context, Level, Mode, Stage } from '../../core/types'
import { mockCtx } from '../../core/config'
import { Valley } from './sim'
import { board } from './world'
import { lite } from './lite'

class Harvest extends Valley implements Mode {
  mount(k: Stage): Board {
    return board(this, k)
  }
  lite(c: Canvas, time: number) {
    lite(c, this, time)
  }
}
export function create(ctx: Context): Mode {
  return new Harvest(ctx)
}

// Exercise a genuine joystick route, with the ordinary starting inventory.
// Only animation and particle work are skipped, the rules are identical.
export function verify(level: Level): Check {
  const context = mockCtx('harvest', level.index, level.seed)
  context.level = level
  const valley = new Valley(context, true)
  const spec = valley.plan
  let steps = 0
  while (valley.status === 'playing' && steps < (valley.deadline + 3) * 30) {
    valley.pilot()
    valley.update(1 / 30)
    steps++
  }
  const ok = valley.status === 'won' && valley.finished === spec.pads.length && valley.builtAt[0] <= 4
  const size = spec.pads.length + spec.count + Math.ceil(spec.bossHealth / 100)
  return ok
    ? { ok, steps, size }
    : {
        ok,
        steps,
        size,
        reason:
          'harvest route: ' + valley.finished + '/' + spec.pads.length + ' at ' + valley.clock.toFixed(1),
      }
}
