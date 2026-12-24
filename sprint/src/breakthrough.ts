import { type Interface, polygon, paw, fish, crown, gloss, icon } from './controls'
import { type Ctx, disc, rect, line, star, text, viralText, ink } from './paint'
import { dark, mist, muted, rim, white } from './primitives'
import { dict, number } from './core/copy'
import { type Arsenal, type Effect, pairs } from './modes/gate/cards'

const { sin, cos, PI } = Math
const schoolMain = ['#ff5268', '#18c474', '#ff9f0a', '#1ea1ff']
const schoolSoft = ['#fff1f2', '#ecfdf5', '#fffbeb', '#f0f9ff']
const schoolDeep = ['#9f1239', '#065f46', '#9a3412', '#075985']
const gold = '#ffb800'

function emblem(c: Ctx, school: number, n: number, time: number) {
  const main = schoolMain[school],
    soft = schoolSoft[school],
    deep = schoolDeep[school]
  c.save()
  c.translate(0, -86 + sin(time * 2.8 + n) * 2)
  c.scale(0.88, 0.88)
  disc(c, 0, 5, 60, 'rgba(15, 28, 54, 0.14)')
  disc(c, 0, 0, 60, soft, main, 4.5)
  disc(c, 0, 0, 50, main, '#ffffff', 3)
  if (school === 0) {
    polygon(
      c,
      [-40, 20, -44, -18, -24, -4, -14, -34, -4, -20, 14, -52, 20, -14, 38, -30, 40, 12, 18, 34, -16, 36],
      '#ff6b2b',
      deep,
      5,
    )
    polygon(c, [-33, 16, -18, -4, -12, 8, 2, -26, 10, -6, 20, -14, 32, 18, 14, 34, -12, 33], '#ffe066')
    paw(c, 0, 10, 21, white)
  } else if (school === 1) {
    for (const i of [-1, 1, 0]) {
      c.save()
      c.translate(i * 34, i ? -6 : 12)
      c.scale(i ? 0.68 : 0.94, i ? 0.68 : 0.94)
      const fur = i ? '#ff9e3d' : '#ffd15c'
      polygon(
        c,
        [-34, -6, -30, -34, -10, -20, 10, -20, 30, -34, 34, -6, 28, 14, 12, 22, -10, 22, -30, 14],
        fur,
        ink,
        5,
      )
      for (const s of [-1, 1]) disc(c, s * 14, -3, 3.8, ink)
      disc(c, 0, 8, 9, white)
      disc(c, 0, 4, 3.8, ink)
      c.restore()
    }
    crown(c, 0, -30, 21)
  } else if (school === 2) {
    c.rotate(-0.14)
    polygon(c, [-6, -50, 36, -50, 10, -8, 40, -8, -22, 52, -8, 10, -38, 10], '#ffe047', deep, 6)
    polygon(c, [-3, -44, 20, -44, -4, -4, 20, -4, -14, 34, 0, 4, -26, 4], white)
    star(c, -40, -22, 12, white, 4)
  } else {
    polygon(c, [0, -52, 44, -30, 38, 10, 24, 32, 0, 48, -24, 32, -38, 10, -44, -30], '#bae6fd', deep, 6)
    polygon(c, [0, -44, 36, -26, 28, 10, 0, 38, -28, 10, -36, -26], '#0284c7', white, 3.5)
    fish(c, 0, -4, 26)
    line(c, 26, 10, 26, 30, white, 8)
    line(c, 16, 20, 36, 20, white, 8)
  }
  star(c, 42, -40, 9 + sin(time * 4.5 + n) * 2.5, '#ffffff', 4)
  c.restore()
}

function effects(effect: Effect) {
  const copy = dict.breakthrough
  return (Object.keys(effect) as (keyof Effect)[]).map((key) => {
    const value = effect[key]!
    if (key === 'columns' && value === 1 && copy.extraColumn) return copy.extraColumn
    const amount = ['heal', 'cats', 'armor', 'columns'].includes(key) ? value : Math.round(value * 100) + '%'
    return copy.effects[key] + ' +' + amount
  })
}

export function breakthrough(u: Interface, deck: Arsenal, wave: number) {
  const { c, g } = u
  const copy = dict.breakthrough,
    t = g.options.reduce ? 0 : g.now
  g.hotspots.length = 0
  c.save()
  // Clean dark slate-navy backdrop with soft warm spotlight (zero deep purple)
  c.fillStyle = 'rgba(15, 23, 42, 0.80)'
  c.fillRect(-5000, -5000, 10000, 10000)
  const light = c.createRadialGradient(360, 420, 12, 360, 420, 620)
  light.addColorStop(0, 'rgba(56, 189, 248, 0.24)')
  light.addColorStop(0.55, 'rgba(30, 58, 138, 0.14)')
  light.addColorStop(1, 'rgba(15, 23, 42, 0)')
  c.fillStyle = light
  c.fillRect(-330, -230, 1380, 1360)
  c.save()
  c.translate(360, 445)
  c.rotate(t * 0.03)
  for (let i = 0; i < 16; i++) {
    polygon(c, [0, 0, -24, -610, 28, -610], 'rgba(255, 255, 255, 0.035)')
    c.rotate(PI / 8)
  }
  c.restore()
  // Header pill + crisp sculpted title
  rect(c, 222, 84, 276, 52, 26, 'rgba(255, 255, 255, 0.14)', 'rgba(255, 255, 255, 0.36)', 2)
  text(c, number(copy.wave, wave), 360, 110, 28, '#fef08a', ink, 2, 244)
  viralText(c, copy.title, 360, 194, 78, white, '#ffd43b', 560, '#0f172a', 7)
  text(c, copy.free, 360, 268, 30, '#e2e8f0', ink, 2.5, 580)
  for (const sign of [-1, 1]) {
    star(c, 360 + sign * 268, 184, 18, '#fde047', 4, t * 0.5)
    star(c, 360 + sign * 292, 218, 9, white, 4)
  }
  // 3 Tactile Porcelain-White Vinyl Upgrade Cards
  deck.cards.forEach(({ id, school, level, effect }, i) => {
    const fresh = deck.preview(school).length
    const main = schoolMain[school],
      soft = schoolSoft[school],
      deep = schoolDeep[school]
    const borderCol = fresh ? gold : main
    u.pose('draft:' + i, 134 + i * 226, 538, 210, 434, () => {
      // Soft drop shadow + creamy porcelain card body
      rect(c, -104, -206, 208, 428, 30, 'rgba(15, 28, 54, 0.34)')
      const surface = c.createLinearGradient(0, -214, 0, 214)
      surface.addColorStop(0, '#ffffff')
      surface.addColorStop(1, '#f3f7fc')
      rect(c, -104, -214, 208, 428, 30, surface, borderCol, fresh ? 5 : 3.5)
      // Vibrant color-coded header band
      rect(c, -94, -202, 188, 44, 20, main)
      const tag = fresh ? number(copy.more, fresh) : level > 1 ? copy.picked + (level - 1) : 'Lv.1'
      text(c, copy.schools[school] + ' · ' + tag, 0, -180, 24, white, deep, 2, 174)
      // Center crisp vinyl emblem
      emblem(c, school, id, t)
      // Crisp readable dark-slate card title + soft tinted benefit block
      text(c, copy.names[id], 0, 6, 35, dark, undefined, 0, 184)
      const gains = effects(effect)
      rect(c, -90, 32, 180, 86, 18, soft, rim, 1.8)
      if (gains.length === 1) {
        text(c, gains[0], 0, 75, 29, deep, undefined, 0, 166)
      } else {
        gains.forEach((s, j) => text(c, s, 0, 56 + j * 36, 25, j === 0 ? deep : dark, undefined, 0, 166))
      }
      // Chunky tactile mini gold CTA
      gloss(c, -84, 134, 168, 58, 'gold')
      text(c, copy.choose, 0, 162, 31, white, '#8c3f00', 3, 140)
      if (fresh) crown(c, 74, -124, 17)
    })
  })
  // Compact modern synergy strip
  const active = deck.links.length
  text(c, copy.pair + ' ' + active + '/' + pairs.length, 118, 798, 26, '#fde047', ink, 2, 180)
  text(c, active === pairs.length ? copy.full : copy.pairHint, 444, 798, 25, '#cbd5e1', ink, 2, 438)
  pairs.forEach(({ a, b, effect }, i) => {
    const x = 134 + (i % 3) * 226,
      y = 856 + Math.floor(i / 3) * 70,
      live = deck.links.includes(i)
    rect(
      c,
      x - 103,
      y - 29,
      206,
      58,
      16,
      live ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255, 255, 255, 0.10)',
      live ? '#34d399' : 'rgba(255, 255, 255, 0.22)',
      2,
    )
    for (const [j, s] of [a, b].entries()) {
      const dx = x - 79 + j * 25
      disc(c, dx, y - 10, 11, schoolMain[s], '#ffffff', 1.8)
      text(c, copy.schools[s][0], dx, y - 10, 16, white)
    }
    text(c, copy.links[i], x + 22, y - 11, 22, live ? '#a7f3d0' : white, undefined, 0, 142)
    text(c, effects(effect)[0], x, y + 13, 21, live ? '#fef08a' : '#cbd5e1', undefined, 0, 188)
  })
  // Bottom video + cash-out row (non-overlapping, invariant bank y = 1160)
  const ads = g.mayUseAd && deck.cards.length > 0
  if (ads) {
    const video = (id: string, label: string, x: number, w: number, tone: 'gold' | 'blue') => {
      u.pose('draft:' + id, x, 1037, w, 92, () => {
        gloss(c, -w / 2, -46, w, 92, tone)
        disc(c, -w / 2 + 39, 0, 25, tone === 'gold' ? '#964700' : '#08488a', '#ffffff', 2)
        icon(c, 'video', -w / 2 + 39, 0, 48)
        text(c, label, 28, -1, 32, white, tone === 'gold' ? '#8c3f00' : '#08488a', 3.4, w - 88)
      })
    }
    video('all', copy.all, 193, 330, 'gold')
    video('reroll', copy.reroll, 536, 304, 'blue')
  } else if (active) {
    rect(c, 60, 1009, 600, 56, 28, 'rgba(16, 185, 129, 0.22)', '#34d399', 2)
    text(
      c,
      copy.done + '  ' + deck.links.map((i) => copy.links[i]).join(' · '),
      360,
      1037,
      27,
      '#a7f3d0',
      ink,
      2,
      580,
    )
  }
  // The cash-out target never moves if ad inventory changes between frames.
  u.button('draft:bank', copy.bank, 360, 1160, 319, 78, 'purple')
  c.restore()
}
