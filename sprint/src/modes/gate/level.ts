import type { Level } from '../../core/types'
import { mix, rng } from '../../core/config'
export type Kind = 'gate' | 'crowd' | 'box' | 'elite' | 'boss' | 'wall' | 'barrier'
export type Door = 'cats' | 'primary' | 'energy' | 'aux' | 'element' | 'armor'
export type Breed = 'rat' | 'shield' | 'puff' | 'dash'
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
  reaction: number
  rowHit: number
  born: number
  door: Door
  breed: Breed
  focus: number
  split: boolean
  fired: boolean
  chill: number
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
export function laneAt(t: Target, time: number) {
  return t.lane + t.slide * Math.sin((time - t.at) * 3 + t.id)
}
export function worldZ(t: Target, time: number) {
  const remaining = t.at - time
  if (t.kind === 'boss') {
    // The lion lands behind its escort and keeps closing during the duel.
    const approach = clamp((time - t.born) / bossEntrance, 0, 1)
    return -4.7 - Math.max(0, remaining) * 0.24 - 9.4 * (1 - approach) ** 2
  }
  // The raised lock meets the front of the sprinting captain, not its pivot.
  if (t.kind === 'wall') return -0.98 - remaining * 8.75
  if (t.breed === 'dash') return -remaining * (6.08 + 4.65 * Math.max(0, 1 - remaining * 0.64))
  return -remaining * (t.kind === 'crowd' || t.kind === 'elite' ? 6.08 : 5.92)
}
export function hostile(t: Target) {
  return t.kind === 'crowd' || t.kind === 'elite'
}
export const coreLane = 0.82
const bossEntrance = 1.32
export const wallThresholds = [12, 24, 36, 75] as const

export class GateShooterGenerator {
  readonly rows: Target[] = []
  readonly tutorial: boolean
  readonly duration: number
  readonly bossStart: number
  readonly deadline: number
  readonly boss: Target
  readonly load: number
  readonly groups: number
  readonly coreHP: number
  readonly endless: boolean
  constructor(
    readonly level: Level,
    readonly wave = 1,
  ) {
    const n = level.index + wave - 1
    const first = (this.tutorial = n === 1)
    const endless = (this.endless = level.channel === 'endless')
    const random = rng(wave === 1 ? level.seed : mix(level.seed ^ mix(wave)))
    const diff = clamp(level.difficulty + (wave - 1) * 0.15, 0, 1)
    const factor = 1 + (wave - 1) * 0.22
    this.duration = first
      ? 30
      : clamp(level.seconds || (n === 2 ? 40 : 38 + Math.floor(random() * 5)), 35, 43)
    this.deadline = this.duration - 3.2
    this.bossStart = this.deadline - (first ? 8.4 : 9.6)
    const add = (
      kind: Kind,
      at: number,
      lane: number,
      hp: number,
      value = 0,
      options: Partial<Target> = {},
    ) => {
      const born =
        kind === 'boss' ? this.bossStart - bossEntrance : kind === 'wall' ? this.deadline : at - 3.9
      const entry: Target = {
        kind,
        at,
        lane,
        hp,
        max: hp,
        value,
        born,
        id: 0,
        done: false,
        hit: -9,
        reaction: -9,
        rowHit: 0,
        slide: 0,
        tier: 0,
        multi: false,
        door: 'cats',
        breed: 'rat',
        focus: 0,
        split: false,
        fired: false,
        chill: 0,
        ...options,
      }
      this.rows.push(entry)
      return entry
    }
    const choice = (at: number, side: number, door: Door, value: number, red = 0, slide = 0) =>
      add('gate', at, side, red, value, { door, slide })
    const supply = (at: number, side: number, hp: number, tier: number) =>
      add('box', at, side, hp, 0, { tier })
    const enemy = (at: number, hp: number, breed: Breed, loss: number, lane = 0) =>
      add('crowd', at, lane, Math.round(hp * factor), loss, { breed })
    // A short final charge keeps even a boosted squad engaged during the
    // lion's descent. A concealed escort is immune to early auto-targeting.
    const escort = (hp: number, breed: Breed, loss: number) => {
      enemy(this.bossStart - 0.1, hp, breed, loss).born = this.bossStart - 2.15
    }
    const chain = (at: number, side: number, spacing: number, count: number) => {
      for (let j = 0; j < count; j++) {
        const multi = j === 0 || j === 3 || j === 5
        add('gate', at + j * spacing, side, 0, multi ? 2 : j === 1 ? 5 : 3, { multi })
      }
    }
    add('gate', 0.93, 0, 0, 5)
    supply(2.28, -1, first ? 5 : 8, 1)
    if (first) {
      this.groups = 2
      choice(3.52, 1, 'cats', 11, 7)
      choice(3.52, 0, 'cats', 4)
      chain(4.02, 1, 0.355, 6)
      enemy(7.3, 82, 'rat', 67)
      supply(8.76, -1, 32, 2)
      choice(9.83, 1, 'energy', 18)
      choice(9.83, -1, endless ? 'element' : 'cats', endless ? 1 : 12)
      add('barrier', 10.67, 0, 0, 52)
      enemy(11.47, 87, 'shield', 48)
      choice(12.42, -1, 'cats', 19, 28, 0.11)
      choice(12.42, 1, endless ? 'aux' : 'primary', endless ? 1 : 2)
      chain(12.97, -1, 0.36, 4)
      enemy(15.03, 65, 'puff', 42)
      choice(15.98, 1, 'primary', 3)
      choice(15.98, 0, endless ? 'armor' : 'energy', endless ? 1 : 15)
      escort(55, 'dash', 30)
    } else {
      this.groups = 3
      const span = (this.bossStart - 2.46) / this.groups
      const pick = Math.floor(random() * 3)
      for (let i = 0; i < this.groups; i++) {
        const t = 2.46 + span * i
        const s = i === 0 ? 1 : i === 1 ? -1 : n > 2 && random() > 0.5 ? -1 : 1
        const when = (u: number) => t + span * u
        const type = ((i + pick) % 3) + 1
        const extra: Door = endless
          ? (['element', 'aux', 'armor'] as const)[i]
          : i === 1
            ? 'energy'
            : 'primary'
        choice(when(0.145), s, 'cats', 12 + i * 6, [9, 34, 53][i], i ? 0.156 : 0.09)
        choice(
          when(0.145),
          -s,
          extra,
          extra === 'armor' ? 1 : extra === 'energy' ? 21 : i === 1 ? pick + 1 : type,
        )
        if (endless && i === 1) choice(when(0.145), 0, 'primary', type)
        chain(when(0.235), s, 0.318, i ? 4 : 6)
        if (i === 0) choice(when(0.235), 0, 'cats', 5)
        const amount = Math.round((156 + diff * 84 + i * 94) * (0.96 + 0.08 * random()))
        enemy(when(0.58), amount, (['shield', 'puff', 'dash'] as const)[i], Math.round(amount * 0.46))
        // Long exposed central lane. It can be crossed briefly, never camped in.
        add('barrier', when(0.652), 0, 0, 80 + 12 * i)
        if (i === 0 || i === 2) supply(when(0.745), -s, 41 + 18 * i, 2 + i / 2)
        else choice(when(0.745), -s, 'energy', 24)
        choice(
          when(0.745),
          s,
          endless ? (i === 2 ? 'armor' : i ? 'aux' : 'element') : 'primary',
          endless ? (i === 2 ? 1 : pick + 1) : type,
        )
        if (i === 1) add('elite', when(0.926), 0, Math.round(amount * 0.97 * factor), 78)
        else if (i === 2) escort(Math.round(amount * 0.59), 'rat', 89)
        else enemy(when(0.926), Math.round(amount * 0.59), 'rat', 58)
      }
    }
    const hp = first ? 490 : Math.round((1010 + diff * 240 + Math.min(154, n * 2)) * factor)
    this.boss = add('boss', this.deadline, 0, hp)
    this.coreHP = Math.ceil(hp * (first ? 0.215 : 0.235))
    wallThresholds.forEach((cost, i) =>
      add('wall', this.deadline + 0.57 + i * 0.655, 0, 0, [2, 3, 5, 10][i], { tier: cost }),
    )
    this.rows.sort((a, b) => a.at - b.at)
    this.rows.forEach((a, i) => (a.id = i))
    this.load = this.rows.reduce(
      (n, a) => n + (hostile(a) || a.kind === 'boss' ? a.max : 0),
      2 * this.coreHP,
    )
  }
}
