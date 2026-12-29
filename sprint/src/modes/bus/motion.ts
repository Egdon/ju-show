import type { Bus, Ride, Rider } from './index'
import { colors, sealedColor } from './level'
import {
  PI,
  type Pad,
  garage,
  bayX,
  clamp,
  dockAngle,
  dockY,
  driveTime,
  exitTime,
  jumpTime,
  mix,
  out,
  smooth,
  turnAngle,
} from './space'

export interface Pose {
  x: number
  y: number
  width: number
  length: number
  angle: number
  pitch: number
  roll: number
  air: number
  squeeze: number
  color: string
  size: number
}

type Knot = { x: number; y: number }
type Cubic = {
  start: Knot
  first: Knot
  second: Knot
  end: Knot
  startTime: number
  duration: number
  heading: number
}
export interface DrivePath {
  spans: Cubic[]
  duration: number
  endHeading: number
}

// Route once at dispatch. A straight follows the exact clear ray printed
// on the roof. Vehicles facing the bottom go around the outside, and those
// directly beneath a bay have a turning lane instead of reversing in place.
export function planDrive(p: Pad, slot: number): DrivePath {
  const x = bayX[slot]
  const dx = Math.round(Math.sin(p.angle)),
    dy = Math.round(Math.cos(p.angle))
  const outside = 20,
    side = dx < 0 || (!dx && p.x < 360) ? garage.x - outside : garage.x + garage.w + outside
  const bottom = garage.y + garage.h + outside,
    upper = dockY - 52,
    lower = dockY + 63
  const entry = x - (dockY - upper) * Math.tan(dockAngle)
  const knots: Knot[] = [p]
  let approach = dy < 0 ? p.x : side
  if (dy > 0) knots.push({ x: p.x, y: bottom }, { x: side, y: bottom })
  else if (dx) knots.push({ x: side, y: p.y })
  if (Math.abs(entry - approach) < 86) {
    const lane = entry + (x < 360 ? 122 : -122)
    knots.push({ x: approach, y: lower }, { x: lane, y: lower })
    approach = lane
  }
  knots.push({ x: approach, y: upper }, { x: entry, y: upper }, { x, y: dockY })

  const path: DrivePath = { spans: [], duration: 0, endHeading: p.angle }
  function add(start: Knot, first: Knot, second: Knot, end: Knot, duration: number) {
    path.spans.push({
      start,
      first,
      second,
      end,
      duration,
      startTime: path.duration,
      heading: path.endHeading,
    })
    path.duration += duration
  }
  let last: Knot = p,
    speed = 0
  // A collinear cubic reaches each bend with exactly the same derivative
  // as the circular arc. Longer straights can sprint through their middle.
  function straight(end: Knot, arrive: number) {
    const x = end.x - last.x,
      y = end.y - last.y
    const length = Math.hypot(x, y)
    if (length < 1e-6) return
    add(
      last,
      { x: last.x + (x * speed) / 3, y: last.y + (y * speed) / 3 },
      { x: end.x - (x * arrive) / 3, y: end.y - (y * arrive) / 3 },
      end,
      length,
    )
  }
  for (let i = 1; i < knots.length - 1; i++) {
    const a = knots[i - 1],
      b = knots[i],
      c = knots[i + 1]
    const before = Math.hypot(b.x - a.x, b.y - a.y),
      after = Math.hypot(c.x - b.x, c.y - b.y)
    const ix = (b.x - a.x) / before,
      iy = (b.y - a.y) / before
    const ox = (c.x - b.x) / after,
      oy = (c.y - b.y) / after
    const turn = turnAngle(path.endHeading, Math.atan2(ox, oy)),
      theta = Math.abs(turn)
    // At the first exit, the front must not begin turning through an
    // adjacent occupied cell. Leave enough straight on each short link.
    const limit = i === 1 && dy >= 0 ? outside : 51
    const cut = Math.min(limit, 0.46 * before, 0.46 * after)
    const start = { x: b.x - ix * cut, y: b.y - iy * cut },
      end = { x: b.x + ox * cut, y: b.y + oy * cut }
    const radius = cut / Math.tan(theta * 0.5)
    const handle = (4 / 3) * radius * Math.tan(theta * 0.25)
    // Angular time is intentional: tight turns stay visible even on long
    // routes. Normalizing the sum preserves the original arrival instant.
    const duration = (radius + 116) * theta
    const tangentSpeed = (3 * handle) / duration
    straight(start, tangentSpeed)
    speed = tangentSpeed
    add(
      start,
      { x: start.x + ix * handle, y: start.y + iy * handle },
      { x: end.x - ox * handle, y: end.y - oy * handle },
      end,
      duration,
    )
    path.endHeading += turn
    last = end
  }
  straight(knots[knots.length - 1], 0)
  return path
}

// The body, exhaust and both render paths all face the exact derivative
// of the same curve, including bends whose yaw crosses the ±π seam.
export function drivePose(path: DrivePath, t: number, to: Knot & { angle: number }) {
  const clock = clamp(t) * path.duration,
    spans = path.spans
  let j = 0
  while (j + 1 < spans.length && clock > spans[j + 1].startTime) j++
  const { start: a, first: b, second: c, end: d, heading, duration, startTime } = spans[j]
  const u = clamp((clock - startTime) / duration),
    v = 1 - u
  const aa = v * v * v,
    bb = 3 * v * v * u,
    cc = 3 * v * u * u,
    dd = u * u * u
  to.x = aa * a.x + bb * b.x + cc * c.x + dd * d.x
  to.y = aa * a.y + bb * b.y + cc * c.y + dd * d.y
  const dx = v * v * (b.x - a.x) + 2 * v * u * (c.x - b.x) + u * u * (d.x - c.x)
  const dy = v * v * (b.y - a.y) + 2 * v * u * (c.y - b.y) + u * u * (d.y - c.y)
  to.angle = Math.abs(dx) + Math.abs(dy) < 1e-10 ? heading : heading + turnAngle(heading, Math.atan2(dx, dy))
  return to
}

export function blankPose(): Pose {
  return { x: 0, y: 0, width: 0, length: 0, angle: 0, pitch: 0, roll: 0, air: 0, squeeze: 1, color: '', size: 1 }
}

export function vehicle(bus: Bus, r: Ride, target?: Pose): Pose {
  const time = bus.clock,
    p = r.pad,
    freeze = bus.ctx.reduce
  const a: Pose = target ?? blankPose()
  a.x = p.x
  a.y = p.y
  a.width = p.width
  a.length = p.length
  a.angle = p.angle
  a.pitch = 0
  a.roll = 0
  a.air = 0
  a.squeeze = 1
  a.color = r.car.mystery && r.phase === 'lot' ? sealedColor : colors[r.car.color]
  a.size = 1
  const u = time - r.launched
  if (r.phase === 'lot') {
    if (freeze) return a
    const bump = time - r.bumped
    if (bump < 0.22) {
      const offset = clamp(bump / 0.047) * Math.cos(13.5 * bump) * 16 * (1 - bump / 0.22)
      a.x += Math.sin(p.angle) * offset
      a.y += Math.cos(p.angle) * offset
      a.roll = 0.11 * Math.sin(41 * bump)
    }
    const flash = time - r.flash
    if (flash < 0.19) {
      a.x += 4 * Math.sin(flash * 72) * (1 - flash / 0.19)
      if (flash < 0.073) a.color = '#ff3a49'
    }
    const fresh = time - r.reveal
    if (fresh < 0.32) a.size = out(fresh / 0.23) + 0.1 * Math.sin(PI * clamp((fresh - 0.12) / 0.2))
    const thaw = time - r.thaw
    if (thaw < 0.22) a.size += 0.14 * Math.sin((PI * thaw) / 0.22)
    return a
  }
  const tx = bayX[r.slot],
    ty = dockY
  const targetLength = r.car.seats >= 12 ? 127 : 115
  a.width = 68
  a.length = targetLength
  a.x = tx
  a.y = ty
  a.angle = dockAngle
  if (r.phase === 'moving') {
    const t = clamp(u / (r.tow ? 0.37 : driveTime)),
      v = smooth(t)
    if (freeze || r.tow) {
      a.x = mix(p.x, tx, v)
      a.y = mix(p.y, ty, v)
      a.angle = p.angle + turnAngle(p.angle, dockAngle) * v
      if (!freeze) {
        a.air = Math.sin(t * PI) * 97
        a.y -= a.air * 0.55
        a.roll = 0.22 * Math.sin(t * 2 * PI)
      }
    } else {
      // 0ms launch — no planted hold; first frame already rides the route.
      drivePose(r.route ?? planDrive(p, r.slot), t, a)
      // Rear squat (1.12, 0.88, 0.92) over the first ~48ms, then settle.
      const squat = Math.sin(PI * clamp(t / 0.23))
      a.squeeze = 1 - 0.12 * squat
      a.pitch = -0.12 * Math.sin(PI * t)
      a.width = mix(p.width, a.width, v) * (1 + 0.12 * squat)
      a.length = mix(p.length, targetLength, v) * (1 - 0.08 * squat)
    }
    if (freeze || r.tow) {
      a.width = mix(p.width, a.width, v)
      a.length = mix(p.length, targetLength, v)
    }
  } else if (r.phase === 'docked') {
    if (!freeze) {
      const dip = Math.sin(PI * clamp((time - r.filled) / 0.119))
      a.pitch = r.pitch.x
      // Land dip matches (1.08, 0.88, 1.08).
      a.squeeze = 1 - 0.12 * dip
      a.width *= 1 + 0.08 * dip
      a.length *= 1 + 0.08 * dip
      a.y += r.pitch.x * 25
    }
  } else if (r.phase === 'leaving') {
    // Juice tier-2 already owns the 28ms hitstop — do not double-hold the pose.
    const t = clamp((time - r.exit) / exitTime)
    if (!freeze) {
      a.angle = mix(dockAngle, PI * 0.54, out(t * 1.87))
      a.x = tx + (854 - tx) * t ** 1.77 - 14 * Math.sin(t * PI)
      a.y = ty + 31 * Math.sin(PI * t) + 8 * t
      a.roll = 0.21 * Math.sin(PI * t)
      // Gold flash ≈ 2 frames.
      if (time - r.exit < 0.033) a.color = '#ffe464'
    } else a.size = 1 - t
  }
  return a
}

export function flyer(bus: Bus, cat: Rider) {
  const r = bus.rides[cat.car]
  const t = clamp((bus.clock - cat.at) / jumpTime)
  const jump = bus.ctx.reduce ? 0 : Math.sin(PI * t)
  return {
    x: mix(cat.x, bayX[r.slot], t) + jump * cat.angle * 74,
    y: mix(cat.y, dockY, t * t) - jump * 48,
    heading: cat.angle * jump * 2.3,
    air: jump * 57 + 36 * t,
    size: mix(cat.size, 42, t) * (0.99 + jump * 0.31) * (1 - 0.54 * t ** 5),
  }
}
