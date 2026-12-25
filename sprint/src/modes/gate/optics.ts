import * as T from 'three'
import { veil, type VisibilityMask } from './light'
import { clamp, worldZ } from './level'
import type { Stampede } from './index'

const palette = [0xffa113, 0x11d9ff, 0xff7910, 0xfa16b6]
const diameters = [0.45, 0.48, 0.186, 0.81]
// The two endpoints of a beam are transformed together. The ribbon expands
// perpendicular to its projected direction in view space so even very short
// or off-axis bolts remain legible. One indexed quad per column in a single
// instanced submission. No duplicate Canvas layer, no per-shot materials.
export function barrage(field: T.Group, vision: VisibilityMask, gilded: boolean) {
  const shader = new T.ShaderMaterial({
    uniforms: { ...vision.uniforms, gilded: { value: gilded } },
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    blending: gilded ? T.NormalBlending : T.AdditiveBlending,
    vertexShader: `
   varying vec2 coords;
   varying vec3 tint;
   varying vec3 shape;
   void main(){
     vec4 tail=modelViewMatrix*vec4(instanceMatrix[0].xyz,1.);
     vec4 tip=modelViewMatrix*vec4(instanceMatrix[1].xyz,1.);
     vec2 dir=tip.xy/(-tip.z)-tail.xy/(-tail.z);
     vec2 ortho=normalize(vec2(dir.y,-dir.x)+vec2(1e-6));
     vec4 p=mix(tail,tip,uv.y);
     p.xy+=ortho*(uv.x-.5)*instanceMatrix[0].w;
     gl_Position=projectionMatrix*p;
     coords=uv;
     tint=instanceColor;
     shape=vec3(instanceMatrix[1].w,instanceMatrix[2].x,length(dir)*(-tip.z)/max(.001,instanceMatrix[0].w));
   }`,
    fragmentShader:
      veil +
      `
   uniform bool gilded;
   varying vec2 coords;
   varying vec3 tint;
   varying vec3 shape;
   void main(){
      float s=abs(2.*coords.x-1.), y=coords.y;
      float glow=1.-smoothstep(.0,1.,s);
      float along=smoothstep(0.,.27,y)*(1.-smoothstep(.92,1.,y));
      float core=1.-smoothstep(.08,.28,s);
      vec3 c;
      if(shape.x<.5){
        // A circular honey pellet with a long, warm, tapered afterimage.
        float r=length(vec2(s,(y-.78)*shape.z*2.));
        float head=1.-smoothstep(.43,.68,r);
        float trail=(1.-smoothstep(.02,.48,s)) * pow(y,1.6);
        c=tint*(head+.78*trail+.42*glow*along)+vec3(1.,.88,.33)*(1.-smoothstep(.1,.42,r));
      }else if(shape.x<1.5){
        float blade=1.-smoothstep(.59,.74,s+abs(y-.47)*1.41);
        float facet=step(.5,coords.x);
        c=tint*(blade*(.47+.42*facet)+glow*along*.4)+vec3(.69,.99,1.)*blade*(core+.27*facet);
      }else if(shape.x<2.5){
        c=(tint*(.82*glow+.38*core)+vec3(.88,.76,.15)*core*y)*along;
      }else{
        float plasma=1.-smoothstep(.19,.43+.039*sin(y*48.),s);
        float rim=1.-smoothstep(.0,.067,abs(s-.61));
        c=(tint*(.77*plasma+.48*glow+.57*rim)+vec3(1.,.77,.16)*core)*along;
      }
      float alpha=shape.y*fxVisibility();
      // Pure addition turns gold white over the blue gates. Keep the
      // coloured core opaque and fade the edges with their brightness.
      if(gilded){
        float coverage=max(c.r,max(c.g,c.b));
        c/=max(.48,min(1.,coverage));
        alpha*=min(1.,coverage);
      }
      gl_FragColor=vec4(c,alpha);
   }`,
  })
  shader.forceSinglePass = true
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), shader, 224)
  mesh.name = 'gate:royal crossfire'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const tint = new T.Color()
  mesh.setColorAt(0, tint)
  mesh.count = 0
  field.add(mesh)
  const m = new T.Matrix4()
  function bolt(
    x: number,
    y: number,
    z: number,
    x1: number,
    y1: number,
    z1: number,
    width: number,
    color: number,
    form = 2,
    energy = 1,
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    m.set(x, x1, energy, 0, y, y1, 0, 0, z, z1, 1, 0, width, form, 0, 1)
    mesh.setMatrixAt(mesh.count, m)
    mesh.setColorAt(mesh.count++, tint.setHex(color).convertLinearToSRGB())
  }
  return (g: Stampede, cats: Float32Array) => {
    mesh.count = 0
    const counter = g.clock - g.lastCounter
    if (counter < 0.27) {
      const z = worldZ(g.track.boss, g.time)
      for (let i = -1; i <= 1; i++)
        bolt(
          g.x * 2.19 + i * 0.26,
          0.76,
          -0.24,
          g.counterLane * 2.19,
          1.94,
          z + 0.46,
          (1 - counter / 0.27) * (i ? 0.32 : 0.91),
          i ? 0xffdb36 : 0x13faff,
        )
    }
    for (const shot of g.shots) {
      const a = g.track.rows[shot.target]
      if (a?.done) continue
      const tier = shot.tier,
        age = (g.clock - shot.start) / shot.flight
      // Keep the weapon silhouette and the white critical-hit cue. Widen
      // only the luminous ribbon, never the simulation's collision area.
      const color = shot.critical ? 0xffffff : gilded ? 0xffbc09 : palette[tier]
      const z = a ? Math.min(-0.71, worldZ(a, g.time)) : -19
      const ty = a?.kind === 'boss' ? 1.93 : a?.kind === 'box' ? 0.86 : 0.62
      const main = !shot.linked && !shot.support
      const count = main ? g.lanes : 1
      const n = Math.min(23, g.cats - 1)
      const power = main ? 1 : 0.65
      for (let j = 0; j < count; j++) {
        const leader = j === 0
        const src = leader || !n ? -1 : ((shot.id * 5 + j * 7) % n) * 3
        const source = src < 0 ? shot.lane * 2.19 : cats[src]
        const sy = src < 0 ? 0.91 : cats[src + 1] + 0.47
        const sz = src < 0 ? -0.49 : cats[src + 2] - 0.19
        const stagger = (j * 0.61803399) % 1
        const u = clamp((age - stagger * 0.19) / (1 - stagger * 0.19), 0, 1)
        const dz = z - sz,
          dy = ty - sy
        const end = shot.end * 2.19 + (leader ? 0 : (j - count / 2) * (a?.kind === 'boss' ? 0.052 : 0.16))
        const energy = power * (leader ? 1 : 0.75)
        const wing = tier === 1 && leader ? 1 : 0
        const barrels = tier === 2 && leader ? 2 : 1
        for (let i = -wing; i <= wing + barrels - 1; i++) {
          const port = tier === 2 && leader ? (i ? 0.28 : -0.28) : 0
          const sx = source + port
          const fan = i * Math.min(1.62, -dz * 0.151)
          const dx = end - source + (tier === 1 ? fan : 0)
          const length = tier === 0 ? 1.42 : tier === 1 ? 1.86 : 2.96
          const rail = tier === 3
          const v = rail ? Math.min(1.28, u * 2.8) : u
          const tail = rail ? 0 : Math.max(0, u - length / Math.max(0.6, -dz))
          if (v < 0.003) continue
          const width = diameters[tier] * (leader ? power : 0.45)
          const bright = rail ? 1 - 0.68 * u : tier === 2 && leader && i !== (g.volley & 1) ? 0.59 : 1
          bolt(
            sx + dx * tail,
            sy + dy * tail,
            sz + dz * tail,
            sx + dx * v,
            sy + dy * v,
            sz + dz * v,
            width * (gilded ? 1.3 : 1),
            color,
            tier,
            bright * energy,
          )
        }
      }
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
}

// The compact coin mesh carries only a single pigment. Mint the rim and
// five-point face in local space so both sides catch the light as it spins.
export function coinFinish(vision: VisibilityMask) {
  const paint = new T.MeshPhongMaterial({ shininess: 69, specular: 0xffe174, emissive: 0x542000 })
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 minted;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n minted=position.xy*2.;',
      )
    shader.fragmentShader =
      'varying vec2 minted;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float d=length(minted);
        float a=atan(minted.x, minted.y+1.e-5);
        float stamp=1.-smoothstep(.0,.058,d-.446-.136*cos(5.*a));
        float rim=1.-smoothstep(.03,.076,abs(d-.75));
        diffuseColor.rgb*=mix(vec3(1.,.49,.028),vec3(1.,.97,.47),stamp)*(1.-rim*.58);
      `,
      )
  }
  vision.apply(paint)
  return paint
}

// Faceted glass samples a small procedural sky/bridge environment instead of
// copying a full render target on memory-constrained devices.
export function crystal(vision: VisibilityMask) {
  return new T.ShaderMaterial({
    uniforms: vision.uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
   varying vec3 ray,normalV,tint;
   void main(){
     vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
     ray=p.xyz;
     vec3 scaleSq=vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
     normalV=normalMatrix*mat3(instanceMatrix)*(normal/max(scaleSq,vec3(1e-6)));
     tint=instanceColor;
     gl_Position=projectionMatrix*p;
   }`,
    fragmentShader:
      veil +
      `
   varying vec3 ray,normalV,tint;
   void main(){
     vec3 eye=normalize(ray),n=normalize(normalV);
     vec3 beam=refract(eye,n,.676);
     float f=pow(1.-abs(dot(n,eye)),2.);
     float sky=.18+.82*smoothstep(-.67,.46,beam.y);
     float glint=smoothstep(.72,.91,reflect(eye,n).y);
     vec3 light=mix(tint*(.82+sky),vec3(.96,1.,1.),.11+f*.81+.59*glint);
     gl_FragColor=vec4(light,.9*fxVisibility());
   }`,
  })
}
// Encode the per-instance impact bit separately from shading. Apply white
// after lighting and grading so a dim red flank also reaches full white.
export function hitTint(material: T.Material) {
  const prior = material.onBeforeCompile,
    key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-impact'
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer)
    shader.vertexShader =
      'varying float hitBit;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n hitBit=step(2.,instanceColor.r);',
      )
    shader.fragmentShader =
      'varying float hitBit;\n' +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.),hitBit);',
      )
  }
}
