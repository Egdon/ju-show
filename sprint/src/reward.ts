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
  let version: unknown
  try {
    version = api.getAppBaseInfo?.()?.SDKVersion
  } catch {}
  if (typeof version !== 'string' || !version) version = api.getSystemInfoSync?.()?.SDKVersion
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

const wxRetryDelays = [3_000, 10_000, 30_000, 60_000] as const

// Single owner for the app lifetime. Only the host knows which run may be rescued.
export class RewardGate {
  private ad?: Video
  private ready = false
  private epoch = 0
  private retryTimer?: ReturnType<typeof setTimeout>
  private retryCount = 0
  private fallbackBlocked = false
  private onPlayLoad?: () => void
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

  private clearRetry() {
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer)
      this.retryTimer = undefined
    }
  }

  private scheduleReload() {
    if (
      this.target !== 'wx' ||
      !this.ad ||
      this.ready ||
      this.finish ||
      this.retryTimer !== undefined ||
      typeof this.ad.load !== 'function'
    ) {
      return
    }
    const delay = wxRetryDelays[Math.min(this.retryCount, wxRetryDelays.length - 1)]
    this.retryCount++
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      this.preload()
    }, delay)
  }

  private loaded: Listener = (event) => {
    if (event?.useFallbackSharePage) {
      this.fallbackBlocked = true
      return this.error()
    }
    this.fallbackBlocked = false
    this.clearRetry()
    this.retryCount = 0
    if (!this.ad) return
    if (!this.finish) this.ready = true
    else this.onPlayLoad?.()
  }

  private error = () => {
    this.epoch++
    this.ready = false
    this.onPlayLoad = undefined
    this.finish?.('unavailable')
    this.scheduleReload()
  }

  private preload() {
    const ad = this.ad
    if (!ad || this.finish || typeof ad.load !== 'function') return
    const epoch = ++this.epoch
    try {
      ad.load().then(
        () => {
          if (this.epoch === epoch && (this.target !== 'wx' || !this.fallbackBlocked)) this.loaded()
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
    if (!ad || this.finish) return Promise.resolve('unavailable')
    const needsLoad = !this.ready
    if (needsLoad && (this.target !== 'wx' || this.fallbackBlocked || typeof ad.load !== 'function')) {
      return Promise.resolve('unavailable')
    }
    this.ready = false
    this.clearRetry()
    if (needsLoad) this.retryCount = 0
    this.epoch++
    return new Promise<Result>((resolve) => {
      let requested = false,
        shown = false,
        retriedShow = needsLoad,
        closeBound = false
      let verdict: 'earned' | 'skipped' | undefined
      const finish = (result: Result, didClose = false) => {
        if (this.finish !== finish) return
        this.finish = undefined
        this.onPlayLoad = undefined
        clearTimeout(timer)
        if (closeBound) {
          closeBound = false
          try {
            ad.offClose?.(close)
          } catch {
            /* The identity guard invalidates old listeners. */
          }
        }
        resolve(result)
        if (didClose && this.target === 'tt') this.preload()
        else if (!didClose && result === 'unavailable' && this.target === 'wx') this.scheduleReload()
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

      const showNow = () => {
        if (this.finish !== finish) return
        try {
          if (!closeBound) {
            ad.onClose(close)
            closeBound = true
          }
          if (this.finish !== finish) return
          if (verification && ad.setServerSideVerificationData)
            ad.setServerSideVerificationData({ customData: verification })
        } catch {
          finish('unavailable')
          return
        }
        requested = true
        const retryOrFail = () => {
          if (this.finish !== finish) return
          if (
            this.target === 'wx' &&
            !retriedShow &&
            !verdict &&
            !this.fallbackBlocked &&
            typeof ad.load === 'function'
          ) {
            retriedShow = true
            requested = false
            loadThenShow()
            return
          }
          finish('unavailable')
        }
        try {
          ad.show().then(() => {
            if (this.finish !== finish) return
            shown = true
            if (verdict) return finish(verdict, true)
            clearTimeout(timer)
            timer = setTimeout(expire, 120_000)
          }, retryOrFail)
        } catch {
          retryOrFail()
        }
      }

      const loadThenShow = () => {
        if (this.finish !== finish) return
        let confirmedLoad = false
        this.onPlayLoad = () => {
          confirmedLoad = true
        }
        try {
          ad.load().then(
            () => {
              if (this.finish !== finish) return
              this.onPlayLoad = undefined
              if (!confirmedLoad || this.fallbackBlocked) return finish('unavailable')
              showNow()
            },
            () => finish('unavailable'),
          )
        } catch {
          finish('unavailable')
        }
      }

      if (needsLoad) loadThenShow()
      else showNow()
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
    this.fallbackBlocked = false
    this.onPlayLoad = undefined
    this.clearRetry()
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
