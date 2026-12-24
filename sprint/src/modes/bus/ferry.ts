import { harborShader } from './grade'
import * as T from 'three'
import type { Season } from '../../core/config'
import { PI, mix, smooth } from './space'

export function ferryPose(progress: number, t: number) {
  const sail = smooth((progress - 0.19) / 0.27)
  const final = smooth((progress - 0.78) / 0.19)
  return {
    x: mix(661, 656, sail) + Math.sin(1.23 * t) * 1.1 - 2 * final,
    y: mix(339, 344.6, sail) + Math.sin(2.13 * t) * 0.98,
    size: 0.487 + 0.049 * sail + 0.015 * final,
    angle: -0.032 + 0.031 * Math.sin(t * 1.8),
    sail,
  }
}

// The carp sails the lower-right inlet, beyond the outside rail, even
// after all cats leave. The silk fins follow their own bending motion.
// It has a ribbed lantern body, an enamel eye and a bent, three-point crown.
type Fixture = (make: () => T.BufferGeometry) => T.BufferGeometry
function carpGeometry(low: boolean, art: Season) {
  const capacity = low ? 448 : 960
  let used = 0,
    indexCount = 0,
    positions = new Float32Array(capacity * 3),
    normals = new Float32Array(capacity * 3),
    colors = new Float32Array(capacity * 4),
    indices = new Uint16Array(capacity * 5)
  const grow = (data: Float32Array) => {
    const output = new Float32Array(data.length * 2)
    output.set(data)
    return output
  }
  function face(a: number, b: number, c: number) {
    if (indexCount + 3 > indices.length) {
      const next = new Uint16Array(indices.length * 2)
      next.set(indices)
      indices = next
    }
    indices[indexCount++] = a
    indices[indexCount++] = b
    indices[indexCount++] = c
  }
  const palette = new Map<string, T.Color>()
  const marble = '#fff2ca',
    gold = '#ffcf42',
    dark = '#531d3c'
  function point(x: number, y: number, z: number, col: string, type = 0, nx = 0, ny = 0, nz = 1) {
    const offset = used * 3
    if (offset === positions.length) {
      positions = grow(positions)
      normals = grow(normals)
      colors = grow(colors)
    }
    positions[offset] = x
    positions[offset + 1] = y
    positions[offset + 2] = z
    const len = Math.hypot(nx, ny, nz) || 1
    normals[offset] = nx / len
    normals[offset + 1] = ny / len
    normals[offset + 2] = nz / len
    let hue = palette.get(col)
    if (!hue) {
      hue = new T.Color(col)
      palette.set(col, hue)
    }
    hue.toArray(colors, used * 4)
    colors[used * 4 + 3] = type
    return used++
  }
  function grid(cols: number, rows: number, vertex: (s: number, t: number) => number) {
    const origin = used
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) vertex(i / cols, j / rows)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = origin + i + j * (cols + 1),
          b = a + cols + 1
        face(a, a + 1, b)
        face(b, a + 1, b + 1)
      }
  }
  function disk(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    col: string,
    kind = 3,
    n = low ? 8 : 14,
  ) {
    const center = point(x, y, z + 1.1, col, kind)
    for (let j = 0; j <= n; j++) {
      const a = (j * 2 * PI) / n
      const v = point(
        x + Math.cos(a) * w,
        y + Math.sin(a) * h,
        z,
        col,
        kind,
        0.36 * Math.cos(a),
        0.35 * Math.sin(a),
        1,
      )
      if (j) face(center, v - 1, v)
    }
  }
  grid(low ? 12 : 24, low ? 10 : 18, (s, t) => {
    const angle = t * 2 * PI,
      dx = -Math.cos(s * PI),
      rad = Math.sin(s * PI) * (1 - 0.18 * dx)
    const y = rad * Math.cos(angle),
      z = rad * Math.sin(angle)
    return point(
      dx * 49,
      y * 33,
      z * 28,
      y < -0.55 ? '#ffc457' : y < -0.18 ? '#ff8137' : '#ff491f',
      0,
      dx * 0.71,
      y * 0.92,
      z,
    )
  })
  for (const sign of [-1, 1]) {
    grid(low ? 5 : 9, low ? 2 : 5, (s, t) => {
      const v = t * 2 - 1
      const wave = Math.sin(s * PI)
      const x = 36 + s * 48 + v * 11 * s
      const center = sign * (2 + s * 26 + wave * 6)
      const y = center + v * (6 + 8 * wave + 4 * s)
      const z = wave * 5 + v * v * 5 - 3
      return point(
        x,
        y,
        z,
        t > 0.9 || t < 0.12 ? '#ffd571' : t < 0.46 ? '#ff8129' : '#fa382e',
        1,
        -wave * 0.28,
        -v * 0.5,
        1,
      )
    })
  }
  grid(low ? 5 : 10, 2, (s, t) => {
    const swell = Math.sin(s * PI)
    return point(
      2 + s * 36,
      18 - 8 * s + t * swell * 20,
      2 + s * 3,
      t < 0.75 ? '#fb4735' : gold,
      1,
      0,
      0.5 - t,
      1,
    )
  })
  grid(low ? 5 : 9, 3, (s, t) => {
    const v = t * 2 - 1,
      u = Math.sin(s * PI)
    return point(
      -5 + 32 * s + v * 2,
      -9 - 17 * s + v * (5 + u * 7),
      28 + 4 * u - v * v * 3,
      t > 0.8 || t < 0.1 ? '#ffbc53' : '#ef3e26',
      1,
      0.1,
      -v * 0.36,
      1,
    )
  })
  disk(-28, 5, 26, 11.4, 12, dark)
  disk(-28, 5, 27.5, 10, 10.6, marble)
  disk(-30, 5, 29.1, 7.2, 8.5, '#37153a')
  disk(-32.2, 8.6, 30.4, 2.6, 2.7, '#ffffff', 2, 7)
  disk(-20, -9, 26, 6.9, 3.1, '#ff5750')
  disk(-48, -4, 13, 5.4, 5.4, '#e63432')
  disk(-48.2, -4.2, 14.6, 2.7, 2.85, dark)
  // Small enamel scales sit over the paper belly in two arcs.
  for (const x of [-4, 8, 20, 32])
    for (const y of [1, 13]) {
      const x0 = x + (y === 1 ? 5 : 0)
      if (x0 > 34 || (x0 > 27 && y > 5)) continue
      const z =
        28 * Math.sqrt(Math.max(0.1, (1 - (x0 * x0) / 2401) * (1 - x0 * 0.0037) ** 2 - (y * y) / 1089)) + 1.65
      grid(low ? 4 : 7, 1, (s, t) => {
        const a = PI * (s - 0.5)
        return point(
          x0 + (4 + t * 1.5) * Math.cos(a),
          y + (5 + t) * Math.sin(a),
          z - 0.022 * x0 * Math.cos(a),
          gold,
          2,
        )
      })
    }
  // A little off-kilter crown, dark gold edge, bright rim, three jewels.
  const crown = (x: number, y: number, z: number, tone: string) => {
    const u = -12 + 0.97 * x - 0.24 * y,
      v = 28 + 0.24 * x + 0.97 * y
    return point(u, v, z, tone, 2)
  }
  for (const x of [-1, 0, 1]) {
    face(
      crown(11 * x - 8, 0, 8, '#ee9427'),
      crown(15 * x, x ? 16 : 21, 8, '#ffef87'),
      crown(11 * x + 8, 0, 8, '#ffbb24'),
    )
    disk(
      -12 + 0.97 * 15 * x - 0.24 * (x ? 16 : 21),
      28 + 0.24 * 15 * x + 0.97 * (x ? 16 : 21),
      9,
      2.6,
      2.6,
      '#ffdc43',
      2,
      6,
    )
  }
  grid(1, 1, (s, t) => crown(s * 35 - 17, (t - 0.46) * 6, 13, t ? gold : '#dc701e'))
  disk(-12, 30, 15, 3.3, 3.3, art.night ? '#70eaff' : '#1aada8')
  // Two narrow silk streamers hang below the lantern.
  for (const s of [-1, 1])
    grid(low ? 3 : 6, 1, (u, v) =>
      point(5 * s + 2 * Math.sin(PI * u) + 3 * v, -29 - u * 16, 2, s < 0 ? gold : '#ff614a', 1),
    )

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions.subarray(0, used * 3), 3))
  geo.setAttribute('normal', new T.BufferAttribute(normals.subarray(0, used * 3), 3))
  geo.setAttribute('color', new T.BufferAttribute(colors.subarray(0, used * 4), 4))
  geo.setIndex(new T.BufferAttribute(indices.subarray(0, indexCount), 1))
  return geo
}
export function lanternFerry(low: boolean, art: Season, fixture: Fixture = (make) => make()) {
  const geo = fixture(() => carpGeometry(low, art))
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: { night: { value: art.night ? 1 : 0 }, seconds: { value: 0 }, sail: { value: 0 } },
    vertexShader: `
      varying vec4 dye;
      varying vec3 shade;
      varying vec3 local;
      uniform float seconds;
      void main(){
        vec3 p=position;
        if(color.a>.5&&color.a<1.5){
          float bend=sin(seconds*4.5-p.x*.058);
          p.z+=.22*bend*max(0.,p.x-39.);
          p.y+=.126*cos(seconds*3.9-p.x*.066)*max(0.,p.x-36.);
          p.x+=.52*bend*max(0.,-p.y-30.);
        }
        local=position;
        dye=color;
        shade=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      ${harborShader}
      uniform float night;
      varying vec4 dye;
      varying vec3 shade;
      varying vec3 local;
      uniform float seconds;
      uniform float sail;
      void main(){
        vec3 n=normalize(shade);
        vec3 warm=vec3(1.,.58,.12);
        float glow=.82+.18*sin(seconds*3.);
        float light=max(0.,dot(n,normalize(vec3(-.43,.61,1.))));
        vec3 ink=dye.rgb*(.51+.78*light);
        if(dye.a<.5){
          float rib=1.-smoothstep(.82,1.,cos(local.x*.53));
          ink*=.64+.36*rib;
          ink+=warm*(.075+.15*sail)*glow*rib;
          ink+=vec3(.95,.54,.35)*.35*pow(light,18.);
        } else if(dye.a<1.5){
          ink+=vec3(.26,.16,.012)*pow(max(0.,n.z),2.);
        } else if(dye.a<2.5){
          ink+=warm*.24*glow;
        }
        ink=harborColor(ink,20.,night);
        if(dye.a>1.5&&dye.a<2.5)ink+=.168*glow*warm;
        gl_FragColor=vec4(ink,1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.name = 'Lantern carp ferry'
  return mesh
}

// Each curved petal opens at the stalk, keeping the waterline fixed.
// A lower fan at the back and a shorter fan in front wrap the gold heart.
function flowerGeometry(low: boolean, art: Season) {
  const count = low ? 6 : 10,
    steps = low ? 3 : 6
  const vertices = 2 * count * (steps + 1) * 3 + 14
  const pos = new Float32Array(vertices * 3),
    color = new Float32Array(vertices * 4),
    indices = new Uint16Array(2 * count * steps * 12 + 36)
  let used = 0,
    idx = 0
  function point(x: number, y: number, z: number) {
    pos[used * 3] = x
    pos[used * 3 + 1] = y
    pos[used * 3 + 2] = z
  }
  function tint(r: number, g: number, b: number, side: number) {
    color[used * 4] = r
    color[used * 4 + 1] = g
    color[used * 4 + 2] = b
    color[used * 4 + 3] = side
    used++
  }
  function face(a: number, b: number, c: number) {
    indices[idx++] = a
    indices[idx++] = b
    indices[idx++] = c
  }
  const petal = new T.Color(),
    tip = new T.Color(art.bloom),
    highlight = new T.Color(0xfff5ae)
  for (const side of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const fan = (i / (count - 1) - 0.5) * 2
      const base = used
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          w = Math.sin(t * PI) * 10 + 0.6
        const reach = side === 1 ? 32 : 46
        for (const x of [-1, 0, 1]) {
          const h = (1 - fan * fan * 0.6) * reach * t
          point(
            fan * reach * (0.31 + 0.69 * t) + x * w,
            h + 3 * (1 - x * x) * t,
            side * 12 + 6 * Math.sin(t * PI) - x * x * 4 + (1 - fan * fan) * 2,
          )
          petal.set(art.night ? 0x5a96e4 : art.index === 2 ? 0xc92617 : 0xc33c63).lerp(tip, 0.16 + 0.78 * t)
          if (x === 0) petal.lerp(highlight, 0.17)
          if (side < 0) petal.multiplyScalar(0.77)
          tint(petal.r, petal.g, petal.b, side)
        }
      }
      for (let j = 0; j < steps; j++)
        for (let k = 0; k < 2; k++) {
          const a = base + j * 3 + k
          face(a, a + 1, a + 4)
          face(a, a + 4, a + 3)
        }
    }
  }
  const center = used
  point(0, 14, 23)
  tint(1, 0.84, 0.157, 0)
  for (let i = 0; i <= 12; i++) {
    const angle = (i * PI) / 6
    point(Math.cos(angle) * 10, 14 + Math.sin(angle) * 6, 22)
    tint(1, 0.49, 0.049, 0)
    if (i) face(center, center + i, center + i + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.BufferAttribute(color, 4))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  return geo
}
export function lotus(low: boolean, art: Season, fixture: Fixture = (make) => make()) {
  const geo = fixture(() => flowerGeometry(low, art))
  const mat = new T.ShaderMaterial({
    uniforms: { night: { value: art.night ? 1 : 0 }, seconds: { value: 0 }, bloom: { value: 0 } },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 dye;
      uniform float seconds;
      uniform float bloom;
      void main(){
        vec3 p=position;
        if(abs(color.w)>.5){
          float width=mix(.48,1.15,bloom);
          p.x*=width;
          p.y*=1.-.21*bloom+sin(seconds*1.85+.04*p.x)*.028;
          if(color.w>.5)p.y*=.62;
          dye=color.rgb*(.88+.14*cos(seconds*2.+p.x*.064));
        }else{
          p.xy*=.45+.55*bloom;
          dye=color.rgb;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      ${harborShader}
      uniform float night;
      varying vec3 dye;
      void main(){
        gl_FragColor=vec4(harborColor(dye,24.,night),1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.name = 'Opening lotus'
  return mesh
}
