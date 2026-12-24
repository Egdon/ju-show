import type { Level } from '../../core/types'
import { rng } from '../../core/config'
export type Kind = 'gate' | 'crowd' | 'box' | 'elite' | 'boss' | 'wall'
export type Target = {
  id: number
  kind: Kind
  at: number
  lane: number
  slide: number
  hp: number
  max: number
  value: number
  multi: boolean
  tier: number
  done: boolean
  hit: number
  born: number
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
export function laneAt(t: Target, time: number) {
  return t.lane + t.slide * Math.sin((time - t.at) * 3 + t.id)
}
export function worldZ(t: Target, time: number) {
  const remaining = t.at - time
  if (t.kind === 'boss') return -Math.max(1.1, 1.4 + remaining * 1.55)
  if (t.kind === 'wall') return -remaining * 8.75
  return -remaining * (t.kind === 'crowd' || t.kind === 'elite' ? 6.08 : 5.92)
}
export class GateShooterGenerator {
  readonly rows: Target[] = []
  readonly tutorial: boolean
  readonly duration: number
  readonly bossStart: number
  readonly deadline: number
  readonly boss: Target
  readonly load: number
  readonly groups: number
  constructor(readonly level: Level) {
    const first = (this.tutorial = level.index === 1)
    const random = rng(level.seed)
    const diff = level.difficulty
    const n = level.index
    this.duration =
      level.seconds ||
      (first ? 22 : n === 2 ? 45 : 42 + Math.min(22, Math.floor(n * 0.33)) + Math.floor(random() * 4))
    this.deadline = this.duration - 3.14
    this.bossStart = this.deadline - (first ? 4.95 : 6.45)
    const rows = this.rows
    const add = (
      kind: Kind,
      at: number,
      lane: number,
      hp: number,
      value = 0,
      tier = 0,
      multi = false,
      slide = 0,
    ) => {
      const start = kind === 'boss' ? this.bossStart : kind === 'wall' ? this.deadline - 0.44 : at - 3.9
      const a: Target = {
        id: rows.length,
        kind,
        at,
        lane,
        hp,
        max: hp,
        value,
        tier,
        multi,
        slide,
        done: false,
        hit: -9,
        born: start,
      }
      rows.push(a)
      return a
    }
    add('gate', 0.91, 0, 0, 5)
    add('box', 2.28, -1, first ? 5 : 13, 0, 1)
    if (first) {
      this.groups = 2
      add('gate', 3.37, 1, 4, 9)
      for (let j = 0; j < 6; j++)
        add(
          'gate',
          3.77 + j * [0.35, 0.34, 0.33, 0.34, 0.32, 0.333][j],
          1,
          0,
          [3, 2, 5, 2, 2, 2][j],
          0,
          j === 1 || j === 3 || j === 5,
        )
      add('gate', 4.29, 0, 0, 7)
      add('crowd', 6.87, 0, 136, 136)
      add('box', 8.46, -1, 60, 0, 2)
      add('gate', 9.92, 1, 9, 16)
      add('gate', 10.35, 0, 0, 13)
      for (let j = 0; j < 5; j++)
        add('gate', 10.36 + j * 0.315, 1, 0, [4, 5, 2, 5, 2][j], 0, j === 2 || j === 4)
      add('elite', 13.32, 0, 132, 62)
    } else {
      this.groups = Math.max(3, Math.round((this.bossStart - 2) / 6.1))
      const span = (this.bossStart - 2.1) / this.groups
      for (let i = 0; i < this.groups; i++) {
        const t = 2.1 + i * span,
          ratio = i / Math.max(1, this.groups - 1)
        const side = n <= 2 || i % 3 !== 2 ? 1 : -1
        const neg = i === 0 ? 6 : Math.round(7 + 5 * diff + ratio * 7)
        add(
          'gate',
          t + 0.245 * span,
          side,
          neg,
          Math.round(8 + random() * 8 + ratio * 5),
          0,
          false,
          i === 0 ? 0.105 : 0.21,
        )
        if (n >= 3 && i % 2 === 0) add('gate', t + 0.272 * span, -side, neg + 9, 28, 0, false, 0.15)
        const count = i === 0 ? 6 : 4 + Math.round(random() * 3)
        for (let j = 0; j < count; j++) {
          const at = t + span * (0.31 + (j * 0.283) / (count - 1))
          const multi = j === 2 || j === count - 1
          add('gate', at, side, 0, multi ? 2 : 2 + Math.floor(random() * 6), 0, multi)
        }
        if (i === 0 || i % 2 === 1) add('gate', t + span * 0.41, 0, 0, i === 0 ? 6 : 5)
        const amount = Math.round((69 + 43 * diff + 147 * ratio) * (0.91 + 0.17 * random()))
        if (i % 2 === 1) {
          add('elite', t + span * 0.884, 0, Math.round(amount * 2.66), Math.ceil(amount * 0.73))
          add('crowd', t + span * 0.758, 0, Math.round(amount * 0.46), Math.round(amount * 0.46))
        } else add('crowd', t + span * 0.849, 0, amount, amount)
        if (i === 0 || i === this.groups - 2 || (i > 1 && i % 3 === 0)) {
          const tier = i === 0 ? 2 : 3
          const hp = tier === 2 ? Math.round(80 + diff * 35) : Math.round(206 + diff * 65)
          add('box', t + span * 1.041, -side, hp, 0, tier)
        }
      }
    }
    const hp = first
      ? 220
      : n === 2
        ? 1150
        : Math.round((1090 + 445 * diff + Math.min(480, n * 5)) * (0.982 + 0.036 * random()))
    this.boss = add('boss', this.deadline, 0, hp)
    for (let j = 0; j < 4; j++) add('wall', this.deadline + 0.49 + j * 0.618, 0, 1, [2, 3, 5, 10][j])
    rows.sort((a, b) => a.at - b.at)
    this.load = rows.reduce(
      (s, a) => s + (a.kind === 'crowd' || a.kind === 'boss' || a.kind === 'elite' ? a.max : 0),
      0,
    )
  }
}
