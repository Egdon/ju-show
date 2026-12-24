import * as T from 'three'
import type { CatRig, Face, Stage } from '../core/types'
import { Spring } from '../core/spring'
export type Detail = 'near' | 'far' | 'tiny'
type P = [number, number, number]
const { PI, sin, cos, sqrt } = Math
const butter = 0xfff0d7,
  orange = 0xff932a,
  copper = 0xc34712,
  pink = 0xff8092,
  black = 0x2b1631,
  ruby = 0xe92440
const tau = PI * 2
// A dedicated subpixel silhouette. Matches the cheeks, forehead tufts and
// curled tail of mascot.blend even where the full rig costs too much.
export function kitten(detail: Detail, paintable = false) {
  const big = detail === 'near',
    tiny = detail === 'tiny'
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    fur: number[] = [],
    indices: number[] = []
  const groups: number[] = []
  const tint = new T.Color(),
    n = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    d = new T.Vector3()
  let group = 0
  function dot(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number, shade = 1) {
    const i = positions.length / 3
    positions.push(x, y, z)
    n.set(nx, ny, nz).normalize()
    normals.push(n.x, n.y, n.z)
    const coat = c === orange
    tint.setHex(paintable && coat ? 0xffffff : c)
    if (!(paintable && coat)) tint.multiplyScalar(shade)
    colors.push(tint.r, tint.g, tint.b)
    fur.push(coat ? 1 : 0)
    groups.push(group)
    return i
  }
  function tri(i: number, j: number, k: number) {
    const read = (v: T.Vector3, idx: number) => v.fromArray(positions, idx * 3)
    read(a, i)
    read(b, j).sub(a)
    read(d, k).sub(a)
    n.fromArray(normals, i * 3)
    n.x += normals[j * 3] + normals[k * 3]
    n.y += normals[j * 3 + 1] + normals[k * 3 + 1]
    n.z += normals[j * 3 + 2] + normals[k * 3 + 2]
    if (b.cross(d).dot(n) < 0) indices.push(i, k, j)
    else indices.push(i, j, k)
  }
  function join(p: number[], q: number[]) {
    const count = Math.max(p.length, q.length)
    for (let i = 0; i < count; i++) {
      const u = p[i % p.length],
        v = q[i % q.length],
        w = p[(i + 1) % p.length],
        z = q[(i + 1) % q.length]
      if (p.length > 1) tri(u, w, v)
      if (q.length > 1) tri(v, w, z)
    }
  }
  const hy = 0.655,
    rz = 0.356,
    cz = 0.048,
    ry = 0.325,
    rx = 0.431
  function form(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    r: number,
    c: number,
    sides: number,
    rows: number,
    face = false,
  ) {
    let last = [dot(x, y - h, z, 0, -1, 0, c, 0.79)]
    for (let j = 1; j < rows; j++) {
      const lat = -PI * 0.5 + (j * PI) / rows,
        ny = sin(lat),
        f = cos(lat),
        ring: number[] = []
      for (let i = 0; i < sides; i++) {
        const ang = (i * tau) / sides,
          ux = f * sin(ang),
          uz = f * cos(ang)
        const color = face && ny < -0.37 && uz > 0.16 ? butter : c
        ring.push(
          dot(
            x + ux * w * (face ? 1 - 0.083 * ny : 1),
            y + ny * h,
            z + uz * r,
            ux / w,
            (ny + (face ? 0.048 : 0)) / h,
            uz / r,
            color,
            0.91 + 0.11 * ny,
          ),
        )
      }
      join(last, ring)
      last = ring
    }
    join(last, [dot(x, y + h, z, 0, 1, 0, c, 1.05)])
  }
  function patch(x: number, y: number, z: number, w: number, h: number, c: number, sides: number, tilt = 0) {
    const center = dot(x, y, z + 0.009, 0, 0.03, 1, c)
    const ids = []
    for (let j = 0; j < sides; j++) {
      const angle = (tau * j) / sides,
        ux = sin(angle),
        uy = cos(angle)
      ids.push(dot(x + ux * w, y + uy * h, z - tilt * ux * w, 0.39 * ux, 0.42 * uy, 1, c))
    }
    join([center], ids)
  }
  group = 1
  form(0, hy, cz, rx, ry, rz, orange, big ? 14 : tiny ? 6 : 8, big ? 8 : tiny ? 3 : 4, true)
  // Fur accents follow the curvature on both sides of the head. Orthographic
  // games see the ears from above while the runner sees the nape.
  function stripe(offset: number, sign: number, height: number) {
    let left = -1,
      right = -1
    const steps = big ? 5 : 1
    for (let i = 0; i <= steps; i++) {
      const v = i / steps,
        angle = 0.3 + v * height
      const side = (1 - v * 0.84) * 0.067
      const p = (x: number) => {
        const r = sqrt(1 - x * x),
          yy = cos(angle) * r,
          zz = sign * sin(angle) * r
        return dot(x * rx * (1 - 0.083 * yy), hy + yy * ry * 1.051, cz + zz * rz * 1.049, x, yy, zz, copper)
      }
      const l = p(offset - side),
        r = p(offset + side)
      if (i) {
        tri(left, right, r)
        tri(left, r, l)
      }
      left = l
      right = r
    }
  }
  if (!tiny)
    for (const sign of [-1, 1])
      for (const offset of [-0.246, 0, 0.246]) stripe(offset, sign, offset ? 0.434 : 0.636)
  for (const s of [-1, 1]) {
    const t = dot(0.386 * s, 1.107, 0.034, 0.34 * s, 0.94, 0.03, orange)
    const p = dot(0.131 * s, 0.855, 0.118, 0.03 * s, 0.32, 0.96, orange),
      q = dot(0.413 * s, 0.743, 0.137, 0.71 * s, 0.07, 0.72, orange),
      r = dot(0.364 * s, 0.759, -0.133, 0.78 * s, 0.06, -0.7, orange),
      f = dot(0.135 * s, 0.855, -0.097, 0.07 * s, 0.36, -0.9, orange)
    tri(p, t, q)
    tri(q, t, r)
    tri(r, t, f)
    tri(f, t, p)
    if (!tiny) {
      const x = dot(0.367 * s, 1.052, 0.086, 0.12 * s, 0.35, 1, pink),
        y = dot(0.222 * s, 0.839, 0.137, 0.02 * s, 0.17, 1, pink),
        z = dot(0.386 * s, 0.802, 0.152, 0.24 * s, 0.23, 1, pink)
      tri(x, y, z)
    }
    if (big) form(0.165 * s, 0.621, 0.373, 0.066, 0.086, 0.037, black, 7, 4)
    else patch(0.159 * s, 0.648, 0.379, 0.077, 0.092, black, tiny ? 4 : 6, s * 0.23)
    if (!tiny) patch(0.158 * s - 0.019, 0.669, 0.418, 0.022, 0.026, 0xffffff, big ? 6 : 3)
    if (big) patch(0.273 * s, 0.555, 0.335, 0.054, 0.031, pink, 6, s * 0.35)
  }
  if (big) form(0, 0.485, 0.304, 0.259, 0.119, 0.107, butter, 10, 5)
  else patch(0, 0.509, 0.371, 0.232, 0.093, butter, tiny ? 5 : 8)
  patch(0, 0.535, 0.426, 0.036, 0.024, black, big ? 6 : 3)
  group = 0
  form(0, 0.292, -0.012, 0.25, 0.266, 0.231, orange, big ? 9 : tiny ? 5 : 6, big ? 6 : tiny ? 2 : 3)
  if (big) form(0, 0.281, 0.097, 0.201, 0.184, 0.154, butter, 7, 4)
  if (!tiny) form(0, 0.428, -0.007, 0.268, 0.066, 0.264, ruby, big ? 9 : 6, 2)
  if (big) patch(0, 0.378, 0.264, 0.054, 0.056, 0xffd441, 8)
  for (const s of [-1, 1]) {
    group = s === 1 ? 2 : 3
    if (big) form(0.133 * s, 0.097, -0.045 * s, 0.123, 0.097, 0.15, butter, 6, 3)
    else if (!tiny) form(0.136 * s, 0.092, -0.044 * s, 0.131, 0.092, 0.121, butter, 4, 2)
    else {
      const a = dot(0.124 * s, 0, 0.079, 0, -1, 0.4, butter),
        b = dot(0.224 * s, 0.117, 0.08, s, 0, 0.6, butter),
        c = dot(0.135 * s, 0.135, -0.091, 0, 0, -1, butter),
        d = dot(0.055 * s, 0.117, 0.062, -s, 0, 0.6, butter)
      tri(a, b, c)
      tri(a, c, d)
    }
    if (big) {
      group = s === 1 ? 4 : 5
      form(0.263 * s, 0.302, 0.042 * s, 0.087, 0.109, 0.09, butter, 5, 3)
    }
  }
  group = 6
  if (!tiny) {
    const points: P[] = [
      [0.105, 0.177, -0.073],
      [0.224, 0.19, -0.255],
      [0.352, 0.214, -0.286],
      [0.433, 0.306, -0.23],
      [0.411, 0.396, -0.19],
    ]
    if (!big) points.splice(2, 1)
    let last: number[] = []
    const sides = big ? 6 : 3
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i]
      const pre = points[Math.max(0, i - 1)],
        post = points[Math.min(points.length - 1, i + 1)]
      const theta = Math.atan2(post[1] - pre[1], post[0] - pre[0])
      const current = []
      for (let j = 0; j < sides; j++) {
        const ax = cos((j * tau) / sides),
          az = sin((j * tau) / sides)
        current.push(
          dot(
            x - sin(theta) * ax * 0.057,
            y + cos(theta) * ax * 0.057,
            z + az * 0.057,
            -sin(theta) * ax,
            cos(theta) * ax,
            az,
            i === points.length - 1 ? butter : i === 2 ? copper : orange,
          ),
        )
      }
      if (i) join(last, current)
      last = current
    }
    join(last, [dot(0.407, 0.439, -0.192, -0.32, 0.77, 0.12, butter)])
  }
  const g = new T.BufferGeometry()
  const attr = (id: string, data: number[], size = 3) =>
    g.setAttribute(id, new T.Float32BufferAttribute(data, size))
  attr('position', positions)
  attr('normal', normals)
  attr('color', colors)
  attr('fur', fur, 1)
  attr('bodyPart', groups, 1)
  g.setIndex(indices)
  g.computeBoundingBox()
  const box = g.boundingBox!,
    h = box.max.y - box.min.y
  g.translate(0, -box.min.y, 0).scale(1 / h, 1 / h, 1 / h)
  g.name = 'Mochi kitten ' + detail
  return g
}
export function pocketCat(k: Stage): CatRig {
  const root = new T.Group()
  const crown = new T.Mesh(k.geometry('prop_crown_imperial', true), k.mat(0xffcb28, 'gold'))
  const uniforms = { t: { value: 0 }, pace: { value: 0 }, mood: { value: 0 }, stretch: { value: 0 } }
  const paint = new T.ShaderMaterial({
    uniforms,
    vertexColors: true,
    vertexShader: `attribute float bodyPart;
     uniform float t,pace,mood,stretch;
     varying vec3 pigment;varying vec3 nr;
     void main(){
       vec3 p=position;float a=0.;
       vec3 n=normal;
       if(bodyPart==1.){
         a=.05*sin(t*3.)+.034*pace*sin(11.*t)+stretch;
         if(color.r<.07&&p.z>.32){
            p.y=.62+(p.y-.62)*(1.-.87*smoothstep(.95,1.,cos(t*2.46+.94)));
         }
       } else if(bodyPart==6.){
         a=.27*sin(t*6.);p.z+=.083*cos(t*5.);
       } else if(bodyPart>1.){
         float s=bodyPart==2.||bodyPart==5.?1.:-1.;
         p.z+=s*.112*pace*sin(t*13.);
         p.y+=max(0.,s*cos(t*13.))*pace*.07;
         if(bodyPart>3.)p.y+=.065*mood+.051*sin(6.*t+s)*s;
       }
       vec2 origin=bodyPart==6.?vec2(.133,.19):vec2(0.,.514);
       mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));p.xy=rot*(p.xy-origin)+origin;
       n.xy=rot*n.xy;nr=normalMatrix*n; pigment=color;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
    fragmentShader: `varying vec3 pigment;varying vec3 nr;
    void main(){vec3 n=normalize(nr);
      float lit=clamp(dot(n,vec3(-.45,.69,.57))*.5+.5,0.,1.);
      vec3 col=pigment*mix(vec3(.57,.32,.31),vec3(1.27,1.31,1.32),lit);
      col+=pow(1.-abs(n.z),3.)*vec3(.14,.064,.017);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  })
  const body = new T.Mesh(k.cub?.('near') ?? kitten('near'), paint)
  body.scale.setScalar(2.78)
  crown.scale.setScalar(0.814)
  root.add(body, crown)
  const tilt = new Spring(-0.13)
  let state: Face = 'smirk_scheming',
    prev = 0
  return {
    root,
    face(next) {
      if (next !== state) {
        tilt.kick(2)
        state = next
      }
    },
    pose(time, act = 'idle', amount = 1) {
      const dt = Math.min(0.07, Math.max(0, time - prev))
      prev = time
      const pace = act === 'run' ? amount : 0
      const mood = act === 'happy' || act === 'wave' ? amount : 0
      const fear = state === 'panic_roll' || state === 'wronged_tears'
      uniforms.t.value = time
      uniforms.pace.value = pace
      uniforms.mood.value = mood
      uniforms.stretch.value = fear ? 0.083 * Math.sin(time * 15) : 0
      body.position.y = Math.abs(sin(time * 13)) * pace * 0.19 + mood * 0.154 * Math.abs(sin(time * 8))
      body.scale.y = 2.78 + 0.059 * sin(4 * time)
      crown.position.set(-0.067, body.position.y + body.scale.y * 0.872, 0)
      crown.rotation.set(
        0.16,
        0.15,
        tilt.step(state === 'throne_rain' ? -0.02 : -0.21 + 0.11 * sin(time * 3.4), dt, 'crownFollow'),
      )
    },
  }
}
