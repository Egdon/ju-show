import { mix, rng } from '../../core/config'

const base = () => ({
  damage: 0,
  rate: 0,
  columns: 0,
  crit: 0,
  element: 0,
  boss: 0,
  rank: 0,
  shield: 0,
  energy: 0,
})
const instant = () => ({ heal: 0, cats: 0, armor: 0, charge: 0 })
type Buff = ReturnType<typeof base>
type Loot = ReturnType<typeof instant>
export type Effect = Partial<Buff & Loot>
export type PickCard = Readonly<{ id: number; school: number; level: number; effect: Effect }>

// Fractional gains are additive. Integer grants and charge are paid at
// selection time and never replayed when a checkpoint is restored.
export const upgrades: readonly Effect[] = [
  { damage: 0.16 },
  { boss: 0.26 },
  { crit: 0.09 },
  { rate: 0.12 },
  { damage: 0.1, crit: 0.04 },
  { boss: 0.16, damage: 0.08 },
  { cats: 8, rank: 0.1 },
  { rank: 0.25 },
  { columns: 1, damage: 0.05 },
  { cats: 6, damage: 0.08 },
  { cats: 4, rate: 0.1 },
  { rank: 0.12, boss: 0.12 },
  { energy: 0.25 },
  { charge: 0.35, damage: 0.08 },
  { element: 0.28 },
  { crit: 0.05, element: 0.16 },
  { energy: 0.18, charge: 0.2 },
  { rate: 0.08, element: 0.14 },
  { heal: 35, armor: 1 },
  { shield: 0.08 },
  { heal: 24, damage: 0.1 },
  { armor: 2, damage: 0.04 },
  { heal: 30, rank: 0.14 },
  { armor: 1, energy: 0.12 },
]
export const pairs: readonly { a: number; b: number; effect: Effect }[] = [
  { a: 0, b: 1, effect: { damage: 0.14 } },
  { a: 0, b: 2, effect: { element: 0.2 } },
  { a: 0, b: 3, effect: { boss: 0.2 } },
  { a: 1, b: 2, effect: { rate: 0.11 } },
  { a: 1, b: 3, effect: { rank: 0.24 } },
  { a: 2, b: 3, effect: { energy: 0.2 } },
]

const school = (id: number) => Math.floor(id / 6)
const valid = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max
const band = (hp: number) => (hp < 0.48 ? 0 : hp >= 1 ? 2 : 1)

export class Arsenal {
  private seed: number
  private wave = -1
  private rolls = 0
  private health = 2
  private last: number[] = []
  private levels: number[] = Array(upgrades.length).fill(0)
  private hand: readonly PickCard[] = Object.freeze([])
  readonly buff = base()
  readonly counts = [0, 0, 0, 0]
  readonly links: number[] = []
  get cards() {
    return this.hand
  }
  constructor(seed: number) {
    this.seed = seed >>> 0
  }

  // Rebuild from ranks so loading, rerolling and acquiring two matching
  // schools on one turn cannot pay the same synergy twice.
  private tally() {
    Object.assign(this.buff, base())
    this.counts.fill(0)
    this.links.length = 0
    const add = (e: Effect, n: number) => {
      for (const key of Object.keys(this.buff) as (keyof Buff)[]) this.buff[key] += (e[key] ?? 0) * n
    }
    this.levels.forEach((n, id) => {
      this.counts[school(id)] += n
      if (n) add(upgrades[id], n)
    })
    pairs.forEach(({ a, b, effect }, i) => {
      if (this.counts[a] && this.counts[b]) {
        add(effect, 1)
        this.links.push(i)
      }
    })
  }
  preview(s: number) {
    return pairs.flatMap(({ a, b }, i) =>
      !this.counts[s] && ((a === s && this.counts[b]) || (b === s && this.counts[a])) ? [i] : [],
    )
  }
  private draw() {
    const random = rng(mix(this.seed ^ mix(this.wave) ^ Math.imul(this.rolls, 0x9e3779b9)))
    const choose = (xs: number[]) => xs[Math.floor(random() * xs.length)]
    const primary = Math.max(...this.counts)
    const schools = this.counts.map((_, i) => i)
    const first = choose(schools.filter((i) => this.counts[i] === primary))
    const rest = schools.filter((i) => i !== first)
    // Each lane belongs to a distinct school. Lock in a repair as one
    // option when wounded, including on a reroll or support-first build.
    const third = this.health === 0 && first !== 3 ? 3 : choose(rest)
    const second = choose(rest.filter((i) => i !== third))
    this.hand = Object.freeze(
      [first, second, third].map((s) => {
        const options: number[] = []
        for (let i = s * 6; i < s * 6 + 6; i++) {
          const e = upgrades[i]
          if (this.last.includes(i)) continue
          if (s === 3 && ((this.health === 0 && !e.heal) || (this.health === 2 && e.heal))) continue
          if (
            (e.columns && this.buff.columns >= 2) ||
            (e.crit && this.buff.crit + e.crit > 0.500001) ||
            (e.shield && this.buff.shield + e.shield > 0.400001)
          )
            continue
          options.push(i)
        }
        // Prefer fresh choices. Once a school has cycled, its least-used
        // eligible upgrade can gain another rank instead of a dead pick.
        const floor = Math.min(...options.map((i) => this.levels[i]))
        const id = choose(options.filter((i) => this.levels[i] === floor))
        return Object.freeze({ id, school: s, level: floor + 1, effect: Object.freeze(upgrades[id]) })
      }),
    )
  }
  offer(wave: number, hpFraction: number) {
    if (this.hand.length || !valid(wave, 1e6) || wave <= this.wave || !Number.isFinite(hpFraction)) return
    this.wave = wave
    this.rolls = 0
    this.health = band(hpFraction)
    this.draw()
  }
  apply(choice: number | 'all' | 'reroll', hpFraction: number): Loot | undefined {
    if (!this.hand.length || !Number.isFinite(hpFraction)) return
    if (choice !== 'all' && choice !== 'reroll' && !valid(choice, 2)) return
    this.last = this.hand.map((c) => c.id)
    const award = instant()
    if (choice === 'reroll') {
      this.health = band(hpFraction)
      this.rolls++
      this.draw()
    } else {
      for (const { id, effect } of choice === 'all' ? this.hand : [this.hand[choice]]) {
        this.levels[id]++
        for (const key of Object.keys(award) as (keyof Loot)[]) award[key] += effect[key] ?? 0
      }
      this.hand = Object.freeze([])
      this.tally()
    }
    return award
  }
  save() {
    return {
      seed: this.seed,
      wave: this.wave,
      rolls: this.rolls,
      health: this.health,
      last: this.last.slice(),
      levels: this.levels.slice(),
      pending: !!this.hand.length,
    }
  }
  restore(x: unknown) {
    if (!x || typeof x !== 'object') return
    const d = x as ReturnType<Arsenal['save']>
    if (
      !valid(d.seed, 0xffffffff) ||
      !Number.isInteger(d.wave) ||
      !valid(d.wave + 1, 1000001) ||
      !valid(d.rolls, 0xffffffff) ||
      !valid(d.health, 2) ||
      typeof d.pending !== 'boolean' ||
      (d.pending && d.wave < 0) ||
      !Array.isArray(d.levels) ||
      d.levels.length !== upgrades.length ||
      !Array.isArray(d.last) ||
      ![0, 3].includes(d.last.length) ||
      d.last.some((i) => !valid(i, upgrades.length - 1)) ||
      new Set(d.last.map(school)).size !== d.last.length
    )
      return
    let total = 0
    for (const n of d.levels) {
      if (!valid(n, d.wave + 1)) return
      total += n
    }
    const limit = d.wave + Number(!d.pending)
    if (total > 3 * limit) return
    const restored = new Arsenal(d.seed)
    restored.wave = d.wave
    restored.rolls = d.rolls
    restored.health = d.health
    restored.levels = d.levels.slice()
    restored.last = d.last.slice()
    restored.tally()
    if (
      restored.counts.some((n) => n > limit) ||
      restored.buff.shield > 0.400001 ||
      restored.buff.crit > 0.500001 ||
      restored.buff.columns > 2
    )
      return
    if (d.pending) restored.draw()
    Object.assign(this, restored)
    return true
  }
}
