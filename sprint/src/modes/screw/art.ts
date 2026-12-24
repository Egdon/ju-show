import type { Plate, Plan } from './level'

export type Shape =
  | 'pane'
  | 'glass'
  | 'trim'
  | 'seal'
  | 'triangle'
  | 'gem'
  | 'arch'
  | 'deck'
  | 'shade'
  | 'socket'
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
  pin?: number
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
  pane: rounded(0.11),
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
  socket: ring(12),
}

// Cohesive blind-box vinyl palettes:
// [outer frosted shell, roof/lid, cream fascia, beech/wood frame, deep trim/shutter, inner layer core]
const swatches = [
  ['#ffcf9e', '#ff6b6b', '#fff8eb', '#c67948', '#236e82', '#52d6c8'], // cat_cottage
  ['#c4caff', '#6f6cf2', '#fff7e0', '#7e5ba8', '#443780', '#ff9b87'], // cat_castle
  ['#68d4df', '#ffab3d', '#fff9e4', '#b86843', '#234c7d', '#ff7569'], // fish_can
  ['#ff967a', '#30c7be', '#fff4c8', '#a84b56', '#215375', '#ffc954'], // gold_chariot
  ['#c3a6fa', '#2da6c4', '#fff6d8', '#754791', '#1c6d67', '#44e3cb'], // peacock_throne
  ['#ffe3a3', '#ff6b57', '#fffaf0', '#cf6848', '#9c314e', '#ff85ab'], // lucky_cat
  ['#ff8082', '#28c7b2', '#fff7d6', '#b04558', '#215d73', '#ffd257'], // crown_tower
  ['#ff9e85', '#f7f1e6', '#fff6d9', '#a65c42', '#206b80', '#5fe0c0'], // sushi_boat
]
const order = [
  'cat_cottage',
  'cat_castle',
  'fish_can',
  'gold_chariot',
  'peacock_throne',
  'lucky_cat',
  'crown_tower',
  'sushi_boat',
] as const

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

export function plateArt(g: Plan, p: Plate, low: boolean, recessed = false) {
  const { shapes, add, bar, dot } = factory()
  const { w, h, face, layer, strip } = p
  const can = g.name === 'fish_can',
    roof = !can && face >= 4,
    front = face === 0 || face === 2
  const [wall, roofColor, light, wood, trim, accent] = swatches[order.indexOf(g.name)]
  const shade = layer === 0 ? (roof ? roofColor : wall) : layer === 1 ? accent : wood
  const gold = '#f8c646',
    champagne = '#f3dca0',
    ivory = '#fffaf0',
    navy = '#23314c',
    sunlit = '#ffef9c',
    warmGlass = '#ffd873',
    coral = '#ff746c',
    mint = '#54d9c8'
  const lid = can && face === 8

  // Main panel body: outer layer uses frosted translucent acrylic ('glass')
  // so inner layers and trapped screws peek cleanly underneath.
  add(lid ? 'seal' : layer === 0 ? 'glass' : 'pane', 0, 0, -10, w, h, 19, shade)

  if (layer > 0) {
    // Layered blind-box interior vinyl/wood core with framed rails and central badge
    const frameC = layer === 1 ? light : champagne
    bar(0, h * 0.445, 7, w * 0.9, 9, frameC, 0, 5)
    bar(0, -h * 0.445, 7, w * 0.9, 9, trim, 0, 5)
    if (!low) bar(0, 0, 8, w * 0.78, 5, layer === 1 ? wood : light, 0, 3)
    add('gem', 0, 0, 9, Math.min(w, h) * 0.24, Math.min(w, h) * 0.22, 5, gold)
  } else if (lid) {
    // Designer pull-tab cat-food lid with rolled metallic rim and embossed ring
    dot(0, 0, 7, w * 0.96, h * 0.96, champagne, 0, 6)
    dot(0, 0, 12, w * 0.88, h * 0.88, gold, 0, 5)
    dot(0, 0, 15, w * 0.78, h * 0.78, '#fde496', 0, 4)
    dot(0, 0, 18, w * 0.52, h * 0.52, trim, 0, 4)
    dot(0, 0, 21, w * 0.36, h * 0.36, champagne, 0, 4)
    // Pull-tab lever and rivet
    bar(0, h * 0.14, 22, w * 0.15, h * 0.22, '#e4ecf4', 0, 5)
    dot(0, h * 0.04, 25, w * 0.09, h * 0.09, gold, 0, 4)
    if (!low) dot(0, h * 0.19, 25, w * 0.08, h * 0.08, navy, 0, 3)
  } else if (can) {
    // Ribbed collector tin bands + crisp embossed fish medallion
    for (const dy of [-1, 1]) {
      bar(0, h * 0.45 * dy, 7, w + 2, 18, champagne, 0, 9)
      bar(0, h * 0.385 * dy, 8, w, 7, gold, 0, 7)
      if (!low) bar(0, h * 0.33 * dy, 8, w * 0.92, 4, light, 0, 4)
    }
    for (const sx of [-1, 1]) bar(sx * (w * 0.475), 0, 6, 7, h * 0.9, champagne, 0, 7)
    // Rounded fish emblem plaque
    bar(0, 0, 7, w * 0.74, h * 0.32, light, 0, 7)
    dot(-w * 0.05, 0, 13, w * 0.36, w * 0.22, trim, 0, 5)
    add('triangle', w * 0.17, 0, 13, w * 0.2, w * 0.16, 5, trim, Math.PI / 2)
    if (!low) {
      dot(-w * 0.14, w * 0.03, 17, w * 0.065, w * 0.065, ivory, 0, 3)
      dot(w * 0.25, w * 0.09, 14, w * 0.055, w * 0.055, mint, 0, 3)
    }
  } else if (roof) {
    // Layered scalloped roof shingles, raised rafters, ridge beam and eave valance
    const lines = low ? 2 : p.parts === 1 ? 4 : 2
    for (let i = 1; i < lines; i++) {
      const y = h * (i / lines - 0.5)
      bar(0, y, 8, w * 0.97, 8, wood, 0, 6)
      bar(0, y + 4, 11, w * 0.96, 4, light, 0, 4)
    }
    if (!low) {
      // Staggered shingle vertical seams
      for (let i = 0; i < lines; i++) {
        for (let j = -1; j <= 1; j++) {
          const x = w * (j * 0.31 + (i % 2 ? 0.07 : -0.07))
          bar(x, h * ((i + 0.5) / lines - 0.5), 9, 5, (h / lines) * 0.86, wood, 0, 4)
        }
      }
      // Scalloped eave tiles along lower gutter edge
      const scallops = 4
      for (let i = 0; i < scallops; i++) {
        const sx = ((i + 0.5) / scallops - 0.5) * w * 0.82
        dot(sx, -h * 0.5 + 3, 12, w * 0.165, 16, i % 2 ? light : roofColor, 0, 5)
      }
    }
    // Crisp beveled gable bargeboards
    for (const sx of [-1, 1]) bar(sx * (w * 0.5 - 9), 0, 8, 20, h + 8, light, 0, 10)
    // Eave fascia + golden gutter bead
    bar(0, -h * 0.5, 6, w + 12, 18, wood, 0, 13)
    bar(0, -h * 0.5 + 7, 13, w + 10, 7, gold, 0, 5)
    // Molded ridge beam along the top crest
    if (strip === 0) {
      bar(0, h * 0.5, 4, w + 14, 18, trim, 0, 19)
      bar(0, h * 0.5 + 4, 21, w + 14, 8, light, 0, 6)
      if (!low) {
        for (const sx of [-1, 1]) dot(sx * w * 0.44, h * 0.5 + 2, 23, 14, 14, gold, 0, 5)
      }
    }
    // Cute miniature toy chimney tucked off-center on one roof slope (well clear of all screw holes)
    if (
      !low &&
      face === 4 &&
      strip === 0 &&
      (g.name === 'cat_cottage' || g.name === 'gold_chariot' || g.name === 'lucky_cat')
    ) {
      const cx = -w * 0.37,
        cy = h * 0.31
      bar(cx, cy, 8, 34, 38, wood, 0, 22)
      bar(cx, cy + 3, 27, 40, 14, light, 0, 8)
      bar(cx, cy + 3, 33, 22, 8, navy, 0, 3)
    }
    // Cute mini dormer window on opposite roof slope for cottage/castle
    if (!low && face === 5 && strip === 0 && (g.name === 'cat_cottage' || g.name === 'cat_castle')) {
      const dx = w * 0.33,
        dy = h * 0.16
      bar(dx, dy - 4, 8, 44, 34, light, 0, 16)
      add('triangle', dx, dy + 20, 8, 54, 26, 17, trim)
      dot(dx, dy - 3, 21, 22, 22, sunlit, 0, 4)
    }
    if (g.name === 'sushi_boat') {
      // Striped izakaya canvas awning bands
      for (const x of [-0.36, -0.12, 0.12, 0.36]) bar(w * x, 0, 12, w * 0.11, h * 0.94, coral, 0, 5)
    }
    if (g.name === 'cat_castle' || g.name === 'crown_tower') {
      for (const x of [-0.35, 0, 0.35]) add('gem', w * x, 0, 12, 24, 34, 7, gold)
    }
  } else {
    const upper = strip === 0,
      lower = strip === p.parts - 1
    if (front && upper) {
      const rise = g.rise
      // Gable pediment with stepped timber fascia
      add('triangle', 0, h / 2 + rise * 0.46, -9, w + 10, rise + 8, 20, wall)
      const a = Math.atan2(rise, w / 2)
      for (const sign of [-1, 1]) {
        bar(
          sign * w * 0.25,
          h * 0.5 + rise * 0.47,
          9,
          Math.hypot(w * 0.5, rise) + 18,
          20,
          wood,
          -sign * a,
          12,
        )
        bar(
          sign * w * 0.25,
          h * 0.5 + rise * 0.47 + 8,
          19,
          Math.hypot(w * 0.5, rise) + 15,
          9,
          light,
          -sign * a,
          6,
        )
      }
      // Sculpted cat-ear dormers on cat_cottage & lucky_cat
      if ((g.name === 'cat_cottage' || g.name === 'lucky_cat') && face === 0) {
        for (const sign of [-1, 1]) {
          const x = sign * w * 0.326,
            y = h / 2 + rise * 0.57
          add('triangle', x, y, 4, w * 0.27, 104, 21, wood, -sign * 0.24)
          add('triangle', x, y + 4, 24, w * 0.24, 88, 5, light, -sign * 0.24)
          add('triangle', x, y + 2, 29, w * 0.145, 54, 5, '#ff8885', -sign * 0.24)
        }
      }
      // Stepped crenellated turrets on cat_castle
      if (g.name === 'cat_castle') {
        for (const sign of [-1, 1]) {
          const x = sign * (w * 0.5 + 17)
          bar(x, h / 2 + 3, 3, 69, 136, light, 0, 26)
          bar(x, h / 2 + 12, 29, 24, 46, trim, 0, 6)
          if (!low) bar(x, h / 2 + 12, 33, 14, 34, sunlit, 0, 4)
          bar(x, h / 2 + 70, 7, 76, 18, gold, 0, 22)
          add('triangle', x, h / 2 + 106, 3, 90, 70, 26, roofColor)
          dot(x, h / 2 + 145, 13, 22, 22, gold, 0, 6)
        }
      }
      // Royal clocktower crown spire & filigree eaves on crown_tower
      if (g.name === 'crown_tower') {
        bar(0, h / 2 + rise + 4, 9, 12, 66, gold, 0, 10)
        dot(0, h / 2 + rise + 28, 13, 30, 30, gold, 0, 8)
        for (const sign of [-1, 1]) {
          bar(sign * w * 0.41, h / 2 - 5, 10, w * 0.44, 19, trim, sign * 0.24, 9)
          if (!low) add('triangle', sign * 24, h / 2 + rise + 6, 9, 24, 36, 8, gold, -sign * 0.22)
        }
      }
      // Layered iridescent peacock fan crest
      if (g.name === 'peacock_throne' && face === 0) {
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.39
          dot(Math.sin(a) * 127, h / 2 + Math.cos(a) * 105, 5, 65, 143, gold, -a)
          dot(Math.sin(a) * 127, h / 2 + Math.cos(a) * 105, 11, 54, 123, accent, -a)
          dot(Math.sin(a) * 150, h / 2 + Math.cos(a) * 132, 16, 32, 52, roofColor, -a)
          if (!low) dot(Math.sin(a) * 150, h / 2 + Math.cos(a) * 136, 20, 13, 17, ivory, -a, 3)
        }
      }
      // Wooden mast & fluttering coral pennant on sushi_boat
      if (g.name === 'sushi_boat') {
        bar(0, h / 2 + rise + 14, 7, 13, 92, wood, 0, 10)
        dot(0, h / 2 + rise + 60, 11, 18, 18, gold, 0, 6)
        add('triangle', 28, h / 2 + rise + 36, 8, 48, 64, 8, coral, -Math.PI * 0.5)
      }
      // Gable centerpiece medallion (clock dial for crown_tower, cute paw badge for others)
      if (rise >= 86) {
        const py = h / 2 + rise * 0.32
        dot(0, py, 10, 86, 86, wood, 0, 8)
        dot(0, py + 2, 17, 74, 74, gold, 0, 6)
        if (g.name === 'crown_tower') {
          dot(0, py + 2, 22, 62, 62, ivory, 0, 5)
          bar(0, py + 11, 26, 6, 24, navy, 0, 3)
          bar(9, py + 2, 26, 20, 6, coral, 0, 3)
          dot(0, py + 2, 28, 10, 10, gold, 0, 3)
        } else {
          dot(0, py + 2, 22, 63, 63, trim, 0, 5)
          dot(0, py - 6, 27, 33, 23, ivory, 0, 4)
          for (let i = -1; i <= 1; i++)
            dot(i * 16, py + 12 - Math.abs(i) * 5, 27, 12, 16, ivory, -i * 0.32, 4)
        }
      }
    }

    // Crisp corner wooden pilasters with stepped capitals, plinths, and metallic toy rivets
    for (const sx of [-1, 1]) {
      const px = sx * (w * 0.5 - 6)
      bar(px, 0, 3, 28, h, light, 0, 15)
      if (!low) {
        bar(px, h * 0.5 - 14, 10, 34, 14, wood, 0, 10)
        bar(px, -h * 0.5 + 14, 10, 34, 14, wood, 0, 10)
        dot(px, h * 0.39, 17, 8, 8, gold, 0, 4)
      }
    }
    // Molded top cornice & bottom baseboard plinth
    bar(0, h * 0.5 - 5, 8, w + 10, 17, wood, 0, 10)
    bar(0, h * 0.5, 14, w + 8, 9, light, 0, 6)
    bar(0, -h * 0.5 + 5, 7, w + 6, 19, wood, 0, 10)
    if (lower) bar(0, -h * 0.5 + 17, 9, w, 8, light, 0, 5)

    if (g.name === 'lucky_cat' && front && upper) {
      // Glossy sculpted Maneki-Neko toy face with gleaming collar bell
      for (const sign of [-1, 1]) {
        dot(sign * w * 0.21, h * 0.082, 12, 31, 38, navy, 0, 6)
        dot(sign * w * 0.21 - 4, h * 0.082 + 9, 18, 11, 11, ivory, 0, 3)
        if (!low) dot(sign * w * 0.21 + 5, h * 0.082 - 7, 18, 6, 6, '#ffe8d4', 0, 3)
        dot(sign * w * 0.285, -h * 0.052, 12, 44, 21, '#ff8c8c', 0, 4)
        bar(sign * 17, -h * 0.082, 13, 42, 8, wood, sign * 0.48, 4)
      }
      add('triangle', 0, -h * 0.032, 15, 42, 22, 7, '#ff6474', Math.PI)
      bar(0, -h * 0.28, 11, w * 0.88, 19, trim, 0, 8)
      dot(0, -h * 0.31, 16, 40, 40, gold, 0, 10)
      if (!low) dot(-6, -h * 0.31 + 7, 25, 11, 11, ivory, 0, 3)
    } else if (front && lower) {
      // Recessed arched doorway with striped miniature awning, porthole, and flanking shuttered windows
      const dh = Math.min(162, h * 0.61)
      const dy = -h / 2 + dh / 2 + 18
      add('arch', 0, dy, 8, w * 0.382, dh + 4, 9, wood)
      add('arch', 0, dy - 3, 15, w * 0.322, dh - 8, 6, light)
      add('arch', 0, dy - 6, 20, w * 0.278, dh - 14, 6, trim)
      if (!low) {
        for (const x of [-0.072, 0, 0.072]) bar(x * w, dy - 12, 25, 4, dh * 0.64, accent, 0, 3)
      }
      dot(0, dy + dh * 0.17, 26, dh * 0.275, dh * 0.275, wood, 0, 5)
      dot(0, dy + dh * 0.17, 30, dh * 0.21, dh * 0.21, sunlit, 0, 4)
      dot(w * 0.095, dy - 8, 28, 16, 16, gold, 0, 5)
      // Cute striped door awning canopy above the arch
      if (!low && h > 165) {
        const awY = dy + dh * 0.56
        for (let s = -1; s <= 1; s++) {
          bar(s * w * 0.11, awY, 16, w * 0.112, 18, s === 0 ? light : roofColor, 0, 11)
        }
      }
      for (const sign of [-1, 1]) {
        const x = sign * w * 0.331
        if (g.name === 'gold_chariot') {
          // Ornate spoked golden carriage wheels
          dot(x, -h * 0.46, 13, 120, 120, navy, 0, 8)
          dot(x, -h * 0.46, 20, 98, 98, gold, 0, 6)
          dot(x, -h * 0.46, 24, 72, 72, wood, 0, 5)
          if (!low) {
            bar(x, -h * 0.46, 28, 68, 7, gold, 0, 4)
            bar(x, -h * 0.46, 28, 7, 68, gold, 0, 4)
          }
          dot(x, -h * 0.46, 30, 28, 28, champagne, 0, 5)
        } else {
          // Recessed twin windows with sash mullions, sill & tiny planter box
          const y = -h * 0.14
          bar(x, y, 8, w * 0.212, h * 0.285, trim, 0, 7)
          bar(x, y, 14, w * 0.174, h * 0.242, sunlit, 0, 5)
          bar(x, y, 19, 6, h * 0.238, wood, 0, 4)
          bar(x, y, 19, w * 0.172, 6, wood, 0, 4)
          bar(x, y - h * 0.148, 13, w * 0.238, 12, light, 0, 8)
          if (!low) bar(x, y + h * 0.145, 13, w * 0.235, 10, roofColor, 0, 9)
        }
      }
    } else {
      // Side walls: recessed 4-pane window bay, louvered shutters, striped awning & mini balcony railing
      const hw = w * 0.4,
        hh = h * 0.395,
        wy = 16
      bar(0, wy, 8, hw + 26, hh + 24, wood, 0, 8)
      bar(0, wy, 14, hw + 13, hh + 13, light, 0, 6)
      bar(0, wy, 19, hw, hh, trim, 0, 5)
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          bar(
            sx * hw * 0.24,
            wy + sy * hh * 0.235,
            24,
            hw * 0.42,
            hh * 0.4,
            sy > 0 ? sunlit : warmGlass,
            0,
            4,
          )
        }
      }
      // Projecting window sill / miniature balcony floor
      bar(0, wy - hh * 0.56, 18, hw + 44, 14, light, 0, 12)
      if (!low) {
        // Louvered shutters flanking the window
        for (const sx of [-1, 1]) {
          bar(sx * hw * 0.75, wy, 10, hw * 0.26, hh * 0.96, trim, 0, 7)
          for (let i = -1; i <= 1; i++)
            bar(sx * hw * 0.75, wy + i * hh * 0.2, 16, hw * 0.22, 7, accent, 0, 4)
        }
        // Cute striped miniature awning over the side window
        for (let s = -1; s <= 1; s++) {
          bar(s * hw * 0.36, wy + hh * 0.61, 16, hw * 0.365, 16, s === 0 ? light : roofColor, 0, 11)
        }
        // Miniature balcony handrail & balusters tucked cleanly above lower screw
        const by = wy - hh * 0.71
        bar(0, by + 10, 21, hw + 38, 7, wood, 0, 9)
        for (const bx of [-0.38, 0, 0.38]) {
          bar(bx * hw, by, 21, 6, 18, champagne, 0, 6)
        }
      }
    }
  }

  // Machined circular screw countersinks stay with every panel (showing gleaming collar
  // while seated and crisp dark recessed bore once the screw is extracted).
  for (const id of p.pins) {
    const { x, y, radius: r } = g.pins[id]
    const onDoor = front && layer === 0 && strip === p.parts - 1 && Math.abs(x) < w * 0.13 && y < 0
    const socketZ = onDoor ? Math.min(28, r + 1) : 9
    if (recessed) {
      shapes.push({
        kind: 'socket',
        x,
        y,
        z: socketZ,
        w: r * 1.92,
        h: r * 1.92,
        d: 6,
        color: navy,
        a: 0,
        pin: id,
      })
    } else {
      dot(x, y, socketZ, r * 1.92, r * 1.92, '#c5d2e0', 0, 4)
      dot(x, y, socketZ + 3, r * 1.56, r * 1.56, navy, 0, 3)
      if (!low) dot(x, y, socketZ + 5, r * 1.06, r * 1.06, '#0d1429', 0, 2)
    }
  }
  return shapes
}
