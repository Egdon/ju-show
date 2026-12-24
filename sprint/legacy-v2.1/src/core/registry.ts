import { modes, type ModeId, type Pack } from './types'
export type Packs = Partial<Record<ModeId, Pack>>
export class Registry {
  private pending = new Map<ModeId, Promise<Pack>>()
  constructor(
    readonly packs: Packs,
    readonly api?: any,
  ) {}
  async open(id: ModeId): Promise<Pack> {
    if (!modes.includes(id)) throw Error('Invalid entry')
    const current = this.packs[id]
    if (current) return current
    if (!this.pending.has(id)) {
      this.pending.set(
        id,
        new Promise<Pack>((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Package timed out')), 12000)
          const done = () => {
            clearTimeout(timer)
            const pack = this.packs[id]
            if (!pack?.create) reject(Error('Invalid package ' + id))
            else resolve(pack)
          }
          const fail = (err: unknown) => {
            clearTimeout(timer)
            reject(err)
          }
          try {
            if (this.api?.loadSubpackage) this.api.loadSubpackage({ name: 'pkg-' + id, success: done, fail })
            else fail(Error('Unsupported host'))
          } catch (e) {
            fail(e)
          }
        }).finally(() => this.pending.delete(id)),
      )
    }
    return this.pending.get(id)!
  }
}
