import {
  Mixer,
  musicGain,
  sfxGain,
  duckGain,
  duckTime,
  limitAmplitude,
  victim,
  detach,
  timelineRate,
  type Voice,
  type Cue,
} from '../src/sound'
import { send } from './capture'

export type Change = { t: number; id: string; speed: number; paused: boolean }
export const audioRate = 44100
// Browser recording replays the real dispatch times and original MP3s in
// the production WebAudio graph. No mastering, bus-specific attenuation,
// offline compressor settings, extra lookahead or independent score mix.
export async function recordMix(
  tag: string,
  count: number,
  fps: number,
  cues: Cue[],
  notes: Change[],
  stats: Record<string, unknown>,
) {
  const samples = (count * audioRate) / fps
  const ctx = new OfflineAudioContext(2, samples, audioRate)
  const desk = new Mixer(ctx)
  if (!desk.limiter || !desk.compressor || desk.pans.length !== 9)
    throw Error('Incomplete offline Web Audio graph')
  const data = new Map<string, AudioBuffer>()
  const source = new Set([...notes.map((n) => n.id), ...cues.flatMap((c) => c.layers.map((s) => s.id))])
  await Promise.all(
    [...source].map(async (id) => {
      data.set(
        id,
        await desk.buffer(id, async () => {
          const file = await fetch('/audio/' + id + '.mp3')
          if (!file.ok) throw Error('Audio source ' + id)
          return file.arrayBuffer()
        }),
      )
    }),
  )
  let offset = 0,
    song: Voice | undefined,
    current = ''
  const gaps: number[][] = []
  let muted = 0
  for (const n of notes) {
    const change = current !== n.id
    if (song && (change || n.paused)) {
      timelineRate(song, n.t, n.speed)
      offset = n.t - song.started!
      song.source!.stop(n.t)
      song = undefined
    }
    if (change) offset = 0
    current = n.id
    if (n.paused) {
      if (!muted) muted = n.t
      continue
    }
    if (muted) {
      gaps.push([muted, n.t])
      muted = 0
    }
    if (!song) {
      song = { layer: { id: n.id, rate: n.speed, gain: musicGain } }
      desk.start(song, data.get(n.id)!, offset, () => {}, n.t)
    } else if (n.speed !== song.layer.rate) timelineRate(song, n.t, n.speed)
  }
  if (muted) gaps.push([muted, count / fps])
  if (song) song.source!.stop(count / fps)
  const pool: (Voice & { end: number })[] = []
  const ducks: number[] = []
  let accepted = 0,
    dropped = 0,
    peakVoices = 0
  const cuts = gaps.map((g) => g[0])
  for (const cue of cues) {
    const at = cue.at / 1000
    if (at < 0 || at >= count / fps || gaps.some(([a, b]) => at >= a && at < b)) continue
    const cut = cuts.find((t) => t > at)
    for (let i = pool.length - 1; i >= 0; i--) if (pool[i].end <= at) pool.splice(i, 1)
    let active = false
    for (const layer of cue.layers) {
      if (layer.gain <= 0) continue
      if (pool.length >= 16) {
        const old = victim(pool, cue)
        if (!old) {
          dropped++
          break
        }
        detach(old, at)
        pool.splice(
          pool.findIndex((v) => v === old),
          1,
        )
      }
      const buffer = data.get(layer.id)!
      const end = at + (cue.delay ?? 0) / 1000 + buffer.duration / layer.rate
      const voice: Voice & { end: number } = { layer, cue, end }
      desk.start(voice, buffer, 0, () => {}, at)
      if (cut !== undefined && cut < end) {
        voice.end = cut
        voice.source!.stop(cut)
      }
      pool.push(voice)
      active = true
      accepted++
      peakVoices = Math.max(peakVoices, pool.length)
    }
    if (cue.duck && active) {
      if (!desk.duck(true, at)) throw Error('No duck automation')
      ducks.push(at)
    }
  }
  const recording = await ctx.startRendering()
  const left = recording.getChannelData(0),
    right = recording.getChannelData(1)
  let peak = 0,
    clipped = 0,
    difference = 0
  const interleaved = new Float32Array(samples * 2)
  for (let i = 0; i < samples; i++) {
    const a = (interleaved[i * 2] = left[i]),
      b = (interleaved[i * 2 + 1] = right[i])
    const max = Math.max(Math.abs(a), Math.abs(b))
    difference += Math.abs(a - b)
    peak = Math.max(max, peak)
    if (max >= 1) clipped++
  }
  if (!Number.isFinite(peak) || peak === 0 || clipped > 0)
    throw Error('Audio output ' + peak + ' / ' + clipped)
  await send('mix-' + tag + '.f32', interleaved.buffer)
  // Probe a separate copy of the very same GainNode envelope with a DC
  // reference. This metering path is never connected to the audible output.
  const probe = new OfflineAudioContext(1, samples, audioRate)
  const envelope = new Mixer(probe)
  envelope.bgm.disconnect()
  envelope.bgm.connect(probe.destination)
  const reference = probe.createConstantSource()
  reference.offset.value = 1
  reference.connect(envelope.bgm)
  reference.start()
  for (const t of ducks) envelope.duck(true, t)
  const gain = (await probe.startRendering()).getChannelData(0)
  let attenuated = 0,
    active = 0
  for (let i = 0; i < samples; i++) {
    if (gaps.some(([a, b]) => i >= a * audioRate && i < b * audioRate)) continue
    active++
    if (gain[i] < musicGain - 1e-6) attenuated++
  }
  const mix = {
    source: 'OfflineAudioContext',
    sampleRate: audioRate,
    channels: 2,
    samples,
    peak,
    clipped,
    stereoDifference: difference / samples,
    panners: desk.pans.length,
    limiter: limitAmplitude,
    attack: desk.compressor.attack.value,
    peakVoices,
    accepted,
    dropped,
    ducks,
    duckTime,
    active,
    attenuated,
    duckFraction: attenuated / active,
    gaps,
    sfxGain,
  }
  await send(
    'cues-' + tag + '.json',
    JSON.stringify({ tag, count, fps, cues, notes, stats, musicGain, duckGain, mix }),
  )
}
