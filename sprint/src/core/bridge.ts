import * as market from '../world/market'
import * as instances from '../world/instances'
import * as three from './shared-three'
import * as config from './config'
import * as spring from './spring'
import * as paint from '../paint'
import * as types from './types'
import type { Packs } from './registry'
export function expose(packs: Packs) {
  const bridge = Object.freeze({
    three,
    market,
    instances,
    paint,
    config,
    spring,
    types,
    registerModeFactory(id: types.ModeId, pack: types.Pack) {
      if (!types.modes.includes(id) || id === 'gate' || typeof pack?.create !== 'function')
        throw Error('Bad subpackage')
      packs[id] = pack
    },
  })
  ;(globalThis as any).__CAT_CORE__ = bridge
  return bridge
}
