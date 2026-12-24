import type { Color } from 'three'
import { clamp, smooth } from './space'

// The board uses design pixels. Map its recessed water and the skyline to
// an atmospheric depth in metres. Only distant layers use this function.
export function harborDepth(y: number) {
  return 17 + 45 * clamp((375 - y) / 545)
}

export function harborColor(color: Color, depth: number, night: boolean) {
  const fog = smooth((depth - 12) / 50)
  const chroma = 0.5 - 0.06 * fog,
    exposure = 0.76 - 0.11 * fog
  const luma = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b
  const a = exposure * (1 - 0.92 * fog)
  const b = luma * (1 - chroma) * a
  color.multiplyScalar(a * chroma)
  color.r += b + 0.92 * fog * (night ? 0.054 : 0.16)
  color.g += b + 0.92 * fog * (night ? 0.084 : 0.245)
  color.b += b + 0.92 * fog * (night ? 0.19 : 0.306)
  return color
}

// Identical linear-light treatment for the animated water and paper lamps.
// It is deliberately absent from the vehicle, passenger and HUD materials.
export const harborShader = `
  vec3 harborColor(vec3 src,float depth,float night){
    float fog=smoothstep(12.,62.,depth);
    float chroma=.5-.06*fog,exposure=.76-.11*fog;
    float luma=dot(src,vec3(.2126,.7152,.0722));
    vec3 mist=mix(vec3(.16,.245,.306),vec3(.054,.084,.19),night);
    return mix(mix(vec3(luma),src,chroma)*exposure,mist,.92*fog);
  }
`
