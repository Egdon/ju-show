import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import * as T from 'three'
import type { Stage } from '../src/core/types'
import { bellKeeper } from '../src/modes/screw/panda'
import { matcaps } from '../src/world/assets'

test('studio / all eight RGB captures keep the same soft key, shadow depth, smoothness and useful colour range', () => {
  // Render into a disposable directory so this regression verifies the
  // generator without touching the production assets or invoking a build.
  const probe = String.raw`
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import numpy as np
from PIL import Image
sys.path.insert(0, 'tools')
import studio_matcaps as studio
y, x = np.mgrid[-63.5:64, -63.5:64]
disk = x*x + y*y < 61*61
rows = []
with TemporaryDirectory(prefix='ju-matcap-') as tmp:
    directory = Path(tmp)
    studio.make(directory)
    for f in sorted(directory.glob('*.png')):
        with Image.open(f) as img:
            a = np.asarray(img).astype(float)
            luma = a @ np.array([.2126, .7152, .0722])
            lo, hi = np.percentile(luma[disk], [2, 98])
            key = (luma > hi) & disk
            rows.append(dict(id=f.stem, mode=img.mode, size=img.size,
                             colours=len(np.unique(a[disk], axis=0)),
                             bytes=f.stat().st_size, contrast=hi-lo,
                             clip=np.mean(a[disk].max(axis=1) >= 254.),
                             key=[np.mean(x[key]), np.mean(y[key])],
                             slope=max(np.abs(v[disk]).max() for v in np.gradient(luma))))
# Feed an exact half-step and verify the final quantizer still dithers,
# without introducing coloured speckles into an achromatic material.
grey = ((107.5/255. + .055)/1.055)**2.4
field = np.full((studio.SIZE*studio.SAMPLES,)*2 + (3,), grey)
tile = np.asarray(studio.quantize(field))[40:88,40:88]
print(json.dumps([rows, np.unique(tile).tolist(), bool((tile == tile[:,:,:1]).all())]))
`
  const [rows, grey, neutral] = JSON.parse(
    execFileSync('python', ['-B', '-c', probe], { encoding: 'utf8' }),
  ) as [
    {
      id: string
      mode: string
      size: number[]
      colours: number
      bytes: number
      contrast: number
      clip: number
      key: number[]
      slope: number
    }[],
    number[],
    boolean,
  ]
  assert.equal(rows.length, 8)
  assert.deepEqual(
    rows.map((r) => r.id),
    matcaps.slice(1, 9),
  )
  assert.ok(rows.reduce((sum, r) => sum + r.bytes, 0) < 115000)
  for (const r of rows) {
    assert.equal(r.mode, 'RGB')
    assert.deepEqual(r.size, [128, 128])
    assert.ok(r.colours > 2048, r.id + ' palette banding')
    assert.ok(r.key[0] < -8 && r.key[1] < -8, r.id + ' key light drift')
    assert.ok(r.clip < 0.12, r.id + ' highlight clipping')
    assert.ok(r.contrast > 90, r.id + ' insufficient contrast')
    // Oblique facet boundaries are steeper than polymer highlights, but
    // neither should have the old abrupt radial or light-strip transitions.
    assert.ok(r.slope < (r.id.includes('jewel') ? 34 : 19), r.id + ' hard lighting edge')
  }
  assert.deepEqual(grey, [107, 108])
  assert.equal(neutral, true)
})

test('screw / conformal brows leave both eyes and catchlights clear on each tier', () => {
  for (const quality of ['low', 'med', 'high'] as const) {
    const stage = { quality, model: () => new T.Group() } as unknown as Stage
    const paint = new T.MeshPhongMaterial({ vertexColors: true })
    const keeper = bellKeeper(stage, paint)
    keeper.pose(0, 'Idle', true, 0)
    keeper.root.updateMatrixWorld(true)
    const caster = new T.Raycaster()
    const sample = (x: number, y: number) => {
      caster.set(new T.Vector3(x, 0.677 + y, 1.3), new T.Vector3(0, 0, -1))
      const hit = caster.intersectObject(keeper.root, true)[0]
      assert.ok(hit?.face && hit.object instanceof T.InstancedMesh, quality)
      assert.equal(hit.object.material, paint)
      return {
        z: hit.point.z,
        color: new T.Color().fromBufferAttribute(hit.object.geometry.getAttribute('color'), hit.face.a),
      }
    }
    for (const s of [-1, 1]) {
      const iris = sample(0.124 * s, -0.017)
      assert.ok(iris.color.r < 0.05 && iris.color.g < 0.02 && iris.color.b < 0.05, quality + ' iris obscured')
      const glint = sample(0.124 * s - 0.014, 0.006)
      assert.ok(
        Math.min(glint.color.r, glint.color.g, glint.color.b) > 0.85,
        quality + ' catchlight obscured',
      )
      for (const x of [0.095, 0.13, 0.16, 0.19, 0.22])
        for (const y of [0.061, 0.087, 0.116, 0.143]) {
          const brow = 0.293 * Math.sqrt(Math.max(0, 1 - (x / 0.371) ** 2 - (y / 0.31) ** 2))
          const cheek =
            0.093 + 0.24 * Math.sqrt(Math.max(0, 1 - (x / 0.357) ** 2 - ((y + 0.086) / 0.222) ** 2))
          assert.ok(sample(x * s, y).z - Math.max(brow, cheek) < 0.018, quality + ' raised brow')
        }
    }
    keeper.root.traverseVisible((o) => {
      if (o instanceof T.InstancedMesh) {
        assert.equal(o.material, paint)
        o.geometry.dispose()
        o.dispose()
      }
    })
    paint.dispose()
  }
})
