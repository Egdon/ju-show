import * as T from 'three'
import type { Board, CatRig, Face, Stage } from '../../core/types'
import {
  axe,
  grantColor,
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
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  vGround=world.xz;
  gl_Position=projectionMatrix*viewMatrix*world;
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
  col+=vec3(.51,.18,.034)*(1.-smoothstep(.24,2.65,d))*on;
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
varying vec3 tint;
varying float key;
void main(){
  at=position;
  tint=instanceColor;
  key=.79+.41*normal.y+.19*normal.z-.12*normal.x;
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
  private readonly obj = new T.Object3D()
  private readonly tint = new T.Color()
  constructor(
    k: Stage,
    name: string,
    g: T.BufferGeometry,
    m: T.Material,
    private readonly max: number,
  ) {
    this.mesh = new T.InstancedMesh(g, m, max)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.name = 'harvest-' + name
    this.mesh.count = 0
    this.mesh.setColorAt(0, this.tint)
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
    const obj = this.obj
    obj.position.set(x, y, z)
    obj.rotation.set(tilt, yaw, roll, 'YXZ')
    obj.scale.set(sx, sy, sz)
    obj.updateMatrix()
    m.setMatrixAt(m.count, obj.matrix)
    m.setColorAt(m.count, typeof color === 'number' ? this.tint.set(color) : color)
    m.count++
  }
  end() {
    const mesh = this.mesh
    mesh.visible = mesh.count > 0
    if (!mesh.visible) return
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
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

function landscape(k: Stage, s: Valley) {
  const rt = new T.Group()
  rt.name = 'harvest-outskirts'
  const palette = terrains[s.plan.theme]
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle: number,
  ) {
    const piece = k.box(w, h, d, color)
    piece.position.set(x, y, z)
    piece.rotation.y = angle
    rt.add(piece)
  }
  // Lacquered rail and gilded finials mark the island boundary.
  for (let n = 0; n < 4; n++) {
    const a = n * pi * 0.5
    const x = Math.cos(a),
      z = Math.sin(a)
    const step = k.quality === 'low' ? 4 : 6
    const gap = 12.3 / step
    for (let j = -step; j <= step; j++) {
      const cx = 13.12 * x + gap * j * z,
        cz = 13.12 * z - gap * j * x
      const height = 0.66 + 0.11 * Math.cos(j * n)
      part(cx, height * 0.5, cz, 0.265, height, 0.265, 0x803843, a)
      part(cx, height + 0.085, cz, 0.31, 0.16, 0.31, s.plan.theme === 3 ? palette.field : 0xffc148, a)
      if (j < step) part(cx + gap * 0.5 * z, 0.37, cz - gap * 0.5 * x, 0.17, 0.19, gap, 0xbb4331, a)
      if (k.quality !== 'low' && j < step)
        part(cx + gap * 0.5 * z, 0.5, cz - gap * 0.5 * x, 0.19, 0.057, gap, 0xffc15a, a)
    }
  }
  if (k.quality !== 'low') rt.add(ridge(s.plan.theme, palette.rock, palette.field))
  k.batch(rt)
  k.group.add(rt)
  return rt
}

// Fur alone takes the chosen color. Whites, bean pads and facial features
// retain their authored colors even when the crew turns golden.
function workers(k: Stage, low: boolean, detail: boolean, mat: T.Material) {
  const shape = k.cub?.(low ? 'far' : detail ? 'near' : 'far', true)
  if (!shape?.getAttribute('fur')) {
    return new Batch(k, 'helpers', k.geometry('char_kenney_cat', !detail), mat, 14)
  }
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
  k.scene.fog = new T.Fog(art.haze, 27, 47)
  const fields = field(k, s)
  const booth = stall(k, s)
  const rim = landscape(k, s)
  const carp = mooredCarp(k, s)
  const sharedMat = new T.MeshLambertMaterial({ vertexColors: true })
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
    fir(k.geometry('prop_tree_snow', true), true, s.plan.theme),
    sharedMat,
    104,
  )
  all.push(trees)
  const pineClose = detail
    ? new Batch(k, 'pine-close', fir(k.geometry('prop_tree_snow', false), false, s.plan.theme), sharedMat, 20)
    : null
  if (pineClose) all.push(pineClose)
  const axes = model('prop_axe_golden', 14, gold, !detail)
  const citizens = workers(k, low, detail, sharedMat)
  const lamps = new Batch(
    k,
    'festival-lanterns',
    lampMesh(),
    new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x430f02 }),
    12,
  )
  all.push(citizens, lamps)
  const rats = model('enemy_rat_minion_rigged', 70, sharedMat, true)
  const royalty = model('enemy_rat_minion_rigged', 1, sharedMat, false)
  const hearth = model('prop_bonfire_furnace', 1)
  const bases = new Batch(
    k,
    'watchtowers',
    watchtower(k.geometry('prop_turret_double', low), art, low),
    sharedMat,
    2,
  )
  all.push(bases)
  const homes = new Batch(
    k,
    'market-houses',
    pavilion(k.geometry('prop_cottage_house', low), art, low),
    sharedMat,
    8,
  )
  all.push(homes)
  const crowns = model('prop_crown_imperial', 6, gold)
  const coins = model('prop_coin_star', 40, gold, !detail)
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
  )
  contact.mesh.renderOrder = 1
  all.push(cases, contact)
  const sun = low ? null : new T.PointLight(0xff7310, 0, 7, 1.73)
  if (sun) {
    sun.position.set(0, 2.5, 0.3)
    k.group.add(sun)
  }
  // Raised lacquer brows follow the actual rat's local head coordinates.
  // Keeping them in world space lets towers and trees occlude them correctly.
  const mask = new T.Group()
  for (const sign of [-1, 1]) {
    const black = k.box(0.146, 0.065, 0.084, 0x270e27)
    black.position.set(sign * 0.084, 0.721, 1.267)
    black.rotation.set(-0.45, 0, sign * 0.24)
    const amber = k.box(0.11, 0.031, 0.052, 0xffdd13)
    amber.position.set(sign * 0.085, 0.748, 1.292)
    amber.rotation.copy(black.rotation)
    mask.add(black, amber)
  }
  k.batch(mask)
  k.group.add(mask)
  const dog = detail ? k.model('char_shiba_inu_rigged', 1.15) : null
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
      const recoil = hit ? Math.sin(age * 15) : 0
      const bend = fall ? clamp(age * 6) ** 2 * 1.29 : recoil * 0.27
      const lean = (!low && !s.reduced ? 0.034 * Math.sin(i * 2 + time * 1.8) : 0) + bend
      const height = scale * (1 - recoil * 0.27) * (fall ? 1 - clamp((age - 0.118) * 12) : 1)
      if (height < 0.002) continue
      tint.copy(pineTint)
      if (g.meat) tint.setRGB(1.44, 1.03, 1.26)
      if (age < 0.064) tint.setRGB(4, 4, 4)
      const w = scale * (1 + 0.14 * recoil) * 0.92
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
    const kick = popScale(age)
    booth.scale.setScalar(kick + 0.045 * saleBounce(s))
    const size = (s.expand ? 1.94 : 1.67) * kick
    hearth.add(0, 0, 0, size * 0.82, size * (1 + 0.038 * Math.sin(time * 9)), size * 0.82, 0, 0, 0, heatTint)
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
      const b = popScale(t)
      if (p.kind === 'tower') {
        const target = s.towerTarget(p.upgrade - 1)
        const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : pi
        const kickBack = Math.max(0, s.cooldowns[p.upgrade - 1] - 0.18) * 1.87
        bases.add(p.x, 0, p.z, 2 * b, 2.1 * b * (1 - kickBack), 2 * b, yaw, 0, 0, towerColor)
        shade(p.x, p.z, 2.36 * b)
      } else if (p.kind === 'helper' || p.kind === 'bag' || p.kind === 'expand') {
        const h = (p.kind === 'expand' ? 1.93 : 1.66) * b
        homes.add(p.x, 0.015, p.z, h, h, h, 0.26 * Math.sign(p.x), 0, 0, houseTint[i % 4])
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
    mask.visible = false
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
      if (r.boss) {
        mask.visible = !dead
        mask.position.set(r.x - x * wide * 0.42, y, r.z - z * wide * 0.42)
        mask.scale.set(wide, high, wide * 0.83)
        mask.rotation.set(0, yaw, 0.1 * Math.cos(time * 9 + r.phase), 'YXZ')
        crowns.add(
          r.x + x * wide * 0.214,
          y + 0.84 * high,
          r.z + z * wide * 0.214,
          h * 0.32,
          h * 0.32,
          h * 0.32,
          yaw,
          -0.14,
          0.17,
          moneyGold,
        )
      }
    }
  }
  function lead(time: number, rig: CatRig) {
    const speed = running(s)
    const t = s.end === 'won' ? s.ending : 0
    const hop =
      s.lift +
      0.083 * Math.abs(Math.sin(time * 13)) * speed +
      Math.abs(Math.sin(t * pi * 2)) * Math.max(0, 1.12 - t * 0.4)
    const w = 1 + 0.054 * Math.cos(time * 26) * speed + (s.reduced ? 0 : s.swell.x)
    const size = (low ? 2.72 : 2.79) + (s.axePower ? 0.18 : 0) + Math.min(0.42, t * 0.62)
    const heading = Math.sin(s.heading) * 0.92
    const roll = (-0.052 * s.velocity.x + 0.07 * speed * Math.cos(time * 13)) * (s.reduced ? 0.34 : 1)
    const pitch = -0.49 + 0.023 * s.velocity.z
    carrier.position.set(s.pos.x, hop, s.pos.z)
    carrier.scale.set((size * w) / 3.2, size / (w * 3.2), size / 3.2)
    carrier.rotation.set(pitch, t > 0 ? 0 : heading, roll, 'ZXY')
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
  return {
    sync(time) {
      lens()
      fields(time)
      carp(time)
      for (const b of all) b.mesh.count = 0
      rim.visible = !low || Math.abs(s.pos.x) > 4 || Math.abs(s.pos.z) > 3.2
      woodland(time)
      construction(time)
      festival(time)
      escort(time)
      swarm(time)
      lead(time, hero)
      particles(time)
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
