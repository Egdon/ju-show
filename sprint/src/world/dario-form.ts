// Right half of the neutral rig, measured from the floor. The bake and
// the runtime need the same pivots so the cuffs and boots stay attached.
export const shoulder = { x: .59, y: 2.012 }
export const elbow = { x: 1.126, y: 1.886 }
export const palm = { x: 1.403, y: 1.433, z: .068 }
export const stance = .584
export const headCenter = { y: 2.625, z: .365 }
export const headScale = { x: .927, y: .924, z: .965 }

// The squad's instance transforms use units of one whole figure.
export const miniHeight = 3.24
export const crownSeat = {
  y: (headCenter.y + .35 * headScale.y) / miniHeight,
  z: (headCenter.z - .11 * headScale.z) / miniHeight,
}
