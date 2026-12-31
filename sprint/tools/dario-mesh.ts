import * as T from 'three'

// Modelled from the supplied Dario reference. All parts share a single
// indexed draw. The fourth paint channel identifies the articulated part.
const enum Part { Body, Bib, Head, Hair, Frames, ArmL, ArmR, Crown, Cape, HandL, HandR, ThighL, ThighR, ShinL, ShinR, FootL, FootR }
const orange = 0xeb7842, ivory = 0xffe5c5, ink = 0x281925
const { sin, cos, PI } = Math
type Level = 'high' | 'med' | 'low' | 'mini' | 'tiny'

function sculpt(level: Level) {
  const mini = level === 'mini' || level === 'tiny'
  const segments = { high: 32, med: 22, low: 14, mini: 9, tiny: 6 }[level]
  const p: number[] = [], n: number[] = [], paint: number[] = [], index: number[] = []
  const v = new T.Vector3()
  function add(g: T.BufferGeometry, id: Part, tint: number, x: number, y: number, z: number) {
    const offset = p.length / 3
    const { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i)
      const head = id === Part.Head || id === Part.Hair || id === Part.Frames || id === Part.Crown
      if (head) {
        p.push(1.28 * (x + v.x), 2.47 + 1.21 * (y + v.y - 2.60), .085 + 1.28 * (z + v.z - .176))
      } else p.push(x + v.x, y + v.y, z + v.z)
      n.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      paint.push(tint >> 16, (tint >> 8) & 255, tint & 255, id)
    }
    for (const i of g.index!.array) index.push(offset + i)
    g.dispose()
  }
  function oval(id: Part, rgb: number, x: number, y: number, z: number,
                w: number, h: number, d: number, sides: number, tilt = 0, pitch = 0) {
    const shape = new T.SphereGeometry(1, sides, Math.max(3, Math.round(sides * .55)))
    shape.scale(w, h, d).rotateZ(tilt).rotateX(pitch)
    add(shape, id, rgb, x, y, z)
  }

  // Broad, slightly bottom-heavy bean, flattened very gently at the base.
  const body = new T.SphereGeometry(1, segments, mini ? 5 : Math.round(segments * .62))
  const pos = body.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const r = (1 - .10 * y) * (1 + .14 * y * y)
    pos.setXYZ(i, pos.getX(i) * .941 * r, (y + 1) * .821, pos.getZ(i) * .815 * r)
  }
  // Smooth the two poles and the UV seam analytically.
  const normal = body.getAttribute('normal')
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / .821 - 1
    const r = (1 - .1 * t) * (1 + .14 * t * t)
    const slope = -.1 + .28 * t - .042 * t * t
    v.set(pos.getX(i) / (.941 ** 2 * r), (t * r - (1 - t * t) * slope) / .821, pos.getZ(i) / (.815 ** 2 * r)).normalize()
    normal.setXYZ(i, v.x, v.y, v.z)
  }
  add(body, Part.Body, orange, 0, .547, 0)
  const soft = mini ? 5 : Math.floor(segments * .72)
  oval(Part.Bib, ivory, 0, 1.848, .546, .558, .204, .245, soft, 0, .49)
  const limb = mini ? 4 : { high: 13, med: 9, low: 6 }[level as 'high' | 'med' | 'low']
  for (const s of [-1, 1]) {
    const upper = s < 0 ? Part.ArmL : Part.ArmR
    const hand = s < 0 ? Part.HandL : Part.HandR
    const foot = s < 0 ? Part.FootL : Part.FootR
    // Rounded shoulder and elbow sockets overlap through the swing.
    oval(upper, orange, s * .878, 1.49, 0, .207, .355, .206, limb, s * .395)
    oval(hand, orange, s * .993, 1.111, .032, .189, .304, .19, limb, s * .137, -.15)
    if (!mini) {
      oval(hand, 0xf68b50, s * 1.018, .935, .071, .207, .202, .226, limb)
      oval(hand, 0xff9d65, s * .901, .987, .23, .09, .117, .093, 7, s * .26)
    }
    if (!mini) {
      oval(s < 0 ? Part.ThighL : Part.ThighR, 0xda6536, s * .343, .597, 0, .228, .312, .233, limb)
      oval(s < 0 ? Part.ShinL : Part.ShinR, orange, s * .343, .296, 0, .203, .288, .201, limb)
    } else {
      oval(s < 0 ? Part.ThighL : Part.ThighR, orange, s * .343, .422, 0, .2, .4, .211, limb)
    }
    oval(foot, 0xf58345, s * .343, .169, .095, .248, .169, .339, limb)
    if (!mini) oval(foot, 0xc45531, s * .343, .067, .094, .231, .067, .315, limb)
  }
  oval(Part.Head, 0xe57743, 0, 2.60, .176, .523, .475, .455, segments)
  // A dark inner cap fills gaps between the individually swept curls.
  oval(Part.Hair, 0x3a201a, -.014, 2.866, .069, .565, .30, .469, soft)
  if (mini) {
    for (let i = -2; i <= 2; i++)
      oval(Part.Hair, i % 2 ? 0x572f23 : 0x3b221c, i * .193, 3.02 - .032 * i * i, .329, .167, .154, .188, 4)
  } else {
    let seed = 91
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const curls = { high: 58, med: 36, low: 21 }[level as 'high' | 'med' | 'low']
    for (let i = 0; i < curls; i++) {
      const angle = i * 2.399963
      const top = (i + .5) / curls
      const r = Math.sqrt(1 - top * top)
      const x = .519 * r * Math.sin(angle)
      const z = .467 * r * Math.cos(angle)
      const y = 2.817 + .302 * top + .11 * Math.cos(angle) * r + .043 * rand()
      const color = [0x3e2118, 0x4c291c, 0x643829, 0x301b1a][i % 4]
      const radius = .062 + rand() * .035
      const tuft = new T.TorusGeometry(radius, .042 + .023 * rand(), level === 'high' ? 6 : 4,
        level === 'high' ? 11 : 7, 5.8)
      tuft.rotateZ(rand() * 2 * PI).rotateX(-top * 1.25 + rand() * .6).rotateY(angle + rand() * .6)
      add(tuft, Part.Hair, color, x, y, z + .045)
    }
    // Each rim wraps around the cheek, with a real bridge and temples.
    for (const s of [-1, 1]) {
      const ring = new T.TorusGeometry(.156, .014, level === 'low' ? 4 : 6, segments)
      ring.scale(1.04, .86, 1).rotateY(s * .34)
      add(ring, Part.Frames, ink, s * .183, 2.683, .637)
      const temple = new T.CatmullRomCurve3([
        new T.Vector3(s * .335, 2.713, .584),
        new T.Vector3(s * .49, 2.715, .446),
        new T.Vector3(s * .527, 2.694, .241),
        new T.Vector3(s * .505, 2.624, .094),
      ])
      add(new T.TubeGeometry(temple, 9, .015, 5), Part.Frames, ink, 0, 0, 0)
    }
    oval(Part.Frames, ink, 0, 2.72, .695, .055, .015, .02, 8)
    // Check-in accessories, hidden by the vertex shader on the basic skin.
    add(new T.CylinderGeometry(.296, .265, .154, 14), Part.Crown, 0xffb62b, 0, 3.249, .19)
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3
      add(new T.ConeGeometry(.128, .198, 6), Part.Crown, 0xffd456, sin(a) * .245, 3.383, .19 + cos(a) * .245)
    }
    oval(Part.Crown, 0x34ccc2, 0, 3.26, .478, .059, .062, .033, 8)
    // Fluted cape: narrow at the shoulders, flared along the gold hem.
    const rows = level === 'low' ? 6 : 12
    const cape = new T.PlaneGeometry(1, 1, segments, rows)
    const cloth = cape.getAttribute('position')
    for (let i = 0; i < cloth.count; i++) {
      const u = cloth.getX(i) * 2, t = .5 - cloth.getY(i)
      const width = .666 + .401 * t
      const drape = .61 + .47 * Math.sin(t * PI * .81) + t * .14
      cloth.setXYZ(i, u * width, 2.016 - 1.54 * t + t * .16 * u * u,
        -drape + .42 * u * u + t * .037 * Math.cos(u * PI * 4))
    }
    // The camera normally sees the back of the garment.
    const winding = cape.index!.array
    for (let i = 0; i < winding.length; i += 3) {
      const a = winding[i]
      winding[i] = winding[i+1]
      winding[i+1] = a
    }
    cape.computeVertexNormals()
    add(cape, Part.Cape, 0xc71842, 0, 0, 0)
  }
  const geo = new T.BufferGeometry()
  geo.name = 'Dario ' + level
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  geo.setAttribute('paint', new T.Uint8BufferAttribute(paint, 4))
  geo.setIndex(index)
  return geo
}

export function darioMeshes() {
  const levels: Level[] = ['high', 'med', 'low', 'mini', 'tiny']
  return new Map(levels.map((level) => [level, sculpt(level)]))
}
