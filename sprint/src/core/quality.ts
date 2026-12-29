import type { Quality } from './types'
function parseMemoryMb(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN
  if (value === null || value === undefined) return Number.NaN
  const text = String(value).trim()
  if (!text) return Number.NaN
  const parsed = Number.parseFloat(text)
  if (!Number.isFinite(parsed)) return Number.NaN
  return /\bgb\b/i.test(text) ? parsed * 1024 : parsed
}
function iosQuality(info: any, ram: number): Quality {
  const model = String(info.model ?? '')
  const iphoneId = /iPhone(\d+),/i.exec(model)
  if (iphoneId) {
    const gen = Number(iphoneId[1])
    if (gen >= 13) return 'high'
    if (gen <= 10) return 'low'
    return ram >= 5500 ? 'high' : 'med'
  }
  const ipadId = /iPad(\d+),/i.exec(model)
  if (ipadId) {
    const gen = Number(ipadId[1])
    if (gen >= 13) return 'high'
    if (gen <= 7) return 'low'
    return 'med'
  }
  const iphoneName = /\biPhone\s*(\d+)/i.exec(model)
  if (iphoneName) {
    const gen = Number(iphoneName[1])
    if (gen >= 12) return 'high'
    if (gen <= 8) return 'low'
    return 'med'
  }
  if (ram >= 5500) return 'high'
  const dpr = Number(info.pixelRatio) || 1
  const sw = Number(info.screenWidth || info.windowWidth) || 0
  const sh = Number(info.screenHeight || info.windowHeight) || 0
  const longPx = Math.max(sw, sh) * dpr
  const shortPx = Math.min(sw, sh) * dpr
  if (longPx > 0) {
    if ((dpr >= 3 && longPx >= 2500) || (shortPx >= 1536 && longPx >= 2200)) return 'high'
    if (longPx < 1600) return 'low'
  }
  return 'med'
}
export function benchmark(info: any = {}): Quality {
  const lv = Number(info.modelLevel)
  if (lv === 3) return 'low'
  if (lv === 1) return 'high'
  if (lv === 2) return 'med'
  const ram = parseMemoryMb(info.memorySize)
  if (ram > 0 && ram < 2700) return 'low'
  const value = Number(info.benchmarkLevel)
  if (value > 0) return value <= 10 ? 'low' : value < 23 ? 'med' : 'high'
  const platform = String(info.platform ?? '').toLowerCase()
  const system = String(info.system ?? '').toLowerCase()
  const model = String(info.model ?? '')
  if (platform === 'ios' || system.startsWith('ios') || /\b(iphone|ipad)\b/i.test(model)) {
    return iosQuality(info, ram)
  }
  return 'med'
}
export function chooseQuality(api: any): Promise<Quality> {
  if (!api) return Promise.resolve('high')
  const sys = (() => {
    try {
      const dev = api.getDeviceInfo?.() || {}
      const win = api.getWindowInfo?.() || {}
      if (Object.keys(dev).length || Object.keys(win).length) return { ...win, ...dev }
      return api.getSystemInfoSync?.() || {}
    } catch {
      return {}
    }
  })()
  if (!api.getDeviceBenchmarkInfo || sys.modelLevel) return Promise.resolve(benchmark(sys))
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(benchmark(sys)), 360)
    const done = (r: any) => {
      clearTimeout(timer)
      resolve(benchmark({ ...sys, ...r }))
    }
    try {
      const r = api.getDeviceBenchmarkInfo({ success: done, fail: () => done({}) })
      if (r?.modelLevel) done(r)
    } catch {
      done({})
    }
  })
}
export const maxWidth: Record<Quality, number> = { low: 540, med: 850, high: 1920 }
export function pixelScale(width: number, height: number, ratio: number, quality: Quality) {
  return Math.min(
    maxWidth[quality] / width,
    (quality === 'low' ? 1210 : quality === 'med' ? 1710 : 2560) / height,
    ratio,
  )
}

// All clock inputs are milliseconds. A single late callback should not turn
// into a large movement step. Continuous slow rendering still follows wall
// time, with a separate 100ms safety cap for pathological pauses.
export class TimeBank {
  private debt = 0
  private late = false
  get owedMs() {
    return this.debt
  }
  reset() {
    this.debt = 0
    this.late = false
  }
  advance(rawMs: number) {
    if (!Number.isFinite(rawMs) || rawMs <= 0) return 0
    const spike = rawMs > 41
    if (spike && !this.late) {
      this.late = true
      const normal = 1000 / 30
      const admitted = Math.min(rawMs, normal + 104)
      const deferred = Math.min(104 - this.debt, admitted - normal)
      this.debt += deferred
      // When the bank is full, process the overflow in the host's ordinary
      // substeps. Repeated jitter must not permanently slow the game.
      return Math.min(100, admitted - deferred)
    }
    this.late = spike
    const step = Math.min(100, rawMs)
    const extra = Math.min(4, this.debt, 100 - step)
    this.debt -= extra
    return step + extra
  }
}

// Advance a deadline rather than resetting it at each accepted callback.
// Supports explicit targetFps (e.g. 60/90/120 on high-refresh H5 displays)
// while defaulting to 30/60 when omitted.
export class FramePacer {
  private previous?: number
  private due = 0
  private period = 0
  reset() {
    this.previous = undefined
  }
  sample(timestamp: number, capped: boolean, targetFps?: number): number | undefined {
    if (!Number.isFinite(timestamp)) return
    const hz = targetFps && targetFps > 0 ? Math.max(15, Math.min(165, targetFps)) : capped ? 30 : 60
    const period = 1000 / hz
    if (this.previous === undefined || timestamp < this.previous) {
      this.previous = timestamp
      this.period = period
      this.due = timestamp + period
      return 0
    }
    if (period !== this.period) {
      this.period = period
      this.due = this.previous + period
    }
    if (timestamp + 1 < this.due) return
    const elapsed = timestamp - this.previous
    this.previous = timestamp
    this.due += period
    if (this.due <= timestamp + 1) this.due = timestamp + period
    return elapsed
  }
}

// Estimate the underlying panel cadence from raw rAF callbacks. The lower
// quartile tolerates occasional missed vblanks without mistaking them for
// a monitor change; very fast panels use an integer number of refreshes.
const panelRates = [60, 72, 75, 90, 100, 120, 144, 165, 180, 200, 240]
export class DisplayRefresh {
  private last?: number
  private samples = 0
  private readonly intervals = new Float32Array(18)
  private rate = 60
  get target() {
    return this.rate / Math.ceil(this.rate / 165)
  }
  get relaxed() {
    return this.rate / Math.round(this.rate / 60)
  }
  reset() {
    this.last = undefined
    this.samples = 0
  }
  observe(timestamp: number) {
    if (!Number.isFinite(timestamp)) return this.target
    if (this.last === undefined || timestamp <= this.last) {
      this.last = timestamp
      return this.target
    }
    const dt = timestamp - this.last
    this.last = timestamp
    if (dt < 4 || dt > 30) {
      this.samples = 0
      return this.target
    }
    this.intervals[this.samples++] = dt
    if (this.samples === this.intervals.length) {
      this.intervals.sort()
      const measured = 1000 / this.intervals[this.samples >> 2]
      let rate = 60
      for (const hz of panelRates) if (Math.abs(hz - measured) < Math.abs(rate - measured)) rate = hz
      this.rate = rate
      this.samples = 0
    }
    return this.target
  }
}

// This controls only the WebGL backing-store density. Never alter the
// selected model tier, input coordinates or the HUD's pixel ratio.
const density = [1, 0.84, 0.7] as const
export class RenderDensity {
  private step = 0
  private lockMs = 0
  private healthy = 0
  private elapsed = 0
  private work = 0
  private frames = 0
  private slow = 0
  get factor() {
    return density[this.step]
  }
  private clear() {
    this.elapsed = this.work = this.frames = this.slow = 0
  }
  interrupt() {
    this.healthy = 0
    this.clear()
  }
  pressure() {
    this.interrupt()
    this.step = density.length - 1
    this.lockMs = 6000
  }
  observe(frameMs: number, workMs: number, quality: Quality, targetFps?: number) {
    if (!Number.isFinite(frameMs + workMs) || frameMs <= 0 || workMs < 0) return
    const budget = 1000 / (targetFps && targetFps > 0 ? targetFps : quality === 'low' ? 30 : 60)
    const sample = Math.min(frameMs, 100)
    this.lockMs = Math.max(0, this.lockMs - sample)
    this.elapsed += sample
    this.work += Math.min(workMs, 100)
    this.frames++
    // CPU work includes submission. Wall time also catches GPU overload.
    if (workMs > budget * 0.84 || frameMs > budget * 1.4) this.slow++
    if (this.elapsed < 900 || this.frames < 10) return
    const pressure = this.slow / this.frames
    const idle =
      pressure < 0.08 && this.work / this.frames < budget * 0.58 && this.elapsed / this.frames < budget * 1.13
    this.healthy = idle ? this.healthy + 1 : 0
    this.clear()
    if (this.lockMs > 0) return
    if (pressure >= 0.27 && this.step < density.length - 1) {
      this.step++
      this.healthy = 0
      this.lockMs = 2200
    } else if (this.healthy >= 4 && this.step > 0) {
      this.step--
      this.healthy = 0
      this.lockMs = 2200
    }
  }
}
