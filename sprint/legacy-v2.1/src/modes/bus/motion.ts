import type { Bus, Ride, Rider } from './index'
import { colors, sealedColor } from './level'
import {
  PI,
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

function road(r: Ride, to: Pose, t: number) {
  const p = r.pad,
    x = bayX[r.slot],
    y = dockY
  const u = clamp(t)
  const dx = Math.sin(p.angle),
    dy = Math.cos(p.angle)
  const side = dx < -0.5 || (Math.abs(dx) < 0.5 && p.x < 360) ? 24 : 696
  const bottom = 1031,
    corner = 542
  // Follow the visual arrow to a clear edge before turning. A downward
  // vehicle wraps around the near curb instead of clipping through the lot.
  let heading = p.angle
  if (dy > 0.5 && u < 0.43) {
    if (u < 0.22) {
      to.x = p.x
      to.y = mix(p.y, bottom, u / 0.22)
    } else {
      to.x = mix(p.x, side, (u - 0.22) / 0.21)
      to.y = bottom
      heading = side < 360 ? -PI * 0.5 : PI * 0.5
    }
  } else if (u < 0.66) {
    if (dy < -0.5) {
      to.x = p.x
      to.y = mix(p.y, corner, u / 0.66)
    } else if (Math.abs(dx) > 0.5 && u < 0.29) {
      to.x = mix(p.x, side, u / 0.29)
      to.y = p.y
    } else {
      const a = dy > 0.5 ? 0.43 : 0.29
      to.x = side
      to.y = mix(dy > 0.5 ? bottom : p.y, corner, (u - a) / (0.66 - a))
      heading = PI
    }
  } else {
    const origin = dy < -0.5 ? p.x : side
    const a = (u - 0.66) / 0.34
    to.x = mix(origin, x, out(a))
    to.y = mix(corner, y, smooth(a))
    heading = mix(origin < x ? PI * 0.5 : -PI * 0.5, dockAngle, smooth(a))
  }
  to.angle = heading
}

export function vehicle(bus: Bus, r: Ride): Pose {
  const time = bus.clock,
    p = r.pad,
    freeze = bus.ctx.reduce
  const a: Pose = {
    x: p.x,
    y: p.y,
    width: p.width,
    length: p.length,
    angle: p.angle,
    pitch: 0,
    roll: 0,
    air: 0,
    squeeze: 1,
    color: r.car.mystery && r.phase === 'lot' ? sealedColor : colors[r.car.color],
    size: 1,
  }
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
      road(r, a, clamp((t - 0.075) / 0.925))
      a.squeeze = 1 - 0.15 * Math.sin(PI * clamp(t / 0.23))
      a.pitch = -0.12 * Math.sin(PI * t)
    }
    a.width = mix(p.width, a.width, v)
    a.length = mix(p.length, targetLength, v)
  } else if (r.phase === 'docked') {
    if (!freeze) {
      const dip = Math.sin(PI * clamp((time - r.filled) / 0.119))
      a.pitch = r.pitch.x
      a.squeeze = 1 - 0.16 * dip
      a.width *= 1 + 0.095 * dip
      a.length *= 1 + 0.064 * dip
      a.y += r.pitch.x * 25
    }
  } else if (r.phase === 'leaving') {
    const t = clamp((time - r.exit - 0.028) / (exitTime - 0.028))
    if (!freeze) {
      a.angle = mix(dockAngle, PI * 0.54, out(t * 1.87))
      a.x = tx + (854 - tx) * t ** 1.77 - 14 * Math.sin(t * PI)
      a.y = ty + 31 * Math.sin(PI * t) + 8 * t
      a.roll = 0.21 * Math.sin(PI * t)
      if (time - r.exit < 0.066) a.color = '#ffe464'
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
