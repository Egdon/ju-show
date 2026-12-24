import { dict, ui } from './core/copy'
import { powers } from './core/types'
import { powerPulse } from './core/juice'
import { powerIcon, gloss, icon, type Interface, polygon } from './controls'
import { disc, drawNineSlice, image, ink, rect, star, text, type Ctx } from './paint'
import { cos, sin, white, clamp, animTime, fade, labelCapsule, bar } from './primitives'

function videoBadge(c: Ctx, preview: boolean) {
  const w = preview ? 155 : 123
  // A single, high-contrast badge visually ties the official video icon to
  // the action. The preview tag is extra information, never a substitute.
  labelCapsule(c, 0, -54, w + 4, 40, 'rgba(15, 28, 54, 0.35)')
  labelCapsule(c, 0, -56, w, 36, '#ff4760', '#ffe4e8', 2)
  const left = -w * 0.5
  icon(c, 'video', left + 23, -56, 36)
  text(c, dict.powerUpBadges.adFreeTag, left + 79, -57, 23, white, '#8f1328', 1.8, 73)
  if (preview) text(c, ui.adSim, left + 133, -56, 17, '#fef08a', '#8f1328', 1.4, 34)
}

function recommendation(c: Ctx, x: number, y: number, badge: string, pulse: number) {
  image(c, 'vfx_light_radial_soft', x, y, 228, 208, 0, 0.55 + 0.25 * pulse)
  const r = 68 + 3.5 * pulse
  rect(c, x - r, y + 6 - r, 2 * r, 2 * r, 32, 'rgba(255, 230, 102, 0.16)', '#ffb800', 7)
  rect(c, x - r, y + 6 - r, 2 * r, 2 * r, 32, 'rgba(255, 255, 255, 0.06)', '#fff9d6', 3)
  const top = y - 110 - 3 * pulse
  const width = Math.min(190, Math.max(118, 27 + Array.from(badge).length * 24))
  polygon(c, [x - 11, top + 14, x + 11, top + 14, x, top + 28], '#ffb800', '#964700', 3.5)
  labelCapsule(c, x, top, width, 42, '#ffb800', '#fff9d6', 2.4)
  text(c, badge, x, top - 1, 24, white, '#8c3f00', 2.2, width - 16)
  for (const side of [-1, 1]) star(c, x + side * (r + 6), y + side * 16, 8 + 3.5 * pulse, '#fff9cc', 4)
}

function ultimate(u: Interface, pulse: number, hot: boolean, can: boolean) {
  const { c, g } = u,
    m = g.mode!,
    tag = dict.powerUpBadges
  const value = clamp(m.charge ?? 0),
    left = m.ultCooldown ?? 0
  const ready = value === 1 && left <= 0,
    offer = g.offer('power:smash')
  const x = 608,
    y = 1152
  if (hot) {
    image(c, 'vfx_light_radial_soft', x, y, 296, 290, 0, 0.58 + pulse * 0.28)
    const hint = m.suggestPowerUp()?.badge
    if (hint) {
      labelCapsule(c, x, 1025, 168, 40, '#ffb800', '#fff9d6', 2.2)
      text(c, hint, x, 1025, 24, white, '#8c3f00', 2, 154)
    }
  }
  u.pose(
    'power:smash',
    x,
    y,
    197,
    209,
    () => {
      disc(c, 0, 7, 90, 'rgba(15, 28, 54, 0.36)')
      const bg = c.createRadialGradient(-17, -24, 1, 0, 0, 92)
      bg.addColorStop(0, ready ? '#fff7b8' : '#3b5278')
      bg.addColorStop(0.6, ready ? '#ffb400' : '#1e2f4d')
      bg.addColorStop(1, ready ? '#e07a00' : '#0f1c33')
      disc(c, 0, 0, 88, bg, ready ? '#fff9d6' : 'rgba(255, 255, 255, 0.42)', 4)
      disc(c, 0, 0, 78, '#ffffff00', 'rgba(15, 23, 42, 0.55)', 10)
      c.beginPath()
      c.arc(0, 0, 78, -Math.PI / 2, 2 * Math.PI * value - Math.PI / 2)
      c.lineWidth = 10
      c.lineCap = 'round'
      c.strokeStyle = ready ? '#fff699' : '#38bdf8'
      c.stroke()
      for (let j = 0; j < 16; j++) {
        const angle = (j * Math.PI) / 8
        star(c, 78 * sin(angle), -78 * cos(angle), j % 4 ? 2 : 4.5, '#ffffff', 4)
      }
      c.globalAlpha = can ? 1 : 0.55
      powerIcon(c, g.level.mode, 2, 0, -20, 92)
      c.globalAlpha = 1
      const mark = left > 0 ? Math.ceil(left) + 's' : ready ? tag.free : Math.floor(100 * value) + '%'
      labelCapsule(
        c,
        0,
        28,
        104,
        33,
        ready ? '#10b981' : 'rgba(15, 28, 54, 0.84)',
        ready ? '#d1fae5' : 'rgba(255, 255, 255, 0.42)',
        2,
      )
      text(c, mark, 0, 27, 23, white, ready ? '#065e33' : ink, 1.8, 94)
      labelCapsule(
        c,
        0,
        66,
        174,
        42,
        ready ? '#e67e00' : 'rgba(15, 28, 54, 0.88)',
        ready ? '#fff7cc' : 'rgba(255, 255, 255, 0.34)',
        2,
      )
      text(c, tag.ult, 0, 65, 27, white, ready ? '#8c3f00' : ink, 2.4, 160)
      if (offer === 'video' && g.mayUseAd) {
        c.save()
        c.translate(0, -1)
        videoBadge(c, g.simulated)
        c.restore()
      } else if (offer !== 'charged') {
        const stock = g.save.powerUps.smash
        labelCapsule(
          c,
          0,
          -56,
          134,
          35,
          stock ? '#10b981' : '#475569',
          stock ? '#d1fae5' : '#cbd5e1',
          2,
        )
        text(c, stock ? tag.use : tag.filling, -20, -56, 21, white, ink, 1.4, 74)
        text(c, stock, 40, -56, 23, '#fef08a', ink, 1.8, 38)
      } else if (ready) {
        star(c, 56, -60, 12 + pulse * 6, '#fff9a6', 4)
        star(c, -58, -56, 15 - pulse * 4, white, 4)
      }
    },
    hot && !g.options.reduce ? 1.014 + 0.052 * pulse : 1,
  )
}

export function progress(u: Interface) {
  const { c, g } = u,
    m = g.mode!
  const p = clamp(m.progress),
    t = animTime(g)
  // Clean frosted dark-slate top & bottom vignettes (zero deep purple)
  fade(c, -300, 124, 'rgba(15, 23, 42, 0.56)', 'rgba(15, 23, 42, 0)')
  u.round('pause', 'pause', 57, 53, 'ghost', 35)
  u.round('help', 'paw', 662, 53, 'ghost', 33)
  disc(c, 662, 53, 24, '#243757')
  text(c, '?', 662, 52, 40, white, '#0f172a', 2.4)
  const s = g.level.stage
  labelCapsule(c, 352, 56, 452, 58, 'rgba(15, 28, 54, 0.72)', 'rgba(255, 255, 255, 0.34)', 2.2)
  icon(
    c,
    g.level.channel === 'daily' ? 'daily' : g.skin === 3 ? 'coin' : g.skin === 5 ? 'gift' : 'crown',
    150,
    55,
    60,
  )
  if (g.skin >= 2) {
    star(c, 175, 36, 6 + cos(t * 5) * 2, '#fef08a', 4, t)
    star(c, 123, 68, 6, white, 4, -t)
  }
  text(c, s, 211, 56, 33, '#fef08a', ink, 2.5, 70)
  bar(c, 395, 56, 280, 30, p, '#22d47b')
  const x = 261 + 269 * p
  star(c, x, 56, 14 + 1.5 * sin(t * 5), '#fff6a6', 5, t * 0.45)
  text(c, Math.floor(p * 100) + '%', 408, 55, 23, white, ink, 2.2, 124)
  const badge = m.badge
  if (badge && g.level.mode !== 'gate' && g.level.mode !== 'screw')
    text(c, badge, 359, 100, 21, white, ink, 2.6, 224)
  const advice = m.suggestPowerUp()
  const freeSwipe = g.level.mode === 'gate' || g.level.mode === 'harvest'
  const names = dict.modes[g.level.mode].powerUps
  fade(c, 1060, 1276, 'rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.70)')
  rect(c, -3000, 1276, 6800, 1200, 0, 'rgba(15, 23, 42, 0.70)')
  const tileFills = ['#ff5268', '#1ea1ff', '#ffb400']
  for (let i = 0; i < 3; i++) {
    const which = powers[i],
      stock = g.save.powerUps[which]
    const label = names[which].shortName
    const x = freeSwipe ? (i === 0 ? 80 : 225) : 160 + 200 * i,
      y = 1165
    const offer = g.offer('power:' + which)
    const can = (m.canUse?.(which) ?? true) && offer !== 'wait' && m.status === 'playing'
    const hot = powerPulse(p, advice, which, can)
    const pulse = g.options.reduce ? 0.5 : 0.5 + 0.5 * sin(t * 7)
    if (freeSwipe && i === 2) {
      ultimate(u, pulse, hot, can)
      continue
    }
    if (hot && advice) recommendation(c, x, y, advice.badge, pulse)
    u.pose(
      'power:' + which,
      x,
      y + 6,
      freeSwipe ? 139 : 170,
      freeSwipe ? 167 : 176,
      () => {
        if (freeSwipe) c.scale(0.88, 0.88)
        c.globalAlpha = can ? 1 : 0.74
        // Soft drop shadow + tactile white-gold toy tile using nine-slice gold slot
        rect(c, -58, -54, 116, 116, 26, 'rgba(15, 28, 54, 0.34)')
        if (!drawNineSlice(c, 'ui_slot_powerup_gold', -56, -58, 112, 112, 22))
          gloss(c, -56, -58, 112, 112, 'gold')
        rect(c, -49, -51, 98, 94, 20, tileFills[i], '#ffffff', 2.4)
        rect(c, -44, -46, 88, 28, 14, 'rgba(255, 255, 255, 0.28)')
        image(c, 'vfx_light_radial_soft', 0, -6, 102, 98, 0, 0.26)
        powerIcon(c, g.level.mode, i, 0, -8, 88)
        c.globalAlpha = 1
        if (offer === 'video' && g.mayUseAd) videoBadge(c, g.simulated)
        else {
          disc(c, 50, -48, 22, stock ? '#10b981' : '#475569', '#ffffff', 3)
          text(c, stock, 50, -48, 26, white, ink, 1.8, 38)
        }
        text(c, label, 0, 60, 31, white, ink, 3.4, 158)
      },
      hot && !g.options.reduce ? 1.022 + 0.088 * pulse : 1,
    )
  }
}
