import { Game, parseEntry, type Port } from './game'
import { renderView } from './view'
import { SoundBoard } from './sound'
import { AssetBank, type Platform, type Catalog } from './world/assets'
import { WorldRenderer, measures } from './world/render'
import { Registry, type Packs } from './core/registry'
import { chooseQuality, maxWidth, FramePacer, TimeBank, RenderDensity } from './core/quality'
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
  let top = Math.max(0, i.safeArea?.top || i.statusBarHeight || 0)
  try {
    const cap = api.getMenuButtonBoundingClientRect?.()
    if (cap?.bottom && cap.bottom < height * 0.24) top = Math.max(top, cap.bottom + 3)
  } catch {
    /* no native capsule */
  }
  return {
    width,
    height,
    dpr: i.pixelRatio || 1,
    top,
    bottom: Math.max(0, height - (i.safeArea?.bottom || height)),
  }
}
export function layout(v: Viewport) {
  const width = Math.max(1, v.width),
    height = Math.max(1, v.height)
  const top = Math.min(v.top, height * 0.22),
    bottom = Math.min(v.bottom, height * 0.16)
  const side = Math.min(width * 0.15, Math.max(0, v.side || 0))
  const k = Math.min((width - 2 * side) / 720, (height - top - bottom) / 1280)
  const ratio = Math.min(2.5, Math.max(1, v.dpr), (width > height ? 1920 : 1152) / width, 2200 / height)
  return {
    width,
    height,
    ratio,
    scale: k,
    side,
    spare: Math.max(0, (height - top - bottom) / (2 * k) - 640),
    x: (width - 720 * k) / 2,
    y: top + (height - top - bottom - 1280 * k) / 2,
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
  const snd = new SoundBoard(api, target, assets.url)
  const telemetry = new Telemetry(api, options.sceneId)
  const startedAt = Date.now()
  const pace = new FramePacer(),
    bank = new TimeBank(),
    density = new RenderDensity()
  const measureTime =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? () => performance.now()
      : Date.now
  let gcTimer: ReturnType<typeof setTimeout> | undefined
  function interrupt() {
    pace.reset()
    bank.reset()
    density.interrupt()
  }
  let loadOwner = 0,
    upgrading = false
  let hidden = false,
    disposed = false,
    pause = false,
    active: number | undefined
  let game: Game,
    engine: WorldRenderer | undefined,
    surface: any,
    tried = false,
    tier: Quality = 'high'
  let size = layout({ width: 360, height: 640, dpr: 1, top: 0, bottom: 0 }),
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
      if (game.page !== id) engine?.retire()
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
  function layer() {
    if (forceLite || present || disposed || tried) return
    tried = true
    try {
      if (web) surface = document.createElement('canvas')
      else {
        try {
          surface = api.createOffscreenCanvas?.({ type: 'webgl', width: 4, height: 4 })
        } catch {}
        if (!surface || surface === canvas) surface = api.createCanvas?.()
      }
      if (!surface || surface === canvas) return
      tier = game.quality
      engine = new WorldRenderer(surface, assets, tier)
      engine.resolutionFactor = density.factor
      if (layered) {
        surface.id = 'world'
        surface.setAttribute('aria-hidden', 'true')
        document.body.insertBefore(surface, canvas)
      }
    } catch (error) {
      console.warn('GL init:', error instanceof Error ? error.message : 'n/a')
      disable()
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
    size = layout(viewport)
    view = measures(size)
    if (game.quality === 'low') size.ratio = Math.min(size.ratio, maxWidth.low / size.width)
    canvas.width = Math.max(1, Math.round(size.width * size.ratio))
    canvas.height = Math.max(1, Math.round(size.height * size.ratio))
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
      const id = game.page === 'play' ? game.level.mode : 'home'
      if (!assets.ready(id, game.quality)) {
        if (!upgrading) {
          upgrading = true
          void assets
            .ensure(id, game.quality)
            .catch(disable)
            .finally(() => {
              upgrading = false
              if (!disposed) draw()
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
      renderView(c, game, view, ratio * scale, engine, false, layered)
    } catch (e) {
      if (!engine) {
        c.restore()
        throw e
      }
      console.warn('Rendering fallback', String(e))
      disable()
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
    if (hidden || !game.ready || !Number.isFinite(x + y)) return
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
    if (active !== id || !Number.isFinite(x + y)) return
    const [s, p] = point(x, y)
    game.move(s, p)
  }
  function end(id: number, x: number, y: number) {
    if (active !== id) return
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
    if (!game.ready || hidden) return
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
      engine?.free()
      const active = game.mode ? game.level.mode : 'home'
      assets.trim(active)
      assets.releaseExcept(active, game.quality)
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
    sub('ShareAppMessage', () =>
      game.page === 'play' || game.page === 'won' || game.page === 'lost'
        ? game.quickLink
        : { title: dict.lobby.gameTitle },
    )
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
    if (!hidden) {
      const current = Number.isFinite(timestamp) ? timestamp : Date.now()
      const throttled =
        game.quality === 'low' || Boolean(game.overlay && active === undefined && !game.adActive)
      const rawMs = pace.sample(current, throttled)
      if (rawMs !== undefined) {
        const playable = game.ready && !pause && !game.adActive && !game.overlay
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
            density.observe(rawMs, measureTime() - begin, tier)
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
          if (options.interstitial)
            void interstitial.tryShow(save, game.level.stage).then((result) => {
              telemetry.emit('interstitial_try', { ...game.record, result })
              if (result === 'shown') port.save(JSON.stringify(save))
            })
        }
        previousPage = game.page
      }
    }
    frameId = raf(frame)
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
      game.destroy()
      snd.dispose()
      disable()
      assets.dispose()
    },
  }
}
