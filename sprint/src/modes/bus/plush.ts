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

// Each kitten in the rear of a long low-spec queue can be only 8px wide.
// Compute the curved ears, eyelights, cheeks and feet on a camera-facing
// surface. This makes the silhouette independent of mesh simplification.
export function distantPlush() {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      varying vec2 local;
      varying vec3 tint;
      varying float phase;
      void main(){
        local=uv*2.-1.;
        tint=instanceColor;
        phase=instanceMatrix[3].x*.025+instanceMatrix[3].z*.033;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float seconds;
      varying vec2 local;
      varying vec3 tint;
      varying float phase;
      float blob(vec2 p,vec2 center,vec2 r){
        vec2 q=(p-center)/r;
        return 1.-smoothstep(.80,1.14,dot(q,q));
      }
      void main(){
        vec2 p=local;
        vec2 q=vec2(abs(p.x),p.y);
        float earAngle=.37+.08*sin(phase+seconds*6.);
        vec2 earPos=q-vec2(.56,.636);
        vec2 u=mat2(1.,earAngle,-earAngle,1.)*earPos;
        float ear=blob(u,vec2(0.),vec2(.295-.24*u.y,.37));
        vec2 face=(p-vec2(0.,.085))/vec2(.91,.696);
        float sphere=dot(face,face);
        float head=1.-smoothstep(.94,1.05,sphere);
        float chest=blob(p,vec2(.0,-.453),vec2(.634,.45));
        float paws=blob(q,vec2(.337,-.76),vec2(.216,.154));
        if(max(max(ear,head),max(chest,paws))<.43)discard;
        vec3 milk=vec3(1.,.888,.693),ink=vec3(.037,.009,.045);
        vec3 base=tint*(.74+.26*p.y);
        base=mix(base,milk,blob(p,vec2(0.,-.44),vec2(.305,.363)));
        base=mix(base,milk,paws);
        base=mix(base,vec3(1.,.21,.22),blob(u,vec2(0.),vec2(.137,.22)));
        float light=.67+.42*sqrt(max(.0,1.-sphere))-.19*p.x+.26*p.y;
        vec3 fur=tint*light;
        fur=mix(fur,tint*.64,blob(q,vec2(.19,.657),vec2(.067,.156)));
        fur=mix(fur,milk,blob(q,vec2(.137,-.127),vec2(.224,.158)));
        fur=mix(fur,vec3(1.,.27,.24),blob(q,vec2(.50,-.127),vec2(.126,.076))*.67);
        float blink=smoothstep(.981,.999,sin(phase+seconds*1.77));
        float ey=1.-blink*.78;
        fur=mix(fur,ink,blob(q,vec2(.346,.122),vec2(.117,.152*ey)));
        fur=mix(fur,vec3(1.),blob(q,vec2(.312,.164),vec2(.046,.052))*ey);
        fur=mix(fur,ink,blob(q,vec2(.0,-.034),vec2(.075,.048)));
        gl_FragColor=vec4(mix(base,fur,head),1.);
        #include <colorspace_fragment>
      }`,
  })
  return { geometry: new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), material }
}
