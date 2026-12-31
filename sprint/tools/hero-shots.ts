// Deterministic hero close-ups for the check-in skin / hit / victory PR.
// Run: node tools/studio.mjs hero-shots  then open ?batch=1
import * as T from 'three'
import type { Face, Quality } from '../src/core/types'
import { WorldRenderer } from '../src/world/render'
import { bank, canvas, c, output, send, jpeg } from './capture'

const size = 720
canvas.width = canvas.height = size

type Shot = {
  name: string
  skin: number
  face: Face
  pose: 'idle' | 'run' | 'happy'
  hitAt?: number
  yaw?: number
  t?: number
}

const shots: Shot[] = [
  // Three-quarter front: face, medal, crown, shades.
  { name: 'skin-0-run', skin: 0, face: 'smirk_scheming', pose: 'run', t: 0.55, yaw: 2.55 },
  { name: 'skin-2-shades', skin: 2, face: 'smirk_scheming', pose: 'run', t: 0.55, yaw: 2.55 },
  { name: 'skin-3-medal', skin: 3, face: 'smirk_scheming', pose: 'run', t: 0.55, yaw: 2.55 },
  { name: 'skin-7-crown', skin: 7, face: 'smirk_scheming', pose: 'run', t: 0.55, yaw: 2.55 },
  // Rear three-quarter so the crimson cape width reads clearly.
  { name: 'skin-0-cape-ref', skin: 0, face: 'smirk_scheming', pose: 'run', t: 0.55, yaw: 0.55 },
  { name: 'skin-5-cape', skin: 5, face: 'smirk_scheming', pose: 'run', t: 0.55, yaw: 0.55 },
  { name: 'victory-shades', skin: 0, face: 'shades_jackpot', pose: 'happy', t: 1.35, yaw: 0.08 },
  // Hit jolt peaks ~0.067s into the clip; three-quarter front shows the lean.
  { name: 'hit-recoil', skin: 0, face: 'panic_roll', pose: 'run', hitAt: 0.04, t: 0.11, yaw: 2.85 },
]

async function capture(quality: Quality = 'high') {
  const gl = new WorldRenderer(document.createElement('canvas'), bank, quality)
  try {
    await bank.ensure('gate', quality)
    for (const shot of shots) {
      const v = { width: size, height: size, stretch: 1 }
      gl.ready({}, 'gate', v, quality, (k) => {
        k.skin = shot.skin
        k.scene.background = new T.Color(0x1a2740)
        const rig = k.hero()!
        k.group.add(rig.root)
        rig.root.scale.setScalar(210)
        rig.root.position.set(0, -280, 0)
        rig.root.rotation.set(0.08, Math.PI + (shot.yaw ?? 0), 0, 'YXZ')
        rig.face!(shot.face)
        let hit = false
        return {
          sync(t) {
            if (shot.hitAt !== undefined && !hit && t >= shot.hitAt) {
              rig.hit()
              hit = true
            }
            rig.drive(0, shot.pose === 'run' ? 5.9 : 0, false)
            rig.pose(t, shot.pose)
          },
        }
      })
      const at = shot.t ?? 0.5
      for (let j = 0; j < 40; j++) gl.frame(j / 60 + at * 0.05, 1 / 60, 1, undefined, true)
      gl.frame(at, 1 / 60, 1)
      c.drawImage(gl.surface, 0, 0, size, size)
      await send(shot.name + '.jpg', jpeg(canvas, 0.94))
      output.innerText = shot.name
      gl.free()
    }
    await send('hero-shots-done.json', JSON.stringify({ time: new Date().toISOString(), shots: shots.map((s) => s.name) }))
    output.innerText = 'done ' + shots.length
  } finally {
    gl.dispose()
  }
}

async function main() {
  await bank.art()
  if (location.search.includes('batch')) await capture('high')
  else {
    const el = document.createElement('button')
    el.innerText = 'Dario 验收截图'
    el.onclick = () => capture('high')
    document.querySelector('nav')!.appendChild(el)
    output.innerText = '已加载'
  }
}
main().catch((e) => {
  output.innerText = String(e)
  console.error(e)
})
