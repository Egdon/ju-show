import * as T from 'three'
import type { Board, CatRig, Face, Stage } from '../../core/types'
import { commitInstances, stampYXZ } from '../../world/instances'
import {
  axe,
  grantColor,
  buildSquash,
  popScale,
  projectile,
  radius,
  running,
  saleBounce,
  stack,
  terrains,
  visual,
} from './motion'
import { clamp, dist2, pi, shop, tau, type Valley } from './sim'
import { drawHud } from './hud'
import { fir, ridge } from './winter'
import { Fabric } from './craft'
import { seasonFor } from '../../core/config'
import { counterRoof, lampMesh, mooredCarp, pavilion, watchtower } from './market'

// All game coordinates are metres. This perspective is also used to project
// targets in the Canvas pass and to invert a tap onto the ground.
function setLens(k: Stage, s: Valley) {
  const { focus, pitch, distance } = s.view
  const lens = k.camera
  lens.near = 0.1
  lens.far = 140
  lens.aspect = k.width / k.height
  lens.fov = (360 / pi) * Math.atan(k.height / (2 * focus))
  lens.updateProjectionMatrix()
  return () => {
    const d = distance / s.zoom.x
    lens.position.set(s.cameraX.x, d * Math.sin(pitch), s.cameraZ.x + d * Math.cos(pitch))
    lens.lookAt(s.cameraX.x, 0, s.cameraZ.x)
    lens.updateMatrixWorld()
  }
}

const terrainVert = `
varying vec2 vGround;
varying float vDepth;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  vGround=world.xz;
  vec4 view=viewMatrix*world;
  vDepth=-view.z;
  gl_Position=projectionMatrix*view;
}`

// One continuous snow field. A moving gold edge exposes the earth, stepping
// stones, the shop apron and the path worn around the central hearth.
const terrainFrag = `
uniform vec3 uIce;
uniform vec3 uShade;
uniform vec3 uRim;
uniform vec3 uCamp;
uniform float uRadius;
uniform float uTime;
uniform vec3 uHero;
uniform vec3 uWater;
uniform vec3 uBloom;
uniform float uDistrict;
uniform float uNight;
uniform vec3 uFog;
varying float vDepth;
varying vec2 vGround;
float hash(vec2 c){
  vec3 p=fract(c.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float dabs(vec2 p){
  vec2 t=floor(p);
  vec2 f=fract(p);
  return (1.-smoothstep(.035,.13,length(f-.26-.41*hash(t))))*step(.79,hash(t+1.3));
}
void main(){
  vec2 p=vGround;
  vec2 v=vec2(p.x+p.y*.27,p.y-p.x*.14);
  float d=length(p);
  float ridge=.5+.5*sin(v.y*1.74+sin(v.x*1.53)*.69);
  float lumps=.79*ridge+.21*hash(floor(v*1.6));
  float beach=length(max(abs(p)-vec2(11.1,10.9),0.));
  float outside=smoothstep(1.8,2.2,beach+.4*ridge);
  float islands=smoothstep(.57,.98,lumps)*.26;
  vec3 ice=mix(uIce,uShade,.11+.5*smoothstep(3.,12.,d)+islands);
  ice+=vec3(.21,.25,.29)*dabs(v*1.31);
  float glint=dabs(v*2.71+.43)*smoothstep(.73,.99,sin(v.x+v.y*2.6+uTime*1.9));
  ice+=vec3(.38,.42,.49)*glint;
  float shimmer=sin(5.6*v.y+sin(v.x*2.+uTime)*.6+uTime*2.);
  vec3 lake=mix(uRim,uWater,.39+.2*ridge+.08*shimmer);
  lake+=vec3(.18,.2,.2)*smoothstep(.91,1.,shimmer);
  lake+=uNight*vec3(.03,.32,.28)*smoothstep(.35,1.,sin(.52*v.x+.5*sin(uTime*.36+v.y*.72)));
  float coast=dot(lake,vec3(.213,.715,.072));
  lake=mix(vec3(coast),lake,.46)*.68;
  lake=mix(lake,uFog,.92*smoothstep(12.,62.,vDepth));
  ice=mix(ice,lake,outside);
  ice+=vec3(.24,.24,.26)*(1.-smoothstep(.01,.12,abs(beach+.4*ridge-2.1)));
  vec3 soil=mix(uCamp,uCamp*vec3(.75,.69,.61),.15+islands+.14*ridge);
  float fence=1.-smoothstep(.12,.21,abs(d-4.37));
  soil+=vec3(.115,.076,.033)*fence;
  float curb=smoothstep(.75,1.,sin(32.*atan(p.y,p.x+.001)));
  soil-=vec3(.09,.048,.008)*fence*curb;
  float apron=1.-smoothstep(.93,1.04,max(abs(p.x)/1.85,abs(p.y-3.6)/1.48));
  float road=1.-smoothstep(.87,1.09,min(abs(d-2.31),abs(p.x)));
  vec2 brick=v*vec2(1.28,1.84);
  brick.x+=step(.5,fract(brick.y*.5))*.5;
  vec2 bord=abs(fract(brick)-.5);
  float seam=smoothstep(.435,.495,max(bord.x,bord.y));
  float foot=max(apron,road*.59);
  soil=mix(soil,uCamp*vec3(1.24,1.51,1.82)+.079*hash(floor(brick))-.085*seam,foot*.79);
  soil+=vec3(.08,.052,.021)*dabs(v*1.8);
  // The towpath winds between the pads. Each district extends the water
  // by another segment. Walkways always remain aligned with the gate lanes.
  float angle=atan(p.y,p.x+.00012);
  float stage=abs(sin(angle*2.+.47));
  float open=smoothstep(-.05,.045,uDistrict-stage*.67);
  float current=abs(d-(4.67+.125*sin(6.*angle)));
  float water=(1.-smoothstep(.21,.252,current))*open;
  float banks=(1.-smoothstep(.26,.33,current))*open;
  float bridge=1.-smoothstep(.42,.52,min(abs(p.x),abs(p.y)));
  vec3 flow=uWater*(.68+.22*shimmer+.18*ridge);
  flow+=vec3(.32,.45,.4)*smoothstep(.87,1.,sin(d*13.+angle*7.-uTime*2.6));
  vec3 planks=vec3(.6,.24,.041)+.103*step(.28,fract(d*6.));
  soil=mix(soil,vec3(.98,.55,.13),banks);
  soil=mix(soil,mix(flow,planks,bridge),water);
  // A subtle gold petal inlay emerges around the hearth on the first build.
  float petals=abs(d-(1.46+.17*cos(8.*angle)));
  soil=mix(soil,mix(uBloom,vec3(1.,.66,.08),.61),1.-smoothstep(.024,.062,petals));
  float edge=d+smoothstep(2.,7.,d)*.21*sin(v.y*2.)*sin(v.x*2.);
  float on=step(.005,uRadius);
  float fill=(1.-smoothstep(uRadius-.22,uRadius+.12,edge))*on;
  vec3 col=mix(ice,soil,fill);
  // The front has a narrow frozen-blue edge and an amber core. A softer
  // second pulse travels across the paving, leaving the action lane clear.
  col+=vec3(.68,.246,.032)*(1.-smoothstep(.24,3.18,d))*on;
  float snowLip=1.-smoothstep(.02,.42,abs(edge-uRadius-.32));
  col=mix(col,vec3(.51,.9,1.),snowLip*.41*on);
  float reflection=1.-smoothstep(.0,.63,abs(edge-uRadius*.69));
  col+=vec3(.16,.072,.007)*reflection*fill;
  float glow=1.-smoothstep(.012,.57,abs(edge-uRadius));
  float rim=1.-smoothstep(.02,.086,abs(edge-uRadius));
  col+=(vec3(.58,.28,.014)*glow+vec3(.69,.50,.085)*rim)*on*(.88+.12*sin(uTime*5.));
  // The hero casts an indigo contact pool with a turquoise glass bevel.
  vec2 offset=p-uHero.xy;
  float h=length(offset);
  float ring=abs(h-1.15);
  float pulse=.92+.08*sin(uTime*7.);
  float ground=(1.-smoothstep(.63,1.66,h))*.48;
  col=mix(col,vec3(.044,.075,.19),ground);
  col=mix(col,vec3(.03,.18,.34),.64*(1.-smoothstep(.056,.128,ring)));
  col+=vec3(.24,1.,.97)*pulse*(1.-smoothstep(.021,.05,ring));
  float slash=1.-smoothstep(.045,.12,abs(h-uHero.z));
  float cut=abs(sin(atan(offset.y,offset.x+.00001)*4.-uTime*3.));
  col+=vec3(.38,.23,.04)*slash*smoothstep(.39,.65,cut);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`

function field(k: Stage, s: Valley) {
  const palette = terrains[s.plan.theme]
  const uni = {
    uIce: { value: new T.Color(palette.field) },
    uShade: { value: new T.Color(palette.frost) },
    uRim: { value: new T.Color(palette.fringe) },
    uCamp: { value: new T.Color(palette.camp) },
    uRadius: { value: 0 },
    uTime: { value: 0 },
    uHero: { value: new T.Vector3() },
    uWater: { value: new T.Color(seasonFor(s.ctx.level).water) },
    uBloom: { value: new T.Color(seasonFor(s.ctx.level).bloom) },
    uDistrict: { value: 0 },
    uNight: { value: s.plan.theme === 3 ? 1 : 0 },
    uFog: { value: new T.Color(seasonFor(s.ctx.level).haze) },
  }
  const mat = new T.ShaderMaterial({ vertexShader: terrainVert, fragmentShader: terrainFrag, uniforms: uni })
  const floor = new T.Mesh(new T.PlaneGeometry(140, 140), mat)
  floor.rotation.x = -pi * 0.5
  floor.position.y = -0.04
  floor.name = 'harvest-thaw'
  k.group.add(floor)
  return (time: number) => {
    uni.uTime.value = s.reduced ? 0 : time
    uni.uDistrict.value = s.lit
      ? clamp(0.217 * Math.min(1, (s.clock - s.lit) * 1.26) + s.progress * 0.793)
      : 0
    uni.uRadius.value = radius(s)
    uni.uHero.value.set(s.pos.x, s.pos.z, s.radius)
  }
}

const instVert = `
varying vec3 at;
#ifdef USE_INSTANCING_COLOR
varying vec3 tint;
varying float key;
#endif
void main(){
  at=position;
  #ifdef USE_INSTANCING_COLOR
  tint=instanceColor;
  key=.79+.41*normal.y+.19*normal.z-.12*normal.x;
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
}`
// A single draw for the entire tower, loose pickups and flying deliveries.
// The UV-free face treatment gives each resource a readable cross-section.
const bundleFrag = `
varying vec3 at;
varying vec3 tint;
varying float key;
void main(){
  vec3 a=abs(at);
  float bevel=smoothstep(.41,.485,min(a.x,max(a.z,a.y)));
  float rim=smoothstep(.36,.48,min(a.y,max(a.z,a.x)));
  vec3 c=tint;
  if(tint.g>tint.r){
    float band=1.-smoothstep(.081,.10,a.x);
    float shadow=step(at.y,-.24);
    c*=1.-.43*shadow;
    c+=vec3(.06,.23,.08)*(rim+.35*bevel);
    float mark=1.-smoothstep(.115,.149,length(vec2((a.x-.27)*1.36,at.z)));
    c=mix(c,vec3(.99,1.,.56),max(band,.6*mark*step(.47,at.y)));
    c*=1.-.39*step(.45,a.x)*(1.-rim);
  }else if(tint.g>.09){
    float trunk=step(.489,a.x);
    float bark=step(.4,fract((at.y+at.z)*1.25));
    c*=.55+.43*bark;
    float wrap=1.-smoothstep(.052,.071,abs(a.x-.28));
    float gold=1.-smoothstep(.009,.023,abs(a.x-.34));
    c=mix(c,vec3(.86,.039,.035),wrap);
    c=mix(c,vec3(1.,.83,.27),gold);
    c=mix(c,vec3(1.,.58,.18)-.18*step(.5,fract(length(vec2(at.z,at.y*.55))*6.6)),trunk);
    c+=vec3(.17,.07,.004)*rim;
  }else{
    vec2 bone=vec2((at.x+.24)*1.5,at.z);
    float fat=max(rim*.45,(1.-smoothstep(.08,.14,length(bone)))*step(.49,at.y));
    c=mix(c,vec3(1.,.83,.51),fat);
    c+=vec3(.09,.028,.04)*bevel;
  }
  c*=1.-.5*step(.39,-at.y);
  gl_FragColor=vec4(c*key,1.);
  #include <colorspace_fragment>
}`

class Batch {
  readonly mesh: T.InstancedMesh
  private readonly tint = new T.Color()
  constructor(
    k: Stage,
    name: string,
    g: T.BufferGeometry,
    m: T.Material,
    private readonly max: number,
    tinted = true,
  ) {
    this.mesh = new T.InstancedMesh(g, m, max)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.name = 'harvest-' + name
    this.mesh.count = 0
    if (tinted) {
      this.mesh.setColorAt(0, this.tint)
      this.mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    }
    k.group.add(this.mesh)
  }
  add(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy = sx,
    sz = sx,
    yaw = 0,
    tilt = 0,
    roll = 0,
    color: number | T.Color = 0xffffff,
  ) {
    const m = this.mesh
    if (m.count >= this.max || sy <= 0.00001 || sx <= 0.00001) return
    stampYXZ(m, x, y, z, sx, sy, sz, tilt, yaw, roll)
    if (m.instanceColor) m.setColorAt(m.count, typeof color === 'number' ? this.tint.set(color) : color)
    m.count++
  }
  end() {
    commitInstances(this.mesh)
  }
}

const shadowFrag = `
varying vec3 at;
void main(){
  float q=dot(at.xy,at.xy);
  gl_FragColor=vec4(.019,.026,.109,.48*(1.-smoothstep(.043,.244,q)));
  #include <colorspace_fragment>
}`

function stall(k: Stage, s: Valley) {
  const shopfront = new T.Group()
  shopfront.name = 'harvest-stall'
  function plank(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0) {
    const part = k.box(w, h, d, color)
    part.position.set(x, y, z)
    part.rotation.x = tilt
    shopfront.add(part)
  }
  for (let i = 0; i < 7; i++) {
    const t = i - 3
    plank(t * 0.37, 0.08, 0, 0.357, 0.15, 1.3, i % 2 ? 0xfb9347 : 0xfca455)
  }
  shopfront.add(counterRoof(seasonFor(s.ctx.level), k.quality === 'low'))
  plank(0, 0.47, 0.36, 2.4, 0.63, 0.34, 0x9a4432)
  plank(0, 0.84, 0.34, 2.59, 0.12, 0.54, 0xffcf65)
  plank(0, 0.38, 0.56, 2.48, 0.105, 0.06, 0xffb245)
  for (const sign of [-1, 1]) {
    plank(sign * 1.13, 1, -0.26, 0.134, 2, 0.134, 0x713343)
    plank(sign * 1.13, 1.37, -0.26, 0.17, 0.14, 0.17, 0xffd83b)
    plank(sign * 1.13, 2.13, -0.26, 0.179, 0.21, 0.179, 0xffcc44)
  }
  k.batch(shopfront)
  shopfront.position.set(1.88, 0.013, 5.56)
  k.group.add(shopfront)
  return shopfront
}

// Apply grading only to scenery, after lighting. The common kit keeps
// its materials, shader cache and scene lights unchanged.
function depthLayer<TMat extends T.Material>(material: TMat, layer: 'islands' | 'forest' | 'play') {
  material.customProgramCacheKey = () => 'harvest-' + layer
  material.onBeforeCompile = (shader) => {
    const distant = layer !== 'play'
    const grading =
      layer === 'forest'
        ? 'mix(vec3(sceneLuma),gl_FragColor.rgb,.50)*.76'
        : 'mix(vec3(sceneLuma),gl_FragColor.rgb,.46)*.70'
    const fog = distant ? '.92*smoothstep(12.,62.,vFogDepth)' : '.28*smoothstep(24.,95.,vFogDepth)'
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `
      #ifdef USE_FOG
        ${distant ? 'float sceneLuma=dot(gl_FragColor.rgb,vec3(.213,.715,.072));gl_FragColor.rgb=' + grading + ';' : ''}
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,${fog});
      #endif
    `,
    )
  }
  return material
}
// Screen-space mask for airborne coin bursts and tower trails. Derive the
// pixel separation in eye-plane metres to support narrow and wide phones.
function flightGold(gold: T.MeshPhongMaterial, eyes: T.Vector3) {
  const m = gold.clone()
  m.transparent = true
  m.depthWrite = false
  m.customProgramCacheKey = () => 'harvest-face-clear'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uEyes = { value: eyes }
    shader.vertexShader =
      'uniform vec3 uEyes; varying vec2 crossing;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      vec4 facePoint=projectionMatrix*viewMatrix*vec4(uEyes,1.);
      crossing=(gl_Position.xy*(facePoint.w/gl_Position.w)-facePoint.xy)/vec2(projectionMatrix[0][0]*1.48,projectionMatrix[1][1]*1.37);
    `,
      )
    shader.fragmentShader =
      'varying vec2 crossing;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
      #ifdef USE_FOG
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.28*smoothstep(24.,95.,vFogDepth));
      #endif
      gl_FragColor.a*=.12+.88*smoothstep(1.,1.81,dot(crossing,crossing));
    `,
      )
  }
  return m
}

function landscape(k: Stage, s: Valley) {
  const rt = new T.Group()
  rt.name = 'harvest-outskirts'
  const palette = terrains[s.plan.theme]
  const low = k.quality === 'low'
  const buildRim = () => {
    const g = new Fabric()
    // One continuous rail on each side, with separate tapered finials.
    for (let side = 0; side < 4; side++) {
      const angle = side * pi * 0.5,
        dx = Math.cos(angle),
        dz = Math.sin(angle)
      const steps = low ? 8 : 12
      const point = (v: number, y: number, d: number): [number, number, number] => [
        dx * d + dz * v,
        y,
        dz * d - dx * v,
      ]
      g.quad(
        point(-12.3, 0.262, 13.043),
        point(12.3, 0.262, 13.043),
        point(12.3, 0.474, 13.043),
        point(-12.3, 0.474, 13.043),
        0x7d2b30,
        0xce4a32,
      )
      g.quad(
        point(-12.3, 0.474, 13.043),
        point(12.3, 0.474, 13.043),
        point(12.3, 0.474, 13.202),
        point(-12.3, 0.474, 13.202),
        0xffb43a,
        0xffe09d,
      )
      g.quad(
        point(-12.3, 0.262, 13.202),
        point(12.3, 0.262, 13.202),
        point(12.3, 0.474, 13.202),
        point(-12.3, 0.474, 13.202),
        0x7d2b30,
        0xce4a32,
      )
      for (let j = 0; j <= steps; j++) {
        const [x, , z] = point(-12.3 + (24.6 * j) / steps, 0, 13.12)
        const h = 0.65 + 0.084 * Math.cos(side * j)
        g.lathe(
          x,
          0,
          z,
          4,
          [
            [0, 0.173, 0.173, 0x713026],
            [h, 0.181, 0.181, 0xa84231],
            [h + 0.17, 0, 0, s.plan.theme === 3 ? palette.field : 0xffcf57],
          ],
          pi * 0.25,
        )
      }
    }
    return g.seal()
  }
  const rim = k.fixture?.('harvest:rim', k.quality + '/' + s.plan.theme, buildRim) ?? buildRim()
  rt.add(new T.Mesh(rim, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })))
  if (!low) rt.add(ridge(s.plan.theme, palette.rock, palette.field, k.quality === 'med'))
  k.batch(rt)
  rt.traverse((o) => {
    if (o instanceof T.Mesh && !o.material.userData?.shared) depthLayer(o.material, 'islands')
  })
  k.group.add(rt)
  return rt
}

// Fur alone takes the chosen color. Whites, bean pads and facial features
// retain their authored colors even when the crew turns golden.
function workers(k: Stage, low: boolean, detail: boolean) {
  const shape = k.cub?.(low ? 'tiny' : detail ? 'near' : 'far', true)
  if (!shape?.getAttribute('fur')) throw Error('Missing painted helper geometry')
  const shader = new T.ShaderMaterial({
    vertexColors: true,
    vertexShader: `
      attribute float fur;
      varying vec3 vFur;
      void main(){
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        float light=.67+.45*max(0.,dot(n,vec3(-.36,.81,.46)));
        vFur=color*mix(vec3(1.),instanceColor,fur)*light;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 vFur;
      void main(){
        gl_FragColor=vec4(vFur,1.);
        #include <colorspace_fragment>
      }`,
  })
  return new Batch(k, 'helpers', shape, shader, 14)
}

function makeSlashGeo() {
  return new T.RingGeometry(0.64, 1.06, 36, 1).rotateX(-pi / 2)
}
function makeSlashMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uSpin: { value: 0 },
      uCount: { value: 4 },
      uCharge: { value: 0 },
      uStrike: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    vertexShader: `varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uSpin, uCount, uCharge, uStrike;
      varying vec2 p;
      void main(){
        float r = length(p);
        float band = smoothstep(0.64, 0.80, r) * (1.0 - smoothstep(0.94, 1.06, r));
        float ang = atan(p.y, p.x) - uSpin;
        float sector = 6.2831853 / max(1.0, uCount);
        float local = mod(-ang, sector) / sector;
        float tail = smoothstep(0.0, 0.06, local) * (1.0 - smoothstep(0.10, 0.56 + 0.14 * uStrike, local));
        float core = smoothstep(0.79, 0.89, r) * (1.0 - smoothstep(0.91, 1.0, r)) * tail;
        vec3 col = mix(vec3(1.0, 0.62, 0.14), vec3(1.0, 0.96, 0.66), core + uCharge * 0.25);
        float a = band * (tail * (0.48 + 0.28 * uStrike) + uCharge * 0.22);
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }`,
  })
}
function makeFlameGeo() {
  const flameSegs = 14,
    flameRings = 4
  const flamePos: number[] = [],
    flameUv: number[] = [],
    flameIdx: number[] = []
  for (let r = 0; r <= flameRings; r++) {
    const v = r / flameRings,
      rad = 0.62 * (1 - v),
      fy = v * 1.85
    for (let j = 0; j <= flameSegs; j++) {
      const u = j / flameSegs,
        a = u * pi * 2
      flamePos.push(Math.cos(a) * rad, fy, Math.sin(a) * rad)
      flameUv.push(u, v)
    }
  }
  const fStride = flameSegs + 1
  for (let r = 0; r < flameRings; r++)
    for (let j = 0; j < flameSegs; j++) {
      const a = r * fStride + j,
        b = a + fStride
      flameIdx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(flamePos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(flameUv, 2))
  g.setIndex(flameIdx)
  return g
}
function makeFlameMat() {
  return new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main(){
        vUv = uv;
        vec3 q = position;
        float h = clamp(q.y / 1.85, 0.0, 1.0);
        q.x += sin(uTime * 11.0 + h * 5.2 + q.z * 3.0) * 0.14 * h * h;
        q.z += cos(uTime * 9.3 + h * 4.7 + q.x * 3.0) * 0.12 * h * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uAlpha;
      varying vec2 vUv;
      void main(){
        float h = vUv.y;
        float tongue = 0.5 + 0.5 * sin(vUv.x * 18.84955 + uTime * 7.5 - h * 6.0);
        float mask = (1.0 - smoothstep(0.15, 0.98, h + tongue * 0.22)) * smoothstep(0.0, 0.16, h);
        vec3 col = mix(vec3(1.0, 0.34, 0.05), vec3(1.0, 0.92, 0.38), (1.0 - h) * 0.78 + tongue * 0.22);
        float a = mask * uAlpha * 0.85;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }`,
  })
}

function makeRatSkin() {
  const uniforms = { uTime: { value: 0 }, uMotion: { value: 1 } }
  const mat = depthLayer(new T.MeshLambertMaterial({ vertexColors: true }), 'play')
  mat.userData.ratUniforms = uniforms
  const prevCompile = mat.onBeforeCompile
  const prevKey = mat.customProgramCacheKey?.() ?? 'play'
  mat.customProgramCacheKey = () => prevKey + ':harvest-rat-v1'
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer)
    if (shader.uniforms) {
      shader.uniforms.uTime = uniforms.uTime
      shader.uniforms.uMotion = uniforms.uMotion
    }
    shader.vertexShader =
      'uniform float uTime,uMotion;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat rP=instanceMatrix[3].x*1.3+instanceMatrix[3].z*1.7;float rFoot=(1.-smoothstep(.05,.32,transformed.y))*uMotion;float rHead=smoothstep(.52,.88,transformed.y)*uMotion;float rCrown=smoothstep(.88,1.15,transformed.y)*uMotion;transformed.z+=rFoot*.095*sign(transformed.x)*sin(uTime*15.+rP);transformed.y+=rHead*.042*sin(uTime*9.+rP);transformed.x+=rCrown*.055*cos(uTime*8.+rP);',
      )
  }
  return mat
}

export function board(s: Valley, k: Stage): Board {
  s.view.stretch = k.stretch
  const lens = setLens(k, s)
  const palette = terrains[s.plan.theme]
  const art = seasonFor(s.ctx.level)
  const low = k.quality === 'low',
    detail = k.quality === 'high'
  const prevFog = k.scene.fog
  const prevBackground = k.scene.background
  k.scene.background = new T.Color(art.sky)
  k.scene.fog = new T.Fog(art.haze, 24, 95)
  const fixture = (
    slot: string,
    build: () => T.BufferGeometry,
    version: string = k.quality + '/' + art.index,
  ) => k.fixture?.('harvest:' + slot, version, build) ?? build()
  const fields = field(k, s)
  const booth = stall(k, s)
  const rim = landscape(k, s)
  const carp = mooredCarp(k, s)
  const sharedMat = depthLayer(new T.MeshLambertMaterial({ vertexColors: true }), 'play')
  const leaves = depthLayer(new T.MeshLambertMaterial({ vertexColors: true }), 'forest')
  const gold = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: 0xffda56,
    shininess: 46,
    emissive: 0x261100,
  })
  const all: Batch[] = []
  const model = (id: string, max: number, mat: T.Material = sharedMat, lod = low) => {
    const b = new Batch(k, id, k.geometry(id, lod), mat, max)
    all.push(b)
    return b
  }
  const trees = new Batch(
    k,
    'prop_tree_snow',
    fixture('fir', () => fir(k.geometry('prop_tree_snow', true), true, s.plan.theme, low)),
    leaves,
    104,
  )
  all.push(trees)
  depthLayer(gold, 'play')
  const pineClose = detail
    ? new Batch(
        k,
        'pine-close',
        fixture('fir-detail', () => fir(k.geometry('prop_tree_snow', true), false, s.plan.theme)),
        leaves,
        20,
      )
    : null
  if (pineClose) all.push(pineClose)
  const axes = model('prop_axe_golden', 14, gold, true)
  const citizens = workers(k, low, detail)
  const lamps = new Batch(
    k,
    'festival-lanterns',
    fixture('lamp', () => lampMesh(low)),
    new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x430f02 }),
    12,
  )
  all.push(citizens, lamps)
  const ratMat = low ? sharedMat : (k.lease?.('harvest:rat-skin', makeRatSkin) ?? makeRatSkin())
  const ratUniforms = low
    ? undefined
    : (ratMat.userData.ratUniforms as { uTime: { value: number }; uMotion: { value: number } })
  const rats = model('enemy_rat_minion_rigged', 70, ratMat, true)
  // Mount the enamel eyes in the king's local coordinates. This keeps
  // squash, recoil, recoil flash and the brow in one instanced draw.
  const crownShape = fixture(
    'king',
    () => {
      const king = new Fabric()
      king.copy(k.geometry('enemy_rat_minion_rigged', false), 0xffffff)
      for (const sign of [-1, 1]) {
        for (const bright of [false, true]) {
          const shape = new T.BoxGeometry(
            bright ? 0.11 : 0.146,
            bright ? 0.031 : 0.065,
            bright ? 0.052 : 0.084,
          )
          shape
            .rotateZ(sign * 0.24)
            .rotateX(-0.45)
            .translate(sign * 0.084, bright ? 0.748 : 0.721, bright ? 1.292 : 1.267)
          king.copy(shape, 0xffffff, (_, c) =>
            bright ? c.setRGB(0.125, 1.32, 0.015) : c.setRGB(0.003, 0.009, 0.041),
          )
          shape.dispose()
        }
      }
      // The crown shares the king's animation and draw. Compensate for his
      // scarlet instance tint while retaining the original gold vertex shading.
      const crownRotation = new T.Euler(-0.14, 0, 0.17, 'YXZ')
      const socket = new T.Vector3()
      king.copy(k.geometry('prop_crown_imperial', !detail), 0xffcb42, (p, c) => {
        socket.fromArray(p).multiplyScalar(0.32).applyEuler(crownRotation)
        p[0] = socket.x
        p[1] = socket.y + 0.84
        p[2] = (socket.z + 0.634) / 0.83
        c.setRGB(c.r * 0.264, c.g * 3.22, c.b * 2.46)
      })
      return king.seal()
    },
    k.quality,
  )
  const royalty = new Batch(k, 'rat-king', crownShape, ratMat, 1)
  all.push(royalty)
  const hearth = model('prop_bonfire_furnace', 1, sharedMat, !detail)
  const bases = new Batch(
    k,
    'watchtowers',
    fixture('tower', () => watchtower(k.geometry('prop_turret_double', !detail), art, low)),
    sharedMat,
    2,
  )
  all.push(bases)
  const homes = new Batch(
    k,
    'market-houses',
    fixture('pavilion', () => pavilion(k.geometry('prop_cottage_house', !detail), art, low)),
    sharedMat,
    8,
  )
  all.push(homes)
  const eyes = new T.Vector3()
  const coins = model('prop_coin_star', 40, flightGold(gold, eyes), true)
  const cases = new Batch(
    k,
    'supplies',
    new T.BoxGeometry(1, 1, 1),
    new T.ShaderMaterial({ vertexShader: instVert, fragmentShader: bundleFrag }),
    284,
  )
  const contact = new Batch(
    k,
    'shadows',
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      vertexShader: instVert,
      fragmentShader: shadowFrag,
      transparent: true,
      depthWrite: false,
    }),
    248,
    false,
  )
  contact.mesh.renderOrder = 1
  all.push(cases, contact)
  const sun = low ? null : new T.PointLight(0xff7310, 0, 7, 1.73)
  if (sun) {
    sun.position.set(0, 2.5, 0.3)
    k.group.add(sun)
  }
  const dog = detail && k.skinning !== false ? k.model('char_shiba_inu_rigged', 1.15) : null
  const leash = new T.Group()
  let petAction = ''
  if (dog) {
    leash.add(dog)
    k.group.add(leash)
    dog.visible = false
  }
  const hero = k.cat()
  const carrier = new T.Group()
  carrier.name = 'harvest-emperor'
  carrier.add(hero.root)
  k.group.add(carrier)
  // Depth-tested 3D whirl slash ring & furnace flame on med/high tiers.
  const slashMat = low ? undefined : (k.lease?.('harvest:whirl-3d', makeSlashMat) ?? makeSlashMat())
  const slashUniforms = slashMat?.uniforms
  const slashMesh = slashMat
    ? new T.Mesh(k.fixture?.('harvest:whirl-3d:h', '1', makeSlashGeo) ?? makeSlashGeo(), slashMat)
    : undefined
  if (slashMesh) {
    slashMesh.name = 'harvest:whirl-3d'
    slashMesh.renderOrder = 3
    k.group.add(slashMesh)
  }
  const flameMat = low ? undefined : (k.lease?.('harvest:furnace-flame-3d', makeFlameMat) ?? makeFlameMat())
  const flameUniforms = flameMat?.uniforms
  const flameMesh = flameMat
    ? new T.Mesh(k.fixture?.('harvest:furnace-flame-3d:h', '1', makeFlameGeo) ?? makeFlameGeo(), flameMat)
    : undefined
  if (flameMesh) {
    flameMesh.name = 'harvest:furnace-flame-3d'
    flameMesh.position.set(0, 0.85, 0)
    flameMesh.renderOrder = 3
    flameMesh.visible = false
    k.group.add(flameMesh)
  }
  const pt = visual()
  const temp = { x: 0, y: 0 }
  const colors = grantColor.map((c) => new T.Color(c))
  const tint = new T.Color()
  const white = new T.Color(1.08, 1.13, 1.15)
  const towerColor =
    s.plan.turret === 'ice'
      ? new T.Color(0.56, 2.5, 3.55)
      : s.plan.turret === 'chain'
        ? new T.Color(2.31, 0.61, 3.55)
        : s.plan.turret === 'mint'
          ? new T.Color(0.46, 2.64, 1.14)
          : white
  const ratTint = [new T.Color(4, 0.66, 0.89), new T.Color(5.6, 0.77, 0.57), new T.Color(2.8, 0.62, 1.71)]
  const houseTint = [0xfffffc, 0xffe393, 0xb2ffff, 0xffac96]
  const cashierColors = [0xff951e, 0xffde94, 0xe16d38, 0xa4d4f7]
  const staffColor = new T.Color(0xff8d17)
  const seniorColor = new T.Color(0xffcd26)
  const moneyGold = new T.Color(1.89, 1.65, 0.74)
  const heatTint = new T.Color(1.76, 0.76, 0.25)
  const pineTint = art.night ? new T.Color(1.28, 1.34, 1.45) : new T.Color(1.18, 1.04, 1.13)
  const forest = s.plan.forest
  const beam = new T.Color(2.66, 1.1, 0.29)
  let face: Face | undefined
  function visible(x: number, z: number, h = 0, r = 100) {
    const p = s.project(x, z, h, temp)
    return p.x >= -r && p.x <= 720 + r && p.y >= -r && p.y <= 1280 + r
  }
  function shade(x: number, z: number, width: number, depth = width * 0.85) {
    contact.add(x, 0.003, z, width, depth, 1, 0, -pi / 2)
  }
  function resource(x: number, y: number, z: number, kind: number, scale = 1, yaw = 0, tilt = 0) {
    const width = kind === 2 ? 1.12 : kind === 1 ? 1.12 : 1.17
    cases.add(
      x,
      y,
      z,
      width * scale,
      0.196 * scale,
      (kind === 2 ? 0.63 : 0.68) * scale,
      yaw,
      0,
      tilt,
      colors[kind],
    )
  }
  function woodland(time: number) {
    for (let i = 0; i < forest.length; i++) {
      const g = forest[i]
      if (!visible(g.x, g.z, 1.42, 128)) continue
      const age = s.clock - s.strikes[i]
      if (s.trees[i] > 0.46 && age > 0.202) continue
      const hit = age >= 0 && age < 0.204
      const fall = hit && s.trees[i] > 0.46
      const up = s.trees[i] <= 0.46 ? popScale(0.46 - s.trees[i]) : 1
      const dz = g.z - s.pos.z
      const crowd = dz > -0.47 && dz < 3.14 ? clamp((Math.abs(g.x - s.pos.x) - 0.22) * 0.77) : 1
      const scale = g.size * (g.meat ? 2.69 : 2.41) * up * (0.18 + 0.82 * crowd)
      // Spec: 25ms target stall, then squash (1.25, 0.78); white flash ≤64ms.
      const stall = hit && age < 0.025
      const recoil = hit && !stall ? Math.sin(Math.min(1, (age - 0.025) / 0.12) * Math.PI) : 0
      const bend = fall ? clamp(age * 6) ** 2 * 1.29 : recoil * 0.22
      const lean = (!low && !s.reduced ? 0.034 * Math.sin(i * 2 + time * 1.8) : 0) + bend
      const height = scale * (1 - recoil * 0.22) * (fall ? 1 - clamp((age - 0.118) * 12) : 1)
      if (height < 0.002) continue
      tint.copy(pineTint)
      if (g.meat) tint.setRGB(1.44, 1.03, 1.26)
      if (age < 0.064) tint.setRGB(4, 4, 4)
      const w = scale * (1 + 0.25 * recoil) * 0.92
      const batch = pineClose && dist2(g, s.pos) < 20 && pineClose.mesh.count < 20 ? pineClose : trees
      batch.add(g.x, 0.027, g.z, w, height, w, i * 7.35, lean, 0.025 * Math.sin(i), tint)
      shade(g.x + 0.17, g.z - 0.13, scale * 0.95, scale * 0.72)
      if (g.meat) resource(g.x, scale * 0.64, g.z + 0.26, 1, 0.47, i * 0.32, 0.18)
    }
  }
  function construction(time: number) {
    const age = s.clock - s.lit
    booth.visible = s.lit > 0
    if (!s.lit) return
    const birth = buildSquash(age)
    const kick = birth.sx
    const bounce = 0.045 * saleBounce(s)
    booth.scale.set(kick + bounce, birth.sy + bounce, kick + bounce)
    booth.position.y = birth.y
    const size = (s.expand ? 1.94 : 1.67) * kick
    hearth.add(0, birth.y, 0, size * 0.82, size * birth.sy * (1 + 0.038 * Math.sin(time * 9)), size * 0.82, 0, 0, 0, heatTint)
    if (sun) sun.intensity = 4.85 + 0.62 * Math.sin(time * 11) + 0.45 * Math.cos(time * 18)
    shade(0, 0, 3.74, 3.17)
    shade(0, 5.23, 3.73, 2.3)
    for (let i = 0; i < 4; i++) {
      const entry = i * 0.07
      if (age <= entry) continue
      const beat = 0.094 * Math.abs(Math.sin(time * 7 + i))
      const payment = saleBounce(s)
      const q = popScale(age - entry)
      const t = i === 0 ? 0 : i - 1 + payment
      const ax = i === 0 ? 1.67 : 3.22 + t * 0.75
      const az = i === 0 ? 5.07 : 5.12 + Math.sin(t * 1.1) * 0.46
      const ah = q * (i === 0 ? 1.2 : 0.88)
      citizens.add(
        ax,
        i === 0 ? 0.18 : beat,
        az,
        ah,
        ah * (1 + beat),
        ah,
        i === 0 ? 0.08 : -pi * 0.32,
        -0.35,
        beat * 0.6,
        cashierColors[i],
      )
      if (i !== 0) shade(ax, az, ah * 1.4)
    }
    const full = Math.min(11, Math.floor(s.delivered / (s.plan.price * 7)))
    for (let i = 0; i <= full; i++) {
      const col = i % 3
      resource(
        1.77 + (col - 1) * 0.68,
        0.992 + Math.floor(i / 3) * 0.164,
        4.94,
        i % 2,
        0.67,
        0.06 * Math.cos(i + time),
      )
    }
    for (let i = 0; i < 3; i++) {
      const cash =
        1 + Math.min(6, Math.floor(s.delivered / (s.plan.price * 12))) + Math.round(saleBounce(s) * 3)
      for (let j = 0; j < cash; j++)
        resource(s.cashBox.x - 1.14 + i * 0.47, 0.19 + j * 0.14, s.cashBox.z + 0.69, 2, 0.64, -0.4 + i * 0.39)
    }
    coins.add(
      1.77,
      1.24 + 0.13 * Math.cos(time * 4),
      5.88,
      0.62,
      0.62,
      0.62,
      0.4 * Math.sin(time * 2),
      -0.53,
      0,
      moneyGold,
    )
    const pads = s.plan.pads
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i]
      if (s.builtAt[i] < 0) continue
      const t = s.clock - s.builtAt[i]
      const birth = buildSquash(t)
      const b = birth.sx
      if (p.kind === 'tower') {
        const target = s.towerTarget(p.upgrade - 1)
        const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : pi
        const kickBack = Math.max(0, s.cooldowns[p.upgrade - 1] - 0.18) * 1.87
        bases.add(p.x, birth.y, p.z, 2 * b, 2.1 * birth.sy * (1 - kickBack), 2 * b, yaw, 0, 0, towerColor)
        shade(p.x, p.z, 2.36 * b)
      } else if (p.kind === 'helper' || p.kind === 'bag' || p.kind === 'expand') {
        const h = (p.kind === 'expand' ? 1.93 : 1.66) * b
        homes.add(p.x, 0.015 + birth.y, p.z, h, h * birth.sy, h, 0.26 * Math.sign(p.x), 0, 0, houseTint[i % 4])
        shade(p.x, p.z, h * 1.55)
      }
    }
    for (let i = 0; i < s.staff; i++) {
      const w = s.helpers[i]
      const way = w.load ? Math.atan2(-w.x, shop.z - w.z) : i % 2 ? pi * 0.65 : -pi * 0.65
      const hop = w.pause > 0 ? 0 : 0.14 * Math.abs(Math.sin(time * 14 + i))
      citizens.add(
        w.x,
        hop,
        w.z,
        1.12,
        1.12 + hop,
        1.12,
        way,
        -0.28,
        0.06 * Math.sin(time * 14 + i),
        s.helperPower ? seniorColor : staffColor,
      )
      if (w.load)
        for (let j = 0; j < w.load; j++)
          resource(w.x + 0.24, hop + 0.99 + j * 0.137, w.z - 0.34, 0, 0.63, way)
      shade(w.x, w.z, 1.4)
    }
    if (s.end === 'won') {
      for (let i = 0; i < 5; i++) {
        const a = ((i + 0.43) * tau) / 5
        const h = popScale(s.ending - i * 0.071) * 2.33
        homes.add(Math.cos(a) * 5.8, 0.01, Math.sin(a) * 5.8, h, h, h, 1.5 * pi - a, 0, 0, houseTint[i % 4])
      }
    }
  }
  function festival(time: number) {
    if (!s.lit) return
    const t = s.reduced ? 0 : time
    const count = Math.min(8, s.finished + 1)
    const flash = clamp(1 - (s.clock + s.ending - s.builtAt[s.lastPad]) / 0.74)
    // At the end of a district the lamps drift free over the canal.
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + 1.07 + 0.046 * Math.sin(t * 0.89 + i)
      const x = Math.cos(a) * 5.37,
        z = Math.sin(a) * 5.37
      const near = (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2
      const age = s.clock - s.lit
      const glow = Math.min(1, age * 2.67) * clamp((near - 3.1) * 0.34)
      const h =
        0.73 +
        0.15 * Math.sin(t * 2.13 + i * 3.62) +
        (s.end === 'won' ? s.ending * (2.1 + i * 0.31) : 0) +
        (s.reduced ? 0 : 0.33 * flash)
      const size = glow * (0.64 + 0.15 * (i % 2) + 0.232 * (s.reduced ? 0 : flash))
      if (size < 0.05 || !visible(x, z, h, 74)) continue
      lamps.add(
        x,
        h,
        z,
        size,
        size,
        size,
        a,
        0.072 * Math.cos(t + i),
        0.065 * Math.sin(t - i),
        i % 3 === 1 ? 0xffc67e : 0xfffffa,
      )
    }
  }
  function escort(time: number) {
    if (!dog) return
    leash.visible = dog.visible = !!s.lit && s.staff > 0
    if (!dog.visible) return
    // Stay just off the worker's left shoulder. During the final raid
    // the dog patrols the hearth until the King falls.
    const w = s.helpers[0]
    const rush = !!s.boss && !s.end
    const run = rush || (w.pause <= 0 && !s.end)
    const a = time * 1.68
    let x = w.x - 0.46,
      z = w.z + 0.85
    if (rush) {
      x = Math.sin(a) * 2.22
      z = Math.cos(a) * 2.22
    }
    if (s.end) {
      x = s.pos.x - 1.54
      z = s.pos.z + 0.24
    }
    leash.position.set(x, 0.043, z)
    leash.rotation.y = s.end
      ? 0.18
      : rush
        ? pi * 0.5 + a
        : w.load
          ? Math.atan2(-x, shop.z - z)
          : Math.atan2(-5.8 - x, 3.6 - z)
    const action = run ? 'Gallop' : 'Idle'
    if (action !== petAction) {
      k.action(dog, action, 0.1, true)
      petAction = action
    }
    shade(x, z, 1.57, 1.16)
  }
  function swarm(time: number) {
    if (ratUniforms) {
      ratUniforms.uTime.value = s.reduced ? 0 : time
      ratUniforms.uMotion.value = s.reduced ? 0 : 1
    }
    for (const r of s.rats) {
      if (!visible(r.x, r.z, 1, r.boss ? 290 : 110)) continue
      const t = s.clock - r.hit
      const dead = r.death >= 0
      const collapse = dead ? clamp((s.clock + s.ending - r.death) * 2.8) : 0
      const hit = t >= 0 && t < 0.148 ? Math.sin(t * 21) : 0
      const clear = r.boss && s.pos.z < r.z && Math.abs(r.x - s.pos.x) < 2.22
      const h = (r.boss ? (clear ? 2.74 : 3.29) : 1.12 + r.variant * 0.093) * (1 - collapse)
      if (h < 0.035) continue
      const hop = 0.14 * Math.abs(Math.sin(time * 9 + r.phase))
      const y = hop + Math.sin(collapse * pi) * 1.36 + (r.boss ? Math.sin(s.jump * pi) * 2.54 : 0)
      const wide = h * (1 + 0.23 * hit),
        high = h * (1 - 0.26 * hit)
      const yaw = Math.atan2(-r.x, -r.z)
      tint.copy(ratTint[r.variant % 3])
      if (r.boss) tint.setRGB(8, 0.54, 0.31)
      if (t < (r.boss ? 0.033 : 0.065) && !s.reduced)
        tint.setRGB(9.4, r.boss ? 1.83 : 9.4, r.boss ? 1.86 : 9.4)
      const batch = r.boss ? royalty : rats
      const x = Math.sin(yaw),
        z = Math.cos(yaw)
      batch.add(
        r.x - x * wide * 0.42,
        y,
        r.z - z * wide * 0.42,
        wide,
        high,
        wide * 0.83,
        yaw,
        collapse * 2.72,
        0.1 * Math.cos(time * 9 + r.phase),
        tint,
      )
      shade(r.x, r.z, h * 1.42, h * 1.13)
    }
  }
  function lead(time: number, rig: CatRig) {
    const speed = running(s)
    const t = s.end === 'won' ? s.ending : 0
    // Let Mochi's internal 12.8 rad/s stride handle running bounce so there is
    // no conflicting outer 13 rad/s sine beat; keep real jump/win lift & swell.
    const hop = s.lift + Math.abs(Math.sin(t * pi * 2)) * Math.max(0, 1.12 - t * 0.4)
    const w = 1 + (s.reduced ? 0 : s.swell.x)
    const size = (low ? 2.72 : 2.79) + (s.axePower ? 0.18 : 0) + Math.min(0.42, t * 0.62)
    const heading = Math.sin(s.heading) * 0.92
    const roll = -0.052 * s.velocity.x * (s.reduced ? 0.34 : 1)
    const pitch = -0.49 + 0.023 * s.velocity.z
    carrier.position.set(s.pos.x, hop, s.pos.z)
    carrier.scale.set((size * w) / 3.2, size / (w * 3.2), size / 3.2)
    carrier.rotation.set(pitch, t > 0 ? 0 : heading, roll, 'ZXY')
    if (slashMesh && slashUniforms) {
      const striking = s.plan.forest.some((_, i) => s.clock - s.strikes[i] < 0.06)
      slashMesh.visible = s.axeCount > 0 && !s.end
      if (slashMesh.visible) {
        slashMesh.position.set(s.pos.x, 0.84 + s.lift * 0.61, s.pos.z)
        const rScale = Math.max(0.5, s.radius * (striking ? 1.12 : 1))
        slashMesh.scale.set(rScale, 1, rScale)
        slashUniforms.uSpin.value = s.spin
        slashUniforms.uCount.value = s.axeCount
        slashUniforms.uCharge.value = s.axePower > 0 || s.axeCount === 12 ? 1 : 0
        slashUniforms.uStrike.value = striking ? 1 : 0
      }
    }
    if (flameMesh && flameUniforms) {
      flameMesh.visible = s.lit > 0
      if (flameMesh.visible) {
        const litAge = Math.min(1, (s.clock - s.lit) * 5)
        const sc = s.expand ? 1.24 : 1.0
        flameMesh.scale.set(sc, sc, sc)
        flameUniforms.uTime.value = s.reduced ? 0 : time
        flameUniforms.uAlpha.value = litAge
      }
    }
    const exp: Face =
      s.end === 'won'
        ? 'shades_jackpot'
        : s.end === 'lost'
          ? 'wronged_tears'
          : s.boss
            ? 'berserk_redeye'
            : s.hp < 36
              ? 'panic_roll'
              : s.axePower > 0
                ? 'shades_jackpot'
                : 'smirk_scheming'
    if (exp !== face) {
      face = exp
      rig.face(exp)
    }
    rig.pose(
      time,
      s.end === 'won'
        ? 'jump'
        : s.end === 'lost'
          ? 'worried'
          : speed > 0.12
            ? 'run'
            : s.clock - s.lastCash < 0.9
              ? 'happy'
              : 'idle',
      speed || 0.9,
    )
    shade(s.pos.x + 0.06, s.pos.z + 0.12, 2.35 - hop * 0.12, 2.14 - hop * 0.12)
    for (let i = 0; i < s.axeCount; i++) {
      axe(s, i, time, pt)
      // Rotate the handle radially so the golden edge leads the swing.
      axes.add(
        pt.x,
        pt.y,
        pt.z,
        pt.scale * 2.06,
        pt.scale * 1.31,
        pt.scale * 1.6,
        pt.yaw,
        pt.tilt + pi * 0.21,
        -0.25,
        beam,
      )
    }
    for (let i = 0; i < s.stackCount; i++) {
      stack(s, i, time, pt)
      resource(pt.x, pt.y, pt.z, pt.kind, pt.scale, pt.yaw, pt.tilt)
    }
  }
  function particles(time: number) {
    for (const item of s.supplies) {
      if ((item.age < 0.173 && !s.reduced) || !visible(item.x, item.z)) continue
      const bounce =
        0.22 * Math.max(0, 1 - (item.age - 0.2) * 3.5) * Math.abs(Math.sin((item.age - 0.21) * 18))
      resource(item.x, 0.19 + bounce + 0.04 * Math.sin(item.age * 6), item.z, item.kind, 0.69, item.x * 4)
    }
    for (const f of s.sparks) {
      if (f.age >= f.life) continue
      projectile(s, f, pt)
      if (f.path === 'puff' || f.path === 'shot') {
        coins.add(pt.x, pt.y, pt.z, pt.scale, pt.scale, pt.scale, time * 9 + pt.x, -0.26, pt.tilt, moneyGold)
      } else resource(pt.x, pt.y, pt.z, f.kind, pt.scale, pt.yaw, pt.tilt)
    }
  }
  const guard = { x: 0, y: 0, rx: 0, ry: 0, laneX: 360, laneY: 156, halfW: 0, halfH: 36 }
  return {
    guard,
    sync(time) {
      lens()
      s.project(s.pos.x, s.pos.z - 0.25, s.lift + 1.82, guard)
      guard.rx = (91 * s.zoom.x) / k.stretch
      guard.ry = 87 * s.zoom.x
      guard.halfW = s.boss ? 132 : 0
      fields(time)
      eyes.set(s.pos.x, s.lift + 1.82, s.pos.z - 0.25)
      carp(time)
      for (const b of all) b.mesh.count = 0
      rim.visible = !low || Math.abs(s.pos.x) > 4 || Math.abs(s.pos.z) > 3.2
      woodland(time)
      construction(time)
      festival(time)
      if (dog) escort(time)
      if (s.rats.length) swarm(time)
      lead(time, hero)
      if (s.supplies.length || s.sparks.some((f) => f.age < f.life)) particles(time)
      for (const b of all) b.end()
    },
    hud(c, time) {
      drawHud(c, s, time, false)
    },
    dispose() {
      k.scene.fog = prevFog
      k.scene.background = prevBackground
      s.view.stretch = 1
    },
  }
}
