import { guardian, palace, parade } from './parade'
import * as T from 'three'
import type { Stampede } from './index'
import type { Stage, Board, Canvas, Point } from '../../core/types'
import { clamp, laneAt, worldZ, type Target } from './level'
import { Spring } from '../../core/spring'
import { rng } from '../../core/config'
import { kitten } from '../../world/kittens'
import { market } from '../../world/market'
import { ink, image, text, rect, line, disc, star, arrow, viralText } from '../../paint'

const { PI, sin, cos, sqrt, abs, min, max } = Math
const colors = [0xffc21c, 0x14edff, 0xff119c, 0xff7611]
const glow = ['#ffdb31', '#41fdff', '#ff53c0', '#ff8d23']
const lane = 2.19
const smooth = (n: number) => {
  const t = clamp(n, 0, 1)
  return t * t * (3 - 2 * t)
}
const heroAt = (g: Stampede) => g.x * lane
class Instances {
  readonly mesh: T.InstancedMesh
  readonly cursor = new T.Object3D()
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
    const m = this.mesh,
      t = this.cursor
    if (m.count >= this.limit) return
    t.position.set(x, y, z)
    t.rotation.set(rx, ry, rz, 'YXZ')
    t.scale.set(sx, sy, sz)
    t.updateMatrix()
    m.setMatrixAt(m.count, t.matrix)
    m.setColorAt(m.count++, typeof c === 'number' ? this.tint.setHex(c) : c)
  }
  commit() {
    const m = this.mesh
    m.visible = m.count !== 0
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
}
function bridge(k: Stage, g: Stampede) {
  const small = k.quality === 'low'
  const view = market(k, 'gate', g.ctx.level)
  const s = view.art
  k.scene.background = new T.Color(s.sky)
  k.scene.fog = new T.Fog(s.haze, 22, 55)
  const enamel = [0x91bbc8, 0x66b5af, 0xb68e95, 0x626ca5][s.index]
  const pearl = [0xf4e9d4, 0xe6f5cf, 0xffedc9, 0xcddcf4][s.index]
  const mat = new T.ShaderMaterial({
    uniforms: {
      shift: { value: 0 },
      rush: { value: 0 },
      p: { value: 0 },
      ice: { value: new T.Color(enamel).convertLinearToSRGB() },
      pearl: { value: new T.Color(pearl).convertLinearToSRGB() },
      mist: { value: new T.Color(s.haze).convertLinearToSRGB() },
    },
    vertexShader: `varying vec2 point;void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 point;uniform float shift,rush,p;uniform vec3 ice,pearl,mist;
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
       float horizon=smoothstep(-3.,28.,point.y);
       vec3 glaze=mix(ice,pearl,.81-.27*x*.33);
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
       gl_FragColor=vec4(mix(c,mist,horizon*.68),1.);
    }`,
  })
  const deck = new T.Mesh(new T.PlaneGeometry(6.82, 138), mat)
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
    mat.uniforms.shift.value = distance % 99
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

export function mount(g: Stampede, k: Stage): Board {
  const low = k.quality === 'low',
    hi = k.quality === 'high',
    random = rng(31)
  const maxCats = low ? 60 : hi ? 186 : 120,
    maxRats = low ? 100 : hi ? 220 : 160
  const city = bridge(k, g)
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
  const skin = new T.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x1e1911 })
  const lit = new T.MeshBasicMaterial({ toneMapped: false })
  const troops = new Instances(
    k,
    'gate:gold squad',
    k.cub?.(low ? 'tiny' : 'far') ?? kitten(low ? 'tiny' : 'far'),
    skin,
    maxCats + (low ? 4 : 12),
  )
  const vanguard = hi
    ? new Instances(k, 'gate:front kittens', k.cub?.('near') ?? kitten('near'), skin, 33)
    : undefined
  const rats = new Instances(
    k,
    'gate:red tide',
    hostile(k.geometry('enemy_rat_minion_rigged', true)),
    skin,
    maxRats + (low ? 4 : 12),
  )
  const shade = new Instances(
    k,
    'gate:occlusion',
    new T.CircleGeometry(1, low ? 5 : 9).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0x1e1034, transparent: true, opacity: 0.26, depthWrite: false }),
    maxCats + maxRats + 20,
  )
  const slab = new Instances(k, 'gate:speed bars', new T.BoxGeometry(), lit, 340)
  const blast = new Instances(k, 'gate:particles', new T.OctahedronGeometry(0.75, 0), lit, 210)
  const coins = new Instances(
    k,
    'gate:jackpot',
    k.geometry('prop_coin_star', !hi),
    new T.MeshPhongMaterial({ vertexColors: true, emissive: 0x6a3100, shininess: 63 }),
    low ? 14 : hi ? 86 : 41,
  )
  const spill = new Instances(
    k,
    'gate:gold rush',
    k.geometry('prop_coin_star', true),
    new T.MeshPhongMaterial({
      color: 0xffc311,
      emissive: 0x6f3200,
      shininess: 92,
      specular: 0xffed6b,
    }),
    low ? 29 : hi ? 135 : 79,
  )
  const box = new Instances(
    k,
    'gate:chest',
    k.geometry('prop_chest_gold', low),
    new T.MeshPhongMaterial({ vertexColors: true, emissive: 0x3b1a00, shininess: 70 }),
    3,
  )
  const actor = k.cat(),
    hero = actor.root
  field.add(hero)
  const tiger = hi ? new T.Mesh(k.cub?.('near') ?? kitten('near'), skin) : undefined
  if (tiger) {
    field.add(tiger)
    tiger.rotation.y = PI
  }
  const bosses = ['enemy_mecha_elite_rigged', 'enemy_demon_boss_rigged'].map((id) => {
    const m = low ? new T.Group() : k.model(id)
    if (low) m.add(new T.Mesh(k.geometry(id, true), skin))
    if (id.includes('demon')) {
      const headdress = new T.Mesh(k.geometry('prop_crown_imperial', low), k.mat(0xfed523, 'gold'))
      headdress.position.set(0.045, 0.885, 0.036)
      headdress.scale.setScalar(0.322)
      headdress.rotation.z = -0.087
      m.add(headdress)
      m.traverse((o) => {
        if (o instanceof T.Mesh && o !== headdress && 'color' in o.material) {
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
          }
        }
      })
    }
    m.visible = false
    field.add(m)
    return m
  })
  const pools = [troops, rats, shade, slab, blast, coins, spill, box]
  if (vanguard) pools.push(vanguard)
  for (const { mesh } of pools) field.add(mesh)
  const particles = Array.from({ length: max(217, maxRats) }, () => [
    random(),
    random(),
    random(),
    random(),
    random(),
  ])
  const follow = new Float32Array(29)
  const counts = new Float32Array(maxCats + 1).fill(-9)
  const dispersion = Array.from({ length: maxCats + 2 }, (_, i) => [
    Math.cos(i * 2.39996),
    Math.sin(i * 2.39996),
    random() * 2 * PI,
    random() * 0.14,
  ])
  const v = new T.Vector3()
  function proj(x: number, y: number, z: number): Point {
    return k.project(v.set(x * k.stretch, y, z))
  }
  let previous = 1,
    behind = 0,
    drift = 0
  const cone = new T.Vector3(),
    axis = new T.Vector3()
  const soloX = new Spring()
  const flares: number[][] = []
  const draw: Target[] = []
  const rowIndex = new Map(g.track.rows.map((a) => [a.id, a]))
  let rate = g.ctx.reduce ? 0.32 : 1
  function crowd(dt: number) {
    const clock = g.clock,
      center = heroAt(g),
      count = min(maxCats, max(0, g.cats - 1))
    const gain = Math.exp(-max(0, clock - g.lastUp) * 6)
    const bloat = 1 + gain * 0.21 * rate
    if (count > previous) for (let i = previous; i < count; i++) counts[i] = clock
    previous = count
    const offsetX = soloX.step(center, dt, 'camFollow')
    follow[0] = center
    for (let i = 1; i < follow.length; i++) follow[i] += clamp(dt * 62, 0, 0.84) * (follow[i - 1] - follow[i])
    const reach = 1 - smooth((count - 6) / 52)
    const width = min(2.64, 0.36 + sqrt(count) * 0.184)
    const radius = clamp(0.62 - sqrt(count) * 0.022, 0.31, 0.6) * bloat
    const flank = center * (1 - width * 0.238)
    for (let i = 0; i < count; i++) {
      const [a, b, spin, wobble] = dispersion[i],
        u = sqrt((i + 0.4) / count)
      const t = clock * 14 + spin,
        age = max(0, clock - counts[i]),
        swirl = 1 - smooth(age / 0.415)
      const depth = 1.17 + u * b * (1.36 - reach * 0.66) + sin(t * 0.28) * 0.057
      const trail = follow[clamp(Math.round(3 + depth * 6), 0, 28)]
      const h = xmix(flank, trail * (1 - width * 0.23), 0.63)
      const raw = h + a * u * width + sin(t * 0.53) * 0.047 + swirl * a * 0.35
      const x = clamp(raw, -3.124, 3.124),
        z = depth + reach * 0.21 + swirl * 0.39
      const y = 0.023 + abs(sin(t)) * 0.069 + swirl * (0.62 + wobble) * sin(PI * smooth(age / 0.43))
      const scale = radius * (1.02 + wobble) * max(0.06, smooth(age / 0.14))
      const squeeze = 1 + sin(age * 26) * Math.exp(-age * 5.8) * 0.44
      const formation = vanguard && i < 30 ? vanguard : troops
      formation.put(
        x,
        y,
        z,
        scale / sqrt(squeeze),
        scale * squeeze,
        scale * 0.92,
        i % 9 === 0 ? 0xffdc67 : 0xffffff,
        PI + clamp((trail - center) * 0.28, -0.55, 0.55) + 0.073 * cos(t * 0.5),
        0.097 * sin(t),
        -0.08 + 0.085 * sin(t),
      )
      if (!low || i % 2 === 0) shade.put(x, 0.011, z, scale * 0.54, 1, scale * 0.46)
    }
    // Leave the face in view for the first beat, then run into the scene.
    // One self-contained hero, including the real flapping cape and crown.
    const reveal = 1 - smooth((g.elapsed - 0.29) / 0.34)
    const end = g.phase === 'bonus'
    const leap = end ? Math.max(0, 1 - (clock - g.lastBoss) * 1.3) : 0
    actor.face(
      end
        ? 'throne_rain'
        : clock - g.lastLoss < 0.36
          ? 'panic_roll'
          : g.tier === 3
            ? 'berserk_redeye'
            : 'smirk_scheming',
    )
    actor.pose(clock, !g.started ? 'wave' : leap > 0 ? 'jump' : end ? 'happy' : 'run', 0.98)
    const leaderSize = (1.72 - min(1, count * 0.037) * 0.24 + 0.15 * leap) * bloat
    hero.rotation.set(
      -0.43 * reveal + 0.072 * (1 - reveal),
      PI * (1 - reveal) + clamp(g.steer.v * 0.055, -0.37, 0.37),
      clamp((g.steer.v || 0) * -0.028, -0.2, 0.2),
      'YXZ',
    )
    hero.position.set(center, 0.025 + 0.25 * sin(leap * PI), 0)
    hero.scale.setScalar(leaderSize / 3.15)
    shade.put(center, 0.026, 0, 0.55, 1, 0.44)
    if (tiger) {
      tiger.visible = g.tier === 3 || g.phase === 'bonus'
      const pos = center + (center > 0 ? -1 : 1) * 0.885
      tiger.rotation.z = sin(clock * 9) * 0.12
      tiger.position.set(pos, 0.074 + abs(sin(clock * 12)) * 0.07, 0.169)
      if (tiger.visible) shade.put(pos, 0.02, 0.169, 0.52, 1, 0.45)
    }
    if (g.shield > 0 || gain > 0.04 || g.rapid > 0)
      for (let j = 0; j < (low ? 8 : 22); j++) {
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
  function obstacles() {
    draw.length = 0
    for (const m of bosses) m.visible = false
    for (const a of g.track.rows) {
      if (a.done || g.time < a.born) continue
      const z = worldZ(a, g.time),
        x = laneAt(a, g.time) * lane
      if (z > 1.42 || z < -24) continue
      const q = clamp(1 - (g.clock - a.hit) / 0.12, 0, 1),
        scale = 0.05 + 0.95 * smooth((g.time - a.born) / 0.24)
      draw.push(a)
      if (a.kind === 'gate' || a.kind === 'wall') {
        const gold = a.kind === 'wall',
          red = !gold && a.hp > 0
        const w = gold ? 6.36 : 1.955,
          h = gold ? 2.12 : 1.065
        const tint = gold ? 0xff9921 : red ? 0xfd1349 : 0x03dfff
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
      } else if (a.kind === 'box') {
        const size = 1.59 * scale * (1 + 0.096 * q)
        box.put(
          x,
          0.105 + 0.09 * sin(g.clock * 5),
          z - q * 0.048,
          size,
          size,
          size,
          q > 0.76 ? 0xfffcea : 0xffffff,
          0.18 * sin(g.clock * 5),
          0.13 * q,
        )
        shade.put(x, 0.024, z, 0.89, 1, 0.63)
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
        const n = Math.min(maxRats, Math.ceil(a.hp))
        const hit = smooth((z + 3.9) / 3.9)
        const cx = xmix(x, heroAt(g), hit),
          hz = g.clock * 14
        const cols = min(10, max(3, Math.ceil(sqrt(n) * 0.87)))
        const step = min(0.61, (n > 55 ? 4.49 : 3.54) / cols)
        for (let j = 0; j < n; j++) {
          const row = Math.floor(j / cols),
            col = j % cols,
            angle = particles[j][0] * 6.28
          const u = clamp(
            cx +
              step *
                (col - (cols - 1) / 2 + sin(hz * 0.41 + angle) * 0.12 + 0.28 * (row % 2)) *
                (1 - 0.49 * hit),
            -3.1,
            3.1,
          )
          const v =
            z - 0.61 * row + 0.12 * sin(hz * 0.55 + angle) + 0.55 * hit + 0.24 * cos((col - cols / 2) * 0.68)
          const h = (0.53 + particles[j][1] * 0.105) * scale
          rats.put(
            u,
            0.057 + 0.112 * abs(cos(hz + angle)),
            v,
            h * 1.18,
            h,
            h * 0.6,
            j < 2 && q > 0.64 ? 0xfffbad : 0xffffff,
            0.18 * cos(hz * 0.54 + angle),
            sin(hz + angle) * 0.12,
          )
          if (!low || j % 2 === 0) shade.put(u, 0.015, v, 0.33, 1, 0.494)
        }
      } else {
        const epic = a.kind === 'boss',
          m = bosses[epic ? 1 : 0]
        const d = epic ? 3.63 : 2.32
        m.visible = true
        m.scale.setScalar(d * scale * (1 + 0.052 * q))
        const slam = epic && !g.ctx.reduce ? Math.exp(-Math.max(0, g.clock - g.lastStrike) * 8) : 0
        m.position.set(
          x + g.strikeLane * slam * 0.92,
          0.18 + 0.11 * sin(g.clock * 6),
          z - 0.125 * q + slam * 0.91,
        )
        m.rotation.x = slam * 0.27
        m.rotation.y = 0.154 * sin(g.clock * 4)
        m.rotation.z = sin(g.clock * 15) * q * 0.039
        if (!low)
          k.action(m, epic && (g.warning || g.clock - g.lastStrike < 0.26) ? 'Attack' : 'Run', 0.08, true)
        shade.put(x, 0.027, z, d * 0.67, 1, d * 0.36)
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
    flares.length = 0
    for (const shot of g.shots) {
      const a = rowIndex.get(shot.target),
        age = g.clock - shot.start,
        tier = shot.tier
      const x = shot.lane * lane
      const z = a ? Math.min(-1.12, worldZ(a, g.time)) : -19
      const travel = clamp(abs(z) / 49, 0.083, 0.265),
        f = clamp(age / travel, 0, 1)
      if (age > travel) continue
      const u = xmix(x, shot.end * lane, f)
      const count = [1, 2, 4, 5][tier],
        c = g.ctx.skin === 3 ? 0xffb81a : colors[tier]
      const yt = a?.kind === 'boss' ? 1.58 : 0.665
      for (let j = 0; j < count; j++) {
        const side = j - (count - 1) / 2
        const rot = shot.id * 0.85
        const drift = side * (0.371 + sin(f * 2.7 + rot) * 0.092)
        const sx = x + drift,
          dx = shot.end * lane + drift * (a?.kind === 'boss' ? 0.57 : 0.83)
        const w = [0.127, 0.115, 0.147, 0.183][tier],
          beam = abs(z) * f
        const length = min(beam, [0.61, 3.38, 2.34, 3.36][tier])
        const dz = z * f + length * 0.5 - 0.183
        const sy = 0.646 + sin(shot.id * 0.6 + j) * 0.085
        const py = xmix(sy, yt, f)
        cone.set(sx, sy, 0)
        axis.set(dx, yt, z).sub(cone).normalize()
        const yaw = Math.atan2(-axis.x, -axis.z),
          pitch = Math.asin(axis.y)
        const px = xmix(sx, dx, f) - axis.x * length * 0.5
        slab.put(px, py, dz, w, w, length, c, yaw, 0, pitch)
        if (!low) slab.put(px, py + 0.048, dz, w * 0.41, w * 0.49, length + 0.06, 0xfffaef, yaw, 0, pitch)
        blast.put(xmix(sx, dx, f), py, dz - length * 0.5, w * 1.62, w * 1.62, w * 2, 0xfff8aa)
        if (tier === 3 && !low)
          blast.put(
            u + sin(f * 13 + rot) * 0.62,
            py + 0.126 * sin(f * 22),
            z * f,
            0.11,
            0.148,
            0.26,
            0xffdd34,
          )
      }
      if (age < 0.068) flares.push([x, 1.05, -0.71, age])
    }
    for (const fx of g.shatters) {
      const t = g.clock - fx.t,
        epic = fx.kind === 'wall' || fx.kind === 'boss' || fx.kind === 'box'
      const flash = fx.kind === 'flash'
      const end = flash ? 0.24 : epic ? 0.98 : 0.56
      if (t > end) continue
      if (epic && !g.ctx.reduce) {
        // The initial shower follows a ballistic arc. At the apex the loot
        // folds into two streams converging on the moving lead cat.
        const cluster = fx.kind === 'wall' ? (low ? 14 : 42) : spill.limit
        for (let j = 0; j < cluster; j++) {
          const sample = particles[(j + fx.seed * 11) % particles.length]
          const age = t - sample[2] * 0.146
          if (age < 0) continue
          const life = 0.565 + sample[4] * 0.31
          const r = age / life
          if (r >= 1) continue
          const direction = j % 2 === 0 ? 1 : -1,
            fold = smooth((r - 0.34) / 0.66)
          const x = fx.x * lane + direction * (0.24 + sample[0] * 5.95) * r
          const y = 0.77 + (2.1 + sample[1] * 2.83) * 4 * r * (1 - r)
          const z = fx.z + (3 + sample[3] * 6) * r
          const size = (0.23 + 0.34 * sample[1]) * min(1, r * 10, (1 - r) * 6)
          spill.put(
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
      if (!g.ctx.reduce && (fx.kind === 'crowd' || (fx.kind === 'cats' && fx.loss))) {
        const launch = fx.kind === 'cats' ? troops : rats
        const count = low ? 4 : 10
        for (let j = 0; j < count; j++) {
          const [rnd, h, v, twist, w] = particles[(j + fx.seed * 7) % particles.length]
          const r = clamp(t / (0.43 + 0.14 * rnd), 0, 1)
          const sign = j % 2 ? 1 : -1
          const x = fx.x * lane + sign * r * (2.4 + rnd * 4),
            y = 0.15 + 4 * r * (1 - r) * (1.34 + h * 3.67),
            z = fx.z + r * (6 * v - 3)
          const s = (0.29 + 0.16 * w) * (1 - r ** 3)
          launch.put(x, y, z, s, s, s * 0.84, 0xffffff, twist + r * 8, r * 12, r * 8 * sign)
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
        if (epic && i % 2 === 0)
          coins.put(x, y, z, size * 2, size * 2, size * 2, 0xffed8c, 17 * t + a * 6, s * 6)
        else if (flash) blast.put(x, y, z, 0.065, size, 0.122, 0xffe85a, 0, r * 7)
        else
          slab.put(
            x,
            y,
            z,
            size * 1.57,
            size * 0.784,
            size,
            epic
              ? i % 3
                ? 0xffc304
                : 0xff6412
              : fx.kind === 'gate'
                ? i % 3
                  ? 0x02daff
                  : 0xe5feff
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
    for (const p of pools) p.mesh.count = 0
    const b = g.phase === 'bonus',
      rush = Math.exp(-max(0, g.clock - g.lastUp) * 6.8)
    const step = fast.step((rush * 0.46 + (b ? 1 : 0)) * rate, dt, 'camFovKick')
    const bank = turn.step(g.x, dt, 'camFollow')
    const kick = zoom.step((g.phase === 'boss' ? 1 : 0) * rate, dt, 'camFollow')
    const f = 1250 - 72 * step + kick * 69
    cam.aspect = k.width / k.height
    cam.fov = (2 * Math.atan((k.height * 0.5) / f) * 180) / PI
    cam.position.set(0.24 * bank * k.stretch, 8.87 - 0.51 * step - kick * 0.8, 8.66 + kick * 0.76)
    cam.rotation.set(-0.64 + 0.047 * step + 0.079 * kick, -0.009 * bank, -0.009 * bank * rate, 'YXZ')
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    if (g.started) drift += dt * (b ? 10 : 5.9)
    city(drift, b)
    crowd(dt)
    obstacles()
    stream()
    for (const p of pools) p.commit()
    behind += clamp(dt * 4, 0, 1) * (g.hp / g.track.boss.max - behind)
  }
  function hud(c: Canvas, time: number) {
    const now = g.clock,
      clock = g.time
    for (let i = draw.length - 1; i >= 0; i--) {
      const a = draw[i]
      const x = laneAt(a, clock) * lane,
        z = worldZ(a, clock)
      const p = proj(x, 0, z),
        flash = clamp(1 - (now - a.hit) / 0.13, 0, 1)
      const delta = abs(p.x - proj(x + 1, 0, z).x)
      if (p.y < 119 || p.y > 948) continue
      if (a.kind === 'wall' || a.kind === 'gate') {
        const gold = a.kind === 'wall'
        const q = proj(x, gold ? 2.12 : 1.065, z)
        const h = max(gold ? 93 : 46, p.y - q.y)
        const label = a.hp > 0 && !gold ? '−' + Math.ceil(a.hp) : (a.multi || gold ? '×' : '+') + a.value
        if (!gold && p.y < 179) continue
        const limited = !gold && a.max === 0 && a.at > 3 ? min(h, delta * 0.824) : h
        panelGate(c, label, p.x, p.y, delta * (gold ? 6.24 : 1.934), limited, a.hp > 0, flash, gold)
      } else if (a.kind === 'box' || a.kind === 'elite' || a.kind === 'crowd') {
        const chest = a.kind === 'box',
          elite = a.kind === 'elite'
        const high = chest ? 1.95 : elite ? 2.76 : 1.43
        const q = proj(x, high, z)
        const w = clamp(delta * (elite ? 2.54 : chest ? 1.38 : 1.56), 61, 199),
          sz = clamp(w * 0.32, 26, 56)
        const y = max(151, q.y)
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
          text(c, 'LV.' + a.tier, p.x, y - sz * 0.85, sz * 0.63, '#ffe835', ink, 4)
        }
        if (elite || chest) bar(c, p.x, y + sz * 0.7, w, 15, a.hp / a.max, chest ? '#ffdb1d' : '#fe1934')
        if (!chest) rect(c, p.x - w * 0.58, y - sz * 0.64, w * 1.16, sz * 1.29, 28, '#e8062d', '#770834', 3)
        text(
          c,
          Math.ceil(a.hp),
          p.x,
          y,
          sz * (1 + flash * 0.18),
          '#fff',
          chest ? '#522115' : '#92032c',
          4,
          w * 0.98,
        )
        if (g.focus === a && now - a.hit < 0.18) bracket(c, p.x, p.y - delta * 0.61, now, '#fff0ac')
      }
    }
    for (const [x, y, z, age] of flares) {
      const p = proj(x, y, z)
      image(c, 'vfx_muzzle_flash', p.x, p.y, 146 + g.tier * 21, undefined, now * 29, 0.96 - age * 8)
    }
    if (g.phase !== 'bonus' && g.started && g.tier > 0 && !g.ctx.reduce) {
      const a = g.focus,
        tail = proj(heroAt(g), 1.05, -0.7)
      const reach = a ? worldZ(a, clock) : -13
      const impact = proj((a ? laneAt(a, clock) : g.x) * lane, 1.1, reach)
      if (impact.y < tail.y - 87) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const gap = now - g.lastFire
        const p = clamp(1 - gap * 9, 0, 1)
        for (let j = 0; j < g.tier + 1; j++) {
          const side = j - g.tier * 0.5
          c.globalAlpha = 0.18 + 0.168 * p
          const x = tail.x + side * 22,
            tx = impact.x + side * 12
          const grad = c.createLinearGradient(x, tail.y, tx, impact.y)
          grad.addColorStop(0, glow[g.tier])
          grad.addColorStop(0.68, glow[g.tier])
          grad.addColorStop(1, glow[g.tier] + '22')
          c.lineCap = 'round'
          c.strokeStyle = grad
          c.lineWidth = 7 + g.tier
          c.beginPath()
          c.moveTo(x, tail.y)
          c.lineTo(tx, impact.y)
          c.stroke()
        }
        c.restore()
      }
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
      image(c, 'vfx_circle_halo_ring', shieldPoint.x, shieldPoint.y, radius * 2.24, undefined, now * 2, 0.64)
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
        c.fillStyle = g.warning ? 'rgba(255,8,29,' + (0.15 + 0.19 * t) + ')' : '#ff602dad'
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
        const center = proj(x, 0, -1.36)
        if (g.warning) {
          const q = 1 + 0.11 * sin(t * 13)
          disc(c, center.x, center.y, 42 * q, '#f01b3a', '#fff', 5)
          text(c, '!', center.x, center.y, 57 * q, '#fff', ink, 4)
          if (abs(g.x - g.strikeLane) < 0.48) {
            const dir = g.strikeLane <= 0 ? 1 : -1
            arrow(c, center.x + dir * 65, center.y, center.x + dir * (147 + t * 21), center.y, '#fff75f', 11)
          }
        } else {
          image(c, 'vfx_spark_lightning_b', center.x, center.y - 130, 294, 529, 0, clamp(1 - hit * 4, 0, 1))
        }
      }
      const boss = g.track.boss,
        z = worldZ(boss, g.time),
        point = proj(0, 1.67, z)
      if (now - boss.hit < 0.04)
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
      if (g.charged || now - g.armorHit < 0.23) {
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
      rect(c, 84, 134, 552, 52, 18, '#370536', '#fff7be', 3)
      bar(c, 360, 159, 534, 36, max(behind, g.hp / boss.max), '#ffe66b')
      const w = (g.hp / boss.max) * 527
      rect(c, 97, 145, w, 28, 13, '#ff163d')
      if (g.charged) rect(c, 97 + g.strength * 527, 145, max(0, w - g.strength * 527), 28, 8, '#1aaff4')
      for (let n = 1; n < 12; n++) line(c, 96 + n * 44, 146, 96 + n * 44, 171, '#5f052389', 3)
      text(c, 'BOSS  ' + Math.ceil(g.hp), 360, 157, 36, 'white', ink, 4)
      for (const s of [-1, 1]) star(c, 360 + s * 277, 157, 28, '#ffbc08', 5, now * s)
    }
    if (now - g.lastBlast < 0.47) {
      for (let n = 0; n < 9; n++)
        image(
          c,
          'vfx_spark_lightning_b',
          70 + n * 72,
          320 + sin(n * 18) * 125,
          271,
          660,
          sin(n * 26) * 0.32,
          0.98 - (now - g.lastBlast) * 2,
        )
    }
    const p = proj(heroAt(g), 1.58, 0)
    const laneOverlap = draw.some(
      (a) => a.kind === 'gate' && a.at - clock < 0.716 && abs(laneAt(a, clock) - g.x) < 0.55,
    )
    const cx = clamp(p.x + (laneOverlap ? (p.x > 360 ? -162 : 162) : 0), 81, 639),
      y = clamp(p.y - 99, 538, 661)
    const expand = 1 + Math.exp(-max(0, now - g.lastUp) * 10) * 0.24
    const fill = g.shield > 0 ? '#ffc308' : now - g.lastLoss < 0.37 ? '#ff3342' : '#04cb8a'
    const w = (g.cats < 10 ? 82 : g.cats < 100 ? 114 : 151) * expand
    rect(c, cx - w * 0.5, y - 31, w, 66, 31, fill, '#093450', 5)
    line(c, cx - w * 0.29, y - 25, cx + w * 0.29, y - 25, '#eeffb894', 4)
    text(c, g.cats, cx, y, 54 * expand, '#fffde9', '#064f53', 3.5, w * 0.87)
    if (g.phase !== 'bonus') {
      rect(c, 28, 954, 132, 53, 15, '#191334dc', '#fff5c8', 3)
      text(c, 'LV.' + (g.tier + 1), 93, 978, 35, glow[g.tier], ink, 3, 111)
      for (let i = 0; i < 4; i++) rect(c, 31 + i * 33, 1007, 27, 9, 3, i <= g.tier ? glow[g.tier] : '#171831')
      if (g.rapid > 0) text(c, Math.ceil(g.rapid) + 's', 91, 935, 27, '#fff', ink, 4)
    }
    if (!g.started || (g.elapsed < 1.55 && g.track.tutorial && abs(g.x) < 0.05)) {
      const x = 360 + sin(now * 3) * 121
      arrow(c, 384, 959, 536, 959, '#fff', 10)
      arrow(c, 336, 959, 184, 959, '#fff', 10)
      disc(c, x, 959, 32, '#ffffff77', 'white', 4)
      disc(c, x, 959, 18, '#ffe675', ink, 3)
      viralText(c, g.started ? g.ctx.ui.aim : g.ctx.ui.tapToStart, 360, 1017, 44)
    } else if (g.combo >= 3 && now - g.lastCombo < 1.21) {
      c.save()
      c.translate(590, 925)
      c.rotate(-0.14)
      viralText(c, g.combo + ' HIT', 0, 0, 51, '#fff8a5', '#ff991a', 194)
      c.restore()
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
    dispose() {
      g.targetPoint = undefined
    },
  }
}
export function lite(g: Stampede, c: Canvas, t: number) {
  const now = g.ctx.reduce ? 0 : t
  c.save()
  palace(g, c, now)
  const mark = 360 + g.strikeLane * 210
  if (g.warning || (g.phase === 'boss' && g.clock - g.lastStrike < 0.18)) {
    const pulse = sin(now * 14)
    rect(c, mark - 98, 566, 196, 399, 23, 'rgba(255,10,46,' + (0.34 + 0.09 * pulse) + ')', '#ff2351', 5)
    const dir = g.strikeLane <= 0 ? 1 : -1
    disc(c, mark, 622, 32 + pulse * 3, '#fa2641', '#fff4ca', 4)
    text(c, '!', mark, 621, 48, '#fff', ink, 3)
    arrow(c, mark + dir * 48, 622, mark + dir * 120, 622, '#ffed51', 8)
  }
  for (let i = g.track.rows.length - 1; i >= 0; i--) {
    const a = g.track.rows[i]
    if (a.done || a.born > g.time) continue
    const y = 811 + worldZ(a, g.time) * 36
    const x = 360 + laneAt(a, g.time) * (126 + y * 0.109)
    if (y < 120 || y > 995) continue
    if (a.kind === 'wall' || a.kind === 'gate')
      panelGate(
        c,
        (a.multi || a.kind === 'wall' ? '×' : a.hp > 0 ? '−' : '+') +
          Math.ceil(a.kind === 'gate' && a.hp ? a.hp : a.value),
        x,
        y,
        a.kind === 'wall' ? 560 : 169,
        82,
        !!a.hp,
        0,
        a.kind === 'wall',
      )
    else {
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
          const r = 17,
            u = x + ((j % 7) - 3) * 37 + sin(now * 8 + j) * 4
          const v = y - 32 - Math.floor(j / 7) * 33 + cos(now * 6 + j) * 3
          for (const d of [-1, 1]) disc(c, u + r * d * 0.67, v - r * 0.71, r * 0.49, '#ec2556', ink, 2)
          disc(c, u, v, r, '#dc1747', ink, 3)
          for (const d of [-1, 1]) line(c, u + d * 3, v - 1, u + d * 9, v - 5, '#fff1a6', 3)
        }
      } else guardian(c, x, y - size, size, now, g.clock - a.hit < 0.065)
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
      const u = clamp((g.clock - shot.start) / 0.197, 0, 1)
      if (u >= 1) continue
      const foe = g.track.rows[shot.target]
      const y = foe ? Math.max(151, 764 + worldZ(foe, g.time) * 36) : 145
      const dx = 360 + shot.end * (126 + y * 0.109) - x
      const at = x + dx * u,
        v = 766 + (y - 766) * u
      if (!g.ctx.reduce) line(c, at - dx * 0.063, v + 23, at, v, glow[shot.tier], 9)
      disc(c, at, v, 8 + shot.tier * 1.4, glow[shot.tier], '#fff', 2)
    }
  parade(g, c, x, now)
  const labelX = clamp(
    x +
      (g.track.rows.some(
        (a) => !a.done && a.kind === 'gate' && a.at - g.time < 0.69 && abs(laneAt(a, g.time) - g.x) < 0.55,
      )
        ? x > 360
          ? -137
          : 137
        : 0),
    82,
    638,
  )
  const w = g.cats > 99 ? 142 : g.cats > 9 ? 103 : 77
  rect(c, labelX - w / 2, 650, w, 57, 27, g.shield > 0 ? '#e4a51a' : '#01b985', '#123b55', 4)
  text(c, g.cats, labelX, 676, 46, '#fff', '#064f53', 3)
  if (!g.started) viralText(c, g.ctx.ui.tapToStart, 360, 1008, 44)
  c.restore()
}
