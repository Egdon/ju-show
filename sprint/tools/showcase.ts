import { WorldRenderer } from '../src/world/render'
import { all } from '../src/core/all'
import { mockCtx } from '../src/core/config'
import { modes, type ModeId, type Quality } from '../src/core/types'
import { bank, canvas, c, output, button, send, jpeg } from './capture'
const surface = document.createElement('canvas')
canvas.width = 720
canvas.height = 1280
const times: Record<ModeId, number[]> = {
  gate: [0, 2.6, 4.38, 5.97, 6.8, 10.57, 12.31, 15.18, 16.51, 17.73, 19.24],
  screw: [0, 0.76, 1.95, 3.09],
  bus: [0, 1.17, 3.13, 5.8],
  rescue: [0, 0.89, 1.99, 3.2],
  tower: [0, 1.42, 3.55, 5.94],
  harvest: [0, 2.25, 6.4, 12, 24, 45],
}
async function shoot(q: Quality, ids: ModeId[], level = 1) {
  const engine = new WorldRenderer(surface, bank, q)
  const metrics: any = {}
  try {
    for (const name of ids) {
      output.innerText = '检查 ' + name
      await bank.ensure(name, q)
      const ctx = mockCtx(name, level)
      ctx.quality = q
      const m = all[name].create(ctx)
      const v = { width: 720, height: 1280, stretch: 1 }
      const board = engine.ready(m, name, v, q, (k) => m.mount(k))!
      let frame = 0
      for (const [j, t] of times[name].entries()) {
        if (q === 'low' && j > 2) continue
        while (frame / 30 < t) {
          m.pilot()
          m.update(1 / 30)
          frame++
          engine.frame(frame / 30, 1 / 30, 1, undefined, true)
        }
        engine.frame(frame / 30, 0, 1)
        c.drawImage(surface, 0, 0, 720, 1280)
        c.save()
        board.hud?.(c, t)
        c.restore()
        const path = name + '-' + q + '-' + level + '-' + j
        metrics[path] = engine.stats()
        await send(path + '.jpg', jpeg())
      }
      engine.free()
    }
    await send('metrics-' + q + '-' + level + '.json', JSON.stringify(metrics))
    output.innerText = ids.join(' · ') + '  ' + Object.keys(metrics).length
  } finally {
    engine.dispose()
  }
}
async function main() {
  await bank.art()
  button('精细全景', () => shoot('high', [...modes]))
  button('流畅全景', () => shoot('low', [...modes]))
  button('猫群特写', () => shoot('high', ['gate']))
  button('第二关', () => shoot('high', [...modes], 2))
  output.innerText = '已加载'
}
main().catch((e) => {
  output.innerText = String(e)
})
