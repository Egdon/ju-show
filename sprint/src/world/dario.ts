import * as T from 'three'
import type { CatPose, Face, HeroRig, Quality } from '../core/types'
import type { Kit } from './kit'
import { shoulder as armBase, elbow as armBend, palm, stance as footX, headCenter, headScale, miniHeight } from './dario-form'

type Detail = Quality | 'mini' | 'tiny'
// Ten alternating high and low points form a small crown. Its origin
// is at the hairline, so its band stays above the followers' glasses.
export function miniCrown() {
  const crown = new T.CylinderGeometry(1, .76, 1, 10, 1, true)
  const p = crown.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    p.setY(i, p.getY(i) > 0 ? (i % 2 ? .44 : 1) : -.1)
  }
  crown.computeVertexNormals()
  return crown
}

export function darioMesh(k: Kit, detail: Detail) {
  return k.fixture('dario:' + detail, detail, () => {
    throw Error('Dario mesh unavailable: ' + detail)
  })
}

// Unlit display-space colours, with a soft key and warm bounce. The part
// numbers are baked in tools/dario-mesh.ts. The entire figure is one draw.
export function darioMaterial() {
  return new T.ShaderMaterial({
    uniforms: {
      jointQ: { value: Array.from({ length: 17 }, () => new T.Vector4()) },
      jointD: { value: Array.from({ length: 17 }, () => new T.Vector4()) },
      mood: { value: new T.Vector4(0, .71, 0, 0) }, // blink, smile, surprise, gaze
      costume: { value: 0 },
    },
    vertexShader: `
      attribute vec4 paint;
      uniform int costume;
      varying vec3 rest, facing, pigment;
      varying float part;
      #ifndef USE_INSTANCING
        uniform vec4 jointQ[17], jointD[17];
        vec3 rotateBy(vec4 q, vec3 v) {
          return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
        }
      #endif
      void main(){
        vec3 p=position,n=normal;
        rest=p;
        part=paint.w;
        bool suit=part<.5;
        pigment=suit?vec3(.953,.459,.172):paint.rgb/255.;
        float a=suit?paint.x:part;
        float b=suit?a+(a<10.?4.:2.):part;
        vec2 weights=suit?paint.yz/255.:vec2(1.,0.);
        #ifdef USE_INSTANCING
          // Follow the same bind mesh with a cheap two-pivot gait in the crowd.
          float limb=a, phase=instanceColor.r*sign(p.x);
          if(limb>=5.){
            bool leg=limb>=11.;
            float influence=weights.x+weights.y;
            if(!leg){
              float tuck=-.38*sign(p.x)*influence;
              mat2 bend=mat2(cos(tuck),sin(tuck),-sin(tuck),cos(tuck));
              vec2 base=vec2(sign(p.x)*${armBase.x},${armBase.y});
              p.xy=base+bend*(p.xy-base);
              n.xy=bend*n.xy;
            }
            vec2 pivot=vec2(leg?.73:${armBase.y},0.);
            float angle=phase*(leg?-.62:.68)*influence;
            mat2 swing=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
            p.yz=pivot+swing*(p.yz-pivot);
            if(leg)p.y+=.09*max(0.,phase)*influence;
            n.yz=swing*n.yz;
          }
          p=(instanceMatrix*vec4(p/${miniHeight},1.)).xyz;
          n=mat3(instanceMatrix)*n;
        #else
          // A normalized dual quaternion keeps a soft elbow round even at
          // full flexion. Pick the same hemisphere on both sides of the seam.
          vec4 r0=jointQ[int(a)], r1=jointQ[int(b)];
          float bodyWeight=1.-weights.x-weights.y;
          if(dot(r0,r1)<0.) weights.y=-weights.y;
          if(dot(r0,jointQ[0])<0.) bodyWeight=-bodyWeight;
          vec4 r=weights.x*r0+weights.y*r1+bodyWeight*jointQ[0];
          vec4 d=weights.x*jointD[int(a)]+weights.y*jointD[int(b)]+bodyWeight*jointD[0];
          float inv=inversesqrt(dot(r,r));
          r*=inv;
          d*=inv;
          p=rotateBy(r,p)+2.*(r.w*d.xyz-d.w*r.xyz+cross(r.xyz,d.xyz));
          n=rotateBy(r,n);
          if((part==7. && costume!=7) || (part==8. && costume!=5))p=vec3(0.,1.4,0.);
        #endif
        facing=normalMatrix*n;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 rest, facing, pigment;
      varying float part;
      uniform vec4 mood;
      uniform int costume;
      float disc(vec2 p,float r,float aa){return 1.-smoothstep(r-aa,r+aa,length(p));}
      float emblem(vec2 p,float aa){
        // Twelve round-ended rays printed on the curved belly.
        float a=atan(p.y,p.x+.00001);
        float stepAngle=.52359878;
        float sector=floor(a/stepAngle+.5);
        float local=a-sector*stepAngle;
        vec2 d=length(p)*vec2(cos(local),sin(local));
        float reach=.367+.034*cos(sector*4.1);
        d.x-=clamp(d.x,0.,reach);
        return disc(d,.039,aa);
      }
      vec3 face(vec3 c,vec2 p,float aa){
        vec3 cocoa=vec3(.118,.059,.043);
        vec2 q=vec2(abs(p.x),p.y);
        vec2 eye=q-vec2(.19,.08);
        vec2 aperture=vec2(eye.x,eye.y/max(.078,1.-mood.x));
        float lid=disc(aperture,.118+.016*mood.z,aa);
        vec3 iris=vec3(1.,.972,.915);
        vec2 look=aperture+vec2(.008-sign(p.x)*mood.w,.004);
        iris=mix(iris,vec3(.318,.163,.088),disc(look,.078,aa));
        iris=mix(iris,vec3(.09,.05,.05),disc(look,.062,aa));
        iris=mix(iris,vec3(1.),disc(look-vec2(-sign(p.x)*.022,.029),.021,aa));
        c=mix(c,iris,lid);
        c=mix(c,vec3(1.,.33,.17),.34*disc((q-vec2(.292,-.076))*vec2(1.,1.8),.07,aa+.026));
        float rim=length(eye*vec2(1.,1.06));
        #ifdef DARIO_FOLLOWER
          c=mix(c,cocoa,1.-smoothstep(.018,.049,abs(rim-.148)));
          if(q.x<.057 && abs(p.y-.12)<.025)c=cocoa;
        #endif
        if(costume==2){
          vec3 lens=vec3(.086,.101,.164)+.20*disc(vec2((eye.x+eye.y*.46+.048)*4.,0.),.032,aa);
          c=mix(c,lens,1.-smoothstep(.136,.156,rim));
        }
        // Rounded open smile with independent curvature and aperture.
        float joy=max(0.,mood.y), surprise=mood.z;
        float width=.179+.026*joy-.108*surprise;
        float u=p.x/width;
        float depth=.01+.148*joy+.095*surprise;
        float curve=1.-u*u;
        float top=-.124+(.045*joy-.055*max(-mood.y,0.))*u*u;
        float mouth=min(top-p.y, p.y-top+depth*curve);
        float lips=smoothstep(-aa,aa,mouth);
        vec3 lip=mix(cocoa,vec3(1.,.345,.309),smoothstep(-aa,aa,-.148-depth*.36-p.y-.049*u*u));
        return mix(c,lip,lips);
      }
      void main(){
        vec3 n=normalize(facing),c=pigment;
        #ifdef DARIO_FOLLOWER
          float aa=.037;
        #else
          float aa=.006;
        #endif
        vec3 key=normalize(vec3(-.46,.76,.57));
        float light=dot(n,key);
        float edge=pow(1.-clamp(n.z,0.,1.),2.);
        float occlusion=1.;
        if(part<.5){
          // Pigment is evaluated before skinning: the pear-shaped cream
          // panel and rear star wrap around the suit with no raised edges.
          float h=(rest.y-1.416)/.704;
          vec2 uv=vec2(rest.x/(.685-.048*h),h*(1.-.25*max(0.,1.-abs(h))));
          if(rest.z>.23){
            c=mix(c,vec3(1.,.929,.813),1.-smoothstep(.98,1.02,length(uv)));
            if(costume==3 && rest.y>1.73){
              float chain=abs(rest.y-1.88-.57*rest.x*rest.x);
              if(chain<.025||length(rest.xy-vec2(0.,1.86))<.118)c=vec3(1.,.74,.08);
            }
          }else if(rest.z<-.49){
            c=mix(c,vec3(1.,.976,.926),emblem((rest.xy-vec2(0.,1.055))*1.31,aa));
          }
          float chin=length((rest-vec3(0.,${headCenter.y},${headCenter.z}))*vec3(1.,1.,.84));
          occlusion*=.57+.43*smoothstep(.39,.705,chin);
          occlusion*=.79+.21*smoothstep(.34,.74,rest.y);
        }else if(part>1.5 && part<2.5){
          if(rest.z>${headCenter.z + .185})c=face(c,(rest.xy-vec2(0.,${headCenter.y}))/vec2(${headScale.x},${headScale.y}),aa);
          occlusion*=1.-.18*smoothstep(2.84,3.10,rest.y);
          occlusion*=.88+.12*smoothstep(.27,.60,rest.z);
        }else if(part>3.5 && part<4.5 && costume==7)c=vec3(1.,.79,.19);
        if(part==8.){
          float hem=rest.y-.532-.121*rest.x*rest.x;
          if(hem<.068 || abs(hem-.108)<.012)c=vec3(1.,.766,.25);
        }
        vec3 lit=c*(vec3(.832,.759,.72)+vec3(.241,.31,.366)*light)*occlusion;
        float leather=step(8.5,part);
        lit+=edge*vec3(.146,.108,.091);
        float gloss=pow(max(0.,dot(n,normalize(vec3(-.38,.58,1.)))),18.);
        lit+=gloss*(part>2.5 && part<4.5?.15:.034+.096*leather);
        #ifndef DARIO_FOLLOWER
          vec3 f=fract(floor(rest*220.)*vec3(.1031,.11369,.13787));
          f+=dot(f,f.yzx+19.19);
          lit+=(fract((f.x+f.y)*f.z)-.5)*.032;
        #endif
        gl_FragColor=vec4(lit,1.);
      }`,
  })
}

// Three defines USE_INSTANCING only for the vertex shader. The small
// followers also need painted glasses in their fragment shader.
export function darioFollowerMaterial() {
  const material = darioMaterial()
  material.defines.DARIO_FOLLOWER = 1
  return material
}

const { PI, sin, cos, min, max, exp } = Math

// Convert a rotation about a local pivot to a bind-to-pose transform.
function hinge(m: T.Matrix4, x: number, y: number, z = 0) {
  const a = m.elements
  return m.setPosition(
    x - x * a[0] - y * a[4] - z * a[8],
    y - x * a[1] - y * a[5] - z * a[9],
    z - x * a[2] - y * a[6] - z * a[10],
  )
}

export function createDario(k: Kit, runner = false, spare = false): HeroRig & { standingHeight(): number } {
  const root = new T.Group()
  root.name = 'Dario'
  const detail = spare ? (k.quality === 'high' ? 'med' : 'low') : k.quality
  const material = k.lease('dario:player', darioMaterial)
  const mesh = new T.Mesh(darioMesh(k, detail), material)
  mesh.name = 'Dario ' + detail
  root.add(mesh)
  const joints = Array.from({ length: 17 }, () => new T.Matrix4())
  const { mood, costume } = material.uniforms
  const rotation = new T.Euler()
  const torso = joints[0], head = joints[2]
  let expression: Face = 'smirk_scheming'
  let last = NaN, phase = 0, lateral = 0, speed = 0, calm = false
  let flinch = 1, recoil = 1, jump = 1, spin = false
  let gait = 0, cheer = 0, greeting = 0, turn = 0

  // Hold the planted foot still relative to the road, then lift and pass
  // the other foot. Solve a two-link leg in the sagittal plane.
  function step(side: number, u: number, rise: number, distance: number) {
    const i = side < 0 ? 0 : 1
    const stance = min(.30, .68 / distance)
    const swing = max(0, (u - stance) / (1 - stance))
    const arc = sin(PI * swing) ** 2
    const z = (u < stance ? stance / 2 - u : -.5 * stance * cos(PI * swing)) * distance * gait
    const skip = (1 - gait) * (1 - cheer) * greeting * max(0, side * sin(2 * PI * last)) ** 4
    const ankle = .16 + .162 * arc * gait + .134 * skip
    const hip = .73 + rise
    const d = Math.hypot(hip - ankle, z)
    const bend = Math.sqrt(max(0, .29 ** 2 - d ** 2 / 4))
    const kneeY = (hip + ankle) / 2 + z / d * bend
    const kneeZ = z / 2 + (hip - ankle) / d * bend
    const thigh = joints[11 + i], shin = joints[13 + i], foot = joints[15 + i]
    hinge(thigh.makeRotationX(Math.atan2(-kneeZ, hip - kneeY)), 0, .73)
    thigh.elements[13] += rise
    hinge(shin.makeRotationX(Math.atan2(kneeZ - z, kneeY - ankle)), 0, .16)
    hinge(foot.makeRotationX(.24 * sin(2 * PI * swing) * arc * gait), 0, .16)
    shin.elements[13] += ankle - .16
    shin.elements[14] += z
    foot.elements[13] += ankle - .16
    foot.elements[14] += z
  }

  const bind = new T.Vector3(), dest = new T.Vector3(), shoulder = new T.Vector3()
  const elbow = new T.Vector3(), glove = new T.Vector3(), jointRotation = new T.Quaternion()
  function segment(m: T.Matrix4, from: T.Vector3, to: T.Vector3, x: number, y: number, dx: number, dy: number, dz: number) {
    bind.set(dx, dy, dz)
    dest.subVectors(to, from).setLength(bind.length())
    to.copy(from).add(dest)
    jointRotation.setFromUnitVectors(bind.normalize(), dest.normalize())
    m.makeRotationFromQuaternion(jointRotation)
    m.setPosition(dest.set(x, y, 0).applyQuaternion(jointRotation).negate().add(from))
    m.premultiply(torso)
  }

  function arm(side: number, swing: number, kick: number, hit: number, wave: number) {
    const i = side < 0 ? 0 : 1
    // Hands on hips at rest. Lead with the elbow when waving and keep
    // the forearm clear of the belly when the cannons are in use.
    const aim = runner ? gait : 0
    const lift = max(cheer, wave)
    shoulder.set(side * armBase.x, armBase.y, 0)
    elbow.set(side * (1.15 - .112 * gait), 1.792 - .267 * gait, .166 - .246 * gait - .224 * swing)
    glove.set(side * (.909 + .298 * gait), 1.34 - .39 * gait + .49 * aim, .654 - .351 * gait - .49 * swing + .36 * aim - .18 * kick)
    elbow.lerp(dest.set(side * 1.095, 2.303, .16), lift)
    glove.lerp(dest.set(side * (1.068 + .16 * wave * sin(11 * last)), 2.865, .455), lift)
    glove.y += hit * .28
    segment(joints[5 + i], shoulder, elbow, side * armBase.x, armBase.y,
      side * (armBend.x - armBase.x), armBend.y - armBase.y, 0)
    segment(joints[9 + i], elbow, glove, side * armBend.x, armBend.y,
      side * (palm.x - armBend.x), palm.y - armBend.y, palm.z)
  }

  // Upload a rigid transform as two quaternions. Only the suit blends
  // adjacent joints. Glasses, curls, soles and gloves are rigid.
  function uploadJoints() {
    const rotations: T.Vector4[] = material.uniforms.jointQ.value
    const translations: T.Vector4[] = material.uniforms.jointD.value
    for (let i = 0; i < joints.length; i++) {
      const { x, y, z, w } = jointRotation.setFromRotationMatrix(joints[i])
      const e = joints[i].elements
      const a = e[12] * .5, b = e[13] * .5, c = e[14] * .5
      rotations[i].set(x, y, z, w)
      translations[i].set(a*w + b*z - c*y, b*w + c*x - a*z, c*w + a*y - b*x, -a*x - b*y - c*z)
    }
  }

  function pose(t: number, action: CatPose = 'idle', amount = 1) {
    if (!Number.isFinite(t)) t = 0
    const dt = Number.isFinite(last) ? min(.1, max(0, t - last)) : 0
    const mix = Number.isFinite(last) ? 1 - exp(-dt * 14) : 1
    last = t
    flinch += dt
    recoil += dt
    jump += dt
    const moving = action === 'run'
    const happy = action === 'happy' || action === 'jump' || expression === 'throne_rain'
    const scared = action === 'worried' || expression === 'panic_roll' || expression === 'wronged_tears'
    const energy = calm ? .32 : amount
    gait += (Number(moving) - gait) * mix
    cheer += (Number(happy) - cheer) * mix
    greeting += (Number(action === 'wave') - greeting) * mix
    // The gate stage faces -Z. Turn towards the player to celebrate.
    turn += ((runner && happy ? PI : 0) - turn) * (1 - exp(-dt * 7))
    const pace = runner ? speed / max(.15, root.scale.y) : 3.55
    const distance = max(2.34, pace / 3.55)
    phase = (phase + dt * pace / distance * gait) % 1
    const swing = cos(2 * PI * (phase + .10)) * gait * energy
    // Shift weight onto the planted foot, a quarter cycle after the arm.
    const support = cos(2 * PI * (phase - .15)) * gait * energy
    const bob = -cos(4 * PI * (phase - .15)) * gait
    const hit = sin(min(1, flinch / .34) * PI) * energy
    const kick = exp(-recoil * 22) * energy
    const pop = sin(PI * min(1, jump / .48)) * energy
    const idle = sin(t * 2.75) * energy
    const roll = -.19 * lateral * energy + .054 * support - .09 * hit + .036 * idle * (1 - gait)
    const rise = (-.011 + .031 * bob) * gait - .073 * hit
    const boost = .17 * cheer * Math.abs(sin(t * 6)) * energy + .36 * pop
    mesh.position.y = boost
    mesh.rotation.y = turn + (spin && !calm && jump < .48 ? PI * (1 - cos(PI * jump / .48)) : 0)
    rotation.set(.107 * gait - .19 * hit - .085 * kick, .122 * swing, roll, 'YXZ')
    hinge(torso.makeRotationFromEuler(rotation), 0, .73)
    torso.elements[13] += rise + .015 * idle
    torso.elements[12] -= .097 * support + .042 * (1 - gait) * idle + .108 * greeting * sin(2 * PI * t)
    joints[1].copy(torso)
    joints[8].copy(torso)
    rotation.set(-.10 * gait - .07 * cheer + .04 * idle, .13 * sin(t * 1.63) - .27 * lateral, .047 * idle - .09 * hit)
    hinge(head.makeRotationFromEuler(rotation), 0, 2.332, .23).premultiply(torso)
    joints[3].copy(head)
    joints[4].copy(head)
    joints[7].copy(head)
    step(-1, phase, rise, distance)
    step(1, (phase + .5) % 1, rise, distance)
    arm(-1, swing, kick, hit, 0)
    arm(1, -swing, kick, hit, greeting * energy)
    uploadJoints()
    const blink = max(0, 1 - Math.abs((t + .75) % 3.6 - 1.95) / .09)
    mood.value.set(blink, scared ? -.67 : .71 + .23 * cheer + .088 * idle, expression === 'panic_roll' ? 1 : 0, .017 * sin(t * 1.8))
    costume.value = k.skin
  }
  pose(0)
  return {
    root, pose,
    face(value) { expression = value },
    drive(x, pace, reduced) {
      lateral = Number.isFinite(x) ? max(-1, min(1, x)) : 0
      speed = Number.isFinite(pace) ? max(0, pace) : 0
      calm = reduced
    },
    hit() { if (flinch > .3) flinch = 0 },
    impulse(kind, strength = 1) {
      if (strength <= 0) return
      if (kind === 'fire') recoil = 0
      else if (jump > .48) { jump = 0; spin = kind === 'evolve' }
    },
    anchor(name, out) {
      if (name === 'chest') out.set(0, 1.8, .5).applyMatrix4(torso)
      else {
        const i = name.endsWith('L') ? 1 : 0
        const side = i ? 1 : -1
        if (name.startsWith('foot')) out.set(side * footX, .16, 0).applyMatrix4(joints[15 + i])
        else out.set(side * palm.x, palm.y, palm.z).applyMatrix4(joints[9 + i])
      }
      return mesh.localToWorld(out)
    },
    heading() { return root.rotation.y + mesh.rotation.y },
    standingHeight() { return 0 },
  }
}
