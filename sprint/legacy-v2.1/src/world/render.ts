import * as T from 'three'
import { Kit } from './kit'
import type { AssetBank } from './assets'
import { pixelScale } from '../core/quality'
import type { Board, ModeId, Quality } from '../core/types'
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
}
export type SceneKey = Parameters<typeof lights>[1]
export class WorldRenderer {
  readonly gl: T.WebGLRenderer
  private unsupported = false
  private active?: { id: unknown; k: Kit; board: Board }
  private onLost = (e: any) => {
    e.preventDefault?.()
    this.unsupported = true
  }
  private onRestored = () => {
    this.unsupported = false
    this.free()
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
      antialias: quality !== 'low',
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
    r.outputColorSpace = T.SRGBColorSpace
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = 1.12
    surface.addEventListener('webglcontextlost', this.onLost)
    surface.addEventListener('webglcontextrestored', this.onRestored)
  }
  get kit() {
    return this.active?.k
  }
  ready(id: unknown, scene: SceneKey, view: Measure, quality: Quality, make: (k: Kit) => Board) {
    if (this.unsupported) return
    let active = this.active
    if (
      !active ||
      active.id !== id ||
      active.k.width !== view.width ||
      active.k.height !== view.height ||
      active.k.quality !== quality
    ) {
      this.free()
      const k = new Kit(view.width, view.height, view.stretch, quality, this.bank)
      lights(k, scene)
      try {
        const board = make(k)
        this.active = active = { k, board, id }
      } catch (error) {
        k.dispose()
        throw error
      }
    }
    return active.board
  }
  frame(t: number, dt: number, pixels: number, shake: readonly number[] = [0, 0, 0], skipRender = false) {
    const active = this.active
    if (!active || this.unsupported) return
    const { k, board } = active
    const scale = pixelScale(k.width, k.height, pixels, k.quality),
      w = Math.max(1, Math.round(k.width * scale)),
      h = Math.max(1, Math.round(k.height * scale))
    if (this.surface.width !== w || this.surface.height !== h) this.gl.setSize(w, h, false)
    board.sync(t, dt)
    k.tick(dt)
    if (!skipRender) {
      const cam = k.camera
      const x = cam.projectionMatrix.elements[8],
        y = cam.projectionMatrix.elements[9]
      cam.projectionMatrix.elements[8] -= (2 * shake[0]) / k.width
      cam.projectionMatrix.elements[9] += (2 * shake[1]) / k.height
      this.gl.render(k.scene, cam)
      cam.projectionMatrix.elements[8] = x
      cam.projectionMatrix.elements[9] = y
    }
    return board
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
  free() {
    const active = this.active
    if (active) {
      active.board.dispose?.()
      active.k.dispose()
      this.active = undefined
    }
    this.gl.renderLists.dispose()
  }
  dispose() {
    this.free()
    this.surface.removeEventListener?.('webglcontextlost', this.onLost)
    this.surface.removeEventListener?.('webglcontextrestored', this.onRestored)
    try {
      this.gl.dispose()
    } catch {
      /* no global animation driver on older native canvases */
    }
  }
}
