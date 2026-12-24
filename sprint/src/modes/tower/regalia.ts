import * as T from 'three'
import type { Stage } from '../../core/types'
import { Brush } from './market'

// One faceted ceremonial mask fitted over the supplied demon. Its deep
// eye recesses, enamel, illuminated brows and curved horns share one draw.
function forge() {
  const b = new Brush(910)
  const midnight = 0x210e2b,
    ruby = 0xce1538,
    amber = 0xff7415,
    hot = 0xffd038,
    white = 0xfffee5
  const rings = [
    [0.245, 0.763, 0.048, 0.155, 0.137],
    [0.406, 0.738, 0.047, 0.126, 0.113],
    [0.563, 0.788, 0.041, 0.104, 0.095],
    [0.665, 0.889, 0.026, 0.084, 0.077],
    [0.722, 1.032, 0.008, 0.049, 0.051],
    [0.712, 1.195, -0.021, 0.003, 0.003],
  ]
  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number) => b.point(side * x, y, z)
    // Follow the center line with a tapering, twisted seven-sided section.
    const horn = (i: number, s: number) => {
      const [x, y, z, r, d] = rings[i]
      const before = rings[Math.max(0, i - 1)],
        after = rings[Math.min(i + 1, rings.length - 1)]
      const theta = Math.atan2(after[1] - before[1], after[0] - before[0])
      const a = (s * Math.PI * 2) / 7 + i * 0.055,
        w = r * Math.cos(a)
      return p(x - w * Math.sin(theta), y + w * Math.cos(theta), z + d * Math.sin(a))
    }
    const front = [white, hot, amber, 0xc63119, ruby, 0xd64718, 0xffc143]
    for (let i = 0; i < rings.length - 1; i++)
      for (let s = 0; s < 7; s++) {
        b.strip(
          horn(i, s),
          horn(i, s + 1),
          horn(i + 1, s + 1),
          horn(i + 1, s),
          i === 0 ? 0xbe2437 : front[s],
          i === rings.length - 2 ? white : front[s],
        )
      }
    // Recess the red eye and carve a bright angular slit in the black mask.
    const face = (x: number, y: number, d = 0) => p(x, y, 0.432 - 0.58 * x * x + d)
    b.strip(face(0, 0.814), face(0.378, 0.912), face(0.412, 0.581), face(0.026, 0.492), 0x3b102c, midnight)
    b.tri(face(0.45, 0.722, 0.008), face(0.424, 0.582, 0.008), face(0.305, 0.805, 0.008), ruby, midnight)
    b.strip(
      face(0.038, 0.685, 0.036),
      face(0.382, 0.84, 0.035),
      face(0.292, 0.579, 0.032),
      face(0.115, 0.552, 0.035),
      0xff1936,
      0xa10326,
    )
    b.strip(
      face(0.056, 0.664, 0.048),
      face(0.331, 0.771, 0.048),
      face(0.268, 0.614, 0.046),
      face(0.144, 0.592, 0.048),
      hot,
      0xff5623,
    )
    b.tri(face(0.072, 0.659, 0.058), face(0.306, 0.743, 0.058), face(0.197, 0.624, 0.058), hot, white)
    b.strip(
      face(0.014, 0.714, 0.083),
      face(0.445, 0.94, 0.044),
      face(0.352, 0.806, 0.067),
      face(0.049, 0.624, 0.083),
      ruby,
      0x7b0926,
    )
    b.strip(
      face(0.002, 0.721, 0.091),
      face(0.455, 0.944, 0.047),
      face(0.395, 0.883, 0.061),
      face(0.034, 0.677, 0.089),
      white,
      amber,
    )
    b.strip(
      face(0.041, 0.508, 0.037),
      face(0.314, 0.593, 0.025),
      face(0.367, 0.51, 0.012),
      face(0.043, 0.416, 0.032),
      0xff9c23,
      ruby,
    )
    // Paired ivory fangs with a front edge catching the portal light.
    const base = face(0.127, 0.464, 0.057),
      tip = face(0.137, 0.27, 0.011),
      edge = face(0.238, 0.506, 0.054),
      glint = face(0.18, 0.49, 0.1)
    b.tri(tip, base, glint, 0xffb333, white)
    b.tri(tip, glint, edge, 0xff8135, 0xffeb9d)
    b.tri(tip, edge, base, 0xd53523, ruby)
    b.tri(face(0, 0.698, 0.09), face(0.079, 0.853, 0.025), face(0, 0.957, 0.005), hot, 0xff8725)
    b.tri(face(0, 0.737, 0.104), face(0.041, 0.844, 0.046), face(0, 0.914, 0.021), 0xff1647, white)
  }
  const geo = b.build()
  geo.computeBoundingBox()
  return geo
}

export function regalia(k: Stage) {
  const shape = k.fixture?.('tower:guardian-mask', '1', forge) ?? forge()
  const make = () =>
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false, toneMapped: false })
  const mat = k.lease?.('tower:guardian-mask', make) ?? make()
  const crest = new T.Mesh(shape, mat)
  crest.name = 'tower:guardian-mask'
  return crest
}
