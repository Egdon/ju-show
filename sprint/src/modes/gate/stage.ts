import { fireKoi } from './koi'
import { warLion, paradeLion } from './lion'
import { strength, crest, duel, digits } from './signals'
import { station, helmetCount, victoryTurn } from './formation'
import { barrage, crystal, hitTint, coinFinish } from './optics'
import { coreLane } from './level'
import {
  gateReflections,
  wetGlaze,
  foregroundFog,
  VisibilityMask,
  acrylic,
  contacts,
  coronas,
  skyway,
} from './light'
import { bevel, coats, minion } from './forge'
import { guardian, palace, parade } from './parade'
import * as T from 'three'
import type { Stampede } from './index'
import type { Stage, Board, Canvas, Point } from '../../core/types'
import { clamp, laneAt, worldZ, type Target } from './level'
import { Spring } from '../../core/spring'
import { rng } from '../../core/config'
import { kitten } from '../../world/kittens'
import { darioFollowerMaterial, miniCrown } from '../../world/dario'
import { crownSeat } from '../../world/dario-form'
import { market } from '../../world/market'
import { commitInstances, stampYXZ } from '../../world/instances'
import { ink, image, text, rect, line, disc, star, arrow, viralText, hanCount } from '../../paint'

const { PI, sin, cos, sqrt, abs, min, max } = Math
const flashWhite = new T.Color(3, 3, 3)
const glow = ['#ffbf27', '#41fdff', '#ff9317', '#ff34d7']
const lane = 2.19
const smooth = (n: number) => {
  const t = clamp(n, 0, 1)
  return t * t * (3 - 2 * t)
}
const heroAt = (g: Stampede) => g.x * lane
class Instances {
  readonly mesh: T.InstancedMesh
  readonly tint = new T.Color()
  constructor(
    k: Stage,
    name: string,
    geo: T.BufferGeometry,
    paint: T.Material,
    readonly limit: number,
  ) {
    const mesh = (this.mesh = new T.InstancedMesh(geo, paint, limit))
    mesh.name = name
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0, this.tint)
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    k.group.add(mesh)
  }
  put(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    c: number | T.Color = 0xffffff,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    const m = this.mesh
    if (m.count >= this.limit) return
    stampYXZ(m, x, y, z, sx, sy, sz, rx, ry, rz)
    m.setColorAt(m.count++, typeof c === 'number' ? this.tint.setHex(c) : c)
  }
  commit() {
    commitInstances(this.mesh)
  }
}
function bridge(k: Stage, g: Stampede) {
  const small = k.quality === 'low'
  const view = market(k, 'gate', g.ctx.level)
  const s = view.art
  k.scene.background = new T.Color(s.sky)
  k.scene.fog = new T.Fog(s.haze, 24, 95)
  const reflections = Array.from({ length: 6 }, () => new T.Vector4())
  const enamel = [0x285976, 0x28746f, 0x515778, 0x1c4278][s.index]
  const pearl = [0x7898ad, 0x74a5aa, 0x887f96, 0x718ebd][s.index]
  const mat = new T.ShaderMaterial({
    uniforms: {
      sources: { value: reflections },
      pilotX: { value: 0 },
      shift: { value: 0 },
      rush: { value: 0 },
      p: { value: 0 },
      ice: { value: new T.Color(enamel).convertLinearToSRGB() },
      pearl: { value: new T.Color(pearl).convertLinearToSRGB() },
      mist: { value: new T.Color(s.haze).convertLinearToSRGB() },
    },
    vertexShader: `varying vec2 point;void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      wetGlaze +
      `varying vec2 point;uniform float shift,rush,p;uniform vec3 ice,pearl,mist;
    float ribbon(float x,float m,float r){return 1.-smoothstep(r,r+.021,abs(x-m));}
    float circle(vec2 uv,float r){return 1.-smoothstep(r,r+.016,length(uv));}
    float pad(vec2 p){
       vec2 u=vec2(abs(p.x),p.y);
       float center=circle((u-vec2(.088,-.074))*vec2(.78,1.),.163);
       float outside=circle(u-vec2(.296,.075),.088);
       float top=circle(u-vec2(.116,.253),.104);
       return max(max(center,top),outside);
    }
    void main(){
       float x=abs(point.x),z=point.y+shift;
       float meters=point.y+63.;float horizon=smoothstep(12.,62.,meters);
       vec3 tile=mix(ice,pearl,.82-.16*x*.29);
       float brightness=dot(tile,vec3(.2126,.7152,.0722));
       vec3 glaze=mix(brightness*vec3(.78,.96,1.08),tile,.55)*.74*(1.-.28*smoothstep(1.38,3.39,x));
       float grain=sin(z*8.+.25*sin(x*27.))*.005;
       float slab=abs(fract(z*.615)-.5);
       vec3 c=glaze*(.94+grain+.068*(1.-x*.24)+.015*step(.5,fract(z*.3075)));
       c*=.895+.105*smoothstep(.0,.013,slab);
       c+=.072*ribbon(slab,.018,.004);
       float trail=sin(.17*z+1.6)*.18;
       float stamp=pad(vec2(point.x-trail,mod(z,4.9)-2.45));
       c=mix(c,ice,stamp*.25);
       float divider=ribbon(x,1.102,.018)*(.62+.36*step(.64,fract(.77*z)));
       c=mix(c,ice*.78,divider*.67);
       float mark=step(.82,fract((z+x*.52)*.45))*(1.-smoothstep(.66,.91,x));
       c+=mark*.079;
       float trim=smoothstep(2.804,3.365,x);
       c=mix(c,ice*.72,trim*.87);
       float weave=ribbon(abs(fract(z*1.24)-.5)+1.06*(x-3.17),.097,.043);
       c=mix(c,vec3(.99,.792,.214),clamp(ribbon(x,3.11,.024)+ribbon(x,3.301,.047)+weave*trim,0.,1.));
       c=mix(c,vec3(.996,.58,.124),.051*p+(.197+.64*ribbon(x,2.65,.16)*mark)*rush);
       c=wet(c,vec2(point.x,z),meters,rush);
       gl_FragColor=vec4(mix(c,mist*.74,horizon*.92),1.);
    }`,
  })
  const deck = new T.Mesh(new T.PlaneGeometry(6.82, 138), mat)
  deck.name = 'Celadon · gate reflections'
  deck.rotation.x = -PI / 2
  deck.position.z = -63
  k.group.add(deck)
  const rail = new Instances(
    k,
    'gate:lacquer',
    new T.BoxGeometry(),
    new T.MeshPhongMaterial({ shininess: 44, specular: 0x554221 }),
    197,
  )
  for (const d of [-1, 1]) {
    rail.put(3.417 * d, -0.245, -25, 0.181, 0.673, 68, s.roof)
    rail.put(3.41 * d, 0.134, -25, 0.17, 0.152, 68, 0xf34126)
    rail.put(3.41 * d, 0.216, -25, 0.161, 0.057, 68, 0xffbc29)
    for (let j = 0; j < (small ? 20 : 27); j++) {
      const z = 7.11 - j * 1.95
      rail.put(3.431 * d, 0.21, z, 0.204, 0.461, 0.192, 0xac1732)
      rail.put(3.433 * d, 0.456, z, 0.231, 0.106, 0.232, 0xffd74d)
      if (!small) rail.put(3.43 * d, 0.573, z, 0.119, 0.145, 0.119, 0xffe478, PI / 4)
    }
  }
  rail.commit()
  return (distance: number, burst: boolean) => {
    gateReflections(g, reflections)
    mat.uniforms.pilotX.value = g.x * lane
    mat.uniforms.shift.value = distance
    mat.uniforms.p.value = g.progress
    mat.uniforms.rush.value = burst ? 1 : 0
    rail.mesh.position.z = distance % 3.9
    view.update(g.clock, g.progress, g.ctx.reduce, distance)
  }
}
function hostile(geo: T.BufferGeometry) {
  const g = geo.clone(),
    s = g.getAttribute('color'),
    col = new T.Color()
  for (let i = 0; i < s.count; i++) {
    const value = s.getX(i) * 0.26 + s.getY(i) * 0.55 + s.getZ(i) * 0.19
    col.setHex(value < 0.019 ? 0x180c27 : value > 0.7 ? 0xffefd8 : value > 0.25 ? 0xff594b : 0xf60022)
    s.setXYZ(i, col.r, col.g, col.b)
  }
  return g
}
function bar(c: Canvas, x: number, y: number, w: number, h: number, p: number, paint: string) {
  rect(c, x - w / 2, y - h / 2, w, h, h * 0.4, '#340e28', '#fff6df', 2.4)
  const s = clamp(p, 0, 1) * (w - 6)
  if (s > 1) {
    rect(c, x - w / 2 + 3, y - h / 2 + 3, s, h - 6, h * 0.29, paint)
    rect(c, x - w / 2 + 4, y - h / 2 + 4, max(1, s - 2), h * 0.24, h * 0.12, '#ffffff84')
  }
}
function panelGate(
  c: Canvas,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  bad: boolean,
  flash: number,
  gold: boolean,
) {
  const bright = flash > 0.65
  const edge = gold ? '#ffad13' : bad ? '#f9123e' : '#009df6'
  const inside = gold ? '#ffff75' : bad ? '#ff7154' : '#40f9ff'
  const dark = gold ? '#a44309' : bad ? '#92003c' : '#1227ad'
  c.save()
  c.translate(x, y)
  const grad = c.createLinearGradient(0, -h, 0, 0)
  grad.addColorStop(0, inside + 'cc')
  grad.addColorStop(0.37, edge + 'e8')
  grad.addColorStop(1, dark + 'c4')
  rect(c, -w / 2, -h, w, h, w * 0.048, bright ? '#fff' : grad, dark, 3.8)
  rect(c, -w / 2 + 3, -h + 3, w - 6, h - 6, w * 0.036, '#ffffff05', inside, 3)
  line(c, -w * 0.4, -h + 5, w * 0.4, -h + 5, '#ffffffde', 3)
  if (gold) {
    for (let i = 1; i < 3; i++)
      line(c, -w * 0.485, (-h * i) / 3, w * 0.485, (-h * i) / 3, '#b75b14a3', h * 0.028)
    for (let i = -2; i <= 2; i++) {
      line(c, (w * i) / 5, -h * 0.64, (w * i) / 5, -h * 0.348, '#af4202b2', h * 0.013)
      if (i < 2)
        for (const j of [0, 2])
          line(
            c,
            (w * (i + 0.5)) / 5,
            (-h * j) / 3 - 4,
            (w * (i + 0.5)) / 5,
            (-h * (j + 1)) / 3 + 4,
            '#af4202b2',
            h * 0.014,
          )
    }
  }
  for (const s of [-1, 1]) {
    rect(c, s * w * 0.492 - w * 0.025, -h - 2, w * 0.05, h + 6, 4, inside, edge, 2.2)
    line(c, s * w * 0.492, -h * 0.94, s * w * 0.492, -h * 0.18, '#fff', max(1, w * 0.013))
  }
  const size = h * (gold ? 0.72 : 0.69) * (1 + 0.18 * flash)
  const gy = -h * 0.49
  if (gold || bad || /^[+×]/.test(label))
    text(c, label, 0, gy + size * 0.05, size, dark, dark, size * 0.086, w * 0.875)
  text(c, label, 0, gy, size, bright ? dark : '#fffde8', bright ? '#fff' : dark, size * 0.052, w * 0.875)
  c.restore()
}
function bracket(c: Canvas, x: number, y: number, t: number, color: string) {
  for (const s of [-1, 1]) {
    const left = x + s * (34 + sin(t * 11) * 4)
    for (const v of [-1, 1]) {
      line(c, left, y + v * 20, left, y + v * 33, color, 4)
      line(c, left, y + v * 33, left - s * 14, y + v * 33, color, 4)
    }
  }
}

function makeSquadSkin() {
  const uniforms = { uClock: { value: 0 }, uMotion: { value: 1 } }
  const mat = new T.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x1e1911 })
  mat.userData.squadUniforms = uniforms
  mat.customProgramCacheKey = () => 'gate-squad-kitten-v1'
  mat.onBeforeCompile = (shader) => {
    if (shader.uniforms) {
      shader.uniforms.uClock = uniforms.uClock
      shader.uniforms.uMotion = uniforms.uMotion
    }
    shader.vertexShader =
      'attribute float bodyPart;uniform float uClock,uMotion;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat kP=instanceMatrix[3].x*2.1+instanceMatrix[3].z*1.7,kE=smoothstep(.82,.97,transformed.y)*uMotion,kF=(1.-smoothstep(.03,.24,transformed.y))*uMotion;transformed.x+=transformed.x*.095*kE*sin(kP+uClock*11.5);transformed.y+=.022*kE*sin(kP+uClock*11.5);transformed.z+=kF*.085*sign(transformed.x)*sin(uClock*15.+kP);if(bodyPart>5.5){float kT=smoothstep(.14,.39,transformed.x)*uMotion;transformed.z+=kT*.13*sin(kP+uClock*10.5);transformed.y+=kT*.045*cos(kP+uClock*10.5);}else if(bodyPart>3.5){float kS=sin(kP+uClock*15.)*sign(transformed.x)*uMotion;transformed.y+=kS*.042;transformed.z+=kS*.085;}',
      )
  }
  foregroundFog(mat)
  return mat
}

function makeEnemySkin() {
  const uniforms = { uClock: { value: 0 }, uMotion: { value: 1 } }
  const mat = new T.MeshPhongMaterial({ vertexColors: true, shininess: 43, specular: 0x392c30 })
  mat.userData.enemyUniforms = uniforms
  mat.customProgramCacheKey = () => 'gate-enemy-skin-v1'
  mat.onBeforeCompile = (shader) => {
    if (shader.uniforms) {
      shader.uniforms.uClock = uniforms.uClock
      shader.uniforms.uMotion = uniforms.uMotion
    }
    shader.vertexShader =
      'uniform float uClock,uMotion;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat eP=instanceMatrix[3].x*1.9+instanceMatrix[3].z*1.3;float eLeg=(1.-smoothstep(.08,.36,transformed.y))*uMotion;float eTop=smoothstep(.58,.92,transformed.y)*uMotion;float eStr=sin(uClock*14.+eP);transformed.z+=eLeg*.11*sign(transformed.x)*eStr;transformed.y+=abs(eStr)*.035*eLeg;transformed.x+=eTop*.055*sin(uClock*7.+eP);transformed.z+=eTop*.048*cos(uClock*14.+eP);',
      )
  }
  foregroundFog(mat)
  hitTint(mat)
  return mat
}

export function mount(g: Stampede, k: Stage): Board {
  const vinyl = (k.theme ?? g.ctx.theme ?? 'vinyl') === 'vinyl'
  const low = k.quality === 'low',
    hi = k.quality === 'high',
    random = rng(31)
  const maxCats = 23,
    maxRats = vinyl ? (low ? 37 : hi ? 98 : 68) : low ? 33 : hi ? 105 : 69
  const city = vinyl ? skyway(k, g) : bridge(k, g)
  const cam = k.camera
  cam.near = 0.1
  cam.far = 154
  // The bridge and its scene contents share the same horizontal extent.
  for (const obj of k.group.children) obj.scale.x *= k.stretch
  const field = new T.Group()
  field.scale.x = k.stretch
  k.group.add(field)
  const fast = new Spring(),
    turn = new Spring(),
    zoom = new Spring()
  let steered = false
  const skin = new T.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x1e1911 })
  const lit = new T.MeshBasicMaterial({ toneMapped: false })
  const vision = new VisibilityMask()
  vision.apply(lit)
  foregroundFog(skin)
  const minis = k.darioFollower?.(low)
  const miniStride = new T.Color()
  const squadSkin = minis
    ? (k.lease?.('gate:dario', darioFollowerMaterial) ?? darioFollowerMaterial())
    : low ? skin : (k.lease?.('gate:squad-kitten', makeSquadSkin) ?? makeSquadSkin())
  const squadUniforms = low || minis
    ? undefined
    : (squadSkin.userData.squadUniforms as {
        uClock: { value: number }
        uMotion: { value: number }
      })
  const troops = new Instances(
    k,
    'gate:gold squad',
    minis ?? k.cub?.(low ? 'tiny' : 'far') ?? kitten(low ? 'tiny' : 'far'),
    squadSkin,
    maxCats,
  )
  const vanguard = hi && !minis
    ? new Instances(k, 'gate:front kittens', k.cub?.('near') ?? kitten('near'), squadSkin, 9)
    : undefined
  const red = low
    ? (() => {
        const r = new T.MeshPhongMaterial({ vertexColors: true, shininess: 43, specular: 0x392c30 })
        foregroundFog(r)
        hitTint(r)
        return r
      })()
    : (k.lease?.('gate:enemy-skin', makeEnemySkin) ?? makeEnemySkin())
  const enemyUniforms = low
    ? undefined
    : (red.userData.enemyUniforms as { uClock: { value: number }; uMotion: { value: number } })
  const glass = new Instances(
    k,
    'gate:cut crystal',
    new T.OctahedronGeometry(1, 0).scale(0.86, 1, 0.24),
    crystal(vision),
    48,
  )
  const helmets = new Instances(
    k,
    'gate:gold guard',
    minis ? miniCrown() : new T.SphereGeometry(1, low ? 6 : 10, low ? 3 : 4, 0, 2 * PI, 0, PI * 0.535),
    new T.MeshPhongMaterial({ emissive: 0x74350b, shininess: 82, specular: 0xffbd43 }),
    23,
  )
  const rays = barrage(field, vision)
  const slots = new Float32Array(3 * 23)
  const unit = (breed: Target['breed']) => {
    const forge = () => minion(breed)
    const geo =
      !vinyl && breed === 'rat'
        ? hostile(k.geometry('enemy_rat_minion_rigged', true))
        : (k.fixture?.('gate:unit:' + breed, '1', forge) ?? forge())
    return new Instances(k, 'gate:' + breed, geo, red, maxRats + 6)
  }
  const ranks = { rat: unit('rat'), shield: unit('shield'), puff: unit('puff'), dash: unit('dash') }
  const shade = contacts(k, field, maxCats + maxRats + 16)
  const metal = new Instances(
    k,
    'gate:forged',
    k.fixture?.('gate:bevel', '1', bevel) ?? bevel(),
    k.pbr?.('metal', 0xffffff, { roughness: 0.28, metalness: 0.42 }) ??
      new T.MeshPhongMaterial({ shininess: 62, specular: 0x987958 }),
    186,
  )
  const panes = new Instances(k, 'gate:acrylic', new T.PlaneGeometry(), acrylic(), 12)
  panes.mesh.renderOrder = -1
  const rings = new Instances(k, 'gate:shockwaves', new T.PlaneGeometry(2, 2), coronas(vision), 54)
  const slab = new Instances(k, 'gate:speed bars', new T.BoxGeometry(), lit, 340)
  const blast = new Instances(k, 'gate:particles', new T.OctahedronGeometry(0.75, 0), lit, 210)
  const coins = new Instances(
    k,
    'gate:jackpot',
    k.geometry('prop_coin_star', true).clone().translate(0, -0.5, 0),
    coinFinish(vision),
    low ? 24 : hi ? 64 : 42,
  )
  const box = new Instances(
    k,
    'gate:chest',
    k.geometry('prop_chest_gold', true),
    new T.MeshPhongMaterial({ vertexColors: true, emissive: 0x3b1a00, shininess: 70 }),
    3,
  )
  const rig = k.hero?.(!vinyl)
  const actor = rig ?? k.cat(),
    hero = actor.root
  hero.rotation.y = PI
  const heroPivot: T.Object3D = k.stretch !== 1 ? new T.Group() : hero
  if (heroPivot !== hero) {
    heroPivot.scale.x = 1 / k.stretch
    heroPivot.add(hero)
  }
  field.add(heroPivot)
  const paw = new T.Vector3()
  const toField = new T.Matrix4()
  const tips = [new T.Vector3(), new T.Vector3()]
  let armed = false,
    seenLoss = g.lastLoss,
    seenTier = g.tier,
    road = 0,
    lastClock = g.clock
  const flashes: T.MeshPhongMaterial[][] = [[], []]
  const ember: T.Color[][] = [[], []]
  let lionUniforms: { uClock: { value: number }; uRoar: { value: number } } | undefined
  const bosses = ['enemy_mecha_elite_rigged', 'enemy_demon_boss_rigged'].map((id) => {
    const mech = vinyl && id.includes('demon')
    const compact = low || !id.includes('demon') || mech || k.skinning === false
    const m = compact ? new T.Group() : k.model(id)
    if (mech) lionUniforms = warLion(k, m)
    else if (compact) m.add(new T.Mesh(k.geometry(id, true), skin))
    if (!mech && id.includes('demon')) {
      paradeLion(k, m)
      const headdress = new T.Mesh(k.geometry('prop_crown_imperial', low), k.mat(0xfed523, 'gold'))
      headdress.position.set(0.045, 0.885, 0.036)
      headdress.scale.setScalar(0.322)
      headdress.rotation.z = -0.087
      m.add(headdress)
      m.traverse((o) => {
        if (o instanceof T.Mesh && o.name !== 'gate:lion' && o !== headdress && 'color' in o.material) {
          if (o.material === skin) {
            o.material = skin.clone()
            o.geometry = hostile(o.geometry)
          } else {
            const key = o.material.name
            const color =
              key === 'Eye'
                ? 0xfff267
                : key === 'Dark'
                  ? 0x391232
                  : key === 'Main2'
                    ? 0xdd0d42
                    : key === 'Main'
                      ? 0xff9616
                      : 0xd3cad6
            o.material.color.setHex(color)
            o.material.emissive?.setHex(key === 'Eye' ? 0xff5612 : key === 'Dark' ? 0x1e0018 : 0x230010)
            o.material.shininess = 61
            foregroundFog(o.material)
          }
        }
      })
    }
    const index = id.includes('demon') ? 1 : 0
    m.traverse((o) => {
      if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshPhongMaterial)) return
      if (o.material === skin) {
        o.material = skin.clone()
        foregroundFog(o.material)
      }
      flashes[index].push(o.material)
      ember[index].push(o.material.emissive.clone())
    })
    m.visible = false
    field.add(m)
    return m
  })
  const pools = [
    troops,
    ...Object.values(ranks),
    metal,
    panes,
    rings,
    slab,
    blast,
    coins,
    box,
    glass,
    helmets,
  ]
  // The koi volley has its own polished finish, with the same protected corridor.
  let barrageFish: Instances | undefined
  function rain(age: number) {
    if (age < 0 || age > 1.08 || g.warning || g.ctx.reduce) return
    if (!barrageFish) {
      const make = () => fireKoi(vinyl)
      const template = k.fixture?.(vinyl ? 'gate:torpedo' : 'gate:festival-koi', '1', make) ?? make()
      const paint = vinyl
        ? new T.MeshPhongMaterial({
            vertexColors: true,
            specular: 0xffdc82,
            shininess: 66,
            emissive: 0x2a1000,
          })
        : new T.MeshPhongMaterial({ vertexColors: true, emissive: 0x6a3100, shininess: 63 })
      vision.apply(paint)
      barrageFish = new Instances(k, 'gate:festival-koi', template, paint, 7)
      field.add(barrageFish.mesh)
      pools.push(barrageFish)
    }
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1
      const t = (age - i * 0.051) / 0.436
      if (t <= 0) continue
      const u = t * t
      const finish = i < 2 && g.phase === 'boss' ? worldZ(g.track.boss, g.time) + 0.9 : -3 - ((i * 3.3) % 6)
      if (t >= 1) {
        const wave = (t - 1) * 1.44
        if (wave < 1) {
          const radius = 0.39 + wave * 1.46
          const at = side * (i < 2 ? coreLane * lane : 0.64 + ((i * 0.82) % 2.3))
          rings.put(at, 0.058, finish, radius, radius, 1, wave < 0.41 ? 0xfffbd1 : 0xff8c13, 0, 0, -PI / 2)
        }
        continue
      }
      const z = finish + (1 - u) * 1.7
      const x = side * ((i < 2 ? coreLane * lane : 0.64 + ((i * 0.82) % 2.3)) + (1 - u) * 0.96)
      const y = (i < 2 && g.phase === 'boss' ? 1.9 : 0.45) + 4.95 * (1 - u)
      const size = (i < 2 ? 1.36 : 1.04) * Math.min(1, (1 - t) * 8, t * 9)
      barrageFish.put(x, y, z, size, size, size, 0xffffff, side * 0.16, -side * 0.23, -0.17)
      if (vinyl) {
        for (let j = 1; j <= (low ? 3 : 5); j++) {
          const s = size * (0.25 + 0.047 * j)
          rings.put(
            x + side * (j * 0.098 + 0.096),
            y + size * (0.61 + 0.27 * j),
            z + 0.14 * j,
            s,
            s,
            2,
            j < 2 ? 0xffe589 : 0xe8fcff,
            0,
            0,
            -0.44,
          )
        }
      }
      for (let j = 0; j < 2; j++)
        blast.put(
          x + side * (0.19 + j * 0.15),
          y + size * (0.84 + j * 0.39),
          z + 0.1,
          0.103,
          size * 0.68,
          0.091,
          j ? (vinyl ? 0xffffff : 0x2bf4ff) : 0xffef46,
          0,
          -side * 0.23,
        )
    }
  }
  if (vanguard) pools.push(vanguard)
  for (const { mesh } of pools) field.add(mesh)
  const particles = Array.from({ length: 217 }, () => [random(), random(), random(), random(), random()])
  const follow = new Float32Array(3).fill(heroAt(g))
  const counts = new Float32Array(maxCats + 1).fill(-9)
  const v = new T.Vector3()
  const kittenPose = new T.Matrix4()
  const sockets = [new T.Vector3(), new T.Vector3()]
  function proj(x: number, y: number, z: number): Point {
    return k.project(v.set(x * k.stretch, y, z))
  }
  let previous = min(maxCats, max(0, g.cats - 1)),
    behind = 0,
    drift = 0
  const soloX = new Spring()
  const muzzle = new T.Vector3()
  const draw: Target[] = []
  let rate = g.ctx.reduce ? 0.32 : 1
  const seen = [-9, -9, -9, -9]
  const marks = new Float64Array(4)
  const cues = ['jump', 'fire', 'evolve', 'core'] as const
  function crowd(dt: number) {
    const clock = g.clock,
      center = heroAt(g),
      count = min(maxCats, max(0, g.cats - 1))
    if (squadUniforms) {
      squadUniforms.uClock.value = clock
      squadUniforms.uMotion.value = g.started && !g.ctx.reduce ? 1 : 0
    }
    if (enemyUniforms) {
      enemyUniforms.uClock.value = clock
      enemyUniforms.uMotion.value = g.started && !g.ctx.reduce ? 1 : 0
    }
    const gain = Math.exp(-max(0, clock - g.lastUp) * 6)
    if (count > previous)
      for (let i = previous; i < count; i++) counts[i] = clock + ((i - previous) % 5) * 0.014
    previous = count
    const offsetX = soloX.step(center, dt, 'camFollow')
    const size = clamp(0.63 - 0.033 * sqrt(count), 0.468, 0.625)
    for (let row = 0; row < 3; row++) {
      const target = row ? follow[row - 1] : center
      follow[row] += (target - follow[row]) * (1 - Math.exp((-dt * 37) / (1 + 0.28 * row)))
    }
    const hats = helmetCount(g.rank)
    for (let i = 0; i < count; i++) {
      const row = i < 6 ? 0 : i < 14 ? 1 : 2
      const trail = follow[row],
        slot = station(i, count, trail)
      const random = particles[i],
        tick = clock * 13.4 - 0.57 * row + 0.42 * (slot.x - trail) + 0.64 * random[0]
      const age = Math.max(0, clock - counts[i]),
        spring = Math.exp(-age * 6.3) * sin(age * 25)
      const x = slot.x + 0.039 * sin(tick * 0.55)
      const z = slot.z + 0.049 * sin(tick * 0.29) + 0.09 * spring
      const cycle = sin(tick)
      const bound = cycle * cycle
      const y = 0.016 + rate * (bound * (minis ? 0.043 : 0.136) + 0.47 * sin(PI * smooth(age / 0.35)))
      const s = size * (0.942 + 0.133 * random[1]) * max(0.09, smooth(age / 0.152))
      const squeeze = 1 + rate * (spring * 0.52 + 0.082 * (bound - 0.55))
      if (age < 0.31 && !g.ctx.reduce) {
        const r = 0.13 + age * 0.89
        rings.put(x, 0.036, z, r, r, 1, age < 0.18 ? 0xffefab : 0x9a9675, 0, 0, -PI / 2)
      }
      const lean = 0.081 * cycle,
        pitch = 0.12 + 0.087 * cycle,
        yaw = PI + clamp((trail - center) * 0.28, -0.45, 0.45) + 0.068 * cos(tick * 0.5)
      const layer = vanguard && i < 9 ? vanguard : troops
      layer.put(
        x,
        y,
        z,
        s / (sqrt(squeeze) * k.stretch),
        s * squeeze,
        s * 0.92,
        minis ? miniStride.setRGB(g.started ? rate * cycle : 0, 0, 0) : i % 9 === 0 ? 0xffdb8e : 0xffffff,
        yaw,
        lean,
        pitch,
      )
      if (i < hats) {
        // Mount each upgrade on its owner's head through every stride.
        layer.mesh.getMatrixAt(layer.mesh.count - 1, kittenPose)
        if (minis) v.set(0, crownSeat.y, crownSeat.z).applyMatrix4(kittenPose)
        else v.set(0, 0.71, 0.047).applyMatrix4(kittenPose)
        helmets.put(
          v.x,
          v.y,
          v.z,
          (s * (minis ? 0.15 : 0.392)) / sqrt(squeeze),
          s * (minis ? 0.125 : 0.265) * squeeze,
          s * (minis ? 0.14 : 0.345),
          g.rank >= 12 ? 0xffc219 : 0xff9a09,
          yaw,
          lean,
          pitch,
        )
      }
      slots[i * 3] = x
      slots[i * 3 + 1] = y
      slots[i * 3 + 2] = z
      shade.put(x, 0.02, z, size * 0.97, size * 0.78, 0.86 - 0.53 * y)
    }
    marks[0] = g.lastUp
    marks[1] = g.lastFire
    marks[2] = g.lastTier
    marks[3] = g.lastCore
    for (let i = 0; i < 4; i++)
      if (marks[i] > seen[i]) {
        seen[i] = marks[i]
        // The squad's rank ups share the tier mark. Only a new weapon spins
        // the captain, the rest stay on the road in mid stride.
        const cue = rig && i === 2 && g.tier === seenTier ? 'core' : cues[i]
        if (clock - marks[i] < 0.1) actor.impulse?.(cue, rate * (i === 1 ? 0.7 : 1))
      }
    seenTier = g.tier
    const reveal = victoryTurn(g)
    const running = 1 - reveal
    const stride = g.started ? sin(clock * 12.8) : 0
    const steerVel = clamp(g.steer.v / 9, -1.52, 1.52) * running * rate
    const recoil = rate * max(0, 1 - (clock - g.lastFire) / 0.072) * (g.tier === 3 ? 1.38 : 0.78)
    const evolve = rate * max(0, 1 - (clock - g.lastTier) / 0.34)
    actor.face(
      reveal > 0
        ? 'shades_jackpot'
        : clock - g.lastLoss < 0.47
          ? 'panic_roll'
          : g.tier === 3
            ? 'berserk_redeye'
            : 'smirk_scheming',
    )
    const sizeUp = 1.84 - min(1, count * 0.052) * 0.23 + 0.22 * evolve + 0.35 * reveal
    // The skinned cat is slimmer than the plush one, so it stands a little
    // taller to keep the same weight on screen.
    const bulk = (sizeUp * (1 + gain * 0.061 * rate) * (rig ? 1.1 : 1)) / 3.15
    const armedNow = vinyl && g.started && (g.phase === 'road' || g.phase === 'boss')
    armed = false
    let lift = 0
    if (rig) {
      hero.scale.setScalar(bulk)
      heroPivot.position.x = center
      hero.position.y = 0.018
      hero.position.z = 0
      hero.rotation.set(minis ? 0 : 0.46 * reveal, PI - steerVel * 0.1, 0, 'YXZ')
      if (g.lastLoss > seenLoss && clock - g.lastLoss < 0.1) rig.hit()
      seenLoss = g.lastLoss
      rig.drive(clamp(steerVel / 0.9, -1, 1), road, g.ctx.reduce)
      rig.pose(clock, !g.started ? 'idle' : reveal > 0 ? 'happy' : road > 0.5 ? 'run' : 'idle')
      if (!low) {
        const fl = rig.anchor('foot_L', paw).y,
          fr = rig.anchor('foot_R', paw).y
        lift = clamp((min(fl, fr) - 0.14 * bulk) * 1.4, 0, 0.35)
      }
    } else {
      actor.pose(clock, !g.started ? 'idle' : reveal > 0 ? 'happy' : 'run', 0.98)
      hero.rotation.set(
        running * (0.151 + 0.036 * stride - 0.092 * recoil) - 0.46 * reveal,
        PI * running - steerVel * 0.22,
        -steerVel * 0.146 + running * stride * 0.025,
        'YXZ',
      )
      lift = 0.046 * stride ** 2 * running + 0.32 * sin(PI * reveal)
      heroPivot.position.x = center
      hero.position.y = 0.018 + rate * lift
      hero.position.z = 0.077 * recoil
      hero.scale.setScalar(bulk)
    }
    shade.put(center, 0.02, hero.position.z, 1.08 - lift * 0.28, 0.86 - lift * 0.22, 0.94 - lift * 0.65)
    if (armedNow && rig) {
      // Both barrels ride in the paws, so they follow every stride and recoil.
      field.updateWorldMatrix(true, false)
      toField.copy(field.matrixWorld).invert()
      const tier = g.tier
      const paint = [0xffbe21, 0x46e8ff, 0xff9a19, 0xec3ab4][tier]
      const w = tier === 3 ? 0.29 : tier === 2 ? 0.22 : 0.17
      // They point where the captain faces, also through a spin.
      const yaw = rig.heading() - PI,
        ax = -sin(yaw),
        az = -cos(yaw)
      for (const s of [-1, 1]) {
        // Screen left is the cat's left paw, seen from behind. The barrel sits
        // on the outer side of the paw, clear of the head.
        rig.anchor(s < 0 ? 'hand_L' : 'hand_R', paw).applyMatrix4(toField)
        const out = s * (0.03 + w * 0.3)
        const x = paw.x - out * az + ax * 0.17,
          y = paw.y - 0.02,
          z = paw.z + out * ax + az * 0.17
        metal.put(x, y, z, w, w, 0.66, 0x31435c, yaw)
        metal.put(x + ax * 0.22, y, z + az * 0.22, w * 1.14, w * 1.14, 0.17, paint, yaw)
        tips[s < 0 ? 0 : 1].set(x + ax * 0.42, y, z + az * 0.42)
      }
      armed = true
    } else if (armedNow) {
      const tier = g.tier
      const paint = [0xffbe21, 0x46e8ff, 0xff9a19, 0xec3ab4][tier]
      for (const s of [-1, 1]) {
        const w = tier === 3 ? 0.31 : tier === 2 ? 0.236 : 0.167
        const x = center + 0.507 * s + steerVel * 0.11
        const y = 0.742 + lift + 0.026 * s * stride
        const z = -0.24 + recoil * 0.094
        metal.put(x, y, z, w, w, 0.81, 0x31435c, -steerVel * 0.18)
        metal.put(x, y, z - 0.25, w * 1.14, w * 1.14, 0.19, paint, -steerVel * 0.18)
        tips[s < 0 ? 0 : 1].set(x, y, z - 0.42)
      }
      armed = true
    }
    if (g.shield > 0 || gain > 0.04 || g.rapid > 0)
      for (let j = 0; j < (low ? 8 : 18); j++) {
        const angle = j * 2.4 + clock * 5
        blast.put(
          offsetX + 0.83 * sin(angle),
          0.32 + cos(angle * 3) * 0.28,
          0.12 + 0.82 * cos(angle),
          0.067,
          0.21,
          0.065,
          0xfff35a,
          angle,
        )
      }
  }
  function xmix(a: number, b: number, t: number) {
    return a + (b - a) * t
  }
  function vault(x: number, z: number) {
    // The collision plane is the *face* of the door. Three interlocking
    // courses, hinge pins and a raised central lock expose the depth as
    // the camera looks down over the lintel.
    metal.put(x, 1.047, z - 0.38, 6.26, 2.09, 0.76, 0xae5512)
    for (let row = 0; row < 3; row++)
      for (let col = -2; col <= 2; col++) {
        metal.put(
          x + col * 1.198,
          0.367 + 0.668 * row,
          z - 0.176,
          1.188,
          0.658,
          0.61,
          (row + col) % 2 ? 0xffbf21 : 0xffa917,
        )
      }
    metal.put(x, 1.06, z + 0.16, 3.23, 1.61, 0.24, 0xffdf59)
    metal.put(x, 1.06, z + 0.294, 3.04, 1.425, 0.18, 0xcd6308)
    for (const s of [-1, 1]) {
      metal.put(x + s * 2.951, 1.04, z + 0.04, 0.349, 2.147, 0.63, 0xffda3a)
      for (const y of [0.398, 1.695])
        slab.put(x + s * 2.953, y, z + 0.383, 0.151, 0.146, 0.061, 0xfff5bc, 0, PI / 4)
    }
    slab.put(x, 2.093, z - 0.18, 5.74, 0.045, 0.086, 0xfff7ad)
    shade.put(x, 0.02, z, 3.56, 0.79, 0.68)
  }
  function curtain(x: number, z: number, a: Target) {
    const red = a.hp > 0,
      w = 1.955,
      h = 1.23
    const tint = red ? 0xff2140 : 0x0cabff
    const edge = red ? 0xff9580 : 0x74f8ff
    panes.put(x, h / 2, z, w - 0.091, h, 1, tint)
    for (const s of [-1, 1]) {
      const u = x + (w * s) / 2
      metal.put(u, h / 2, z, 0.119, h + 0.087, 0.168, 0x8dabc3)
      metal.put(u, 0.131, z, 0.219, 0.258, 0.354, 0x465977)
      slab.put(u, h / 2 + 0.082, z + 0.091, 0.041, h - 0.175, 0.024, edge)
    }
    slab.put(x, h, z, w, 0.107, 0.157, tint)
    slab.put(x, h + 0.036, z + 0.077, w, 0.049, 0.042, 0xebffff)
    slab.put(x, 0.037, z, w, 0.07, 0.162, tint)
    if (a.max > 0) {
      const fill = clamp(1 - a.hp / a.max, 0, 1)
      slab.put(x, 0.152, z + 0.052, 1.649, 0.111, 0.063, 0x193452)
      if (fill > 0) slab.put(x - 0.81 * (1 - fill), 0.152, z + 0.09, 1.62 * fill, 0.079, 0.038, 0x59ffff)
    }
  }
  function obstacles() {
    let remaining = maxRats
    draw.length = 0
    for (const m of bosses) m.visible = false
    for (const a of g.track.rows) {
      if (a.done || g.time < a.born || (g.wallBlocked && a.kind === 'wall')) continue
      const z = worldZ(a, g.time),
        x = laneAt(a, g.time) * lane
      if (z > 1.42 || z < -24) continue
      if (a.kind === 'wall' && z < -15.9) continue
      const q = clamp(1 - (g.clock - a.hit) / 0.12, 0, 1),
        scale = 0.05 + 0.95 * smooth((g.time - a.born) / 0.24)
      const hitNow = !g.warning && !g.ctx.reduce && g.clock - a.reaction < 0.065
      const recoil = hitNow ? 1 : Math.exp(-max(0, g.clock - a.reaction - 0.065) * 33) * rate
      draw.push(a)
      if (a.kind === 'wall') vault(x, z)
      else if (a.kind === 'gate' && vinyl) curtain(x, z, a)
      else if (a.kind === 'gate') {
        const w = 1.955,
          h = 1.065
        const tint = a.hp > 0 ? 0xfd1349 : 0x03dfff
        for (const s of [-1, 1]) {
          const u = x + w * s * 0.5
          slab.put(u, h * 0.5, z, 0.081, h + 0.05, 0.151, tint)
          slab.put(u, h + 0.054, z, 0.18, 0.127, 0.19, 0xfffecc)
          slab.put(u, 0.112, z, 0.247, 0.224, 0.32, tint)
        }
        slab.put(x, 0.023, z, w, 0.037, 0.32, tint)
        slab.put(x, h, z, w, 0.087, 0.105, tint)
        if (!low)
          for (let j = 0; j < 5; j++) {
            const r = (g.clock * 1.54 + j * 0.24) % 1
            blast.put(x + w * (j * 0.17 - 0.36), r * h, z, 0.037, 0.13, 0.037, 0xfffdf4)
          }
      } else if (a.kind === 'barrier') {
        shade.put(x, 0.02, z, 1.44, 0.58, 0.71)
        for (let side = -1; side <= 1; side += 2) {
          slab.put(x + side * 0.84, 0.45, z, 0.19, 0.88, 0.44, 0x891131)
          slab.put(x + side * 0.84, 0.96, z, 0.27, 0.22, 0.5, 0xffb423)
        }
        slab.put(x, 0.52, z, 2, 0.69, 0.27, 0xed1234)
        for (let j = -2; j <= 2; j++)
          slab.put(x + j * 0.366, 0.52, z + 0.15, 0.157, 0.72, 0.034, 0xffefb8, 0, -0.42)
      } else if (a.kind === 'box') {
        const size = 1.59 * scale * (1 + 0.096 * q)
        box.put(
          x,
          0.035 + 0.023 * sin(g.clock * 5),
          z - q * 0.048,
          size,
          size,
          size,
          q > 0.76 ? 0xfffcea : 0xffffff,
          0.18 * sin(g.clock * 5),
          0.13 * q,
        )
        shade.put(x, 0.02, z, 1.18 * scale, 0.91 * scale, 0.7)
        if (vinyl) {
          const h = size * 0.32
          metal.put(x, h, z, size * 0.91, size * 0.61, size * 0.91, 0xf19415)
          metal.put(x, h * 1.91, z, size * 0.955, 0.105 * size, 0.944 * size, 0xffdb51)
          const paint = [0xffce21, 0x2ff2ff, 0xffbe21, 0xff45ef][a.tier]
          slab.put(x, h, z + size * 0.463, 0.219 * size, 0.219 * size, 0.048, 0x283750, 0, PI / 4)
          slab.put(x, h, z + size * 0.487, 0.147 * size, 0.147 * size, 0.051, paint, 0, PI / 4)
        }
        for (let i = 0; i < 7; i++) {
          const u = g.clock * 2.51 + i * 0.91
          blast.put(
            x + 0.82 * sin(u),
            0.076 + abs(sin(u * 0.62)) * 1.29,
            z + 0.74 * cos(u),
            0.06,
            0.17,
            0.06,
            0xffee52,
            u,
          )
        }
      } else if (a.kind === 'crowd') {
        const shield = a.breed === 'shield',
          puff = a.breed === 'puff',
          dash = a.breed === 'dash'
        const cap = min(maxRats, Math.ceil(a.max))
        const n = min(remaining, Math.ceil(cap * (a.hp / a.max) ** 0.72))
        remaining -= n
        const hit = smooth((z + 3.9) / 3.9)
        const cx = a.split ? x : xmix(x, heroAt(g), hit)
        const hz = g.clock * (dash ? 18 : shield ? 10 : puff ? 11.3 : 13.1)
        const cols = min(shield ? 7 : 9, max(3, Math.ceil(sqrt(n) * (shield ? 0.91 : 1.16))))
        const step = min(shield ? 0.77 : 0.684, 4.55 / cols)
        const units = ranks[a.breed]
        for (let j = 0; j < n; j++) {
          const row = Math.floor(j / cols),
            col = j % cols
          const angle = hz + col * 0.69 - row * 0.51 + particles[j][0] * 1.28
          const side = j % 2 ? 1 : -1
          const file = col - (min(cols, n - row * cols) - 1) / 2
          const hop = sin(angle) ** 2
          const u = clamp(
            cx +
              (a.split ? side * 1.31 : 0) +
              step *
                (a.split ? 0.4 : 1) *
                (file + sin(angle * 0.5) * (dash ? 0.29 : 0.087) + 0.21 * (row % 2)) *
                (1 - 0.46 * hit),
            -3.085,
            3.085,
          )
          const bounce = n < 4 || (col + row) % 3 === a.rowHit ? recoil : 0
          const v =
            z -
            (shield ? 0.749 : 0.672) * row +
            0.47 * hit -
            abs(file) * (dash ? 0.36 : 0.076) +
            sin(angle * 0.58) * (dash ? 0.31 : 0.098) -
            0.196 * bounce
          const h =
            min(step * (shield ? 0.85 : puff ? 0.89 : 1.04), 0.666) *
            (0.97 + particles[j][1] * 0.115) *
            scale
          const y = 0.018 + hop * (puff ? 0.318 : shield ? 0.057 : 0.157) * rate
          const compression = (1 - 0.285 * bounce) * (1 + (hop - 0.47) * (puff ? 0.32 : 0.12))
          const width = h / sqrt(compression)
          units.put(
            u,
            y,
            v,
            width,
            h * compression,
            width,
            hitNow && bounce > 0 ? flashWhite : a.chill > 0 ? 0x73f8ff : 0xffffff,
            clamp((heroAt(g) - u) * 0.097, -0.36, 0.36) + cos(angle) * 0.059,
            sin(angle) * (shield ? 0.062 : 0.156),
            -0.23 + bounce * 0.18 - 0.057 * hop,
          )
          if (dash && row < 2) blast.put(u, y + 0.24, v - 0.49, 0.099, 0.084, 1.12, 0xffd446)
          shade.put(u, 0.02, v, h * 0.98, h * 0.82, 0.83 - y * 0.6)
        }
      } else {
        const epic = a.kind === 'boss',
          m = bosses[epic ? 1 : 0]
        const d = epic ? 3.05 : 2.32
        m.visible = true
        const role = epic ? 1 : 0
        for (let j = 0; j < flashes[role].length; j++) {
          const e = flashes[role][j].emissive
          if (hitNow && vinyl && epic) e.setRGB(0.53, 0.16, 0.07)
          else if (hitNow) e.setRGB(2, 2, 2)
          else e.copy(ember[role][j])
        }
        const mech = epic && vinyl
        const size = d * scale
        const knock = epic ? max(0, 1 - (g.clock - max(g.lastPhase, g.lastCore)) / 0.43) : 0
        const wobble = sin((1 - knock) * PI) * knock * rate
        const strike = g.clock - g.lastStrike
        const slam = epic ? Math.exp(-max(0, strike) * 8) * rate : 0
        const wind = epic && g.warning ? smooth((g.time - g.warningAt) / g.strikeTime) * rate : 0
        const landing = epic ? smooth((g.track.bossStart - g.time) / 1.25) * rate : 0
        const squash = mech ? 0.044 * recoil + 0.131 * slam : 0.22 * recoil
        m.scale.set(size * (1 + squash), size * (1 - squash), size * (1 + squash))
        m.position.set(
          x + g.strikeLane * (slam * 0.92 + 0.45 * wind),
          (mech ? 0.046 + 0.042 * sin(g.clock * 6) : 0.15 + 0.11 * sin(g.clock * 6)) +
            landing * 1.4 +
            wind * 0.29,
          z - 0.125 * q + slam * 0.91 - 1.08 * wobble,
        )
        m.rotation.x = (mech ? -0.105 : -0.17) + slam * 0.27 - wobble * 0.41 - wind * 0.162
        m.rotation.y = (mech ? 0.078 : 0.154) * sin(g.clock * 4)
        m.rotation.z = sin(g.clock * 15) * q * 0.039 + wobble * (g.cores[0] ? -0.41 : 0.41)
        m.updateMatrix()
        if (epic) {
          for (let side = 0; side < 2; side++) {
            const u = (side ? 1 : -1) * coreLane * lane
            const p = sockets[side]
              .set(u, 1.93, mech ? 0.72 : 0.53)
              .divideScalar(d)
              .applyMatrix4(m.matrix)
            if (!g.cores[side]) {
              for (let j = 0; j < 3; j++)
                slab.put(
                  p.x + (j - 1) * 0.111,
                  p.y + (j - 1) * 0.2,
                  p.z,
                  0.056,
                  0.31,
                  0.07,
                  knock > 0 ? 0xff7625 : 0x182036,
                  0,
                  j === 1 ? 0.35 : -0.6,
                )
              continue
            }
            const radius = (0.632 + 0.036 * sin(g.clock * 7)) * scale
            blast.put(p.x, p.y, p.z, radius, radius, radius, 0xff6610, g.clock * 2.5)
            blast.put(
              p.x,
              p.y,
              p.z + 0.205,
              radius * 0.64,
              radius * 0.64,
              radius * 0.74,
              0xffeb66,
              -g.clock * 3,
            )
            rings.put(p.x, p.y, p.z + 0.08, radius, radius, 1, 0xffb319, 0, 0, -0.12)
          }
          if (g.warning || strike < 0.31) {
            const radius = g.warning ? 1.21 - 0.71 * wind : 0.67 + strike * 10
            rings.put(
              g.strikeLane * lane,
              0.056,
              -0.4,
              radius,
              radius,
              1,
              g.warning ? 0xff4d13 : 0xffcf64,
              0,
              0,
              -PI / 2,
            )
          }
        }
        if (mech && lionUniforms) {
          lionUniforms.uClock.value = g.ctx.reduce ? 0 : g.clock
          lionUniforms.uRoar.value = g.ctx.reduce ? 0 : clamp(wind + slam + (strike < 0.31 ? 1 - strike / 0.31 : 0), 0, 1)
        }
        if (!low && !mech) k.action(m, epic && (g.warning || strike < 0.26) ? 'Attack' : 'Run', 0.08, true)
        shade.put(m.position.x, 0.02, m.position.z, size * 0.91, size * 0.52, 0.81 - 0.28 * landing)
        if (!vinyl)
          for (let i = 0; i < (low ? 13 : 27); i++) {
            const a = i * 2.4 + g.clock * 3,
              b = d * 0.6
            blast.put(
              x + b * sin(a),
              0.2 + abs(cos(a * 3)) * d * 0.19,
              z + b * 0.66 * cos(a),
              0.092,
              0.29,
              0.09,
              i % 2 ? 0xff162f : 0xffc106,
              0,
              -sin(a) * 0.4,
            )
          }
      }
    }
  }
  function stream() {
    if (armed) {
      const t = tips[1]
      rays(g, slots, Math.abs(t.x - heroAt(g)), (tips[0].y + t.y) * 0.5, (tips[0].z + t.z) * 0.5)
    } else rays(g, slots, 0, 0.91, -0.49)
    rain(g.clock - g.lastBlast)
    const fireAge = g.clock - g.lastFire
    if (fireAge < 0.054 && g.phase !== 'bonus') {
      const s = (1 - fireAge / 0.054) * (g.tier === 3 ? 0.68 : 0.42)
      if (armed) {
        // The flash leaves the barrels in turn.
        muzzle.copy(tips[g.volley % 2])
        blast.put(muzzle.x, muzzle.y, muzzle.z - 0.04, s * 0.7, s * 0.7, s * 1.5, 0xfff7ac)
      } else {
        const x = heroAt(g) + (g.tier === 2 ? (g.volley % 2 ? 0.51 : -0.51) : 0)
        muzzle.set(x, 0.88, -0.93)
        blast.put(x, 0.88, -0.94, s, s, s * 1.95, 0xfff7ac)
      }
    }
    impacts()
    if (g.balls.length || g.shatters.length) fragments()
  }
  function impacts() {
    for (const p of g.impacts) {
      const t = g.clock - p.t
      if (t < 0 || t > 0.43) continue
      const x = p.x * lane,
        z = p.z + t * (p.breed ? 5.2 : 0.5)
      const [v, spin, speed] = particles[p.id % particles.length]
      const side = p.id % 2 ? -1 : 1
      if (p.breed && !g.ctx.reduce) {
        // A volley removes units before the last HP of a wave. Keep their
        // launch origin and coat even when the next formation has arrived.
        const f = t / 0.43
        const dx = side * (0.32 + (3.2 + v * 4.6) * t)
        const y = 0.41 + 4.7 * f * (1 - f)
        const w = (1 - f ** 3) * 0.27
        slab.put(x + dx, y, z, w, w, 0.79 * w, coats[p.breed], spin + t * 13, 9 * t, side * 6 * t)
        if (p.id % 2 === 0) coins.put(x + 0.83 * dx, y * 1.27, z, w, w, w, 0xffed81, t * 16, 3 * spin)
      }
      const r = t / 0.226
      if (r > 1) continue
      if (p.tier === 3) {
        const radius = 0.21 + 0.94 * sqrt(r)
        rings.put(x, p.y, z + 0.24, radius, radius, 1, r < 0.31 ? 0xffdd69 : 0xfb28ae, 0, 0, -0.37)
      }
      const count = g.ctx.reduce ? 1 : p.tier === 2 ? 6 : 4
      for (let j = 0; j < count; j++) {
        const a = j * 2.4 + spin * 5
        const reach = (0.21 + r * (0.52 + speed * 0.79)) * rate
        const u = x + sin(a) * reach,
          h = p.y + 0.23 + cos(a) * reach - t * t * 5
        if (h < 0.03) continue
        const w = (1 - r) * (p.tier === 1 ? 0.119 : 0.072)
        if (p.tier === 1) glass.put(u, h, z, w, 3 * w, w, 0x74f7ff, 0, -a, r * 6)
        else
          blast.put(
            u,
            h,
            z + r * 0.53,
            w,
            w * 4,
            w,
            j % 2 ? 0xfffdd4 : p.tier === 3 ? 0xff24c3 : 0xffac17,
            0,
            -a,
          )
      }
    }
  }
  function fragments() {
    for (const b of g.balls) {
      const life = (g.clock - b.start) / b.life
      const x = xmix(b.origin, b.lane, life) * lane
      const z = b.z * (1 - life),
        y = 0.55 + 1.62 * sin(PI * life)
      blast.put(x, y, z, 0.57, 0.62, 0.61, 0xff3737, life * 4)
      blast.put(x, y, z + 0.12, 0.42, 0.46, 0.51, 0xffe119, life * 4)
    }
    for (const fx of g.shatters) {
      const t = g.clock - fx.t,
        epic = fx.kind === 'wall' || fx.kind === 'boss' || fx.kind === 'box'
      const flash = fx.kind === 'flash'
      const end = flash ? 0.24 : epic ? 0.98 : 0.56
      if (t > end) continue
      if (fx.kind === 'gate' || fx.kind === 'ruby') {
        const hot = fx.kind === 'ruby'
        const count = 10 + (fx.seed % 5)
        for (let j = 0; j < count; j++) {
          const [twist, far, speed, a, v] = particles[(j * 7 + fx.seed * 13) % particles.length]
          const side = j % 2 ? 1 : -1,
            age = t / end
          const u = fx.x * lane + side * (0.17 + 0.72 * a + (0.6 + 3.45 * speed) * t)
          const y = 0.23 + far * 0.92 + (3.26 + speed * 3.85) * t - t * t * 11.78
          const z = fx.z + (v * 5.62 - 0.92) * t
          const size = (0.139 + 0.144 * a) * (1 - age * age)
          glass.put(
            u,
            y,
            z,
            size,
            size * 1.67,
            size,
            hot ? 0xff2448 : j % 3 ? 0x24deff : 0x9dfaff,
            t * 12 + twist,
            t * 5 + speed * 4,
            twist + t * 7,
          )
        }
        continue
      }
      const core = fx.kind === 'core',
        wall = fx.kind === 'wall',
        boss = fx.kind === 'boss'
      const enemy = fx.kind === 'crowd' || fx.kind === 'elite'
      const at = fx.x * lane
      if (core || wall || boss || fx.kind === 'box' || enemy) {
        // Contact flash, expanding pressure front, then ballistic chunks.
        // The wall starts with exactly the same five-by-three brick layout.
        const y0 = core || boss ? 1.93 : wall ? 1.11 : 0.48
        const large = core || wall || boss
        const age = t / (large ? 0.42 : 0.31)
        if (age < 1 && !fx.loss) {
          const r = (0.22 + sqrt(age) * (large ? 2.42 : 1.19)) * rate
          rings.put(at, y0, fx.z + 0.23, r, r, 1, age < 0.23 ? 0xfffbd4 : 0xffaf19, 0, 0, -0.29)
          if (large && t < 0.109) blast.put(at, y0, fx.z + 0.09, 1.63, 1.76, 1.54, 0xfffbd8, t * 12)
          if (large && t > 0.079) rings.put(at, 0.055, fx.z, r * 1.46, r * 1.46, 1, 0xffc826, 0, 0, -PI / 2)
        }
        const pieces = wall ? 15 : core ? 7 : boss ? 13 : enemy ? 6 : 8
        const elapsed = Math.max(0, t - (core ? 0.073 : 0))
        const life = elapsed / (wall ? 0.63 : boss ? 0.77 : 0.48)
        if (life < 1 && (wall || !g.ctx.reduce))
          for (let j = 0; j < pieces; j++) {
            const [rnd, height, speed, twist, angle] = particles[(fx.seed * 7 + j) % particles.length]
            const file = (j % 5) - 2
            const sign = wall && file ? Math.sign(file) : j % 2 ? 1 : -1
            const x =
              at +
              (wall ? file * 1.198 : sign * rnd * (core ? 0.46 : 1.24)) +
              sign * life * (1.72 + 2.85 * speed) * rate
            const y =
              (wall ? 0.367 + Math.floor(j / 5) * 0.668 : y0) * (1 - life) +
              (1.24 + 2.38 * height) * 4 * life * (1 - life) * rate
            const z = fx.z + (wall ? -0.176 : 0) + life * (4.2 * rnd - 1.64)
            const size = 1 - smooth((life - 0.35) / 0.65)
            const turn = elapsed * (5 + 9 * twist) * rate
            if (wall) {
              metal.put(
                x,
                y,
                z,
                1.188 * size,
                0.658 * size,
                0.61 * size,
                (file + Math.floor(j / 5)) % 2 ? 0xffbf21 : 0xffa917,
                sign * turn,
                -turn * angle,
                turn * 0.81,
              )
            } else {
              const w = (large ? 0.49 : 0.35) * size
              const color = enemy
                ? coats[fx.breed ?? 'rat']
                : !large || j % 3 === 0
                  ? 0xffb318
                  : j % 3 === 1
                    ? 0xdc3231
                    : 0x344a62
              metal.put(
                x,
                y,
                z,
                w * 1.37,
                0.85 * w,
                0.72 * w,
                color,
                sign * turn,
                turn + angle,
                turn * 0.81,
              )
            }
          }
        if (core) {
          for (let j = 0; j < 19; j++) {
            const angle = j * 2.4 + elapsed * 2
            const r = t === 0 ? 1.49 : 0.34 + elapsed * 6.27
            const size = 0.121 * (1 - t / end)
            blast.put(
              at + r * sin(angle),
              1.94 + r * cos(angle),
              fx.z + 0.38,
              size,
              6.2 * size,
              size,
              j % 2 ? 0xffef6c : 0xfffbdd,
              0,
              -angle,
            )
          }
          continue
        }
      }
      if ((epic || enemy) && !fx.loss) {
        // At the apex the loot folds into two streams converging on the cat.
        const cluster = g.ctx.reduce ? 4 : boss ? coins.limit : wall ? (low ? 17 : 30) : low ? 7 : 13
        for (let j = 0; j < cluster; j++) {
          const sample = particles[(j + fx.seed * 11) % particles.length]
          const age = t - sample[2] * 0.146
          if (age < 0) continue
          const life = enemy ? 0.38 + sample[4] * 0.11 : 0.565 + sample[4] * 0.26
          const r = age / life
          if (r >= 1) continue
          const direction = j % 2 === 0 ? 1 : -1,
            fold = smooth((r - 0.34) / 0.66)
          const x = fx.x * lane + direction * (0.24 + sample[0] * 5.95) * r
          const y = 0.67 + (enemy ? 0.93 : 2.02 + sample[1] * 2.62) * 4 * r * (1 - r) * rate
          const z = fx.z + (3 + sample[3] * 6) * r
          const size = (0.23 + 0.34 * sample[1]) * min(1, r * 10, (1 - r) * 6)
          coins.put(
            xmix(x, heroAt(g), fold),
            xmix(y, 0.47, fold),
            xmix(z, 0.14, fold),
            size,
            size,
            size,
            j % 3 ? 0xffe754 : 0xffbf03,
            age * 11.2 + sample[1] * 6,
            age * 8.67 + sample[0] * 6,
            sample[3] * 4.77,
          )
        }
      }
      const n = flash ? 5 : epic ? (low ? 15 : 38) : low ? 8 : 17
      for (let i = 0; i < n; i++) {
        const [r, a, b, s, m] = particles[(i * 3 + fx.seed * 31) % particles.length]
        const sig = i % 2 ? 1 : -1
        const x = fx.x * lane + sig * (0.15 + r * (fx.kind === 'wall' ? 2.8 : 1.06) + (3 * a + 1) * t)
        const y = 0.29 + t * (1.1 + 8.7 * s) - 10 * t * t + (flash ? 0.27 : r * 0.79)
        if (y < 0) continue
        const z = fx.z + (b - 0.4) * t * 6
        const size = (0.07 + 0.15 * m) * (1 - (t / end) ** 3)
        if (flash || epic || enemy) blast.put(x, y, z, 0.065, size, 0.122, 0xffe85a, 0, r * 7)
        else
          slab.put(
            x,
            y,
            z,
            size * 1.57,
            size * 0.784,
            size,
            fx.kind === 'ice'
              ? 0x41eeff
              : fx.kind === 'arc'
                ? 0xcc77ff
                : fx.kind === 'burst'
                  ? 0xff9133
                  : 0xfe3664,
            13 * t + m,
            r * 9 + 14 * t,
            s * 8,
          )
      }
    }
  }
  function sync(time: number, dt: number) {
    rate = g.ctx.reduce ? 0.32 : 1
    shade.clear()
    for (const p of pools) p.mesh.count = 0
    const b = g.phase === 'bonus' || g.phase === 'draft',
      rush = Math.exp(-max(0, g.clock - g.lastUp) * 6.8)
    const step = fast.step((rush * 0.46 + (b ? 1 : 0)) * rate, dt, 'camFovKick')
    const bank = turn.step(g.x, dt, 'camFollow')
    const kick = zoom.step((g.phase === 'boss' ? 1 : 0) * rate, dt, 'camFollow')
    const f = 1250 - 72 * step + kick * 69
    cam.aspect = k.width / k.height
    cam.fov = (2 * Math.atan((k.height * 0.5) / f) * 180) / PI
    const wall = g.shatters.find((e) => e.kind === 'wall' && g.clock - e.t < 0.25)
    const impact = g.impacts.find((e) => e.tier === 3 && g.clock - e.t < 0.061)
    if (!g.ctx.reduce && wall) cam.fov += 4.3 * (1 - smooth((g.clock - wall.t) / 0.25))
    if (!g.ctx.reduce && impact && g.phase === 'road') cam.fov += 0.74 * (1 - (g.clock - impact.t) / 0.061)
    const crack = g.clock - g.lastCore
    if (crack > 0 && crack < 0.31) cam.fov += 6 * rate * (1 - smooth((crack - 0.1) / 0.21))
    cam.position.set(0.24 * bank * k.stretch, 8.87 - 0.51 * step - kick * 0.8, 8.66 + kick * 0.76)
    cam.rotation.set(-0.64 + 0.047 * step + 0.079 * kick, -0.009 * bank, -0.009 * bank * rate, 'YXZ')
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const visDt = g.clock >= lastClock ? min(0.1, g.clock - lastClock) : dt
    lastClock = g.clock
    if (rig) {
      // The road eases in as the captain pushes off, matching wall travel (8.75)
      // in bonus rush so full-squad stride never saturates the 3.2x clip cap.
      const pace = !g.started || g.draft ? 0 : b ? 8.75 : 5.9
      road = pace > road ? min(pace, road + visDt * 22) : pace
      drift += visDt * road
    } else if (g.started && !g.draft) drift += visDt * (b ? 8.75 : 5.9)
    vision.project(k, g, 1, 1, true)
    city(drift, b)
    crowd(dt)
    obstacles()
    stream()
    shade.commit()
    for (const p of pools) p.commit()
    behind += clamp(dt * 4, 0, 1) * (g.hp / g.track.boss.max - behind)
  }
  function hud(c: Canvas, time: number) {
    let gateWords = 0
    const now = g.clock,
      clock = g.time,
      preview = g.preview
    let laneOverlap = (g.dangerLane && g.warning) || preview !== undefined
    let leftDoor = false,
      rightDoor = false
    for (let i = draw.length - 1; i >= 0; i--) {
      const a = draw[i]
      const trackX = laneAt(a, clock),
        x = trackX * lane,
        z = worldZ(a, clock)
      // Use this projection pass to find a clear side for the squad counter.
      // A neighbouring red gate must remain legible while comparing choices.
      const dt = a.at - clock,
        gap = abs(trackX - g.x)
      if (a.kind === 'gate') {
        if (dt < 0.716 && gap < 0.55) laneOverlap = true
        if (dt < 1.1 && gap >= 0.55) {
          if (trackX > g.x) rightDoor = true
          else leftDoor = true
        }
      } else if (a.kind === 'crowd' || a.kind === 'elite' || a.kind === 'box') {
        if (dt > -0.15 && dt < 0.95 && gap < (a.kind === 'elite' ? 0.78 : 0.65)) laneOverlap = true
      }
      const p = proj(x, 0, z),
        flash = clamp(1 - (now - a.hit) / 0.13, 0, 1)
      const delta = abs(p.x - proj(x + 1, 0, z).x)
      if (p.y < 119 || p.y > 948) continue
      if (a.kind === 'wall' || a.kind === 'gate') {
        const gold = a.kind === 'wall'
        if (p.y < 151 || (!gold && p.y < 181)) continue
        const close = gap < 0.74
        const depth = gold ? 0.391 : 0.051
        const q = proj(x, gold ? 1.06 : vinyl ? 0.664 : 0.54, z + depth)
        const size = abs(q.x - proj(x + 1, gold ? 1.06 : 0.66, z + depth).x)
        const label = g.doorLabel(a)
        gateWords += hanCount(label)
        c.save()
        if (close)
          c.globalAlpha *= gold ? smooth((a.at - clock) / 0.085) : smooth((a.at - clock - 0.149) / 0.212)
        if (gold) {
          const f = size * 1.11
          digits(c, label, q.x, q.y + f * 0.077, f, '#a6410f', '#803719', f * 0.06, size * 2.64)
          digits(c, label, q.x, q.y, f, '#fffbd4', '#ffbf23', f * 0.037, size * 2.64)
          const cost = proj(x + 2.14, 1.08, z + 0.26)
          const cw = size * 1.1,
            good = a.tier < g.cats
          rect(
            c,
            cost.x - cw * 0.5,
            cost.y - cw * 0.24,
            cw,
            cw * 0.48,
            cw * 0.18,
            good ? '#68340e' : '#ac1635',
            '#ffec95',
            2.2,
          )
          digits(c, '−' + a.tier, cost.x, cost.y, cw * 0.347, '#ffffea', '', 0, cw * 0.93)
        } else if (vinyl) {
          const far = smooth((p.y - 160) / 180)
          const f = clamp(size * (0.48 + 0.29 * far), 18, 81) * (1 + 0.075 * flash)
          const lettering = a.door === 'cats' || a.door === 'energy' || a.hp > 0 ? digits : text
          lettering(
            c,
            label,
            q.x,
            q.y,
            f,
            '#ffffff',
            a.hp > 0 ? '#810c2e' : '#073e86',
            f * 0.063,
            size * 1.762,
          )
        } else {
          const h = max(46, p.y - proj(x, 1.065, z).y)
          const limited = !a.max && a.at > 3 ? min(h, delta * 0.824) : h
          panelGate(c, label, p.x, p.y, delta * 1.934, limited, a.hp > 0, flash, false)
        }
        c.restore()
      } else if (a.kind === 'barrier') {
        const b = proj(x, 0.72, z)
        disc(c, b.x, b.y, delta * 0.22, '#ee1735', '#fffdea', 3)
        line(c, b.x - delta * 0.128, b.y, b.x + delta * 0.128, b.y, '#fffaca', max(4, delta * 0.091))
      } else if (a.kind === 'box' || a.kind === 'elite' || a.kind === 'crowd') {
        const chest = a.kind === 'box',
          elite = a.kind === 'elite'
        const high = chest ? 1.95 : elite ? 2.76 : 1.26
        const q = proj(x, high, z)
        const w = clamp(delta * (elite ? 2.54 : chest ? 1.38 : 1.56), 61, 199),
          sz = clamp(w * 0.29, 24, 44)
        const y = max(g.track.endless ? 176 : 151, q.y)
        if (chest) {
          image(
            c,
            'vfx_light_radial_soft',
            p.x,
            p.y - delta * 0.86,
            delta * 2.38,
            undefined,
            0,
            0.28 + flash * 0.23,
          )
        }
        if (elite || chest) bar(c, p.x, y + sz * 0.7, w, 15, a.hp / a.max, chest ? '#ffdb1d' : '#fe1934')
        if (!chest) {
          const width = clamp(sz * (String(Math.ceil(a.hp)).length * 0.66 + 0.74), 44, 129)
          rect(
            c,
            p.x - width * 0.5,
            y - sz * 0.612,
            width,
            sz * 1.224,
            sz * 0.54,
            '#c72740ed',
            '#ff8b82',
            2,
          )
        }
        digits(
          c,
          Math.ceil(a.hp),
          p.x,
          y,
          sz * (1 + flash * 0.18),
          '#fff',
          chest ? '#522115' : '#901c3a',
          2.5,
          w * 0.98,
        )
        if (!g.warning && g.focus === a && now - a.hit < 0.18)
          bracket(c, p.x, p.y - delta * 0.61, now, '#fff0ac')
      }
    }
    const fireAge = now - g.lastFire
    if (!g.warning && g.phase !== 'bonus' && fireAge < 0.054) {
      const p = proj(muzzle.x, muzzle.y, muzzle.z)
      image(
        c,
        'vfx_muzzle_flash',
        p.x,
        p.y,
        68 + g.tier * 10,
        undefined,
        now * 29,
        rate * (0.55 - fireAge * 10),
      )
    }
    if (g.shield > 0) {
      const shieldPoint = proj(heroAt(g), 0.78, 0.13)
      c.save()
      c.globalAlpha = min(1, g.shield * 3)
      const radius = 118 + sin(now * 9) * 5,
        grad = c.createRadialGradient(
          shieldPoint.x,
          shieldPoint.y,
          radius * 0.21,
          shieldPoint.x,
          shieldPoint.y,
          radius,
        )
      grad.addColorStop(0, '#fffcc500')
      grad.addColorStop(0.76, '#ffde0015')
      grad.addColorStop(1, '#fff070ab')
      disc(c, shieldPoint.x, shieldPoint.y, radius, grad, '#fffcad', 4)
      image(
        c,
        'vfx_circle_halo_ring',
        shieldPoint.x,
        shieldPoint.y,
        radius * 2.24,
        undefined,
        now * 2,
        0.64,
      )
      c.restore()
    }
    if (g.phase === 'boss') {
      // Show the actual target lane early enough for a full slide. Only the
      // marked strip is dangerous: adjacent lanes always remain readable.
      const hit = now - g.lastStrike
      if (g.warning || hit < 0.24) {
        const x = g.strikeLane * lane
        const t = g.warning ? clamp((clock - g.warningAt) / g.strikeTime, 0, 1) : 1
        const a = proj(x - 1.015, 0.08, -6.25),
          b = proj(x + 1.015, 0.08, -6.25),
          d = proj(x - 1.015, 0.08, 2.2),
          e = proj(x + 1.015, 0.08, 2.2)
        c.save()
        c.beginPath()
        c.moveTo(a.x, a.y)
        c.lineTo(b.x, b.y)
        c.lineTo(e.x, e.y)
        c.lineTo(d.x, d.y)
        c.closePath()
        c.fillStyle = g.warning ? 'rgba(255,8,29,' + (0.115 + 0.137 * t) + ')' : '#ff602d85'
        c.fill()
        c.lineWidth = 4
        c.strokeStyle = '#ff203b'
        c.stroke()
        c.clip()
        if (g.warning)
          for (let i = 0; i < 13; i++) {
            const v = a.y + ((i * 53 + now * 108) % 669)
            line(c, d.x - 51, v - 53, e.x + 44, v + 53, '#ffd7a04a', 15)
          }
        c.restore()
        const center = proj(x, 0, -3.63)
        if (g.warning) {
          const q = 1 + 0.11 * sin(t * 13)
          disc(c, center.x, center.y, 42 * q, '#f01b3a', '#fff', 5)
          text(c, '!', center.x, center.y, 57 * q, '#fff', ink, 4)
        } else if (!vinyl) {
          image(c, 'vfx_spark_lightning_b', center.x, center.y - 130, 294, 529, 0, clamp(1 - hit * 4, 0, 1))
        }
      }
      const boss = g.track.boss,
        z = worldZ(boss, g.time),
        point = proj(0, 1.67, z)
      if (!g.warning && now - boss.hit < 0.04)
        image(
          c,
          'vfx_star_8pt_burst',
          point.x + ((g.totalShot % 3) - 1) * 37,
          point.y + 36,
          124,
          undefined,
          clock,
          0.84,
        )
      if (!vinyl && (g.charged || now - g.lastCore < 0.23)) {
        image(
          c,
          'vfx_ring_magic_circle',
          point.x,
          point.y,
          abs(proj(2.43, 2.14, z).x - point.x) * 2,
          undefined,
          now * 0.91,
          0.28,
        )
      }
      duel(c, g, proj, vinyl ? sockets : undefined)
      rect(c, 98, 136, 524, 44, 20, '#142437', '#e1f5ff', 2.5)
      const w = (g.hp / boss.max) * 514
      rect(c, 103, 141, max(w, behind * 514), 34, 15, '#fbc332')
      rect(c, 103, 141, w, 34, 15, g.enraged ? '#ff4225' : '#e42a50')
      if (!g.enraged) line(c, 360, 139, 360, 176, '#ffffc0', 4)
      digits(c, 'BOSS  ' + Math.ceil(g.hp), 360, 157, 28, '#fff', '#261931', 2.3, 464)
    }
    // Lightning accents the impact in the upper playfield only. The HUD
    // and the character silhouette stay clear during the actual cast.
    const blastAge = now - g.lastBlast
    if (!vinyl && !g.warning && !g.ctx.reduce && blastAge < 0.82) {
      c.save()
      c.beginPath()
      c.rect(-80, 193, 880, 363)
      c.clip()
      for (let j = 0; j < 7; j++) {
        const t = blastAge - 0.051 * j,
          side = j % 2 ? 1 : -1
        const z = j < 2 && g.phase === 'boss' ? worldZ(g.track.boss, g.time) + 0.9 : -3 - ((j * 3.3) % 6)
        const at = proj(
          side * (j < 2 ? coreLane * lane : 0.64 + ((j * 0.82) % 2.3)),
          j < 2 && g.phase === 'boss' ? 1.9 : 0.45,
          z,
        )
        if (t > 0.33 && t < 0.585) {
          const d = (t - 0.33) / 0.255
          image(c, 'vfx_ring_shockwave', at.x, at.y, 82 + d * 196, 82 + 116 * d, 0, 0.78 * (1 - d))
        }
        if (t > 0 && t < 0.34)
          image(
            c,
            'vfx_spark_lightning_b',
            at.x + side * 39,
            at.y - 147,
            119,
            390,
            side * 0.24,
            0.59 * (1 - t / 0.34),
          )
      }
      c.restore()
    }
    const p = proj(heroAt(g), 1.58, 0)
    const bonus = g.phase === 'bonus' || g.phase === 'draft'
    let offset = g.x > 0 ? -176 : 176
    if (rightDoor && !leftDoor && p.x >= 91 + 176) offset = -176
    if (leftDoor && !rightDoor && p.x <= 629 - 176) offset = 176
    const cx = bonus ? (g.mult > 1 ? 283 : 360) : clamp(p.x + (laneOverlap ? offset : 0), 91, 629),
      y = bonus ? 154 : clamp(p.y - (rig ? 132 : 99), 505, 661)
    const expand = 1 + Math.exp(-max(0, now - g.lastUp) * 10) * 0.12 * rate
    const fill = g.shield > 0 ? '#ffc308' : now - g.lastLoss < 0.37 ? '#ff3342' : '#04cb8a'
    const w = (g.cats < 10 ? 82 : g.cats < 100 ? 114 : 151) * expand
    rect(c, cx - w * 0.5, y - 31, w, 66, 31, fill, '#093450', 5)
    line(c, cx - w * 0.29, y - 25, cx + w * 0.29, y - 25, '#eeffb894', 4)
    digits(c, g.cats, cx, y, 48 * expand, '#fffde9', '#064f53', 2.9, w * 0.87)
    if (abs(g.x) >= 0.08 || abs(g.target) >= 0.08) steered = true
    const showGuide = !g.started || (!steered && g.track.tutorial && g.elapsed < 3.2)
    if (!bonus) {
      crest(c, g, cx, y + 31, preview, true)
      if (g.started && !showGuide) strength(c, g, gateWords)
    } else if (g.mult > 1) {
      digits(c, '×' + g.mult, 438, 154, 57, '#ffe357', '#78390c', 4, 141)
    }
    if (showGuide) {
      const x = 360 + sin(now * 3) * 121
      arrow(c, 384, 959, 536, 959, '#fff', 10)
      arrow(c, 336, 959, 184, 959, '#fff', 10)
      disc(c, x, 959, 32, '#ffffff77', 'white', 4)
      disc(c, x, 959, 18, '#ffe675', ink, 3)
      viralText(c, g.started ? g.ctx.ui.aim : g.ctx.ui.tapToStart, 360, 1010, g.started ? 40 : 44)
    }
  }
  g.targetPoint = (a: Target) =>
    proj(
      laneAt(a, g.time) * lane,
      a.kind === 'boss' ? 1.67 : a.kind === 'box' ? 0.79 : 0.6,
      worldZ(a, g.time),
    )
  return {
    sync,
    hud,
    guard: vision.canvasArea,
    afterProjection(w, h) {
      vision.project(k, g, w, h, false)
    },
    dispose() {
      g.targetPoint = undefined
    },
  }
}
export function lite(g: Stampede, c: Canvas, t: number) {
  let gateWords = 0
  const now = g.ctx.reduce ? 0 : t
  const vinyl = g.ctx.theme !== 'seasonal'
  c.save()
  palace(g, c, now)
  const mark = 360 + g.strikeLane * 210
  if (g.warning || (g.phase === 'boss' && g.clock - g.lastStrike < 0.18)) {
    const pulse = sin(now * 14)
    rect(c, mark - 98, 566, 196, 399, 23, 'rgba(255,10,46,' + (0.34 + 0.09 * pulse) + ')', '#ff2351', 5)
    disc(c, mark, 622, 32 + pulse * 3, '#fa2641', '#fff4ca', 4)
    text(c, '!', mark, 621, 48, '#fff', ink, 3)
  }
  for (let i = g.track.rows.length - 1; i >= 0; i--) {
    const a = g.track.rows[i]
    if (a.done || a.born > g.time || (g.wallBlocked && a.kind === 'wall')) continue
    const y = 811 + worldZ(a, g.time) * 36
    const x = 360 + laneAt(a, g.time) * (126 + y * 0.109)
    if (y < 120 || y > 995) continue
    if (a.kind === 'wall' || a.kind === 'gate') {
      const wall = a.kind === 'wall'
      const width = wall ? 560 : 169
      if (vinyl) {
        const glow = c.createLinearGradient(x, y, x, y + 83)
        glow.addColorStop(0, wall ? '#ffa81f88' : a.hp ? '#ff2a458c' : '#12bfff88')
        glow.addColorStop(1, '#ffffff00')
        rect(c, x - width * 0.5, y, width, 83, 0, glow)
      }
      const label = g.doorLabel(a)
      gateWords += hanCount(label)
      panelGate(c, label, x, y, width, 82, !!a.hp, 0, wall)
      if (wall) digits(c, '−' + a.tier, x + 171, y - 39, 35, '#fffbd7', '#783505', 4, 105)
      else if (a.max) bar(c, x, y - 8, 141, 13, 1 - a.hp / a.max, '#44fbff')
    } else if (a.kind === 'barrier') {
      rect(c, x - 87, y - 67, 174, 67, 12, '#d9233d', ink, 4)
      text(c, '!', x, y - 34, 48, '#ffffff', ink, 3)
    } else {
      const size = a.kind === 'boss' ? 123 : a.kind === 'elite' ? 73 : 46
      if (a.kind === 'box') {
        rect(c, x - size, y - size * 1.78, size * 2, size * 1.54, 13, '#b8341f', ink, 5)
        rect(c, x - size, y - size * 1.85, size * 2, size * 0.72, 13, '#ffab13', '#fff08d', 3)
        for (const d of [-1, 1])
          line(c, x + d * size * 0.69, y - size * 1.75, x + d * size * 0.69, y - size * 0.31, '#ffc72e', 9)
        line(c, x - size, y - size * 1.08, x + size, y - size * 1.08, '#ffe858', 7)
        star(c, x, y - size * 1.75, 15, '#fffacc')
      } else if (a.kind === 'crowd') {
        for (let j = 0; j < min(53, Math.ceil(a.hp)); j++) {
          const r = a.breed === 'shield' ? 19 : 16,
            u = x + ((j % 7) - 3) * 37 + sin(now * 8 + j) * 4
          const v = y - 32 - Math.floor(j / 7) * 33 + cos(now * 11 + j) * (a.breed === 'puff' ? 7 : 3)
          const paint =
            !g.ctx.reduce && g.clock - a.hit < 0.065 && j % 3 === a.rowHit
              ? '#ffffff'
              : '#' + coats[a.breed].toString(16)
          if (a.breed === 'rat')
            for (const d of [-1, 1]) disc(c, u + r * d * 0.67, v - r * 0.71, r * 0.49, paint, ink, 2)
          if (a.breed === 'shield') rect(c, u - 19, v - 14, 38, 30, 7, paint, ink, 3)
          else disc(c, u, v, r, paint, ink, 3)
          for (const d of [-1, 1]) line(c, u + d * 3, v - 1, u + d * 9, v - 5, '#fff1a6', 3)
        }
      } else guardian(c, x, y - size, size, now, g.clock - a.hit < 0.065, vinyl && a.kind === 'boss')
      text(
        c,
        Math.ceil(a.hp),
        x,
        y - size * (a.kind === 'boss' || a.kind === 'elite' ? 0.38 : 1),
        38,
        '#fff',
        ink,
        4,
      )
    }
  }
  const x = 360 + g.x * 210
  if (g.phase === 'boss') bar(c, 360, 156, 485, 32, g.hp / g.track.boss.max, '#ff2a42')
  if (g.started && g.phase !== 'bonus')
    for (const shot of g.shots) {
      const u = clamp((g.clock - shot.start) / shot.flight, 0, 1)
      if (u >= 1) continue
      const foe = g.track.rows[shot.target]
      const y = foe ? Math.max(151, 764 + worldZ(foe, g.time) * 36) : 145
      const dx = 360 + shot.end * (126 + y * 0.109) - x
      const at = x + dx * u,
        v = 766 + (y - 766) * u
      const color = glow[shot.tier]
      if (shot.tier === 3) {
        line(c, x, 766, at, v, color, 22)
        line(c, x, 766, at, v, '#fff5af', 7)
      } else if (shot.tier === 2) {
        for (const s of [-1, 1]) line(c, at + 14 * s - dx * 0.071, v + 62, at + 14 * s, v, color, 7)
      } else if (shot.tier === 1) {
        for (const s of [-1, 0, 1])
          line(c, at + 63 * s * u - dx * 0.052, v + 36, at + 91 * s * u, v, color, 11)
      } else disc(c, at, v, 11, color, '#fff4c1', 3)
    }
  parade(g, c, x, now)
  const bonus = g.phase === 'bonus' || g.phase === 'draft'
  const labelX = clamp(
    x +
      (g.track.rows.some((a) => {
        if (a.done) return false
        const dt = a.at - g.time
        const gap = abs(laneAt(a, g.time) - g.x)
        if (a.kind === 'gate') return dt < 0.69 && gap < 0.55
        if (a.kind === 'crowd' || a.kind === 'elite' || a.kind === 'box')
          return dt > -0.15 && dt < 0.9 && gap < (a.kind === 'elite' ? 0.78 : 0.65)
        return false
      })
        ? x > 360
          ? -137
          : 137
        : 0),
    82,
    638,
  )
  const w = g.cats > 99 ? 142 : g.cats > 9 ? 103 : 77
  rect(c, labelX - w / 2, bonus ? 117 : 650, w, 57, 27, g.shield > 0 ? '#e4a51a' : '#01b985', '#123b55', 4)
  digits(c, g.cats, labelX, bonus ? 144 : 676, 43, '#fff', '#064f53', 3, w * 0.9)
  if (g.phase === 'boss') duel(c, g, (px, py, pz) => ({ x: 360 + px * 97, y: 811 + pz * 36 - py * 61 }))
  const showGuide =
    !g.started || (g.track.tutorial && g.elapsed < 3.2 && abs(g.x) < 0.08 && abs(g.target) < 0.08)
  if (!bonus) {
    crest(c, g, labelX, 707, g.preview)
    if (g.started && !showGuide) strength(c, g, gateWords)
  }
  if (showGuide) {
    const gx = 360 + sin(now * 3) * 121
    arrow(c, 384, 952, 536, 952, '#fff', 10)
    arrow(c, 336, 952, 184, 952, '#fff', 10)
    disc(c, gx, 952, 28, '#ffffff77', 'white', 4)
    disc(c, gx, 952, 16, '#ffe675', ink, 3)
    viralText(c, g.started ? g.ctx.ui.aim : g.ctx.ui.tapToStart, 360, 1008, 44)
  }
  c.restore()
}
