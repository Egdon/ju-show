import type { ModeId } from './core/types'

type Scene = ModeId | 'home'
type Priority = 0 | 1 | 2 | 3
type Layer = { id: string; gain: number; rate: number; cutoff?: number }
export type Cue = {
  id: string
  at: number
  priority: Priority
  mergeMs: number
  pulse: number
  duck: boolean
  pan: number
  delay?: number
  ramps?: number[]
  layers: Layer[]
}

export const musicGain = 0.65,
  duckGain = 0.28
export const BGM_ASSET_MAP = {
  bgm_rush_electro: 'bgm_action_rush',
  bgm_chill_asmr_groove: 'bgm_chill_groove',
  bgm_crisis_looming: 'bgm_crisis_tension',
} as const

export function musicId(mode: Scene) {
  if (mode === 'gate' || mode === 'tower') return BGM_ASSET_MAP.bgm_rush_electro
  if (mode === 'rescue') return BGM_ASSET_MAP.bgm_crisis_looming
  return BGM_ASSET_MAP.bgm_chill_asmr_groove
}

// [priority, relative gain, vary the pitch of the recorded transient]
const clips: Record<string, [Priority, number, boolean?]> = {
  ui_tap_crisp: [2, 0.68, true],
  combo_chime_c5: [1, 1],
  coin_rollup_tick: [1, 0.9, true],
  coin_shower_burst: [0, 0.9, true],
  powerup_epic_drop: [0, 0.75],
  win_emperor_3hit: [0, 0.9],
  cat_charge_miao: [0, 0.65],
  cat_smirk_heh: [0, 0.73],
  cat_jackpot_purr: [0, 0.95],
  cat_panic_yowl: [0, 0.75],
  cat_angry_hiss: [0, 0.82],
  cat_nearmiss_sigh: [0, 0.75],
  gate_shoot_pop: [3, 0.83],
  gate_pass_chord: [1, 0.7],
  gate_crate_smash: [0, 1, true],
  harvest_whirl_cut: [3, 0.65, true],
  harvest_stack_suck: [1, 0.75, true],
  harvest_build_pop: [0, 0.9, true],
  screw_ratchet_out: [1, 0.83, true],
  screw_box_complete: [0, 0.93],
  screw_plank_fall: [2, 0.83, true],
  bus_tire_park: [2, 0.75, true],
  bus_blocked_bonk: [2, 0.87, true],
  bus_full_drift: [0, 0.62],
  rescue_gem_break: [1, 0.83, true],
  rescue_rock_stream: [3, 0.6, true],
  rescue_heartbeat: [1, 0.88],
  tower_slash_kill: [1, 0.8, true],
  tower_evolve_god: [0, 0.82],
  tower_slap_bounce: [2, 0.95, true],
}

const chime = 'combo_chime_c5',
  heartbeat = 'rescue_heartbeat'
const steps = [0, 2, 4, 7, 9, 12, 14, 16, 17, 18, 19, 20, 21, 22]
export function computeComboVoices(combo: number): Layer[] {
  const i = Number.isFinite(combo) ? Math.max(0, Math.floor(combo) - 1) : 0
  if (i < steps.length) return [{ id: chime, rate: 2 ** (steps[i] / 12), gain: 1 }]
  const phase = ((i - steps.length) % 12) / 12
  const angle = (phase * Math.PI) / 2
  return [
    { id: chime, rate: 2 ** (phase + 1), gain: 0.92 * Math.cos(angle) },
    { id: chime, rate: 2 ** phase, gain: 0.92 * Math.sin(angle) },
  ]
}

export const pulseGain = (count: number) => Math.min(1.35, 1 + 0.08 * Math.max(0, count - 1))
const pressure = (n: number) => Math.min(1, Math.max(0, (n - 0.65) / 0.35))
const interval = (n: number) => 720 - 390 * pressure(n)

// The live mixer and offline reel keep the same cue references. Repeated hits
// strengthen a pulse in place, without restarting a sample or moving its onset.
export const sfxGain = 0.85
export const duckTime = 0.171
export const limitAmplitude = 10 ** (-1 / 20)
export const pulseRamp = 0.008
export const tempoRamp = 0.34
const fastSteps = new Set([
  'harvest_stack_suck',
  'coin_rollup_tick',
  'screw_ratchet_out',
  'harvest_whirl_cut',
])
const centered = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(-1, x)) : 0)

export class CuePlanner {
  private recent = new Map<string, Cue>()
  private seed = 1
  private focus = -Infinity
  private lastDuck = -Infinity
  private lastCat = -Infinity
  private lastBus = -Infinity

  private variation() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 0x80000000 - 1
  }

  plan(id: string, combo: number, timeMs: number, pan = 0): Cue | undefined {
    const seal = id === 'seal_tick'
    const sample = seal ? 'coin_rollup_tick' : id
    if (!Object.prototype.hasOwnProperty.call(clips, sample) || !Number.isFinite(timeMs)) return
    const [priority, gain, jitter] = clips[sample]
    const previous = this.recent.get(id)
    if (id.startsWith('cat_')) {
      if (timeMs - this.lastCat < 3500) return
      this.lastCat = timeMs
    }
    if (id === 'bus_full_drift') {
      if (timeMs - this.lastBus < 1200) return
      this.lastBus = timeMs
    }
    if (!seal && previous && timeMs >= previous.at && timeMs - previous.at < previous.mergeMs) {
      if (previous.pulse < 64) {
        previous.pulse++
        ;(previous.ramps ??= []).push(timeMs - previous.at)
      }
      return
    }
    const step = Number.isFinite(combo) ? Math.max(0, Math.floor(combo)) : 0
    const mergeMs = seal ? 0 : priority === 3 ? 45 : 32
    const layers: Layer[] = []
    if (priority === 0) this.focus = timeMs
    const duck = priority === 0 && timeMs - this.lastDuck >= 350
    if (duck) this.lastDuck = timeMs
    if (id !== chime) {
      const shot = id === 'gate_shoot_pop'
      const rate = seal
        ? 2 ** (Math.min(4, step) / 16)
        : fastSteps.has(id)
          ? 2 ** (Math.min(step, 12) / 18)
          : shot
            ? 1 + 0.04 * Math.min(3, step) + 0.01 * this.variation()
            : jitter
              ? 1 + 0.05 * this.variation()
              : 1
      const vol = seal ? 0.38 : jitter ? gain * 10 ** (0.06 * this.variation()) : gain
      const suppress = shot && timeMs >= this.focus && timeMs - this.focus < 180
      layers.push({ id: sample, rate, gain: vol * (suppress ? 0.6 : 1) })
    }
    // Decorative chimes belong to the gates and deliberate ladder cues.
    // Rapid physical actions carry their own pitch and transient.
    if (id === chime || id === 'gate_pass_chord') {
      for (const voice of computeComboVoices(step)) {
        if (id !== chime) voice.gain *= 0.65
        else if (previous && timeMs - previous.at < 95) voice.gain *= 0.57
        layers.push(voice)
      }
    }
    const cue: Cue = { id, priority, at: timeMs, mergeMs, pulse: 1, layers, duck, pan: centered(pan) }
    // A strong bolt can cross more than one quarter in the same sample.
    // Stagger the short preheat notes instead of stacking identical attacks.
    if (seal && previous) cue.delay = Math.max(0, previous.at + (previous.delay ?? 0) + 24 - timeMs)
    this.recent.set(id, cue)
    return cue
  }
  danger(n: number, timeMs: number): Cue | undefined {
    if (!(n >= 0.65)) {
      this.recent.delete(heartbeat)
      return
    }
    const beat = this.recent.get(heartbeat)
    if (beat && timeMs >= beat.at && timeMs - beat.at < interval(n)) return
    const cue = this.plan(heartbeat, 0, timeMs)
    if (cue) {
      const u = pressure(n)
      cue.layers[0] = {
        id: heartbeat,
        rate: 1 + 0.14 * u,
        gain: 0.38 + 0.52 * u,
        cutoff: 450 * (5000 / 450) ** u,
      }
    }
    return cue
  }

  clear(keepCooldown = false) {
    if (!keepCooldown) this.lastCat = this.lastDuck = this.lastBus = -Infinity
    this.focus = -Infinity
    this.recent.clear()
    this.seed = 1
  }
}

type Target = 'web' | 'wx' | 'tt'
type Timer = ReturnType<typeof setTimeout>
type Channel = 'manual' | 'hidden' | 'interruption'
type Inner = {
  src: string
  autoplay: boolean
  loop: boolean
  volume: number
  playbackRate: number
  currentTime: number
  preservesPitch?: boolean
  onEnded?(fn: () => void): void
  onError?(fn: () => void): void
  onended?: () => void
  onerror?: () => void
  play(): void | Promise<void>
  pause(): void
  stop?(): void
  destroy?(): void
}
type Slot = { player: Inner; voice?: Voice }
export type Voice = {
  rateChange?: { from: number; to: number; at: number }
  layer: Layer
  cue?: Cue // only the single music voice has no cue
  source?: AudioBufferSourceNode
  gain?: GainNode
  filter?: BiquadFilterNode
  slot?: Slot
  started?: number
}

const now = () => globalThis.performance?.now?.() ?? Date.now()
function attempt(action: () => any) {
  try {
    action()?.catch?.(() => {})
  } catch {
    /* A missing API or reclaimed decoder must not interrupt gameplay. */
  }
}

// Deduplicate simultaneous reads. A lost host callback cannot block retries
// forever, and disposal releases timers even when a decoder never returns.
class AudioCache<T> {
  private items = new Map<string, Promise<T>>()
  private cancel = new Map<string, () => void>()

  has(id: string) {
    return this.items.has(id)
  }

  get(id: string, load: () => Promise<T>) {
    const pending = this.items.get(id)
    if (pending) return pending
    let timer: Timer
    const stalled = new Promise<never>((_, reject) => {
      const abort = () => {
        clearTimeout(timer)
        reject(new Error('Audio request canceled or timed out'))
      }
      timer = setTimeout(abort, 3000)
      this.cancel.set(id, abort)
    })
    const next = Promise.race([load(), stalled]).finally(() => {
      clearTimeout(timer)
      if (this.items.get(id) === next) this.cancel.delete(id)
    })
    this.items.set(id, next)
    void next.catch(() => {
      if (this.items.get(id) === next) this.items.delete(id)
    })
    return next
  }

  delete(id: string) {
    this.cancel.get(id)?.()
    this.cancel.delete(id)
    this.items.delete(id)
  }

  clear() {
    for (const id of this.items.keys()) this.delete(id)
  }
}

// MP3 bytes survive a context rebuild. Decoders may detach their input buffer,
// so each context receives its own copy. Only one decoded song is kept.
// The live context and the recording's OfflineAudioContext share the same
// graph, pan positions, attack, limiting curve and scheduling code.
let transfer: Float32Array<ArrayBuffer> | undefined
export function ceilingCurve() {
  if (transfer) return transfer
  const table = (transfer = new Float32Array(8193))
  const knee = 0.67,
    room = limitAmplitude - knee
  for (let i = 0; i < table.length; i++) {
    const x = (2 * i) / (table.length - 1) - 1
    table[i] = Math.abs(x) <= knee ? x : Math.sign(x) * (knee + room * Math.tanh((Math.abs(x) - knee) / room))
  }
  return table
}
export function ramp(p: AudioParam, value: number, at: number, duration = pulseRamp) {
  try {
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at)
    else {
      const start = p.value
      p.cancelScheduledValues(at)
      p.setValueAtTime(start, at)
    }
    p.linearRampToValueAtTime(value, at + duration)
  } catch {
    attempt(() => (p.value = value))
  }
}
export function timelineRate(v: Voice, at: number, rate: number) {
  if (!v.source) return
  const p = v.source.playbackRate,
    old = v.rateChange
  if (old && v.started !== undefined) {
    // Integrate the linear rate ramp before moving the resume cursor.
    const d = Math.max(0, at - old.at),
      t = Math.min(d, tempoRamp)
    const reached = old.from + ((old.to - old.from) * t) / tempoRamp
    v.started += d - ((old.from + reached) * 0.5 * t + old.to * (d - t))
    v.rateChange = { from: reached, to: rate, at }
  } else v.rateChange = { from: v.layer.rate, to: rate, at }
  ramp(p, rate, at, tempoRamp)
  v.layer.rate = rate
}
export class Mixer<C extends BaseAudioContext = AudioContext> {
  readonly bgm: GainNode
  readonly sfx: GainNode
  readonly buffers = new AudioCache<AudioBuffer>()
  readonly pans: StereoPannerNode[] = []
  readonly compressor?: DynamicsCompressorNode
  readonly limiter?: WaveShaperNode
  constructor(readonly ctx: C) {
    let master: AudioNode = ctx.destination
    try {
      const shaper = ctx.createWaveShaper()
      shaper.curve = ceilingCurve()
      shaper.connect(master)
      this.limiter = shaper
      master = shaper
    } catch {
      /* Capability fallback for older mini-game hosts. */
    }
    try {
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -3
      compressor.knee.value = 6
      compressor.ratio.value = 12
      compressor.attack.value = 0.001
      compressor.release.value = 0.09
      compressor.connect(master)
      this.compressor = compressor
      master = compressor
    } catch {
      /* Keep the soft ceiling when compressor support is missing. */
    }
    this.bgm = ctx.createGain()
    this.bgm.gain.value = musicGain
    this.bgm.connect(master)
    this.sfx = ctx.createGain()
    this.sfx.gain.value = sfxGain
    this.sfx.connect(master)
    if (ctx.createStereoPanner) {
      try {
        for (let i = -4; i <= 4; i++) {
          const pos = ctx.createStereoPanner()
          pos.pan.value = i / 4
          pos.connect(this.sfx)
          this.pans.push(pos)
        }
      } catch {
        for (const node of this.pans) attempt(() => node.disconnect())
        this.pans.length = 0
      }
    }
  }
  buffer(id: string, bytes: () => Promise<ArrayBuffer>) {
    return this.buffers.get(id, async () => {
      const data = await bytes()
      if (this.ctx.state === 'closed') throw new Error('Closed audio context')
      return new Promise<AudioBuffer>((resolve, reject) => {
        this.ctx.decodeAudioData(data.slice(0), resolve, reject)?.then(resolve, reject)
      })
    })
  }
  duck(active: boolean, t = this.ctx.currentTime) {
    const gain = this.bgm.gain
    try {
      if (!gain.exponentialRampToValueAtTime || !gain.linearRampToValueAtTime) return false
      gain.cancelScheduledValues(t)
      gain.setValueAtTime(musicGain, t)
      if (active) {
        gain.linearRampToValueAtTime(duckGain, t + 0.012)
        gain.exponentialRampToValueAtTime(musicGain, t + duckTime)
      }
      return true
    } catch {
      attempt(() => gain.cancelScheduledValues(t))
      return false
    }
  }
  start(v: Voice, buffer: AudioBuffer, offset: number, ended: () => void, when?: number) {
    const source = (v.source = this.ctx.createBufferSource())
    source.buffer = buffer
    source.loop = !v.cue
    source.onended = ended
    const at = (when ?? this.ctx.currentTime) + (v.cue?.delay ?? 0) / 1000
    attempt(() => (source.playbackRate.value = v.layer.rate))
    if (v.cue) {
      const gain = (v.gain = this.ctx.createGain())
      const plan = when !== undefined ? v.cue.ramps : undefined
      gain.gain.value = v.layer.gain * pulseGain(plan ? 1 : v.cue.pulse)
      if (plan)
        for (let i = 0; i < plan.length; i++)
          ramp(gain.gain, v.layer.gain * pulseGain(i + 2), at + plan[i] * 0.001)
      gain.connect(this.pans[Math.round(centered(v.cue.pan) * 4) + 4] ?? this.sfx)
      if (v.layer.cutoff && this.ctx.createBiquadFilter) {
        attempt(() => {
          const filter = this.ctx.createBiquadFilter()
          filter.type = 'lowpass'
          filter.frequency.value = v.layer.cutoff!
          filter.connect(gain)
          v.filter = filter
        })
      }
      source.connect(v.filter ?? gain)
      source.start(at, 0)
    } else {
      source.connect(this.bgm)
      const from = buffer.duration > 0 ? offset % buffer.duration : 0
      v.started = at - from
      v.rateChange = { from: v.layer.rate, to: v.layer.rate, at }
      source.start(at, from)
    }
  }
  close() {
    this.buffers.clear()
    for (const pan of this.pans) attempt(() => pan.disconnect())
    for (const node of [this.bgm, this.sfx, this.limiter, this.compressor]) attempt(() => node?.disconnect())
    if ('close' in this.ctx) attempt(() => (this.ctx as BaseAudioContext as AudioContext).close())
  }
}
export function detach(v: Voice, fadeAt?: number) {
  const source = v.source
  if (!source) return
  const disconnect = () => {
    source.onended = null
    attempt(() => source.disconnect())
    attempt(() => v.gain?.disconnect())
    attempt(() => v.filter?.disconnect())
  }
  if (fadeAt !== undefined && v.gain) {
    try {
      const gain = v.gain.gain
      gain.setValueAtTime(gain.value, fadeAt)
      gain.linearRampToValueAtTime(0.0001, fadeAt + 0.008)
      source.onended = disconnect
      source.stop(fadeAt + 0.008)
      return
    } catch {
      /* Older hosts can lack scheduled stops. */
    }
  }
  source.onended = null
  attempt(() => source.stop())
  disconnect()
}

// Arrays are in request order. Only a strictly lower priority can displace
// an older candidate, so ties always evict the oldest voice of that class.
export function victim(voices: Voice[], cue: Cue, streamsOnly = false) {
  let worst: Voice | undefined
  for (const v of voices) {
    // A decoration must never evict the primary recording of its own cue.
    if (v.cue === cue || (streamsOnly && !v.slot)) continue
    if (v.cue && v.cue.priority >= cue.priority && (!worst || v.cue.priority > worst.cue!.priority)) {
      worst = v
    }
  }
  return worst
}

export class SoundBoard {
  private effects = true
  private music = true
  private unlocked = false
  private disposed = false
  private streaming = false
  private innerOptionSet = false
  private bgmStreamFailed = false
  private mode: Scene = 'home'
  private pauses = new Set<Channel>()
  private listeners: Array<() => void> = []
  private planner = new CuePlanner()
  private bytes = new AudioCache<ArrayBuffer>()
  private mixer?: Mixer
  private voices: Voice[] = []
  private pool: Slot[] = []
  private musicSlot?: Slot
  private song?: Voice
  private speed = 1
  private offset = 0
  private level = 0
  private lastBeat = -Infinity
  private beatTimer?: Timer
  private duckTimer?: Timer
  private watchdog?: Timer

  constructor(
    private readonly api: any,
    private readonly target: Target,
    private readonly url: (id: string) => string,
    private readonly options: { streamMusic?: boolean } = {},
  ) {
    if (target === 'web' || !api) return
    const listen = (name: string, fn: () => void) =>
      attempt(() => {
        api['on' + name]?.(fn)
        this.listeners.push(() => api['off' + name]?.(fn))
      })
    listen('Hide', () => this.hold('hidden'))
    listen('Show', () => this.release('hidden'))
    listen('AudioInterruptionBegin', () => this.hold('interruption'))
    listen('AudioInterruptionEnd', () => this.release('interruption'))
    listen('MemoryWarning', () => this.lowMemory())
  }

  private get live() {
    return this.unlocked && !this.disposed && !this.pauses.size
  }

  private get streamBgm() {
    return (
      Boolean(this.options.streamMusic) &&
      !this.bgmStreamFailed &&
      this.target !== 'web' &&
      typeof this.api?.createInnerAudioContext === 'function'
    )
  }

  private async read(id: string): Promise<ArrayBuffer> {
    const url = this.url(id)
    if (url.startsWith('data:')) {
      const payload = url.slice(url.indexOf(',') + 1)
      if (this.api?.base64ToArrayBuffer) return this.api.base64ToArrayBuffer(payload)
      const data = atob(payload),
        bytes = new Uint8Array(data.length)
      for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i)
      return bytes.buffer
    }
    if (this.target === 'web') {
      const response = await fetch(url)
      if (!response.ok) throw new Error('Audio unavailable')
      return response.arrayBuffer()
    }
    const fs = this.api.getFileSystemManager()
    if (!fs.readFile) return fs.readFileSync(url)
    return new Promise((resolve, reject) =>
      fs.readFile({
        filePath: url,
        success: (r: { data: ArrayBuffer }) => resolve(r.data),
        fail: reject,
      }),
    )
  }

  private load(mixer: Mixer, id: string) {
    return mixer.buffer(id, () => this.bytes.get(id, () => this.read(id)))
  }

  private warm() {
    const mixer = this.mixer
    const prepare = (id: string) => {
      if (mixer && !mixer.buffers.has(id)) void this.load(mixer, id).catch(() => {})
    }
    if (this.music) {
      if ((!mixer || this.streamBgm) && !this.musicSlot) {
        if (!this.makeSlot(true) && mixer && this.streamBgm) this.bgmStreamFailed = true
      }
      if (!this.streamBgm) prepare(musicId(this.mode))
    }
    if (!this.effects) return
    if (!mixer) {
      // Eight reusable effect decoders plus one independent loop. Never allocate
      // a decoder per hit, even during a long stream of rapid taps.
      if (!this.pool.length) {
        for (let i = 0; i < 8; i++) if (!this.makeSlot(false)) break
      }
      return
    }
    for (const id of [
      'ui_tap_crisp',
      chime,
      'win_emperor_3hit',
      heartbeat,
      'powerup_epic_drop',
      'bus_blocked_bonk',
    ])
      prepare(id)
    for (const id in clips)
      if (id.startsWith(this.mode + '_') || id.startsWith('cat_') || id.startsWith('coin_')) prepare(id)
  }

  private open() {
    // Configure iOS mute-switch compliance on WX regardless of WebAudio vs InnerAudio.
    if (this.target === 'wx' && !this.innerOptionSet) {
      this.innerOptionSet = true
      attempt(() => this.api?.setInnerAudioOption?.({ obeyMuteSwitch: true, mixWithOther: false }))
    }
    if (!this.streaming) {
      let ctx: AudioContext | undefined
      try {
        if (this.target === 'web') {
          const Context = globalThis.AudioContext || (globalThis as any).webkitAudioContext
          if (Context) ctx = new Context()
        } else {
          ctx = this.api?.createWebAudioContext?.()
        }
        if (ctx) {
          this.mixer = new Mixer(ctx)
          return
        }
      } catch {
        attempt(() => ctx?.close())
      }
    }
    this.streaming = true
  }

  private activate(prepare = false, checkClock = false) {
    if (this.disposed || this.pauses.size || !(this.effects || this.music)) return
    if (this.mixer?.ctx.state === 'closed') this.reset()
    if (!this.mixer && !this.streaming) {
      this.open()
      prepare = true
    }
    const ctx = this.mixer?.ctx
    if (ctx && this.unlocked) {
      if (ctx.state !== 'running' || checkClock) attempt(() => ctx.resume())
      if (checkClock && this.target !== 'web') this.watch(ctx)
    }
    if (prepare) this.warm()
    if (!this.live) return
    if (this.music && !this.song) {
      this.song = { layer: { id: musicId(this.mode), rate: this.speed, gain: musicGain } }
      this.playVoice(this.song)
    }
    if (this.effects && this.level >= 0.65 && !this.beatTimer) this.danger(this.level)
  }

  private watch(ctx: AudioContext, rebuilt = false) {
    clearTimeout(this.watchdog)
    const t = ctx.currentTime
    if (!Number.isFinite(t)) return
    this.watchdog = setTimeout(() => {
      if (!this.live || this.mixer?.ctx !== ctx || ctx.currentTime > t) return
      if (rebuilt) {
        if (this.api?.createInnerAudioContext) this.lowMemory()
        return
      }
      this.reset()
      this.activate(true)
      if (this.mixer) this.watch(this.mixer.ctx, true)
    }, 250)
  }

  private reset() {
    clearTimeout(this.watchdog)
    clearTimeout(this.duckTimer)
    this.silence()
    this.stopSong(true)
    this.mixer?.close()
    this.mixer = undefined
  }

  private makeSlot(loop: boolean): Slot | undefined {
    try {
      const player: Inner = this.target === 'web' ? new Audio() : this.api.createInnerAudioContext()
      if (!player) return
      const slot: Slot = { player }
      player.autoplay = false
      player.loop = loop
      if (this.target === 'web') attempt(() => (player.preservesPitch = false))
      const error = () => this.discard(slot)
      const ended = () => {
        if (slot.voice) this.stop(slot.voice)
      }
      if (player.onEnded) player.onEnded(ended)
      else player.onended = ended
      if (player.onError) player.onError(error)
      else player.onerror = error
      if (loop) this.musicSlot = slot
      else this.pool.push(slot)
      return slot
    } catch {
      return
    }
  }

  private discard(slot: Slot) {
    const wasMusic = slot === this.musicSlot
    if (wasMusic) this.musicSlot = undefined
    else {
      const i = this.pool.indexOf(slot)
      if (i < 0) return
      this.pool.splice(i, 1)
    }
    if (slot.voice) this.stop(slot.voice)
    attempt(() => slot.player.destroy?.())
    if (wasMusic && this.options.streamMusic && this.mixer && !this.disposed && !this.bgmStreamFailed) {
      this.bgmStreamFailed = true
      if (this.live && this.music && !this.song) {
        this.song = { layer: { id: musicId(this.mode), rate: this.speed, gain: musicGain } }
        this.playVoice(this.song)
      }
    }
  }

  private stream(v: Voice) {
    let slot = this.musicSlot
    const hadBgmStream = !v.cue && this.streamBgm
    if (v.cue) {
      slot = this.pool.find((s) => !s.voice)
      if (!slot && this.pool.length < 8) slot = this.makeSlot(false)
      if (!slot) {
        const old = victim(this.voices, v.cue, true)
        if (old) {
          slot = old.slot
          this.stop(old)
        }
      }
    } else if (!slot) slot = this.makeSlot(true)
    if (!slot) {
      if (hadBgmStream && this.mixer && !this.disposed) {
        this.bgmStreamFailed = true
        if (this.active(v)) this.playVoice(v)
        return
      }
      return this.stop(v)
    }
    v.slot = slot
    slot.voice = v
    const player = slot.player
    try {
      const url = this.url(v.layer.id)
      if (player.src !== url) player.src = url
      if (slot.voice !== v) return
      if (v.cue) {
        // InnerAudio is limited to 2x. Compress the two-octave chime range
        // into one octave so the last steps still have distinct pitches.
        const rate = v.layer.id === chime ? Math.sqrt(v.layer.rate) : v.layer.rate
        attempt(() => (player.playbackRate = rate))
      } else {
        attempt(() => (player.playbackRate = this.speed))
        if (this.offset) attempt(() => (player.currentTime = this.offset))
      }
      this.volume(v)
      const active = slot
      void Promise.resolve(player.play()).catch(() => {
        if (active.voice === v) this.discard(active)
      })
    } catch {
      this.discard(slot)
    }
  }

  private playVoice(v: Voice) {
    const mixer = this.mixer
    if (!mixer || (!v.cue && this.streamBgm)) return this.stream(v)
    // A slow first read must not dump several seconds of old hits into the
    // current frame. Music can safely start late and has no cue timestamp.
    const ready = () => {
      if (!this.active(v)) return false
      if (!v.cue || now() - v.cue.at <= 300) return true
      this.stop(v)
      return false
    }
    void this.load(mixer, v.layer.id)
      .then((buffer) => {
        if (!ready()) return
        mixer.start(v, buffer, this.offset, () => this.stop(v))
      })
      .catch(() => {
        if (!ready()) return
        detach(v)
        v.source = undefined
        v.gain = undefined
        v.started = undefined
        this.stream(v)
      })
  }

  private active(v: Voice) {
    return v.cue ? this.voices.includes(v) : this.song === v
  }

  private volume(v: Voice) {
    const gain = v.layer.gain * pulseGain(v.cue?.pulse ?? 1)
    attempt(() => {
      if (v.gain) ramp(v.gain.gain, gain, this.mixer!.ctx.currentTime)
      if (v.slot) v.slot.player.volume = Math.min(1, gain * (v.cue ? sfxGain : 1))
    })
  }

  private stop(v: Voice, fade = false, pause = false) {
    if (!this.active(v)) return
    if (v.cue) this.voices.splice(this.voices.indexOf(v), 1)
    else this.song = undefined
    detach(v, fade ? this.mixer?.ctx.currentTime : undefined)
    if (v.slot) {
      v.slot.voice = undefined
      const player = v.slot.player
      attempt(() => {
        if (!pause && player.stop) player.stop()
        else {
          player.pause()
          if (!pause) player.currentTime = 0
        }
      })
    }
  }

  private stopSong(keep: boolean) {
    const song = this.song
    if (!keep) this.offset = 0
    if (!song) return
    if (keep) {
      if (song.started !== undefined && this.mixer) {
        timelineRate(song, this.mixer.ctx.currentTime, this.speed)
        this.offset = Math.max(0, this.mixer.ctx.currentTime - song.started)
      } else if (song.slot) {
        attempt(() => (this.offset = song.slot!.player.currentTime || 0))
      }
    }
    this.duck(false)
    this.stop(song, false, keep)
  }

  private duck(active: boolean) {
    clearTimeout(this.duckTimer)
    const slot = this.song?.slot
    const gain = slot ? undefined : this.mixer?.duck(active) ? undefined : this.mixer?.bgm.gain
    if (!slot && !gain) return
    const t = now()
    const recover = () => {
      const u = Math.min(1, Math.max(0, (now() - t - 12) / (duckTime * 1000 - 12)))
      const volume = active ? duckGain * (musicGain / duckGain) ** u : musicGain
      if (slot) attempt(() => (slot.player.volume = volume))
      if (gain) attempt(() => (gain.value = volume))
      if (active && u < 1) this.duckTimer = setTimeout(recover, 12)
    }
    recover()
  }

  private emit(cue: Cue) {
    if (cue.id === heartbeat) this.lastBeat = cue.at
    let accepted = false
    for (const layer of cue.layers) {
      if (layer.gain <= 0) continue
      if (this.voices.length >= (this.mixer ? 16 : 8)) {
        const old = victim(this.voices, cue)
        if (!old) break
        this.stop(old, true)
      }
      const voice = { layer, cue }
      this.voices.push(voice)
      this.playVoice(voice)
      accepted = true
    }
    if (accepted && cue.duck && this.music) this.duck(true)
  }

  private silence() {
    clearTimeout(this.beatTimer)
    this.beatTimer = undefined
    this.lastBeat = -Infinity
    this.planner.clear(true)
    for (const voice of this.voices.slice()) this.stop(voice)
    this.duck(false)
  }

  settings(sound: boolean, music: boolean) {
    if (this.disposed) return
    if (!sound && this.effects) this.silence()
    if (!music && this.music) this.stopSong(false)
    const prepare = !this.effects && sound
    this.effects = sound
    this.music = music
    if (!sound && !music) {
      clearTimeout(this.watchdog)
      attempt(() => this.mixer?.ctx.suspend())
      return
    }
    if (this.unlocked) this.activate(prepare)
  }

  unlock() {
    if (this.disposed || this.pauses.size) return
    const first = !this.unlocked
    this.unlocked = true
    this.activate(first, first)
  }

  musicFor(mode: Scene) {
    if (this.disposed) return
    if (this.mode !== mode) {
      this.level = 0
      this.tempo(1)
      this.silence()
      for (const id of Object.keys(clips)) {
        if (!id.startsWith(this.mode + '_') || id === 'rescue_heartbeat' || id === 'bus_blocked_bonk')
          continue
        this.mixer?.buffers.delete(id)
        this.bytes.delete(id)
      }
      const old = musicId(this.mode)
      if (old !== musicId(mode)) {
        this.stopSong(false)
        this.mixer?.buffers.delete(old)
        this.bytes.delete(old)
      }
      this.mode = mode
    }
    // Decode local data while the scene loads. No source starts before unlock.
    this.activate(true)
  }

  tempo(value: number) {
    const speed = Number.isFinite(value) ? Math.min(1.07, Math.max(1, value)) : 1
    if (this.speed === speed || this.disposed) return
    this.speed = speed
    const song = this.song
    if (!song) return
    if (this.mixer && song.source) timelineRate(song, this.mixer.ctx.currentTime, speed)
    else song.layer.rate = speed
    if (song.slot) attempt(() => (song.slot!.player.playbackRate = speed))
  }
  play(id: string, combo = 0, pan = 0) {
    if (!this.live || !this.effects) return
    const t = now(),
      cue = this.planner.plan(id, combo, t, pan)
    if (cue) this.emit(cue)
    else {
      for (const v of this.voices) {
        if (v.cue?.id === id && t - v.cue.at < v.cue.mergeMs) this.volume(v)
      }
    }
  }

  danger(n: number) {
    if (this.disposed) return
    const level = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
    if (level === this.level && this.beatTimer !== undefined) return
    this.level = level
    clearTimeout(this.beatTimer)
    this.beatTimer = undefined
    if (!this.live || !this.effects) return
    const t = now(),
      cue = this.planner.danger(level, t)
    if (level < 0.65) {
      if (Number.isFinite(this.lastBeat)) {
        for (const v of this.voices.slice()) if (v.cue?.id === heartbeat) this.stop(v, true)
      }
      this.lastBeat = -Infinity
      return
    }
    if (cue) this.emit(cue)
    const delay = Math.max(1, Math.ceil(this.lastBeat + interval(level) - t))
    this.beatTimer = setTimeout(() => {
      this.beatTimer = undefined
      this.danger(this.level)
    }, delay)
  }

  private hold(key: Channel) {
    if (this.disposed || this.pauses.has(key)) return
    this.pauses.add(key)
    if (this.pauses.size !== 1) return
    clearTimeout(this.watchdog)
    this.silence()
    this.stopSong(true)
    attempt(() => this.mixer?.ctx.suspend())
  }

  private release(key: Channel) {
    if (this.disposed) return
    this.pauses.delete(key)
    if (this.unlocked && !this.pauses.size) this.activate(true, true)
  }

  pause() {
    this.hold('manual')
  }

  resume() {
    this.release('manual')
  }

  lowMemory() {
    if (this.disposed || this.streaming) return
    this.reset()
    this.bytes.clear()
    this.bgmStreamFailed = false
    this.streaming = true
    this.open()
    if (this.unlocked) this.activate(true)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const off of this.listeners) attempt(off)
    this.listeners.length = 0
    this.reset()
    if (this.musicSlot) this.discard(this.musicSlot)
    for (const slot of this.pool.slice()) this.discard(slot)
    this.bytes.clear()
  }
}
