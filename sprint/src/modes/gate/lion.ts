import * as T from 'three'
import type { Stage } from '../../core/types'
import { Die } from './forge'
import { foregroundFog } from './light'

// Lacquered parade lion. The mask is sculpted in bind space, its brows,
// fangs and cheek pompoms all share a vertex-colour mesh. In the close shot
// the head moves independently from the torso.
function build(low: boolean) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    index: number[] = []
  const red = 0xed1838,
    gold = 0xffad12,
    ivory = 0xffffdd,
    ruby = 0x860727,
    ink = 0x200e29
  const v = new T.Vector3(),
    n = new T.Vector3(),
    rot = new T.Matrix3(),
    tint = new T.Color()
  function relief(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: number,
    r = 0,
    small = false,
  ) {
    const rings = small || low ? 3 : 5,
      cols = small ? 5 : low ? 7 : 11
    const offset = position.length / 3
    rot.set(Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r), 0, 0, 0, 1)
    tint.setHex(paint)
    for (let i = 0; i <= rings; i++) {
      const angle = (Math.PI * i) / rings
      for (let j = 0; j < cols; j++) {
        const theta = (2 * Math.PI * (j + (i % 2) * 0.1)) / cols
        v.set(Math.sin(angle) * Math.cos(theta), Math.cos(angle), Math.sin(angle) * Math.sin(theta))
        n.set(v.x / w, v.y / h, v.z / d)
          .applyMatrix3(rot)
          .normalize()
        v.set(v.x * w, v.y * h, v.z * d).applyMatrix3(rot)
        position.push(v.x + x, v.y + y, v.z + z)
        normal.push(n.x, n.y, n.z)
        color.push(tint.r, tint.g, tint.b)
        if (i) {
          const a = offset + (i - 1) * cols + j,
            b = offset + (i - 1) * cols + ((j + 1) % cols)
          if (i > 1) index.push(a, b, a + cols)
          if (i < rings) index.push(b, b + cols, a + cols)
        }
      }
    }
  }
  relief(0, 0.018, 0.014, 0.458, 0.293, 0.14, red)
  relief(0, -0.117, 0.121, 0.365, 0.14, 0.067, ink)
  relief(0, -0.184, 0.149, 0.24, 0.073, 0.046, 0xfb4553)
  for (const sign of [-1, 1]) {
    const u = sign * 0.211
    relief(sign * 0.411, 0.158, -0.06, 0.108, 0.162, 0.072, gold, -sign * 0.63)
    relief(sign * 0.416, 0.175, -0.019, 0.069, 0.119, 0.067, ruby, -sign * 0.63, true)
    relief(u, 0.087, 0.114, 0.209, 0.198, 0.091, ruby, sign * 0.2)
    relief(u, 0.09, 0.153, 0.183, 0.176, 0.08, gold)
    relief(u, 0.086, 0.188, 0.151, 0.134, 0.073, ivory)
    relief(sign * 0.192, 0.083, 0.218, 0.113, 0.117, 0.071, ink)
    relief(sign * 0.172, 0.058, 0.27, 0.064, 0.079, 0.035, 0x00a6a1)
    relief(sign * 0.171, 0.052, 0.296, 0.046, 0.051, 0.013, ink, 0, true)
    relief(sign * 0.151, 0.115, 0.293, 0.035, 0.039, 0.017, ivory, 0, true)
    relief(u, 0.217, 0.225, 0.216, 0.069, 0.063, red, sign * 0.38)
    relief(u, 0.246, 0.236, 0.216, 0.048, 0.051, ivory, sign * 0.38)
    for (let j = 0; j < 3; j++) {
      relief(
        sign * (0.367 + 0.039 * j),
        -0.101 + 0.057 * j,
        0.106,
        0.086,
        0.073,
        0.044,
        j % 2 ? gold : ivory,
        0.18,
        true,
      )
    }
    relief(sign * 0.18, -0.136, 0.203, 0.046, 0.089, 0.026, ivory, -sign * 0.21, true)
    relief(sign * 0.151, -0.064, 0.205, 0.194, 0.048, 0.047, gold, sign * 0.13)
    relief(sign * 0.312, -0.036, 0.182, 0.072, 0.068, 0.058, ivory, 0, true)
  }
  relief(0, 0.005, 0.265, 0.127, 0.07, 0.078, ruby)
  relief(0, 0.018, 0.301, 0.104, 0.061, 0.057, red)
  relief(0, 0.263, 0.146, 0.078, 0.103, 0.054, gold)
  relief(0, 0.266, 0.192, 0.044, 0.058, 0.031, 0x00b992)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  return geometry
}
export function paradeLion(k: Stage, model: T.Group) {
  const low = k.quality === 'low'
  const forge = () => build(low)
  const shape = k.fixture?.('gate:lion', low ? 'small' : 'full', forge) ?? forge()
  const paint = new T.MeshPhongMaterial({ vertexColors: true, shininess: 28, specular: 0x19122a })
  foregroundFog(paint)
  const mask = new T.Mesh(shape, paint)
  mask.name = 'gate:lion'
  const head = model.getObjectByName('Head')
  const factor = head ? 1 / head.getWorldScale(new T.Vector3()).x : 1
  mask.position.set(0, head ? 0.288 : 0.63, 0.321).multiplyScalar(factor)
  mask.scale.setScalar(factor)
  mask.rotation.x = -0.21
  ;(head ?? model).add(mask)
  return mask
}

// Built in bridge metres, normalized once to the same rig height as the
// parade lion. The moving reactor lenses sit inside these fixed sockets.
function armor(low: boolean) {
  const b = new Die()
  const ink = 0x16233d,
    steel = 0x465b79,
    white = 0xe5f0fa,
    red = 0xed3829
  const gold = 0xffb51d,
    shadow = 0x831f38,
    violet = 0x333652
  // Part IDs for zero-extra-drawcall vertex articulation:
  // 0 = torso/legs, 1 = head/mane/visor, 2 = lower jaw/fangs, 3 = gauntlets, 4 = shoulder cannons
  b.part('plate', ink, 0, 1.16, -0.15, 2.34, 1.87, 1.38, 0, 0, 1, 0)
  b.part('plate', steel, 0, 0.94, 0.37, 2.04, 1.05, 0.85, 0, 0, 1, 0)
  b.part('plate', shadow, 0, 2.01, -0.08, 2.66, 1.94, 1.49, 0, 0, 1, 1)
  b.part('plate', red, 0, 2.19, 0.13, 2.4, 1.74, 1.43, 0, 0, 1, 1)
  b.part('plate', ink, 0, 2.17, 0.77, 2.12, 0.83, 0.52, 0, 0, 1, 1)
  b.part('plate', 0x131a34, 0, 1.39, 0.85, 1.65, 0.75, 0.62, 0, 0, 1, 2)
  b.part('plate', steel, 0, 1.13, 1.12, 1.41, 0.38, 0.42, 0, 0, 1, 2)
  b.part('plate', white, 0, 1.06, 1.33, 0.82, 0.17, 0.11, 0, 0, 1, 2)
  for (const s of [-1, 1]) {
    const shoulder = 1.795 * s
    // Rear actuators, heavy gauntlets and paired split-toed sabatons.
    b.part('plate', ink, 1.56 * s, 1.1, -0.23, 0.83, 1.42, 0.96, s * 0.33, 0, 1, 3)
    b.part('plate', red, 1.83 * s, 0.85, 0.065, 0.99, 0.94, 1.18, s * 0.18, 0, 1, 3)
    b.part('plate', violet, 1.94 * s, 0.51, 0.41, 0.77, 0.72, 0.88, s * 0.17, 0, 1, 3)
    b.part('plate', ink, 0.69 * s, 0.34, 0.11, 1.06, 0.67, 1.47, -0.08 * s, 0, 1, 0)
    b.part('plate', 0xcc2230, 0.71 * s, 0.48, 0.48, 0.98, 0.51, 0.91, 0, 0, 1, 0)
    for (const t of [-1, 1]) {
      b.part('plate', steel, 0.71 * s + 0.202 * t, 0.215, 0.81, 0.375, 0.31, 0.45, 0, 0, 1, 0)
      if (!low) b.part('plate', gold, 1.96 * s + 0.154 * t, 0.52, 0.8, 0.21, 0.42, 0.23, s * 0.17, 0, 1, 3)
    }
    // Swept mane blades and an ear with a recessed inner liner.
    b.part('plate', gold, s * 1.045, 2.76, -0.03, 0.68, 1.08, 0.59, -s * 0.48, 0, 1, 1)
    b.part('plate', ink, s * 1.05, 2.8, 0.232, 0.39, 0.71, 0.22, -s * 0.48, 0, 1, 1)
    for (let j = 0; j < 3; j++) {
      b.part(
        'plate',
        j === 1 ? 0xff7621 : gold,
        (1.085 + 0.12 * j) * s,
        1.38 + 0.38 * j,
        0.31,
        0.61,
        1.08,
        0.83,
        s * (0.93 - j * 0.25),
        0,
        1,
        1,
      )
    }
    b.part('plate', steel, shoulder, 1.91, -0.18, 1.49, 1.41, 1.03, -0.14 * s, 0, 1, 4)
    b.part('plate', red, shoulder, 2.39, -0.11, 1.44, 0.45, 1.16, -0.14 * s, 0, 1, 4)
    b.part('disc', gold, shoulder, 1.93, 0.34, 1.36, 1.36, 0.42, 0, 0, 1, 4)
    b.part('disc', ink, shoulder, 1.93, 0.49, 1.18, 1.18, 0.23, 0, 0, 1, 4)
    b.part('disc', steel, shoulder, 1.93, 0.61, 0.82, 0.82, 0.09, 0, 0, 1, 4)
    if (!low)
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3
        b.part(
          'box',
          white,
          shoulder + 0.55 * Math.sin(a),
          1.93 + 0.55 * Math.cos(a),
          0.602,
          0.16,
          0.08,
          0.09,
          -a,
          0,
          1,
          4,
        )
      }
    // Continuous black visor and inset two-tone luminous eyes.
    b.part('plate', 0x16cdfc, 0.511 * s, 2.2, 1.028, 0.763, 0.25, 0.14, 0.31 * s, 0, 2.2, 1)
    b.part('plate', 0xccffff, 0.47 * s, 2.215, 1.107, 0.53, 0.106, 0.046, 0.31 * s, 0, 2.8, 1)
    b.part('plate', 0xff8223, 0.588 * s, 2.558, 0.944, 1.25, 0.314, 0.53, 0.279 * s, 0, 1, 1)
    b.part('plate', gold, 0.62 * s, 2.64, 1.13, 1.13, 0.139, 0.19, 0.279 * s, 0, 1, 1)
    b.part('plate', white, 0.35 * s, 1.766, 1.088, 0.87, 0.475, 0.55, 0.12 * s, 0, 1, 1)
    b.part('fang', 0xfff3c9, 0.546 * s, 1.474, 1.273, 0.243, 0.57, 0.24, Math.PI - s * 0.136, 0, 1, 1)
    if (!low)
      for (let j = 0; j < 3; j++)
        b.part('box', ink, (0.153 + 0.162 * j) * s, 1.102, 1.34, 0.063, 0.226, 0.04, -0.18 * s, 0, 1, 2)
  }
  b.part('plate', gold, 0, 2.826, 0.837, 0.47, 0.47, 0.16, Math.PI / 4, 0, 1, 1)
  b.part('plate', red, 0, 2.826, 0.927, 0.29, 0.29, 0.084, Math.PI / 4, 0, 1, 1)
  b.part('plate', ink, 0, 1.912, 1.294, 0.53, 0.28, 0.27, 0, 0, 1, 1)
  return b.finish().scale(1 / 3.05, 1 / 3.05, 1 / 3.05)
}

function makeWarLionMat() {
  const uniforms = { uClock: { value: 0 }, uRoar: { value: 0 } }
  const paint = new T.MeshPhongMaterial({ vertexColors: true, shininess: 65, specular: 0x464969 })
  paint.userData.lionUniforms = uniforms
  paint.customProgramCacheKey = () => 'gate-war-lion-v1'
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = uniforms.uClock
    shader.uniforms.uRoar = uniforms.uRoar
    shader.vertexShader =
      'attribute float partId;uniform float uClock,uRoar;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if(partId>0.5&&partId<1.5){
          float nod=-0.045*sin(uClock*4.2)-0.11*uRoar;
          vec2 hp=transformed.yz-vec2(0.62,0.0);
          float c=cos(nod),s=sin(nod);
          transformed.yz=vec2(0.62,0.0)+vec2(hp.x*c-hp.y*s,hp.x*s+hp.y*c);
        }else if(partId>1.5&&partId<2.5){
          float jaw=0.055+0.045*sin(uClock*5.5)+0.24*uRoar;
          vec2 jp=transformed.yz-vec2(0.45,0.22);
          float c=cos(jaw),s=sin(jaw);
          transformed.yz=vec2(0.45,0.22)+vec2(jp.x*c-jp.y*s,jp.x*s+jp.y*c);
        }else if(partId>2.5&&partId<3.5){
          float side=sign(transformed.x);
          float swing=sin(uClock*4.8+side*1.57)*0.07+uRoar*0.09;
          transformed.y+=swing;
          transformed.z+=swing*1.2;
        }else if(partId>3.5){
          float side=sign(transformed.x);
          transformed.z-=0.025*sin(uClock*8.+side)+0.09*uRoar;
          transformed.y+=0.02*cos(uClock*4.2);
        }`,
      )
  }
  foregroundFog(paint)
  return paint
}

export function warLion(k: Stage, model: T.Group) {
  const low = k.quality === 'low'
  const forge = () => armor(low)
  const shape = k.fixture?.('gate:war-lion', low ? 'compact' : 'full:v2', forge) ?? forge()
  const paint = low
    ? (() => {
        const p = new T.MeshPhongMaterial({ vertexColors: true, shininess: 65, specular: 0x464969 })
        foregroundFog(p)
        return p
      })()
    : makeWarLionMat()
  const shell = new T.Mesh(shape, paint)
  shell.name = 'gate:war-lion'
  model.add(shell)
  return paint.userData.lionUniforms as { uClock: { value: number }; uRoar: { value: number } } | undefined
}
