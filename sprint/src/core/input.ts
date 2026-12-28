// Shared touch-feel constants for zero-confirm gameplay.
// Spec: research/redesign/00 + 01 — pointerdown ≤16ms, 120ms prebuffer,
// click hot-zone expansion 18%–22%, tap slop ≈12px.

/** Loading-overlay tap retention window (ms). Play-mode downs stay immediate. */
export const INPUT_BUFFER_MS = 120

/** First-frame visual feedback budget after pointerdown (ms). */
export const FIRST_FRAME_BUDGET_MS = 16

/** Finger travel that still counts as a tap, not a drag (design px). */
export const TAP_SLOP_PX = 12

/** Midpoint of the 18%–22% click hot-zone expansion band. */
export const HIT_PAD = 1.2

/** Inclusive lower bound of the hot-zone band. */
export const HIT_PAD_MIN = 1.18

/** Inclusive upper bound of the hot-zone band. */
export const HIT_PAD_MAX = 1.22

/** Expand a visual half-extent by the shared hot-zone pad. */
export function padded(radius: number, pad = HIT_PAD) {
  return radius * pad
}

/** True when a finger travel stays inside the tap slop circle. */
export function withinTapSlop(dx: number, dy: number, slop = TAP_SLOP_PX) {
  return dx * dx + dy * dy <= slop * slop
}
