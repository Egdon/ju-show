type Target = 'web' | 'wx' | 'tt'
type Result = 'earned' | 'skipped' | 'unavailable'
type Notice = { useFallbackSharePage?: boolean; isEnded?: boolean; count?: number }
type Listener = (event?: Notice) => void
interface Video {
  onLoad(listener: Listener): void
  onError(listener: Listener): void
  onClose(listener: Listener): void
  offLoad?(listener: Listener): void
  offError?(listener: Listener): void
  offClose?(listener: Listener): void
  setServerSideVerificationData?(info: { customData: string }): void
  load(): Promise<unknown>
  show(): Promise<unknown>
  destroy?(): void | Promise<void>
}

// Reject versions which cannot explicitly confirm completion. Older WX releases
// have no share fallback and do not need the newer creation parameter.
function wxOptions(api: any, adUnitId: string) {
  const version = api.getSystemInfoSync?.()?.SDKVersion
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return
  const [major, minor, patch] = version.split('.').map(Number)
  if (major < 2 || (major === 2 && minor < 1)) return
  if (major > 3 || (major === 3 && (minor > 7 || (minor === 7 && patch >= 7)))) {
    return { adUnitId, disableFallbackSharePage: true }
  }
  return { adUnitId }
}

function complete(target: Target, event?: Notice) {
  if (!event || event.useFallbackSharePage) return false
  if (target === 'tt' && event.count !== undefined) {
    return Number.isSafeInteger(event.count) && event.count > 0
  }
  return event.isEnded === true
}

// Single owner for the app lifetime. Only the host knows which run may be rescued.
export class RewardGate {
  private ad?: Video
  private ready = false
  private epoch = 0
  private finish?: (result: Result, closed?: boolean) => void

  constructor(
    api: any,
    private readonly target: Target,
    unit: string,
  ) {
    if ((target !== 'wx' && target !== 'tt') || typeof unit !== 'string' || !unit.trim()) return
    try {
      const adUnitId = unit.trim()
      const options = target === 'wx' ? wxOptions(api, adUnitId) : { adUnitId }
      if (!options || typeof api?.createRewardedVideoAd !== 'function') return
      const ad: Video = api.createRewardedVideoAd(options)
      if (!ad) return
      this.ad = ad
      if (typeof ad.onClose !== 'function' || typeof ad.show !== 'function') {
        this.dispose()
        return
      }
      ad.onError(this.error)
      ad.onLoad(this.loaded)
      // WX loads automatically on creation and after a close. TT requires load().
      if (target === 'tt') this.preload()
    } catch {
      this.dispose()
    }
  }

  get available(): boolean {
    return !!this.ad && this.ready && !this.finish
  }

  private loaded: Listener = (event) => {
    if (event?.useFallbackSharePage) return this.error()
    if (this.ad && !this.finish) this.ready = true
  }

  private error = () => {
    this.epoch++
    this.ready = false
    this.finish?.('unavailable')
  }

  private preload() {
    const ad = this.ad
    if (!ad) return
    const epoch = ++this.epoch
    try {
      ad.load().then(
        () => {
          if (this.epoch === epoch) this.loaded()
        },
        () => {
          if (this.epoch === epoch) this.error()
        },
      )
    } catch {
      this.error()
    }
  }

  play(verification?: string): Promise<Result> {
    const ad = this.ad
    if (!ad || !this.available) return Promise.resolve('unavailable')
    this.ready = false
    this.epoch++
    return new Promise<Result>((resolve) => {
      let requested = false,
        shown = false
      let verdict: 'earned' | 'skipped' | undefined
      const finish = (result: Result, didClose = false) => {
        if (this.finish !== finish) return
        this.finish = undefined
        clearTimeout(timer)
        try {
          ad.offClose?.(close)
        } catch {
          /* The identity guard invalidates old listeners. */
        }
        resolve(result)
        if (didClose && this.target === 'tt') this.preload()
      }
      // A resolved show only confirms presentation. A positive onClose is also
      // required, and must belong to this particular play, in either event order.
      const close: Listener = (event) => {
        if (!requested || verdict || this.finish !== finish) return
        verdict = complete(this.target, event) ? 'earned' : 'skipped'
        if (shown) finish(verdict, true)
      }
      const expire = () => finish('unavailable')
      let timer = setTimeout(expire, 15_000)
      this.finish = finish
      try {
        ad.onClose(close)
        if (this.finish !== finish) return
        if (verification && ad.setServerSideVerificationData)
          ad.setServerSideVerificationData({ customData: verification })
        requested = true
        ad.show().then(
          () => {
            if (this.finish !== finish) return
            shown = true
            if (verdict) return finish(verdict, true)
            clearTimeout(timer)
            timer = setTimeout(expire, 120_000)
          },
          () => finish('unavailable'),
        )
      } catch {
        finish('unavailable')
      }
    })
  }

  // Scene invalidation only. Playing a native video can itself trigger onHide.
  cancel(): void {
    this.finish?.('skipped')
  }

  dispose(): void {
    const ad = this.ad
    this.ad = undefined
    this.epoch++
    this.ready = false
    this.cancel()
    if (!ad) return
    try {
      ad.offLoad?.(this.loaded)
    } catch {
      /* Already detached. */
    }
    try {
      ad.offError?.(this.error)
    } catch {
      /* Already detached. */
    }
    try {
      void Promise.resolve(ad.destroy?.()).catch(() => {})
    } catch {
      /* Already destroyed. */
    }
  }
}
