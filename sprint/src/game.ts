import { Turntable } from './core/toy'
import { campaign, daily, dayKey } from './campaign/director'
import { makeLevel, seasonFor } from './core/config'
import { dict, ui, fmt } from './core/copy'
import {
  modes,
  powers,
  type Level,
  type Mode,
  type ModeId,
  type Point,
  type Context,
  type Quality,
  type Pack,
  type Power,
} from './core/types'
import {
  REWARD_CAP,
  type Checkpoint,
  landmarks,
  type Options,
  type SaveDataV2,
  serialize,
  resetStats,
  restartsBoard,
} from './core/save'
import { JuiceController, ZeroConfirmInputBus } from './core/juice'
import { Spring } from './core/spring'
import { type InterstitialGate, type RewardGateV2, type Placement } from './core/ad-manager'
import { Telemetry } from './core/telemetry'
import { boosts, cityGift, collect, modeBuff, owe, reward, upgrade, cost } from './meta/cat-city'
import { card, codes, parseEntry } from './meta/province-rank'
import { signin, canWear, equipped, nextGift } from './meta/signin-skins'
import type { Platform } from './world/assets'
export { parseEntry }
export type Page = 'home' | 'city' | 'play' | 'won' | 'lost'
export type Dialog =
  | ''
  | 'pause'
  | 'settings'
  | 'single'
  | 'daily'
  | 'signin'
  | 'choose'
  | 'rank'
  | 'provinces'
  | 'offline'
  | 'loading'
  | 'loadError'
  | 'help'
  | 'link'
type Offer = 'charged' | 'stock' | 'video' | 'wait' | undefined
export type Hotspot = { id: string; x: number; y: number; w: number; h: number; offer?: Offer }
export type Port = {
  readonly host: Platform
  readonly ads: RewardGateV2
  readonly interstitial: InterstitialGate
  readonly telemetry: Telemetry
  readonly clock: () => number
  save: (json: string) => boolean
  enter: (mode: ModeId | 'home') => Promise<Pack | void>
  audio: (id: string, combo?: number, pan?: number) => void
  tempo?: (value: number) => void
  music: (id: ModeId | 'home') => void
  soundSettings: (options: Options) => void
  buzz: (tier: 1 | 2 | 3) => void
  heartbeat: (n: number) => void
  suspend: (on: boolean) => void
  share: (details: { title: string; query: string }) => Promise<string>
}
const empty = { fish: 0, crowns: 0, extra: 0 }
export class Game {
  page: Page = 'home'
  overlay: Dialog = ''
  previous: Dialog = ''
  level: Level
  mode?: Mode
  context?: Context
  readonly fx: JuiceController
  hudCount = 0
  age = 0
  now = 0
  gameTime = 0
  frameDelta = 0
  overlayTime = 0
  toast = ''
  toastEnd = 0
  hotspots: Hotspot[] = []
  private press?: Hotspot
  private holding = false
  private bus = new ZeroConfirmInputBus()
  private epoch = 0
  private factory?: Pack
  private pending?: Level
  private resumeAfterLoad?: Checkpoint
  private guardSave = false
  private fromLink = false
  private running = false
  private progressSent = false

  private autoRank = false
  private checkpointIn = 0
  private used = 0
  private lastEarned = 0
  private finalHit = 0
  private signNudge = false
  private disposed = false
  townTime = -10
  private epochAds = 0
  private currentLoad?: Promise<void>
  ready = false
  lowMemory = false
  unlocked = 0
  award = empty
  triple = false
  revived = false
  readonly toy = new Turntable()
  // A temporary diorama on the home page. Never enters saves, scoring, the
  // advertising flow, mode factories or the campaign progression.
  tour?: Level
  tourLights = false
  tourGlow = 0
  get homeScene() {
    return this.tour ?? this.campaign
  }
  private changeTour(choice?: Level) {
    this.tour = choice
    this.hotspots.length = 0
    this.gestureAt = -10
    this.heroX = 360
    this.cancel()
    this.fx.reset()
    if (!choice) {
      this.tourLights = false
      this.tourGlow = 0
    }
  }
  heroX = 360
  gestureCount = 0
  gestureAt = -8
  selected = 0
  stamp = new Spring(0.16)
  wink = new Spring()
  tap = new Spring()
  lastButton = ''
  wipe = 0
  actionCount = 0
  detail: ModeId = 'gate'
  choice = 1
  sharedLink = ''
  quality: Quality
  originalTier: Quality
  setDefaultTier(tier: Quality) {
    this.originalTier = tier
  }
  constructor(
    readonly save: SaveDataV2,
    readonly port: Port,
    initial: Quality = 'high',
  ) {
    this.originalTier = initial
    this.quality = save.options.quality === 'auto' ? initial : save.options.quality
    this.level = campaign(save.campaignStage)
    this.fx = new JuiceController({
      sound: (id, n, pan) => port.audio(id, n, pan),
      danger: (n) => port.heartbeat(n),
      reduce: () => this.options.reduce,
      quality: () => this.quality,
      silent: () => !this.options.sound,
      buzz: (tier) => {
        if (this.options.vibrate) port.buzz(tier)
      },
    })
    resetStats(save, port.clock())
    port.soundSettings(this.options)
  }
  get options() {
    return this.save.options
  }
  get campaign() {
    return campaign(this.save.campaignStage)
  }
  get daily() {
    return daily(dayKey(this.port.clock()))
  }
  get dailyDone() {
    return this.save.daily.cleared && this.save.daily.lastDate === dayKey(this.port.clock())
  }
  get adActive() {
    return this.port.ads.active
  }
  get simulated() {
    return this.port.ads.demo
  }
  get touched() {
    return this.running
  }
  get pressed() {
    return this.press?.id || ''
  }
  get atGate() {
    return this.mode && this.level.mode === 'gate' && this.page === 'play'
  }
  get hint() {
    return ui[this.level.mode + 'Hint']
  }
  previewSkin?: number
  offlineQuote = 0
  private readonly previewIdentity = { portrait: true }
  private advancing = false
  private adDay = -1
  refreshOffers() {
    const now = this.port.clock(),
      day = Math.floor((now + 28_800_000) / 86_400_000)
    if (day === this.adDay) return
    resetStats(this.save, now)
    this.adDay = day
  }
  offer(id: string): Offer {
    if (id.startsWith('power:')) {
      if (id === 'power:smash' && this.mode?.charge === 1) return 'charged'
      if (this.save.powerUps[id.slice(6) as Power] > 0) return 'stock'
    } else if (!['revive', 'triple', 'collect:triple', 'draft:all', 'draft:reroll'].includes(id)) return
    return this.mayUseAd ? 'video' : 'wait'
  }
  get mayUseAd() {
    return this.port.ads.available && this.save.adStats.rewardToday < REWARD_CAP
  }
  get hasSaved() {
    const cp = this.save.checkpoint
    return (
      !!cp &&
      !this.guardSave &&
      cp.level.mode === this.level.mode &&
      cp.level.channel === this.level.channel &&
      cp.level.seed === this.level.seed
    )
  }
  get noPayout() {
    if (this.level.channel !== 'daily') return ui.practiceDone
    return this.daily.seed === this.level.seed ? ui.dailyDone : ui.newDay
  }
  get retainingCampaign() {
    return this.guardSave && this.save.checkpoint?.level.channel === 'campaign'
  }
  get practice() {
    return (
      this.level.channel === 'campaign' && this.level.stage !== this.save.campaignStage && this.page !== 'won'
    )
  }
  get record() {
    return { mode_id: this.level.mode, stage: this.level.stage, channel: this.level.channel }
  }
  get quickLink() {
    return card(this.overlay === 'daily' ? this.daily : this.level, this.page, this.save.streak)
  }
  private homeKey: { hall: number; theme: string } = { hall: 0, theme: 'vinyl' }
  get sceneToken() {
    if (this.page === 'home') {
      if (this.overlay === 'signin') return this.previewIdentity
      if (this.tour) return this.tour
      if (this.homeKey.hall !== this.save.campaignStage || this.homeKey.theme !== this.options.theme)
        this.homeKey = { hall: this.save.campaignStage, theme: this.options.theme }
      return this.homeKey
    }
    return this.page === 'play' ? this.mode : this.page
  }
  get skin() {
    return equipped(this.save, this.port.clock())
  }
  get opened() {
    return this.currentLoad
  }
  async boot(entry?: Level) {
    const boot = this.port.clock()
    if (entry) {
      await this.begin(entry, undefined, true)
    } else {
      await this.loadHome()
    }
    if (this.disposed) return
    this.ready = true
    this.port.telemetry.emit('boot_perf', {
      tier: this.quality,
      ms_total: this.port.clock() - boot,
      entry_mode: entry?.mode ?? 'home',
    })
    const gift = cityGift(this.save, this.port.clock())
    if (gift) this.notify(ui.cityDay + ' +' + (this.save.city.levels.palace < 5 ? 1 : 2))
    if (
      !entry &&
      owe(this.save, this.port.clock()) > 0 &&
      (this.port.clock() - this.save.city.lastCollectAt >= 600000 ||
        dayKey(boot) > dayKey(this.save.city.lastCollectAt))
    )
      this.dialog('offline')
    this.persist()
  }
  private async loadHome() {
    const serial = ++this.epoch
    try {
      await this.port.enter('home')
    } catch {}
    if (this.disposed || serial !== this.epoch) return
    this.port.music('home')
  }
  notify(msg: string, seconds = 1.57) {
    this.toast = msg
    this.toastEnd = this.now + seconds
  }
  private persist() {
    if (!this.port.save(serialize(this.save)) && !this.signNudge) {
      this.notify(dict.system.memoryOnlySave, 3)
      this.signNudge = true
    }
  }
  checkpoint() {
    if (
      this.page !== 'play' ||
      this.mode?.status !== 'playing' ||
      !this.running ||
      this.practice ||
      this.guardSave
    )
      return
    try {
      const state = this.mode.save()
      if (state && JSON.stringify(state).length < 49152) {
        this.save.checkpoint = {
          level: this.level,
          state,
          elapsed: Math.round(this.gameTime * 1000),
          used: this.used,
          revived: this.revived,
        }
        this.persist()
      }
    } catch {
      this.notify(dict.system.memoryOnlySave)
    }
  }
  private markPlaying() {
    if (this.running) return
    this.running = true
    this.save.runs++
    this.port.telemetry.emit('stage_start', {
      ...this.record,
      diff: this.level.difficulty,
      attempt: this.save.runs,
    })
    this.persist()
  }
  private setPage(page: Page, transition = true) {
    if (this.tour) this.changeTour()
    this.port.tempo?.(1)
    this.page = page
    this.gestureAt = -10
    this.previewSkin = undefined
    this.age = 0
    this.overlay = ''
    this.previous = ''
    this.overlayTime = 0
    this.toastEnd = 0
    this.cancel()
    this.wipe = transition && !this.options.reduce ? 0.26 : 0
    this.hotspots = []
    this.stamp.reset(this.options.reduce ? 1 : 0.08)
    this.fx.reset()
  }
  dialog(name: Dialog, from: Dialog = '') {
    this.cancel()
    this.previewSkin = undefined
    this.offlineQuote = name === 'offline' ? owe(this.save, this.port.clock()) : 0
    this.overlay = name
    this.previous = from
    this.overlayTime = 0
    this.hotspots = []
    if (name === 'offline' && this.mayUseAd)
      this.port.telemetry.emit('ad_offer', { ...this.record, placement: 'offline' })
    if (this.page === 'play') this.port.suspend(!!name)
  }
  async begin(level: Level, cp?: Checkpoint, external = false) {
    if (this.disposed || this.adActive) return
    this.cancel()
    const serial = ++this.epoch,
      then = this.port.clock()
    const saved = this.save.checkpoint
    const match =
      saved &&
      saved.level.mode === level.mode &&
      saved.level.channel === level.channel &&
      saved.level.seed === level.seed
    if (external && match && !cp) cp = saved
    this.pending = level
    this.resumeAfterLoad = cp
    this.fromLink = external
    this.bus.clear()
    this.dialog('loading')
    try {
      const pack = await this.port.enter(level.mode)
      if (!pack || this.disposed || this.epoch !== serial) return
      this.port.telemetry.emit('subpkg_load', {
        pkg_name: level.mode,
        ok: true,
        ms_cost: this.port.clock() - then,
        preload: false,
      })
      const town = this.save.city.levels,
        regular = level.channel !== 'daily'
      const ctx: Context = {
        level,
        copy: dict.modes[level.mode],
        ui,
        fx: this.fx,
        quality: this.quality,
        theme: this.options.theme,
        reduce: this.options.reduce,
        skin: this.skin,
        buff: regular ? modeBuff(this.save, level.mode) : 0,
        boosts: regular ? boosts(this.save) : undefined,
        kitchen: regular ? town.kitchen : 0,
        barracks: regular ? town.barracks : 0,
        saved: cp?.state,
      }
      let next: Mode | undefined
      const resuming = !!cp
      if (cp && restartsBoard(cp)) ctx.saved = undefined
      try {
        if (!cp || ctx.saved) next = pack.create(ctx)
      } catch (e) {
        if (!ctx.saved) throw e
        ctx.restored = false
      }
      if (cp && !ctx.restored) {
        // A failed replay may have touched transient animation fields. Start
        // with a fresh instance and keep the same stage and account.
        next?.dispose?.()
        ctx.saved = undefined
        cp = undefined
        next = pack.create(ctx)
      }
      if (!next) throw Error('Mode unavailable')
      this.mode?.dispose?.()
      this.mode = next
      this.context = ctx
      this.level = level
      this.factory = pack
      // A share or a side trip may not silently destroy a campaign save.
      // The one-slot contract gives the campaign priority over free play.
      this.guardSave =
        !!saved &&
        !match &&
        (external || (saved.level.channel === 'campaign' && level.channel !== 'campaign'))
      this.running = !!cp
      this.revived = cp?.revived ?? false
      this.used = cp?.used ?? 0
      this.progressSent = this.running && next.progress >= 0.75
      this.gameTime = (cp?.elapsed || 0) / 1000
      this.checkpointIn = this.gameTime + 0.6
      this.triple = false
      this.award = empty
      this.autoRank = false
      this.unlocked = 0
      this.setPage('play', false)
      if (!cp && match && (!external || resuming) && !this.practice) delete this.save.checkpoint
      if (resuming && !cp) this.notify(dict.system.boardChanged, 2.5)
      this.port.suspend(false)
      this.port.music(level.mode)
      if (!cp && !resuming) {
        const voices = dict.modes[level.mode].enterTaunts
        this.fx.pop(360, 176, voices[level.seed % voices.length], '#fff76b')
      }
      if (cp) this.dialog('pause')
      else
        this.bus.flush(
          this.now * 1000,
          (p) => this.down(p),
          (p) => this.up(p),
        )
      if (!cp && !this.practice) this.persist()
      if (!cp && level.mode === 'gate' && (this.ready || resuming) && !this.holding) {
        this.markPlaying()
        next.down({ x: 360, y: 812 })
        next.up({ x: 360, y: 812 })
      }
      if (this.mayUseAd && powers.some((p) => this.save.powerUps[p] === 0))
        this.port.telemetry.emit('ad_offer', { ...this.record, placement: 'power' })
      this.pending = undefined
      this.resumeAfterLoad = undefined
      this.fromLink = false
    } catch (e) {
      if (serial !== this.epoch || this.disposed) return
      this.port.telemetry.emit('subpkg_load', {
        pkg_name: level.mode,
        ok: false,
        ms_cost: this.port.clock() - then,
        preload: false,
      })
      console.warn('Stage load failed', e)
      this.dialog('loadError')
    }
  }
  private continueRoute() {
    const level = this.campaign,
      saved = this.save.checkpoint
    const resume = saved?.level.channel === 'campaign' && saved.level.seed === level.seed
    this.start(level, resume ? saved : undefined)
  }
  private start(level: Level, cp?: Checkpoint) {
    this.currentLoad = this.begin(level, cp)
  }
  home() {
    if (this.disposed) return
    this.checkpoint()
    this.epoch++
    this.epochAds++
    this.guardSave = false
    this.mode?.dispose?.()
    this.mode = undefined
    this.context = undefined
    this.factory = undefined
    this.bus.clear()
    this.pending = undefined
    this.resumeAfterLoad = undefined
    this.fromLink = false
    this.setPage('home')
    this.port.suspend(false)
    this.port.music('home')
    this.currentLoad = this.loadHome()
  }
  private finish() {
    const m = this.mode!
    const won = m.status === 'won'
    const level = this.level
    if (!this.practice && this.hasSaved) delete this.save.checkpoint
    this.port.telemetry.emit('stage_end', {
      ...this.record,
      outcome: m.status,
      sec_elapsed: +this.gameTime.toFixed(2),
      progress_pct: Math.round(m.progress * 100),
      used_powerups: this.used,
      revived: this.revived,
    })
    this.setPage(won ? 'won' : 'lost', false)
    this.lastEarned = 0
    this.finalHit = 0
    if (won) {
      const value = level.mode === 'gate' ? (m.bonus ?? 0) : 0
      const regular = level.channel === 'campaign' && level.stage === this.save.campaignStage
      this.award = reward(this.save, level, value, this.port.clock(), m.wave)
      if (level.channel === 'daily' && this.daily.seed === level.seed && this.dailyDone)
        this.save.daily.bestScore = Math.max(this.save.daily.bestScore, m.score)
      this.autoRank = regular && level.stage === 2 && !this.save.province && !this.save.askedRank
      this.fx.sound('win_emperor_3hit')
      this.fx.hit(360, 462, 3, '#fff036')
    } else {
      this.save.streak = 0
      this.fx.sound('cat_nearmiss_sigh')
      this.fx.hit(360, 381, 3, '#ff2143')
    }
    if (this.mayUseAd && (won ? this.award.extra > 0 : !this.revived))
      this.port.telemetry.emit('ad_offer', { ...this.record, placement: won ? 'triple' : 'revive' })
    this.persist()
  }
  private async rewarded(place: Placement, ok: () => void) {
    if (this.adActive || this.disposed) return
    resetStats(this.save, this.port.clock())
    this.port.telemetry.emit('ad_click', { placement: place, ...this.record, ad_ready: this.mayUseAd })
    if (!this.mayUseAd) {
      this.notify(ui.noVideo)
      return
    }
    const owner = ++this.epochAds
    this.cancel()
    this.port.suspend(true)
    const result = await this.port.ads.play(place)
    if (this.disposed || owner !== this.epochAds) return
    this.port.suspend(false)
    this.port.telemetry.emit('ad_result', { ...this.record, placement: place, result })
    if (result === 'earned') {
      this.refreshOffers()
      this.save.adStats.rewardToday++
      this.save.adStats.lastRewardAt = this.port.clock()
      ok()
      if (this.save.adStats.rewardToday === 12) this.notify(dict.powerUpBadges.lucky)
      this.persist()
    } else this.notify(result === 'skipped' ? dict.system.adClosedEarly : ui.noVideo)
  }
  private power(id: Power, videoConsent: boolean) {
    const mode = this.mode
    if (!mode || this.page !== 'play' || this.overlay || this.adActive) return
    const stock = this.save.powerUps
    if (mode.canUse && !mode.canUse(id)) {
      this.notify(ui.busy, 0.82)
      return
    }
    const act = (source: string) => {
      if (this.mode !== mode || this.page !== 'play' || !mode.use(id)) {
        if (source === 'ad') stock[id]++
        this.notify(ui.busy, 0.82)
        return
      }
      if (source === 'stock') stock[id]--
      this.markPlaying()
      this.used++
      this.fx.sound('powerup_epic_drop')
      this.fx.hit(360, 671, 3, '#fff523', this.level.mode === 'gate' ? 0 : undefined)
      this.fx.pop(360, 527, dict.modes[this.level.mode].powerUps[id].castShout, '#ffdc16')
      this.port.telemetry.emit('powerup_use', {
        ...this.record,
        powerup_id: id,
        source,
        progress_pct: Math.round(mode.progress * 100),
      })
      this.checkpoint()
      this.persist()
    }
    resetStats(this.save, this.port.clock())
    if (this.offer('power:' + id) === 'charged') act('charge')
    else if (stock[id] > 0) act('stock')
    else if (!this.mayUseAd)
      this.notify(this.save.adStats.rewardToday >= REWARD_CAP ? dict.powerUpBadges.limit : ui.noVideo)
    else if (videoConsent)
      void this.rewarded(id === 'smash' && mode.charge !== undefined ? 'ultimate' : 'power', () => act('ad'))
  }
  private pickCard(param: string, videoConsent: boolean) {
    const run = this.mode
    if (!run?.draft || this.overlay || this.page !== 'play') return
    const wave = run.wave
    const apply = (choice: import('./modes/gate').Choice) => {
      if (this.mode !== run || run.wave !== wave || !run.choose?.(choice)) return
      this.cancel()
      this.hotspots.length = 0
      if (run.status === 'won') {
        this.finish()
        return
      }
      this.fx.sound(choice === 'reroll' ? 'ui_tap_crisp' : 'powerup_epic_drop')
      if (choice !== 'reroll') this.fx.rush()
      this.checkpoint()
    }
    if (param === 'bank') apply('bank')
    else if (/^[012]$/.test(param)) apply(+param)
    else if (videoConsent && (param === 'reroll' || param === 'all'))
      void this.rewarded(param === 'all' ? 'draft-all' : 'draft-reroll', () => apply(param))
  }
  revive(videoConsent = false) {
    if (this.page !== 'lost' || this.revived) return
    const renew = () => {
      if (!this.mode?.revive()) return
      this.revived = true
      this.setPage('play', false)
      this.fx.sound('cat_charge_miao')
      this.fx.pop(360, 580, ui.revived)
      this.port.music(this.level.mode)
      this.checkpoint()
    }
    if (videoConsent) void this.rewarded('revive', renew)
    else if (!this.mayUseAd)
      this.notify(this.save.adStats.rewardToday >= REWARD_CAP ? dict.powerUpBadges.limit : ui.noVideo)
  }
  private gotoNext() {
    if (this.level.channel === 'campaign') this.continueRoute()
    else this.start(makeLevel(this.level.mode, this.level.index + 1))
  }
  private advanceAfterWin() {
    const gate = this.port.interstitial,
      now = this.port.clock(),
      level = this.level
    const eligible = gate.eligible(this.save, level.stage, now)
    const record = this.record
    const shown = gate.tryShow(this.save, level.stage, now).then((result) => {
      this.port.telemetry.emit('interstitial_try', { ...record, result })
      if (result === 'shown') this.persist()
    })
    if (!eligible) {
      this.gotoNext()
      return
    }
    // Keep the playable scene suspended until the platform closes a real ad.
    this.advancing = true
    this.port.suspend(true)
    this.currentLoad = shown
      .finally(() => {
        this.advancing = false
        if (!this.disposed) this.port.suspend(false)
      })
      .then(async () => {
        if (this.disposed || this.page !== 'won' || this.level !== level) return
        this.gotoNext()
        await this.opened
      })
  }
  private setOptions(id: string) {
    if (id === 'quality') {
      const values = ['auto', 'high', 'med', 'low'] as const
      const q = (this.options.quality = values[(values.indexOf(this.options.quality) + 1) % values.length])
      this.quality = q === 'auto' ? this.originalTier : q
    } else if (id === 'theme') {
      this.options.theme = this.options.theme === 'vinyl' ? 'seasonal' : 'vinyl'
    } else if (['sound', 'music', 'reduce', 'vibrate'].includes(id)) {
      const k = id as 'sound' | 'music' | 'reduce' | 'vibrate'
      this.options[k] = !this.options[k]
    }
    if (this.context) {
      this.context.reduce = this.options.reduce
      this.context.theme = this.options.theme
      if (this.context.quality !== this.quality) this.remount(this.quality)
    }
    this.port.soundSettings(this.options)
    this.persist()
  }
  private remount(tier: Quality) {
    if (!this.context || !this.mode) return
    const ctx = this.context
    ctx.quality = tier
    // Rebuild pressure simulations with the correct rock/particle budget.
    // Never replace the terminal object: it owns the revive transaction.
    if (
      this.page === 'play' &&
      (this.level.mode === 'rescue' || this.level.mode === 'harvest') &&
      this.factory
    ) {
      const snapshot = this.mode.save()
      const nextCtx: Context = { ...ctx, saved: snapshot, restored: false }
      const next = this.factory.create(nextCtx)
      nextCtx.saved = undefined
      if (nextCtx.restored) {
        this.context = nextCtx
        this.mode.dispose?.()
        this.mode = next
      } else {
        next.dispose?.()
      }
    }
  }
  fallbackQuality(q: Quality) {
    if (this.disposed) return
    this.quality = q
    if (this.options.quality !== 'auto' && this.options.quality !== q) {
      this.options.quality = q
      this.persist()
    }
    this.remount(q)
  }
  memoryWarning(level: number) {
    this.port.telemetry.emit('mem_warning', { ...this.record, tier_before: this.quality, level })
    this.quality = 'low'
    this.lowMemory = true
    this.remount('low')
    this.notify(dict.system.liteModeFallback)
  }
  activate(id: string, videoConsent = false) {
    this.refreshOffers()
    if (this.disposed || this.advancing || !id) return
    if (this.adActive) {
      if (id === 'cancelad') this.port.ads.cancel()
      return
    }
    const [act, param] = id.split(':')
    if (this.mode?.draft && !this.overlay && !['draft', 'pause', 'back', 'home'].includes(act)) return
    this.lastButton = id
    this.tap.reset(-0.075)
    this.tap.kick(3.92)
    this.actionCount++
    if (act !== 'hero' && act !== 'power') this.fx.sound('ui_tap_crisp')
    switch (act) {
      case 'go': {
        const cp = this.save.checkpoint
        if (cp) this.start(cp.level, cp)
        else this.continueRoute()
        break
      }
      case 'main':
        this.continueRoute()
        break
      case 'resume':
        this.dialog('')
        break
      case 'retry':
        this.start(this.level)
        break
      case 'reload':
        this.currentLoad = this.begin(this.pending ?? this.campaign, this.resumeAfterLoad, this.fromLink)
        break
      case 'home':
        this.home()
        break
      case 'pause':
        if (this.page === 'play') {
          this.checkpoint()
          this.dialog('pause')
        }
        break
      case 'back':
        this.back()
        break
      case 'help':
        this.dialog('help', this.overlay)
        break
      case 'option':
        this.setOptions(param)
        break
      case 'settings':
        this.dialog('settings', this.overlay)
        break
      case 'draft':
        this.pickCard(param, videoConsent)
        break
      case 'power':
        if (powers.includes(param as Power)) this.power(param as Power, videoConsent)
        break
      case 'revive':
        this.revive(videoConsent)
        break
      case 'next':
        if (this.page !== 'won') break
        if (this.autoRank) {
          this.autoRank = false
          this.save.askedRank = true
          this.persist()
          this.dialog('provinces')
          break
        }
        if (this.level.channel === 'daily') {
          this.home()
          break
        }
        if (this.triple) {
          this.gotoNext()
          break
        }
        this.advanceAfterWin()

        break
      case 'triple':
        if (videoConsent && this.page === 'won' && !this.triple && this.award.extra > 0) {
          void this.rewarded('triple', () => {
            if (this.triple) return
            this.triple = true
            this.save.fishCoins += this.award.extra
            this.fx.sound('coin_shower_burst')
            this.fx.hit(360, 820, 3)
            this.fx.pop(360, 812, '+' + this.award.extra)
            this.notify(ui.reward)
          })
        }
        break
      case 'tour': {
        if (this.page !== 'home' || this.overlay) break
        const chapter = param === undefined ? seasonFor(this.campaign).index : Number(param)
        if (Number.isInteger(chapter) && chapter >= 0 && chapter < 4) {
          this.changeTour(campaign(5 * chapter + 1))
          this.fx.sound('combo_chime_c5', chapter + 1)
        }
        break
      }
      case 'lantern': {
        if (this.page !== 'home' || !this.tour || this.overlay) break
        this.tourLights = !this.tourLights
        if (this.tourLights) {
          this.fx.sound('combo_chime_c5', 5)
          this.wink.kick(3.7)
        }
        break
      }
      case 'hero': {
        this.gestureCount++
        this.gestureAt = this.age
        this.wink.kick(8)
        this.fx.sound(
          ['cat_charge_miao', 'cat_smirk_heh', 'cat_jackpot_purr', 'cat_angry_hiss'][this.gestureCount % 4],
        )
        this.fx.hit(this.heroX, 553, 2, '#ffdc34')
        this.fx.pop(
          this.heroX + 9,
          468,
          [ui.shoutA, ui.shoutB, ui.shoutC, ui.shoutD][this.gestureCount % 4],
          '#ffd021',
          this.heroX,
        )
        break
      }
      case 'menu':
        this.dialog('single')
        break
      case 'free':
        if (modes.includes(param as ModeId))
          this.start(makeLevel(param as ModeId, this.save.endlessLevel[param as ModeId]))
        break
      case 'choose': {
        if (!modes.includes(param as ModeId)) break
        this.detail = param as ModeId
        this.choice = this.save.endlessLevel[this.detail]
        this.dialog('choose', 'single')
        break
      }
      case 'adjust':
        this.choice = Math.max(1, Math.min(1000000, this.choice + Number(param)))
        break
      case 'picked':
        this.start(makeLevel(this.detail, this.choice))
        break
      case 'daily':
        this.dialog('daily')
        break
      case 'today':
        this.start(this.daily)
        break
      case 'city':
        this.setPage('city')
        break
      case 'select':
        this.selected = Math.min(5, Math.max(0, Number(param)))
        this.fx.sound('combo_chime_c5', this.selected + 1)
        break
      case 'build': {
        const i = this.selected,
          t = this.port.clock(),
          price = cost(this.save, i),
          kind = landmarks[i],
          action = upgrade(this.save, kind, t)
        if (action) {
          this.fx.sound('coin_shower_burst', this.save.city.levels[kind])
          this.fx.hit(174 + (i % 3) * 184, 380 + Math.floor(i / 3) * 290, 3)
          this.unlocked++
          this.townTime = this.age
          this.port.telemetry.emit('city_upgrade', {
            landmark_id: kind,
            new_level: this.save.city.levels[kind],
            fish_spent: action,
          })
          this.notify(dict.catCity.landmarks[kind].upgradeDanmaku[this.save.city.levels[kind] % 3])
          this.persist()
        } else
          this.notify(
            price > this.save.fishCoins ? fmt(ui.nextCost, { n: price - this.save.fishCoins }) : ui.notOpen,
          )
        break
      }
      case 'offline':
        this.dialog('offline')
        break
      case 'collect': {
        if (this.overlay !== 'offline' || this.offlineQuote <= 0) break
        const quote = this.offlineQuote
        const act = () => {
          const hours = Math.max(0, (this.port.clock() - this.save.city.lastCollectAt) / 3600000)
          const n = collect(this.save, param === 'triple', this.port.clock(), quote)
          if (n) {
            this.port.telemetry.emit('offline_claim', {
              hours_away: hours,
              base_fish: param === 'triple' ? n / 3 : n,
              multiplied_ad: param === 'triple' ? 1 : 0,
            })
            this.fx.sound('coin_shower_burst')
            this.fx.pop(360, 518, '+' + n)
            this.persist()
          }
          this.dialog('')
        }
        if (param === 'triple') {
          if (videoConsent) void this.rewarded('offline', act)
        } else act()
        break
      }
      case 'signin':
        this.dialog('signin')
        break
      case 'preview':
        if (this.overlay === 'signin' && [0, 2, 3, 5, 7].includes(Number(param)))
          this.previewSkin = Number(param)
        break
      case 'gift': {
        const info = nextGift(this.save, this.port.clock())
        if (this.overlay === 'signin' && signin(this.save, this.port.clock())) {
          this.previewSkin = undefined
          this.fx.sound('coin_shower_burst')
          this.fx.hit(360, 611, 3)
          this.notify(info.quip)
          this.persist()
        }
        break
      }
      case 'wear':
        if (this.overlay === 'signin' && canWear(this.save, Number(param), this.port.clock())) {
          this.previewSkin = undefined
          this.save.skins.equipped = Number(param)
          this.notify(ui.skinActive)
          this.persist()
        }
        break
      case 'rank':
        this.dialog(this.save.province ? 'rank' : 'provinces')
        break
      case 'pick':
        this.dialog('provinces', 'rank')
        break
      case 'province':
        if (codes.includes(param)) {
          this.save.province = param
          this.persist()
          this.fx.sound('combo_chime_c5', 4)
          if (this.page === 'won') this.continueRoute()
          else this.dialog('rank')
        }
        break
      case 'share':
        void this.share()
        break
    }
  }
  private async share() {
    const level = this.overlay === 'daily' ? this.daily : this.level
    this.port.telemetry.emit('share_trigger', {
      ...this.record,
      card_type: level.channel === 'daily' ? 'daily' : 'challenge',
    })
    const result = await this.port.share(card(level, this.page, this.save.streak))
    if (this.disposed) return
    if (result === 'ok') this.notify(ui.copyOK)
    else if (result === 'native') this.notify(ui.sent)
    else if (result) {
      this.sharedLink = result
      this.dialog('link', this.overlay)
    } else this.notify(ui.copyFail)
  }
  back() {
    if (this.advancing) return
    if (this.adActive) {
      this.port.ads.cancel()
      return
    }
    if (this.overlay === 'provinces' && this.page === 'won') {
      this.continueRoute()
      return
    }
    if (this.overlay === 'loading' || this.overlay === 'loadError') {
      this.home()
      return
    }
    if (this.overlay) {
      this.dialog(this.previous)
      return
    }
    if (this.page === 'play') {
      this.activate('pause')
      return
    }
    if (this.page !== 'home') this.home()
    else if (this.tour) this.changeTour()
    else this.dialog('settings')
  }
  zone(p: Point) {
    for (let i = this.hotspots.length - 1; i >= 0; i--) {
      const h = this.hotspots[i]
      if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h
    }
  }
  down(p: Point, world = p) {
    if (this.disposed || this.advancing) return
    this.refreshOffers()
    const spot = this.zone(p)
    if (spot) {
      if (spot.id === 'hero' && this.page === 'home' && !this.overlay) {
        this.toy.down(p, this.now, spot.w)
        this.heroX = spot.x + spot.w * 0.5
      }
      if (spot.offer !== this.offer(spot.id)) return
      // Stock is immediate. A real or simulated video requires a release
      // inside the same explicitly marked button, so sliding past cannot open it.
      if (spot.id.startsWith('power:') && (spot.offer === 'stock' || spot.offer === 'charged'))
        this.activate(spot.id)
      else this.press = spot
      return
    }
    if (this.overlay === 'loading') {
      this.bus.down(world, this.now * 1000)
      return
    }
    if (
      this.page !== 'play' ||
      !this.mode ||
      this.overlay ||
      this.adActive ||
      this.mode.draft ||
      p.y < 102 ||
      (p.y > 1083 && (this.mode.charge === undefined || p.x < 302 || p.x > 502))
    )
      return
    this.markPlaying()
    this.holding = true
    this.bus.down(world, this.now * 1000, (q) => this.mode!.down(q))
  }
  move(p: Point, world = p) {
    if (this.press?.id === 'hero' && this.toy.active) {
      if (this.toy.move(p, this.now)) this.fx.sound('cat_jackpot_purr')
      return
    }
    if (this.press) {
      const target = this.zone(p)
      if (target?.id !== this.press.id || target?.offer !== this.press.offer) this.press = undefined
    }
    if (this.holding && !this.overlay && !this.adActive) this.mode?.move(world)
  }
  up(p: Point, world = p) {
    const item = this.press
    this.press = undefined
    if (item?.id === 'hero' && this.toy.active) {
      this.toy.move(p, this.now)
      if (this.toy.up(this.now, this.options.reduce)) {
        this.wink.kick(3.2)
        this.fx.sound('combo_chime_c5', 5)
        return
      }
    }
    if (this.overlay === 'loading') this.bus.release(world)
    this.refreshOffers()
    const target = this.zone(p)
    if (item && item.id === target?.id && item.offer === target.offer && item.offer === this.offer(item.id)) {
      this.activate(item.id, item.offer === 'video')
      return
    }
    if (this.holding && this.mode && !this.overlay && !this.adActive) this.mode.up(world)
    this.holding = false
  }
  cancel() {
    this.toy.cancel()
    this.press = undefined
    if (this.holding) this.mode?.cancel()
    this.holding = false
  }
  pauseOnHide() {
    this.cancel()
    if (!this.overlay && !this.adActive && this.page === 'play') {
      this.checkpoint()
      this.dialog('pause')
    }
  }
  entry(q: any) {
    const level = parseEntry(q, this.port.clock())
    if (level && !this.adActive && this.page === 'home' && !this.overlay)
      this.currentLoad = this.begin(level, undefined, true)
  }
  get rolled() {
    return (
      Math.round(this.award.fish * Math.min(1, Math.max(0, (this.age - 0.53) / 0.75)) ** 0.62) +
      (this.triple ? this.award.extra : 0)
    )
  }
  tick(dt: number, auto = false) {
    this.now += dt
    if (this.page === 'home') {
      this.toy.step(dt, this.options.reduce)
      if (this.tour) {
        const target = Number(this.tourLights)
        this.tourGlow = this.options.reduce
          ? target
          : Math.max(0, Math.min(1, this.tourGlow + dt * (target ? 0.527 : -0.908)))
      }
    }
    this.frameDelta = 0
    if (this.adActive) {
      this.port.ads.tick(dt)
      return
    }
    this.overlayTime += dt
    this.tap.step(this.press ? -0.052 : 0, dt, 'uiBtnPress')
    if (this.overlay && this.page === 'play') return
    this.wipe = Math.max(0, this.wipe - dt)
    if (this.page === 'play' && this.mode?.draft) {
      if (auto) this.pickCard('bank', false)
      return
    }
    this.fx.warning =
      this.page === 'play' && this.level.mode === 'gate' && !!(this.mode as { warning?: boolean })?.warning
    const effective = this.fx.tick(dt)
    this.wink.step(0, dt, 'charSquash')
    this.stamp.step(1, dt, 'modalSlam')
    this.frameDelta = effective
    this.age += effective
    if (this.page === 'play' && this.mode) {
      if (auto) {
        this.markPlaying()
        this.mode.pilot()
      }
      const trial = this.mode.trialRemaining ?? 0,
        upsell = this.mode.trialOffer
      if (effective > 0) this.mode.update(effective)
      if (this.level.mode === 'gate') this.port.tempo?.(this.mode.accelerate ? 1.07 : 1)
      if (this.mode.draft) {
        this.cancel()
        this.hotspots.length = 0
        this.checkpoint()
        if (this.mayUseAd)
          for (const placement of ['draft-all', 'draft-reroll'])
            this.port.telemetry.emit('ad_offer', { ...this.record, placement })
      }
      if (this.level.mode === 'harvest') {
        const sentence = (this.context?.copy as any)?.trial
        if (!trial && this.mode.trialRemaining && sentence) this.notify(sentence.start, 1.65)
        if (!upsell && this.mode.trialOffer && sentence) this.notify(sentence.end, 2.2)
      }
      if (this.level.mode === 'gate') this.fx.warning = !!(this.mode as { warning?: boolean }).warning
      if (this.running) {
        this.gameTime += effective
        if (this.gameTime >= this.checkpointIn) {
          this.checkpointIn = this.gameTime + 3
          this.checkpoint()
        }
      }
      if (!this.progressSent && this.mode.progress >= 0.75) {
        this.progressSent = true
        this.port.telemetry.emit('stage_progress_75', {
          ...this.record,
          sec_elapsed: +this.gameTime.toFixed(2),
        })
      }
      if (this.mode.status !== 'playing') this.finish()
    } else if (this.page === 'won') {
      const buck = Math.floor(this.age / 0.069)
      if (this.age > 0.57 && this.age < 1.27 && this.lastEarned !== buck && this.rolled > 0) {
        this.lastEarned = buck
        this.fx.sound('coin_rollup_tick', Math.max(1, buck - 7))
      }
      if (this.finalHit < 3 && this.age > 0.179 + this.finalHit * 0.144) {
        this.fx.sound('combo_chime_c5', 6 + 4 * this.finalHit)
        this.fx.hit([202, 517, 360][this.finalHit], this.finalHit === 2 ? 126 : 193, 2)
        this.finalHit++
        if (this.finalHit === 3) this.fx.sound('coin_shower_burst')
      }
    }
  }
  destroy() {
    this.disposed = true
    this.epoch++
    this.epochAds++
    this.cancel()
    this.checkpoint()
    this.mode?.dispose?.()
    this.port.ads.dispose()
    this.port.interstitial.dispose()
  }
}
