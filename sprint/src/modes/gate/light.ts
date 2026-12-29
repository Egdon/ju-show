import * as T from 'three'
import type { Stage, Guard } from '../../core/types'
import { commitInstances } from '../../world/instances'
import type { Stampede } from './index'
import { laneAt, worldZ } from './level'
import { Die } from './forge'
import { market } from '../../world/market'

/** The first two rows can each contain up to three illuminated sections. */
export function gateReflections(g: Stampede, slots: T.Vector4[]) {
  let index = 0,
    rows = 0,
    at = -Infinity
  for (const a of g.track.rows) {
    if (
      a.done ||
      (a.kind === 'wall' && g.wallBlocked) ||
      a.born > g.time ||
      a.at < g.time ||
      !(a.kind === 'gate' || a.kind === 'wall')
    )
      continue
    if (a.at > at + 0.005) {
      at = a.at
      if (++rows > 2) break
    }
    if (index === slots.length) break
    const wall = a.kind === 'wall',
      x = laneAt(a, g.time) * 2.19
    slots[index++].set(x, -worldZ(a, g.time), wall ? 3.18 : 0.9775, wall ? 2 : a.hp > 0 ? -1 : 1)
  }
  for (; index < slots.length; index++) slots[index].set(0, 0, 0, 0)
}

// Vertically displaced and broken-up pools of reflected light. Their source
// positions track live targets, including lateral movement and colour flips.
export const wetGlaze = `
uniform vec4 sources[6];
uniform float pilotX;
float hashTile(vec2 p){
   p=mod(p,128.);
   vec3 a=fract(p.xyx*vec3(.1371,.1573,.1769));
   a+=dot(a,a.zxy+21.62);
   return fract((a.x+a.y)*a.z);
}
float pebble(vec2 uv){
   vec2 p=floor(uv),f=fract(uv);
   f=f*f*(3.-2.*f);
   return mix(mix(hashTile(p),hashTile(p+vec2(1.,0.)),f.x),
              mix(hashTile(p+vec2(0.,1.)),hashTile(p+1.),f.x),f.y);
}
vec3 wet(vec3 c,vec2 uv,float meters,float speed){
   float pool=pebble(vec2(uv.x*1.7,mod(uv.y,128.)*3.));
   float ripple=pebble(vec2(uv.x*4.8,mod(uv.y,32.)*20.))-.5;
   float varnish=.29+.68*smoothstep(.12,.9,pool+.18*ripple);
   c+=vec3(.04,.082,.108)*varnish*(.46+ripple);
   vec3 glow=vec3(0.);
   float sway=sin(mod(uv.y,1.)*6.2831853);
   for(int i=0;i<6;++i){
      vec4 lamp=sources[i];
      if(lamp.z<=0.)continue;
      float behind=lamp.y-meters;
      if(behind<-.41||behind>5.35)continue;
      float touch=1.-smoothstep(.14,1.13,abs(lamp.x-pilotX));
      float u=abs(uv.x-lamp.x+.096*ripple+.027*sway);
      float distance=max(0.,behind);
      float w=lamp.z+.035*distance;
      float edge=1.-smoothstep(w*.71,w+.17,u);
      float streak=smoothstep(-.41,.05,behind)*(1.-smoothstep(.28,2.54+touch*1.84,distance));
      float halo=1.-smoothstep(.0,w+.66,u+abs(behind)*.39);
      float rim=1.-smoothstep(.046,.155,abs(u-lamp.z*.9)+.042*distance);
      vec3 light=lamp.w<0.?vec3(1.,.022,.104):lamp.w>1.5?vec3(1.,.52,.031):vec3(.019,.496,1.);
      float flare=exp(-abs(behind)*8.2)*edge;
      glow+=light*(.23*halo+streak*(.56*edge+.63*rim)*varnish*(.75+.43*touch)+.52*flare);
      glow+=vec3(.44,.59,.55)*flare*.42;
   }
   float peak=max(glow.r,max(glow.g,glow.b));
   c+=glow/(1.+peak*.85);
   vec3 over=max(c-.88,vec3(0.));
   return min(c,vec3(.88))+over/(vec3(1.)+over*4.);
}
`
export function foregroundFog(mat: T.Material) {
  if (mat.userData.foregroundFog) return
  mat.userData.foregroundFog = true
  const previous = mat.onBeforeCompile
  const signature = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => signature + '-hero-haze'
  mat.onBeforeCompile = (shader, renderer) => {
    previous.call(mat, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor', 'fogColor, min(.28,fogFactor*.28)'),
    )
  }
}
export const veil = `
uniform vec4 sight;
uniform vec4 heroRoom;
uniform vec4 redLane;
float fxVisibility(){
  vec2 p=vec2(360.,640.)+(gl_FragCoord.xy*sight.xy+vec2(-.5,.5))*sight.zw;
  float r=length((p-heroRoom.xy)/heroRoom.zw);
  float free=.088+.912*smoothstep(1.,1.28,r);
  if(redLane.z>0.){
    vec2 d=abs(p-redLane.xy)-redLane.zw;
    free*=.095+.905*smoothstep(0.,31.,max(d.x,d.y));
  }
  return free;
}`
export class VisibilityMask {
  readonly viewport = new T.Vector4()
  readonly hero = new T.Vector4(360, 760, 103, 122)
  readonly lane = new T.Vector4()
  readonly uniforms = {
    sight: { value: this.viewport },
    heroRoom: { value: this.hero },
    redLane: { value: this.lane },
  }
  readonly canvasArea: Guard = { x: 360, y: 780, rx: 93, ry: 109, laneX: 0, laneY: 0, halfW: 0, halfH: 0 }
  private readonly work = new T.Vector3()
  private readonly points = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]
  apply(material: T.Material) {
    material.transparent = true
    material.depthWrite = false
    material.forceSinglePass = true
    const prior = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-clear-corridor'
    material.onBeforeCompile = (shader, renderer) => {
      prior.call(material, shader, renderer)
      Object.assign(shader.uniforms, this.uniforms)
      shader.fragmentShader =
        veil +
        '\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\n gl_FragColor.a*=fxVisibility();',
        )
    }
  }
  project(k: Stage, g: Stampede, w: number, h: number, canvas: boolean) {
    this.viewport.set(1 / w, -1 / h, k.width / k.stretch, k.height)
    const center = g.x * 2.19 * k.stretch
    const feet = k.project(this.work.set(center, 0, 0.1), this.points[0]),
      nose = k.project(this.work.set(center, 1.22, 0), this.points[1])
    this.hero.set(
      nose.x,
      (nose.y + feet.y) * 0.5,
      Math.max(78, 93 / k.stretch),
      Math.max(112, feet.y - nose.y + 44),
    )
    if (g.warning) {
      const lane = g.strikeLane * 2.19 * k.stretch
      const a = k.project(this.work.set(lane, 0, -6.25), this.points[0]),
        b = k.project(this.work.set(lane, 0, 2.2), this.points[1])
      const edge = k.project(this.work.set(lane + 1.04 * k.stretch, 0, 2.2), this.points[2])
      this.lane.set(
        (a.x + b.x) * 0.5,
        (a.y + b.y) * 0.5,
        Math.abs(edge.x - b.x) + 10,
        Math.abs(b.y - a.y) * 0.5 + 12,
      )
    } else this.lane.set(0, 0, 0, 0)
    if (canvas) {
      const area = this.canvasArea
      area.x = this.hero.x
      area.y = this.hero.y
      area.rx = this.hero.z
      area.ry = this.hero.w
      area.laneX = this.lane.x
      area.laneY = this.lane.y
      area.halfW = this.lane.z
      area.halfH = this.lane.w
    }
  }
}

// Stage-owned fallback for small hosts without the shared contact pass.
// Both paths consume bridge-local coordinates under exactly one stretch.
export function contacts(k: Stage, field: T.Group, limit: number) {
  const shared = k.shadows?.(limit)
  if (shared) {
    field.add(shared.mesh)
    return shared
  }
  const paint = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 p; varying float density;
    void main(){
      p=uv*2.-1.; density=instanceColor.r;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 p; varying float density;
    void main(){
      float a=1.-smoothstep(0.,1.,dot(p,p));
      gl_FragColor=vec4(.035,.062,.12,a*a*density);
    }`,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), paint, limit)
  const m = new T.Matrix4(),
    tint = new T.Color()
  mesh.name = 'gate:occlusion'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.renderOrder = -2
  field.add(mesh)
  return {
    mesh,
    clear() {
      mesh.count = 0
    },
    put(x: number, y: number, z: number, rx: number, rz = rx, alpha = 0.62) {
      if (mesh.count >= limit) return
      mesh.setMatrixAt(mesh.count, m.makeScale(rx, 1, rz).setPosition(x, y, z))
      mesh.setColorAt(mesh.count++, tint.setRGB(alpha, 0, 0))
    },
    commit() {
      commitInstances(mesh)
    },
  }
}

// Near edge markers wrap on the same four-metre interval as the shoulder paint.
function curbs() {
  const b = new Die()
  for (const s of [-1, 1]) {
    b.part('plate', 0x27394f, s * 3.445, -0.25, -28, 0.35, 0.82, 108)
    b.part('plate', 0xb9cfda, s * 3.42, 0.151, -28, 0.286, 0.101, 108)
    b.part('plate', 0xffad21, s * 3.323, 0.184, -28, 0.075, 0.075, 108)
    for (let j = 0; j < 15; j++) {
      const z = 5 - 4 * j
      b.part('box', 0x425770, s * 3.435, 0.209, z, 0.236, 0.037, 1.21)
      b.part('box', 0xffb019, s * 3.38, 0.24, z + 0.42, 0.135, 0.04, 0.17)
    }
  }
  return b.finish()
}

export function skyway(k: Stage, g: Stampede) {
  const view = market(k, 'gate', g.ctx.level)
  const road = k.pbr?.('road') as T.MeshStandardMaterial | undefined
  k.scene.background = new T.Color(0xc1e8fb)
  k.scene.fog = new T.Fog(0xb9e1f6, 9, 40)
  const rail = new T.Mesh(
    k.fixture?.('gate:curbs', '1', curbs) ?? curbs(),
    new T.MeshPhongMaterial({ vertexColors: true, shininess: 53, specular: 0x385279 }),
  )
  rail.name = 'gate:skyway curbs'
  k.group.add(rail)
  const sources = Array.from({ length: 6 }, () => new T.Vector4())
  // Work in display-space sRGB just like wetGlaze. Screen-space random
  // flicker is avoided by sampling grain in scrolling road coordinates.
  const material = new T.ShaderMaterial({
    defines: road?.map && road.normalMap ? { ROAD_SURFACE: 1 } : {},
    uniforms: {
      albedo: { value: road?.map ?? null },
      normalMap: { value: road?.normalMap ?? null },
      sources: { value: sources },
      pilotX: { value: 0 },
      shift: { value: 0 },
      rush: { value: 0 },
    },
    vertexShader: `varying vec2 point;
      void main(){ point=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:
      wetGlaze +
      `
    varying vec2 point; uniform float shift,rush;
    #ifdef ROAD_SURFACE
      uniform sampler2D albedo,normalMap;
    #endif
    void main(){
      float x=abs(point.x), m=point.y+63., z=m+shift;
      float zTile=mod(z,100.);
      vec2 p=vec2(point.x,mod(z,128.));
      float distanceFade=smoothstep(6.,27.,m);
      float grain=(hashTile(floor(vec2(point.x,mod(z,16.))*vec2(76.,48.)))-.5)*(1.-distanceFade);
      vec3 slate=mix(vec3(.220,.267,.341),vec3(.286,.341,.431),.86-.21*x);
      #ifdef ROAD_SURFACE
        vec2 tile=vec2(point.x,z)*.25;
        vec3 pigment=texture2D(albedo,tile).rgb;
        vec2 relief=texture2D(normalMap,tile).xy*2.-1.;
        slate*=clamp(sqrt(pigment)/vec3(.445,.528,.614),vec3(.76),vec3(1.24));
        slate+=dot(relief,vec2(-.083,.095))*(1.-distanceFade);
        p+=relief*.128;
      #else
        slate+=grain*.029+(.5-pebble(p*vec2(2.1,1.)))*.017;
      #endif
      slate*=1.-.42*smoothstep(2.53,3.38,x);
      float aa=.009+.0016*max(m,0.);
      float dash=1.-smoothstep(.197,.210+aa,abs(fract(zTile*.47)-.5));
      float divider=1.-smoothstep(.021,.021+aa,abs(x-1.095));
      slate=mix(slate,vec3(.81,.9,.99),divider*dash*.72);
      float verge=1.-smoothstep(.022,.022+aa,abs(x-3.125));
      float inset=1.-smoothstep(.009,.009+aa,abs(x-3.207));
      slate=mix(slate,vec3(.99,.715,.205),verge*.97);
      slate=mix(slate,vec3(.73,.88,.95),inset*.54);
      float streak=(1.-smoothstep(.0,.17,abs(x-2.91)))*rush;
      slate+=vec3(.53,.238,.031)*streak*step(.36,fract(zTile*.26));
      vec3 c=wet(slate,p,m,rush);
      gl_FragColor=vec4(mix(c,vec3(.72,.88,.97),smoothstep(10.,44.,m)),1.);
    }`,
  })
  const deck = new T.Mesh(new T.PlaneGeometry(6.82, 138), material)
  deck.name = 'gate:wet slate'
  deck.rotation.x = -Math.PI / 2
  deck.position.z = -63
  k.group.add(deck)
  return (distance: number, burst: boolean) => {
    gateReflections(g, sources)
    material.uniforms.pilotX.value = g.x * 2.19
    material.uniforms.shift.value = distance % 400
    material.uniforms.rush.value = burst ? 1 : 0
    rail.position.z = distance % 4
    view.update(g.clock, g.progress, g.ctx.reduce, distance, g.x)
  }
}

export function acrylic() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 p; varying vec3 tint; varying float nearFade;
    void main(){
      p=uv; tint=instanceColor;
      nearFade=.15+.85*smoothstep(.44,2.44,-instanceMatrix[3].z);
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 p; varying vec3 tint; varying float nearFade;
    void main(){
      float edge=1.-smoothstep(.0,.095, min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
      float film=smoothstep(.79,.81,p.y-.21*p.x);
      float streak=1.-smoothstep(.022,.055,abs(p.x-.36*p.y-.065));
      vec3 base=tint*(.66+.56*p.y)+vec3(.04,.065,.14);
      vec3 rgb=base+(.29*edge+.16*film+.115*streak)*vec3(.69,.95,1.);
      gl_FragColor=vec4(rgb,nearFade*(.75+.17*edge));
    }`,
  })
}

// Ground shocks, muzzle coronas and upright reactor waves share one pass.
export function coronas(vision: VisibilityMask) {
  return new T.ShaderMaterial({
    uniforms: vision.uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    // Unused depth scale on the flat billboard selects soft exhaust.
    vertexShader: `varying vec2 p; varying vec3 tint; varying float smoke;
    void main(){
      p=uv*2.-1.; tint=instanceColor;
      smoke=step(1.5,length(instanceMatrix[2].xyz));
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader:
      veil +
      `
    varying vec2 p; varying vec3 tint; varying float smoke;
    void main(){
      float r=length(p);
      float bright=1.-smoothstep(.0,.066,abs(r-.865));
      float soft=1.-smoothstep(.0,.28,abs(r-.82));
      float density=mix(bright+.36*soft,.68*(1.-smoothstep(.12,.99,r)),smoke);
      gl_FragColor=vec4(tint,density*fxVisibility());
    }`,
  })
}
