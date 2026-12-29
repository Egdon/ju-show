import { harborShader } from './grade'
import * as T from 'three'
import type { Stage } from '../../core/types'
import { commitInstances, stampYXZ } from '../../world/instances'
import type { Bus } from './index'
import { colors, models } from './level'
import { PI, clamp, type Seat } from './space'
import { blankPose, flyer, vehicle, type Pose } from './motion'
import { roadbed } from './street'
import { landscape } from './landscape'
import { seasonFor } from '../../core/config'
import { distantPlush, pigment, plush } from './plush'
import { ferryPose, lanternFerry, lotus } from './ferry'

// glTF vertex colors are linear, sampled from the Kenney palette by the
// asset pipeline. Keep trim, glass, wheels and lights separate from the paint
// so a blue car never gets blue tires or an unreadably dark windshield.
function paintGeometry(source: T.BufferGeometry, type: number) {
  const geometry = source.clone()
  // BufferGeometry.copy aliases userData. This transformed buffer belongs
  // to the board, unlike the immutable shared source in AssetBank.
  geometry.userData = {}
  geometry.computeBoundingBox()
  const extent = geometry.boundingBox!.getSize(new T.Vector3())
  // Design coordinates on the original roof and bonnet. This also bakes
  // the inverse-transpose adjustment for nonuniform scale into the normals.
  geometry.scale(1 / Math.max(0.01, extent.x), 1, 1 / Math.max(0.01, extent.z))
  const original = source.getAttribute('color')
  const point = geometry.getAttribute('position')
  const colors = new Float32Array(point.count * 4),
    shade = new T.Color()
  for (let i = 0; i < point.count; i++) {
    if (original) shade.setRGB(original.getX(i), original.getY(i), original.getZ(i))
    else shade.setRGB(1, 1, 1)
    const { r, g, b } = shade
    const luminous = Math.max(r, g, b)
    const x = Math.abs(point.getX(i)),
      y = point.getY(i),
      z = point.getZ(i)
    let finish = 0
    if (type === 4 && y > 0.89) {
      shade.setRGB(0.96, 0.98, 1)
      finish = 1
    } else if (y > 0.52 && y < 0.98 && b > 0.8 && Math.abs(r - g) < 0.3 && Math.abs(z) < 0.36) {
      finish = 2
      shade.setRGB(0.048, 0.13, 0.27)
    } else if (luminous < 0.089) {
      shade.setRGB(0.016, 0.024, 0.045)
    } else if (luminous < 0.38 && b > Math.max(r, g) && !(type === 4 && y > 0.39)) {
      shade.setRGB(0.042, 0.075, 0.145)
    } else if (y < 0.63 && Math.abs(z) > 0.405 && x > 0.15 && b > 0.71) {
      shade.setRGB(0.52, 0.68, 0.83)
    } else {
      finish = 1
      shade.setScalar(0.81 + Math.min(0.28, luminous * 0.37))
    }
    shade.toArray(colors, i * 4)
    // Reuse the fourth component so instances stay within eight vertex
    // attribute slots, including the model matrix and individual tint.
    colors[4 * i + 3] = type * 10 + finish
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 4))
  return geometry
}

function candy(k: Stage) {
  const caps = colors.slice(0, 5).map((h) => (k.mat(h, 'gloss') as T.MeshMatcapMaterial).matcap)
  const coated = caps.every((map) => map?.isTexture)
  const uniforms: Record<string, { value: T.Texture | number }> = { seconds: { value: 0 } }
  if (coated) caps.forEach((map, i) => (uniforms['cap' + i] = { value: map! }))
  return new T.ShaderMaterial({
    uniforms,
    vertexColors: true,
    vertexShader: `
      varying vec4 vSurface;
      varying vec3 vNormalView;
      varying vec3 vTint;
      varying vec3 vCar;
      varying float vOffset;
      void main(){
        mat3 axes=mat3(instanceMatrix);
        vec3 worldNormal=axes*(normal/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
        vNormalView=normalize(normalMatrix*worldNormal);
        vSurface=color;
        vTint=instanceColor;
        vCar=position;
        vOffset=instanceMatrix[3].x*.0012+instanceMatrix[3].z*.0005;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec4 vSurface;
      varying vec3 vNormalView;
      varying vec3 vTint;
      varying vec3 vCar;
      varying float vOffset;
      uniform float seconds;
      ${coated ? 'uniform sampler2D cap0,cap1,cap2,cap3,cap4;' : ''}
      void main(){
        vec3 n=normalize(vNormalView);
        vec3 l=normalize(vec3(-.64,.7,.86));
        float key=max(0.,dot(l,n));
        float rim=pow(1.-max(0.,n.z),3.);
        float spec=pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),26.);
        float kind=floor((vSurface.a+.01)*.1);
        float trim=vSurface.a-10.*kind;
        vec3 dye=vTint;
        ${
          coated
            ? `
          vec2 capUV=n.xy*.488+.5;
          vec3 enamel;
          if(dye.r>.65&&dye.g>.34)enamel=texture2D(cap2,capUV).rgb;
          else if(dye.r>.65)enamel=texture2D(cap0,capUV).rgb;
          else if(dye.g>.43)enamel=texture2D(cap3,capUV).rgb;
          else if(dye.b>.64&&dye.r>.18)enamel=texture2D(cap4,capUV).rgb;
          else enamel=texture2D(cap1,capUV).rgb;
          if(max(dye.r,max(dye.g,dye.b))>.5){
            dye=dye*(.76+.25*max(enamel.r,max(enamel.g,enamel.b)))+.115*enamel;
          }
        `
            : ''
        }
        float coat=1.-smoothstep(.30,.66,abs(trim-1.));
        vec3 paint=vSurface.rgb*mix(vec3(1.),dye,coat);
        vec3 color=paint*(.35+.88*key+.06*n.y);
        color+=vec3(.9,.97,1.)*(.37*spec+.1*rim);
        if(kind<4.9){
          float u=vCar.x,v=vCar.z,h=vCar.y,x=abs(u);
          bool van=kind>2.5&&kind<3.5;
          // A compact car can share a vertex across roof and windshield.
          // Author the glass boundary in body space to keep paint solid.
          bool glass=x>.308&&x<.429&&h>.648&&h<.872&&v>-.245&&v<.146&&(!van||v>.08);
          if(h>.51&&x<.465){
            float dome=1.-.25*smoothstep(.19,.44,x);
            color=dye*(.52+.54*key+.11*n.y)*dome;
            color+=vec3(.86,.93,1.)*(.17*spec+.047*rim);
            coat=1.;
          }
          float windshield=van?.266:.126;
          bool front=x<.355&&h>.52&&v>windshield&&v<windshield+.117;
          bool rear=!van&&x<.313&&h>.62&&v<-.291&&v>-.36;
          float reflection=u-.51*v;
          float stripe=1.-smoothstep(.048,.059,abs(reflection+.14));
          float slash=1.-smoothstep(.014,.023,abs(reflection+.045));
          if(kind>3.5&&h>.912&&v>-.008&&v<.073&&x<.22){
            color=u<0.?vec3(1.,.065,.08):vec3(.07,.24,1.);
            if(x<.055)color=vec3(.035,.065,.12);
            else color+=.31*max(0.,sin(seconds*13.+sign(u)*1.57));
          }else if(front||rear||glass){
            float k=clamp((v-windshield)*8.+.22,0.,1.);
            color=mix(vec3(.026,.06,.135),vec3(.065,.205,.385),k);
            color+=vec3(.15,.255,.295)*(.81*stripe+.69*slash);
            if(x>.325)color*=.57;
          }else if(coat>.3){
            // Clear-coat reflections and thin raised body seams identify
            // the curved shoulder, even with an almost flat roof mesh.
            float band=1.-smoothstep(.0,.05,abs(x-.276));
            float sweep=fract(seconds*.27+vOffset)*4.2-1.85;
            float shimmer=1.-smoothstep(.025,.135,abs(reflection-sweep));
            float bright=band*smoothstep(.62,.9,h)*.21;
            color*=.79+.27*smoothstep(.42,.93,h)+.14*(.28-u);
            color+=vec3(.80,.92,1.)*(bright+shimmer*.18+.04*stripe);
          }
          if(h>.40&&h<.73&&abs(v)>.39){
            vec2 localLight=vec2((x-.275)*11.,(abs(v)-.442)*29.);
            float edge=length(max(abs(localLight)-vec2(.58,.45),0.));
            vec3 lamp=v>.0?vec3(1.,.97,.64):vec3(1.,.038,.01);
            color=mix(color,lamp,1.-smoothstep(.28,.46,edge));
          }
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

interface Pool {
  mesh: T.InstancedMesh
  dx: number
  dz: number
  triangles: number
}
export function createScene(bus: Bus, k: Stage) {
  k.angle(0, 53, 2960)
  const art = seasonFor(bus.ctx.level)
  k.scene.background = new T.Color(art.water)
  k.scene.fog = null
  const scratch = new T.Vector3(),
    anchor = new T.Vector3(),
    front = new T.Vector3(),
    side = new T.Vector3()
  const swatch = new T.Color()
  const pools: Pool[] = []
  // A semantic slot owns one immutable buffer. A different view, season
  // or city replaces that slot, so repeated runs cannot accumulate levels.
  const fixture = (id: string, version: string, build: () => T.BufferGeometry) =>
    k.fixture?.('bus/' + id, version, build) ?? build()
  const viewport = [k.width, k.height, k.stretch, art.index].join('/')
  const colorsByName = new Map<string, T.Color>()
  const tint = (key: string) => {
    let value = colorsByName.get(key)
    if (value === undefined) {
      value = new T.Color(key)
      colorsByName.set(key, value)
    }
    return value
  }

  const pool = (geometry: T.BufferGeometry, material: T.Material, count: number, tinted = true): Pool => {
    const mesh = new T.InstancedMesh(geometry, material, Math.max(count, 1))
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if (tinted) {
      mesh.setColorAt(0, swatch)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    }
    mesh.frustumCulled = false
    mesh.count = 0
    k.group.add(mesh)
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    geometry.boundingBox!.getSize(scratch)
    const group = {
      mesh,
      dx: Math.max(scratch.x, 0.01),
      dz: Math.max(scratch.z, 0.01),
      triangles: (geometry.index?.count ?? geometry.getAttribute('position').count) / 3,
    }
    pools.push(group)
    return group
  }
  // The lot camera is fixed until a resize remounts it. Rays at a common
  // clip depth form an affine basis, so each passenger needs just a plane
  // intersection instead of four pairs of inverse matrix products.
  const eye = k.camera.position
  const ray = (x: number, y: number) => new T.Vector3(x, y, 0).unproject(k.camera).sub(eye)
  const centerRay = ray(0, 0)
  const acrossRay = ray(1, 0).sub(centerRay).multiplyScalar((2 * k.stretch) / k.width)
  const downRay = ray(0, -1).sub(centerRay).multiplyScalar(2 / k.height)
  function ground(x: number, y: number, altitude: number, to: T.Vector3) {
    to.copy(centerRay).addScaledVector(acrossRay, x - 360).addScaledVector(downRay, y - 640)
    return to.multiplyScalar((altitude - eye.y) / to.y).add(eye)
  }
  const deck = fixture('road', viewport + '/' + bus.city.key, () => {
    const wide = k.width > 744 * k.stretch
    // Count the exact painted quads before allocating the four output
    // channels. Avoid a second JS-number mesh and per-corner arrays.
    let count = 0
    roadbed(bus, () => count++, wide)
    const positions = new Float32Array(count * 12),
      rgb = new Float32Array(count * 12),
      screen = new Float32Array(count * 8),
      indices = new Uint16Array(count * 6)
    let vertex = 0,
      index = 0
    function point(x: number, y: number, color: T.Color) {
      const offset = vertex * 3
      const p = ground(x, y, 0, scratch)
      positions[offset] = p.x
      positions[offset + 1] = p.y
      positions[offset + 2] = p.z
      screen[2 * vertex] = x
      screen[2 * vertex + 1] = y
      color.toArray(rgb, offset)
      vertex++
    }
    roadbed(
      bus,
      (color, ax, ay, bx, by, cx, cy, dx, dy) => {
        const i = vertex,
          c = tint(color)
        point(ax, ay, c)
        point(bx, by, c)
        point(cx, cy, c)
        point(dx, dy, c)
        indices[index++] = i
        indices[index++] = i + 1
        indices[index++] = i + 2
        indices[index++] = i
        indices[index++] = i + 2
        indices[index++] = i + 3
      },
      wide,
    )
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(positions, 3))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.setAttribute('uv', new T.BufferAttribute(screen, 2))
    g.setIndex(new T.BufferAttribute(indices, 1))
    return g
  })
  const paving = new T.ShaderMaterial({
    vertexColors: true,
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
    toneMapped: false,
    uniforms: {
      seconds: { value: 0 },
      clearance: { value: 0 },
      night: { value: art.night ? 1 : 0 },
      season: { value: art.index },
    },
    vertexShader: `
      varying vec2 design;
      varying vec3 pigment;
      void main(){
        design=uv;
        pigment=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 design;
      varying vec3 pigment;
      uniform float seconds;
      uniform float clearance;
      uniform float night;
      uniform float season;
      ${harborShader}
      void main(){
        vec2 p=design;
        vec3 ink=pigment;
        if(p.y>578.&&p.y<1048.){
          float edge=min(min(abs(p.x-22.),abs(698.-p.x)),min(p.y-578.,1048.-p.y));
          float shade=1.-smoothstep(0.,25.,edge);
          float spot=1.-smoothstep(10.,440.,length(p-vec2(293.,776.)));
          float bounce=smoothstep(.90,1.,sin((p.y-p.x*.56)*.023))*.026;
          ink*=.8+.34*spot-.33*shade+bounce;
          if(p.x<0.||p.x>720.){
            ink*=1.04+.07*sin(p.y*.16+seconds*2.+sin(p.x*.03));
          }
          if(clearance>.0){
            float radius=length((p-vec2(360.,819.))*vec2(1.,1.19));
            float ring=1.-smoothstep(1.,18.,abs(radius-132.));
            ink+=vec3(.45,.27,.014)*clearance*ring*(.73+.27*cos(5.*seconds));
            float gold=step(ink.r,.73)*step(.415,ink.r)*step(ink.r,ink.g);
            ink=mix(ink,vec3(1.,.66,.115),gold*clearance*(1.-smoothstep(92.,112.,radius)));
          }
        } else if(p.y<375.){
          float wave=.054*sin(p.x*.028+p.y*.041+seconds);
          float beam=pow(max(0.,sin(p.y*.117+sin(p.x*.038+seconds)+seconds)),8.);
          ink*=.96+wave+.095*cos(p.x*.011);
          float canal=step(ink.r+.08,ink.b)*step(ink.r+.05,ink.g);
          ink+=vec3(.036,.083,.1)*beam*canal;
          if(night>.5){
            float aurora=.5+.5*sin(p.x*.035+sin(p.y*.01)-seconds*.74);
            ink+=vec3(.034,.18,.067)*aurora*canal;
          }
          if(season>1.5){
            float lamps=pow(max(0.,cos(p.x*.039)),8.)*smoothstep(295.,355.,p.y);
            ink+=vec3(.38,.17,.018)*lamps*canal;
          }
        } else {
          ink*=.93+.16*cos((p.y-470.)*.022);
        }
        if(p.y<375.||p.x<0.||p.x>720.){
          float depth=17.+45.*clamp((375.-p.y)/545.,0.,1.);
          ink=harborColor(ink,depth,night);
        }
        gl_FragColor=vec4(ink,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const terrain = new T.Mesh(deck, paving)
  terrain.renderOrder = -90
  k.group.add(terrain)
  const low = k.quality === 'low',
    medium = k.quality === 'med'
  const shell = candy(k)
  // Even a 52-car lot keeps all five real silhouettes. Roof details and
  // windows are authored in the candy shader, so a compact chassis suffices.

  const cars = models.map((id, i) =>
    pool(
      fixture(id, '', () => paintGeometry(k.geometry(id, true), i)),
      shell,
      bus.rides.filter((r) => r.car.type === i).length,
    ),
  )
  const fur = plush(),
    distantKit = distantPlush()
  const distant = pool(distantKit.geometry, distantKit.material, bus.queue.length)
  distant.mesh.name = 'Pocket kittens'
  const tier = (detail: 'tiny' | 'far' | 'near') => {
    if (!k.cub) return distant
    const mesh = pool(
      fixture('fur/' + detail, '', () => pigment(k.cub!(detail, true))),
      fur,
      bus.queue.length,
    )
    mesh.mesh.name = 'Kittens ' + detail
    return mesh
  }
  const small = tier('tiny')
  const mid = tier('far')
  const close = low ? mid : tier('near')
  // All tiers include the convex pocket kitten as the last resort.
  // Costs below are upgrades relative to the previous level of detail.
  const stepSmall = small.triangles - distant.triangles
  const stepMid = mid.triangles - small.triangles
  const stepNear = close.triangles - mid.triangles
  const stepHead = close.triangles - distant.triangles
  const shadeShape = new T.PlaneGeometry(1, 1).rotateX(-PI * 0.5)
  const shadeMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 shadowUV;
      void main(){
        shadowUV=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 shadowUV;
      void main(){
        vec2 box=abs(shadowUV);
        float alpha=1.-smoothstep(.06,.96,dot(box*box,box*box));
        gl_FragColor=vec4(.014,.009,.042,.51*alpha);
        #include <colorspace_fragment>
      }`,
  })
  const shadows = pool(shadeShape, shadeMaterial, bus.queue.length + bus.rides.length, false)
  const scenery = new T.Mesh(
    fixture('shore', viewport + '/' + k.quality, () => landscape(low, ground, art, medium, k.stretch)),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  k.group.add(scenery)
  const feature = String(art.index) + (low || medium ? 'coarse' : 'fine')
  const ferry = lanternFerry(low || medium, art, (make) => fixture('carp', feature, make))
  const flower = lotus(low || medium, art, (make) => fixture('lotus', feature, make))
  k.group.add(ferry, flower)
  const fixedCost =
    deck.index!.count / 3 +
    scenery.geometry.getAttribute('position').count / 3 +
    (ferry.geometry.index!.count + flower.geometry.index!.count) / 3
  const budget = { low: 24550, med: 39550, high: 59550 }[k.quality]
  let head = 0,
    mediumEnd = 0,
    smallEnd = 0
  function allocateCrowd(count: number) {
    // Account for every rider and every shadow, including moving cars and
    // cars emerging from a garage before the previous vehicle has landed.
    let available = budget - fixedCost - count * (distant.triangles + 2)
    for (const car of cars) available -= car.mesh.count * (car.triangles + 2)
    function upgrade(n: number, extra: number) {
      if (!extra) return n
      const upgraded = Math.min(n, Math.max(0, Math.floor(available / extra)))
      available -= upgraded * extra
      return upgraded
    }
    // Flying cats and the front rows always get the first claim. Upgrade
    // the remainder one tier at a time, preserving a full, contiguous queue.
    head = upgrade(Math.min(medium ? 5 : 10, count), stepHead)
    smallEnd = head + upgrade(count - head, stepSmall)
    mediumEnd = head + upgrade(smallEnd - head, stepMid)
    head += upgrade(mediumEnd - head, stepNear)
  }
  function passenger(rank: number) {
    return rank < head ? close : rank < mediumEnd ? mid : rank < smallEnd ? small : distant
  }
  const ferryAnchor = new T.Vector3(),
    ferryUnit = new T.Vector3()
  const floatFerry = (t: number) => {
    const p = ferryPose(bus.progress, t)
    // Recess the fish beneath the quay, independent of animation and
    // camera stretch. Foreground passengers always win the depth test.
    const altitude = -72 - 4 * p.sail
    ground(p.x, p.y, altitude, ferryAnchor)
    const unit = ground(p.x + 1, p.y, altitude, ferryUnit).distanceTo(ferryAnchor)
    ferry.position.copy(ferryAnchor)
    ferry.quaternion.copy(k.camera.quaternion)
    ferry.rotateZ(p.angle)
    ferry.rotateY(0.072 * Math.sin(t * 2))
    ferry.scale.setScalar(Math.min(0.65, (unit * p.size) / k.stretch))
    ferry.material.uniforms.seconds.value = t
    ferry.material.uniforms.sail.value = p.sail
    const bloom = clamp((bus.progress - 0.08) / 0.58)
    flower.material.uniforms.bloom.value = bloom
    flower.material.uniforms.seconds.value = t
    ground(201, 246, 45, flower.position)
    flower.quaternion.copy(k.camera.quaternion)
    flower.rotateZ(-0.18 + 0.025 * Math.sin(t * 2))
    const flowerUnit = ground(202, 246, 45, ferryUnit).distanceTo(flower.position)
    flower.scale.setScalar((flowerUnit * (0.92 + 0.08 * bloom)) / k.stretch)
  }
  function pose(
    pool: Pool,
    x: number,
    y: number,
    angle: number,
    w: number,
    h: number,
    altitude: number,
    ratio: number,
    color: string,
    pitch = 0,
    roll = 0,
    squeeze = 1,
  ) {
    const sin = Math.sin(angle),
      cos = Math.cos(angle)
    // Unproject each local axis; this keeps cars aligned with their tiles
    // even when the phone aspect ratio changes while a car is in motion.
    ground(x, y, 0, anchor)
    ground(x + sin * h, y + cos * h, 0, front).sub(anchor)
    ground(x + cos * w, y - sin * w, 0, side).sub(anchor)
    const yaw = Math.atan2(front.x, front.z),
      width = side.length(),
      length = front.length()
    const height = Math.min(width, length) * ratio
    const air = (altitude * width) / Math.max(1, w)
    stampYXZ(
      shadows.mesh,
      anchor.x + width * 0.069,
      anchor.y,
      anchor.z + length * 0.083 + height * 0.26,
      width * 1.24,
      1,
      length * 1.12,
      0,
      yaw,
      0,
    )
    shadows.mesh.count++
    const mesh = pool.mesh,
      sy = height * squeeze
    ground(x, y, air + sy * 0.49, anchor)
    stampYXZ(mesh, anchor.x, anchor.y, anchor.z, width / pool.dx, sy, length / pool.dz, pitch, yaw, roll)
    // Offset along the already rotated, scaled local Y axis.
    const a = mesh.instanceMatrix.array,
      i = mesh.count * 16
    a[i + 12] -= a[i + 4] * 0.49
    a[i + 13] -= a[i + 5] * 0.49
    a[i + 14] -= a[i + 6] * 0.49
    mesh.setColorAt(mesh.count++, tint(color))
  }
  const portrait = 1 / Math.pow(k.stretch, 0.73)
  const position: Seat = { x: 0, y: 0, size: 0, heading: 0 }
  const drawCar = (type: number, p: Pose) => {
    if (p.size <= 0.005) return
    const across = Math.abs(Math.sin(p.angle))
    const width = p.width * p.size * (1 - across * 0.15)
    const length = p.length * p.size * (0.93 + 0.07 * across)
    pose(
      cars[type],
      p.x,
      p.y,
      p.angle,
      width,
      length,
      p.air,
      type === 3 ? 0.79 : 0.69,
      p.color,
      p.pitch,
      p.roll,
      p.squeeze,
    )
  }
  const carPose = blankPose()
  return () => {
    shell.uniforms.seconds.value = bus.ctx.reduce ? 0 : bus.clock
    paving.uniforms.seconds.value = shell.uniforms.seconds.value
    paving.uniforms.clearance.value = clamp((bus.progress - 0.49) / 0.44)
    for (const p of pools) p.mesh.count = 0
    for (const r of bus.rides) {
      if (r.phase === 'gone' || (r.phase === 'lot' && !bus.visible(r))) continue
      drawCar(r.car.type, vehicle(bus, r, carPose))
    }
    const t = bus.ctx.reduce ? 0 : bus.clock
    floatFerry(t)
    fur.uniforms.seconds.value = t
    distantKit.material.uniforms.seconds.value = t
    allocateCrowd(bus.queue.length - bus.cursor + bus.flight.length)
    for (let i = bus.cursor; i < bus.queue.length; i++) {
      bus.layout.place(position, i, bus.queueOffset, t)
      const { x, y, size, heading } = position
      const lead = i - bus.cursor,
        rank = lead + bus.flight.length
      const model = passenger(rank)
      const wave = bus.ctx.reduce ? 0 : Math.sin(t * 6 + i * 0.86)
      const bounce = lead < 3 ? 0.067 : 0.022
      const hop = bus.ctx.reduce ? 0 : (1 + wave) * bounce * size
      const shuffle = 1 + 0.049 * wave
      const facing = 0.35 * Math.sin(heading) + 0.075 * wave
      const roll = 0.084 * wave
      const tiny = model === distant
      pose(
        model,
        x,
        y - hop,
        facing,
        portrait * size * (tiny ? 0.93 : 0.92),
        size * 0.73,
        hop,
        1.04,
        colors[bus.queue[i]],
        tiny ? -0.92 : -0.61 + 0.044 * wave,
        roll,
        shuffle,
      )
    }
    for (const [i, cat] of bus.flight.entries()) {
      const p = flyer(bus, cat)
      const model = passenger(i)
      pose(
        model,
        p.x,
        p.y,
        p.heading,
        portrait * p.size * 0.94,
        p.size * 0.8,
        p.air,
        1.06,
        colors[cat.color],
        model === distant ? -0.92 : -0.78,
        -p.heading,
      )
    }
    for (const p of pools) commitInstances(p.mesh)
  }
}
