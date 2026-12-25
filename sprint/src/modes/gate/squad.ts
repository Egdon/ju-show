import * as T from 'three'
import type { Stage } from '../../core/types'
import { kitten, packKitten, type Detail } from '../../world/kittens'

export function follower(k: Stage, detail: Detail) {
  const backup = () => packKitten(kitten(detail, true))
  return k.fixture?.('gate:kitten:' + detail, '1', backup) ?? backup()
}

// Local-space markings stay attached when the formation banks. The instance
// colour carries a coat index and a stride, so no extra batches or textures
// are needed when the first nine cats move to the higher detail mesh.
export function fur() {
  return new T.ShaderMaterial({
    vertexColors: true,
    vertexShader: `
      varying vec3 accent;
      varying vec2 part;
      varying vec3 p, facing;
      varying float coat;
      void main(){
        coat=instanceColor.r;
        float bodyPart=floor(color.a*.5);
        accent=sqrt(color.rgb);
        part=vec2(bodyPart,mod(color.a,2.));
        p=position;
        vec3 v=p;
        float stride=instanceColor.g;
        if(bodyPart==2. || bodyPart==3.){
          v.z+=stride*sign(p.x)*.06;
          v.y+=max(0.,stride*sign(p.x))*.046;
        }
        if(bodyPart==6.)v.y+=.064*stride*smoothstep(.10,.36,p.x);
        if(bodyPart==4. || bodyPart==5.)v.z-=stride*sign(p.x)*.06;
        facing=normalMatrix*mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      varying vec3 accent;
      varying vec2 part;
      varying vec3 p, facing;
      varying float coat;
      float spot(vec2 d,vec2 size){
        return 1.-smoothstep(.88,1.05,length(d/size));
      }
      void main(){
        vec3 cream=vec3(1.,.946,.826), ink=vec3(.137,.114,.17);
        vec3 ginger=vec3(1.,.56,.16), pink=vec3(1.,.48,.53);
        float x=abs(p.x),y=p.y,z=p.z;
        vec2 q=vec2(x,y);
        vec3 c;
        if(coat<1.5){
          bool orange=coat<.5;
          c=orange?ginger:vec3(.705,.819,.921);
          vec3 stripe=orange?vec3(.71,.25,.075):vec3(.25,.349,.495);
          // A centre blaze and two pairs of swept stripes reach the nape.
          float h=smoothstep(.51,.82,y);
          float lines=max(1.-smoothstep(.036*h,.036*h+.012,x),
                          1.-smoothstep(.046*h,.046*h+.012,abs(x-.10-.31*(y-.54))));
          float side=1.-smoothstep(.023,.035,abs(y-.51-.28*x));
          c=mix(c,stripe,max(lines*h,side*smoothstep(.21,.34,x)));
        }else if(coat<2.5){
          c=cream;
          c=mix(c,ginger,spot(p.xy-vec2(-.26,.72),vec2(.265,.285)));
          c=mix(c,ink,spot(p.xy-vec2(.28,.83),vec2(.212,.293)));
          if(z<0.)c=mix(c,ink,spot(p.xy-vec2(-.17,.32),vec2(.14,.145)));
        }else{
          c=vec3(.155,.166,.245);
          if(z>.12)c=mix(c,cream,1.-smoothstep(.0,.02,x-.40*(.77-y)));
          if(z<0.)c=mix(c,cream,1.-smoothstep(.466,.49,y+.40*x));
        }
        if(abs(part.x-1.)>.1){
          c=mix(accent,c,part.y);
          if(part.x>5.5){
            if(coat>2.5)c=ink;
            if(coat>1.5 && coat<2.5)c=ginger;
            if(coat>.5 && coat<1.5)c=vec3(.43,.58,.74);
            c=mix(c,cream,smoothstep(.28,.32,y));
          }
        }else if(z>-.01){
          float ear=spot(q-vec2(.271,.882),vec2(.036,.061));
          c=mix(c,pink,ear);
          c=mix(c,cream,spot(q-vec2(.07,.49),vec2(.16,.115)));
          c=mix(c,pink,spot(q-vec2(.242,.521),vec2(.065,.033)));
          c=mix(c,ink,spot(q-vec2(.142,.604),vec2(.062,.081)));
          c=mix(c,vec3(1.),spot(q-vec2(.125,.635),vec2(.023)));
          c=mix(c,ink,spot(q-vec2(0.,.522),vec2(.038,.025)));
          float smile=abs(length(q-vec2(.048,.52))-.053);
          if(y<.50)c=mix(c,ink,1.-smoothstep(.007,.014,smile));
        }
        vec3 n=normalize(facing);
        float light=.79+.29*dot(n,vec3(-.41,.78,.47));
        float rim=1.-clamp(n.z,0.,1.);
        gl_FragColor=vec4(c*vec3(1.04,1.,.98)*light+.17*rim*rim,1.);
      }`,
  })
}

// A shallow lacquered shell between the ears, rolled gold brim, red plume
// and a gold centre rib visible from the chase camera. One indexed mesh.
export function guardHelmet(low: boolean) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const tint = new T.Color()
  const gold = 0xffbd2e,
    shell = 0x155371
  function vertex(x: number, y: number, z: number, color: number) {
    positions.push(x, y, z)
    colors.push(...tint.setHex(color).toArray())
    return positions.length / 3 - 1
  }
  const sides = low ? 6 : 10
  function ring(rx: number, y: number, rz: number, paint: number) {
    const row: number[] = []
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides
      row.push(vertex(rx * Math.sin(a), y + 0.036 * Math.sin(a) ** 2, 0.018 + rz * Math.cos(a), paint))
    }
    return row
  }
  function join(bottom: number[], top: number[]) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      indices.push(bottom[i], bottom[j], top[i])
      if (top[i] !== top[j]) indices.push(top[i], bottom[j], top[j])
    }
  }
  join(ring(0.267, 0.722, 0.307, 0xc56611), ring(0.264, 0.78, 0.279, 0xffdf60))
  const upper = ring(0.197, 0.884, 0.19, shell)
  join(ring(0.264, 0.78, 0.279, shell), upper)
  join(upper, Array(sides).fill(vertex(0, 0.955, 0.018, shell)))
  // A tapered comb with a bright leading edge.
  const crest = new T.OctahedronGeometry(1).getAttribute('position')
  for (let i = 0; i < crest.count; i++) {
    const y = crest.getY(i)
    indices.push(
      vertex(crest.getX(i) * 0.07, 0.98 + y * 0.102, crest.getZ(i) * 0.16 - 0.08 * y, y > 0 ? 0xff754c : 0xda1035),
    )
  }
  for (const sign of [-1, 1]) {
    const row = [[0.78, 0.281], [0.885, 0.192], [0.957, 0]]
    for (let i = 0; i < row.length; i++) {
      const [y, z] = row[i]
      const j = vertex(-0.025 * sign, y, 0.018 + z * sign, gold)
      vertex(0.025 * sign, y, 0.018 + z * sign, gold)
      if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
