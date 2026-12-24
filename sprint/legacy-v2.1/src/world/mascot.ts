import * as T from 'three'
import { MeshoptDecoder } from '../../node_modules/meshoptimizer/meshopt_decoder_reference.js'
// Authored pigments in the original Blender file, regraded for a small display.
const pigment = [
  0xff8b26, 0xfff1da, 0xbb3c11, 0xe01448, 0xffd54c, 0xff6689, 0xff8999, 0xf63752, 0x49182c, 0x250c26,
  0xfffffb, 0x944318, 0x220f23, 0xfffdf7, 0xffad12, 0xd56912, 0x23eddf, 0x990b32, 0x057aba,
].map((v) => new T.Color(v))
export type MascotKit = { high: T.BufferGeometry; low: T.BufferGeometry }
export function readMascot(buffer: ArrayBuffer): MascotKit {
  if (buffer.byteLength < 32) throw Error('Missing character data')
  const [mark, count, byteLen, nf, detail, nl, simple, bones] = new Uint32Array(buffer, 0, 8)
  if (
    mark !== 0x574f454d ||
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
  const v = new Uint8Array(12 * count),
    data = new DataView(v.buffer)
  MeshoptDecoder.decodeVertexBuffer(v, count, 12, new Uint8Array(buffer, 32, byteLen))
  const pos = new Float32Array(count * 3),
    normal = new Int8Array(count * 3),
    color = new Float32Array(count * 3),
    params = new Uint8Array(count * 3)
  for (let i = 0; i < count; i++) {
    const j = i * 12,
      idx = i * 3
    for (let d = 0; d < 3; d++) {
      pos[idx + d] = data.getInt16(j + d * 2, true) / 8192
      normal[idx + d] = data.getInt8(j + d + 6)
    }
    const material = v[j + 9],
      joint = v[j + 11]
    if (!pigment[material] || joint >= bones) throw Error('Invalid character part')
    pigment[material].toArray(color, idx)
    params[idx] = material
    params[idx + 1] = v[j + 10]
    params[idx + 2] = joint
  }
  const p = new T.BufferAttribute(pos, 3),
    n = new T.BufferAttribute(normal, 3, true)
  const rgb = new T.BufferAttribute(color, 3),
    tags = new T.BufferAttribute(params, 3)
  function tier(offset: number, size: number, m: number) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', p)
    g.setAttribute('normal', n)
    g.setAttribute('color', rgb)
    g.setAttribute('plush', tags)
    const ix = new Uint16Array(m)
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer), m, 2, new Uint8Array(buffer, offset, size))
    g.setIndex(new T.BufferAttribute(ix, 1))
    // The bind-pose vertices are in joint-local coordinates.
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 1.57, 0), 2.1)
    g.boundingBox = new T.Box3(new T.Vector3(-1.73, -0.09, -1.17), new T.Vector3(1.73, 3.22, 1.65))
    return g
  }
  return { high: tier(32 + byteLen, detail, nf), low: tier(32 + byteLen + detail, simple, nl) }
}
// 24 affine 3x4 joints, one draw call. No bone textures or animated GLB data
// on the hot path. Back-light and sky colour are independent of camera zoom.
export function plush(matrices: Float32Array) {
  return new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: {
      rig: { value: matrices },
      tick: { value: 0 },
      goldLevel: { value: 0 },
      dusk: { value: 0 },
      fury: { value: 0 },
    },
    vertexShader: `
     attribute vec3 plush;
     uniform vec4 rig[72]; uniform float tick;
     varying vec3 norm; varying vec3 col; varying vec2 mask; varying vec3 pt;
     varying vec3 localP; varying vec4 original;
     void main(){
       int j=int(plush.z+.5)*3;
       vec4 a=rig[j],b=rig[j+1],c=rig[j+2];
       vec3 p=position;original=vec4(p,plush.z);
       if(plush.z>19.5&&plush.z<20.5){
         float d=smoothstep(.01,.91,-p.y);
         p.z+=sin(p.x*4.+tick*8.)*.076*d;
         p.y+=sin(p.x*3.1+tick*6.)*.067*d*d;
       }
       vec4 pos=vec4(p,1.);
       mat3 axes=mat3(vec3(a.x,b.x,c.x),vec3(a.y,b.y,c.y),vec3(a.z,b.z,c.z));
       vec3 correction=max(vec3(.000001),vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
       vec3 n=axes*(normal/correction);
       localP=vec3(dot(a,pos),dot(b,pos),dot(c,pos));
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
          float curve=.086+.009*sin(v.y*16.);
          float len=smoothstep(.166,.775,v.y);
          float band=1.-smoothstep(.058,.078,x/(.12+len*1.24));
          float side=1.-smoothstep(.048,.067,abs(x-.127-v.y*.204)/(.22+len));
          float back=smoothstep(.2,.46,-v.z)*max(band*smoothstep(.17,.28,v.y),side*smoothstep(.29,.41,v.y));
          float outer=1.-smoothstep(.01,.064,abs(v.y-.069+.091*cos(x*7.8)));
          back=max(back,outer*smoothstep(.49,.94,x)*smoothstep(.18,.44,-v.z));
          color=mix(color,vec3(.536,.052,.016),.834*back);
          color=mix(color,vec3(1.,.728,.399),smoothstep(.424,.666,-v.y+.05*cos(v.x*9.))*smoothstep(.14,.37,-v.z));
       }
       
       vec3 R=reflect(-V,N);
       float metal=step(13.7,m)*step(m,16.3)+1.-step(.1,abs(m-4.));
       float eye=step(10.8,m)*step(m,12.2);
       float shine=pow(sat(dot(R,normalize(vec3(-.67,.82,.97)))),44.);
       float back=pow(sat(dot(N,normalize(vec3(.64,.62,-.55)))),2.5);
       vec3 sky=mix(vec3(1.,.89,.72),vec3(.62,.86,1.),dusk);
       // Coloured penumbra: warm bounce on cream cheeks, lilac under the paws.
       vec3 ambient=mix(vec3(.362,.148,.146),vec3(1.287,1.179,1.097),w);
       ambient+=f*vec3(.094,.117,.151)+pow(1.-w,3.)*vec3(.115,.054,.083);
       vec3 shadow=mix(vec3(.57,.415,.39),vec3(1.),ao);
       if(m==0.||m==1.){
          color*=ambient*shadow;
          float fluff=(.185+.38*back)*(.25+.75*ao);
          color+=sky*(fluff*edge+.038*k*k+.2*back);
          // Very fine nap, fixed to the surface instead of the screen.
          float grain=fract(52.982*fract(dot(floor(original.xyz*177.),vec3(.06711056,.00583715,.011235))));
          color*=.982+grain*.035;
          float ground=.76+.24*smoothstep(.001,.159,localP.y);
          color*=ground;
          if(original.w<.5)color*=1.-.22*smoothstep(.852,1.17,localP.y);
          if(m==0.)color+=vec3(.142,.033,.003)*(1.-w);
          color=roll(color);
       }else if(metal>.5){
          float a=R.y+.083*R.x;
          float strip=exp(-abs(a-.38)*11.)+.65*exp(-abs(a+.48)*17.);
          float key=pow(sat(dot(R,normalize(vec3(.85,.28,.71)))),16.);
          color=col*(.46+.45*k+.55*a*a+.26*R.y)*(.73+.27*ao);
          color+=mix(vec3(1.,.78,.26),vec3(.25,1.,1.),step(15.9,m))*(strip*.57+key*.68+edge*.49);
          color+=vec3(shine*.96+pow(k,7.)*.26);
       }else if(eye>.5){
          if(fury>.5)color=mix(color,vec3(.78,.014,.055),m==11.?1.:.49);
          color*=.95+1.5*pow(1.-w,1.54);
          color+=vec3(.068,.048,.112)*smoothstep(-.1,.94,R.y)+.032*edge;
          color+=vec3(.42,.37,.31)*shine;
       }else if(m==13.){color=vec3(1.);}
       else if(m==10.){color=mix(vec3(.62,.49,.55),vec3(1.),.42+.39*w+.19*ao);}
       else{
          color*=ambient*shadow;
          color+=vec3(1.,.87,.87)*(shine*.17+edge*.062*ao+.013*k);
          if(m==3.||m==17.)color+=vec3(.21,.047,.032)*back;
          if(m==18.)color=mix(color,vec3(.015,.64,.53)*(.58+w),goldLevel);
       }
       gl_FragColor=vec4(color,1.);
       #include <colorspace_fragment>
     }`,
  })
}
