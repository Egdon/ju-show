import { RewardGate } from '../reward'
import { resetStats, type SaveDataV2 } from './save'
import type { Platform } from '../world/assets'
export type Result = 'earned' | 'skipped' | 'unavailable'
export type Placement = 'revive' | 'triple' | 'offline' | 'power'
export const simulationSeconds = 1.5
export class RewardGateV2 {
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
    this.configured = host === 'web' || !!unit.trim()
    this.native = new RewardGate(api, host, unit)
  }
  get available() {
    return this.host === 'web' || this.native.available
  }
  get active() {
    return !!this.pending
  }
  get simulated() {
    return this.active && this.host === 'web'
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
      if (this.host !== 'web') {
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
    try {
      const ad = (this.active = this.active ?? this.api?.createInterstitialAd?.({ adUnitId: this.unit }))
      if (!ad?.show) return 'err'
      await ad.show()
      resetStats(save, now)
      save.adStats.interstitialToday++
      save.adStats.lastInterstitialAt = now
      return 'shown'
    } catch {
      return 'err'
    } finally {
      this.busy = false
    }
  }
  dispose() {
    try {
      this.active?.destroy?.()
    } catch {}
    this.active = undefined
  }
}
