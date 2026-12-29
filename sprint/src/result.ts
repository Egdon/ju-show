import { dict, fmt, number, ui } from './core/copy'
import { landmarks } from './core/save'
import { crown, fish, gloss, icon, type Interface } from './controls'
import type { Game } from './game'
import { capacity, cost, income, unlockAt } from './meta/cat-city'
import { disc, font, image, images, ink, line, rect, star, text, viralText, type Ctx } from './paint'
import {
  PI,
  animTime,
  bar,
  cast,
  clamp,
  cover,
  dark,
  fade,
  gold,
  labelCapsule,
  mist,
  modal,
  muted,
  ribbon,
  rim,
  white,
} from './primitives'
import { stampMotion } from './world/verdict'

export const resultButtons = { left: 196, right: 524, y: 995, w: 292, h: 99 }

// Button dimensions and tap zones are invariant across all entrance effects.
const fittedCache = new Map<string, number>()
function fitted(c: Ctx, label: string, base: number, width: number) {
  const face = font(base)
  const key = `${face}|${width}|${label}`
  const cached = fittedCache.get(key)
  if (cached !== undefined) return cached
  c.save()
  c.font = face
  const real = c.measureText(label).width
  c.restore()
  const out = Math.min(base, Math.floor((base * width) / Math.max(1, real)))
  if (fittedCache.size >= 128) fittedCache.clear()
  fittedCache.set(key, out)
  return out
}

function videoAmount(
  u: Interface,
  id: 'triple' | 'collect:triple',
  total: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const { c, g } = u
  const label = number(dict.victory.tripleAmount, total)
  u.pose(id, x, y, w, h, () => {
    gloss(c, -w / 2, -h / 2, w, h, 'gold')
    disc(c, -w / 2 + 41, 0, 24, '#964700', '#fff7cc', 2)
    icon(c, 'video', -w / 2 + 41, 0, 56)
    const size = fitted(c, label, 37, w - 82)
    text(c, label, 24, -1, size, white, '#8c3f00', 3, w - 78)
  })
  if (g.simulated) text(c, ui.simulate, x, y + h / 2 + 34, 22, '#e2e8f0', ink, 2.5, w - 8)
}

function continueButton(u: Interface) {
  const { c, g } = u
  const { left, y, w, h } = resultButtons
  if (g.revived) {
    u.button('home', ui.home, left, y, w, h, 'emerald', 'home')
    return
  }
  if (!g.mayUseAd) {
    u.button('revive', ui.noVideo, left, y, w, h, 'emerald')
    return
  }
  const [watch, benefit] = dict.nearMissFail.reviveBenefits[g.level.mode].split('·')
  u.pose('revive', left, y, w, h, () => {
    gloss(c, -w / 2, -h / 2, w, h, 'emerald')
    disc(c, -101, 0, 29, '#065e33', '#bbf7d0', 2)
    icon(c, 'video', -101, 0, 68)
    text(c, watch, 24, -20, 26, '#fef08a', '#065e33', 2.8, 182)
    text(c, benefit, 26, 15, fitted(c, benefit, 34, 212), white, '#065e33', 2.8, 212)
  })
  if (g.simulated) text(c, ui.simulate, left, y + h / 2 + 34, 22, '#e2e8f0', ink, 2.5, w - 8)
}

// The baked posters are captures of the WebGL verdict. This is for the
// first frame on a device where neither the renderer nor a poster is ready.
function flatVerdict(c: Ctx, g: Game, won: boolean) {
  const wash = c.createRadialGradient(360, 514, 154, 360, 514, 464)
  wash.addColorStop(0, 'rgba(15, 23, 42, 0)')
  wash.addColorStop(0.5, won ? 'rgba(15, 23, 42, 0.56)' : 'rgba(68, 18, 36, 0.64)')
  wash.addColorStop(1, won ? 'rgba(15, 23, 42, 0.78)' : 'rgba(15, 23, 42, 0.88)')
  cover(c, wash)
  if (won) {
    c.save()
    c.translate(360, 496)
    c.rotate(animTime(g) * 0.04)
    const beam = c.createRadialGradient(0, 0, 225, 0, 0, 685)
    beam.addColorStop(0, 'rgba(255, 215, 76, 0)')
    beam.addColorStop(0.26, 'rgba(255, 190, 40, 0.45)')
    beam.addColorStop(1, 'rgba(255, 160, 20, 0)')
    c.fillStyle = beam
    for (let i = 0; i < 16; i++) {
      c.rotate(PI / 8)
      c.beginPath()
      c.moveTo(227, -14)
      c.lineTo(698, -60)
      c.lineTo(698, 51)
      c.lineTo(227, 13)
      c.fill()
    }
    c.restore()
    return
  }
  const p = stampMotion(g.age, g.options.reduce)
  c.save()
  c.translate(p.x, p.y)
  c.scale(p.scale, p.scale)
  c.rotate(-p.turn)
  for (const [w, col, dy] of [
    [74, '#471525', 10],
    [66, '#fde68a', 0],
    [54, '#ff4760', 0],
    [34, '#ff6b7d', -4],
  ] as const) {
    rect(c, -w / 2, -109 + dy, w, 218, 12, col)
    rect(c, -109, -w / 2 + dy, 218, w, 12, col)
  }
  c.restore()
}

function acquired(u: Interface) {
  const { g, c } = u
  if (!g.award.fish) {
    viralText(c, g.noPayout, 360, 792, 50)
    return
  }
  const ranked = g.award.crowns > 0
  const count = g.award.fish + (g.triple ? g.award.extra : 0)
  const w = ranked ? 536 : 352
  rect(c, 360 - w / 2, 748, w, 92, 46, 'rgba(15, 28, 54, 0.30)')
  labelCapsule(c, 360, 788, w, 92, 'rgba(255, 255, 255, 0.96)', '#fbbf24', 3.5)
  fish(c, ranked ? 156 : 252, 789, 34)
  viralText(c, '+' + count, ranked ? 286 : 404, 787, 54, '#ff9f0a', '#d96b00', ranked ? 178 : 202, '#ffffff', 2)
  if (ranked) {
    line(c, 393, 764, 393, 812, '#cbd5e1', 3)
    crown(c, 451, 785, 32)
    viralText(c, '+' + g.award.crowns, 537, 787, 48, '#ff9f0a', '#d96b00', 100, '#ffffff', 2)
  }
}

function win(u: Interface) {
  const { g, c } = u
  const { left, right, y, w, h } = resultButtons
  const elapsed = g.options.reduce ? 3 : g.age
  const words = dict.victory
  const regular = g.level.channel !== 'daily'
  cast(c, animTime(g), 360, 462, 325, 1)
  for (let i = 0; i < 3; i++) {
    const x = [195, 525, 360][i],
      cy = i === 2 ? 103 : 141
    const p = clamp((elapsed - 0.068 - 0.129 * i) / 0.205)
    const size = i === 2 ? 158 : 116,
      angle = [-0.22, 0.22, 0][i]
    const scale = 1 + (1 - p) * (0.76 + 0.32 * Math.sin(2 * PI * p))
    image(c, 'ui_star_slot_empty', x, cy, size, undefined, angle)
    if (!images.ui_star_slot_empty) star(c, x, cy, size * 0.45, 'rgba(15, 28, 54, 0.45)', 5, angle)
    if (p > 0) {
      image(c, 'ui_star_gold_filled', x, cy, size * scale, undefined, angle + (1 - p) * 0.48, p)
      if (!images.ui_star_gold_filled) star(c, x, cy, size * 0.45 * scale, gold, 5, angle)
    }
  }
  c.save()
  const zoom = g.options.reduce ? 1 : Math.max(0.24, Math.min(1.1, g.stamp.x))
  c.translate(360, 240)
  c.scale(zoom, zoom)
  ribbon(c, words.stamps[g.save.wins % words.stamps.length], 0, 0, 480, 94)
  c.restore()
  acquired(u)
  const phrase = words.taunts[(g.level.seed + g.save.wins) % words.taunts.length]
  text(c, phrase, 360, 868, 31, '#fef9c3', ink, 3, 612)
  const paid = g.award.fish > 0 && g.award.extra > 0
  u.button('next', regular ? words.nextBtn : ui.home, left, y, w, h, 'blue')
  if (!g.triple && paid && g.mayUseAd) {
    labelCapsule(c, right, y - 76, 214, 40, '#ff4d66', '#ffe4e8', 2)
    text(c, number(words.bonusAmount, g.award.extra), right, y - 77, 26, white, '#8f1328', 2, 196)
    videoAmount(u, 'triple', g.award.fish + g.award.extra, right, y, w, h)
  } else {
    u.button('retry', ui.retry, right, y, w, h, 'emerald', 'restart')
    if (paid && g.triple) text(c, ui.rewarded, 360, 916, 26, '#6ee7b7', ink, 2.5, 255)
  }
  if (g.level.mode === 'gate') {
    const multiplier = (g.mode as { mult?: number } | undefined)?.mult
    if (multiplier && multiplier >= 2) viralText(c, '×' + multiplier, 589, 639, 60, '#ffffff', '#ffcf24', 150)
  }
  const tag = dict.modes[g.level.mode].name + ' · ' + number(ui.level, g.level.stage)
  const streak = number(ui.daySum, g.save.streak)
  text(
    c,
    tag + '     ' + streak + '     ' + ui.score + ' ' + Math.floor(g.mode?.score ?? 0),
    360,
    1221,
    25,
    '#cbd5e1',
    ink,
    2.5,
    635,
  )
}

function canUpgrade(g: Game) {
  return landmarks.some((_name, i) => {
    const price = cost(g.save, i)
    return price > 0 && price <= g.save.fishCoins && g.save.campaignClearedMax >= unlockAt[i]
  })
}

function loss(u: Interface) {
  const { g, c } = u
  const { right, y, w, h } = resultButtons
  const words = dict.nearMissFail
  const meta = g.mode?.nearMissMeta?.()
  const pct = Math.round(
    Math.max(0, Math.min(100, meta?.pct ?? Math.floor(100 * clamp(g.mode?.progress ?? 0)))),
  )
  const near = pct >= 65
  const summary = fmt(meta?.template ?? (meta ? words.progressTemplates[g.level.mode] : words.progressOnly), {
    left: meta?.left ?? 0,
    pct,
  })
  const elapsed = g.options.reduce ? 2 : g.age
  const stamp = stampMotion(g.age, g.options.reduce)
  if (near && elapsed > 0.13 && elapsed < 0.51) {
    const t = (elapsed - 0.13) / 0.38
    c.save()
    c.globalAlpha = 1 - t
    for (let j = 0; j < 14; j++) {
      const a = j * 2.3999,
        r = 109 + 51 * t
      star(
        c,
        stamp.x + r * Math.cos(a),
        stamp.y + r * Math.sin(a),
        13 * (1 - t),
        j % 2 ? '#ffffff' : '#ff6b7d',
        4,
        a + t,
      )
    }
    c.restore()
  }
  if (near) {
    labelCapsule(c, 450, 64, 224, 48, '#ffb800', '#fff8d6', 2.4)
    text(c, words.badgePrefix, 450, 63, 30, white, '#8c3f00', 2.4, 200)
    c.save()
    const scale = 1 + 0.14 * (stamp.scale - 1)
    c.translate(451, 145)
    c.rotate(-0.04)
    c.scale(scale, scale)
    viralText(c, words.stamp, 0, 0, 88, '#ffffff', '#ff6b7d', 372, '#1e293b', 7)
    c.restore()
  } else {
    viralText(c, ui.reclaim, 451, 126, 62, '#ffffff', '#cbd5e1', 340, '#1e293b', 5)
  }
  if (meta?.reason) {
    labelCapsule(
      c,
      443,
      near ? 230 : 206,
      344,
      52,
      'rgba(15, 28, 54, 0.84)',
      near ? '#ff6b7d' : 'rgba(148, 163, 184, 0.72)',
      2.4,
    )
    text(c, meta.reason, 443, near ? 229 : 205, 32, near ? '#ffe4e8' : '#f1f5f9', ink, 2, 310)
  }
  bar(c, 298, 772, 473, 30, pct / 100, near ? '#ff5268' : '#f59e0b')
  viralText(c, pct + '%', 606, 770, 44, '#ffffff', '#ffcf24', 115)
  text(c, summary, 360, 829, fitted(c, summary, 34, 635), white, ink, 3, 636)
  const pick = g.level.seed + g.save.wins
  const taunt = words.taunts[near ? pick % words.taunts.length : [2, 3, 7][pick % 3]]
  text(c, taunt, 360, 885, 29, '#cbd5e1', ink, 2.5, 620)
  continueButton(u)
  u.button('retry', words.retryBtn, right, y, w, h, 'blue', 'restart')
  if (canUpgrade(g)) {
    u.pose('city', 360, 1224, 367, 64, () => {
      labelCapsule(c, 0, 0, 362, 52, 'rgba(255, 255, 255, 0.14)', 'rgba(255, 255, 255, 0.34)', 2)
      icon(c, 'city', -144, 0, 42)
      text(c, words.cityShortcut, 14, -1, 25, '#fde047', ink, 2, 268)
      line(c, 142, -7, 150, 0, '#fde047', 3.5)
      line(c, 142, 7, 150, 0, '#fde047', 3.5)
    })
  }
}

export function outcome(u: Interface, hasBoard = false) {
  const { c, g } = u
  const won = g.page === 'won'
  if (!hasBoard && !images['poster_' + g.page]) flatVerdict(c, g, won)
  fade(c, 718, 845, 'rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.84)')
  fade(c, 844, 1080, 'rgba(15, 23, 42, 0.84)', 'rgba(15, 23, 42, 0.94)')
  coverBottom(c)
  if (won) win(u)
  else loss(u)
  const home = won ? g.level.channel !== 'daily' : !g.revived
  if (home) u.plain('home', ui.home, 184, 1148, 214, 73, 29)
  const label = g.simulated
    ? ui.copyChallenge
    : won
      ? dict.victory.shareFlexBtn
      : dict.nearMissFail.shareChallengeBtn
  u.plain('share', label, home ? 519 : 360, 1148, 277, 73, 29)
}

function coverBottom(c: Ctx) {
  c.fillStyle = 'rgba(15, 23, 42, 0.94)'
  c.fillRect(-4500, 1079, 9700, 3900)
}

export function offlinePage(u: Interface) {
  const { g, c } = u
  const tribute = dict.lobby.offlineTribute
  const n = g.offlineQuote
  const hourly = income(g.save),
    hours = +capacity(g.save).toFixed(1)
  modal(u, n > 0 ? tribute.title : ui.offline, 306, 970)
  const t = animTime(g)
  disc(c, 360, 474, 102, '#fffbeb', '#fde68a', 3)
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5 + t * 0.08
    star(
      c,
      360 + 132 * Math.cos(a),
      474 + 86 * Math.sin(a),
      6 + 2.5 * Math.cos(t * 2 + i),
      i % 2 ? gold : '#38bdf8',
      4,
      a,
    )
  }
  fish(c, 360, 474, 72)
  const amountLine = fmt(tribute.amount, { coins: n })
  text(c, amountLine, 360, 616, fitted(c, amountLine, 42, 541), '#d97706', undefined, 0, 545)
  const cap = hourly > 0 && n >= Math.floor(hours * hourly)
  const note = cap
    ? fmt(tribute.capNote, { hours })
    : number(ui.hourCoin, hourly) + '  ·  ' + number(ui.offlineLimit, hours)
  rect(c, 112, 660, 496, 52, 26, mist, rim, 2)
  text(c, note, 360, 686, 26, muted, undefined, 0, 476)
  const next = g.page === 'city' ? 'back' : 'city'
  const title = g.page === 'city' ? ui.gotIt : ui.townGrow
  if (n > 0) {
    u.button('collect:base', number(tribute.claimBaseAmount, n), 214, 832, 268, 93, 'blue')
    if (g.mayUseAd) {
      labelCapsule(c, 504, 757, 108, 38, '#ff4d66', '#ffe4e8', 2)
      text(c, '×3', 504, 756, 26, white, '#8f1328', 2)
      videoAmount(u, 'collect:triple', n * 3, 504, 832, 268, 93)
    } else u.button(next, title, 504, 832, 268, 93, 'gold')
  } else u.button(next, title, 360, 833, 369, 93, 'gold')
}
