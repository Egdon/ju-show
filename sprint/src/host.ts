import { Game, parseEntry, type Port } from './game'
import { renderView } from './view'
import { SoundBoard } from './sound'
import { AssetBank, type Platform, type Catalog } from './world/assets'
import { WorldRenderer, measures } from './world/render'
import { Registry, type Packs } from './core/registry'
import { clearRetryLayouts } from './core/config'
import { chooseQuality, maxWidth, FramePacer, TimeBank, RenderDensity, type DisplayRefresh } from './core/quality'
import { key, legacyKey, loadSave } from './core/save'
import { RewardGateV2, InterstitialGate } from './core/ad-manager'
import { Telemetry } from './core/telemetry'
import { modes, type Point, type Quality } from './core/types'
import { dict } from './core/copy'
import { campaign } from './campaign/director'
export type Viewport = {
  width: number
  height: number
  dpr: number
  top: number
  bottom: number
  side?: number
  cap?: { top: number; bottom: number; left: number; right: number }
}
// Keep both full-bleed canvases on the same optical center. Only the usable
// control area is inset. Values are CSS pixels, not backing-store pixels.
export function safeWebViewport(v: Viewport, style: Pick<CSSStyleDeclaration, 'getPropertyValue'>): Viewport {
  const read = (side: string) => {
    const n = Number.parseFloat(style.getPropertyValue('--safe-' + side))
    return Number.isFinite(n) ? n : 0
  }
  const border = Math.min(v.height * 0.16, Math.max(0, v.top, v.bottom, read('top'), read('bottom')))
  const side = Math.min(v.width * 0.15, Math.max(0, read('left'), read('right')))
  return { ...v, top: border, bottom: border, side }
}
export function shouldCancel(
  active: number | undefined,
  event?: { pointerId?: number; changedTouches?: ArrayLike<{ identifier?: number }> },
) {
  if (active === undefined) return false
  if (event?.pointerId != null) return event.pointerId === active
  const list = event?.changedTouches
  if (!list?.length) return true
  return Array.from(list).some((p) => p.identifier == null || p.identifier === active)
}
function localViewport(api: any): Viewport {
  const i = api.getWindowInfo?.() || api.getSystemInfoSync?.() || {}
  const width = i.windowWidth || i.screenWidth || 360,
    height = i.windowHeight || i.screenHeight || 640
  const top = Math.max(0, i.safeArea?.top || i.statusBarHeight || 0)
  let cap: Viewport['cap']
  try {
    const rect = api.getMenuButtonBoundingClientRect?.()
    if (rect?.bottom && rect.bottom < height * 0.24) {
      cap = {
        top: Number(rect.top) || 0,
        bottom: Number(rect.bottom),
        left: Number(rect.left) || 0,
        right: Number(rect.right) || 0,
      }
    }
  } catch {
    /* no native capsule */
  }
  return {
    width,
    height,
    dpr: i.pixelRatio || 1,
    top,
    bottom: Math.max(0, height - (i.safeArea?.bottom || height)),
    ...(cap ? { cap } : {}),
  }
}
export function layout(v: Viewport) {
  const width = Math.max(1, v.width),
    height = Math.max(1, v.height)
  let top = Math.min(v.top, height * 0.22)
  const bottom = Math.min(v.bottom, height * 0.16)
  const side = Math.min(width * 0.15, Math.max(0, v.side || 0))
  let k = Math.min((width - 2 * side) / 720, (height - top - bottom) / 1280)
  let y = top + (height - top - bottom - 1280 * k) / 2
  // Only shift down if the top-right HUD (logical y >= 14) would collide with
  // the native capsule; tall modern screens clear it via natural vertical slack.
  if (v.cap?.bottom && v.cap.bottom < height * 0.24 && y + 14 * k < v.cap.bottom + 3) {
    top = Math.min(height * 0.22, Math.max(top, v.cap.bottom + 3 - 14 * k))
    k = Math.min((width - 2 * side) / 720, (height - top - bottom) / 1280)
    y = top + (height - top - bottom - 1280 * k) / 2
  }
  const ratio = Math.min(2.5, Math.max(1, v.dpr), (width > height ? 2880 : 1152) / width, 2400 / height)
  return {
    width,
    height,
    ratio,
    scale: k,
    side,
    spare: Math.max(0, (height - top - bottom) / (2 * k) - 640),
    x: (width - 720 * k) / 2,
    y,
    cap: v.cap,
  }
}
export function decodeQuery(q: string) {
  const result: Record<string, string> = Object.create(null)
  for (const pair of q.replace(/^[?#]/, '').split('&')) {
    const [name, value, ...more] = pair.split('=')
    if (!['stage', 'level', 'mode', 'track', 'channel', 'seed', 'prov'].includes(name)) continue
    if (result[name] !== undefined || more.length || !value || value.length > 18) return {}
    try {
      result[name] = decodeURIComponent(value)
    } catch {
      return {}
    }
  }
  return result
}
type Options = {
  canvas: any
  api?: any
  target: Platform
  packs: Packs
  assets: Catalog
  sceneId?: number
  unit?: string
  interstitial?: string
  viewport?: () => Viewport
  inputCanvas?: any
  present?: (c: any) => void
  refresh?: DisplayRefresh
  verification?: (placement: string, token: string) => string | undefined
}
export function mount(options: Options) {
  const { canvas, api, target, present } = options,
    web = target === 'web',
    input = options.inputCanvas || canvas
  const layered = web && !present
  const c: CanvasRenderingContext2D = canvas.getContext('2d', { alpha: layered })
  const assets = new AssetBank(options.assets, api)
  const packs = new Registry(options.packs, api)
  const ads = new RewardGateV2(api, target, options.unit, options.verification)
  const interstitial = new InterstitialGate(api, options.interstitial || '')
  const snd = new SoundBoard(api, target, assets.url, { streamMusic: !web })
  const telemetry = new Telemetry(api, options.sceneId)
  const startedAt = Date.now()
  const pace = new FramePacer(),
    refresh = options.refresh,
    bank = new TimeBank(),
    density = new RenderDensity()
  const blitRect = { dx: 0, dy: 0, dw: 0, dh: 0 }
  const measureTime =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? () => performance.now()
      : Date.now
  let gcTimer: ReturnType<typeof setTimeout> | undefined
  let preferredFps = 0
  function interrupt() {
    pace.reset()
    refresh?.reset()
    bank.reset()
    density.interrupt()
  }
  let loadOwner = 0,
    upgrading = false,
    pendingResize = false
  let hidden = false,
    disposed = false,
    pause = false,
    interstitialActive = false,
    active: number | undefined
  let game: Game,
    engine: WorldRenderer | undefined,
    surface: any,
    tried = false,
    tier: Quality = 'high'
  let size = layout({ width: 360, height: 640, dpr: 1, top: 0, bottom: 0 }),
    worldRatio = size.ratio,
    view = measures(size)
  let x0 = 0,
    y0 = 0
  const handlers: (() => void)[] = []
  function on(o: any, event: string, handler: (e: any) => void) {
    o.addEventListener(event, handler, { passive: false })
    handlers.push(() => o.removeEventListener(event, handler))
  }
  function sub(event: string, fn: (e: any) => any) {
    if (!api?.['on' + event]) return
    api['on' + event](fn)
    handlers.push(() => api['off' + event]?.(fn))
  }
  function audioState() {
    if (hidden || pause) snd.pause()
    else snd.resume()
  }
  function get(id: string) {
    try {
      return web ? window.localStorage.getItem(id) : api.getStorageSync?.(id)
    } catch {
      return ''
    }
  }
  const save = loadSave(get(key), get(legacyKey))
  let accepted = ''
  const port: Port = {
    host: target,
    ads,
    interstitial,
    telemetry,
    clock: Date.now,
    save(json) {
      try {
        if (web) window.localStorage.setItem(key, json)
        else if (api.setStorageSync) api.setStorageSync(key, json)
        else return false
        return true
      } catch {
        return false
      }
    },
    async enter(id) {
      const owner = ++loadOwner
      const pack = id === 'home' ? undefined : await packs.open(id)
      if (disposed || owner !== loadOwner) return
      // Feature images are stored inside the newly opened package and
      // are also needed by the Canvas2D path on devices without WebGL.
      await Promise.all([assets.featureArt(id), engine ? assets.ensure(id, game.quality) : undefined])
      if (disposed || owner !== loadOwner) return
      if (engine?.activeScene && engine.activeScene !== id) engine.retire()
      assets.transition(id, game.quality)
      return pack
    },
    music: (id) => snd.musicFor(id),
    soundSettings(o) {
      snd.settings(o.sound, o.music)
    },
    audio: (id, n, pan) => snd.play(id, n, pan),
    tempo: (value) => snd.tempo(value),
    heartbeat: (n) => snd.danger(n),
    suspend(v) {
      if (pause !== v) interrupt()
      pause = v
      audioState()
    },
    buzz(t) {
      try {
        if (web) {
          if (t === 3) navigator.vibrate?.(24)
        } else api.vibrateShort?.({ type: ['', 'light', 'medium', 'heavy'][t], fail: () => {} })
      } catch {}
    },
    async share(payload) {
      if (!web) {
        try {
          if (api.shareAppMessage) {
            api.shareAppMessage(payload)
            return 'native'
          }
        } catch {}
        return 'native'
      }
      const url = location.href.split(/[?#]/)[0] + '?' + payload.query
      try {
        await navigator.clipboard.writeText(url)
        return 'ok'
      } catch {
        return url
      }
    },
  }
  game = new Game(save, port)
  const config = web
    ? decodeQuery(location.search || location.hash)
    : (() => {
        try {
          return api?.getLaunchOptionsSync?.()?.query
        } catch {}
      })()
  const entry = parseEntry(config)
  if (entry) accepted = JSON.stringify(config)
  const forceLite = web && /(?:^|[?&#])lite=1(?:&|$)/.test(location.search + location.hash)
  function disable() {
    try {
      engine?.dispose()
    } catch {}
    if (layered) surface?.remove?.()
    surface = engine = undefined
  }
  function sceneMode() {
    return game.page === 'play' ? game.level.mode : 'home'
  }
  function layer() {
    if (forceLite || present || disposed || tried) return
    tried = true
    const candidates: Array<() => any> = web
      ? [() => document.createElement('canvas')]
      : target === 'wx'
        ? [
            () => api.createCanvas?.(),
            () => api.createOffscreenCanvas?.({ type: 'webgl', width: 4, height: 4 }),
          ]
        : [
            () => api.createOffscreenCanvas?.({ type: 'webgl', width: 4, height: 4 }),
            () => api.createCanvas?.(),
          ]
    let lastError: unknown
    for (const make of candidates) {
      let candidate: any
      try {
        candidate = make()
      } catch {
        continue
      }
      if (!candidate || candidate === canvas) continue
      try {
        surface = candidate
        tier = game.quality
        engine = new WorldRenderer(surface, assets, tier)
        engine.resolutionFactor = density.factor
        if (layered) {
          surface.id = 'world'
          surface.setAttribute('aria-hidden', 'true')
          document.body.insertBefore(surface, canvas)
        }
        return
      } catch (error) {
        lastError = error
        disable()
      }
    }
    if (lastError !== undefined) {
      console.warn('GL init:', lastError instanceof Error ? lastError.message : 'n/a')
    }
  }
  function resize() {
    cancel()
    let viewport: Viewport
    if (options.viewport) viewport = options.viewport()
    else if (web) {
      const b = input.getBoundingClientRect()
      x0 = b.left
      y0 = b.top
      viewport = { width: b.width, height: b.height, dpr: window.devicePixelRatio || 1, top: 0, bottom: 0 }
      if (window.getComputedStyle && document.documentElement)
        viewport = safeWebViewport(viewport, window.getComputedStyle(document.documentElement))
    } else viewport = localViewport(api)
    if (!viewport.width || !viewport.height) return
    const nextSize = layout(viewport)
    let nextWorldRatio = nextSize.ratio
    if (!web) {
      if (game.quality === 'low') {
        nextSize.ratio = Math.min(nextSize.ratio, maxWidth.low / nextSize.width)
        nextWorldRatio = nextSize.ratio
      } else if (game.quality === 'med') {
        nextSize.ratio = Math.min(nextSize.ratio, 2, 780 / nextSize.width)
        nextWorldRatio = Math.min(nextSize.ratio, 1.75, maxWidth.med / nextSize.width)
      } else {
        nextSize.ratio = Math.min(nextSize.ratio, 2.5, 1152 / nextSize.width, 2400 / nextSize.height)
        nextWorldRatio = Math.min(nextSize.ratio, 2, 1080 / nextSize.width, 1920 / nextSize.height)
      }
    } else if (game.quality === 'low') {
      nextSize.ratio = Math.min(nextSize.ratio, maxWidth.low / nextSize.width)
      nextWorldRatio = nextSize.ratio
    } else if (game.quality === 'high' && nextSize.width > nextSize.height) {
      nextWorldRatio = Math.min(nextSize.ratio, 1920 / nextSize.width, 1080 / nextSize.height)
    }
    const w = Math.max(1, Math.round(nextSize.width * nextSize.ratio))
    const h = Math.max(1, Math.round(nextSize.height * nextSize.ratio))
    if (
      engine &&
      game.ready &&
      game.quality !== 'low' &&
      !assets.ready(sceneMode(), game.quality) &&
      canvas.width > 1 &&
      canvas.height > 1
    ) {
      // Keep the previous rendered frame visible while higher-tier assets load.
      pendingResize = true
      draw()
      return
    }
    pendingResize = false
    size = nextSize
    worldRatio = nextWorldRatio
    view = measures(size)
    blitRect.dx = Math.round(size.ratio * (size.x + (360 - view.width * 0.5) * size.scale))
    blitRect.dy = Math.round(size.ratio * (size.y + (640 - view.height * 0.5) * size.scale))
    blitRect.dw = Math.round(view.width * size.ratio * size.scale)
    blitRect.dh = Math.round(view.height * size.ratio * size.scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    if (surface && layered) {
      const top = size.y + (640 - view.height * 0.5) * size.scale
      Object.assign(surface.style, {
        top: top + 'px',
        left: '0px',
        width: size.width + 'px',
        height: view.height * size.scale + 'px',
      })
    }
    draw()
  }
  function draw() {
    if (disposed) return
    if (engine && game.ready) {
      const id = sceneMode()
      const targetQuality = game.quality
      if (!assets.ready(id, targetQuality)) {
        if (!upgrading) {
          upgrading = true
          void assets
            .ensure(id, targetQuality)
            .catch((err) => {
              if (disposed || sceneMode() !== id || game.quality !== targetQuality) return
              console.warn('Asset upgrade fallback:', err instanceof Error ? err.message : String(err))
              if (targetQuality !== 'low') {
                const downgrade = game as Game & { fallbackQuality?: (q: Quality) => void }
                if (typeof downgrade.fallbackQuality === 'function') downgrade.fallbackQuality('low')
                else {
                  game.quality = 'low'
                  if (game.context) game.context.quality = 'low'
                }
                tier = 'low'
                pendingResize = true
                if (!assets.ready(id, 'low')) return assets.ensure(id, 'low').catch(disable)
              } else {
                disable()
              }
            })
            .finally(() => {
              upgrading = false
              if (!disposed) {
                if (pendingResize) {
                  pendingResize = false
                  resize()
                } else draw()
              }
            })
        }
        return
      }
    }
    const { ratio, scale, x, y } = size
    c.save()
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, canvas.width, canvas.height)
    c.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y)
    try {
      renderView(c, game, view, worldRatio * scale, engine, false, layered, layered ? undefined : blitRect)
    } catch (e) {
      if (!engine || !(engine.faulted || engine.awaitingHUD)) {
        c.restore()
        throw e
      }
      console.warn('Rendering fallback', String(e))
      disable()
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, canvas.width, canvas.height)
      c.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y)
      renderView(c, game, view, ratio * scale)
    }
    c.restore()
    present?.(canvas)
  }
  function point(x: number, y: number) {
    const p = { x: (x - x0 - size.x) / size.scale, y: (y - y0 - size.y) / size.scale }
    return [p, { x: 360 + (p.x - 360) / view.stretch, y: p.y }] as const
  }
  function start(id: number, x: number, y: number) {
    if (hidden || interstitialActive || !game.ready || !Number.isFinite(x + y)) return
    snd.unlock()
    const [s, p] = point(x, y)
    if (active !== undefined) {
      game.refreshOffers()
      const b = game.zone(s)
      // A secondary finger can use stock, but never launch an ad.
      if (
        b?.id.startsWith('power:') &&
        b.offer === game.offer(b.id) &&
        (b.offer === 'stock' || b.offer === 'charged')
      )
        game.activate(b.id)
      return
    }
    active = id
    game.down(s, p)
    // Submit the pressed state immediately, even when the animation driver
    // is throttled. A zero-delta repaint must not advance gameplay or audio.
    game.frameDelta = 0
    draw()
  }
  function move(id: number, x: number, y: number) {
    if (interstitialActive || active !== id || !Number.isFinite(x + y)) return
    const [s, p] = point(x, y)
    game.move(s, p)
  }
  function end(id: number, x: number, y: number) {
    if (interstitialActive || active !== id) return
    snd.unlock()
    active = undefined
    if (!Number.isFinite(x + y)) {
      game.cancel()
      return
    }
    const [s, p] = point(x, y)
    game.up(s, p)
    game.frameDelta = 0
    draw()
  }
  function cancel() {
    active = undefined
    game.cancel()
  }
  let direction: Point | undefined
  function keyboard(e: KeyboardEvent) {
    if (!game.ready || hidden || interstitialActive) return
    const key = e.key
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    snd.unlock()
    if (key === 'Escape' || key === ' ') {
      game.back()
      e.preventDefault()
      return
    }
    if (game.adActive) return
    if (key === 'Enter') {
      const id =
        game.overlay === 'pause'
          ? 'resume'
          : game.overlay
            ? 'back'
            : game.page === 'home'
              ? 'go'
              : game.page === 'won'
                ? 'next'
                : game.page === 'lost'
                  ? 'retry'
                  : ''
      game.activate(id)
    } else if (/^[1-6]$/.test(key) && !game.overlay) game.activate('free:' + modes[Number(key) - 1])
    else if (['q', 'w', 'e'].includes(key))
      game.activate('power:' + ['break', 'magnet', 'smash'][['q', 'w', 'e'].indexOf(key)])
    else if (key.startsWith('Arrow') && game.page === 'play' && !game.overlay) {
      const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0,
        dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0
      if (game.level.mode === 'gate') {
        const gate = game.mode as any
        game.down({ x: 360, y: 815 })
        gate.drive(dx)
        gate.cancel()
      } else if (game.level.mode === 'harvest') {
        game.down({ x: 360, y: 795 })
        direction = { x: 360 + dx * 123, y: 795 + dy * 123 }
        game.move(direction)
      }
    } else return
    e.preventDefault()
  }
  function hide() {
    interrupt()
    hidden = true
    cancel()
    audioState()
    game.pauseOnHide()
  }
  function show(e?: { query?: any }) {
    hidden = false
    interrupt()
    audioState()
    if (e?.query && JSON.stringify(e.query) !== accepted) {
      game.entry(e.query)
      accepted = JSON.stringify(e.query)
    }
    resize()
  }
  if (web) {
    on(input, 'pointerdown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      try {
        input.setPointerCapture(e.pointerId)
      } catch {}
      start(e.pointerId, e.clientX, e.clientY)
    })
    on(input, 'pointermove', (e) => move(e.pointerId, e.clientX, e.clientY))
    on(input, 'pointerup', (e) => end(e.pointerId, e.clientX, e.clientY))
    for (const id of ['pointercancel', 'lostpointercapture'])
      on(input, id, (e) => {
        if (shouldCancel(active, e)) cancel()
      })
    on(input, 'contextmenu', (e) => e.preventDefault())
    on(window, 'resize', resize)
    on(window, 'pagehide', hide)
    on(window, 'pageshow', () => show())
    on(window, 'blur', cancel)
    on(document, 'visibilitychange', () => {
      if (document.hidden) hide()
      else show()
    })
    on(window, 'keydown', keyboard)
    on(window, 'keyup', (e) => {
      if (direction && e.key.startsWith('Arrow')) {
        game.up(direction)
        direction = undefined
      }
    })
  } else {
    function touch(handler: (id: number, x: number, y: number) => void) {
      return (event: any) => {
        const list = event.changedTouches?.length ? event.changedTouches : event.touches || []
        for (let i = 0; i < list.length; i++) {
          const p = list[i]
          handler(p.identifier ?? 0, p.clientX ?? p.x ?? p.pageX, p.clientY ?? p.y ?? p.pageY)
        }
      }
    }
    sub('TouchStart', touch(start))
    sub('TouchMove', touch(move))
    sub('TouchEnd', touch(end))
    sub('TouchCancel', (e) => {
      if (shouldCancel(active, e)) cancel()
    })
    sub('WindowResize', resize)
    sub('Hide', hide)
    sub('Show', show)
    sub('MemoryWarning', (e) => {
      if (disposed) return
      game.memoryWarning(Number(e?.level) || 1)
      clearRetryLayouts()
      engine?.free()
      assets.trim()
      assets.releaseExcept(game.mode ? game.level.mode : 'home', game.quality)
      interrupt()
      density.pressure()
      tier = game.quality
      if (engine) engine.resolutionFactor = density.factor
      if (gcTimer !== undefined) clearTimeout(gcTimer)
      if (typeof api?.triggerGC === 'function')
        gcTimer = setTimeout(() => {
          gcTimer = undefined
          if (disposed) return
          try {
            api.triggerGC?.()
          } catch {
            /* best effort on older native hosts */
          }
        }, 300)
      resize()
    })
    const sharePayload = () =>
      game.page === 'play' || game.page === 'won' || game.page === 'lost'
        ? game.quickLink
        : { title: dict.lobby.gameTitle }
    sub('ShareAppMessage', sharePayload)
    sub('ShareTimeline', () => {
      const payload = sharePayload()
      return { title: payload.title, query: 'query' in payload ? payload.query : '' }
    })
    try {
      void Promise.resolve(
        api?.showShareMenu?.({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] }),
      ).catch(() => {})
    } catch {}
    try {
      void Promise.resolve(api?.setKeepScreenOn?.({ keepScreenOn: true })).catch(() => {})
    } catch {}
    try {
      const updater = api?.getUpdateManager?.()
      updater?.onUpdateReady?.(() => {
        if (disposed || typeof api?.showModal !== 'function') return
        game.pauseOnHide()
        try {
          api.showModal({
            title: dict.lobby.gameTitle,
            content: dict.system.boardChanged,
            showCancel: true,
            confirmText: dict.system.confirmYes,
            cancelText: dict.system.confirmNo,
            success: (res: { confirm?: boolean }) => {
              if (disposed || !res?.confirm) return
              game.checkpoint()
              try {
                updater.applyUpdate?.()
              } catch {}
            },
          })
        } catch {}
      })
    } catch {}
  }
  let frameId: any,
    activeStage = 0,
    lastHome = 0,
    previousPage = game.page
  const raf =
    typeof requestAnimationFrame === 'function'
      ? (f: FrameRequestCallback) => requestAnimationFrame(f)
      : (f: FrameRequestCallback) => setTimeout(() => f(Date.now()), 16)
  function frame(timestamp: number) {
    if (disposed) return
    try {
      if (!hidden) {
        const current = Number.isFinite(timestamp) ? timestamp : Date.now()
        const throttled =
          game.quality === 'low' ||
          Boolean((game.overlay || game.mode?.draft) && active === undefined && !game.adActive)
        let targetFps = throttled ? 30 : 60
        if (refresh) {
          const detected = refresh.observe(current)
          // Keep native-rate input while playing or spinning the mascot. Use
          // an even divisor for idle menus and a sustained heavy scene.
          if (!throttled) {
            const interactive = game.page === 'play' || active !== undefined
            targetFps = density.factor === 1 && interactive ? detected : refresh.relaxed
          }
        } else if (preferredFps !== targetFps) {
          preferredFps = targetFps
          try {
            api?.setPreferredFramesPerSecond?.(targetFps)
          } catch {}
        }
        const rawMs = pace.sample(current, throttled, targetFps)
        if (rawMs !== undefined) {
          const playable = game.ready && !pause && !game.adActive && !game.overlay && !game.mode?.draft
          const begin = engine && playable ? measureTime() : undefined
          if (!playable || !rawMs) bank.reset()
          const elapsed = (playable ? bank.advance(rawMs) : Math.min(100, rawMs)) / 1000
          const pieces = Math.max(1, Math.ceil(elapsed * 30))
          let total = 0
          for (let i = 0; i < pieces; i++) {
            game.tick(elapsed / pieces)
            total += game.frameDelta
          }
          game.frameDelta = total
          if (tier !== game.quality) {
            tier = game.quality
            interrupt()
            resize()
          } else {
            draw()
            if (
              engine &&
              begin !== undefined &&
              game.page === previousPage &&
              !game.adActive &&
              !game.overlay &&
              !upgrading
            ) {
              density.observe(rawMs, measureTime() - begin, tier, targetFps)
              engine.resolutionFactor = density.factor
            } else density.interrupt()
          }
          if (
            game.page === 'play' &&
            game.level.channel === 'campaign' &&
            game.age > 2 &&
            !game.overlay &&
            activeStage !== game.level.stage
          ) {
            activeStage = game.level.stage
            const mode = campaign(activeStage + 1).mode
            if (!packs.packs[mode]) {
              const began = Date.now()
              const send = (ok: boolean) =>
                telemetry.emit('subpkg_load', {
                  pkg_name: mode,
                  ok,
                  preload: true,
                  ms_cost: Date.now() - began,
                })
              packs.open(mode).then(
                () => send(true),
                () => send(false),
              )
            }
          }
          if (
            (previousPage === 'won' || previousPage === 'lost') &&
            game.page === 'home' &&
            !game.adActive &&
            lastHome !== game.actionCount
          ) {
            lastHome = game.actionCount
            if (options.interstitial) {
              const now = port.clock()
              const stage = game.level.stage
              const record = game.record
              const eligible = interstitial.eligible(save, stage, now)
              if (eligible) {
                interstitialActive = true
                cancel()
                port.suspend(true)
              }
              void interstitial
                .tryShow(save, stage, now)
                .then((result) => {
                  if (disposed) return
                  telemetry.emit('interstitial_try', { ...record, result })
                  if (result === 'shown') port.save(JSON.stringify(save))
                })
                .finally(() => {
                  if (eligible) {
                    interstitialActive = false
                    if (!disposed) port.suspend(false)
                  }
                })
            }
          }
          previousPage = game.page
        }
      }
    } catch (e) {
      console.warn('Frame error:', e instanceof Error ? e.message : String(e))
    } finally {
      if (!disposed) frameId = raf(frame)
    }
  }
  resize()
  frameId = raf(frame)
  const ready = (async () => {
    const [quality] = await Promise.all([chooseQuality(api), assets.art()])
    if (disposed) return
    if (game.options.quality === 'auto' && !game.lowMemory) game.quality = quality
    game.setDefaultTier(quality)
    tier = game.quality
    interrupt()
    layer()
    await game.boot(entry)
    if (disposed) return
    resize()
    telemetry.boot(Date.now() - startedAt)
  })()
  return {
    game,
    ready,
    redraw: draw,
    stats: () => engine?.stats(),
    dispose() {
      if (disposed) return
      disposed = true
      if (gcTimer !== undefined) clearTimeout(gcTimer)
      for (const off of handlers)
        try {
          off()
        } catch {}
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frameId)
      else clearTimeout(frameId)
      clearRetryLayouts()
      game.destroy()
      snd.dispose()
      disable()
      assets.dispose()
    },
  }
}
