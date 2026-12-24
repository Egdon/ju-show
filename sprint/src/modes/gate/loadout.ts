// A second flavour contributes a staggered volley, never an involuntary swap.
// Element resonance requires two *different* sources, not two copies of a pickup.
export class Loadout {
  primary = 0
  linked = -1
  auxiliary = -1
  rune = -1
  boost = 0
  private collection = 1
  get resonance() {
    const elements = [0, 0, 0]
    for (const slot of [
      this.primary === 0 ? -1 : this.primary % 3,
      this.auxiliary,
      this.rune,
      this.linked < 1 ? -1 : this.linked % 3,
    ]) {
      if (slot >= 0 && ++elements[slot] === 2) return slot
    }
    return -1
  }
  get frequency() {
    return this.linked >= 0 ? 5 + this.linked : 0
  }
  primaryDrop(kind: number, box = false) {
    if (this.collection & (1 << kind)) {
      // An earlier-tier box cannot demote the active item on another wave.
      // A repeat restores its link or upgrades an already active volley.
      if (box && kind > this.primary) {
        this.linked = this.primary
        this.primary = kind
      } else if (kind !== this.primary) this.linked = kind
      this.boost = Math.min(10, this.boost + 1)
      return
    }
    this.collection |= 1 << kind
    if (!this.primary || (box && kind > this.primary)) {
      if (this.primary || this.linked < 0) this.linked = this.primary
      this.primary = kind
    } else this.linked = kind
  }
  extra(shot: number) {
    if (!this.frequency || shot % this.frequency) return -1
    const side = this.collection & ~(1 << this.primary)
    if (!side) return -1
    let index = shot / this.frequency - 1
    const count = (side & 1) + ((side >> 1) & 1) + ((side >> 2) & 1) + ((side >> 3) & 1)
    index %= count
    for (let i = 0; i < 4; i++) {
      const kind = (this.linked + i) % 4
      if (side & (1 << kind) && index-- === 0) return kind
    }
    return -1
  }
  save() {
    return [this.primary, this.linked, this.auxiliary, this.rune, this.boost, this.collection]
  }
  restore(v: unknown) {
    if (
      !Array.isArray(v) ||
      v.length !== 6 ||
      !(v[5] & 1) ||
      !(v[5] & (1 << v[0])) ||
      v[1] === v[0] ||
      (v[1] >= 0 && !(v[5] & (1 << v[1]))) ||
      v.some(
        (n, i) => !Number.isInteger(n) || n < (i === 0 || i >= 4 ? 0 : -1) || n > [3, 3, 2, 2, 10, 15][i],
      )
    )
      return false
    ;[this.primary, this.linked, this.auxiliary, this.rune, this.boost, this.collection] = v
    return true
  }
}
