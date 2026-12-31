// Right half of the neutral rig, measured from the floor. The bake and
// the runtime need the same pivots so the cuffs and boots stay attached.
export const shoulder = { x: .688, y: 1.98 }
export const elbow = { x: 1.244, y: 1.84 }
export const palm = { x: 1.49, y: 1.286, z: .057 }
export const stance = .385
export const headCenter = { y: 2.649, z: .363 }
export const headScale = { x: .944, y: .926, z: .952 }

// The squad's instance transforms use units of one whole figure.
export const miniHeight = 3.24
export const crownSeat = {
  y: (headCenter.y + .35 * headScale.y) / miniHeight,
  z: (headCenter.z - .11 * headScale.z) / miniHeight,
}
