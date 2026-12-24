import * as T from 'three'
import type { Canvas } from '../core/types'

// Origin and displacement are in the 720×1280 logical coordinate system.
// Clip-space y points up. Canvas y points down, so the off-diagonals also
// include the viewport aspect ratio when a roll is combined with a shake.
export class ProjectionLatch {
  private camera?: T.PerspectiveCamera
  private saved = new T.Matrix4()
  private inverse = new T.Matrix4()
  private offset = new T.Matrix4()
  apply(cam: T.PerspectiveCamera, w: number, h: number, shock: readonly number[]) {
    this.restore()
    const [x, y, a] = shock
    if (!(x || y || a)) return
    const c = Math.cos(a),
      s = Math.sin(a)
    this.saved.copy(cam.projectionMatrix)
    this.inverse.copy(cam.projectionMatrixInverse)
    this.offset.set(c, (s * h) / w, 0, (2 * x) / w, (-s * w) / h, c, 0, (-2 * y) / h, 0, 0, 1, 0, 0, 0, 0, 1)
    cam.projectionMatrix.premultiply(this.offset)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.camera = cam
  }
  restore() {
    const cam = this.camera
    if (!cam) return
    cam.projectionMatrix.copy(this.saved)
    cam.projectionMatrixInverse.copy(this.inverse)
    this.camera = undefined
  }
}
// Build the pivot translation from the same float coefficients the native
// canvas can store. Chaining translate / rotate / scale rounds the origin
// several times and can move a label across a half-pixel boundary.
export function worldTransform(c: Canvas, stretch: number, shake?: readonly number[]) {
  const x = shake?.[0] ?? 0,
    y = shake?.[1] ?? 0,
    roll = shake?.[2] ?? 0
  if (!x && !y && !roll && stretch === 1) return
  const cos = Math.cos(roll),
    sin = Math.sin(roll)
  const a = Math.fround(stretch * cos),
    b = Math.fround(stretch * sin)
  const d = Math.fround(cos),
    skew = Math.fround(-sin)
  c.transform(a, b, skew, d, 360 + x - a * 360 - skew * 640, 640 + y - b * 360 - d * 640)
}
