import type { Quality } from './types'
export function benchmark(info: any = {}): Quality {
  const lv = Number(info.modelLevel)
  if (lv === 3) return 'low'
  if (lv === 1) return 'high'
  if (lv === 2) return 'med'
  const ram = Number(info.memorySize)
  if (ram > 0 && ram < 2700) return 'low'
  const value = Number(info.benchmarkLevel)
  if (value > 0) return value <= 10 ? 'low' : value < 23 ? 'med' : 'high'
  return 'med'
}
export function chooseQuality(api: any): Promise<Quality> {
  if (!api) return Promise.resolve('high')
  const sys = (() => {
    try {
      return api.getDeviceInfo?.() || api.getSystemInfoSync?.() || {}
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
export const maxWidth: Record<Quality, number> = { low: 540, med: 850, high: 1440 }
export function pixelScale(width: number, height: number, ratio: number, quality: Quality) {
  return Math.min(
    maxWidth[quality] / width,
    (quality === 'low' ? 1210 : quality === 'med' ? 1710 : 2350) / height,
    ratio,
  )
}
