import * as T from 'three'
import { createCat } from '../src/world/cat'
import type { CatPose, Face, Quality, ModeId } from '../src/core/types'
import { modes } from '../src/core/types'
import { WorldRenderer } from '../src/world/render'
import { all } from '../src/core/all'
import { mockCtx } from '../src/core/config'
import { bank, canvas, c, output, button, send, jpeg } from './capture'
type Sample = [Face, CatPose, number, number]
const shots: Sample[] = [
  ['smirk_scheming', 'idle', 0.39, 0],
  ['smirk_scheming', 'wave', 1.11, -0.142],
  ['throne_rain', 'happy', 1.19, 0.04],
  ['wronged_tears', 'worried', 0.29, 0.2],
  ['panic_roll', 'worried', 0.22, -0.14],
  ['berserk_redeye', 'idle', 0.11, 0],
  ['shades_jackpot', 'happy', 1.38, 0.055],
  ['smirk_scheming', 'idle', 2.94, 1.07],
  ['smirk_scheming', 'run', 2.01, 3.09],
  ['smirk_scheming', 'run', 0.41, 1.9],
]
let gl: WorldRenderer
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return
  gl?.dispose()
  bank.dispose()
})

let tier: Quality | undefined
function configure(quality: Quality) {
  if (tier === quality) return
  gl?.dispose()
  gl = new WorldRenderer(document.createElement('canvas'), bank, quality)
  tier = quality
}
async function portrait(quality: Quality) {
  configure(quality)
  const size = 820
  canvas.width = canvas.height = size
  const stats: any = {}
  await bank.ensure('home', quality)
  for (let i = 0; i < shots.length; i++) {
    const [face, pose, t, yaw] = shots[i],
      v = { width: size, height: size, stretch: 1 }
    gl.ready({}, 'home', v, quality, (k) => {
      k.scene.background = new T.Color(0x22324c)
      const actor = createCat(k)
      k.group.add(actor.root)
      actor.root.scale.setScalar(204)
      actor.root.position.set(0, -308, 0)
      actor.root.rotation.set(0.066, yaw, 0, 'YXZ')
      actor.face(face)
      return {
        sync(t) {
          actor.pose(t, pose, 1)
        },
      }
    })
    for (let j = 0; j < 35; j++) gl.frame(j / 60 + t, 1 / 60, 1, undefined, true)
    gl.frame(t + 35 / 60, 1 / 60, 1)
    c.drawImage(gl.surface, 0, 0, size, size)
    const path = 'plush-' + quality + '-' + i
    await send(path + '.jpg', jpeg(canvas, 0.965))
    stats[path] = gl.stats()
    output.innerText = path
  }
  await send('plush-' + quality + '.json', JSON.stringify(stats))
}
const timing: Record<ModeId, number[]> = {
  gate: [0, 0.13, 1.38, 3.62, 5.92, 7.08, 12.74, 19.1, 20.02, 23.7],
  screw: [0, 1.25, 3.25, 4.7],
  harvest: [0, 4.77, 13, 33, 48, 53],
  rescue: [0, 2.24, 5.01, 10.04, 13.11, 15.02],
  bus: [0, 2.41, 5.35, 7.48, 10.08, 14.21],
  tower: [0, 0.89, 2.17, 4.78, 6.42],
}
async function scenes(ids: readonly ModeId[], quality: Quality, n: number, wide = false) {
  configure(quality)
  const stats: any = {},
    w = (canvas.width = wide ? 1500 : 720),
    h = (canvas.height = 1280)
  for (const id of ids) {
    await bank.ensure(id, quality)
    const ctx = mockCtx(id, n)
    ctx.quality = quality
    const mode = all[id].create(ctx)
    const stretch = wide ? 1.55 : 1
    const board = gl.ready(mode, id, { width: w, height: h, stretch }, quality, (k) => mode.mount(k))!
    let frame = 0
    for (const [j, time] of timing[id].entries()) {
      while (frame / 30 < time) {
        mode.pilot()
        mode.update(1 / 30)
        gl.frame(++frame / 30, 1 / 30, 1, undefined, true)
      }
      gl.frame(time, 0, 1)
      c.save()
      c.drawImage(gl.surface, 0, 0, w, h)
      c.translate(w / 2, 0)
      c.scale(stretch, 1)
      c.translate(-360, 0)
      board.hud?.(c, time)
      c.restore()
      const path = id + '-' + quality + '-' + n + '-' + j + (wide ? '-wide' : '')
      await send(path + '.jpg', jpeg(canvas, 0.93))
      output.innerText = path
      stats[path] = { ...gl.stats(), progress: mode.progress }
      if (mode.status === 'won') break
    }
  }
  await send('scenes-' + quality + '-' + n + (wide ? '-wide' : '') + '.json', JSON.stringify(stats))
}
async function main() {
  await bank.art()
  async function gallery() {
    await portrait('high')
    await portrait('low')
    for (let i = 1; i <= 4; i++) await scenes(modes, 'high', i)
    await scenes(modes, 'low', 2)
    await scenes(modes, 'high', 1, true)
  }
  button('造型验收', gallery)
  button('橘猫', async () => {
    await portrait('high')
    await portrait('low')
  })
  button('四季', async () => {
    for (let i = 1; i <= 4; i++) await scenes(modes, 'high', i)
  })
  button('第一关', () => scenes(modes, 'high', 1))
  button('低配', () => scenes(modes, 'low', 2))
  button('宽屏', () => scenes(modes, 'high', 1, true))
  for (const id of modes)
    button(id, async () => {
      for (let i = 1; i <= 4; i++) await scenes([id], 'high', i)
    })
  output.innerText = '已加载'
  if (location.search === '?batch=gallery') {
    await gallery()
    await send('gallery-done.json', JSON.stringify({ time: new Date().toISOString() }))
    output.innerText = '造型验收 · 完成'
  }
}
main().catch((e) => (output.innerText = String(e)))
