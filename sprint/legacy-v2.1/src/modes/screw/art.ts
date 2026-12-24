import type { Plate, Plan } from './level'

export type Shape = 'pane' | 'glass' | 'trim' | 'seal' | 'triangle' | 'gem' | 'arch' | 'deck' | 'shade'
export type Detail = {
  kind: Shape
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  color: string
  a: number
}
type Vertex = [number, number]
function rounded(r: number, steps = 2) {
  const pts: Vertex[] = []
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5
    const x = i === 0 || i === 3 ? 1 : -1,
      y = i < 2 ? 1 : -1
    for (let j = 0; j <= steps; j++) {
      const t = a + (j * Math.PI * 0.5) / steps
      pts.push([x * (1 - r) + r * Math.cos(t), y * (1 - r) + r * Math.sin(t)])
    }
  }
  return pts
}
function ring(n: number) {
  return Array.from({ length: n }, (_, i): Vertex => [
    Math.cos((i * 2 * Math.PI) / n),
    Math.sin((i * 2 * Math.PI) / n),
  ])
}
export const paths: Record<Shape, Vertex[]> = {
  pane: rounded(0.12),
  glass: rounded(0.12),
  trim: rounded(0.24, 1),
  seal: ring(12),
  triangle: [
    [-1, -1],
    [1, -1],
    [0, 1],
  ],
  gem: [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ],
  arch: [
    [1, -1],
    ...ring(16)
      .slice(0, 9)
      .map(([x, y]): Vertex => [x, 0.22 + y * 0.78]),
    [-1, -1],
  ],
  deck: ring(32),
  shade: ring(16),
}

// Shell dye, roof, light fascia, lacquer, mullion, inner panel.
const swatches = [
  ['#ffad55', '#fa4260', '#fff3bf', '#bd3e49', '#167186', '#36d2cd'],
  ['#b7bcff', '#6863ef', '#fff4c1', '#664c9c', '#633691', '#ff9478'],
  ['#4cbdd8', '#ffa82c', '#fef6c0', '#895338', '#233e83', '#fc6a5e'],
  ['#f77357', '#23b8b7', '#ffed99', '#873445', '#144468', '#ffb13f'],
  ['#a481ef', '#2074ac', '#ffe6a7', '#542471', '#14645c', '#17dbc6'],
  ['#fed690', '#f76349', '#fff5d6', '#cc5740', '#942846', '#fa779b'],
  ['#ea5154', '#0db39c', '#fff2a6', '#9f233e', '#15596c', '#13cabb'],
  ['#ff7966', '#f4ece4', '#ffefb6', '#7e3a4d', '#116a80', '#49debd'],
]
function factory() {
  const shapes: Detail[] = []
  function add(
    kind: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    a = 0,
  ) {
    shapes.push({ kind, x, y, z, w, h, d, color, a })
  }
  const bar = (x: number, y: number, z: number, w: number, h: number, c: string, a = 0, d = 6) =>
    add('trim', x, y, z, w, h, d, c, a)
  const dot = (x: number, y: number, z: number, w: number, h: number, c: string, a = 0, d = 5) =>
    add('seal', x, y, z, w, h, d, c, a)
  return { shapes, add, bar, dot }
}
export function plateArt(g: Plan, p: Plate, low: boolean) {
  const { shapes, add, bar, dot } = factory()
  const { w, h, face, layer, strip } = p
  const can = g.name === 'fish_can',
    roof = !can && face >= 4,
    front = face === 0 || face === 2
  const [wall, roofColor, light, wood, trim, accent] =
    swatches[
      [
        'cat_cottage',
        'cat_castle',
        'fish_can',
        'gold_chariot',
        'peacock_throne',
        'lucky_cat',
        'crown_tower',
        'sushi_boat',
      ].indexOf(g.name)
    ]
  const shade = layer === 0 ? (roof ? roofColor : wall) : layer === 1 ? accent : wood
  const gold = '#ffbe35',
    ivory = '#fff8dc',
    navy = '#283b68'
  const lid = can && face === 8
  add(lid ? 'seal' : layer === 0 ? 'glass' : 'pane', 0, 0, -10, w, h, 19, shade)
  if (layer > 0) {
    bar(0, h * 0.435, 8, w * 0.85, 7, light)
    bar(0, -h * 0.435, 8, w * 0.85, 7, trim)
    if (!low) add('gem', 0, 0, 9, Math.min(w, h) * 0.24, Math.min(w, h) * 0.22, 4, gold)
  } else if (lid) {
    dot(0, 0, 8, w * 0.94, h * 0.94, gold)
    dot(0, 0, 13, w * 0.83, h * 0.83, '#fce384')
    dot(0, 0, 17, w * 0.48, h * 0.48, trim)
    dot(0, 0, 21, w * 0.34, h * 0.34, gold)
  } else if (can) {
    for (const dy of [-1, 1]) {
      bar(0, h * 0.44 * dy, 8, w, 18, gold)
      bar(0, h * 0.391 * dy, 8, w, 6, light)
    }
    add('gem', 0, 0, 8, w * 0.7, h * 0.3, 8, light)
    dot(0, 0, 14, w * 0.34, w * 0.2, wood)
    add('triangle', w * 0.19, 0, 14, w * 0.19, w * 0.14, 5, wood, Math.PI / 2)
  } else if (roof) {
    // Raised standing seams and staggered enamel shingles.
    const lines = low ? 2 : p.parts === 1 ? 4 : 2
    for (let i = 1; i < lines; i++) {
      const y = h * (i / lines - 0.5)
      bar(0, y, 8, w * 0.97, 7, wood)
      bar(0, y + 4, 10, w * 0.97, 4, '#ffaf96')
    }
    if (!low)
      for (let i = 0; i < lines; i++) {
        for (let j = -1; j <= 1; j++) {
          const x = w * (j * 0.3 + (i % 2 ? 0.07 : -0.07))
          bar(x, h * ((i + 0.5) / lines - 0.5), 9, 5, (h / lines) * 0.89, wood)
        }
      }
    for (const sx of [-1, 1]) bar(sx * (w * 0.5 - 10), 0, 9, 21, h + 8, light)
    bar(0, -h * 0.5, 6, w + 10, 18, wood, 0, 13)
    bar(0, -h * 0.5 + 7, 12, w + 10, 8, gold)
    if (strip === 0) {
      bar(0, h * 0.5, 3, w + 12, 18, trim, 0, 20)
      bar(0, h * 0.5 + 4, 22, w + 13, 8, light)
    }
    if (g.name === 'sushi_boat') {
      for (const x of [-0.36, -0.12, 0.12, 0.36]) bar(w * x, 0, 12, w * 0.105, h * 0.95, '#fd6566')
    }
    if (g.name === 'cat_castle' || g.name === 'crown_tower') {
      for (const x of [-0.36, 0, 0.36]) add('gem', w * x, 0, 12, 24, 35, 7, gold)
    }
  } else {
    const upper = strip === 0,
      lower = strip === p.parts - 1
    if (front && upper) {
      const rise = g.rise
      add('triangle', 0, h / 2 + rise * 0.46, -9, w + 10, rise + 8, 21, wall)
      const a = Math.atan2(rise, w / 2)
      for (const sign of [-1, 1]) {
        bar(
          sign * w * 0.25,
          h * 0.5 + rise * 0.47,
          10,
          Math.hypot(w * 0.5, rise) + 16,
          20,
          wood,
          -sign * a,
          11,
        )
        bar(
          sign * w * 0.25,
          h * 0.5 + rise * 0.47 + 8,
          20,
          Math.hypot(w * 0.5, rise) + 14,
          9,
          light,
          -sign * a,
        )
      }
      if ((g.name === 'cat_cottage' || g.name === 'lucky_cat') && face === 0) {
        for (const sign of [-1, 1]) {
          const x = sign * w * 0.326,
            y = h / 2 + rise * 0.57
          add('triangle', x, y, 4, w * 0.26, 101, 20, wood, -sign * 0.24)
          add('triangle', x, y + 4, 24, w * 0.237, 87, 5, light, -sign * 0.24)
          add('triangle', x, y + 2, 29, w * 0.142, 52, 5, '#ff837e', -sign * 0.24)
        }
      }
      if (g.name === 'cat_castle') {
        for (const sign of [-1, 1]) {
          const x = sign * (w * 0.5 + 17)
          bar(x, h / 2 + 3, 3, 69, 134, light, 0, 26)
          bar(x, h / 2 + 11, 29, 25, 47, trim)
          bar(x, h / 2 + 69, 8, 73, 18, gold, 0, 21)
          add('triangle', x, h / 2 + 104, 3, 88, 68, 26, roofColor)
          dot(x, h / 2 + 142, 13, 22, 22, gold)
        }
      }
      if (g.name === 'crown_tower') {
        bar(0, h / 2 + rise, 9, 11, 62, gold)
        dot(0, h / 2 + rise + 24, 13, 28, 28, gold)
        for (const sign of [-1, 1]) bar(sign * w * 0.41, h / 2 - 6, 10, w * 0.44, 19, trim, sign * 0.24)
      }
      if (g.name === 'peacock_throne' && face === 0) {
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.39
          dot(Math.sin(a) * 127, h / 2 + Math.cos(a) * 105, 5, 65, 143, gold, -a)
          dot(Math.sin(a) * 127, h / 2 + Math.cos(a) * 105, 11, 54, 123, accent, -a)
          dot(Math.sin(a) * 150, h / 2 + Math.cos(a) * 132, 16, 32, 52, roofColor, -a)
        }
      }
      if (g.name === 'sushi_boat') {
        bar(0, h / 2 + rise + 12, 7, 12, 89, wood)
        add('triangle', 26, h / 2 + rise + 35, 8, 46, 61, 8, '#ff5646', -Math.PI * 0.5)
      }
      if (rise >= 86) {
        const py = h / 2 + rise * 0.32
        dot(0, py, 11, 85, 85, wood)
        dot(0, py + 2, 18, 74, 74, gold)
        dot(0, py + 2, 22, 63, 63, trim)
        dot(0, py - 6, 27, 33, 23, ivory)
        for (let i = -1; i <= 1; i++) dot(i * 16, py + 12 - Math.abs(i) * 5, 27, 12, 16, ivory, -i * 0.32)
      }
    }
    for (const sx of [-1, 1]) bar(sx * (w * 0.5 - 5), 0, 3, 29, h, light, 0, 14)
    bar(0, h * 0.5 - 5, 8, w + 8, 17, wood)
    bar(0, h * 0.5, 13, w + 7, 9, light)
    bar(0, -h * 0.5 + 5, 7, w + 4, 19, wood)
    if (lower) bar(0, -h * 0.5 + 17, 8, w, 8, light)
    if (g.name === 'lucky_cat' && front && upper) {
      for (const sign of [-1, 1]) {
        dot(sign * w * 0.21, h * 0.079, 12, 30, 38, navy)
        dot(sign * w * 0.21 + 4, h * 0.079 + 8, 17, 10, 10, ivory)
        dot(sign * w * 0.28, -h * 0.054, 12, 44, 21, '#ff9788')
        bar(sign * 17, -h * 0.08, 13, 43, 9, wood, sign * 0.54)
      }
      add('triangle', 0, -h * 0.036, 15, 43, 22, 7, '#fb6972', Math.PI)
      bar(0, -h * 0.28, 11, w * 0.88, 18, wood)
    } else if (front && lower) {
      const dh = Math.min(160, h * 0.61)
      const dy = -h / 2 + dh / 2 + 18
      add('arch', 0, dy, 9, w * 0.373, dh, 8, wood)
      add('arch', 0, dy - 4, 16, w * 0.317, dh - 10, 6, light)
      add('arch', 0, dy - 7, 21, w * 0.275, dh - 15, 6, trim)
      if (!low) for (const x of [-0.07, 0, 0.07]) bar(x * w, dy - 11, 26, 4, dh * 0.67, accent)
      dot(0, dy + dh * 0.166, 27, dh * 0.277, dh * 0.277, wood)
      dot(0, dy + dh * 0.166, 32, dh * 0.215, dh * 0.215, '#ffe583')
      dot(w * 0.095, dy - 8, 29, 16, 16, gold)
      for (const sign of [-1, 1]) {
        const x = sign * w * 0.331
        if (g.name === 'gold_chariot') {
          dot(x, -h * 0.46, 14, 118, 118, navy)
          dot(x, -h * 0.46, 20, 96, 96, gold)
          dot(x, -h * 0.46, 25, 71, 71, wood)
          dot(x, -h * 0.46, 29, 27, 27, gold)
        } else {
          const y = -h * 0.146
          bar(x, y, 8, w * 0.205, h * 0.28, trim)
          bar(x, y, 14, w * 0.174, h * 0.242, '#ffec8a')
          bar(x, y, 20, 6, h * 0.238, wood)
          bar(x, y, 20, w * 0.17, 6, wood)
          bar(x, y - h * 0.144, 13, w * 0.226, 11, light)
        }
      }
    } else {
      const hw = w * 0.41,
        hh = h * 0.433
      bar(0, 0, 8, hw + 24, hh + 23, wood)
      bar(0, 0, 14, hw + 12, hh + 13, light)
      bar(0, 0, 19, hw, hh, trim)
      for (const sx of [-1, 1])
        for (const sy of [-1, 1])
          bar(sx * hw * 0.239, sy * hh * 0.236, 24, hw * 0.425, hh * 0.411, sy > 0 ? '#fff7a0' : '#ffd363')
      bar(0, -hh * 0.56, 22, hw + 39, 15, light)
      if (!low)
        for (const sx of [-1, 1]) {
          bar(sx * hw * 0.744, 0, 10, hw * 0.26, hh * 0.95, trim)
          for (let i = -1; i <= 1; i++) bar(sx * hw * 0.744, i * hh * 0.19, 15, hw * 0.223, 8, accent)
        }
    }
  }
  // Empty sockets stay with their panel as it tumbles.
  for (const id of p.pins) {
    const { x, y, radius: r } = g.pins[id]
    const onDoor = front && layer === 0 && strip === p.parts - 1 && Math.abs(x) < w * 0.13 && y < 0
    const socket = onDoor ? Math.min(28, r + 1) : 9
    dot(x, y, socket, r * 1.83, r * 1.83, navy)
    if (!low) dot(x, y, socket + 4, r * 1.14, r * 1.14, '#10193e', 0, 2)
  }
  return shapes
}
