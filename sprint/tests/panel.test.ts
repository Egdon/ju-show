import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { Interface } from '../src/controls'
import { progress } from '../src/power-panel'
import { dict, number, ui } from '../src/core/copy'
import { JuiceController } from '../src/core/juice'
import { modes, powers, type Canvas, type ModeId, type Power } from '../src/core/types'
import { finishHUD, hanCount, images, startHUD, text, viralText } from '../src/paint'
import { makeLevel } from '../src/core/config'
import { renderView } from '../src/view'
import { fixture } from './fixture'
import type { Game } from '../src/game'

type Sample = { label: string; x: number; y: number; opacity: number }
function recorder() {
  const canvas = createCanvas(720, 1280)
  const raw = canvas.getContext('2d') as unknown as Canvas
  const labels: Sample[] = [],
    icons: unknown[] = []
  const c = new Proxy(raw, {
    get(target, key) {
      if (key === 'fillText')
        return (s: string, x: number, y: number) => {
          const m = target.getTransform()
          labels.push({
            label: s,
            x: m.a * x + m.c * y + m.e,
            y: m.b * x + m.d * y + m.f,
            opacity: target.globalAlpha,
          })
          return target.fillText(s, x, y)
        }
      if (key === 'drawImage')
        return (...args: unknown[]) => {
          if (args[0] === images.icon_ad_video) icons.push(args[0])
          return Reflect.apply(target.drawImage, target, args)
        }
      const prop = Reflect.get(target, key, target)
      return typeof prop === 'function' ? prop.bind(target) : prop
    },
    set(target, key, value) {
      return Reflect.set(target, key, value, target)
    },
  })
  return {
    canvas,
    c,
    labels,
    icons,
    clear() {
      labels.length = icons.length = 0
      c.clearRect(0, 0, 720, 1280)
    },
  }
}
type Trace = ReturnType<typeof recorder>
function effects() {
  return new JuiceController({
    sound() {},
    danger() {},
    buzz() {},
    silent: () => false,
    quality: () => 'high',
    reduce: () => false,
  })
}
function drawFX(fx: JuiceController, c: Canvas) {
  startHUD()
  try {
    fx.draw(c)
  } catch (e) {
    finishHUD()
    throw e
  }
  return finishHUD()
}
function verifySlots(trace: Trace, id: ModeId, videos: number) {
  const bottom = trace.labels.filter((v) => v.y > 1080 && v.opacity > 0.9)
  for (const [i, slot] of powers.entries()) {
    const ring = id === 'gate' || id === 'harvest'
    const label = ring && i === 2 ? dict.powerUpBadges.ult : dict.modes[id].powerUps[slot].shortName
    const at = ring ? [80, 225, 608][i] : 160 + i * 200
    assert.ok(
      bottom.some((s) => s.label === label && Math.abs(s.x - at) < 4 && s.y < 1265),
      id + ' ' + label + ' missing from the rendered footer',
    )
  }
  assert.equal(bottom.filter((v) => v.label === dict.powerUpBadges.adFreeTag).length, videos)
  assert.equal(trace.icons.length, videos)
}
function fake(id: ModeId, slot: Power) {
  const stock = { break: 0, magnet: 0, smash: 0 }
  const mode = {
    progress: 0.99,
    status: 'playing',
    suggestPowerUp: () => ({ slot, badge: dict.powerUpBadges.readyHint }),
    canUse: (_id: Power) => true,
  }
  const host = {
    mode,
    level: makeLevel(id, 2),
    now: 0.23,
    skin: 1,
    hotspots: [],
    options: { reduce: false },
    mayUseAd: true,
    simulated: false,
    save: { powerUps: stock },
    offer(name: string) {
      if (!name.startsWith('power:')) return
      return stock[name.slice(6) as Power] > 0 ? 'stock' : host.mayUseAd ? 'video' : 'wait'
    },
  }
  return host
}
async function withIcon(work: () => void | Promise<void>) {
  const prior = images.icon_ad_video
  images.icon_ad_video = (await loadImage(
    readFileSync(new URL('../assets/vfx-ui/icon_ad_video.png', import.meta.url)),
  )) as unknown as CanvasImageSource & { width: number; height: number }
  try {
    await work()
  } finally {
    images.icon_ad_video = prior
  }
}

test('panel / native canvas observes all six zero-stock panels, real video art and exactly one recommended action', async () => {
  await withIcon(() => {
    const trace = recorder()
    for (const id of modes)
      for (const pick of powers) {
        const host = fake(id, pick),
          u = new Interface(trace.c, host as unknown as Game)
        const scaled: string[] = []
        const pose = u.pose.bind(u)
        u.pose = (name, x, y, w, h, draw, scale = 1) => {
          if (name.startsWith('power:') && scale > 1) scaled.push(name)
          pose(name, x, y, w, h, draw, scale)
        }
        for (const value of [0.72, 0.86, 0.99]) {
          trace.clear()
          scaled.length = 0
          host.mode.progress = value
          progress(u)
          verifySlots(trace, id, 3)
          assert.deepEqual(scaled, ['power:' + pick])
          assert.equal(trace.labels.filter((l) => l.label === dict.powerUpBadges.readyHint).length, 1)
        }
        trace.clear()
        scaled.length = 0
        host.mode.canUse = () => false
        progress(u)
        verifySlots(trace, id, 3)
        assert.deepEqual(scaled, [])
        host.mode.canUse = () => true
        trace.clear()
        host.mayUseAd = false
        progress(u)
        verifySlots(trace, id, 0)
        assert.deepEqual(scaled, [])
        trace.clear()
        host.save.powerUps[pick] = 2
        progress(u)
        verifySlots(trace, id, 0)
        assert.deepEqual(scaled, ['power:' + pick])
        assert.ok(trace.labels.some((s) => s.label === '2' && s.y > 1080))
      }
  })
})

test('panel / simultaneous floats never erase stock labels or the video action in the real host', async () => {
  await withIcon(async () => {
    const f = fixture(),
      trace = recorder()
    try {
      await f.game.boot()
      for (const id of modes) {
        await f.game.begin(makeLevel(id, 1))
        for (const slot of powers) f.save.powerUps[slot] = 0
        f.game.fx.reset()
        f.game.fx.pop(360, 331, '一二三四五')
        f.game.fx.pop(360, 331, '六七八九十')
        f.game.fx.pop(360, 331, '下一条')
        for (let j = 0; j < 7; j++) f.game.fx.pop(230 + 20 * j, 725, '+' + j)
        trace.clear()
        renderView(trace.c, f.game, { width: 720, height: 1280, stretch: 1 }, 1)
        assert.equal(f.game.hudCount, 10)
        assert.equal(trace.labels.filter((l) => ['一二三四五', '六七八九十'].includes(l.label)).length, 2)
        assert.equal(
          trace.labels.some((l) => l.label === '下一条'),
          false,
        )
        verifySlots(trace, id, 3)
        assert.equal(trace.labels.filter((l) => l.label === ui.adSim).length, 3)
        trace.clear()
        f.game.fx.tick(0.83)
        renderView(trace.c, f.game, { width: 720, height: 1280, stretch: 1 }, 1)
        assert.equal(f.game.hudCount, 3)
        assert.ok(trace.labels.some((l) => l.label === '下一条'))
        verifySlots(trace, id, 3)
      }
    } finally {
      f.game.destroy()
    }
  })
})

test('panel / 10 real Han counted once, screen overflow and unqueueable captions both throw', () => {
  const trace = recorder(),
    fx = effects()
  const phrase = '一二三四五六七八九十'
  assert.equal(hanCount('A×23，！𠀀漢字'), 3)
  for (const render of [text, viralText]) {
    startHUD()
    try {
      render(trace.c, phrase, 360, 240, 34)
      assert.throws(() => render(trace.c, '十', 120, 241, 34), /Han overflow 11\/10/)
    } finally {
      finishHUD()
    }
    assert.throws(() => fx.pop(300, 450, phrase + '字'), /Han overflow/)
  }
})

test('panel / actual streak thresholds and successful criticals use dictionary copy without treating sound pitch as a combo', () => {
  const fx = effects(),
    trace = recorder()
  fx.sound('gate_shoot_pop', 12)
  fx.hit(360, 460, 3)
  assert.equal(drawFX(fx, trace.c), 0)
  for (const [i, step] of dict.comboLadder.entries()) {
    trace.clear()
    fx.combo(step.min)
    fx.combo(step.min)
    fx.crit(180, 540)
    fx.crit(181, 540)
    const phrase = number(step.text, step.min),
      critical = dict.critPops[i % dict.critPops.length]
    assert.equal(drawFX(fx, trace.c), hanCount(phrase) + hanCount(critical))
    assert.deepEqual(
      trace.labels.map((x) => x.label),
      [phrase, critical],
    )
    fx.tick(0.84)
  }
  assert.equal(fx.pending, 0)
})

test('panel / bursts queue every message and eventually drain without displacing numeric feedback', () => {
  const fx = effects(),
    trace = recorder()
  const burst = Array.from({ length: 16 }, (_, i) => dict.modes.screw.milestonePops.chainPull + i)
  for (const msg of burst) fx.pop(360, 477, msg)
  for (let i = 1; i <= 9; i++) fx.pop(360, 641, i)
  for (let i = 0; i < 9; i++) {
    assert.ok(drawFX(fx, trace.c) <= 10)
    fx.tick(0.83)
  }
  assert.deepEqual(
    trace.labels.filter((v) => hanCount(v.label) > 0).map((v) => v.label),
    burst,
  )
  assert.equal(trace.labels.filter((v) => !hanCount(v.label)).length, 9)
  assert.equal(fx.pending, 0)
})

test('panel / simultaneous full buses aggregate visibly and a different caption gets its own lane', () => {
  const fx = effects(),
    trace = recorder()
  const { busFull, mysteryReveal } = dict.modes.bus.milestonePops
  for (let i = 0; i < 5; i++) fx.pop(360, 423, busFull)
  fx.pop(360, 423, mysteryReveal)
  assert.equal(drawFX(fx, trace.c), hanCount(busFull) + hanCount(mysteryReveal))
  assert.deepEqual(
    trace.labels.map((p) => p.label),
    [busFull + ' ×5', mysteryReveal],
  )
  assert.ok(Math.abs(trace.labels[0].y - trace.labels[1].y) > 100)
  fx.tick(0.85)
  assert.equal(fx.pending, 0)
})

test('panel / rapid streaks advance one live counter, waiting for real capacity when its text grows', () => {
  const fx = effects(),
    trace = recorder()
  fx.pop(350, 510, '一二三四五六七')
  fx.combo(2)
  assert.equal(drawFX(fx, trace.c), 9)
  fx.combo(6)
  assert.equal(drawFX(fx, trace.c), 9)
  fx.tick(0.83)
  trace.clear()
  assert.equal(drawFX(fx, trace.c), 4)
  assert.deepEqual(
    trace.labels.map((l) => l.label),
    [number(dict.comboLadder[2].text, 6)],
  )
  for (const step of dict.comboLadder.slice(3)) fx.combo(step.min)
  trace.clear()
  drawFX(fx, trace.c)
  assert.deepEqual(
    trace.labels.map((l) => l.label),
    [number(dict.comboLadder.at(-1)!.text, 20)],
  )
  fx.tick(0.83)
  assert.equal(fx.pending, 0)
})

test('panel / simultaneous numeric pops fan apart so numbers never overlap on identical coordinates', () => {
  const fx = effects(),
    trace = recorder()
  for (let i = 1; i <= 5; i++) fx.pop(360, 620, '+' + i * 10)
  drawFX(fx, trace.c)
  assert.equal(trace.labels.length, 5)
  for (let i = 0; i < trace.labels.length; i++)
    for (let j = i + 1; j < trace.labels.length; j++) {
      const a = trace.labels[i],
        b = trace.labels[j]
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 30, 'overlapping pops ' + a.label + ' ' + b.label)
    }
  fx.tick(0.85)
  assert.equal(fx.pending, 0)
})

test('panel / repeated combo captions never append a second multiplier and production guards do not throw', () => {
  const fx = effects(),
    trace = recorder()
  const top = number(dict.comboLadder.at(-1)!.text, 20)
  fx.pop(360, 420, top)
  fx.pop(360, 420, top)
  drawFX(fx, trace.c)
  assert.deepEqual(
    trace.labels.map((p) => p.label),
    [top],
  )
  assert.ok(!trace.labels[0].label.includes(' ×2'))
  const prev = (globalThis as Record<string, unknown>).PRODUCTION_BUILD
  const warn = console.warn
  const warnings: string[] = []
  console.warn = (...args: unknown[]) => warnings.push(args.join(' '))
  ;(globalThis as Record<string, unknown>).PRODUCTION_BUILD = true
  try {
    assert.doesNotThrow(() => fx.pop(360, 420, '一二三四五六七八九十一'))
    startHUD()
    try {
      text(trace.c, '一二三四五六七八九十', 360, 240, 34)
      assert.doesNotThrow(() => text(trace.c, '溢', 360, 280, 34))
    } finally {
      assert.equal(finishHUD(), 10)
    }
    assert.ok(warnings.length >= 2)
  } finally {
    console.warn = warn
    if (prev === undefined) delete (globalThis as Record<string, unknown>).PRODUCTION_BUILD
    else (globalThis as Record<string, unknown>).PRODUCTION_BUILD = prev
  }
})

test('panel / progress percentage sits cleanly to the right of the star track across all progress values', () => {
  const trace = recorder()
  const host = fake('gate', 'break')
  const u = new Interface(trace.c, host as unknown as Game)
  for (const pct of [0, 0.44, 0.55, 0.6, 1]) {
    trace.clear()
    host.mode.progress = pct
    progress(u)
    const label = trace.labels.find((l) => l.label === Math.floor(pct * 100) + '%' && l.y < 100)
    assert.ok(label, 'missing percentage at ' + pct)
    assert.ok(label.x >= 520, 'percentage must stay right of moving star at ' + pct + ': ' + label.x)
  }
})
