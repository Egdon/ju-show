import * as T from 'three'
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js'
import { MeshoptSimplifier } from 'meshoptimizer'

// The suit is one smooth surface from the shoulders through both sleeves,
// belly, hips and ankles. All sampling and reduction happens at build time.
const { abs, sqrt, min, max } = Math
const smooth = T.MathUtils.smoothstep
const join = (a: number, b: number, k: number) => {
  const t = max(0, k - abs(a - b))
  return min(a, b) - t * t / (4 * k)
}

function jacket(x: number, y: number, z: number) {
  const h = (y - 1.512) / .954
  const waist = 1 - .252 * h + .04 * h * h
  const depth = (z - .035 - .065 * h) / .926
  return sqrt((x * x + depth * depth) / (waist * waist) + h * h) - 1
}

function sleeve(x: number, y: number, z: number) {
  // Bake with clearance at the armpit to leave enough cloth for a raised arm.
  const t = min(1, max(0, ((x - .672) * .644 - (y - 1.94) * .245) / .474761))
  const u = min(.875, max(0, ((x - 1.316) * .18 - (y - 1.695) * .56 + z * .04) / .3476))
  const upper = sqrt((x - .672 - .644*t)**2 + (y - 1.94 + .245*t)**2 + z*z) - (.226 - .056*t)
  const lower = sqrt((x - 1.316 - .18*u)**2 + (y - 1.695 + .56*u)**2 + (z - .04*u)**2) - (.17 - .034*u)
  return join(upper, lower, .063)
}

function leg(x: number, y: number, z: number) {
  const t = min(1, max(0, (y - .175) / .575))
  const r = .159 + .113*t
  return sqrt((x - .343)**2 + (y - .175 - t*.575)**2 + z*z) - r
}

function distance(px: number, y: number, z: number) {
  const x = abs(px)
  return join(join(jacket(x,y,z), leg(x,y,z), .235), sleeve(x,y,z), .245 * smooth(y,1.46,1.94) + .018)
}

// Pack a limb ID and its upper and lower weights. The torso gets the
// remainder. Use proximity to the two actual surfaces, so raising one arm
// never pulls the neighbouring side of the belly along with it.
function binding(px: number, y: number, z: number, paint: number[]) {
  const x = abs(px), side = px < 0 ? 0 : 1
  const body = jacket(x, y, z)
  const arm = y > .74
  const seam = .06 + .27 * smooth(y, 1.52, 1.95)
  const influence = arm
    ? smooth(body - sleeve(x,y,z), -seam, seam) * smooth(x, .45, .85)
    : smooth(body - leg(x,y,z), -.197, .216) * (1 - smooth(y,.477,.74))
  const fold = arm
    ? smooth((x - 1.316)*.74 - (y - 1.695)*.67, -.246, .246)
    : 1 - smooth(y, .29, .565)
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
