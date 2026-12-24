// Compare the exact camera matrix submitted for the 3D pass with the 2D
// design-space anchor, including perspective, roll, stretch and view offset.
import * as T from 'three'
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Kit } from '../src/world/kit'
import { ProjectionLatch, worldTransform } from '../src/world/projection'
import type { Canvas } from '../src/core/types'
import assert from 'node:assert/strict'

export function alignment() {
  const table = []
  for (const [w, h, stretch] of [
    [720, 1280, 1],
    [720, 1558, 1],
    [1179, 1280, 1.396],
    [2277, 1280, 1.55],
    [2818, 1280, 1.55],
  ]) {
    const kit = new Kit(w, h, stretch)
    const lens = new ProjectionLatch()
    const c = createCanvas(32, 32).getContext('2d')
    const cam = kit.camera
    cam.near = 0.1
    cam.far = 150
    cam.position.set(0.131, 8.87, 8.66)
    cam.rotation.set(-0.64, 0.008, -0.006, 'YXZ')
    cam.fov = (2 * Math.atan(h / 2500) * 180) / Math.PI
    if (w > 2500) cam.setViewOffset(w, h, 25, 0, w, h)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const rest = cam.projectionMatrix.clone(),
      inverse = cam.projectionMatrixInverse.clone()
    c.save()
    worldTransform(c as unknown as Canvas, stretch)
    const projected = c.getTransform()
    c.restore()
    let maxError = 0,
      maxHud = 0,
      hudMismatches = 0,
      maxGpu = 0,
      count = 0,
      wrongPixels = 0,
      canvasMismatches = 0,
      float32Mismatches = 0
    for (let j = 0; j < 60; j++) {
      const roll = j % 5 === 0 ? 0 : Math.sin(j * 5.81) * 0.027
      const shift = [16 * Math.sin(j * 4.3), 16 * Math.cos(j * 1.3), roll]
      c.save()
      worldTransform(c as unknown as Canvas, stretch, shift)
      const m = c.getTransform()
      for (const lane of [-2.19, 0, 2.19])
        for (const z of [0, -1.16, -4.38, -8.123, -12.4, -19])
          for (const dy of [0, 1.065, 1.95, 3.64]) {
            const point = new T.Vector3(lane * stretch, dy, z)
            const a = kit.project(point)
            lens.apply(cam, w, h, shift)
            const b = kit.project(point)
            const p = point.clone().project(cam)
            const x = 360 + (b.x - 360) * stretch,
              y = b.y
            // WebGL stores the projection values as 32-bit floats.
            const single = new T.Matrix4().fromArray(Float32Array.from(cam.projectionMatrix.elements))
            const gpu = point.clone().applyMatrix4(cam.matrixWorldInverse).applyMatrix4(single)
            const cx = m.a * a.x + m.c * a.y + m.e,
              cy = m.b * a.x + m.d * a.y + m.f
            const px = 360 + w * 0.5 * p.x,
              py = 640 - h * 0.5 * p.y
            const gx = 360 + w * 0.5 * gpu.x,
              gy = 640 - h * 0.5 * gpu.y
            const hx = projected.a * b.x + projected.c * b.y + projected.e,
              hy = projected.b * b.x + projected.d * b.y + projected.f
            maxHud = Math.max(maxHud, Math.abs(hx - gx), Math.abs(hy - gy))
            if (Math.round(hx) !== Math.round(gx) || Math.round(hy) !== Math.round(gy)) hudMismatches++
            maxError = Math.max(
              maxError,
              Math.abs(cx - x),
              Math.abs(cy - y),
              Math.abs(px - x),
              Math.abs(py - y),
            )
            maxGpu = Math.max(maxGpu, Math.abs(gx - x), Math.abs(gy - y))
            // Compare the independently rounded endpoints. Rounding only a
            // difference can hide two projections on opposite pixel edges.
            if (Math.round(px) !== Math.round(x) || Math.round(py) !== Math.round(y)) wrongPixels++
            if (Math.round(cx) !== Math.round(x) || Math.round(cy) !== Math.round(y)) canvasMismatches++
            if (Math.round(gx) !== Math.round(x) || Math.round(gy) !== Math.round(y)) float32Mismatches++
            lens.apply(cam, w, h, shift)
            assert.deepEqual(kit.project(point), b)
            lens.restore()
            assert.ok(cam.projectionMatrix.equals(rest) && cam.projectionMatrixInverse.equals(inverse))
            count++
          }
      c.restore()
    }
    table.push({
      w,
      h,
      stretch,
      count,
      maxError,
      maxGpu,
      maxHud,
      hudMismatches,
      wrongPixels,
      canvasMismatches,
      float32Mismatches,
    })
    kit.dispose()
  }
  return table
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = alignment()
  writeFileSync('qa/projection.json', JSON.stringify(result, null, 2) + '\n')
  console.log(result)
  assert.ok(
    result.every(
      (s) =>
        s.wrongPixels + s.hudMismatches + s.canvasMismatches + s.float32Mismatches === 0 &&
        Math.max(s.maxError, s.maxGpu, s.maxHud) < 0.002,
    ),
  )
}
