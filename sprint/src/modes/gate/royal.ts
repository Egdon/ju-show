import type { Context, Boosts } from '../../core/types'
import { clamp } from './level'
const rankAndFile: Boosts = {
  extraCats: 0,
  rankRate: 1,
  maxHp: 100,
  heal: 20,
  damage: 1,
  columns: 0,
  armor: 0,
  charge: 0,
  cooldown: 1,
}
export type CaptainHit = 'swarm' | 'red' | 'barrier' | 'boss' | 'limit' | 'captain'

// Each run takes a snapshot of the city at entry. A resume cannot grant
// another stack of armour, and daily challenges always use the common stats.
export class Captain {
  readonly stats: Boosts
  hp: number
  armor: number
  charge: number
  remaining = 0
  reason: CaptainHit = 'swarm'
  constructor(ctx: Context) {
    this.stats =
      ctx.level.channel === 'daily'
        ? rankAndFile
        : (ctx.boosts ?? { ...rankAndFile, extraCats: Math.floor((ctx.barracks || 0) / 2) })
    this.hp = this.stats.maxHp
    this.armor = this.stats.armor
    this.charge = this.stats.charge
  }
  step(dt: number) {
    this.remaining = Math.max(0, this.remaining - dt)
  }
  get hpFraction() {
    return this.hp / this.stats.maxHp
  }
  get columns() {
    return this.stats.columns
  }
  rank(cats: number, bonus = 0) {
    return cats <= 24 ? 0 : Math.max(1, Math.floor(((cats - 24) * this.stats.rankRate * (1 + bonus)) / 24))
  }
  get blastReady() {
    return this.charge >= 1 && this.remaining === 0
  }
  feed(value: number) {
    this.charge = clamp(this.charge + value, 0, 1)
  }
  repair() {
    this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.heal)
  }
  launch(seconds: number) {
    this.charge = 0
    this.remaining = seconds * this.stats.cooldown
  }
  take(loss: number, type: CaptainHit) {
    if (loss <= 0) return 0
    if (this.armor > 0) {
      this.armor--
      return 0
    }
    this.reason = type
    const direct = type === 'boss'
    this.hp = Math.max(0, this.hp - (direct ? Math.ceil(loss) : Math.min(22, Math.ceil(loss * 0.12))))
    return direct ? 0 : loss
  }
  save() {
    return {
      hp: this.hp,
      armor: this.armor,
      charge: this.charge,
      remaining: this.remaining,
      boosts: { ...this.stats },
    }
  }
  restore(data: any) {
    if (!data || ![data.hp, data.armor, data.charge, data.remaining].every(Number.isFinite)) return
    this.hp = clamp(data.hp, 1, this.stats.maxHp)
    this.armor = clamp(Math.floor(data.armor), 0, 12)
    this.charge = clamp(data.charge, 0, 1)
    this.remaining = clamp(data.remaining, 0, 60)
  }
}
