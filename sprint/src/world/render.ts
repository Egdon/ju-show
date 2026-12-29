import * as T from 'three'
import { ProgramLibrary } from './lifetime'
import { ProjectionLatch } from './projection'
import { Kit } from './kit'
import type { AssetBank } from './assets'
import { pixelScale } from '../core/quality'
import type { Board, ModeId, Quality, VisualTheme } from '../core/types'
export interface Measure {
  width: number
  height: number
  stretch: number
}
export type ViewOrigin = { width: number; height: number; scale: number; x: number; y: number }
export function measures(size: ViewOrigin): Measure {
  const width = size.width / size.scale,
    top = size.y / size.scale,
    tail = (size.height - size.y) / size.scale - 1280
  return {
    width,
    height: 1280 + 2 * Math.max(top, tail, 0),
    stretch: Math.min(1.55, Math.max(1, 1 + (width - 720) / 1160)),
  }
}
export function lights(k: Kit, mode: ModeId | 'home' | 'won' | 'lost' | 'city') {
  if (k.theme === 'vinyl') {
    k.scene.background = new T.Color(mode === 'screw' ? 0x163244 : mode === 'gate' ? 0xb8d2e8 : 0xcfe4ff)
    const sky = new T.HemisphereLight(0xeef6ff, 0x8fa4c8, 0.85)
    const key = new T.DirectionalLight(0xfffaf0, 2.58)
    key.position.set(-4.1, 6.5, 5.8)
    const rim = new T.DirectionalLight(0xc8e4ff, 1.86)
    rim.position.set(4.3, 3.5, -5.1)
    const fill = new T.DirectionalLight(0xe6f4ff, 1.13)
    fill.position.set(3, 0.7, 5.8)
    k.scene.add(sky, key, rim, fill)
    return [sky, key, rim, fill]
  }
  const warm = mode === 'home' || mode === 'city' || mode === 'won' || mode === 'lost'
  k.scene.background = new T.Color(warm ? 0x43137b : 0x66cdec)
  const hemi = new T.HemisphereLight(0xfffdf6, warm ? 0xe8a3ff : 0xe6d3ff, 0.84)
  const sun = new T.DirectionalLight(warm ? 0xffe1ae : 0xfff5df, 2.49)
  sun.position.set(-4.1, 6.2, 5.6)
  const rim = new T.DirectionalLight(warm ? 0xffad73 : 0xc1efff, 1.47)
  rim.position.set(4.4, 4.1, -5.4)
  const fill = new T.DirectionalLight(warm ? 0xfff0fb : 0xe6fcff, 1.36)
  fill.position.set(2.1, 1.7, 5.8)
  k.scene.add(hemi, sun, rim, fill)
  return [hemi, sun, rim, fill]
}
export type SceneKey = Parameters<typeof lights>[1]
type LiveScene = { pausedAt?: number; id: unknown; k: Kit; board: Board; scene: SceneKey; theme: VisualTheme }
export class WorldRenderer {
  readonly gl: T.WebGLRenderer
  resolutionFactor = 1
  faulted = false
  awaitingHUD = false
  private readonly programs = new ProgramLibrary()
  private readonly lens = new ProjectionLatch()
  finishHUD() {
    this.awaitingHUD = false
    this.lens.restore()
  }
  private unsupported = false
  private active?: LiveScene
  private home?: LiveScene
  private onLost = (e: any) => {
    e.preventDefault?.()
    this.unsupported = true
  }
  private onRestored = () => {
    this.free()
    this.programs.clear()
    this.unsupported = false
  }
  constructor(
    readonly surface: any,
    readonly bank: AssetBank,
    quality: Quality,
  ) {
    if (!surface.addEventListener) {
      surface.addEventListener = () => {}
      surface.removeEventListener = () => {}
    }
    const options = {
      alpha: false,
      depth: true,
      stencil: false,
      antialias: quality === 'high',
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance' as const,
    }
    let gl
    try {
      gl = surface.getContext('webgl2', options)
    } catch {}
    if (!gl?.getParameter) gl = surface.getContext('webgl', options)
    if (!gl?.getParameter) throw Error('WebGL not available')
    const r = (this.gl = new T.WebGLRenderer({ canvas: surface, context: gl, ...options }))
    if (!r.capabilities.isWebGL2 && !r.extensions.has('ANGLE_instanced_arrays')) {
      this.dispose()
      throw Error('Missing instancing')
    }
    // Do not let a failed shader produce a plausible but incomplete frame.
    if (r.debug)
      r.debug.onShaderError = (gl, program, vertex, fragment) => {
        const description = [
          gl.getShaderInfoLog(vertex),
          gl.getShaderInfoLog(fragment),
          gl.getProgramInfoLog(program),
        ]
          .filter(Boolean)
          .join(' ')
        throw Error('WebGL shader: ' + description)
      }
    bank.skinning = r.capabilities.isWebGL2
    bank.setQuality(quality)
    r.outputColorSpace = T.SRGBColorSpace
    r.toneMapping = quality === 'low' ? T.NoToneMapping : T.ACESFilmicToneMapping
    r.toneMappingExposure = quality === 'low' ? 1 : 1.12
    surface.addEventListener('webglcontextlost', this.onLost)
    surface.addEventListener('webglcontextrestored', this.onRestored)
  }
  get kit() {
    return this.active?.k
  }
  get activeScene(): SceneKey | undefined {
    return this.active?.scene
  }
  private syncQuality(quality: Quality) {
    this.bank.setQuality(quality)
    const mapping = quality === 'low' ? T.NoToneMapping : T.ACESFilmicToneMapping
    if (this.gl.toneMapping !== mapping) {
      this.gl.toneMapping = mapping
      this.gl.toneMappingExposure = quality === 'low' ? 1 : 1.12
    }
  }
  ready(
    id: unknown,
    scene: SceneKey,
    view: Measure,
    quality: Quality,
    make: (k: Kit) => Board,
    theme: VisualTheme = 'vinyl',
  ) {
    this.faulted = false
    if (this.unsupported) return
    try {
      let active = this.active
      if (
        !active ||
        active.id !== id ||
        active.scene !== scene ||
        active.theme !== theme ||
        active.k.width !== view.width ||
        active.k.height !== view.height ||
        active.k.quality !== quality
      ) {
        this.syncQuality(quality)
        this.retire()
        const home = this.home
        if (home) {
          if (
            home.k.width !== view.width ||
            home.k.height !== view.height ||
            home.k.quality !== quality ||
            home.theme !== theme ||
            (scene === 'home' && home.id !== id)
          ) {
            this.discard(home)
            this.home = undefined
          } else if (scene === 'home' && home.id === id) {
            this.active = home
            this.home = undefined
            return home.board
          }
        }
        const k = new Kit(view.width, view.height, view.stretch, quality, this.bank, theme)
        const lamps = lights(k, scene)
        try {
          const board = make(k)
          // The lantern tour temporarily selects seasonal artwork. Its local
          // override must not invalidate the requested theme on every frame.
          if (k.theme !== theme) {
            k.scene.remove(...lamps)
            lights(k, scene)
          }
          this.active = active = { k, board, id, scene, theme }
        } catch (error) {
          k.dispose()
          throw error
        }
      }
      return active.board
    } catch (error) {
      this.faulted = true
      throw error
    }
  }
  frame(
    t: number,
    dt: number,
    pixels: number,
    shake: readonly number[] = [0, 0, 0],
    skipRender = false,
    paused = false,
    layered = false,
  ) {
    this.faulted = false
    this.finishHUD()
    const active = this.active
    if (!active || this.unsupported) return
    try {
      const { k, board } = active
      const scale = pixelScale(k.width, k.height, pixels, k.quality) * this.resolutionFactor,
        w = Math.max(1, Math.round(k.width * scale)),
        h = Math.max(1, Math.round(k.height * scale))
      const resized = this.surface.width !== w || this.surface.height !== h
      if (resized) this.gl.setSize(w, h, false)
      // Advance skeletal mixers before board.sync so bone-reading proxies (e.g.
      // Screw panda) consume current-frame matrices with zero 1-frame lag.
      const frozen = paused && active.pausedAt === t
      if (!frozen) {
        k.tick(dt)
        board.sync(t, dt)
      }
      active.pausedAt = paused && !skipRender ? t : undefined
      if (!skipRender) {
        this.lens.apply(k.camera, k.width, k.height, shake)
        try {
          // A separate H5 canvas retains the presented frame. Native hosts
          // still blit from a transient GL buffer and need a fresh render.
          if (!layered || !frozen || resized) {
            board.afterProjection?.(w, h)
            this.gl.render(k.scene, k.camera)
          }
          this.awaitingHUD = true
        } catch (e) {
          this.finishHUD()
          throw e
        }
      }
      return board
    } catch (error) {
      this.faulted = true
      throw error
    }
  }
  stats() {
    const { render, memory } = this.gl.info
    return {
      calls: render.calls,
      triangles: render.triangles,
      textures: memory.textures,
      geometries: memory.geometries,
    }
  }
  private discard(active: LiveScene) {
    if (!this.unsupported) this.programs.collect(this.gl, active.k.scene)
    active.board.dispose?.()
    active.k.dispose()
  }
  // Keep one lobby while actively playing. Never keep old puzzles or a
  // gallery scene. Resizing, progression and a real memory warning evict it.
  retire() {
    this.finishHUD()
    const active = this.active
    if (!active) return
    this.active = undefined
    if (active.scene === 'home' && typeof active.id === 'object' && active.id && 'hall' in active.id) {
      if (this.home) this.discard(this.home)
      this.home = active
    } else this.discard(active)
    this.gl.renderLists.dispose()
  }
  free() {
    this.finishHUD()
    if (this.active) this.discard(this.active)
    if (this.home) this.discard(this.home)
    this.home = this.active = undefined
    this.gl.renderLists.dispose()
  }
  releaseGPU() {
    this.free()
    this.programs.clear()
    this.bank.releaseGPU()
  }
  dispose() {
    this.free()
    this.programs.clear()
    this.surface.removeEventListener?.('webglcontextlost', this.onLost)
    this.surface.removeEventListener?.('webglcontextrestored', this.onRestored)
    try {
      this.gl.dispose()
    } catch {
      /* no global animation driver on older native canvases */
    }
  }
}
