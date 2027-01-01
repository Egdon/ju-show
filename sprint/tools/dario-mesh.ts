import * as T from 'three'
import { suitBuilder } from './dario-suit'
import { elbow, palm, stance, headCenter, headScale } from '../src/world/dario-form'

// Modelled from the supplied Dario reference. All parts share a single
// indexed draw. The fourth paint channel identifies the articulated part.
const enum Part { Body, Bib, Head, Hair, Frames, ArmL, ArmR, Crown, Cape, HandL, HandR, ThighL, ThighR, ShinL, ShinR, FootL, FootR }
const ink = 0x241c1d, leather = 0x242128
const { sin, cos, PI } = Math
type Level = 'high' | 'med' | 'low' | 'mini' | 'tiny'

function sculpt(level: Level, suit: Awaited<ReturnType<typeof suitBuilder>>) {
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
        p.push(headScale.x * (x + v.x), headCenter.y + headScale.y * (y + v.y - 2.60),
          headCenter.z + headScale.z * (z + v.z - .176))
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

  // The unbroken suit includes the torso, shoulders, sleeves, hips and legs.
  suit({ high: 6642, med: 2440, low: 1170, mini: 300, tiny: 200 }[level], p, n, paint, index)
  const soft = mini ? 5 : Math.floor(segments * .72)
  const limb = mini ? 4 : Math.floor(segments * .48)
  for (const s of [-1, 1]) {
    const hand = s < 0 ? Part.HandL : Part.HandR
    const foot = s < 0 ? Part.FootL : Part.FootR
    // One soft leather mitten, extending over the open end of the sleeve.
    const angle = Math.atan2(palm.x - elbow.x, elbow.y - palm.y)
    oval(hand, leather, s * palm.x, palm.y, palm.z, .173, .20, .18, limb, s * angle, -.14)
    if (!mini) {
      oval(hand, 0x302b31, s * (palm.x - .102), palm.y + .024, palm.z + .125, .077, .118, .078, 9, s * angle)
      const cuffAxis = new T.Vector3(s * (elbow.x - palm.x), elbow.y - palm.y, -palm.z).normalize()
      const cuff = new T.CylinderGeometry(.168, .162, .084, limb)
      cuff.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), cuffAxis))
      const center = cuffAxis.multiplyScalar(.118)
      add(cuff, hand, 0x17151b, s * palm.x + center.x, palm.y + center.y, palm.z + center.z)
    }
    // Flatten the sole and extend the toe on a single closed shoe.
    const shoe = new T.SphereGeometry(1, mini ? 6 : limb+3, mini ? 4 : limb)
    const pos = shoe.getAttribute('position')
    for (let i=0;i<pos.count;i++) {
      const y=pos.getY(i), z=pos.getZ(i)
      pos.setXYZ(i, pos.getX(i)*.214*(1+.10*z), y<0 ? .12*(y+1)**2 : .12+y*(.147-.052*z), .12+.365*z)
    }
    shoe.rotateY(s * .22)
    shoe.computeVertexNormals()
    add(shoe, foot, 0x211e23, s * stance, 0, 0)
  }
  oval(Part.Head, 0xf27a30, 0, 2.60, .176, .523, .475, .455, segments)
  // A dark inner cap fills gaps between the individually swept curls.
  oval(Part.Hair, 0x342019, -.008, 2.79, .065, .533, .393, .43, soft)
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
      const x = .526 * r * Math.sin(angle)
      const z = .491 * r * Math.cos(angle)
      const y = 2.724 + .395 * top + .185 * Math.cos(angle) * r + .048 * rand()
      const color = [0x392219, 0x42261b, 0x503228, 0x291a19][i % 4]
      const radius = .062 + rand() * .035
      const tuft = new T.TorusGeometry(radius, .042 + .023 * rand(), level === 'high' ? 6 : 4,
        level === 'high' ? 9 : 7, 5.8)
      tuft.rotateZ(rand() * 2 * PI).rotateX(-top * 1.25 + rand() * .6).rotateY(angle + rand() * .6)
      add(tuft, Part.Hair, color, x, y, z + .045)
    }
    // Each rim wraps around the cheek, with a real bridge and temples.
    for (const s of [-1, 1]) {
      const loop = Array.from({length: 24}, (_, i) => {
        const t = i * PI / 12
        const rounded = (x: number) => Math.sign(x) * Math.abs(x) ** .76
        return new T.Vector3(.168 * rounded(cos(t)), .142 * rounded(sin(t)), 0)
      })
      const ring = new T.TubeGeometry(new T.CatmullRomCurve3(loop,true), segments, .021, level==='low'?4:6, true)
      ring.rotateY(s * .34)
      add(ring, Part.Frames, ink, s * .191, 2.683, .637)
      const temple = new T.CatmullRomCurve3([
        new T.Vector3(s * .347, 2.736, .576),
        new T.Vector3(s * .49, 2.715, .446),
        new T.Vector3(s * .527, 2.694, .241),
        new T.Vector3(s * .505, 2.624, .094),
      ])
      add(new T.TubeGeometry(temple, 9, .022, 5), Part.Frames, ink, 0, 0, 0)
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
      const width = .728 + .425 * t
      const drape = .68 + .5 * Math.sin(t * PI * .81) + t * .17
      cloth.setXYZ(i, u * width, 2.102 - 1.57 * t + t * .16 * u * u,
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

export async function darioMeshes() {
  const suit = await suitBuilder()
  const levels: Level[] = ['high', 'med', 'low', 'mini', 'tiny']
  return new Map(levels.map((level) => [level, sculpt(level, suit)]))
}
