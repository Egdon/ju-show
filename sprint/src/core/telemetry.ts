export const events = [
  'boot_perf',
  'subpkg_load',
  'stage_start',
  'stage_progress_75',
  'stage_end',
  'powerup_use',
  'ad_offer',
  'ad_click',
  'ad_result',
  'interstitial_try',
  'city_upgrade',
  'offline_claim',
  'share_trigger',
  'mem_warning',
] as const
export type EventName = (typeof events)[number]
export type Values = Record<string, string | number | boolean>
export class Telemetry {
  readonly recent: { id: EventName; data: Values }[] = []
  constructor(
    private readonly api?: any,
    private readonly bootScene?: number,
  ) {}
  boot(costTime: number) {
    if (!this.bootScene || !Number.isSafeInteger(this.bootScene) || this.bootScene < 1) return
    try {
      this.api?.reportScene?.({ sceneId: this.bootScene, costTime, fail: () => {} })
    } catch {}
  }
  emit(id: EventName, data: Values) {
    this.recent.push({ id, data })
    if (this.recent.length > 64) this.recent.shift()
    try {
      this.api?.reportEvent?.(id, data)
    } catch {
      /* optional on preview hosts */
    }
  }
}
