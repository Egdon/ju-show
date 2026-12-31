import * as T from 'three'
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js'
import { MeshoptSimplifier } from 'meshoptimizer'
import { shoulder, elbow, palm, stance } from '../src/world/dario-form'

// The suit is one smooth surface from the shoulders through both sleeves,
// belly, hips and ankles. All sampling and reduction happens at build time.
const { abs, sqrt, min, max } = Math
const smooth = T.MathUtils.smoothstep
const join = (a: number, b: number, k: number) => {
  const t = max(0, k - abs(a - b))
  return min(a, b) - t * t / (4 * k)
}

// Fill out the lower belly without pushing the hips behind the heels.
function jacket(x: number, y: number, z: number) {
  const h = (y - 1.50) / .949
  const width = .951 - .204 * h - .065 * h * h
  const depth = (z - .098 - .035 * h) / .963
  return sqrt((x * x + depth * depth) / (width * width) + abs(h) ** (h > 0 ? 2.83 : 2.22)) - 1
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
  const upper = sqrt((ax - ux*t)**2 + (ay - uy*t)**2 + z*z) - (.227 - .066*t)
  const lower = sqrt((bx - fx*u)**2 + (by - fy*u)**2 + (z - fz*u)**2) - (.161 - .026*u)
  return join(upper, lower, .055)
}

function leg(x: number, y: number, z: number) {
  const t = min(1, max(0, (y - .165) / .635))
  const radius = .154 + .109 * t
  return sqrt((x - stance - .008*t)**2 + (y - .165 - t*.635)**2 + (z + .062*t)**2) - radius
}

function distance(px: number, y: number, z: number) {
  const x = abs(px)
  return join(join(jacket(x,y,z), leg(x,y,z), .28), sleeve(x,y,z), .023 + .144 * smooth(y,1.81,2.2))
}

// The four limbs share a closed surface. Blend only across their own
// transitions, never through the air between an elbow and the waist.
function binding(px: number, y: number, z: number, paint: number[]) {
  const x = abs(px), side = px < 0 ? 0 : 1
  const body = jacket(x, y, z)
  const arm = y > .83
  const seam = .051 + .16 * smooth(y, 1.75, 2.12)
  const influence = arm
    ? smooth(body - sleeve(x,y,z), -seam, seam) * smooth(x, .46, .818)
    : smooth(body - leg(x,y,z), -.24, .255) * (1 - smooth(y,.42,.83))
  const fold = arm
    ? smooth((x - elbow.x)*.80 - (y - elbow.y)*.60, -.213, .213)
    : 1 - smooth(y, .305, .592)
  const weight = Math.round(influence * 255)
  const lower = Math.round(weight * fold)
  paint.push((arm ? 5 : 11) + side, weight - lower, lower, 0)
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
  return (target: number, p: number[], n: number[], paint: number[], index: number[]) => {
    const [faces] = MeshoptSimplifier.simplify(welded,positions,3,target*3,1,['Sparse','RegularizeLight'])
    if (!faces.length || faces.length > target * 3) throw Error('Dario suit reduction failed: '+faces.length/3)
    const [remap,count] = MeshoptSimplifier.compactMesh(faces)
    const v = new T.Vector3(), e = .0005
    for (let i=0;i<remap.length;i++) {
      if (remap[i] >= count) continue
      const j=i*3, to=remap[i]*3
      p[to]=positions[j]
      p[to+1]=positions[j+1]
      p[to+2]=positions[j+2]
    }
    for(let i=0;i<p.length;i+=3) {
      const x=p[i], y=p[i+1], z=p[i+2]
      v.set(distance(x+e,y,z)-distance(x-e,y,z),distance(x,y+e,z)-distance(x,y-e,z),
        distance(x,y,z+e)-distance(x,y,z-e)).normalize()
      n.push(v.x,v.y,v.z)
      binding(x,y,z,paint)
    }
    for(const i of faces) index.push(i)
  }
}
