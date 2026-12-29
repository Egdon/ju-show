import * as T from 'three'
import { MeshoptDecoder } from '../../node_modules/meshoptimizer/meshopt_decoder_reference.js'
// Authored pigments in the original Blender file, regraded for a small display.
const pigment = [
  0xff902c, 0xfff0d6, 0xcf521b, 0xe01448, 0xffd54c, 0xff6689, 0xff8999, 0xf63752, 0x49182c, 0x250c26,
  0xfffffb, 0x944318, 0x220f23, 0xfffdf7, 0xffad12, 0xd56912, 0x23eddf, 0x990b32, 0x00bc84,
].map((v) => new T.Color(v))
export type MascotKit = {
  high: T.BufferGeometry
  low: T.BufferGeometry
  soles: [number[], number[]]
  stitches?: [child: number, parent: number][]
}
export function readMascot(buffer: ArrayBuffer): MascotKit {
  if (buffer.byteLength < 32) throw Error('Missing character data')
  const [mark, count, byteLen, nf, detail, nl, simple, bones] = new Uint32Array(buffer, 0, 8)
  const v2 = mark === 0x324f454d
  if (
    (!v2 && mark !== 0x574f454d) ||
    bones !== 24 ||
    nf > 300000 ||
    nl > nf ||
    nl % 3 !== 0 ||
    nf % 3 !== 0 ||
    count < 3 ||
    count > 65535 ||
    byteLen + detail + simple + 32 !== buffer.byteLength
  )
    throw Error('Invalid mascot table')
  const stride = v2 ? 16 : 12
  const soles: [number[], number[]] = [[], []]
  const stitches: [number, number][] = []
  const slot = new Int8Array(bones * bones).fill(-1)
  const v = new Uint8Array(stride * count),
    data = new DataView(v.buffer)
  MeshoptDecoder.decodeVertexBuffer(v, count, stride, new Uint8Array(buffer, 32, byteLen))
  const pos = new Float32Array(count * 3),
    normal = new Int8Array(count * 3),
    color = new Uint16Array(count * 3),
    params = new Uint8Array(count * 3),
    seamData = new Uint8Array(count * 2)
  for (let i = 0; i < count; i++) {
    const j = i * stride,
      idx = i * 3
    for (let d = 0; d < 3; d++) {
      pos[idx + d] = data.getInt16(j + d * 2, true) / 8192
      normal[idx + d] = data.getInt8(j + d + 6)
    }
    const material = v[j + 9],
      joint = v[j + 11]
    if (!pigment[material] || joint >= bones) throw Error('Invalid character part')
    if ((joint === 15 || joint === 16) && pos[idx + 1] < 0) soles[joint - 15].push(idx)
    const c = pigment[material]
    color[idx] = Math.round(c.r * 65535)
    color[idx + 1] = Math.round(c.g * 65535)
    color[idx + 2] = Math.round(c.b * 65535)
    params[idx] = material
    params[idx + 1] = v[j + 10]
    params[idx + 2] = joint
    if (v2) {
      const joint2 = v[j + 12]
      if (joint2 >= bones) throw Error('Invalid character seam')
      const weight = v[j + 13]
      if (weight && joint !== joint2) {
        const key = joint * bones + joint2
        if (slot[key] < 0) slot[key] = stitches.push([joint, joint2]) - 1
        seamData[i * 2] = slot[key]
        seamData[i * 2 + 1] = weight
      }
    }
  }
  const p = new T.BufferAttribute(pos, 3),
    n = new T.BufferAttribute(normal, 3, true)
  const rgb = new T.BufferAttribute(color, 3, true),
    tags = new T.BufferAttribute(params, 3),
    seam = new T.BufferAttribute(seamData, 2)
  function tier(offset: number, size: number, m: number) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', p)
    g.setAttribute('normal', n)
    g.setAttribute('color', rgb)
    g.setAttribute('plush', tags)
    g.setAttribute('seam', seam)
    const ix = new Uint16Array(m)
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer), m, 2, new Uint8Array(buffer, offset, size))
    g.setIndex(new T.BufferAttribute(ix, 1))
    // The bind-pose vertices are in joint-local coordinates.
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 1.57, 0), 2.1)
    g.boundingBox = new T.Box3(new T.Vector3(-1.73, -0.09, -1.17), new T.Vector3(1.73, 3.22, 1.65))
    return g
  }
  return {
    high: tier(32 + byteLen, detail, nf),
    low: tier(32 + byteLen + detail, simple, nl),
    soles,
    stitches: v2 ? stitches : undefined,
  }
}

// The packer bakes the closed cape directly into MEO2. Original MEOW files
// use this same pattern on load, with their existing cape vertex slots.
export function weaveCape(
  columns: number,
  at: (column: number, ring: number) => number,
  vertex: (index: number, p: T.Vector3, n: T.Vector3, mat: number, ao: number) => void,
  detail: number[],
  lite: number[],
) {
  const point = (u: number, t: number) =>
    new T.Vector3(
      u * (0.48 + 0.66 * t) - 0.53 * t * t,
      0.016 - 0.937 * t + (0.137 * u * u + 0.029 * Math.cos(6.1 * u)) * t,
      -0.62 * t - 0.118 * Math.sin(t * Math.PI) + 0.082 * t * Math.sin(7.8 * u + 0.67 * t),
    )
  for (let i = 0; i <= columns; i++) {
    const u = (2 * i) / columns - 1
    for (let j = 0; j <= 5; j++) {
      const t = j / 5
      const p = point(u, t)
      const tangent = point(u + 0.001, t)
        .sub(p)
        .normalize()
      const n = tangent
        .clone()
        .cross(point(u, t + 0.001).sub(p))
        .normalize()
      const ao = Math.round(183 + 65 * t)
      vertex(at(i, j), p.clone().addScaledVector(n, 0.026), n, 3, ao)
      vertex(at(i, 11 - j), p.clone().addScaledVector(n, -0.026), n.clone().negate(), 3, ao)
      if (j !== 5) continue
      // A continuous rounded piping follows the exact centre of the hem.
      const down = n.clone().cross(tangent)
      for (let r = 0; r < 6; r++) {
        const a = (Math.PI * r) / 3
        const out = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(down, Math.sin(a))
        vertex(at(i, 12 + r), p.clone().addScaledVector(out, 0.042), out, 4, 248)
      }
    }
  }
  for (const next of [detail, lite]) {
    const step = next === detail ? 1 : 2
    const fabric = next === detail ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [0, 2, 4, 5, 6, 7, 9, 11]
    for (const loop of [fabric, [12, 13, 14, 15, 16, 17]]) {
      for (let i = 0; i < columns; i += step) {
        for (let j = 0; j < loop.length; j++) {
          const a = loop[j],
            b = loop[(j + 1) % loop.length]
          next.push(at(i, a), at(i + step, a), at(i, b), at(i, b), at(i + step, a), at(i + step, b))
        }
      }
    }
    for (const i of [0, columns]) {
      const start = next.length
      for (let j = 0; j < fabric.length / 2 - 1; j++) {
        const a = fabric[j],
          b = fabric[j + 1]
        next.push(at(i, a), at(i, b), at(i, 11 - b), at(i, a), at(i, 11 - b), at(i, 11 - a))
      }
      for (let j = 13; j < 17; j++) next.push(at(i, 12), at(i, j), at(i, j + 1))
      if (i === columns)
        for (let j = start; j < next.length; j += 3) [next[j], next[j + 1]] = [next[j + 1], next[j]]
    }
  }
}

export function finishMascot({ high, low, stitches }: MascotKit) {
  if (stitches) return
  const { position, normal, color, plush } = high.attributes
  const slots: number[] = []
  for (let i = 0; i < plush.count; i++) if (plush.getZ(i) === 20) slots.push(i)
  const columns = Math.min(24, 2 * Math.floor((slots.length / 18 - 1) / 2))
  if (columns < 8) return
  const vertex = (idx: number, p: T.Vector3, n: T.Vector3, mat: number, ao: number) => {
    position.setXYZ(idx, p.x, p.y, p.z)
    normal.setXYZ(idx, n.x, n.y, n.z)
    const c = pigment[mat]
    color.setXYZ(idx, c.r, c.g, c.b)
    plush.setXYZ(idx, mat, ao, 20)
  }
  const retained = (g: T.BufferGeometry) => {
    const index = g.index!
    const next: number[] = []
    for (let j = 0; j < index.count; j += 3) {
      const i = index.getX(j),
        joint = plush.getZ(i),
        mat = plush.getX(i)
      // Paint the tail rings and cheek rouge on the underlying fur, avoiding
      // intersections with the separately simplified raised appliqués.
      if (joint === 20 || (joint === 19 && mat === 2)) continue
      if (joint === 1 && (mat === 7 || (mat === 6 && Math.abs(position.getX(i)) > 0.4))) continue
      next.push(i, index.getX(j + 1), index.getX(j + 2))
    }
    return next
  }
  const detail = retained(high),
    lite = retained(low)
  weaveCape(columns, (i, ring) => slots[i * 18 + ring], vertex, detail, lite)
  high.setIndex(detail)
  low.setIndex(lite)
}

// 24 affine 3x4 joints, one draw call. No bone textures or animated GLB data
// on the hot path. Back-light and sky colour are independent of camera zoom.
export function plush(matrices: Float32Array) {
  return new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: {
      rig: { value: matrices },
      stitchRig: { value: new Float32Array(8 * 12) },
      tick: { value: 0 },
      goldLevel: { value: 0 },
      dusk: { value: 0 },
      fury: { value: 0 },
      shadesLift: { value: 0 },
    },
    vertexShader: `
     attribute vec3 plush;
     attribute vec2 seam;
     uniform vec4 rig[72], stitchRig[24]; uniform float tick, shadesLift;
     varying vec3 norm; varying vec3 col; varying vec2 mask; varying vec3 pt;
     varying vec3 localP; varying vec4 original;
     void main(){
       int j=int(plush.z+.5)*3;
       vec4 a=rig[j],b=rig[j+1],c=rig[j+2];
       vec3 p=position;original=vec4(p,plush.z);
       if(plush.z==0.&&plush.x==4.){
         // Shorten the old collar loop into a bail above the green stone.
         p.xy=vec2(.32*p.x,1.04+.31*(p.y-1.05));
       }
       if(plush.z==22.){
         // A rounded jade tablet in the original gold bezel. Recess the
         // old stamp into its backing, leaving the stone face uninterrupted.
         if(plush.x==4.)p.z-=.08;
         vec2 span=abs(p.xy);
         p.xy*=mix(1.,length(span)/max(.001,max(span.x,span.y)),.56);
         p.y*=1.08;
       }
       vec3 localNormal=normal;
       if((plush.z==4.||plush.z==5.)&&plush.x==8.)p.z-=.012;
       if(plush.x>=19.&&plush.x<=21.){
         float tilt=shadesLift*1.03;
         mat2 swing=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt));
         p.yz=vec2(.14,.012)+swing*(p.yz-vec2(.14,.012));
         localNormal.yz=swing*localNormal.yz;
       }else if(plush.x==24.){
         p.y+=.016*sin(tick*33.2+6.*p.x)+.008*cos(tick*22.);
         p.x*=1.+.047*sin(24.*tick);
       }
       if(plush.z==1.&&plush.x==2.){
         // Comb the raised stripe normals into the surrounding velvet.
         localNormal=normalize(mix(normal,normalize(p*vec3(.94,1.35,1.61)),.83));
       }
       if(plush.z==20.){
         float d=smoothstep(.01,.89,-p.y);
         float phase=p.x*3.9+tick*5.8;
         p.z+=sin(phase)*.054*d;
         p.y+=sin(phase-.86)*.046*d*d;
         localNormal.x-=.21*d*cos(phase)*normal.z+.18*d*d*cos(phase-.86)*normal.y;
       }
       vec4 pos=vec4(p,1.);
       mat3 axes=mat3(vec3(a.x,b.x,c.x),vec3(a.y,b.y,c.y),vec3(a.z,b.z,c.z));
       vec3 correction=max(vec3(.000001),vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
       vec3 n=axes*(localNormal/correction);
       localP=vec3(dot(a,pos),dot(b,pos),dot(c,pos));
       float w2=seam.y/255.;
       if(w2>.001){
         int j2=int(seam.x+.5)*3;
         vec4 a2=stitchRig[j2],b2=stitchRig[j2+1],c2=stitchRig[j2+2];
         mat3 ax2=mat3(vec3(a2.x,b2.x,c2.x),vec3(a2.y,b2.y,c2.y),vec3(a2.z,b2.z,c2.z));
         vec3 cor2=max(vec3(.000001),vec3(dot(ax2[0],ax2[0]),dot(ax2[1],ax2[1]),dot(ax2[2],ax2[2])));
         localP=mix(localP,vec3(dot(a2,pos),dot(b2,pos),dot(c2,pos)),w2);
         n=mix(n,ax2*(localNormal/cor2),w2);
       }
       vec4 mvPosition=modelViewMatrix*vec4(localP,1.);
       norm=normalize(normalMatrix*n);
       col=color;mask=vec2(plush.x,plush.y/255.);pt=mvPosition.xyz;
       gl_Position=projectionMatrix*mvPosition;
     }`,
    fragmentShader: `
     varying vec3 norm;varying vec3 col; varying vec2 mask;varying vec3 pt; varying vec3 localP; varying vec4 original;
     uniform float tick;uniform float goldLevel;uniform float dusk;uniform float fury;
     float sat(float n){return clamp(n,0.,1.);}
     vec3 roll(vec3 c){
       vec3 top=max(c-.77,vec3(0.));
       return min(c,vec3(.77))+top/(1.+top*4.36);
     }
     void main(){
       vec3 N=normalize(norm),V=normalize(-pt);
       if(!gl_FrontFacing)N=-N;
       float m=floor(mask.x+.5);
       float ao=smoothstep(.04,.98,mask.y);
       float k=max(0.,dot(N,vec3(-.46,.703,.545)));
       float f=dot(N,vec3(.85,.25,.465))*.5+.5;
       float w=clamp(.44+.56*dot(N,vec3(-.49,.73,.47)),0.,1.);
       float edge=pow(1.-sat(dot(N,V)),2.95);
       vec3 color=col;
       if(m==0.&&abs(original.w-1.)<.1){
          vec3 v=original.xyz;
          // Darker nape, three tapered tabby stripes and cream neck tuft.
          float x=abs(v.x);
          float len=smoothstep(.166,.775,v.y);
          float band=1.-smoothstep(.051,.073,x/(.12+len*1.24));
          float side=1.-smoothstep(.041,.065,abs(x-.122-v.y*.174)/(.22+len));
          float back=smoothstep(.2,.46,-v.z)*max(band*smoothstep(.17,.28,v.y),side*smoothstep(.29,.41,v.y));
          float outer=1.-smoothstep(.01,.064,abs(v.y-.069+.091*cos(x*7.8)));
          back=max(back,outer*smoothstep(.49,.94,x)*smoothstep(.18,.44,-v.z));
          color=mix(color,vec3(.59,.074,.012),.92*back);
          color=mix(color,vec3(1.,.728,.399),smoothstep(.424,.666,-v.y+.05*cos(v.x*9.))*smoothstep(.14,.37,-v.z));
       }
       
       vec3 R=reflect(-V,N);
       float metal=step(13.7,m)*step(m,16.3)+1.-step(.1,abs(m-4.));
       float eye=step(10.8,m)*step(m,12.2);
       float shine=pow(sat(dot(R,normalize(vec3(-.67,.82,.97)))),44.);
       float back=pow(sat(dot(N,normalize(vec3(.64,.62,-.55)))),2.5);
       vec3 sky=mix(vec3(1.,.77,.48),vec3(.69,.86,1.),dusk);
       // Coloured penumbra: warm bounce on cream cheeks, lilac under the paws.
       vec3 ambient=mix(vec3(.362,.148,.146),vec3(1.287,1.179,1.097),w);
       ambient+=f*vec3(.094,.117,.151)+pow(1.-w,3.)*vec3(.115,.054,.083);
       vec3 shadow=mix(vec3(.57,.415,.39),vec3(1.),ao);
       if(m==19.){
          float y=original.y;
          float x=original.x-.432*sign(original.x);
          float streak=x-.58*y+.044*R.x;
          float bands=1.-smoothstep(.025,.047,abs(streak+.106));
          bands+=.58*(1.-smoothstep(.005,.015,abs(streak+.022)));
          color=mix(vec3(.005,.004,.017),vec3(.043,.102,.177),smoothstep(-.14,.32,y));
          color+=vec3(.44,.62,.78)*bands*smoothstep(-.19,.27,y);
          color+=vec3(.043,.072,.121)*exp(-abs(y-.18+.07*x)*20.)+.019*edge;
       }else if(m==21.){
          color=vec3(.008,.007,.017)+vec3(.021,.025,.049)*w;
          color+=vec3(.15,.17,.23)*(shine+.33*edge+.32*exp(-10.*abs(R.y-.57)));
       }else if(m>=22.){
          vec2 p=original.xy+vec2(0.,m==22.?.489:.464);
          color=vec3(.055,.004,.023);
          if(m==22.){
            float teeth=smoothstep(.072,.086,p.y)-smoothstep(.135,.145,p.y);
            float fang=smoothstep(.006,.012,.28*p.y+.016-abs(abs(p.x)-.164));
            color=mix(color,vec3(1.,.916,.811),max(teeth,fang)*step(abs(p.x),.268));
          }
          if(m<24.){
            vec2 lip=(p-vec2(0.,m==22.?-.149:-.134))/(m==22.?vec2(.226,.082):vec2(.10,.066));
            color=mix(color,vec3(.97,.073,.19),1.-smoothstep(.90,1.,length(lip)));
          }
       }else if(m==18.){
          // Milky green carving, translucent lower edge and a recessed coin hole.
          vec2 uv=original.xy/.16;
          float d=length(uv);
          float veins=sin(uv.y*15.+uv.x*6.+1.4*sin(uv.x*3.-uv.y*5.));
          color=mix(vec3(.001,.14,.086),vec3(.036,.92,.551),.56-.38*uv.y+.074*veins);
          color+=vec3(.25,1.,.81)*(.34*pow(d,4.)+.37*exp(-28.*abs(d-.76)));
          float core=max(abs(uv.x),abs(uv.y));
          color=mix(color,vec3(.005,.114,.060),1.-smoothstep(.13,.21,core));
          color+=vec3(1.,.79,.24)*exp(-55.*abs(core-.23));
          color+=vec3(.75,.97,.98)*(shine+.39*exp(-26.*abs(uv.y-.47-uv.x*.37)));
       }else if(m==0.||m==1.||m==2.){
          if(abs(original.w-1.)<.1&&original.z>.35){
            vec2 d=(vec2(abs(original.x),original.y)-vec2(.647,-.198))/vec2(.175,.091);
            float blush=exp(-1.34*dot(d,d));
            color=mix(color,vec3(1.,.119,.205),.92*blush);
          }else if(abs(original.w-19.)<.1){
            vec3 p=original.xyz;
            float bandA=abs(p.x+.63-.16*p.y);
            float bandB=abs(dot(p.xy,vec2(.74,-.673))+.733);
            float bandC=abs(p.y-.346-.09*(p.x+1.));
            float stripe=1.-smoothstep(.028,.045,min(bandA,min(bandB,bandC)));
            color=mix(vec3(1.,.274,.026),vec3(.59,.071,.011),stripe);
            color=mix(color,vec3(1.,.869,.67),smoothstep(.451,.492,p.y+.058*p.z));
            ao=mix(ao,1.,.76);
          }
          vec3 velvet=mix(vec3(.485,.288,.282),vec3(1.18,1.122,1.065),smoothstep(.01,1.,w));
          velvet+=vec3(.082,.083,.114)*f;
          color*=velvet*mix(vec3(.51,.345,.302),vec3(1.),ao);
          float fuzz=pow(1.-sat(dot(N,V)),1.88)*(.29+.71*ao);
          color+=sky*((.198+.34*back)*fuzz+.024*k*k+.132*back);
          // Short, object-locked fibres. The nap never follows the screen.
          float grain=fract(52.982*fract(dot(floor(original.xyz*vec3(193.,117.,179.)),vec3(.06711056,.00583715,.011235))));
          color*=.974+grain*.052;
          color*=.67+.33*smoothstep(.001,.211,localP.y);
          if(original.w<.5)color*=1.-.26*smoothstep(.852,1.17,localP.y);
          if(m==0.)color+=vec3(.124,.046,.006)*(1.-w);
          color=roll(color);
       }else if(m==3.&&abs(original.w-20.)<.1){
          float silk=pow(1.-sat(abs(dot(N,V))),1.55);
          float fold=pow(sat(dot(R,normalize(vec3(-.36,.74,.69)))),8.);
          color=col*(.56+.64*w)+vec3(.31,.078,.097)*(silk+.57*fold);
          color*=.72+.28*ao;
       }else if(metal>.5||m==20.){
          float a=R.y+.083*R.x;
          float strip=exp(-abs(a-.38)*11.)+.65*exp(-abs(a+.48)*17.);
          float key=pow(sat(dot(R,normalize(vec3(.85,.28,.71)))),16.);
          color=col*(.46+.45*k+.55*a*a+.26*R.y)*(.73+.27*ao);
          color+=mix(vec3(1.,.78,.26),vec3(.25,1.,1.),step(15.9,m))*(strip*.57+key*.68+edge*.49);
          color+=vec3(shine*.96+pow(k,7.)*.26);
          color+=goldLevel*vec3(.22,.092,.007)*(.6+shine);
       }else if(eye>.5){
          color*=.95+1.5*pow(1.-w,1.54);
          color+=vec3(.068,.048,.112)*smoothstep(-.1,.94,R.y)+.032*edge;
          color+=vec3(.42,.37,.31)*shine;
          if(fury>.5){
            vec2 uv=original.xy/vec2(.172,.199);
            float radius=length(uv);
            float fire=.84+.13*sin(tick*14.+uv.y*7.);
            float edgeRing=exp(-12.*abs(radius-.73));
            float core=1.-smoothstep(.78,1.,length(uv*vec2(5.8,1.7)));
            color=mix(vec3(.57,.001,.014),vec3(1.84,.035,.012),1.-smoothstep(.2,1.,radius));
            color+=vec3(.93,.22,.018)*edgeRing*fire;
            color=mix(color,vec3(.118,.002,.016),core)+shine*vec3(.87,.26,.1);
          }
       }else if(m==13.){color=vec3(1.);}
       else if(m==10.){color=mix(vec3(.62,.49,.55),vec3(1.),.42+.39*w+.19*ao);}
       else{
          color*=ambient*shadow;
          color+=vec3(1.,.87,.87)*(shine*.17+edge*.062*ao+.013*k);
          if(m==3.||m==17.)color+=vec3(.21,.047,.032)*back;
       }
       gl_FragColor=vec4(color,1.);
       #include <colorspace_fragment>
     }`,
  })
}
