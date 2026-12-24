import type { Game } from './game'
import { lobbyLayout } from './core/toy'
import { seasonFor } from './core/config'
import { dict, fmt, number, ui } from './core/copy'
import { modes, powers, type ModeId, type Board } from './core/types'
import { powerPulse } from './core/juice'
import { dayKey } from './campaign/director'
import { capacity, cost, income, owe, unlockAt } from './meta/cat-city'
import { codes, localContributions, provinceName, provinces, rank } from './meta/province-rank'
import { landmarks } from './core/save'
import { simulationSeconds } from './core/ad-manager'
import {
  powerIcon,
  brand,
  crown,
  dyes,
  fish,
  gloss,
  icon,
  Interface,
  paw,
  polygon,
  type Accent,
} from './controls'
import {
  startHUD,
  finishHUD,
  roomFor,
  disc,
  drawNineSlice,
  image,
  images,
  ink,
  line,
  path,
  rect,
  setLabelStretch,
  star,
  text,
  viralText,
  type Ctx,
} from './paint'
import { lobby } from './world/lobby'
import { citySpots, signs } from './world/landmarks'
import type { WorldRenderer, Measure } from './world/render'
import { Spring } from './core/spring'
const { PI, cos, sin, abs, min, max, floor } = Math
const white = '#fffafa',
  gold = '#ffdf2a',
  dark = '#250b43'
const clamp = (n: number) => min(1, max(0, n))
const themes: Accent[] = ['gold', 'red', 'emerald', 'blue', 'red', 'purple']
const animTime = (g: Game) => (g.options.reduce ? 1 : g.now)
function cover(c: Ctx, fill: string | CanvasGradient) {
  c.fillStyle = fill
  c.fillRect(-4500, -4500, 9700, 10280)
}
function fade(c: Ctx, t: number, b: number, from: string, to: string) {
  const grad = c.createLinearGradient(0, t, 0, b)
  grad.addColorStop(0, from)
  grad.addColorStop(1, to)
  c.fillStyle = grad
  c.fillRect(-4500, Math.min(t, b), 9700, Math.abs(b - t) + 0.6)
}
function labelCapsule(c: Ctx, x: number, y: number, w: number, h: number, fill: string, outline: string) {
  rect(c, x - w / 2, y - h / 2, w, h, h / 2, fill, outline, 3)
}
function bar(c: Ctx, x: number, y: number, w: number, h: number, pct: number, paint = gold) {
  labelCapsule(c, x, y, w, h, '#190a3ccc', '#fff8f8')
  const f = (w - 8) * clamp(pct)
  if (f >= 1) {
    rect(c, x - w * 0.5 + 4, y - h * 0.5 + 4, f, h - 8, h * 0.4, paint)
    rect(c, x - w * 0.5 + 6, y - h * 0.5 + 5, max(1, f - 5), max(2, h * 0.24), h * 0.2, '#ffffff88')
  }
}
function poster(c: Ctx, id: ModeId, x: number, y: number, w: number, h: number, r: number) {
  const pic = images['thumb_' + id]
  c.save()
  path(c, x - w / 2, y - h / 2, w, h, r)
  c.clip()
  if (pic) {
    const k = Math.max(w / pic.width, h / pic.height)
    c.drawImage(pic, x - pic.width * k * 0.5, y - pic.height * k * 0.5, pic.width * k, pic.height * k)
  } else {
    rect(c, x - w / 2, y - h / 2, w, h, r, dyes[id])
    icon(c, ['crown', 'home', 'coin', 'tiles', 'gift', 'cup'][modes.indexOf(id)], x, y, min(w, h) * 0.85)
  }
  c.restore()
}
function cast(c: Ctx, t: number, x: number, y: number, r: number, phase = 0) {
  c.save()
  for (let i = 0; i < 22; i++) {
    const theta = i * 2.3999 + 0.28 * t + phase
    const m = r * (0.72 + 0.32 * abs(sin(17.46 * i)))
    const a = sin(t * 4.6 + i * 27.2) * 0.5 + 0.5
    star(
      c,
      x + cos(theta) * m,
      y + sin(theta) * m,
      (1 + 12 * a) * (i % 2 ? 0.67 : 1),
      i % 3 ? '#fffce4' : '#ffbe27',
      4,
      t + i,
    )
  }
  c.restore()
}
function ribbon(c: Ctx, title: string, x: number, y: number, w: number, h: number) {
  c.save()
  c.translate(x, y)
  c.rotate(-0.046)
  const p = [
    -w * 0.55,
    -h * 0.23,
    -w * 0.38,
    -h * 0.35,
    -w * 0.34,
    h * 0.48,
    -w * 0.56,
    h * 0.68,
    -w * 0.5,
    h * 0.18,
  ]
  polygon(c, p, '#ff1b45', ink, 6)
  c.save()
  c.scale(-1, 1)
  polygon(c, p, '#ff1b45', ink, 6)
  c.restore()
  rect(c, -w * 0.431, -h * 0.47, w * 0.862, h * 0.94, 16, '#ed1746', ink, 8)
  image(c, 'ui_banner_ribbon', 0, 0, w * 0.94, h * 1.18, 0, 0.46)
  line(c, -w * 0.373, -h * 0.412, w * 0.38, -h * 0.412, '#ffc221', 4)
  viralText(c, title, 0, -1, h * 0.72, '#ffffff', '#ffe248', w * 0.81, '#721032')
  c.restore()
}
function meter(u: Interface) {
  const { c, g } = u
  const line = (id: string, n: number, x: number, w: number, symbol: string) => {
    u.pose(id, x, 49, w, 62, () => {
      labelCapsule(c, 0, 0, w, 55, '#220b48dc', '#9855cf')
      icon(c, symbol, -w / 2 + 23, 0, 77)
      text(c, n, 23, -1, 37, '#fffaf0', ink, 3.4, w - 78)
    })
  }
  line('offline', g.save.fishCoins, 137, 208, 'coin')
  line('rank', g.save.crowns, 361, 187, 'crown')
  u.round('option:sound', g.options.sound ? 'music' : 'muted', 563, 47, 'ghost', 33)
  u.round('settings', 'gear', 657, 47, 'ghost', 33)
}
function health(c: Ctx) {
  const s = ui.warn
  rect(c, -2500, 1184, 5810, 376, 0, '#11072dda')
  const parts = s.match(/.{1,16}?(?:。|$)/gu) ?? []
  rect(c, 36, 1197, 86, 70, 13, '#0fa866', '#fffac7', 2.2)
  text(c, '8+', 79, 1220, 36, white)
  text(c, ui.health, 79, 1250, 17, white, undefined, 0, 80)
  text(c, ui.warningTitle, 225, 1210, 21, '#fff7ad', undefined, 0, 156)
  text(c, parts[0] || '', 495, 1210, 20, '#ffeefc', undefined, 0, 332)
  text(c, (parts[1] || '') + ' ' + (parts[2] || ''), 409, 1236, 19, '#e9deef', undefined, 0, 526)
  text(c, parts.slice(3).join(''), 409, 1262, 19, '#e9deef', undefined, 0, 526)
}
const skyTags = [ui.springPort, ui.lotusBay, ui.mapleFair, ui.snowPalace]
function diorama(u: Interface, webgl: boolean) {
  const { g, c } = u
  const s = seasonFor(g.homeScene).index,
    t = animTime(g)
  const colors = ['#ff7793', '#16bd9b', '#fc781e', '#5991fb']
  u.spot('hero', 360, 539, 638, 717)
  cast(c, t, 360, 548, 318)
  fade(c, -165, 191, '#280d4ccc', '#210b4e00')
  fade(c, 799, 1275, '#20154000', '#1a0c44f9')
  u.round('back', 'back', 65, 72, 'purple', 39)
  labelCapsule(c, 360, 74, 335, 79, '#4d1448', '#ffd561')
  for (const d of [-1, 1]) star(c, 360 + 132 * d, 74, 14, '#ffe97d', 4, t)
  text(c, ui.homeGlow, 360, 71, 50, '#fff5ac', ink, 5, 229)
  const hint = webgl ? ui.swipeCat : ui.tapLamp
  labelCapsule(c, 360, 913, 368, 56, '#331041db', '#fff2a5')
  text(c, hint, 273, 912, 32, '#fdf6fd', ink, 2, 146)
  star(c, 360, 913, 10, '#ffcb37', 4)
  text(c, webgl ? ui.smileCat : ui.tourStart, 446, 912, 32, '#fff7dc', ink, 2, 146)
  const pic = images.poster_home
  for (let i = 0; i < 4; i++) {
    const chosen = i === s
    const x = 111 + i * 166
    u.pose('tour:' + i, x, 1043 - (chosen ? 8 : 0), 160, 158, () => {
      const thick = chosen ? 8 : 4
      rect(c, -75, -72, 150, 151, 26, '#291847', chosen ? '#ffce21' : '#341849', thick)
      c.save()
      path(c, -71, -69, 142, 109, 22)
      c.clip()
      if (pic && pic.width > pic.height) {
        const w = pic.width / 4
        c.drawImage(pic, i * w, pic.height * 0.18, w, pic.height * 0.43, -71, -69, 142, 109)
      } else {
        rect(c, -72, -69, 144, 112, 16, colors[i])
        icon(c, 'crown', 0, -25, 79)
      }
      if (!chosen) rect(c, -80, -74, 160, 116, 9, '#2b114b46')
      c.restore()
      rect(c, -72, 22, 144, 53, 19, chosen ? '#ffa412' : '#341549')
      text(c, skyTags[i], 0, 45, 31, chosen ? '#fffcdf' : colors[i], ink, 3.5, 127)
      if (chosen) star(c, 55, -52, 18, '#fff688', 5, 0.29)
    })
  }
  u.button(
    'lantern',
    g.tourLights ? ui.quietLantern : ui.flyLantern,
    360,
    1193,
    350,
    93,
    g.tourLights ? 'blue' : 'gold',
    '',
    true,
  )
}
function home(controls: Interface, width: number, spatial: boolean) {
  if (controls.g.tour) {
    diorama(controls, spatial)
    return
  }
  const { g, c } = controls,
    layout = lobbyLayout(spatial ? width : 720),
    u = new Interface(c, g, layout.right),
    { wide } = layout,
    t = animTime(g),
    s = g.save
  fade(c, wide ? 800 : 777, 1140, '#37135b00', '#130831ec')
  rect(c, -4800, 1138, 10000, 48, 0, '#130831ec')
  cast(c, t, 360 - layout.shift, wide ? 599 : 559, 283 * layout.zoom)
  controls.spot('hero', 360 - layout.shift, wide ? 600 : 565, 391 * layout.zoom, 434 * layout.zoom)
  if (!wide && spatial) {
    controls.spot('tour', 68, 397, 124, 74)
    controls.spot('tour', 652, 397, 124, 74)
  }
  c.save()
  c.translate(layout.right, 0)
  meter(u)
  c.save()
  c.translate(360, wide ? 290 : 201)
  c.scale(wide ? 1.108 : 0.895, wide ? 1.106 : 0.86)
  c.translate(-360, -225)
  brand(c, t)
  c.restore()
  for (const [i, [id, name, symbol]] of (
    [
      ['signin', ui.weekly, 'gift'],
      ['rank', ui.me, 'cup'],
    ] as const
  ).entries()) {
    const x = wide ? (i ? 495 : 230) : i ? 650 : 70,
      y = (wide ? 1035 : 508) + sin(t * 3 + i) * 5
    u.pose(id, x, y, 127, 137, () => {
      disc(c, 0, -2, 45, '#33134dba', '#ffb833', 4)
      icon(c, symbol, 0, -7, 99)
      text(c, name, 0, 46, 28, '#fffdea', ink, 4, 121)
    })
  }
  const cp = s.checkpoint,
    stage = cp?.level ?? g.campaign
  const cta = cp ? ui.continueOld : fmt(dict.lobby.primaryCta, { stage: stage.stage })
  const pulse = 1 + 0.016 * sin(4.2 * t)
  const playY = wide ? 607 : 888
  image(c, 'vfx_light_radial_soft', 360, playY, 664, 213, 0, 0.19)
  u.button('go', cta, 360, playY, 542, 119, 'gold', '', true, pulse)
  for (const d of [-1, 1]) {
    c.save()
    c.translate(360 + d * (246 + sin(7 * t) * 5), playY - 2)
    c.scale(-d, 1)
    polygon(c, [-16, -28, 14, 0, -16, 28, -27, 23, -7, 0, -27, -23], '#fff7b6', '#ac3908', 5)
    c.restore()
  }
  const region = seasonFor(g.campaign),
    y = playY - 70
  labelCapsule(c, 360, y, 426, 55, '#781345', '#fff390')
  u.pose('tour', 249, y - 1, 210, 59, () => {
    labelCapsule(c, 0, 0, 211, 57, '#084776', '#fff09a')
    star(c, -79, 0, 13, '#ffe444', 4, t * 0.3)
    text(c, skyTags[region.index], -4, -1, 32, '#fffbbe', ink, 2, 134)
    icon(c, 'arrow', 76, 0, 43)
  })
  text(c, dict.modes[stage.mode].name + (cp ? '  ' + stage.stage : ''), 461, y - 2, 32, '#fff', ink, 2.8, 183)
  if (wide) {
    for (let i = 0; i < 5; i++) {
      const active = i < g.save.campaignClearedMax % 5
      const x = 268 + i * 46
      if (i > 0) line(c, x - 40, 483, x, 483, '#902846', 6)
      disc(c, x, 483, 13, active ? '#ffd129' : '#8d2948', '#ffebb5', 3)
      if (active) star(c, x, 483, 10, 'white', 4, 0.12)
    }
  }
  if (cp)
    u.plain('main', fmt(dict.lobby.primaryCta, { stage: g.campaign.stage }), 360, playY + 102, 284, 53, 29)
  const bottom = wide ? 833 : cp ? 1093 : 1064
  const menu = [
    ['menu', dict.lobby.tabs.endless, 'tiles'],
    ['city', dict.lobby.tabs.city, 'city'],
    ['daily', dict.lobby.tabs.daily, 'daily'],
  ]
  for (let i = 0; i < 3; i++) {
    const [id, label, graphic] = menu[i]
    u.pose(id, 145 + i * 215, bottom, 193, 144, () => {
      gloss(c, -91, -44, 182, 91, (['blue', 'purple', 'red'] as const)[i])
      if (i === 0) {
        c.save()
        c.rotate(-0.13)
        rect(c, -52, -84, 105, 84, 18, '#fff6cb', ink, 6)
        poster(c, 'gate', 0, -42, 97, 76, 14)
        c.restore()
        icon(c, 'tiles', 41, -28, 53)
      } else icon(c, graphic, 0, -35, 104)
      text(c, label, 0, 21, 36, white, ink, 4.2, 169)
    })
  }
  if (owe(s, g.port.clock()) > 0) {
    labelCapsule(c, 136, 97, 142, 33, '#ef2254', '#ffdfa2')
    text(c, ui.claim, 136, 97, 24, white, ink, 2)
    u.spot('offline', 136, 93, 152, 46)
  }
  c.restore()
  health(c)
}
function flatHero(c: Ctx, g: Game) {
  const t = animTime(g)
  const route = g.page === 'home' || g.page === 'city' ? g.homeScene : g.level
  const season = seasonFor(route)
  const shade = (color: number) => '#' + color.toString(16).padStart(6, '0')
  const bg = c.createLinearGradient(0, -85, 0, 1280)
  bg.addColorStop(0, shade(season.sky))
  bg.addColorStop(0.48, shade(season.haze))
  bg.addColorStop(0.72, shade(season.water))
  bg.addColorStop(1, '#21094c')
  cover(c, bg)
  const id = 'poster_' + g.page
  const pic = images[id]
  if (pic && g.page === 'home' && pic.width > pic.height) {
    const w = pic.width / 4
    c.drawImage(pic, season.index * w, 0, w, pic.height, 0, 0, 720, 1280)
    if (g.tourGlow > 0) {
      const k = g.tourGlow
      c.save()
      c.globalAlpha = 0.62 * k
      fade(c, -60, 618, '#402664', '#6e227000')
      c.globalAlpha = k
      for (let i = 0; i < 35; i++) {
        const h = (i * 1489) % 927,
          x = 16 + ((i * 1531) % 687),
          y = 923 - h * 0.39 - k * (392 + h * 0.38) + 11 * sin(t + i)
        if (x > 156 && x < 554 && y > 321) continue
        rect(c, x - 7, y - 13, 15, 23, 4, '#ff9c20', '#ffe58a', 2)
        star(c, x, y, 11, '#fff6b1', 4)
      }
      c.restore()
    }
  } else if (pic) image(c, id, 360, 640, 720, 1280)
  else {
    const y = 565 + 13 * sin(3 * t)
    for (const d of [-1, 1])
      polygon(c, [354 + d * 57, y - 133, 360 + d * 148, y - 221, 360 + d * 172, y - 41], '#ff981e', ink, 14)
    disc(c, 360, y, 173, '#ff8f15', ink, 8)
    disc(c, 360, y + 55, 103, '#fff4d9')
    for (const d of [-1, 1]) {
      disc(c, 360 + d * 73, y - 16, 39, ink)
      disc(c, 355 + d * 73, y - 26, 15, '#fff')
      line(c, 355 + d * 47, y - 97, 361 + d * 104, y - 89, ink, 13)
      for (let i = 0; i < 3; i++)
        line(c, 360 + d * 87, y + 28 + i * 15, 360 + d * 194, y + 8 + i * 34, ink, 6)
    }
    disc(c, 360, y + 26, 19, '#542137')
    crown(c, 360, y - 166, 91)
  }
}
function progress(u: Interface) {
  const { c, g } = u,
    m = g.mode!
  const p = clamp(m.progress),
    t = animTime(g)
  fade(c, -300, 131, '#1e093add', '#1e093a00')
  u.round('pause', 'pause', 57, 53, 'ghost', 36)
  u.round('help', 'paw', 662, 53, 'ghost', 33)
  disc(c, 662, 53, 24, '#472263')
  text(c, '?', 662, 51, 44, white, ink, 3)
  const s = g.level.stage
  labelCapsule(c, 352, 56, 454, 63, '#18082edd', '#fff0ae')
  icon(
    c,
    g.level.channel === 'daily' ? 'daily' : g.skin === 3 ? 'coin' : g.skin === 5 ? 'gift' : 'crown',
    149,
    54,
    66,
  )
  if (g.skin >= 2) {
    star(c, 175, 36, 7 + cos(t * 5) * 2, '#fffc90', 4, t)
    star(c, 122, 68, 7, 'white', 4, -t)
  }
  text(c, s, 211, 55, 35, '#fff1ae', ink, 3.2, 70)
  bar(c, 395, 56, 282, 33, p, '#2dec8b')
  const x = 260 + 271 * p
  star(c, x, 56, 16 + 1.5 * sin(t * 5), '#fff173', 5, t * 0.47)
  text(c, Math.floor(p * 100) + '%', 408, 54, 24, '#fffdea', ink, 2.6, 124)
  const badge = m.badge
  if (badge && g.level.mode !== 'gate' && g.level.mode !== 'screw')
    text(c, badge, 359, 101, 21, '#fff', ink, 3, 224)
  const hot = powerPulse(p),
    names = dict.modes[g.level.mode].powerUps
  const badges = g.mayUseAd ? powers.filter((id) => !g.save.powerUps[id]).length : 0
  const showNames = roomFor(
    powers.map((id) => names[id].shortName).join('') + (g.simulated ? ui.adSim : ui.watch).repeat(badges),
  )
  fade(c, 1054, 1276, '#22093300', '#130628dc')
  rect(c, -3000, 1276, 6800, 1200, 0, '#130628dc')
  for (let i = 0; i < 3; i++) {
    const which = powers[i],
      stock = g.save.powerUps[which]
    const label = names[which].shortName
    const x = 160 + 200 * i,
      y = 1165
    const can = m.canUse?.(which) ?? true
    if (hot && can) image(c, 'vfx_light_radial_soft', x, y, 243, 221, 0, 0.48 + 0.17 * sin(t * 7))
    u.pose(
      'power:' + which,
      x,
      y + 6,
      170,
      176,
      () => {
        c.globalAlpha = can ? 1 : 0.69
        rect(c, -59, -60, 118, 122, 28, ink, ink, 6)
        if (!drawNineSlice(c, 'ui_slot_powerup_gold', -56, -58, 112, 112, 22))
          gloss(c, -56, -58, 112, 112, 'gold')
        rect(c, -50, -52, 100, 96, 19, ['#d23928', '#236bee', '#751ccc'][i], '#fff4b3', 2)
        image(c, 'vfx_light_radial_soft', 0, -6, 109, 104, 0, 0.34)
        powerIcon(c, g.level.mode, i, 0, -8, 92)
        if (stock) {
          disc(c, 51, -49, 23, '#0bae68', ink, 4)
          text(c, stock, 51, -49, 29, '#fff', ink, 2, 38)
        } else {
          labelCapsule(c, 45, -49, g.mayUseAd ? 65 : 72, 38, '#c01b59', white)
          if (g.mayUseAd) icon(c, 'video', 45, -49, 41)
          else text(c, g.freeHelp ? '+' : '…', 45, -51, 30, white)
        }
        if (showNames) text(c, label, 0, 61, 34, '#fffbea', ink, 4, 158)
        if (stock === 0 && g.mayUseAd)
          text(c, g.simulated ? ui.adSim : ui.watch, 42, -78, 20, '#fff', ink, 3, 76)
        c.globalAlpha = 1
      },
      hot && can ? 1.03 + 0.043 * sin(t * 7 + i) : 1,
    )
  }
}
export const resultButtons = { left: 196, right: 524, y: 995, w: 292, h: 99 }
function outcome(u: Interface) {
  const { g, c } = u,
    pass = g.page === 'won',
    t = animTime(g)
  const elapsed = g.options.reduce ? 3 : g.age
  const { left, right, y, w, h } = resultButtons
  const scale = g.options.reduce ? 1 : Math.max(0.16, Math.min(1.27, g.stamp.x))
  const s = g.save
  fade(c, 666, 1050, '#1e052e00', '#17032ee6')
  rect(c, -3000, 1050, 6800, 1200, 0, '#17032ee6')
  if (pass) {
    cast(c, t, 360, 464, 338, 1)
    for (let i = 0; i < 3; i++) {
      const x = [201, 519, 360][i],
        y = i === 2 ? 132 : 191
      const t = clamp((elapsed - 0.071 - 0.15 * i) / 0.218),
        r = i === 2 ? 173 : 128
      const sc = t < 0.01 ? 0 : 1 + (1 - t) * (0.99 + sin(2 * PI * t) * 0.4)
      image(c, 'ui_star_slot_empty', x, y, r)
      image(
        c,
        'ui_star_gold_filled',
        x,
        y,
        r * sc,
        undefined,
        (i === 0 ? -0.27 : i === 1 ? 0.27 : 0) + (1 - t) * 0.56,
        t,
      )
      if (!images.ui_star_gold_filled && t > 0) star(c, x, y, r * 0.47 * sc, gold, 5)
    }
    c.save()
    c.translate(360, 296)
    c.scale(scale, scale)
    ribbon(c, dict.victory.stamps[s.wins % dict.victory.stamps.length], 0, 0, 506, 113)
    c.restore()
    const paid = g.award.fish > 0
    if (paid) {
      const ranked = g.award.crowns > 0
      labelCapsule(c, 360, 780, ranked ? 531 : 334, 100, '#280950e3', '#fff38c')
      fish(c, ranked ? 157 : 260, 779, 37)
      viralText(c, '+' + g.rolled, ranked ? 285 : 398, 777, 59, '#fffdeb', '#ffdd24', 178)
      if (ranked) {
        crown(c, 441, 776, 36)
        viralText(c, '+' + g.award.crowns, 535, 777, 53, '#fffefa', '#ffdf1c', 110)
      }
    } else viralText(c, g.noPayout, 360, 776, 57)
    text(
      c,
      dict.modes[g.level.mode].name + '  ·  ' + number(ui.level, g.level.stage),
      360,
      859,
      31,
      '#ffe676',
      ink,
      3,
      402,
    )
    labelCapsule(c, 360, 1217, 354, 65, '#3b1859', '#8a5493')
    text(
      c,
      number(ui.daySum, s.streak) + '     ' + ui.score + ' ' + Math.floor(g.mode?.score || 0),
      360,
      1217,
      28,
      '#fdeecc',
      ink,
      3,
      323,
    )
    if (paid && !g.triple) {
      const angle = g.options.reduce ? 0 : Math.sin(g.age * 6)
      const width = 171
      for (const s of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const x = 360 + s * (width + j * 28)
          star(c, x, 864, 9 + 4 * sin(g.age * 6 + j + s), '#fff090', 4, angle * 0.38)
        }
    }
    const canTriple = !g.triple && paid && g.mayUseAd
    if (canTriple) {
      u.button('triple', dict.victory.tripleBtn, left, y, w, h, 'blue', 'video')
      if (g.simulated) text(c, ui.simulate, left, y - 66, 23, '#fff', ink, 3, 260)
    } else u.button('retry', ui.retry, left, y, w, h, 'blue', 'restart')
    u.button('next', g.level.channel === 'daily' ? ui.home : dict.victory.nextBtn, right, y, w, h, 'emerald')
  } else {
    c.save()
    c.translate(357, 204)
    c.scale(scale, scale)
    c.rotate(-0.106)
    rect(c, -221, -89, 442, 176, 23, '#940635', '#ff8657', 9)
    rect(c, -208, -75, 416, 150, 17, '#ff1543', '#fff5a7', 4)
    text(c, '× FAIL', 0, -82, 53, 'white', '#780729', 7)
    viralText(c, dict.nearMissFail.stamp, 6, 8, 101, '#fffef5', '#ffbc75', 358, '#870d34')
    c.restore()
    const ratio = clamp(g.mode?.progress ?? 0)
    text(c, ui.progress, 220, 782, 37, '#ffecd6', ink, 4)
    viralText(c, Math.floor(100 * ratio) + '%', 451, 776, 71, '#fffdeb', '#ffc227', 254)
    bar(c, 360, 852, 506, 48, ratio, '#fb2549')
    if (g.revived) u.button('home', ui.home, left, y, w, h, 'emerald', 'home')
    else {
      u.button(
        'revive',
        g.freeHelp ? ui.freeContinue : g.mayUseAd ? dict.nearMissFail.reviveBtn : ui.noVideo,
        left,
        y,
        w,
        h,
        'emerald',
        g.mayUseAd ? 'video' : '',
      )
      if (g.mayUseAd && g.simulated) text(c, ui.simulate, left, y - 66, 23, '#fff', ink, 3)
    }
    u.button('retry', dict.nearMissFail.retryBtn, right, y, w, h, 'blue', 'restart')
  }
  u.plain('home', ui.home, 199, 1125, 222, 82)
  u.plain('share', g.simulated ? ui.copyChallenge : ui.challenge, 517, 1125, 238, 82)
  if (g.level.mode === 'gate' && pass) {
    const m = g.mode as any
    if (m.mult >= 2) viralText(c, '×' + m.mult, 574, 635, 66, '#fffdea', '#ffc608', 166)
  }
}
function city(u: Interface, webgl: boolean) {
  const { g, c } = u,
    s = g.save
  meter(u)
  u.round('home', 'back', 66, 155, 'purple', 34)
  ribbon(c, dict.catCity.title, 369, 150, 351, 76)
  signs(c, g)
  const i = g.selected,
    id = landmarks[i]
  for (let j = 0; j < 6; j++) {
    const pt = citySpots[j],
      v = landmarks[j],
      selected = i === j,
      lv = s.city.levels[v]
    const x = pt.x,
      y = pt.y,
      locked = s.campaignClearedMax < unlockAt[j]
    u.spot('select:' + j, x, y - 26, 197, 252)
    if (!webgl) icon(c, 'home', x, y - 63, 145)
    if (locked) icon(c, 'lock', x, y - 81, 56)
    if (selected) image(c, 'vfx_light_radial_soft', x, y - 53, 212, 201, 0, 0.25)
    labelCapsule(c, x, y + 38, 193, 50, selected ? '#ffcd1c' : '#311253e6', selected ? '#fff5af' : '#c7afff')
    text(c, dict.catCity.landmarks[v].name, x, y + 38, 28, selected ? ink : white, undefined, 0, 179)
    text(
      c,
      locked ? number(ui.levelNeed, unlockAt[j]) : 'LV.' + lv,
      x,
      y + 87,
      26,
      selected ? gold : white,
      ink,
      3.4,
      178,
    )
  }
  rect(c, 21, 859, 678, 362, 41, '#230847ed', '#ad65df', 5)
  const city = dict.catCity.landmarks[id],
    price = cost(s, i),
    locked = s.campaignClearedMax < unlockAt[i]
  text(c, city.name + '  Lv.' + s.city.levels[id], 360, 913, 39, '#ffe32e', ink, 3, 594)
  text(c, city.shortDesc, 360, 972, 32, white, ink, 2, 575)
  const golds = owe(s, g.port.clock())
  u.button('offline', golds > 0 ? '+' + golds : ui.income, 190, 1080, 263, 101, 'blue', 'coin')
  if (locked || !price) {
    gloss(c, 338, 1029, 322, 102, 'ghost')
    text(c, locked ? number(ui.levelNeed, unlockAt[i]) : ui.already, 499, 1079, 31, white, ink, 3, 289)
  } else u.button('build', ui.levelUp + '  ' + price, 497, 1080, 318, 101, 'gold', 'coin')
  text(c, number(ui.hourCoin, income(s)), 360, 1185, 29, '#fff8ec', ink, 3)
}
function modal(u: Interface, title: string, top: number, bot: number, close = true) {
  const { c, g } = u
  g.hotspots.length = 0
  cover(c, '#100322d3')
  rect(c, 37, top + 10, 646, bot - top, 47, '#140927', ink, 10)
  rect(c, 37, top, 646, bot - top, 47, '#3d1269', '#f7a638', 6)
  rect(c, 46, top + 8, 628, bot - top - 16, 42, '#290c52', '#8b43aa', 4)
  for (const side of [-1, 1]) star(c, 360 + side * 297, bot - 31, 10, gold, 4)
  ribbon(c, title, 360, top + 16, 460, 91)
  if (close) u.round('back', 'x', 642, top + 23, 'red', 34)
}
function options(u: Interface) {
  const { g, c } = u
  modal(u, dict.system.settingsTitle, 224, 1090)
  const opts = [
    ['music', dict.system.music],
    ['sound', dict.system.sfx],
    ['vibrate', dict.system.vibrate],
    ['reduce', ui.accessibility],
    ['quality', ui.quality],
  ] as const
  for (let i = 0; i < opts.length; i++) {
    const [id, label] = opts[i],
      v = g.options[id],
      y = 363 + i * 124
    rect(c, 100, y - 46, 520, 97, 23, '#17083f')
    text(c, label, 246, y, 36, white, undefined, 0, 250)
    u.button(
      'option:' + id,
      typeof v === 'string' ? ui[v] : v ? ui.on : ui.off,
      505,
      y - 3,
      158,
      66,
      v === 'auto' ? 'blue' : v ? 'emerald' : 'purple',
    )
  }
  u.button('back', ui.gotIt, 360, 990, 351, 88, 'gold')
  if (g.save.oldClears.length)
    text(c, number(ui.oldRecord, g.save.oldClears.length), 360, 1061, 21, '#e4d6f1')
}
function choose(u: Interface) {
  const { g, c } = u
  if (g.overlay === 'choose') {
    const name = dict.modes[g.detail].name
    modal(u, name, 245, 1056)
    poster(c, g.detail, 360, 486, 504, 276, 28)
    text(c, ui[g.detail + 'Hint'], 360, 675, 36, white, ink, 4, 522)
    u.button('adjust:-10', '−10', 143, 790, 98, 72, 'purple')
    u.button('adjust:-1', '−', 241, 790, 73, 72, 'blue')
    text(c, g.choice, 360, 790, 47, gold, ink, 4, 133)
    u.button('adjust:1', '+', 478, 790, 73, 72, 'blue')
    u.button('adjust:10', '+10', 577, 790, 98, 72, 'purple')
    u.button('picked', ui.play, 360, 943, 409, 102, 'gold', '', true)
    return
  }
  modal(u, dict.lobby.tabs.endless, 128, 1185)
  for (let i = 0; i < 6; i++) {
    const id = modes[i],
      x = 216 + (i % 2) * 287,
      y = 352 + 302 * floor(i / 2)
    u.pose('free:' + id, x, y, 256, 229, () => {
      rect(c, -130, -115, 260, 226, 25, dyes[id], ink, 6)
      poster(c, id, 0, -24, 252, 174, 19)
      rect(c, -125, 39, 250, 67, 17, dyes[id])
      text(c, dict.modes[id].name, 0, 72, 36, white, ink, 4, 224)
      rect(c, -129, -114, 258, 225, 21, '#00000000', '#ffe57e', 4)
      icon(c, 'next', 86, -73, 47)
    })
    u.plain(
      'choose:' + id,
      number(ui.level, g.save.endlessLevel[id]) + '   ·   ' + ui.levelSelect,
      x,
      y + 148,
      244,
      62,
      26,
    )
  }
}
function signinPage(u: Interface) {
  const { g, c } = u,
    s = g.save
  modal(u, dict.lobby.signIn7Days.title, 153, 1154)
  const count = s.signIn.dayCount,
    taken = dayKey(g.port.clock()) === s.signIn.lastSignDate
  for (const day of dict.lobby.signIn7Days.days) {
    const y = 287 + (day.day - 1) * 98,
      done = day.day <= count,
      ready = day.day === count + 1 && !taken
    rect(c, 85, y - 38, 550, 83, 19, ready ? '#873974' : '#190637', ready ? '#ffcc31' : '#521d80', 3)
    text(c, number(ui.day, day.day), 158, y, 29, ready ? gold : '#d8bdff')
    text(c, day.label, 344, y, 30, white, ink, 3, 236)
    if (done && s.skins.unlocked.includes(day.day))
      u.button(
        'wear:' + (g.skin === day.day ? 0 : day.day),
        g.skin === day.day ? ui.remove : ui.equip,
        552,
        y,
        121,
        57,
        g.skin === day.day ? 'purple' : 'blue',
      )
    else if (done) text(c, dict.lobby.signIn7Days.claimedTag, 554, y, 28, '#3effb5')
    else icon(c, ready ? 'gift' : 'lock', 552, y, 59)
  }
  if (!taken && count < 7)
    u.button('gift', dict.lobby.signIn7Days.claimBtn, 360, 1034, 397, 94, 'gold', 'gift')
  else u.button('back', count === 7 ? ui.full : ui.tomorrow, 360, 1034, 397, 94, 'emerald')
}
function ranks(u: Interface) {
  const { g, c } = u,
    s = g.save
  if (g.overlay === 'provinces') {
    modal(u, ui.area, 143, 1139)
    text(c, ui.privacy, 360, 261, 28, '#e5d8fe', ink, 3)
    for (let i = 0; i < codes.length; i++) {
      const x = 136 + (i % 5) * 112,
        y = 357 + floor(i / 5) * 101
      u.button(
        'province:' + codes[i],
        provinces[i],
        x,
        y,
        99,
        72,
        s.province === codes[i] ? 'gold' : 'purple',
      )
    }
    u.plain('back', ui.skip, 360, 1073, 214, 64)
  } else {
    modal(u, ui.localRank, 208, 1083)
    icon(c, 'cup', 360, 382, 157)
    const r = rank(s.crowns)
    viralText(c, r.title, 360, 497, 56)
    text(c, provinceName(s.province) + '  ·  ' + s.crowns + ' ' + ui.crown, 360, 568, 34, white, ink, 3)
    if (r.next > 0) text(c, number(ui.rankNext, r.next), 360, 618, 25, '#ffda81')
    localContributions(s)
      .slice(0, 4)
      .forEach((entry, i) => {
        const y = 681 + i * 49
        labelCapsule(c, 360, y, 441, 40, '#1d073c', entry.code === s.province ? '#ffd447' : '#6c2c86')
        text(c, entry.name + '    ' + entry.score, 360, y, 27, white)
      })
    u.button('pick', dict.provinceRank.switchProvinceBtn, 360, 927, 355, 81, 'blue')
    text(c, ui.localNote, 360, 1020, 24, '#e4d3ff', ink, 2, 555)
  }
}
function dialogs(u: Interface) {
  const { c, g } = u
  if (g.adActive) {
    g.hotspots.length = 0
    cover(c, '#0e0325e9')
    if (g.port.ads.simulated) {
      ribbon(c, ui.adPlay, 360, 382, 421, 100)
      icon(c, 'video', 360, 556, 147)
      bar(c, 360, 693, 494, 47, g.port.ads.elapsed / simulationSeconds, '#35ddad')
      text(c, ui.previewAd, 360, 763, 34, white, ink, 3)
      u.button('cancelad', ui.cancel, 360, 918, 320, 92, 'blue')
    } else text(c, ui.rewardWait, 360, 640, 40, white, ink, 4)
    return
  }
  const page = g.overlay
  switch (page) {
    case '':
      return
    case 'loading':
      g.hotspots.length = 0
      if (g.overlayTime > 0.11) {
        cover(c, '#210937d5')
        image(c, 'vfx_ring_magic_circle', 360, 520, 216, undefined, g.now * 2)
        crown(c, 360, 522, 71)
        text(c, ui.load, 360, 692, 46, white, ink, 4)
        u.plain('home', ui.cancel, 360, 886)
      }
      break
    case 'loadError':
      modal(u, ui.failLoad, 387, 907)
      u.button('reload', ui.retryLoad, 360, 596, 413, 94, 'gold')
      u.button('home', ui.home, 360, 751, 413, 94, 'blue')
      break
    case 'settings':
      options(u)
      break
    case 'pause':
      modal(u, dict.system.pauseTitle, 226, 1076)
      text(
        c,
        dict.modes[g.level.mode].name + '  ·  ' + number(ui.level, g.level.stage),
        360,
        374,
        39,
        gold,
        ink,
        3,
        489,
      )
      u.button('resume', ui.resume, 360, 498, 439, 107, 'emerald')
      u.button('retry', ui.retry, 360, 649, 439, 98, 'blue', 'restart')
      u.button('home', ui.home, 360, 793, 439, 98, 'purple', 'home')
      u.plain('settings', ui.options, 232, 921, 199, 68, 31)
      u.plain('help', ui.guide, 493, 921, 199, 68, 31)
      if (g.hasSaved || g.retainingCampaign)
        text(c, g.retainingCampaign ? ui.saveHeld : ui.exitDetails, 360, 995, 25, '#ecd6ff')
      break
    case 'help':
      modal(u, dict.modes[g.level.mode].name, 190, 1117)
      poster(c, g.level.mode, 360, 435, 456, 288, 23)
      for (let i = 0; i < 3; i++) {
        const x = 181 + i * 181
        gloss(c, x - 52, 716, 104, 98, 'purple')
        powerIcon(c, g.level.mode, i, x, 764, 94)
        text(c, dict.modes[g.level.mode].powerUps[powers[i]].shortName, x, 872, 34, white, ink, 3, 165)
      }
      text(c, g.hint, 360, 640, 39, white, ink, 4, 527)
      u.button('back', ui.gotIt, 360, 1008, 327, 86, 'gold')
      break
    case 'daily': {
      modal(u, ui.daily, 199, 1077)
      const id = g.daily.mode
      poster(c, id, 360, 495, 507, 364, 22)
      viralText(c, dict.modes[id].name, 360, 654, 53)
      text(c, g.dailyDone ? ui.dailyDone : ui.dailyFirst, 360, 749, 35, white, ink, 3, 538)
      u.button(
        'today',
        g.dailyDone ? ui.practise : dict.lobby.dailyCard.cta,
        360,
        880,
        416,
        102,
        'gold',
        '',
        true,
      )
      u.plain('share', g.simulated ? ui.copyChallenge : ui.challenge, 360, 1000, 386)
      break
    }
    case 'single':
    case 'choose':
      choose(u)
      break
    case 'signin':
      signinPage(u)
      break
    case 'provinces':
    case 'rank':
      ranks(u)
      break
    case 'offline': {
      const n = owe(g.save, g.port.clock()),
        has = n > 0
      modal(u, has ? dict.lobby.offlineTribute.title : ui.offline, 310, 952)
      fish(c, 360, 518, 84)
      viralText(c, '+' + n, 360, 650, 74)
      text(
        c,
        number(ui.hourCoin, income(g.save)) + '  ·  ' + number(ui.offlineLimit, +capacity(g.save).toFixed(1)),
        360,
        736,
        28,
        white,
        ink,
        3,
        530,
      )
      if (has) {
        u.button('collect:base', dict.lobby.offlineTribute.claimNormal, 219, 839, 254, 84, 'blue')
        if (g.mayUseAd) {
          u.button('collect:triple', dict.victory.tripleBtn, 502, 839, 266, 84, 'gold', 'video')
          if (g.simulated) text(c, ui.simulate, 502, 912, 21, '#fff', ink, 2)
        } else u.button('city', ui.townGrow, 502, 839, 255, 84, 'gold')
      } else
        u.button(
          g.page === 'city' ? 'back' : 'city',
          g.page === 'city' ? ui.gotIt : ui.townGrow,
          360,
          849,
          375,
          89,
          'gold',
        )
      break
    }
    case 'link': {
      modal(u, ui.share, 319, 941)
      const parts = g.sharedLink.match(/.{1,31}/g) ?? []
      parts.slice(0, 6).forEach((line, i) => text(c, line, 360, 477 + i * 49, 30, '#fff', ink, 2, 548))
      u.button('back', ui.gotIt, 360, 826, 349, 90, 'blue')
      break
    }
  }
}
function iris(c: Ctx, duration: number, view: Measure) {
  const p = 1 - clamp(duration / 0.26)
  const radius = Math.hypot(view.width, view.height) * 0.53 * (0.038 + 0.962 * p * p)
  c.save()
  c.translate(360, 640)
  for (const [r, paint] of [
    [radius, '#ffd427'],
    [radius + 19, '#2c084e'],
  ] as const) {
    c.fillStyle = paint
    c.beginPath()
    c.rect(-4600, -4200, 9200, 8800)
    c.moveTo(r, 0)
    c.arc(0, 0, r, 0, 2 * PI, true)
    c.fill('evenodd')
  }
  if (p < 0.42) paw(c, 0, 0, 55 * (1 - p * 2.2), '#fff4b3')
  c.restore()
}
export function paintLoading(c: Ctx, t: number) {
  const grad = c.createLinearGradient(0, 0, 0, 1280)
  grad.addColorStop(0, '#180034')
  grad.addColorStop(0.45, '#78158f')
  grad.addColorStop(1, '#1d1037')
  cover(c, grad)
  crown(c, 360, 474, 78 + sin(t * 5) * 6)
  text(c, dict.lobby.gameTitle, 360, 632, 67, '#ffe142', ink, 7)
  text(c, ui.load, 360, 741, 38, white, ink, 4)
  health(c)
}
const uiSpring = new Spring(1)
export function renderView(
  c: Ctx,
  g: Game,
  view: Measure,
  pixels: number,
  engine?: WorldRenderer,
  skip = false,
  layered = false,
) {
  const { width, height, stretch } = view
  if (!g.ready) {
    paintLoading(c, g.now)
    return
  }
  let board: Board | undefined
  if (engine) {
    const scene = g.page === 'play' ? g.level.mode : g.page
    engine.ready(g.sceneToken, scene, view, g.quality, (k) => {
      k.skin = g.skin
      const route = g.page === 'home' || g.page === 'city' ? g.homeScene : g.level
      const season = seasonFor(route)
      k.dusk = [0.09, 0.38, 0.04, 1][season.index]
      return g.page === 'play' ? g.mode!.mount(k) : lobby(k, g)
    })
    board = engine.frame(g.age, g.frameDelta, pixels, g.fx.offset, skip)
  }
  if (skip) return
  if (board) {
    if (!layered) c.drawImage(engine!.surface, 360 - width * 0.5, 640 - height * 0.5, width, height)
  } else if (g.page !== 'play') flatHero(c, g)
  else cover(c, '#22143f')
  g.refreshOffers()
  g.hotspots.length = 0
  const controls = new Interface(c, g)
  if (g.page === 'play' && g.mode) {
    c.save()
    c.translate(360, 640)
    c.scale(stretch, 1)
    c.translate(-360, -640)
    setLabelStretch(stretch)
    startHUD()
    if (board) board.hud?.(c, g.age)
    else g.mode.lite(c, g.age)
    g.fx.draw(c, width / stretch, height)
    setLabelStretch(1)
    c.restore()
    progress(controls)
    g.hudCount = finishHUD()
  } else {
    if (g.page === 'home') home(controls, width, !!board)
    else if (g.page === 'city') city(controls, !!board)
    else outcome(controls)
    g.fx.draw(c, width, height)
  }
  dialogs(controls)
  if (g.toastEnd > g.now && g.toast && !g.adActive) {
    const s = uiSpring.step(clamp((g.toastEnd - g.now) * 6), min(0.034, g.frameDelta || 1 / 60))
    c.save()
    c.globalAlpha = clamp(s)
    const w = min(630, 69 + g.toast.length * 33)
    labelCapsule(c, 360, 249, w, 66, '#190c34f4', '#fffab0')
    text(c, g.toast, 360, 247, 33, '#fff', ink, 3, w - 21)
    c.restore()
  }
  if (g.wipe > 0 && !g.overlay) iris(c, g.wipe, view)
}
