import { seasonFor } from './core/config'
import { dict, number, ui } from './core/copy'
import { landmarks } from './core/save'
import { benefitValues, cost, income, owe, unlockAt } from './meta/cat-city'
import { canWear, nextGift } from './meta/signin-skins'
import { crown, fish, gloss, icon, type Interface, paw, polygon } from './controls'
import { disc, image, images, ink, line, path, rect, star, text, viralText, type Ctx } from './paint'
import { citySpots, signs } from './world/landmarks'
import { animTime, dark, gold, labelCapsule, meter, mist, muted, porcelainFrame, ribbon, rim, white } from './primitives'

const teal = '#0284c7',
  emerald = '#059669'
const outfits = [0, 2, 3, 5, 7]
const calendar = dict.lobby.signIn7Days
const wardrobe = calendar.preview

function frame(c: Ctx, top: number, bottom: number) {
  porcelainFrame(c, 24, top, 672, bottom - top, 36)
}

function check(c: Ctx, x: number, y: number, r: number) {
  disc(c, x, y, r, '#10b981', '#ffffff', 2.2)
  line(c, x - r * 0.48, y, x - r * 0.08, y + r * 0.38, white, r * 0.24)
  line(c, x - r * 0.08, y + r * 0.38, x + r * 0.48, y - r * 0.38, white, r * 0.24)
}

// Separate the stat name from the signed quantity, retaining the unit
// before or after the placeholder. Values come from the simulation itself.
function stat(template: string, value: number) {
  const before = template.slice(0, template.indexOf('{n}'))
  const title = before.replace(/[+×−]\s*$/, '').trim()
  return { title, value: number(template.slice(title.length).trim(), value) }
}

function upgradePanel(u: Interface) {
  const { g, c } = u,
    s = g.save,
    i = g.selected,
    id = landmarks[i]
  const city = dict.catCity,
    b = city.landmarks[id],
    labels = city.compare
  const price = cost(s, i),
    lv = s.city.levels[id],
    locked = s.campaignClearedMax < unlockAt[i]
  const full = lv === 10,
    short = price > s.fishCoins
  const now = benefitValues(s, id),
    next = benefitValues(s, id, Math.min(lv + 1, 10))
  const currentX = full ? 491 : 362
  const leftX = 68
  const t = animTime(g)
  frame(c, 839, 1230)
  text(c, b.name, leftX, 881, 34, dark, undefined, 0, 186, 'left')
  labelCapsule(c, 296, 881, 94, 40, '#e0f2fe', '#7dd3fc', 2)
  text(c, 'Lv.' + lv, 296, 880, 26, teal)
  for (let j = 0; j < 10; j++) {
    const on = j < lv,
      step = j === lv && !locked
    const x = 390 + j * 27
    rect(
      c,
      x,
      867,
      22,
      28,
      6,
      on ? '#ffb800' : step ? '#38bdf8' : '#e2ebf6',
      on ? '#e07b00' : step ? '#0284c7' : '#cbd5e1',
      2,
    )
    if (on || step) line(c, x + 5, 873, x + 17, 873, 'rgba(255,255,255,0.75)', 2.5)
    if (step && !g.options.reduce) star(c, x + 11, 865, 5 + 2 * Math.sin(t * 5), '#ffffff', 4)
  }
  text(c, b.shortDesc, leftX, 932, 23, muted, undefined, 0, 256, 'left')
  text(c, labels.current, currentX, 932, 23, muted)
  if (!full) text(c, labels.next, 567, 932, 23, emerald)
  for (let row = 0; row < 2; row++) {
    const y = 980 + row * 56
    const current = stat(b.benefits[row], now[row])
    const future = stat(b.benefits[row], next[row])
    const changed = now[row] !== next[row]
    rect(c, 52, y - 24, 616, 48, 16, row ? '#f1f5fa' : mist, rim, 1.5)
    text(c, current.title, leftX, y, 27, '#334155', undefined, 0, 210, 'left')
    text(c, current.value, currentX, y, 31, full ? emerald : dark, undefined, 0, 136)
    if (full) continue
    if (changed) {
      const lift = g.options.reduce ? 0 : Math.sin(t * 4) * 3
      c.save()
      c.translate(463 + lift, y)
      polygon(c, [-22, -5, 0, -5, 0, -14, 22, 0, 0, 14, 0, 5, -22, 5], '#10b981', '#047857', 2.5)
      c.restore()
    } else text(c, '=', 463, y, 29, '#94a3b8')
    text(c, future.value, 567, y, changed ? 34 : 30, changed ? emerald : '#94a3b8', undefined, 0, 154)
  }
  const accrued = owe(s, g.port.clock())
  u.pose('offline', 186, 1128, 248, 94, () => {
    gloss(c, -124, -47, 248, 94, 'blue')
    fish(c, -80, 0, 26)
    text(c, accrued > 0 ? labels.collect : ui.income, 32, -15, 29, white, '#08488a', 2.8, 159)
    text(c, '+' + accrued, 32, 18, 30, '#fef08a', '#08488a', 2.6, 149)
  })
  const x = 500
  if (locked || full) {
    gloss(c, x - 162, 1081, 324, 94, 'purple')
    if (locked) icon(c, 'lock', x - 114, 1128, 44)
    text(
      c,
      locked ? number(labels.unlocks, unlockAt[i]) : city.maxBadge,
      x + (locked ? 20 : 0),
      1128,
      32,
      white,
      '#2c3a52',
      2.6,
      locked ? 220 : 288,
    )
  } else {
    u.pose('build', x, 1128, 324, 94, () => {
      gloss(c, -162, -47, 324, 94, short ? 'purple' : 'gold', !short)
      text(c, city.upgradeBtn, 1, -18, 34, white, short ? '#2c3a52' : '#8c3f00', 3.2, 283)
      fish(c, -46, 22, 15)
      text(c, price, 18, 22, 27, '#fffef0', short ? '#2c3a52' : '#8c3f00', 2.4, 96)
    })
    if (short) text(c, number(labels.need, price - s.fishCoins), x, 1202, 24, '#e11d48', undefined, 0, 311)
  }
  text(c, number(labels.earnings, income(s)), 186, 1202, 24, teal, undefined, 0, 255)
}

export function city(u: Interface, webgl: boolean) {
  const { g, c } = u,
    s = g.save
  meter(u)
  u.round('home', 'back', 66, 155, 'ghost', 34)
  ribbon(c, dict.catCity.title, 369, 150, 351, 76)
  signs(c, g)
  for (const [j, id] of landmarks.entries()) {
    const { x, y } = citySpots[j]
    const selected = g.selected === j,
      locked = s.campaignClearedMax < unlockAt[j]
    u.spot('select:' + j, x, y - 26, 197, 252)
    if (!webgl) {
      const badgeFill = ['#ff5268', '#10b981', '#0ea5e9', '#ff7a29', '#ffb800', '#6366f1'][j]
      disc(c, x, y - 61, 61, badgeFill, selected ? '#fff9d6' : '#ffffff', selected ? 5 : 3.5)
      icon(c, ['coin', 'paw', 'cup', 'gear', 'home', 'city'][j], x, y - 61, 88)
    }
    if (locked) icon(c, 'lock', x, y - 81, 52)
    if (selected) image(c, 'vfx_light_radial_soft', x, y - 53, 208, 198, 0, 0.24)
    labelCapsule(
      c,
      x,
      y + 38,
      192,
      48,
      selected ? '#ffb800' : 'rgba(255, 255, 255, 0.94)',
      selected ? '#fff9d6' : rim,
      2.5,
    )
    text(
      c,
      dict.catCity.landmarks[id].name,
      x,
      y + 38,
      26,
      selected ? white : dark,
      selected ? '#8c3f00' : undefined,
      selected ? 2.4 : 0,
      176,
    )
    text(
      c,
      locked ? number(ui.levelNeed, unlockAt[j]) : 'Lv.' + s.city.levels[id],
      x,
      y + 84,
      25,
      selected ? '#fef08a' : white,
      ink,
      3,
      178,
    )
  }
  upgradePanel(u)
}

// Tiny wardrobe illustrations stay identical on web and the two native
// hosts. They are separate controls from today's reward and its claim.
function insignia(c: Ctx, id: number, x: number, y: number, scale = 1) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  if (id === 2) {
    line(c, -36, -9, 36, -9, '#ffb800', 6.5)
    for (const side of [-1, 1]) {
      rect(c, side * 17 - 15, -11, 30, 25, 9, '#1e293b', '#ffb800', 2.8)
      line(c, side * 17 - 4, 3, side * 17 + 4, -5, '#7dd3fc', 2.8)
    }
  } else if (id === 3) {
    for (let j = -1; j < 2; j++) {
      const p = j * 17
      line(c, p - 17, 16, p + 10, -13, '#f59e0b', 6.5)
      line(c, p - 17, 16, p + 10, -13, '#fef9c3', 2.8)
      star(c, p + 10, -13, 10, gold, 4)
    }
  } else if (id === 5) {
    polygon(c, [-16, -23, 14, -23, 33, 21, 8, 15, 0, 22, -26, 18, -36, 24], '#ff4760', '#8f1328', 4.5)
    polygon(c, [0, -21, 8, 13, 28, 21, 9, -21], '#ff7a59')
    line(c, -14, -19, 13, -19, '#ffd645', 6.5)
    star(c, 1, -13, 9, gold)
  } else if (id === 7) crown(c, 0, 3, 32)
  else paw(c, 0, 0, 25, '#fb923c')
  c.restore()
}

const pearl = '#fff9d6'
function portrait(u: Interface, webgl: boolean, skin: number, weekly: boolean) {
  const { g, c } = u,
    t = animTime(g)
  // Keep the actual 324x310 rig window (198,136)-(522,446) completely exposed.
  c.fillStyle = 'rgba(15, 23, 42, 0.88)'
  c.fillRect(-2400, -2400, 5600, 2484)
  c.fillRect(-2400, 478, 5600, 3400)
  for (const d of [-1, 1]) {
    c.save()
    c.translate(360, 0)
    c.scale(d, 1)
    const grad = c.createLinearGradient(166, 0, 302, 0)
    grad.addColorStop(0, 'rgba(15, 23, 42, 0)')
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.86)')
    c.fillStyle = grad
    c.fillRect(166, 84, 2400, 394)
    c.restore()
  }
  if (!webgl) {
    const pic = images.poster_home
    if (pic?.width) {
      const cols = pic.width > pic.height ? 4 : 1
      const width = pic.width / cols,
        index = seasonFor(g.homeScene).index % cols
      c.save()
      path(c, 176, 117, 368, 339, 44)
      c.clip()
      c.drawImage(pic, width * index, pic.height * 0.168, width, pic.height * 0.52, 176, 117, 368, 339)
      if (skin === 2) insignia(c, 2, 369, 264, 1.64)
      if (skin === 7) star(c, 388, 178, 22, pearl, 4, t)
      if (skin === 3 || skin === 5) insignia(c, skin, 485, 388, 1.2)
      c.restore()
    } else {
      disc(c, 360, 285, 145, '#1e293b', '#38bdf8', 3.5)
      insignia(c, skin, 360, 290, 2.2)
    }
  }
  for (const d of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      star(
        c,
        360 + d * (187 + 19 * j),
        186 + 113 * j,
        6 + 2.5 * Math.sin(t * 3 + j + d),
        j === 1 ? '#38bdf8' : '#fde047',
        4,
        t * 0.5,
      )
  }
  ribbon(c, weekly ? calendar.weeklyTitle : calendar.title, 360, 72, 424, 72)
  u.round('back', 'x', 646, 71, 'red', 32)
  labelCapsule(c, 89, 72, 103, 42, 'rgba(15, 28, 54, 0.80)', '#fde047', 2)
}

function outfitControls(u: Interface, selected: number, now: number) {
  const { g, c } = u,
    s = g.save
  const can = canWear(s, selected, now)
  const active = selected === g.skin
  const trial = selected === 2 && can && !s.skins.unlocked.includes(2)
  let state = can ? wardrobe.owned : number(wardrobe.locked, selected)
  if (trial) {
    const minutes = Math.max(1, Math.ceil((s.skins.trialUntil - now) / 60000))
    const duration =
      String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
    state = number(wardrobe.trial, duration)
  }
  text(c, wardrobe.names[outfits.indexOf(selected)], 152, 504, 32, dark, undefined, 0, 202)
  text(c, state, 356, 503, 25, trial || can ? emerald : muted, undefined, 0, 192)
  if (can && (!active || selected !== 0)) {
    const target = active ? 0 : selected
    u.button(
      'wear:' + target,
      target ? wardrobe.wear : wardrobe.reset,
      560,
      503,
      180,
      56,
      active ? 'purple' : 'emerald',
    )
  } else {
    labelCapsule(c, 560, 503, 164, 48, can ? '#ecfdf5' : mist, can ? '#34d399' : rim, 2)
    text(c, can ? wardrobe.equipped : wardrobe.previewing, 560, 503, 26, can ? emerald : muted, undefined, 0, 149)
  }
  for (const [j, id] of outfits.entries()) {
    const picked = id === selected,
      known = canWear(s, id, now)
    u.pose('preview:' + id, 116 + j * 122, 591, 109, 85, () => {
      rect(c, -53, -36, 106, 76, 20, 'rgba(15, 28, 54, 0.12)')
      rect(
        c,
        -53,
        -40,
        106,
        75,
        20,
        picked ? '#fffbeb' : mist,
        picked ? gold : rim,
        picked ? 4 : 2,
      )
      if (picked) image(c, 'vfx_light_radial_soft', 0, -3, 98, 72, 0, 0.22)
      insignia(c, id, 0, -2)
      if (id === g.skin) check(c, 39, 22, 13)
      else if (!known) icon(c, 'lock', 38, 19, 30)
      if (picked) star(c, -39, -32, 9, gold, 4)
    })
  }
}

function giftImage(c: Ctx, day: number, weekly: boolean, x: number, y: number) {
  if (weekly || day === 1 || day === 4) fish(c, x, y, 22)
  else if (day === 6) icon(c, 'gift', x, y, 52)
  else insignia(c, day, x, y, 0.78)
}

export function signinPage(u: Interface, webgl = false) {
  const { g, c } = u,
    s = g.save,
    now = g.port.clock(),
    gift = nextGift(s, now)
  const count = s.signIn.dayCount
  // Leave the seventh checkmark visible until the next reset. A missing
  // day cannot silently advance the active weekly slot.
  const shown = gift.claimable ? gift.count : Math.max(1, count)
  const weekly = shown > 7
  const week = 1 + Math.floor((shown - 1) / 7)
  const slot = ((shown - 1) % 7) + 1
  const claimed = slot - Number(gift.claimable)
  const rows = weekly ? calendar.weeklyDays : calendar.days
  const preview = g.previewSkin ?? g.skin
  g.hotspots.length = 0
  portrait(u, webgl, preview, weekly)
  text(c, number(wardrobe.week, week), 89, 72, 23, pearl, ink, 2, 89)
  labelCapsule(c, 99, 363, 131, 44, 'rgba(15, 28, 54, 0.80)', '#fde047', 2)
  text(c, wardrobe.wardrobe, 99, 362, 26, white, ink, 2, 119)
  insignia(c, preview, 99, 296, 1.2)
  labelCapsule(c, 620, 363, 128, 44, 'rgba(15, 28, 54, 0.80)', gift.claimable ? '#fde047' : '#34d399', 2)
  text(
    c,
    gift.claimable ? wardrobe.today : calendar.claimedTag,
    620,
    362,
    24,
    gift.claimable ? '#fef08a' : '#6ee7b7',
    ink,
    2,
    115,
  )
  giftImage(c, slot, weekly, 620, 297)
  frame(c, 451, 1215)
  outfitControls(u, preview, now)
  for (const row of rows) {
    const j = row.day - 1,
      wide = row.day === 7,
      done = row.day <= claimed,
      ready = gift.claimable && row.day === slot
    const w = wide ? 608 : 194,
      h = wide ? 109 : 128
    const x = wide ? 360 : 153 + (j % 3) * 207
    const y = wide ? 991 : 714 + Math.floor(j / 3) * 139
    c.save()
    c.translate(x, y)
    rect(c, -w / 2, -h / 2 + 4, w, h, 20, 'rgba(15, 28, 54, 0.08)')
    rect(
      c,
      -w / 2,
      -h / 2,
      w,
      h,
      20,
      ready ? '#fffbeb' : done ? '#ecfdf5' : wide ? '#fff7ed' : '#f1f5fa',
      ready ? gold : done ? '#34d399' : wide ? '#fb923c' : rim,
      ready ? 3.5 : 2,
    )
    const labelX = wide ? -236 : -47
    text(
      c,
      number(ui.day, row.day),
      labelX,
      wide ? -16 : -38,
      23,
      done ? emerald : ready || wide ? '#d97706' : muted,
      undefined,
      0,
      89,
    )
    if (done) check(c, wide ? 251 : 67, wide ? 0 : -38, wide ? 20 : 13)
    else if (ready)
      text(c, wardrobe.today, wide ? 236 : 44, wide ? 0 : -38, wide ? 26 : 21, '#ea580c', undefined, 0, wide ? 113 : 86)
    else icon(c, 'lock', wide ? 258 : 68, wide ? 0 : -38, wide ? 44 : 28)
    if (ready) {
      const t = animTime(g)
      star(c, -w * 0.5 + 8, h * 0.5 - 8, 8 + 2 * Math.cos(t * 4), gold, 4, t * 0.4)
      star(c, w * 0.5 - 8, -h * 0.5 + 8, 10 + 2 * Math.sin(t * 4), gold, 4, -t * 0.4)
    }
    if (wide) {
      giftImage(c, row.day, weekly, -236, 20)
      viralText(c, row.label, 3, 0, 34, '#ff9f0a', '#d96b00', 337, '#ffffff', 2)
    } else if (row.label.includes('+')) {
      const at = row.label.indexOf('+')
      giftImage(c, row.day, weekly, -61, 15)
      text(c, row.label.slice(0, at), 24, 2, 24, dark, undefined, 0, 132)
      text(c, row.label.slice(at), 23, 33, 22, '#d97706', undefined, 0, 142)
    } else {
      giftImage(c, row.day, weekly, 0, -3)
      text(c, row.label, 0, 37, 24, dark, undefined, 0, 177)
    }
    c.restore()
  }
  if (gift.claimable)
    u.button('gift', calendar.claimBtn, 360, 1121, 465, 98, 'gold', 'gift', !g.options.reduce)
  else {
    labelCapsule(c, 360, 1121, 461, 86, '#ecfdf5', '#34d399', 2.5)
    check(c, 208, 1120, 22)
    text(c, slot === 7 ? wardrobe.nextWeek : wardrobe.comeBack, 395, 1120, 34, emerald, undefined, 0, 326)
  }
}
