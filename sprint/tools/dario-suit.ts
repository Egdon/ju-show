import * as T from 'three'
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js'
import { MeshoptSimplifier } from 'meshoptimizer'
import { shoulder, elbow, palm, stance } from '../src/world/dario-form'

// The suit is one smooth surface from the shoulders through both sleeves,
// belly, hips and ankles. All sampling and reduction happens at build time.
const { abs, sqrt, min, max } = Math
const smooth = T.MathUtils.smoothstep
// The cubic blend falls to zero with zero slope and curvature, so the
// highlight stays continuous where a limb merges into the torso.
const join = (a: number, b: number, k: number) => {
  const t = max(0, 1 - abs(a - b) / k)
  return min(a, b) - k * t * t * t / 6
}

// Cross sections every .30 units, from the underside to the collar.
// Interpolate squared radii so the profile rounds off at both poles.
const sections = [0, .685, 1.035, 1.02, .842, .594, .317, 0]
function radiusSquared(y: number) {
  const u = (y - .40) / .30
  const last = sections.length - 1
  if (u <= 0) return .845 * u
  if (u >= last) return .50 * (last - u)
  const i = Math.floor(u), t = u - i
  const a = sections[i], b = sections[i+1]
  const left = i === 0 ? .845 : .5 * (b - sections[i-1])
  const right = i+1 === last ? -.50 : .5 * (sections[i+2] - a)
  return a + (b-a) * t*t * (3-2*t) + t * (1-t) * ((1-t)*left - t*right)
}

function jacket(x: number, y: number, z: number) {
  const center = .17 - .132 * smooth(y, 1.08, 2.29)
  const depth = (z - center) / 1.018
  return .5 * (x*x + depth*depth - radiusSquared(y))
}

// Tapered sleeves in a shallow A-pose. The arm can rotate at the
// shoulder without pulling the side of the torso up to the wrist.
const ux = elbow.x - shoulder.x, uy = elbow.y - shoulder.y
const fx = palm.x - elbow.x, fy = palm.y - elbow.y, fz = palm.z
function sleeve(x: number, y: number, z: number) {
  const ax = x - shoulder.x, ay = y - shoulder.y
  const bx = x - elbow.x, by = y - elbow.y
  const t = min(1, max(0, (ax * ux + ay * uy) / (ux * ux + uy * uy)))
  const u = min(.78, max(0, (bx * fx + by * fy + z * fz) / (fx * fx + fy * fy + fz * fz)))
  const upper = sqrt((ax - ux*t)**2 + (ay - uy*t)**2 + z*z) - (.225 - .066*t)
  const lower = sqrt((bx - fx*u)**2 + (by - fy*u)**2 + (z - fz*u)**2) - (.159 - .015*u)
  return join(upper, lower, .084)
}

function leg(x: number, y: number, z: number) {
  const t = min(1, max(0, (y - .16) / .57))
  const radius = .145 + .047 * t + .114 * t*t
  return sqrt((x - stance + .172*t)**2 + (y - .16 - t*.57)**2 + (z + .047*t)**2) - radius
}

function distance(px: number, y: number, z: number) {
  const x = abs(px)
  // Keep the lower arc between the feet. Blend more broadly on the
  // outside of each hip and across the top of each shoulder.
  const hipBlend = .318 + .112 * smooth(x, .25, .74)
  const shoulderBlend = .143 + .19 * smooth(y, 1.76, 2.25)
  return join(join(jacket(x,y,z), leg(x,y,z), hipBlend), sleeve(x,y,z), shoulderBlend)
}

// The four limbs share a closed surface. Blend only across their own
// transitions, never through the air between an elbow and the waist.
const armBoundary = .83
function binding(px: number, y: number, z: number, weights: Float32Array, offset: number) {
  const x = abs(px)
  const body = jacket(x, y, z)
  const arm = y > armBoundary
  const seam = .267 + .07 * smooth(y, 1.75, 2.14)
  const influence = arm
    ? smooth(body - sleeve(x,y,z), -seam, seam) * smooth(x, .34, .764)
    : smooth(body - leg(x,y,z), -.361, .278) * (1 - smooth(y,.355,.79))
  const fold = arm
    ? smooth((x - elbow.x)*.80 - (y - elbow.y)*.60, -.283, .283)
    : 1 - smooth(y, .263, .54)
  weights[offset] = influence
  weights[offset + 1] = influence * fold
}

export async function suitBuilder() {
  await MeshoptSimplifier.ready
  const size = 128
  const material = new T.MeshBasicMaterial()
  const field = new MarchingCubes(size, material, false, false, 120000)
  field.isolation = 0
  for (let i=0,z=0;z<size;z++)
    for (let y=0;y<size;y++)
      for (let x=0;x<size;x++)
        field.field[i++] = -distance((x-64)/32, (y-64)/32+1.25, (z-64)/32)
  field.update()
  const positions = field.positionArray.slice(0, field.count * 3)
  field.geometry.dispose()
  material.dispose()
  for (let i=0;i<positions.length;i+=3) {
    positions[i] *= 2
    positions[i+1] = positions[i+1]*2 + 1.25
    positions[i+2] *= 2
  }
  const welded = MeshoptSimplifier.generatePositionRemap(positions,3)
  // A flat-looking patch in the bind pose can be a hinge in motion.
  // Preserve changes in joint weights when reducing the mesh.
  const weights = new Float32Array(welded.length * 2)
  for (let i = 0; i < welded.length; i++) {
    if (welded[i] !== i) continue
    const j = i * 3
    binding(positions[j], positions[j+1], positions[j+2], weights, i * 2)
  }
  return (target: number, p: number[], n: number[], paint: number[], index: number[]) => {
    const [faces] = MeshoptSimplifier.simplifyWithAttributes(welded, positions, 3, weights, 2,
      [.26, .19], null, target * 3, 1, ['Sparse', 'RegularizeLight'])
    if (!faces.length || faces.length > target * 3) throw Error('Dario suit reduction failed: '+faces.length/3)
    const [remap,count] = MeshoptSimplifier.compactMesh(faces)
    const v = new T.Vector3(), e = .0005
    for (let i=0;i<remap.length;i++) {
      if (remap[i] >= count) continue
      const j=i*3, to=remap[i]*3
      p[to]=positions[j]
      p[to+1]=positions[j+1]
      p[to+2]=positions[j+2]
      const joint = (positions[j+1] > armBoundary ? 5 : 11) + (positions[j] < 0 ? 0 : 1)
      const influence = Math.round(weights[i*2] * 255)
      const lower = Math.round(weights[i*2+1] * 255)
      const at = remap[i] * 4
      paint[at] = joint
      paint[at+1] = influence - lower
      paint[at+2] = lower
      paint[at+3] = 0
    }
    for(let i=0;i<p.length;i+=3) {
      const x=p[i], y=p[i+1], z=p[i+2]
      v.set(distance(x+e,y,z)-distance(x-e,y,z),distance(x,y+e,z)-distance(x,y-e,z),
        distance(x,y,z+e)-distance(x,y,z-e)).normalize()
      n.push(v.x,v.y,v.z)
    }
    for(const i of faces) index.push(i)
  }
}
