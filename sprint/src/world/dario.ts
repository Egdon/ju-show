import * as T from 'three'
import type { CatPose, Face, HeroRig, Quality } from '../core/types'
import type { Kit } from './kit'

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
      joints: { value: Array.from({ length: 17 }, () => new T.Matrix4()) },
      mood: { value: new T.Vector4() }, // blink, smile, surprise, gaze
      costume: { value: 0 },
    },
    vertexShader: `
      attribute vec4 paint;
      uniform int costume;
      #ifndef USE_INSTANCING
        uniform mat4 joints[17];
      #endif
      varying vec3 rest, facing, pigment;
      varying float part;
      mat2 rot(float a){
        float c=cos(a),s=sin(a);
        return mat2(c,s,-s,c);
      }
      void main(){
        vec3 p=position,n=normal;
        part=paint.w;
        pigment=paint.rgb/255.;
        rest=p;
        #ifdef USE_INSTANCING
          // The whole formation uses one draw. Each slot carries its own
          // stride value and opposite limbs share a pivot and swing.
          float side=mod(part,2.)>.5?-1.:1.;
          float stepPhase=instanceColor.r*side;
          if(part>=11. || part==5. || part==6. || part==9. || part==10.){
            bool leg=part>=11.;
            vec2 pivot=vec2(leg?.73:1.7,0.);
            mat2 swing=rot(stepPhase*(leg?-.62:.68));
            p.yz=pivot+swing*(p.yz-pivot);
            if(leg)p.y+=.095*max(0.,stepPhase);
            n.yz=swing*n.yz;
          }
          p=(instanceMatrix*vec4(p/3.24,1.)).xyz;
          n=mat3(instanceMatrix)*n;
        #else
          mat4 joint=joints[int(part)];
          p=(joint*vec4(p,1.)).xyz;
          n=mat3(joint)*n;
          if((part==7. && costume!=7) || (part==8. && costume!=5))
            p=vec3(0.,1.4,0.);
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
        vec3 cocoa=vec3(.165,.074,.054);
        vec2 q=vec2(abs(p.x),p.y);
        vec2 eye=q-vec2(.18,.08);
        vec2 aperture=vec2(eye.x,eye.y/max(.095,1.-mood.x));
        float lid=disc(aperture,.105+.015*mood.z,aa);
        vec3 iris=vec3(1.,.969,.903);
        vec2 look=aperture+vec2(.015-sign(p.x)*mood.w,.008);
        iris=mix(iris,vec3(.285,.131,.084),disc(look,.073,aa));
        iris=mix(iris,vec3(.096,.048,.045),disc(look,.055,aa));
        iris=mix(iris,vec3(1.),disc(look-vec2(-sign(p.x)*.022,.024),.019,aa));
        c=mix(c,iris,lid);
        c=mix(c,vec3(.98,.34,.25),.36*disc((q-vec2(.291,-.059))*vec2(1.,1.8),.059,aa+.02));
        float rim=length(eye*vec2(1.,1.04));
        #ifdef USE_INSTANCING
          c=mix(c,cocoa,1.-smoothstep(.018,.045,abs(rim-.143)));
          if(q.x<.039 && abs(p.y-.09)<.022)c=cocoa;
        #endif
        if(costume==2){
          vec3 lens=vec3(.086,.101,.164)+.20*disc(vec2((eye.x+eye.y*.46+.048)*4.,0.),.032,aa);
          c=mix(c,lens,1.-smoothstep(.136,.156,rim));
        }
        float grin=mood.y;
        float gap=.007+.046*max(grin,0.)+.045*mood.z;
        vec2 mouth=vec2(p.x/(.112-.058*mood.z), (p.y+.12-grin*3.9*p.x*p.x)/gap);
        float lips=1.-smoothstep(.85,1.12+aa/gap,length(mouth));
        vec3 lip=mix(cocoa,vec3(1.,.49,.43),1.-smoothstep(-.55,-.3,mouth.y));
        return mix(c,lip,lips);
      }
      void main(){
        vec3 n=normalize(facing),c=pigment;
        #ifdef USE_INSTANCING
          float aa=.037;
        #else
          float aa=.006;
        #endif
        vec3 key=normalize(vec3(-.48,.81,.55));
        float light=dot(n,key);
        float edge=pow(1.-clamp(n.z,0.,1.),2.);
        float occlusion=1.;
        if(part<.5){
          vec2 printAt=rest.xy-vec2(0.,1.214);
          if(abs(rest.z)>.41){
            vec3 mark=costume==3?vec3(1.,.82,.21):vec3(1.,.99,.957);
            c=mix(c,mark,emblem(printAt*1.23,aa));
          }
          float under=length((rest-vec3(0.,1.848,.55))*vec3(1.55,3.55,1.85));
          occlusion*=.79+.21*smoothstep(.66,1.07,under);
        }else if(part<1.5){
          occlusion*=.84+.16*smoothstep(.34,.89,rest.z);
        }else if(part<2.5){
          if(rest.z>.285)c=face(c,(rest.xy-vec2(0.,2.47))/vec2(1.28,1.21),aa);
          occlusion*=1.-.27*smoothstep(2.68,2.97,rest.y);
          occlusion*=.83+.17*smoothstep(.24,.60,rest.z);
        }else if(part>3.5 && part<4.5 && costume==7)c=vec3(1.,.79,.19);
        if(part==8.){
          float hem=rest.y-.476-.14*rest.x*rest.x;
          if(hem<.068 || abs(hem-.108)<.012)c=vec3(1.,.766,.25);
        }
        if(part==5. || part==6.)occlusion*=.71+.29*smoothstep(.73,1.,abs(rest.x));
        vec3 lit=c*(vec3(.85,.78,.73)+vec3(.245,.32,.375)*light)*occlusion;
        lit+=edge*vec3(.155,.12,.115);
        float gloss=pow(max(0.,dot(n,normalize(vec3(-.38,.58,1.)))),18.);
        lit+=gloss*(part>2.5 && part<4.5?.135:.046);
        #ifndef USE_INSTANCING
          // Fine velvet grain in model space, fixed to the surface.
          vec3 f=fract(floor(rest*179.)*vec3(.1031,.11369,.13787));
          f+=dot(f,f.yzx+19.19);
          lit+=(fract((f.x+f.y)*f.z)-.5)*.027;
        #endif
        gl_FragColor=vec4(lit,1.);
      }`,
  })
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
  const joints: T.Matrix4[] = material.uniforms.joints.value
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
    const stance = min(.33, .80 / distance)
    const swing = max(0, (u - stance) / (1 - stance))
    const arc = sin(PI * swing) ** 2
    const z = (u < stance ? stance / 2 - u : -.5 * stance * cos(PI * swing)) * distance * gait
    const ankle = .16 + .21 * arc * gait
    const hip = .73 + rise
    const d = Math.hypot(hip - ankle, z)
    const bend = Math.sqrt(max(0, .30 ** 2 - d ** 2 / 4))
    const kneeY = (hip + ankle) / 2 + z / d * bend
    const kneeZ = z / 2 + (hip - ankle) / d * bend
    const thigh = joints[11 + i], shin = joints[13 + i], foot = joints[15 + i]
    hinge(thigh.makeRotationX(Math.atan2(-kneeZ, hip - kneeY)), 0, .73)
    thigh.elements[13] += rise
    hinge(shin.makeRotationX(Math.atan2(kneeZ - z, kneeY - ankle)), 0, .16)
    hinge(foot.makeRotationX(.32 * sin(2 * PI * swing) * arc * gait), 0, .16)
    shin.elements[13] += ankle - .16
    shin.elements[14] += z
    foot.elements[13] += ankle - .16
    foot.elements[14] += z
  }

  function arm(side: number, swing: number, kick: number, hit: number, wave: number) {
    const i = side < 0 ? 0 : 1
    const upper = joints[5 + i], lower = joints[9 + i]
    const aim = runner ? gait : 0
    const lift = max(cheer * 2.32, wave)
    const pitch = swing * (.76 - .48 * aim) - .3 * aim - kick * .17
    rotation.set(pitch, 0, side * (lift + .05 + .26 * hit), 'ZXY')
    hinge(upper.makeRotationFromEuler(rotation), side * .79, 1.7).premultiply(torso)
    const elbow = -.19 - .84 * aim - .32 * Math.abs(swing) - hit * .4
    hinge(lower.makeRotationX(elbow), side * .965, 1.286).premultiply(upper)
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
    const bob = -cos(4 * PI * (phase - .15)) * gait
    const hit = sin(min(1, flinch / .34) * PI) * energy
    const kick = exp(-recoil * 22) * energy
    const pop = sin(PI * min(1, jump / .48)) * energy
    const idle = sin(t * 2.75) * energy
    const roll = -.19 * lateral * energy + .085 * swing - .09 * hit
    const rise = (-.06 + .064 * bob) * gait - .073 * hit
    const boost = .17 * cheer * Math.abs(sin(t * 6)) * energy + .36 * pop
    mesh.position.y = boost
    mesh.rotation.y = turn + (spin && !calm && jump < .48 ? PI * (1 - cos(PI * jump / .48)) : 0)
    rotation.set(.135 * gait - .19 * hit - .085 * kick, .15 * swing, roll, 'YXZ')
    hinge(torso.makeRotationFromEuler(rotation), 0, .73)
    torso.elements[13] += rise + .015 * idle
    joints[1].copy(torso)
    joints[8].copy(torso)
    rotation.set(-.125 * gait - .07 * cheer + .04 * idle, .13 * sin(t * 1.63) - .27 * lateral, .047 * idle - .09 * hit)
    hinge(head.makeRotationFromEuler(rotation), 0, 2.13, .07).premultiply(torso)
    joints[3].copy(head)
    joints[4].copy(head)
    joints[7].copy(head)
    step(-1, phase, rise, distance)
    step(1, (phase + .5) % 1, rise, distance)
    arm(-1, swing, kick, hit, 0)
    arm(1, -swing, kick, hit, greeting * (2.29 + .44 * sin(t * 10) * energy))
    const blink = max(0, 1 - Math.abs((t + .75) % 3.6 - 1.95) / .09)
    mood.value.set(blink, scared ? -.67 : .48 + .66 * cheer, expression === 'panic_roll' ? 1 : 0, .017 * sin(t * 1.8))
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
        if (name.startsWith('foot')) out.set(side * .343, .16, 0).applyMatrix4(joints[15 + i])
        else out.set(side * 1.018, .935, .071).applyMatrix4(joints[9 + i])
      }
      return mesh.localToWorld(out)
    },
    heading() { return root.rotation.y + mesh.rotation.y },
    standingHeight() { return 0 },
  }
}
