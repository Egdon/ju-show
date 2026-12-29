import { worldTransform } from './world/projection'
import {
  PI,
  sin,
  min,
  floor,
  white,
  gold,
  dark,
  muted,
  mist,
  rim,
  clamp,
  animTime,
  cover,
  fade,
  labelCapsule,
  bar,
  poster,
  cast,
  ribbon,
  meter,
  modal,
} from './primitives'
import { breakthrough } from './breakthrough'
import { progress } from './power-panel'
import { nextGift } from './meta/signin-skins'
import { outcome, offlinePage } from './result'
import { city, signinPage } from './city-ui'
import type { Game } from './game'
import { lobbyLayout } from './core/toy'
import { seasonFor } from './core/config'
import { dict, fmt, number, ui } from './core/copy'
import { modes, powers, type Board, type Stage } from './core/types'
import { restartsBoard } from './core/save'
import { cost, owe, unlockAt } from './meta/cat-city'
import { codes, localContributions, provinceName, provinces, rank } from './meta/province-rank'
import { landmarks } from './core/save'
import { simulationSeconds } from './core/ad-manager'
import { powerIcon, brand, crown, dyes, gloss, icon, Interface, paw, polygon } from './controls'
import {
  startHUD,
  finishHUD,
  disc,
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
import type { WorldRenderer, Measure } from './world/render'
import { Spring } from './core/spring'
export { resultButtons } from './result'

const warnParts = ui.warn.match(/.{1,16}?(?:。|$)/gu) ?? []
const warnLineOne = warnParts.slice(0, 2).join('')
const warnLineTwo = warnParts.slice(2).join('')

function health(c: Ctx) {
  rect(c, -2500, 1184, 5810, 376, 0, 'rgba(15, 23, 42, 0.84)')
  line(c, -2500, 1184, 3310, 1184, 'rgba(255, 255, 255, 0.14)', 2)
  rect(c, 36, 1197, 86, 70, 14, '#16b368', '#bbf7d0', 2)
  text(c, '8+', 79, 1220, 36, white)
  text(c, ui.health, 79, 1250, 17, white, undefined, 0, 80)
  text(c, ui.warningTitle, 142, 1207, 21, '#fde047', undefined, 0, 220, 'left')
  text(c, warnLineOne, 142, 1234, 19, '#e2e8f0', undefined, 0, 544, 'left')
  text(c, warnLineTwo, 142, 1260, 19, '#cbd5e1', undefined, 0, 544, 'left')
}

const skyTags = [ui.springPort, ui.lotusBay, ui.mapleFair, ui.snowPalace]
function diorama(u: Interface, webgl: boolean) {
  const { g, c } = u
  const s = seasonFor(g.homeScene).index,
    t = animTime(g)
  const colors = ['#ff6b8b', '#14b8a6', '#f97316', '#3b82f6']
  u.spot('hero', 360, 539, 638, 717)
  cast(c, t, 360, 548, 318)
  fade(c, -165, 185, 'rgba(15, 23, 42, 0.65)', 'rgba(15, 23, 42, 0)')
  fade(c, 810, 1275, 'rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.90)')
  u.round('back', 'back', 65, 72, 'ghost', 38)
  labelCapsule(c, 360, 74, 332, 74, 'rgba(15, 28, 54, 0.78)', 'rgba(255, 255, 255, 0.34)', 2.5)
  for (const d of [-1, 1]) star(c, 360 + 128 * d, 74, 12, '#fde047', 4, t)
  text(c, ui.homeGlow, 360, 72, 44, white, ink, 3.5, 224)
  const hint = webgl ? ui.swipeCat : ui.tapLamp
  labelCapsule(c, 360, 913, 368, 54, 'rgba(15, 28, 54, 0.76)', 'rgba(255, 255, 255, 0.34)', 2)
  text(c, hint, 273, 912, 30, white, ink, 2, 146)
  star(c, 360, 913, 9, '#fbbf24', 4)
  text(c, webgl ? ui.smileCat : ui.tourStart, 446, 912, 30, '#fef08a', ink, 2, 146)
  const pic = images.poster_home
  for (let i = 0; i < 4; i++) {
    const chosen = i === s
    const x = 111 + i * 166
    u.pose('tour:' + i, x, 1043 - (chosen ? 8 : 0), 160, 158, () => {
      rect(c, -75, -72, 150, 151, 24, '#ffffff', chosen ? '#ffb800' : '#cbd5e1', chosen ? 5 : 2.5)
      c.save()
      path(c, -70, -67, 140, 104, 19)
      c.clip()
      if (pic && pic.width > pic.height) {
        const w = pic.width / 4
        c.drawImage(pic, i * w, pic.height * 0.18, w, pic.height * 0.43, -70, -67, 140, 104)
      } else {
        rect(c, -71, -67, 142, 106, 16, colors[i])
        icon(c, 'crown', 0, -22, 76)
      }
      if (!chosen) rect(c, -76, -72, 152, 112, 9, 'rgba(15, 23, 42, 0.22)')
      c.restore()
      rect(c, -70, 24, 140, 50, 16, chosen ? '#ffb800' : '#edf3fa')
      text(c, skyTags[i], 0, 48, 29, chosen ? white : dark, chosen ? '#964700' : undefined, chosen ? 2.5 : 0, 126)
      if (chosen) star(c, 54, -52, 16, '#fff7cc', 5, 0.29)
    })
  }
  u.button(
    'lantern',
    g.tourLights ? ui.quietLantern : ui.flyLantern,
    360,
    1193,
    350,
    90,
    g.tourLights ? 'blue' : 'gold',
    '',
    true,
  )
}

function dot(c: Ctx, x: number, y: number, label: string) {
  labelCapsule(c, x, y, 72, 34, '#ff4760', '#ffffff', 2.5)
  text(c, label, x, y - 1, 22, white, '#8f1328', 1.8, 58)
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
  // Clean cool atmospheric bottom vignette so bottom controls pop without purple mud
  fade(c, wide ? 835 : 820, 1165, 'rgba(15, 28, 54, 0)', 'rgba(15, 28, 54, 0.64)')
  rect(c, -4800, 1162, 10000, 32, 0, 'rgba(15, 28, 54, 0.64)')
  cast(c, t, 360 - layout.shift, wide ? 599 : 559, 270 * layout.zoom)
  controls.spot('hero', 360 - layout.shift, wide ? 600 : 565, 391 * layout.zoom, 434 * layout.zoom)
  const district = seasonFor(g.campaign)
  const tourX = wide ? 360 - layout.shift : 96,
    tourY = wide ? 1011 : 368
  controls.pose('tour', tourX, tourY, wide ? 268 : 172, 74, () => {
    const w = wide ? 258 : 164
    rect(c, -w / 2, -29, w, 64, 32, 'rgba(15, 28, 54, 0.22)')
    labelCapsule(c, 0, 0, w, 62, 'rgba(255, 255, 255, 0.90)', 'rgba(255, 255, 255, 1)', 2.5)
    text(c, dict.lobby.tour, -10, -11, 26, dark, undefined, 0, w - 42)
    text(c, skyTags[district.index], -10, 14, 21, '#0284c7', undefined, 0, w - 46)
    disc(c, w * 0.5 - 24, 0, 18, '#ffb800')
    icon(c, 'arrow', w * 0.5 - 24, 0, 26)
  })
  c.save()
  c.translate(layout.right, 0)
  meter(u)
  // The portrait title sits between the wallet row and the tour badge.
  c.save()
  const titleScale = wide ? 1.06 : 0.79
  c.translate(360, wide ? 278 : 210)
  c.scale(titleScale, titleScale)
  c.translate(-360, -212)
  brand(c, t)
  c.restore()
  // Compact porcelain side icon badges (7-day gifts & hometown rank)
  for (const [i, [id, name, symbol]] of (
    [
      ['signin', ui.weekly, 'gift'],
      ['rank', dict.lobby.tabs.rank, 'cup'],
    ] as const
  ).entries()) {
    const x = wide ? (i ? 495 : 230) : i ? 650 : 70,
      y = (wide ? 1035 : 508) + sin(t * 2.8 + i) * 3.5
    u.pose(id, x, y, 122, 134, () => {
      rect(c, -56, -48, 112, 118, 28, 'rgba(15, 28, 54, 0.22)')
      rect(c, -56, -54, 112, 118, 28, 'rgba(255, 255, 255, 0.94)', '#ffffff', 3)
      rect(c, -52, -50, 104, 110, 24, '#f8fafd', '#dce7f5', 1.5)
      disc(c, 0, -12, 35, i ? '#fef3c7' : '#ffe4e6', i ? '#fbbf24' : '#fda4af', 2)
      icon(c, symbol, 0, -10, 78)
      if (id === 'signin' && nextGift(s, g.port.clock()).claimable) dot(c, 28, -48, dict.lobby.signReward)
      text(c, name, 0, 42, 25, dark, undefined, 0, 102)
    })
  }
  const cp = s.checkpoint,
    stage = cp?.level ?? g.campaign
  const cta = cp
    ? (restartsBoard(cp) ? dict.system.newBoard : ui.continueOld) + ' · ' + dict.modes[stage.mode].name
    : fmt(dict.lobby.primaryCta, { stage: stage.stage })
  const pulse = 1 + 0.014 * sin(3.8 * t)
  const playY = wide ? 607 : 888
  image(c, 'vfx_light_radial_soft', 360, playY, 640, 196, 0, 0.16)
  u.button('go', cta, 360, playY, 542, 119, 'gold', '', true, pulse)
  // Clean frosted porcelain stage pill right above primary CTA
  const y = playY - 82
  const campaign = g.campaign
  const header = fmt(dict.lobby.next, {
    chapter: district.chapter,
    n: 1 + ((campaign.stage - 1) % 5),
    name: dict.modes[campaign.mode].name,
  })
  rect(c, 45, y - 22, 630, 52, 26, 'rgba(15, 28, 54, 0.18)')
  labelCapsule(c, 360, y, 630, 52, 'rgba(255, 255, 255, 0.94)', '#dce7f5', 2.2)
  text(c, header, 240, y, 25, dark, undefined, 0, 366)
  labelCapsule(c, 550, y, 214, 40, '#ff4d66', '#ffe4e8', 1.8)
  text(c, dict.lobby.five, 550, y, 23, white, '#8f1328', 1.5, 194)
  if (wide) {
    for (let i = 0; i < 5; i++) {
      const active = i < g.save.campaignClearedMax % 5
      const x = 268 + i * 46
      if (i > 0) line(c, x - 40, 483, x, 483, 'rgba(255, 255, 255, 0.45)', 5)
      disc(c, x, 483, 12, active ? '#ffb800' : 'rgba(255, 255, 255, 0.65)', '#ffffff', 2.5)
      if (active) star(c, x, 483, 8, white, 4, 0.12)
    }
  }
  if (cp)
    u.plain('main', fmt(dict.lobby.primaryCta, { stage: g.campaign.stage }), 360, playY + 99, 284, 50, 27)
  // Modern tactile bottom dock (自由单挑 / 我的猫城 / 每日残局)
  const bottom = wide ? 833 : cp ? 1093 : 1064
  rect(c, 36, bottom - 48, 648, 110, 32, 'rgba(255, 255, 255, 0.14)', 'rgba(255, 255, 255, 0.22)', 2)
  const menu = [
    ['menu', dict.lobby.tabs.endless, 'tiles'],
    ['city', dict.lobby.tabs.city, 'city'],
    ['daily', dict.lobby.tabs.daily, 'daily'],
  ]
  const dockStyles = ['blue', 'emerald', 'red'] as const
  for (let i = 0; i < 3; i++) {
    const [id, label, graphic] = menu[i]
    u.pose(id, 145 + i * 215, bottom, 193, 144, () => {
      gloss(c, -91, -40, 182, 88, dockStyles[i])
      if (i === 0) {
        c.save()
        c.rotate(-0.1)
        rect(c, -48, -80, 96, 76, 16, '#ffffff', '#08488a', 4)
        poster(c, 'gate', 0, -42, 88, 68, 12)
        c.restore()
        icon(c, 'tiles', 38, -28, 48)
      } else icon(c, graphic, 0, -34, 96)
      text(c, label, 0, 22, 33, white, ['#08488a', '#065e33', '#8f1328'][i], 3.2, 166)
      if (id === 'daily' && !g.dailyDone) dot(c, 58, -50, dict.lobby.dailyReward)
      if (
        id === 'city' &&
        landmarks.some(
          (name, j) =>
            s.campaignClearedMax >= unlockAt[j] && s.city.levels[name] < 10 && cost(s, j) <= s.fishCoins,
        )
      )
        dot(c, 58, -50, dict.lobby.buildReward)
    })
  }
  if (owe(s, g.port.clock()) > 0) {
    labelCapsule(c, 136, 97, 138, 32, '#ff4760', '#ffffff', 2.2)
    text(c, ui.claim, 136, 97, 22, white, '#8f1328', 1.8)
    u.spot('offline', 136, 93, 152, 46)
  }
  c.restore()
  health(c)
}

function flatHero(c: Ctx, g: Game) {
  const t = animTime(g)
  const vinyl = g.options.theme === 'vinyl' && !g.tour
  const route = g.page === 'home' || g.page === 'city' ? g.homeScene : g.level
  const season = seasonFor(route)
  const shade = (color: number) => '#' + color.toString(16).padStart(6, '0')
  const bg = c.createLinearGradient(0, -85, 0, 1280)
  if (vinyl && (g.page === 'home' || g.page === 'city')) {
    bg.addColorStop(0, '#7cc8ff')
    bg.addColorStop(0.52, '#d8f0ff')
    bg.addColorStop(0.82, '#eef5fc')
    bg.addColorStop(1, '#c8daf0')
  } else {
    bg.addColorStop(0, shade(season.sky))
    bg.addColorStop(0.48, shade(season.haze))
    bg.addColorStop(0.72, shade(season.water))
    bg.addColorStop(1, '#1e293b')
  }
  cover(c, bg)
  const id = 'poster_' + g.page
  const pic = images[id]
  if (pic && g.page === 'home' && pic.width > pic.height) {
    const w = pic.width / 4
    c.drawImage(pic, season.index * w, 0, w, pic.height, 0, 0, 720, 1280)
    if (g.tourGlow > 0) {
      const k = g.tourGlow
      c.save()
      c.globalAlpha = 0.56 * k
      fade(c, -60, 618, '#1e293b', '#1e293b00')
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
    const y = 565 + 11 * sin(3 * t)
    for (const d of [-1, 1])
      polygon(c, [354 + d * 57, y - 133, 360 + d * 148, y - 221, 360 + d * 172, y - 41], '#ff981e', ink, 10)
    disc(c, 360, y, 173, '#ff8f15', ink, 7)
    disc(c, 360, y + 55, 103, '#fff6e0')
    for (const d of [-1, 1]) {
      disc(c, 360 + d * 73, y - 16, 39, ink)
      disc(c, 355 + d * 73, y - 26, 15, '#fff')
      line(c, 355 + d * 47, y - 97, 361 + d * 104, y - 89, ink, 11)
      for (let i = 0; i < 3; i++)
        line(c, 360 + d * 87, y + 28 + i * 15, 360 + d * 194, y + 8 + i * 34, ink, 5)
    }
    disc(c, 360, y + 26, 19, '#6b2c3e')
    crown(c, 360, y - 166, 91)
  }
}

function options(u: Interface) {
  const { g, c } = u
  modal(u, dict.system.settingsTitle, 176, 1118)
  const opts = [
    ['theme', ui.sceneTheme],
    ['music', dict.system.music],
    ['sound', dict.system.sfx],
    ['vibrate', dict.system.vibrate],
    ['reduce', ui.accessibility],
    ['quality', ui.quality],
  ] as const
  for (let i = 0; i < opts.length; i++) {
    const [id, label] = opts[i],
      v = g.options[id],
      y = 304 + i * 106
    rect(c, 92, y - 42, 536, 86, 22, mist, rim, 2)
    text(c, label, 236, y, 33, dark, undefined, 0, 250)
    const accent =
      id === 'theme'
        ? v === 'vinyl'
          ? 'blue'
          : 'gold'
        : v === 'auto'
          ? 'blue'
          : v
            ? 'emerald'
            : 'purple'
    u.button(
      'option:' + id,
      typeof v === 'string' ? ui[v] : v ? ui.on : ui.off,
      504,
      y - 2,
      188,
      62,
      accent,
    )
  }
  u.button('back', ui.gotIt, 360, 1002, 348, 84, 'gold')
  if (g.save.oldClears.length)
    text(c, number(ui.oldRecord, g.save.oldClears.length), 360, 1076, 21, muted)
}

function choose(u: Interface) {
  const { g, c } = u
  if (g.overlay === 'choose') {
    const name = dict.modes[g.detail].name
    modal(u, name, 245, 1056)
    rect(c, 104, 344, 512, 284, 30, '#e2ebf6', '#ffffff', 3)
    poster(c, g.detail, 360, 486, 500, 272, 26)
    text(c, ui[g.detail + 'Hint'], 360, 675, 33, dark, undefined, 0, 522)
    rect(c, 286, 750, 148, 80, 22, mist, rim, 2)
    u.button('adjust:-10', '−10', 143, 790, 98, 72, 'purple')
    u.button('adjust:-1', '−', 241, 790, 73, 72, 'blue')
    text(c, g.choice, 360, 790, 44, '#0284c7', undefined, 0, 130)
    u.button('adjust:1', '+', 478, 790, 73, 72, 'blue')
    u.button('adjust:10', '+10', 577, 790, 98, 72, 'purple')
    u.button('picked', ui.play, 360, 943, 409, 100, 'gold', '', true)
    return
  }
  modal(u, dict.lobby.tabs.endless, 128, 1185)
  for (let i = 0; i < 6; i++) {
    const id = modes[i],
      x = 216 + (i % 2) * 287,
      y = 352 + 302 * floor(i / 2)
    u.pose('free:' + id, x, y, 256, 229, () => {
      rect(c, -128, -108, 256, 224, 24, 'rgba(15, 28, 54, 0.14)')
      rect(c, -128, -114, 256, 224, 24, '#ffffff', rim, 2.5)
      poster(c, id, 0, -26, 244, 166, 18)
      rect(c, -122, 42, 244, 62, 16, dyes[id])
      text(c, dict.modes[id].name, 0, 73, 33, white, 'rgba(15, 23, 42, 0.45)', 2.5, 220)
      disc(c, 86, -74, 24, 'rgba(15, 28, 54, 0.65)', '#ffffff', 2)
      icon(c, 'next', 88, -74, 34)
    })
    u.plain(
      'choose:' + id,
      number(ui.level, g.save.endlessLevel[id]) + '  ·  ' + ui.levelSelect,
      x,
      y + 148,
      244,
      54,
      24,
      'dark',
    )
  }
}

function ranks(u: Interface) {
  const { g, c } = u,
    s = g.save
  if (g.overlay === 'provinces') {
    modal(u, ui.area, 143, 1139)
    text(c, ui.privacy, 360, 255, 26, muted)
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
    u.plain('back', ui.skip, 360, 1073, 214, 58, 28, 'dark')
  } else {
    modal(u, ui.localRank, 208, 1083)
    disc(c, 360, 382, 74, '#fef3c7', '#fbbf24', 3)
    icon(c, 'cup', 360, 382, 132)
    const r = rank(s.crowns)
    viralText(c, r.title, 360, 496, 52, '#ff9f0a', '#e06800', 460, '#ffffff', 3)
    text(c, provinceName(s.province) + '  ·  ' + s.crowns + ' ' + ui.crown, 360, 566, 32, dark)
    if (r.next > 0) text(c, number(ui.rankNext, r.next), 360, 616, 24, '#0284c7')
    localContributions(s)
      .slice(0, 4)
      .forEach((entry, i) => {
        const y = 681 + i * 50
        const mine = entry.code === s.province
        labelCapsule(c, 360, y, 456, 42, mine ? '#fff8dc' : mist, mine ? '#ffb800' : rim, 2)
        text(c, entry.name + '    ' + entry.score, 360, y, 26, dark)
      })
    u.button('pick', dict.provinceRank.switchProvinceBtn, 360, 927, 355, 81, 'blue')
    text(c, ui.localNote, 360, 1020, 23, muted, undefined, 0, 555)
  }
}

function dialogs(u: Interface, webgl: boolean) {
  const { c, g } = u
  if (g.adActive) {
    g.hotspots.length = 0
    cover(c, 'rgba(15, 23, 42, 0.86)')
    if (g.port.ads.simulated) {
      ribbon(c, ui.adPlay, 360, 382, 421, 96)
      icon(c, 'video', 360, 556, 144)
      bar(c, 360, 693, 494, 44, g.port.ads.elapsed / simulationSeconds, '#22d47b')
      text(c, ui.previewAd, 360, 763, 32, white, ink, 2.5)
      u.button('cancelad', ui.cancel, 360, 918, 320, 90, 'blue')
    } else text(c, ui.rewardWait, 360, 640, 38, white, ink, 3)
    return
  }
  const page = g.overlay
  switch (page) {
    case '':
      return
    case 'loading':
      g.hotspots.length = 0
      if (g.overlayTime > 0.11) {
        cover(c, 'rgba(15, 23, 42, 0.78)')
        image(c, 'vfx_ring_magic_circle', 360, 520, 212, undefined, g.now * 2)
        crown(c, 360, 522, 68)
        text(c, ui.load, 360, 692, 42, white, ink, 3)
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
      labelCapsule(c, 360, 368, 440, 58, mist, rim, 2)
      text(
        c,
        dict.modes[g.level.mode].name + '  ·  ' + number(ui.level, g.level.stage),
        360,
        368,
        34,
        dark,
        undefined,
        0,
        412,
      )
      u.button('resume', ui.resume, 360, 498, 439, 104, 'emerald')
      u.button('retry', ui.retry, 360, 648, 439, 96, 'blue', 'restart')
      u.button('home', ui.home, 360, 790, 439, 96, 'purple', 'home')
      u.plain('settings', ui.options, 232, 920, 199, 60, 29, 'dark')
      u.plain('help', ui.guide, 493, 920, 199, 60, 29, 'dark')
      if (g.hasSaved || g.retainingCampaign)
        text(c, g.retainingCampaign ? ui.saveHeld : ui.exitDetails, 360, 1002, 24, muted)
      break
    case 'help':
      modal(u, dict.modes[g.level.mode].name, 190, 1117)
      rect(c, 128, 287, 464, 296, 26, '#e2ebf6', '#ffffff', 3)
      poster(c, g.level.mode, 360, 435, 456, 288, 22)
      for (let i = 0; i < 3; i++) {
        const x = 181 + i * 181
        rect(c, x - 54, 714, 108, 102, 24, mist, rim, 2)
        gloss(c, x - 48, 720, 96, 90, (['red', 'blue', 'gold'] as const)[i])
        powerIcon(c, g.level.mode, i, x, 764, 86)
        text(c, dict.modes[g.level.mode].powerUps[powers[i]].shortName, x, 864, 30, dark, undefined, 0, 160)
      }
      text(c, g.hint, 360, 640, 35, dark, undefined, 0, 527)
      u.button('back', ui.gotIt, 360, 1008, 327, 86, 'gold')
      break
    case 'daily': {
      modal(u, ui.daily, 199, 1077)
      const id = g.daily.mode
      rect(c, 102, 309, 516, 372, 26, '#e2ebf6', '#ffffff', 3)
      poster(c, id, 360, 495, 507, 364, 22)
      labelCapsule(c, 360, 650, 280, 56, 'rgba(15, 28, 54, 0.80)', 'rgba(255, 255, 255, 0.45)', 2)
      text(c, dict.modes[id].name, 360, 650, 36, white, ink, 2.5, 250)
      text(c, g.dailyDone ? ui.dailyDone : ui.dailyFirst, 360, 744, 32, dark, undefined, 0, 538)
      text(c, dict.lobby.dailyCard.subtitle, 360, 796, 27, '#0284c7', undefined, 0, 499)
      u.button(
        'today',
        g.dailyDone ? ui.practise : dict.lobby.dailyCard.cta,
        360,
        884,
        416,
        98,
        'gold',
        '',
        true,
      )
      u.plain('share', g.simulated ? ui.copyChallenge : ui.challenge, 360, 1002, 360, 56, 27, 'dark')
      break
    }
    case 'single':
    case 'choose':
      choose(u)
      break
    case 'signin':
      signinPage(u, webgl)
      break
    case 'provinces':
    case 'rank':
      ranks(u)
      break
    case 'offline':
      offlinePage(u)
      break
    case 'link': {
      modal(u, ui.share, 319, 941)
      rect(c, 74, 434, 572, 324, 24, mist, rim, 2)
      const parts = g.sharedLink.match(/.{1,31}/g) ?? []
      parts.slice(0, 6).forEach((line, i) => text(c, line, 360, 477 + i * 47, 27, dark, undefined, 0, 540))
      u.button('back', ui.gotIt, 360, 836, 349, 86, 'blue')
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
    [radius, '#ffb800'],
    [radius + 18, '#1e293b'],
  ] as const) {
    c.fillStyle = paint
    c.beginPath()
    c.rect(-4600, -4200, 9200, 8800)
    c.moveTo(r, 0)
    c.arc(0, 0, r, 0, 2 * PI, true)
    c.fill('evenodd')
  }
  if (p < 0.42) paw(c, 0, 0, 55 * (1 - p * 2.2), '#fff8cc')
  c.restore()
}

export function paintLoading(c: Ctx, t: number) {
  const grad = c.createLinearGradient(0, 0, 0, 1280)
  grad.addColorStop(0, '#5bbcff')
  grad.addColorStop(0.55, '#bae6fd')
  grad.addColorStop(1, '#e8f4fc')
  cover(c, grad)
  if (images.ui_logo_title) {
    image(c, 'ui_logo_title', 360, 520 + sin(t * 3) * 6, 540, 286)
  } else {
    crown(c, 360, 468, 76 + sin(t * 4) * 5)
    viralText(c, dict.lobby.gameTitle, 360, 618, 64, '#ffffff', '#ffb800', 620, ink, 7)
  }
  labelCapsule(c, 360, 742, 310, 56, 'rgba(255, 255, 255, 0.90)', '#ffffff', 2.5)
  text(c, ui.load, 360, 742, 30, dark)
  health(c)
}

const uiSpring = new Spring(1)
export type BlitRect = { dx: number; dy: number; dw: number; dh: number }
export function renderView(
  c: Ctx,
  g: Game,
  view: Measure,
  pixels: number,
  engine?: WorldRenderer,
  skip = false,
  layered = false,
  blit?: BlitRect,
) {
  const { width, height, stretch } = view
  if (!g.ready) {
    paintLoading(c, g.now)
    return
  }
  let board: Board | undefined
  if (engine) {
    const scene = g.page === 'play' ? g.level.mode : g.page
    engine.ready(
      g.sceneToken,
      scene,
      view,
      g.quality,
      (k) => {
        k.skin = g.skin
        ;(k as Stage).theme = g.options.theme
        const route = g.page === 'home' || g.page === 'city' ? g.homeScene : g.level
        const season = seasonFor(route)
        k.dusk = [0.09, 0.38, 0.04, 1][season.index]
        return g.page === 'play' ? g.mode!.mount(k) : lobby(k, g)
      },
      g.options.theme,
    )
    board = engine.frame(
      g.age,
      g.frameDelta,
      pixels,
      g.fx.offset,
      skip,
      g.page === 'play' && (!!g.overlay || !!g.mode?.draft || g.adActive),
      layered,
    )
  }
  if (skip) return
  if (board) {
    if (!layered) {
      if (blit) {
        c.save()
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.drawImage(
          engine!.surface,
          0,
          0,
          engine!.surface.width,
          engine!.surface.height,
          blit.dx,
          blit.dy,
          blit.dw,
          blit.dh,
        )
        c.restore()
      } else {
        c.drawImage(engine!.surface, 360 - width * 0.5, 640 - height * 0.5, width, height)
      }
    }
  } else if (g.page !== 'play') flatHero(c, g)
  else cover(c, '#1e293b')
  g.refreshOffers()
  g.hotspots.length = 0
  const controls = new Interface(c, g)
  if (g.page === 'play' && g.mode) {
    const drafting = !!g.mode.draft
    try {
      if (!drafting) {
        // Gate HUD anchors already project through the latched camera. Other
        // modes draw directly from board coordinates, as does the FX layer.
        c.save()
        worldTransform(c, stretch, board && g.level.mode === 'gate' ? undefined : g.fx.offset)
        setLabelStretch(stretch)
        try {
          if (board) board.hud?.(c, g.age)
          else g.mode.lite(c, g.age)
        } finally {
          setLabelStretch(1)
          c.restore()
        }
        startHUD()
        try {
          c.save()
          worldTransform(c, stretch, g.fx.offset)
          setLabelStretch(stretch)
          try {
            g.fx.draw(c, width / stretch, height, board?.guard)
          } finally {
            setLabelStretch(1)
            c.restore()
          }
        } finally {
          g.hudCount = finishHUD()
        }
      } else {
        g.hudCount = 0
      }
    } finally {
      engine?.finishHUD?.()
    }
    if (drafting) breakthrough(controls, g.mode.draft!, g.mode.wave!)
    else progress(controls)
  } else {
    try {
      if (g.page === 'home') {
        if (g.overlay !== 'signin') home(controls, width, !!board)
      } else if (g.page === 'city') city(controls, !!board)
      else outcome(controls, !!board)
      g.fx.draw(c, width, height)
    } finally {
      engine?.finishHUD?.()
    }
  }
  dialogs(controls, !!board)
  if (g.toastEnd > g.now && g.toast && !g.adActive) {
    const s = uiSpring.step(clamp((g.toastEnd - g.now) * 6), min(0.034, g.frameDelta || 1 / 60))
    c.save()
    c.globalAlpha = clamp(s)
    const w = min(630, 74 + g.toast.length * 32)
    const toastY = g.overlay === 'signin' ? 1108 : 249
    labelCapsule(c, 360, toastY, w, 62, 'rgba(15, 28, 54, 0.92)', '#fde047', 2.4)
    text(c, g.toast, 360, toastY - 1, 31, white, ink, 2, w - 28)
    c.restore()
  }
  if (g.wipe > 0 && !g.overlay) iris(c, g.wipe, view)
}
