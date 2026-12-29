import * as T from 'three'

// Leave the shared crowd mesh untouched. Storing the fur mask in the alpha
// component fits the animal and its per-instance tint in eight attributes.
export function pigment(source: T.BufferGeometry) {
  const geometry = source.clone()
  // BufferGeometry.copy aliases userData. This transformed buffer belongs
  // to the board, unlike the immutable shared source in AssetBank.
  geometry.userData = {}
  const rgb = source.getAttribute('color'),
    fur = source.getAttribute('fur'),
    parts = source.getAttribute('bodyPart')
  const count = source.getAttribute('position').count
  const rgba = new Float32Array(4 * count)
  for (let i = 0; i < count; i++) {
    rgba[i * 4] = rgb?.getX(i) ?? 1
    rgba[i * 4 + 1] = rgb?.getY(i) ?? 1
    rgba[i * 4 + 2] = rgb?.getZ(i) ?? 1
    rgba[i * 4 + 3] = (fur?.getX(i) ?? 1) + 2 * (parts?.getX(i) ?? 0)
  }
  geometry.setAttribute('color', new T.BufferAttribute(rgba, 4))
  geometry.deleteAttribute('fur')
  geometry.deleteAttribute('bodyPart')
  geometry.computeBoundingBox()
  return geometry
}

export function plush() {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      uniform float seconds;
      varying vec3 pigment;
      varying vec3 n;
      varying float textile;
      void main(){
        mat3 axes=mat3(instanceMatrix);
        n=normalMatrix*axes*(normal/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
        float part=floor(color.a*.5);
        textile=mod(color.a,2.);
        pigment=color.rgb*mix(vec3(1.),instanceColor,textile);
        vec3 pos=position;
        float phase=instanceMatrix[3].x*.035+instanceMatrix[3].z*.05;
        float ear=smoothstep(.82,.97,pos.y);
        pos.x+=position.x*.104*ear*sin(phase+seconds*7.);
        pos.y+=.021*ear*sin(phase+seconds*7.);
        // Alternate the paws slightly while the queue hurries forward.
        float feet=1.-smoothstep(.03,.22,pos.y);
        pos.z+=feet*.047*sign(pos.x)*sin(seconds*9.+phase);
        if(part>5.5){
          float tail=smoothstep(.15,.39,pos.x);
          pos.z+=tail*.112*sin(phase+seconds*6.8);
          pos.y+=tail*.04*cos(phase+seconds*6.8);
        }else if(part>3.5){
          float skip=sin(phase+seconds*9.)*sign(pos.x);
          pos.y+=skip*.038;
          pos.z+=skip*.072;
        }
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec3 pigment;
      varying vec3 n;
      varying float textile;
      void main(){
        vec3 norm=normalize(n);
        float lit=dot(norm,normalize(vec3(-.48,.76,.68)));
        float soft=.46+.73*max(0.,lit)+.17*max(0.,norm.z);
        vec3 shade=pigment*mix(vec3(.98,.89,.94),vec3(1.,1.,1.),norm.y*.5+.5)*soft;
        float fuzz=pow(1.-max(0.,norm.z),1.9);
        shade+=textile*vec3(.18,.134,.081)*fuzz;
        gl_FragColor=vec4(shade,1.);
        #include <colorspace_fragment>
      }`,
  })
}

// True 3D low-poly convex kitten impostor (10 triangles) for distant low-spec
// queues: sculpted forehead ridge, twin 3D ear peaks, and convex chest volume
// with real 3D normals and vertex ear animation instead of a flat billboard.
function convexKittenImpostor() {
  const pos = new Float32Array([
    0.0, 0.56, 0.27, // 0: 3D muzzle/cheek crown
    0.0, 0.85, 0.14, // 1: forehead crest
    -0.46, 0.62, -0.06, // 2: left cheek
    0.46, 0.62, -0.06, // 3: right cheek
    -0.36, 0.04, -0.07, // 4: left paw base
    0.36, 0.04, -0.07, // 5: right paw base
    0.0, 0.03, 0.17, // 6: chest/belly front base
    -0.33, 1.0, 0.03, // 7: left ear peak
    0.33, 1.0, 0.03, // 8: right ear peak
    0.0, 0.29, 0.23, // 9: chin/upper chest ridge
  ])
  const uv = new Float32Array([
    0.5, 0.56,
    0.5, 0.85,
    0.04, 0.62,
    0.96, 0.62,
    0.14, 0.04,
    0.86, 0.04,
    0.5, 0.03,
    0.17, 1.0,
    0.83, 1.0,
    0.5, 0.29,
  ])
  const idx = new Uint16Array([
    2, 1, 7, // left 3D ear
    1, 3, 8, // right 3D ear
    2, 0, 1, // left forehead
    1, 0, 3, // right forehead
    2, 9, 0, // left cheek
    0, 9, 3, // right cheek
    2, 4, 9, // left torso side
    9, 5, 3, // right torso side
    4, 6, 9, // left lower belly
    9, 6, 5, // right lower belly
  ])
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setIndex(new T.BufferAttribute(idx, 1))
  geo.computeVertexNormals()
  return geo
}

export function distantPlush() {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      uniform float seconds;
      varying vec2 local;
      varying vec3 tint;
      varying vec3 vNorm;
      varying float phase;
      void main(){
        local=uv*2.-1.;
        tint=instanceColor;
        phase=instanceMatrix[3].x*.025+instanceMatrix[3].z*.033;
        vec3 pos=position;
        float ear=smoothstep(.82,.98,pos.y);
        pos.x+=pos.x*.09*ear*sin(phase+seconds*6.5);
        pos.y+=.022*ear*sin(phase+seconds*6.5);
        mat3 axes=mat3(instanceMatrix);
        vNorm=normalize(normalMatrix*axes*(normal/max(vec3(1e-5),vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])))));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform float seconds;
      varying vec2 local;
      varying vec3 tint;
      varying vec3 vNorm;
      varying float phase;
      float blob(vec2 p,vec2 center,vec2 r){
        vec2 q=(p-center)/r;
        return 1.-smoothstep(.76,1.12,dot(q,q));
      }
      void main(){
        vec2 p=local;
        vec2 q=vec2(abs(p.x),p.y);
        vec3 N=normalize(vNorm);
        if(!gl_FrontFacing)N=-N;
        float lit=dot(N,normalize(vec3(-.48,.76,.68)));
        float soft=.50+.62*max(0.,lit)+.16*max(0.,N.z);
        float rim=pow(1.-max(0.,N.z),1.8)*.15;
        vec3 milk=vec3(1.,.888,.693),ink=vec3(.037,.009,.045);
        vec3 col=tint;
        // Inner pink ear blush on the 3D ear peaks
        col=mix(col,vec3(1.,.42,.44),blob(q,vec2(.54,.76),vec2(.16,.18)));
        // Cream belly bib & paws
        col=mix(col,milk,blob(p,vec2(0.,-.54),vec2(.38,.42)));
        col=mix(col,milk,blob(q,vec2(.42,-.82),vec2(.22,.16)));
        // Tabby forehead stripes, cream muzzle, rosy cheeks
        col=mix(col,tint*.62,blob(q,vec2(.16,.58),vec2(.07,.16)));
        col=mix(col,milk,blob(q,vec2(.14,-.04),vec2(.24,.17)));
        col=mix(col,vec3(1.,.32,.28),blob(q,vec2(.48,-.04),vec2(.14,.09))*.62);
        // Glossy blinking eyes + nose
        float blink=smoothstep(.981,.999,sin(phase+seconds*1.77));
        float ey=1.-blink*.78;
        col=mix(col,ink,blob(q,vec2(.34,.18),vec2(.115,.145*ey)));
        col=mix(col,vec3(1.),blob(q,vec2(.305,.22),vec2(.045,.05))*ey);
        col=mix(col,ink,blob(q,vec2(0.,.03),vec2(.075,.046)));
        vec3 shade=col*mix(vec3(.96,.88,.94),vec3(1.),N.y*.5+.5)*soft+vec3(.16,.12,.08)*rim;
        gl_FragColor=vec4(shade,1.);
        #include <colorspace_fragment>
      }`,
  })
  return { geometry: convexKittenImpostor(), material }
}
