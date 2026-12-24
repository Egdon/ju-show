import { mount } from './host'
import { create } from './modes/gate'
import { expose } from './core/bridge'
import type { Packs } from './core/registry'
declare const PLATFORM: 'wx' | 'tt'
declare const wx: any
declare const tt: any
declare const BOOT_SCENE: number
declare const REWARD_UNIT: string
declare const INTERSTITIAL_UNIT: string
declare const CONTENT: Record<string, string>
const api = PLATFORM === 'wx' ? wx : tt
const packs: Packs = { gate: { create } }
expose(packs)
mount({
  canvas: api.createCanvas(),
  api,
  packs,
  target: PLATFORM,
  assets: CONTENT,
  sceneId: BOOT_SCENE,
  unit: REWARD_UNIT,
  interstitial: INTERSTITIAL_UNIT,
})
