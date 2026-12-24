import * as T from 'three'
import type { Stage } from '../../core/types'

const { cos, sin, max, min, PI } = Math
type Mood = 'Idle' | 'No' | 'Wave' | 'Jump'
const fur = 0xf95920,
  twig = 0xb21d23,
  cream = 0xffeed2,
  mocha = 0x512133,
  ink = 0x290f25

// A little bell keeper to greet the cat after the last panel is gone.
// Use only the imported motion tracks. All visible parts are original soft
// solids, from the ivory mask to the thick, curling, banded tail.
export function bellKeeper(k: Stage, boardPaint: T.Material) {
  const low = k.quality === 'low'
  const root = new T.Group(),
    body = new T.Group(),
    head = new T.Group(),
    tail = new T.Group()
  root.name = 'Bell keeper'
  root.add(body, head, tail)
  head.position.y = 0.677
  tail.position.set(-0.125, 0.256, -0.071)
  const actor = low ? undefined : k.model('char_redpanda_biped', 1)
  if (actor) {
    actor.traverse((obj) => {
      if (obj instanceof T.Mesh) obj.visible = false
    })
    root.add(actor)
  }
  const master = actor?.getObjectByName('Head')
  const tmp = new T.Matrix4(),
    matrix = new T.Matrix4()
  const position = new T.Vector3()
  const creamWhite = 0xfff8e6
  // Tapered ellipsoids with smooth normals; use short rings for the pocket
  // silhouette and fuller round forms for the foreground version.
  const points = new Map<T.Group, { p: number[]; n: number[]; rgb: number[]; ix: number[] }>()
  const v = new T.Vector3(),
    color = new T.Color()
  function bun(
    group: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    a = 0,
    tip = 0,
  ) {
    const lists = points.get(group) ?? { p: [], n: [], rgb: [], ix: [] }
    points.set(group, lists)
    const { p, n, rgb, ix } = lists
    const big = w > 0.159
    const cols = low ? (big ? 8 : 5) : big ? 20 : 11
    const rows = low ? (big ? 5 : w < 0.052 ? 2 : 3) : big ? 13 : 7
    const sn = sin(a),
      cs = cos(a)
    const first = p.length / 3
    color.setHex(tint)
    for (let i = 0; i <= rows; i++) {
      const r = PI * (i / rows - 0.5),
        dy = sin(r),
        rad = cos(r)
      for (let j = 0; j < cols; j++) {
        const b = (2 * PI * j) / cols,
          q = rad * sin(b),
          f = rad * cos(b)
        const slope = 1 - dy * tip
        const left = w * q * slope,
          up = h * dy,
          back = d * f * slope
        p.push(x + cs * left - sn * up, y + sn * left + cs * up, z + back)
        const nx = q / w,
          ny = (dy * slope + tip * rad * rad) / h
        v.set(cs * nx - sn * ny, sn * nx + cs * ny, f / d).normalize()
        n.push(v.x, v.y, v.z)
        const l = 0.904 + 0.112 * v.y + 0.035 * v.z
        rgb.push(color.r * l, color.g * l, color.b * l)
        if (!i) continue
        const m = first + cols * i + j,
          u = first + cols * i + ((j + 1) % cols)
        if (i > 1) ix.push(m, m - cols, u - cols)
        if (i < rows) ix.push(m, u - cols, u)
      }
    }
  }
  bun(body, 0, 0.271, 0, 0.236, 0.237, 0.191, mocha)
  bun(body, 0, 0.284, 0.091, 0.219, 0.228, 0.146, fur)
  bun(body, 0, 0.236, 0.164, 0.144, 0.157, 0.091, cream)
  bun(body, 0, 0.43, 0, 0.248, 0.075, 0.243, 0x0bc9c8)
  bun(body, 0, 0.347, 0.256, 0.071, 0.073, 0.049, 0xffae0a)
  bun(body, -0.019, 0.368, 0.299, 0.027, 0.026, 0.009, 0xfffc9e)
  bun(body, 0, 0.318, 0.302, 0.018, 0.017, 0.006, 0x7c3a0b)
  bun(head, 0, 0, 0, 0.371, 0.31, 0.293, fur)
  bun(head, 0, -0.086, 0.093, 0.357, 0.222, 0.24, cream)
  const limbs: { hand: T.Group; s: number; marker?: T.Object3D }[] = []
  for (const s of [-1, 1]) {
    bun(head, 0.236 * s, 0.224, 0.008, 0.13, 0.164, 0.109, creamWhite, -0.43 * s, 0.27)
    bun(head, 0.236 * s, 0.224, 0.065, 0.099, 0.127, 0.081, mocha, -0.43 * s, 0.28)
    bun(head, 0.236 * s, 0.208, 0.11, 0.071, 0.083, 0.044, 0xfe8875, -0.43 * s, 0.25)
    bun(head, 0.149 * s, 0.013, 0.204, 0.145, 0.145, 0.112, 0xdf421a, -0.341 * s)
    bun(head, 0.155 * s, 0.123, 0.244, 0.079, 0.038, 0.04, creamWhite, 0.291 * s)
    bun(head, 0.141 * s, -0.056, 0.252, 0.103, 0.111, 0.081, mocha, -0.165 * s)
    bun(head, 0.124 * s, -0.021, 0.312, 0.055, 0.07, 0.041, ink)
    bun(head, 0.124 * s - 0.011, 0.001, 0.352, 0.022, 0.023, 0.01, 0xffffff)
    if (!low) bun(head, 0.124 * s + 0.019, -0.044, 0.347, 0.01, 0.012, 0.005, 0xffffff)
    bun(head, 0.213 * s, -0.122, 0.293, 0.057, 0.027, 0.014, 0xff6b7a, -0.29 * s)
    bun(head, 0.053 * s, -0.117, 0.321, 0.096, 0.079, 0.051, creamWhite)
    bun(body, 0.118 * s, 0.066, 0.061, 0.099, 0.079, 0.114, mocha)
    const hand = new T.Group()
    const shoulder = new T.Vector3(s * 0.165, 0.361, 0.123)
    root.add(hand)
    hand.position.copy(shoulder)
    bun(hand, 0, 0.079, 0, 0.075, 0.126, 0.073, 0x9a2830)
    bun(hand, 0, 0.153, 0, 0.087, 0.093, 0.089, mocha)
    if (!low) bun(hand, 0, 0.163, 0.078, 0.04, 0.034, 0.018, 0xfc8581)
    limbs.push({ hand, s, marker: actor?.getObjectByName(s > 0 ? 'Middle1L' : 'Middle1R') })
  }
  bun(head, 0, -0.148, 0.324, 0.074, 0.079, 0.032, ink)
  bun(head, 0, -0.185, 0.35, 0.048, 0.035, 0.019, 0xff5077)
  bun(head, 0, -0.086, 0.362, 0.049, 0.036, 0.034, ink, 0, -0.25)
  bun(head, -0.012, -0.074, 0.392, 0.017, 0.009, 0.005, 0xffe1bf)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.255
    bun(
      tail,
      -0.38 * sin(a),
      0.366 * (1 - cos(a)),
      0,
      0.1,
      0.094,
      0.099,
      i === 7 ? cream : i % 2 ? twig : 0xfb721d,
      a,
    )
  }
  function mesh(node: T.Group, lists: { p: number[]; n: number[]; rgb: number[]; ix: number[] }) {
    const geo = new T.BufferGeometry()
    for (const [name, values] of [
      ['position', lists.p],
      ['color', lists.rgb],
      ['normal', lists.n],
    ] as const)
      geo.setAttribute(name, new T.Float32BufferAttribute(values, 3))
    geo.setIndex(lists.ix)
    const m = new T.Mesh(
      geo,
      new T.MeshPhongMaterial({ vertexColors: true, shininess: 27, specular: 0x292326, side: T.DoubleSide }),
    )
    node.add(m)
  }
  for (const [group, storage] of points) mesh(group, storage)
  points.clear()
  for (const { s, hand } of limbs) hand.rotation.set(0.368, 0, -1.59 * s)
  if (low) k.batch(root)
  // Use the already lit wooden-board pass for the keeper. A fresh program
  // at the first dropped panel used to synchronously stall the WebGL queue.
  // The single identity instance matches the board's per-instance tint.
  {
    const parts: T.Mesh[] = []
    root.traverseVisible((o) => {
      if (o instanceof T.Mesh) parts.push(o)
    })
    for (const part of parts) {
      const parent = part.parent!
      const shared = new T.InstancedMesh(part.geometry, boardPaint, 1)
      shared.setColorAt(0, new T.Color(0xffffff))
      shared.setMatrixAt(0, part.matrix)
      shared.frustumCulled = false
      parent.remove(part)
      parent.add(shared)
      if (!Array.isArray(part.material)) part.material.dispose()
    }
  }
  let last: Mood | undefined
  function read(o: T.Object3D) {
    return position.setFromMatrixPosition(matrix.multiplyMatrices(tmp, o.matrixWorld))
  }
  return {
    root,
    pose(time: number, act: Mood, reduce: boolean, reveal: number) {
      const t = reduce ? 0 : time
      if (actor && master && !reduce) {
        if (last !== act) {
          k.action(actor, act, 0.123, act === 'Idle')
          last = act
        }
        actor.updateWorldMatrix(true, true)
        tmp.copy(actor.matrixWorld).invert()
        const p = read(master)
        head.position.y = 0.677 + (p.y - 0.751) * 0.495
        head.position.x = (p.x - 0.026) * 0.59
        head.rotation.y = act === 'No' ? 0.29 * sin(t * 12.21) : 0.071 * sin(t * 3.3)
        head.rotation.z = (act === 'Wave' ? 0.161 : 0.032) * sin(t * 4.2)
        for (const { s, hand, marker } of limbs) {
          if (!marker) continue
          const w = read(marker)
          const up = min(1, max(0, (w.y - 0.316) * 1.91))
          hand.rotation.z = -s * (1.969 - 1.54 * up)
          hand.rotation.x = 0.414 + 0.126 * sin(t * 7.6)
          hand.position.set(s * (0.193 + 0.044 * up), 0.36 + 0.087 * up, 0.165 + 0.047 * up)
        }
        tail.rotation.z = 0.202 * sin(t * 3.57)
      } else if (!low) {
        head.position.set(0, 0.677, 0)
        head.rotation.set(0, 0, 0)
        tail.rotation.z = 0
        for (const { s, hand } of limbs) hand.rotation.set(0.368, 0, -1.59 * s)
      }
      const bounce = reduce ? 0 : 0.014 * sin(t * 4.27)
      root.scale.set(1 - bounce, 1 + bounce, 1)
      root.position.y = reduce ? 0 : sin(reveal * PI) * 0.227
      root.rotation.z = low && act === 'No' ? 0.13 * sin(11 * t) : 0.026 * sin(t * 3.51)
    },
  }
}
