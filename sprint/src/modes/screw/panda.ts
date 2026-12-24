import * as T from 'three'
import type { Stage } from '../../core/types'

const { cos, sin, max, min, PI } = Math
type Mood = 'Idle' | 'No' | 'Wave' | 'Jump'
// Cohesive modern blind-box vinyl-toy palette
const fur = 0xff6b2e,
  twig = 0xc92c28,
  cream = 0xfff3de,
  mocha = 0x482233,
  ink = 0x1e0b1d

// Blind-box vinyl collectible bell keeper tucked inside the toy.
// Smooth glossy ellipsoids with conformal eyes (zero brow clipping),
// a shiny golden collar bell, cozy peek-a-boo breathing while trapped,
// and an ecstatic spring bounce + double-paw wave celebration on reveal.
export function bellKeeper(k: Stage, boardPaint: T.Material) {
  const low = k.quality === 'low',
    med = k.quality === 'med'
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
  const creamWhite = 0xfffaf0
  const points = new Map<T.Group, { p: number[]; n: number[]; uv: number[]; rgb: number[]; ix: number[] }>()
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
    const lists = points.get(group) ?? { p: [], n: [], uv: [], rgb: [], ix: [] }
    points.set(group, lists)
    const { p, n, uv, rgb, ix } = lists
    const big = w > 0.159
    const cols = low ? (big ? (group === head ? 10 : 8) : 5) : med ? (big ? 14 : 8) : big ? 20 : 11
    const rows = low
      ? big
        ? group === head
          ? 6
          : 5
        : w < 0.052
          ? 2
          : 3
      : med
        ? big
          ? 8
          : w < 0.052
            ? 4
            : 5
        : big
          ? 13
          : 7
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
        uv.push(j / cols, i / rows)
        // Soft vinyl top-key bounce gradient
        const l = 0.91 + 0.105 * v.y + 0.042 * v.z
        rgb.push(color.r * l, color.g * l, color.b * l)
        if (!i) continue
        const m = first + cols * i + j,
          u = first + cols * i + ((j + 1) % cols)
        if (i > 1) ix.push(m, m - cols, u - cols)
        if (i < rows) ix.push(m, u - cols, u)
      }
    }
  }
  // Plump rounded blind-box body + glossy teal collar + gleaming golden bell
  bun(body, 0, 0.271, 0, 0.244, 0.242, 0.198, mocha)
  bun(body, 0, 0.284, 0.092, 0.226, 0.232, 0.15, fur)
  bun(body, 0, 0.236, 0.168, 0.15, 0.162, 0.094, cream)
  bun(body, 0, 0.43, 0, 0.256, 0.078, 0.248, 0x26d8cc)
  // Shiny golden collar bell with bright studio specular glint and engraved bell slit
  bun(body, 0, 0.346, 0.26, 0.076, 0.078, 0.054, 0xffbe18)
  bun(body, -0.02, 0.369, 0.308, 0.028, 0.028, 0.01, 0xffffc4)
  bun(body, 0, 0.316, 0.31, 0.02, 0.018, 0.007, 0x7c3a0b)
  // Smooth glossy rounded vinyl head (preserving exact conformal face envelope)
  bun(head, 0, 0, 0, 0.371, 0.31, 0.293, fur)
  bun(head, 0, -0.086, 0.093, 0.357, 0.222, 0.24, cream)
  // Cute tiny glossy top tuft well above the conformal brow envelope
  if (!low) bun(head, 0, 0.308, 0.04, 0.072, 0.052, 0.058, 0xff8042, 0.18, 0.25)

  function skin(x: number, y: number) {
    const brow = 0.293 * Math.sqrt(max(0, 1 - (x / 0.371) ** 2 - (y / 0.31) ** 2))
    const cheek = 0.093 + 0.24 * Math.sqrt(max(0, 1 - (x / 0.357) ** 2 - ((y + 0.086) / 0.222) ** 2))
    return (brow + cheek + Math.hypot(brow - cheek, 0.009)) * 0.5
  }
  function marking(
    x: number,
    y: number,
    w: number,
    h: number,
    tint: number,
    angle: number,
    lift: number,
    bulge = 0,
    taper = 0,
  ) {
    const { p, n, uv, rgb, ix } = points.get(head)!
    const large = w > 0.082,
      tiny = w < 0.027
    const columns = low ? (tiny ? 7 : 10) : med ? (tiny ? 9 : 14) : tiny ? 13 : 20
    const rings = tiny ? 1 : large ? (low ? 3 : med ? 4 : 5) : low ? 2 : med ? 3 : 4
    const center = p.length / 3,
      c = cos(angle),
      s = sin(angle)
    color.setHex(tint)
    for (let j = 0; j <= rings; j++) {
      const t = j / rings
      for (let i = 0; i < (j ? columns : 1); i++) {
        const a = (2 * PI * i) / columns,
          u = t * cos(a),
          v0 = t * sin(a)
        const dx = u * w * (1 - v0 * taper),
          dy = v0 * h
        const xx = x + dx * c - dy * s,
          yy = y + dx * s + dy * c
        const z = skin(xx, yy)
        p.push(xx, yy, z + lift + bulge * (1 - t * t))
        const nx = (skin(xx - 0.001, yy) - skin(xx + 0.001, yy)) * 500
        const ny = (skin(xx, yy - 0.001) - skin(xx, yy + 0.001)) * 500
        v.set(nx + (2 * bulge * u) / w, ny + (2 * bulge * v0) / h, 1).normalize()
        n.push(v.x, v.y, v.z)
        uv.push(0.5 + xx, 0.5 + yy)
        const light = 0.935 + 0.065 * v.z + 0.042 * v.y
        rgb.push(color.r * light, color.g * light, color.b * light)
        if (j === 0) continue
        const first = center + 1 + (j - 1) * columns,
          left = first + i,
          right = first + ((i + 1) % columns)
        if (j === 1) ix.push(center, left, right)
        else ix.push(left - columns, left, right, left - columns, right, right - columns)
      }
    }
  }
  const limbs: { hand: T.Group; s: number; marker?: T.Object3D }[] = []
  for (const s of [-1, 1]) {
    bun(head, 0.236 * s, 0.224, 0.008, 0.132, 0.166, 0.11, creamWhite, -0.43 * s, 0.27)
    bun(head, 0.236 * s, 0.224, 0.065, 0.1, 0.128, 0.082, mocha, -0.43 * s, 0.28)
    bun(head, 0.236 * s, 0.208, 0.11, 0.072, 0.084, 0.044, 0xff9284, -0.43 * s, 0.25)
    // Conformal face mask, brows, clean crisp glossy eyes & catchlights (zero bulge clipping)
    marking(0.146 * s, -0.041, 0.093, 0.105, mocha, 0.34 * s, 0.009, 0, 0.16)
    marking(0.146 * s, 0.105, 0.052, 0.019, creamWhite, 0.19 * s, 0.007)
    marking(0.124 * s, -0.017, 0.052, 0.063, ink, 0, 0.017, 0.01)
    marking(0.124 * s - 0.014, 0.006, 0.018, 0.019, 0xffffff, 0, 0.03)
    if (!low) marking(0.124 * s + 0.017, -0.038, 0.01, 0.01, 0xffebd6, 0, 0.03)
    marking(0.222 * s, -0.111, 0.045, 0.021, 0xff7b8a, -0.15 * s, 0.014)
    bun(head, 0.048 * s, -0.122, 0.31, 0.084, 0.063, 0.048, creamWhite)
    bun(body, 0.118 * s, 0.066, 0.061, 0.102, 0.082, 0.116, mocha)
    const hand = new T.Group()
    const shoulder = new T.Vector3(s * 0.165, 0.361, 0.123)
    root.add(hand)
    hand.position.copy(shoulder)
    bun(hand, 0, 0.079, 0, 0.077, 0.128, 0.075, 0xa83236)
    bun(hand, 0, 0.153, 0, 0.09, 0.096, 0.091, mocha)
    if (!low) bun(hand, 0, 0.163, 0.08, 0.042, 0.036, 0.019, 0xff8d8c)
    limbs.push({ hand, s, marker: actor?.getObjectByName(s > 0 ? 'Middle1L' : 'Middle1R') })
  }
  bun(head, 0, -0.152, 0.322, 0.064, 0.062, 0.031, ink)
  bun(head, 0, -0.184, 0.346, 0.038, 0.024, 0.009, 0xff5c80)
  bun(head, 0, -0.092, 0.352, 0.041, 0.029, 0.021, ink, 0, -0.25)
  bun(head, -0.011, -0.083, 0.371, 0.013, 0.008, 0.003, 0xffe8cc)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.255
    bun(
      tail,
      -0.38 * sin(a),
      0.366 * (1 - cos(a)),
      0,
      0.103,
      0.097,
      0.102,
      i === 7 ? cream : i % 2 ? twig : 0xff7a24,
      a,
    )
  }
  for (const { s, hand } of limbs) hand.rotation.set(0.368, 0, -1.59 * s)
  if (low) {
    const whole = {
      p: [] as number[],
      n: [] as number[],
      uv: [] as number[],
      rgb: [] as number[],
      ix: [] as number[],
    }
    for (const [group, source] of points) {
      group.updateMatrix()
      const start = whole.p.length / 3
      for (let i = 0; i < source.p.length; i += 3) {
        v.fromArray(source.p, i).applyMatrix4(group.matrix).toArray(whole.p, whole.p.length)
        v.fromArray(source.n, i).transformDirection(group.matrix).toArray(whole.n, whole.n.length)
      }
      whole.uv.push(...source.uv)
      whole.rgb.push(...source.rgb)
      for (const i of source.ix) whole.ix.push(i + start)
    }
    points.clear()
    points.set(root, whole)
  }
  for (const [group, data] of points) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(data.p, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(data.rgb, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(data.n, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2))
    geo.setIndex(data.ix)
    const mesh = new T.InstancedMesh(geo, boardPaint, 1)
    mesh.setColorAt(0, color.setHex(0xffffff))
    mesh.setMatrixAt(0, matrix.identity())
    mesh.frustumCulled = false
    group.add(mesh)
  }
  points.clear()
  let last: Mood | undefined
  function read(o: T.Object3D) {
    return position.setFromMatrixPosition(matrix.multiplyMatrices(tmp, o.matrixWorld))
  }
  return {
    root,
    pose(time: number, act: Mood, reduce: boolean, reveal: number, trapped = false) {
      const t = reduce ? 0 : time
      const celebrate = reveal > 0.05 || act === 'Jump'
      if (actor && master && !reduce) {
        if (last !== act) {
          k.action(actor, act, 0.123, act === 'Idle')
          last = act
        }
        actor.updateWorldMatrix(true, true)
        tmp.copy(actor.matrixWorld).invert()
        const p = read(master)
        const peekBob = trapped ? 0.018 * sin(t * 3.4) : 0
        head.position.y = 0.677 + (p.y - 0.751) * 0.495 + peekBob
        head.position.x = (p.x - 0.026) * 0.59 + (trapped ? 0.022 * sin(t * 1.9) : 0)
        head.rotation.y =
          act === 'No'
            ? 0.29 * sin(t * 12.21)
            : trapped
              ? 0.18 * sin(t * 2.1)
              : 0.095 * sin(t * 4.4)
        head.rotation.z =
          celebrate
            ? 0.14 * sin(t * 7.8)
            : act === 'Wave'
              ? 0.17 * sin(t * 4.8)
              : trapped
                ? 0.07 * sin(t * 2.7)
                : 0.035 * sin(t * 4.2)
        for (const { s, hand, marker } of limbs) {
          if (!marker) continue
          const w = read(marker)
          const animUp = min(1, max(0, (w.y - 0.316) * 1.91))
          if (celebrate) {
            // Ecstatic double-paw wave celebration on final panel release!
            const wave = 0.28 * sin(t * 13.5 + (s > 0 ? 0 : 1.1))
            hand.rotation.z = -s * (0.34 + wave)
            hand.rotation.x = 0.38 + 0.18 * sin(t * 11 + s)
            hand.position.set(s * 0.235, 0.445 + 0.03 * sin(t * 10), 0.205)
          } else if (trapped && act === 'Idle') {
            // Cozy peek-a-boo paws resting gently near cheeks while peeking inside
            const rest = 0.08 * sin(t * 3.4 + s)
            hand.rotation.z = -s * (1.28 + rest)
            hand.rotation.x = 0.48 + 0.08 * sin(t * 3.4)
            hand.position.set(s * 0.205, 0.375 + 0.014 * sin(t * 3.4), 0.18)
          } else {
            hand.rotation.z = -s * (1.969 - 1.54 * animUp)
            hand.rotation.x = 0.414 + 0.126 * sin(t * 7.6)
            hand.position.set(s * (0.193 + 0.044 * animUp), 0.36 + 0.087 * animUp, 0.165 + 0.047 * animUp)
          }
        }
        tail.rotation.z = (celebrate ? 0.38 : trapped ? 0.24 : 0.202) * sin(t * (celebrate ? 8.5 : 3.9))
      } else if (!low) {
        head.position.set(0, 0.677, 0)
        head.rotation.set(0, 0, 0)
        tail.rotation.z = 0
        for (const { s, hand } of limbs) hand.rotation.set(0.368, 0, -1.59 * s)
      }
      if (reduce) {
        root.scale.set(1, 1, 1)
        root.position.y = 0
        root.rotation.z = 0
        return
      }
      const breath = trapped ? 0.026 * sin(t * 3.6) : 0.016 * sin(t * 4.5)
      const springHop = celebrate ? Math.abs(sin(t * 6.8)) * 0.12 * reveal : 0
      const squash = celebrate ? 0.055 * sin(t * 13.6) * reveal : 0
      root.scale.set(1 - breath - squash, 1 + breath + squash, 1 - breath * 0.5)
      root.position.y = sin(reveal * PI) * 0.28 + springHop
      root.rotation.z =
        low && act === 'No'
          ? 0.13 * sin(11 * t)
          : celebrate
            ? 0.065 * sin(t * 6.8)
            : 0.028 * sin(t * 3.51)
    },
  }
}
