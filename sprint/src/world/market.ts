import * as T from 'three'
import { Paper } from './paper'
import { flower } from './flowers'
import { rng, seasonFor } from '../core/config'
import type { Level, Stage } from '../core/types'

type Place = 'home' | 'city' | 'won' | 'lost' | 'screw' | 'gate'
const { min, max, abs, cos, sin, PI, ceil } = Math
const tone = (hex: number) => new T.Color(hex).convertLinearToSRGB()
const saturate = (x: number) => min(1, max(0, x))
// Artwork is authored in display space. Restrict the grade to scenery
// instead of reducing saturation on the final composed render.
const grade = `
vec3 atmosphere(vec3 rgb,float distanceToLens,float chapter,float playing){
  float farAmt=smoothstep(12.,62.,distanceToLens);
  float grey=dot(rgb,vec3(.2126,.7152,.0722));
  vec3 tint=mix(vec3(.91,.98,1.08),vec3(1.07,.93,.85),1.-step(.3,abs(chapter-2.)));
  vec3 muted=mix(grey*tint,rgb,mix(.50,.44,farAmt))*mix(.76,.65,farAmt);
  return mix(rgb,muted,playing);
}`
const backdrop =
  grade +
  `
varying vec2 q;
uniform vec3 overhead,clouds,lake;
uniform float time,lit,season,festival,scene,travel;
float sat(float f){return clamp(f,0.,1.);}
float spot(vec2 p,float r,float blur){return 1.-smoothstep(r-blur,r+blur,length(p));}
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float hill(float x,float k){
  return pow(.5+.5*sin(x*6.8+k+sin(x*11.3+k)*.58+.073*cos(x*32.+k)),2.)*.208+
  sin(x*24.+k)*.042+cos(x*41.-k)*.012;
}
// Four overlapping ridges, a sunlit canal and a slowly translating cloud sea.
void main(){
  float night=step(2.5,season);

  float evening=step(1.5,season)*(1.-night);

  float y=q.y;
  float waterline=scene==1.?.33:scene==2.?-.256:-.216;
  float yy=y-waterline;
  float x=q.x+.014*sin(time*.29);
  float dusk=smoothstep(.29,.9,lit);
  vec3 deep=mix(vec3(.477,.294,.758),vec3(.946,.275,.342),step(.5,season));
  deep=mix(deep,vec3(.125,.127,.427),step(1.5,season));
  deep=mix(deep,vec3(.064,.371,.653),night);
  vec3 top=mix(overhead*.94,deep,dusk*.85);
  vec3 pale=mix(clouds,mix(mix(vec3(1.,.674,.604),vec3(1.,.474,.285),evening),vec3(.61,.368,.941),night),.84*dusk);
  vec3 c=mix(pale,top,smoothstep(-.02,.97,yy));
  vec2 sun=vec2(.33+sin(season*4.2+.71)*.104+.083*lit,waterline+(scene==1.?.35:.617)-.218*lit);
  vec2 p=q-sun;
  float dia=(scene==2.?.122:.148)+.017*sin(season*3.52);
  c+=exp(-8.2*length(p))*mix(vec3(.46,.395,.12),vec3(.24,.41,.67),night);
  float disk=spot(p,dia,.0025);
  c=mix(c,mix(vec3(1.,.983,.728),vec3(.929,.984,1.),night),disk);
  c+=vec3(.14,.145,.073)*spot(p,dia+.022,.001);
  float t=time*.078;
  if(night>.5||dusk>.01){
    float V=sin(3.32*x+3.56+t)+.26*cos(x*8.84-t);
    c+=mix(vec3(.38,.15,.128),vec3(.065,.657,.39),night)*max(dusk,night)*exp(-11.*abs(yy-.717-.178*V))*(.55+.19*cos(x*92.5+time*.44));
    c+=night*vec3(.21,.119,.39)*exp(-19.*abs(yy-.623-.169*V));
  }
  vec2 point=vec2(x*12.,y*12.);
  vec2 cell=floor(point);
  float fleck=noise(cell);
  vec2 st=fract(point)-.29-.41*vec2(fract(fleck*96.),fleck);
  float twinkle=.62+.37*sin(fleck*13.+time*2.);
  c+=smoothstep(.68,.82,fleck)*twinkle*(1.-smoothstep(.004,.024,abs(st.x*st.y)+.087*length(st)))*vec3(.94,.84,.65)*(.18+.48*dusk+.75*night);
  float cloudband=.0;
  for(int i=0;i<3;i++){
    float z=float(i);
    float wave=x*(1.3+.19*z)+.09*t+z*.61;
    float band=yy-.54-.21*z-.047*sin(wave*5.+z);
    float a=abs(fract(wave*.74)-.5)*2.;
    float width=.054*(1.-smoothstep(.05,.87,a));
    float H=width*(.74+.39*cos(25.*a+z)+.23*cos(7.81*a+z));
    cloudband+= (1.-smoothstep(H,H+.0021,abs(band)))*step(.0001,H);
  }
  c=mix(c,mix(vec3(1.,.998,.972),vec3(.63,.62,.99),night),sat(cloudband)*(.6-.26*night));
  for(int j=0;j<3;j++){
    float z=float(j);
    float w=x*(.85+z*.43)+sin(t*.4+z)*.027;
    float topH=hill(w,2.*z+.8)+.24-.121*z;
    vec3 jungle=mix(vec3(.06,.47,.58),vec3(.255,.12,.415),max(evening,night));
    vec3 m=mix(jungle,pale,.75-.175*z+.185*smoothstep(0.,.25,topH-yy));
    m+=vec3(.1,.1,.08)*max(0.,1.-abs(topH-yy)*20.);
    c=mix(c,m,1.-smoothstep(topH-.004,topH+.004,yy));
  }
  if(yy<.0){
    float b=-yy;
    float curl=.031*sin(11.*x+b*77.+t);
    vec2 grid=vec2((x+curl)*8.,b*57.);
    float ripple=sin(grid.x*1.47+floor(grid.y)*7.5+time*.6)*.5+.5;
    vec3 tint=mix(lake,mix(vec3(.372,.318,.635),vec3(.133,.501,.731),night),.72*dusk);
    vec3 wash=mix(pale,tint,smoothstep(-.02,.325,b));
    wash=mix(wash,tint*.60,smoothstep(.41,1.05,b));
    float glitter=(1.-smoothstep(.03,.153,abs(fract(grid.y)-.48)))*smoothstep(.77,1.,ripple);
    float mirror=(1.-smoothstep(.03,.225,abs(x-sun.x+curl)));
    wash+=vec3(.69,.489,.217)*mirror*(.038+.16*ripple+.71*glitter);
    c=wash+glitter*vec3(.28,.42,.39)+.036*cos(b*63.+t);
  }
  // Paper sky lanterns take off in groups as the player crosses milestones.
  if(lit>.25){
    vec2 field=vec2(q.x*5.8,yy*5.);
    float h=floor(field.x);
    float seed=noise(vec2(h+5.,3.));
    field.y-=.87*seed+.25*sin(time*.6+seed*7.)+lit*3.14;
    vec2 uv=fract(field)-.5;
    float delay=noise(floor(field)+.7);
    uv.x+=.236*cos(delay*7.2+time*.47);
    float show=smoothstep(.263+delay*.634,.338+delay*.64,lit);
    float shape=length(uv*vec2(1.12,.872));
    float lamp=1.-smoothstep(.049,.067,shape);
    float halo=exp(-10.7*shape);
    c=mix(c,vec3(1.,.498,.239),show*halo*.85);
    c+=vec3(1.,.75,.145)*show*(lamp*.71+halo*.51);
  }
  if(festival>0.){
    float ray=cos(atan(q.y-.094,q.x+.0001)*16.+.51*time)*.5+.5;
    float focus=length((q-vec2(0.,.094))*vec2(.88,1.));
    float taper=1.-smoothstep(.21,.81,focus);
    c=mix(c,vec3(1.,.47,.087),festival*taper*.86);
    c+=festival*taper*(.12+.28*smoothstep(.455,.57,ray))*vec3(1.,.82,.312);
  }
  gl_FragColor=vec4(atmosphere(c,64.,season,scene>0.?1.:.23),1.);
}`
const skylineVertex = `
attribute vec4 thread;
uniform float time,lit,season,scene,travel,focus,motion,call;
uniform vec2 span;
varying vec3 col;
varying float fogAmt;
varying float glow;
void main(){
 vec3 p=position;
 float flag=thread.x;
 float a=thread.y;
 float r=thread.z;
 float s=scene==1.?.009:1.;
 float bob=sin(time*1.73+a*2.19);
 float night=smoothstep(2.5,3.,season);
 vec3 outC=color;
 glow=0.;
 if(flag==1.){
    float rise=smoothstep(a-.17,a+.1,lit);
    p.x+=3.25*s*bob*motion;
    p.y+=s*(3.75*cos(time*1.6+a*2.3)-2.6)*motion;
    outC*=.89+.21*rise;
    outC+=vec3(.094,.112,.009)*rise;
    glow=.41*rise+.12*night;
 }else if(flag==2.){
    float lights=smoothstep(a-.1,a+.04,lit);
    outC=mix(vec3(.24,.28,.458),color*vec3(1.11,.878,.66),.36+.56*lights+.18*night);
    glow=lights*.36+night*.17;
 }else if(flag==3.){
    p.x+=sin(time*3.+p.y*.024/s+a)*s*2.*motion;
    outC+=.14*sin(time*7.+p.y*.103/s)*vec3(.62,.88,1.);
 }else if(flag==4.){
    p.y+=s*(11.*bob+14.*r*sin(time*4.2+a)+28.*call)*motion;
    p.x+=s*((scene==2.?6.:16.)*cos(time*.55+a)*motion+((scene==2.?3.:39.)*lit+62.*call)*(a>.51?-1.:1.));
    p.z+=s*(13.*r*sin(time*3.+a))*motion;
    outC+=vec3(.083,.036,.003)*sin(time*2.+a);
    glow=.185+.21*lit+.48*call;
 }else if(flag==5.){
    float rise=smoothstep(a-.13,a+.01,lit);
    p.y+=s*(rise*238.+7.*bob*motion-71.);
    p.x+=s*(22.*sin(a*16.+time*.81))*motion;
    outC=mix(color*.59,color+vec3(.076,.017,.008),rise);
    glow=.37*rise;
 }else if(flag==6.){
    float j=fract(a+time*(.048+.012*r));
    p.xy+=vec2(sin(7.*j+a*7.)*44.,780.-j*1720.)*s;
    outC=mix(color,vec3(.995),.14+sin(j*6.28)*.08);
 }else if(flag==7.){
    float visible=smoothstep(a-.067,a+.017,lit);
    outC=mix(color*.44,vec3(1.,.946,.39),visible);
    glow=visible*.56;
 }
 #ifdef SKY_ROAD
    if(thread.w<0.)p.z+=mod(travel+thread.w-5.,35.)-(thread.w+30.);
    vec4 mv=modelViewMatrix*vec4(p,1.);
    fogAmt=smoothstep(12.,62.,abs(mv.z))*.92;
    gl_Position=projectionMatrix*mv;
 #else
    float dist=p.z/680.;
    p.x+=motion*sin(time*.42)*(2.+dist*12.)+focus*dist*19.;
    p.y+=motion*sin(time*.352+1.)*(1.+dist*2.);
    float k=1./(1.-dist*.057);
    gl_Position=vec4(p.xy*2.*k/span,clamp(.9974-p.z*.000004,.9955,.99983),1.);
    fogAmt=smoothstep(12.,62.,19.-p.z*.079)*.92;
 #endif
 col=outC;
}`
const skylineFragment =
  grade +
  `
varying vec3 col;varying float fogAmt;varying float glow;
uniform vec3 clouds;uniform float time,lit,season,scene;
void main(){
  float dark=smoothstep(2.56,2.96,season);
  float dusk=smoothstep(.31,.91,lit);
  vec3 c=col*mix(vec3(1.0),vec3(.56,.565,.903),.56*dark+.47*dusk);
  c+=glow*vec3(.56,.328,.068);
  c=mix(c,clouds,clamp(fogAmt,0.,.92));
  c=atmosphere(c,12.+fogAmt*55.,season,scene>0.?1.:.14);
  if(scene==2.)c=mix(c,vec3(.046,.159,.259),.143);
  gl_FragColor=vec4(c,1.);
}`

// Display-space colours match the HUD. One draw covers the entire safe area,
// including ultrawide screens. Keep all distant detail out of the play lane.
function sweepGeometry(place: Place, aspect: number, season: number) {
  const g = new T.PlaneGeometry(2, 2)
  const hues =
    place === 'gate' ? [0xb8d2e8, 0xddeaf6] : place === 'screw' ? [0x163244, 0x0e202e] : [0xcfe4ff, 0xeef5ff]
  const colors: number[] = [],
    coords: number[] = []
  const p = g.attributes.position
  // Chapters shift the light beads and skyline phase, keeping a neutral key.
  const phase = (season * PI) / 2
  for (let i = 0; i < p.count; i++) {
    colors.push(...tone(hues[p.getY(i) > 0 ? 0 : 1]).toArray())
    coords.push((p.getX(i) * aspect) / 2, p.getY(i) / 2, cos(phase), sin(phase))
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('thread', new T.Float32BufferAttribute(coords, 4))
  return g
}

const sweepVertex = `
attribute vec4 thread;
varying vec3 sky;
varying vec4 field;
void main(){
  sky=color;
  field=thread;
  gl_Position=vec4(position.xy,1.,1.);
}`

const sweepFragment = `
varying vec3 sky;
varying vec4 field;
uniform float time,lit,scene,focus;
uniform vec2 span;
float orb(vec2 p,float radius){
  return 1.-smoothstep(radius*.51,radius*1.35,length(p));
}
float towers(vec2 p,float freq,float phase){
  float lane=p.x*freq+phase;
  float bay=fract(lane);
  float h=fract(sin(floor(lane)*37.2+phase)*123.71);
  float roof=(.045+h*.155)*(1.-.16*step(.74,bay));
  float side=smoothstep(.01,.07,bay)*(1.-smoothstep(.91,.98,bay));
  float shade=1.-.32*smoothstep(.67,.71,bay);
  return side*shade*(1.-smoothstep(roof-.002,roof+.002,p.y));
}
void main(){
  vec2 p=field.xy;
  vec3 c=sky;
  if(scene>1.5){
    // Wide teal bounce from the platter, fading into a seamless floor.
    vec2 v=(p-vec2(focus*.021,-.044))*vec2(2.36,2.06);
    float pool=exp(-dot(v,v)*2.7);
    float sweep=exp(-abs(p.y+.219)*17.);
    c+=vec3(.075,.197,.216)*pool*(.86+lit*.14);
    c+=vec3(.019,.034,.041)*sweep*exp(-p.x*p.x*7.);
  }else{
    bool road=scene>.5;
    float edge=abs(2.*p.x*span.y/span.x);
    float sides=smoothstep(.27,.94,edge);
    float phase=field.z+.32*field.w;
    float h=road?.064:-.181;
    vec2 city=vec2(p.x+focus*.007,(p.y-h)*(road?1.:2.41));
    float backLayer=towers(city,25.,1.72+phase);
    float frontLayer=towers(city+vec2(0.,.061),15.,4.31-phase);
    float mist=smoothstep(h-.126,h+.052,p.y);
    float skyline=(.35*backLayer+.52*frontLayer)*mist*sides;
    c=mix(c,vec3(.50,.666,.805),skyline*(road?.68:.26));
    if(road){
      // Slender cable-stayed piers flank the far bridge.
      float x=abs(p.x)-min(.43,.437*span.x/span.y);
      float y=p.y-.095;
      float foot=smoothstep(-.085,.045,y)*(1.-smoothstep(.178,.181,y));
      float tower=1.-smoothstep(.004,.006,abs(x)-.017*(.18-y));
      float wire=abs(y-.152+abs(x)*1.87);
      float cable=1.-smoothstep(.0004,.0023,wire);
      c=mix(c,vec3(.54,.694,.813),foot*(.51*tower+.38*cable));
      c+=.028*foot*tower*smoothstep(-.001,.001,x);
    }else{
      vec2 b=p+.013*field.zw+vec2(.008*sin(time*.53),.012*cos(time*.36));
      float orbs=orb(b-vec2(-.203,.237),.042)+orb(b-vec2(.232,.014),.054)
                +orb(b-vec2(-.179,-.104),.017)+orb(b-vec2(.151,.288),.021);
      c=mix(c,vec3(1.),orbs*.41);
      c+=vec3(.024,.018,.007)*exp(-dot(p,p)*14.)*(.8+.2*lit);
    }
  }
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(c+(grain-.5)/255.,1.);
}`

export function market(k: Stage, place: Place, level: Level) {
  const s = seasonFor(level)
  const low = k.quality === 'low',
    road = place === 'gate',
    house = place === 'screw'
  const width = k.width || 720,
    height = k.height || 1280,
    wide = width > 1090
  const r = rng(level.seed ^ 0x1107)
  const uniforms = {
    overhead: { value: tone(s.sky) },
    clouds: { value: tone(s.haze) },
    lake: { value: tone(s.water) },
    time: { value: 0 },
    lit: { value: 0 },
    season: { value: s.index },
    festival: { value: place === 'won' ? 1 : 0 },
    span: { value: new T.Vector2(width, height) },
    travel: { value: 0 },
    motion: { value: 1 },
    scene: { value: road ? 1 : house ? 2 : 0 },
    call: { value: 0 },
    focus: { value: 0 },
  }
  function surface(name: string, create: () => T.ShaderMaterial) {
    const mat = k.lease ? k.lease('market:' + name, create) : create()
    // Preserve the dictionary previously registered with the WebGL program.
    Object.assign(mat.uniforms, uniforms)
    mat.uniformsNeedUpdate = true
    return mat
  }
  function result(mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>) {
    return {
      art: s,
      mesh,
      progress: uniforms.lit,
      update(time: number, progress: number, reduce: boolean, shift = 0, focus = 0, call = 0) {
        const q = saturate(progress)
        uniforms.time.value = reduce ? 1.42 : time
        uniforms.travel.value = shift
        uniforms.focus.value = reduce ? 0 : focus
        uniforms.motion.value = reduce ? 0 : 1
        uniforms.call.value = reduce ? 0 : saturate(call)
        uniforms.lit.value = q
      },
    }
  }
  if ((k.theme ?? 'vinyl') === 'vinyl') {
    const sky = new T.Mesh(
      sweepGeometry(place, width / height, s.index),
      surface(
        'sweep',
        () =>
          new T.ShaderMaterial({
            uniforms,
            vertexColors: true,
            vertexShader: sweepVertex,
            fragmentShader: sweepFragment,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
    )
    sky.name = 'Studio sweep · ' + place
    sky.userData.season = s.index
    sky.frustumCulled = false
    sky.renderOrder = -1e6
    k.group.add(sky)
    return result(sky)
  }
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    surface(
      'sky',
      () =>
        new T.ShaderMaterial({
          uniforms,
          vertexShader:
            'varying vec2 q;uniform vec2 span;void main(){q=position.xy*span/1440.;gl_Position=vec4(position.xy,1.,1.);}',
          fragmentShader: backdrop,
          depthTest: false,
          depthWrite: false,
        }),
    ),
  )
  sky.frustumCulled = false
  sky.renderOrder = -1e6
  sky.name = 'Cloud canal · sky'
  k.group.add(sky)
  const build = () => {
    // Distant islands use a lighter silhouette in every tier. Spend the
    // finer tessellation on the closest lanterns, petals and eaves.
    const p = new Paper(true, s, r, road ? 6200 : low ? 3072 : 9400)
    const full = k.quality === 'high'
    const close = (draw: () => void) => (full && !road && !house ? p.refine(draw) : draw())
    const cover = max(720, width)
    const side = [-1, 1] as const
    if (road) {
      // A closed 35m long circuit; each cluster wraps at a single common
      // coordinate to prevent slices of a roof from popping across the track.
      for (const d of side) {
        for (let i = 0; i < (low ? 4 : 5); i++) {
          const z = -2 - i * (low ? 8.75 : 35 / 5) + d * 1.47,
            base = 1.28 + 0.437 * r()
          const x = d * (5.85 + r() * 0.92)
          if (i === 2) p.carp(x, -0.441, z, 0.69, -d, d > 0 ? 0.95 : 0.11, z)
          else
            p.island(
              x,
              -1.63 - 1.38 * r(),
              z,
              base,
              i + (d > 0 ? 1 : 0),
              i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 3,
              z,
            )
        }
        if (!low || wide)
          for (let i = 0; i < (low ? 3 : 6); i++) {
            const z = -1.76 - (35 * i) / (low ? 3 : 6)
            p.cluster(
              d * (10.47 + 3 * r()),
              -2.2 - 4 * r(),
              z,
              1.98 + 1.91 * r(),
              () => {
                p.cloud(0, 0, 0, 1, s.night ? 0x9692d6 : 0xf8fcff)
                if (!low && i % 3 === 1) p.pagoda(0.21, 0.25, -0.08, 0.67, 2, 0.36)
              },
              1,
              0,
              z,
            )
          }
        for (let i = 0; i < 7; i++) {
          const z = -1.65 - i * 5
          p.cluster(
            3.75 * d,
            0,
            z,
            1,
            () => {
              p.box(0, 0.451, 0, 0.069, 0.92, 0.066, 0x8a3324)
              p.box(0, 0.912, 0, 0.201, 0.068, 0.183, 0xffbb3d)
              p.lantern(0, 0.669, 0, 0.301, (i + 1) / 8, i % 2 === 1)
              if (!low && i % 2 === 0) flower(p, 0.094 * d, 0.99, 0.17, 0.243, i * 0.87)
            },
            1,
            0,
            z,
          )
        }
      }
    } else {
      // The house occupies the central 2/3 of the screen. Keep a quieter,
      // deeper band there and build out the outer ring on large screens.
      const levels = house ? 1 : 2
      const base = house ? -189 : -104
      for (const d of side) {
        if (house) {
          p.island(d * 339, base - d * 99, -232, 98, 1 + d, levels + (d < 0 ? 1 : 0))
          p.carp(d * 310, d > 0 ? 216 : 179, -221, d > 0 ? 38 : 30, -d, d === 1 ? 0.934 : 0.143)
        } else {
          p.island(d * 345, base + d * 16, -159, 129, 2 - d, levels + (d > 0 ? 1 : 0))
          close(() => p.carp(d * 289, 229 - d * 8, 5, d > 0 ? 56 : 51, -d, d === 1 ? 0.98 : 0.1))
        }
        if (!low) {
          p.island(d * (467 + 55 * r()), 49 + d * 58, -332, 163, d + 1, 2)
          p.cloud(d * 264, -155, -123, 83, s.night ? 0x929ada : 0xfff9fc)
          p.cloud(d * 252, 246, -282, 107, s.night ? 0xab9ddc : 0xe5fbff)
          p.blossom(d * 346, house ? -407 : -287, 103, 99)
          p.blossom(d * 292, house ? -482 : -337, 91, 54)
          for (let i = 0; i < 3; i++)
            flower(p, d * (305 + i * 30), (house ? -415 : -309) + i * 54, 208, 25 + i * 5, d * 0.41)
        }
        const n = low
          ? min(1, Math.floor(cover / 1220))
          : min(house ? 3 : 4, ceil(max(0, cover * 0.5 - 409) / 297))
        for (let i = 0; i < n; i++) {
          const x = d * (648 + 301 * i)
          if (house) {
            // Silhouette only at the outer edge of the ultrawide canal.
            p.cloud(x, -152, -205, 209, s.night ? 0x9896cc : 0xfcf8ff)
            p.pagoda(x, -97, -198, 92, 1, d * 0.194)
          } else p.island(x, -174 + sin(i * 7 + d) * 98, -49, 163, i, 2 + (i % 2))
          if (!low) {
            p.cloud(x - 77, 204, -282, 120, s.night ? 0x8f86d5 : 0xf1fcff)
            p.blossom(x + 32, -536, 158, 113)
          }
        }
        if (wide && !low)
          p.carp(
            Math.max(705, width * 0.4) * d,
            147 + d * 72,
            house ? -174 : 130,
            house ? 73 : 114,
            -d,
            d > 0 ? 0.67 : 0.275,
          )
        // Sweeping strings of hanging red lanterns run out to the horizon.
        const dir = d * max(355, width * 0.51)
        const y0 = house ? 394 : 520
        const count = low ? 4 : Math.max(7, ceil(abs(dir) / 66))
        for (let i = 0; i < count; i++) {
          const u = i / count,
            v = (i + 1) / count
          const y = (u: number) => y0 + 133 * u * u - 46 * sin(PI * u) + 13 * d * u
          p.line([dir * u, y(u), 67], [dir * v, y(v), 67], 6, 0x652437)
          if (i % 2 === 1 || i === count - 1)
            close(() => p.lantern(dir * v, y(v) - 58, 103, 28 + 15 * v, v, i % 3 === 2))
        }
        if (house) {
          // Reuse the source cottage as a small canal-side stall. The ceramic
          // roof and window lighting are authored separately.
          const g = k.geometry('prop_cottage_house', true)
          const xyz = g.getAttribute('position'),
            color = g.getAttribute('color'),
            ids = []
          for (let j = 0; j < xyz.count; j++) {
            const tint = new T.Color(color.getX(j), color.getY(j), color.getZ(j))
            ids.push(
              p.point(
                d * 305 + xyz.getX(j) * 69,
                -290 + xyz.getY(j) * 66,
                xyz.getZ(j) * 68 - 120,
                tint.getHex(),
              ),
            )
          }
          if (g.index)
            for (let i = 0; i < g.index.count; i += 3)
              p.tri(ids[g.index.getX(i)], ids[g.index.getX(i + 1)], ids[g.index.getX(i + 2)])
        }
      }
      const maxCount = house && low ? 5 : low ? 8 : 24
      for (let j = 0; j < maxCount; j++) {
        const x = (j % 2 ? 1 : -1) * (111 + r() * (cover * 0.5 - 98))
        const a = (j + 0.5) / maxCount
        const z = -304 + r() * 225,
          b = 6 + 16 * r(),
          y = -448 + 688 * r()
        p.fx(5, a, 0, () => {
          p.patch(x, y, z, b, b * 1.364, j % 3 ? 0xffbb36 : 0xff8257, r() * 0.28 - 0.14)
          p.patch(x, y - 2, z + 1, b * 0.49, b * 0.76, 0xfff7b5)
        })
      }
      for (let i = 0; i < (low ? 27 : 82); i++) {
        const x = (r() - 0.5) * cover,
          y = 0,
          z = r() * 171
        const phase = r(),
          size = 2 + 6 * r()
        p.fx(6, phase, r(), () => {
          p.patch(
            x,
            y,
            z,
            size * 1.73,
            size,
            s.index === 3 ? 0xffffff : s.index === 1 ? 0xc6fa65 : s.index === 2 ? 0xff8617 : 0xffaeca,
            phase * 12,
          )
        })
      }
    }
    return p.geo()
  }
  const district = road ? 'gate' : house ? 'screw' : 'square'
  const version = [k.quality, level.seed, s.index, width].join('/')
  const city = new T.Mesh(
    k.fixture ? k.fixture('market:' + district, version, build) : build(),
    surface(
      road ? 'road' : 'market',
      () =>
        new T.ShaderMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          defines: road ? { SKY_ROAD: 1 } : {},
          uniforms,
          vertexShader: skylineVertex,
          fragmentShader: skylineFragment,
        }),
    ),
  )
  city.name = 'Lantern market · ' + place
  city.frustumCulled = false
  city.renderOrder = -8
  city.userData.season = s.index
  k.group.add(city)
  return result(city)
}
