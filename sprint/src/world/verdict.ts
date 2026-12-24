import * as T from 'three'
import type { Game } from '../game'
import type { Kit } from './kit'

// The wash lives behind the actor and in front of the distant sky. Standard
// depth testing keeps it out of the eyes, paws, crown and foreground coins.
const vertex = `
  varying vec2 point;
  uniform vec2 span;
  void main(){
    vec4 centre=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
    gl_Position=vec4(position.xy*centre.w, centre.z, centre.w);
    point=position.xy*span*.5-vec2(0.,152.);
  }`

const fragment = `
  varying vec2 point;
  uniform float tick,win;
  void main(){
    float r=length(point*vec2(1.03,.95));
    float edge=smoothstep(155.,516.,r);
    if(win>.5){
      float angle=atan(point.y,point.x+.001);
      float fan=smoothstep(-.28,.33,cos(16.*angle+.52*tick));
      float core=exp(-r/252.);
      float rays=(1.-smoothstep(224.,666.,r))*(.28+.72*fan);
      vec3 glow=vec3(1.,.64,.14)*(core*.92+.58*rays);
      vec3 shade=mix(vec3(.075,.125,.225),vec3(.045,.075,.145),edge);
      gl_FragColor=vec4(shade+glow,.70);
    }else{
      vec3 slate=vec3(15.,23.,42.)/255.;
      float coral=exp(-abs(r-268.)/155.);
      vec3 tint=vec3(.34,.055,.095)*coral;
      gl_FragColor=vec4(slate+tint,.76+.12*edge);
    }
  }`

// The twelve corners of a plus are chamfered separately. Stepped rings
// form a deep crimson-slate sidewall, a warm gold lip and a raised coral face.
function crossGeometry() {
  type Point = [number, number]
  const corners: Point[] = [
    [-28, 111],
    [28, 111],
    [28, 28],
    [111, 28],
    [111, -28],
    [28, -28],
    [28, -111],
    [-28, -111],
    [-28, -28],
    [-111, -28],
    [-111, 28],
    [-28, 28],
  ]
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const outline: Point[] = []
  for (let i = 0; i < corners.length; i++) {
    const [x, y] = corners[i]
    for (const offset of [-1, 1]) {
      const [a, b] = corners[(i + offset + corners.length) % corners.length]
      const trim = Math.abs(x) + Math.abs(y) > 100 ? 7 : 3
      outline.push([x + Math.sign(a - x) * trim, y + Math.sign(b - y) * trim])
    }
  }
  const n = outline.length
  const vertex = (x: number, y: number, z: number, c: number) => {
    positions.push(x, y, z)
    const shade = new T.Color(c)
    colors.push(shade.r, shade.g, shade.b)
  }
  const ring = (scale: number, z: number, c: number, lit: number) => {
    const start = positions.length / 3
    for (let i = 0; i < n; i++) {
      const [x, y] = outline[i]
      vertex(x * scale, y * scale, z, x + y > 0 ? lit : c)
      if (start === 0) continue
      const j = (i + 1) % n
      indices.push(start - n + i, start + i, start + j, start - n + i, start + j, start - n + j)
    }
  }
  ring(1.15, -28, 0x1e293b, 0x471525)
  ring(1.15, -8, 0x7f1d2d, 0xc81e3c)
  ring(1.115, -3, 0xff9248, 0xffd269)
  ring(1.065, 1, 0xffe28a, 0xfffce0)
  ring(1.01, 3, 0xffb838, 0xfff8e6)
  ring(1, 4, 0xc81e3c, 0xff5268)
  ring(0.89, 16, 0xb81a35, 0xffa6b0)
  ring(0.865, 17, 0xe62e49, 0xff5268)
  const centre = positions.length / 3
  vertex(0, 0, 17, 0xff4760)
  vertex(0, 0, -28, 0x1e293b)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    indices.push(centre, centre - n + j, centre - n + i, centre + 1, i, j)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function stampMotion(age: number, reduce: boolean) {
  const t = reduce ? 1 : Math.max(0, age)
  const flight = Math.max(0, 1 - t / 0.168) ** 2
  const settle = Math.max(0, t - 0.168)
  const bounce = Math.sin(36 * settle) * Math.exp(-14 * settle)
  return {
    x: 166,
    y: 163 - 86 * flight + 19 * bounce,
    scale: 1 + 0.68 * flight - 0.16 * bounce,
    turn: 0.7 - 0.38 * flight + 0.06 * bounce,
  }
}

export function verdict(k: Kit, g: Game) {
  const won = g.page === 'won'
  const wash = k.lease(
    'verdict.wash',
    () =>
      new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: { span: { value: new T.Vector2() }, win: { value: 0 }, tick: { value: 0 } },
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      }),
  )
  wash.uniforms.span.value.set(k.width, k.height)
  wash.uniforms.win.value = won ? 1 : 0
  const veil = new T.Mesh(
    k.fixture('verdict.wash', '', () => new T.PlaneGeometry(2, 2)),
    wash,
  )
  veil.name = 'Verdict vignette'
  veil.position.z = -55
  veil.renderOrder = -20
  veil.frustumCulled = false
  k.group.add(veil)
  const stamp = won
    ? null
    : new T.Mesh(
        k.fixture('verdict.cross', '2', crossGeometry),
        k.lease(
          'verdict.cross',
          () => new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }),
        ),
      )
  const z = 213,
    px = 1 - z / k.camera.position.z
  if (stamp) {
    stamp.name = 'Verdict cross'
    k.group.add(stamp)
  }
  return (time: number, _dt: number) => {
    const reduce = g.options.reduce
    wash.uniforms.tick.value = reduce ? 0 : time
    if (!stamp) return
    const pose = stampMotion(g.age, reduce)
    stamp.position.set((pose.x - 360) * px, (640 - pose.y) * px, z)
    stamp.scale.setScalar(px * pose.scale)
    stamp.rotation.set(-0.128, 0.18, pose.turn)
  }
}
