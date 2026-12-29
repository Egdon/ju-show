import { RewardGate } from '../reward'
import { resetStats, type SaveDataV2 } from './save'
import type { Platform } from '../world/assets'
export type Result = 'earned' | 'skipped' | 'unavailable'
export type Placement = 'revive' | 'triple' | 'offline' | 'power' | 'draft-all' | 'draft-reroll' | 'ultimate'
export const simulationSeconds = 1.5
declare const PRODUCTION_BUILD: boolean
const development = typeof PRODUCTION_BUILD === 'undefined' || !PRODUCTION_BUILD
export class RewardGateV2 {
  readonly demo: boolean
  private readonly native: RewardGate
  readonly configured: boolean
  private token = 0
  private pending?: { id: number; done: (result: Result) => void }
  elapsed = 0
  constructor(
    api: any,
    readonly host: Platform,
    unit = '',
    readonly verification?: (placement: Placement, token: string) => string | undefined,
  ) {
    this.demo = development && (host === 'web' || !unit.trim())
    this.configured = !!unit.trim() || this.demo
    this.native = new RewardGate(api, host, unit)
  }
  get available() {
    return this.demo || this.native.available
  }
  get active() {
    return !!this.pending
  }
  get simulated() {
    return this.active && this.demo
  }
  play(place: Placement): Promise<Result> {
    if (this.pending || !this.available) return Promise.resolve('unavailable')
    const id = ++this.token
    this.elapsed = 0
    return new Promise((resolve) => {
      const done = (result: Result) => {
        if (this.pending?.id !== id) return
        this.pending = undefined
        resolve(result)
      }
      this.pending = { id, done }
      if (!this.demo) {
        try {
          const token = place + '-' + Date.now() + '-' + id
          this.native.play(this.verification?.(place, token)).then(done, () => done('unavailable'))
        } catch {
          done('unavailable')
        }
      }
    })
  }
  tick(seconds: number) {
    if (!this.simulated) return
    this.elapsed += Math.max(0, seconds)
    if (this.elapsed >= simulationSeconds - 1e-8) this.pending?.done('earned')
  }
  cancel() {
    this.pending?.done('skipped')
    this.native.cancel()
  }
  dispose() {
    this.cancel()
    this.native.dispose()
  }
}
export class InterstitialGate {
  private busy = false
  private terminate?: () => void
  private active: any
  constructor(
    private readonly api: any,
    private readonly unit: string,
    private readonly boot = Date.now(),
  ) {}
  eligible(save: SaveDataV2, stage: number, now = Date.now()) {
    const stats = save.adStats
    return (
      !!this.unit &&
      !this.busy &&
      stage > 3 &&
      now - this.boot >= 180000 &&
      now - stats.lastRewardAt >= 90000 &&
      now - stats.lastInterstitialAt >= 120000
    )
  }
  async tryShow(save: SaveDataV2, stage: number, now = Date.now()) {
    if (!this.eligible(save, stage, now)) return 'cooldown'
    this.busy = true
    let ad: any
    let shown = false
    let failed = false
    try {
      ad = this.active = this.active ?? this.api?.createInterstitialAd?.({ adUnitId: this.unit })
      if (!ad?.show) return 'err'
      const subscribes = typeof ad.onClose === 'function'
      let stop: () => void = () => {},
        closed: () => void = () => {}
      let timer: ReturnType<typeof setTimeout> | undefined
      let settled = false
      try {
        const ok = await new Promise<boolean>((resolve) => {
          const done = (value: boolean) => {
            if (settled) return
            settled = true
            if (timer !== undefined) clearTimeout(timer)
            resolve(value)
          }
          stop = () => done(false)
          closed = () => done(true)
          this.terminate = stop
          timer = setTimeout(stop, 8000)
          if (subscribes) ad.onClose(closed)
          ad.onError?.(stop)
          if (settled) return
          // Some hosts never settle show() on early dismissal or error.
          // Neither the watchdog nor the native callback depends on it.
          Promise.resolve(ad.show()).then(() => {
            if (settled) return
            shown = true
            if (!subscribes) return closed()
            clearTimeout(timer)
            timer = setTimeout(stop, 90000)
          }, stop)
        })
        if (!ok) {
          failed = !shown
          return 'err'
        }
        resetStats(save, now)
        save.adStats.interstitialToday++
        save.adStats.lastInterstitialAt = now
        return 'shown'
      } finally {
        settled = true
        if (timer !== undefined) clearTimeout(timer)
        this.terminate = undefined
        try {
          ad.offClose?.(closed)
        } catch {}
        try {
          ad.offError?.(stop)
        } catch {}
      }
    } catch {
      failed = !shown
      return 'err'
    } finally {
      this.busy = false
      if (failed && ad && this.active === ad) {
        try {
          void Promise.resolve(ad.load?.()).catch(() => {})
        } catch {}
      }
    }
  }
  dispose() {
    this.terminate?.()
    try {
      this.active?.destroy?.()
    } catch {}
    this.active = undefined
  }
}
