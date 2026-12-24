import test from 'node:test'
import assert from 'node:assert/strict'
import { mockCtx } from '../src/core/config'
import type { Context, Mode, ModeId } from '../src/core/types'
import { CuePlanner, type Cue } from '../src/sound'
import { Bus } from '../src/modes/bus'
import { bayX } from '../src/modes/bus/space'
import { Valley } from '../src/modes/harvest/sim'
import { Rescue } from '../src/modes/rescue'
import { X, Y, at, opener, pinX } from '../src/modes/rescue/grid'
import { create as screw } from '../src/modes/screw'
import { Tower } from '../src/modes/tower'

type Event = { id: string; step: number; pan: number; seconds: number; cue?: Cue }
type Session = Pick<Mode, 'status' | 'pilot' | 'update'>

// Listen to the same calls a live puzzle sends to the mixer. Retain both
// requests and accepted cues so merging cannot conceal excessive triggers.
function listen(ctx: Context, clock: () => number) {
  const planner = new CuePlanner(),
    events: Event[] = []
  ctx.fx.sound = (id, step = 0, pan = 0) => {
    const seconds = clock()
    assert.ok(Number.isFinite(pan) && Math.abs(pan) <= 1, id + ' pan ' + pan)
    const cue = planner.plan(id, step, seconds * 1000, pan)
    events.push({ id, step, pan, seconds, cue })
  }
  return events
}
function play(m: Session, hz: number) {
  for (let i = 0; i < hz * 130 && m.status === 'playing'; i++) {
    m.pilot()
    m.update(1 / hz)
  }
  assert.equal(m.status, 'won')
}
function hits(events: Event[], id: string) {
  return events.filter((e) => e.id === id)
}
function bothSides(rows: Event[]) {
  assert.ok(rows.some((e) => e.pan < -0.05) && rows.some((e) => e.pan > 0.05), rows[0]?.id)
}
function rateLadder(events: Event[], id: string) {
  const live = hits(events, id).filter((e) => e.cue)
  assert.ok(live.length >= 6, id)
  bothSides(live)
  const steps = new Set<number>()
  for (const e of live) {
    const layers = e.cue!.layers
    assert.ok(Number.isInteger(e.step) && e.step >= 1, id + ' combo ' + e.step)
    steps.add(e.step)
    assert.equal(layers.length, 1, id + ' chime overlay')
    assert.equal(layers[0].id, id)
    assert.ok(Math.abs(layers[0].rate - 2 ** (Math.min(e.step, 12) / 18)) < 1e-10, id + ' step ' + e.step)
  }
  assert.ok(steps.size >= 5, id + ' did not vary')
  assert.ok(Math.max(...steps) >= 12, id + ' did not reach the cap')
}

test('sound / tapping a covered screw bounces on its own side; dragging and restoring stay silent', () => {
  const c = mockCtx('screw', 2),
    g = screw(c)
  const rows = listen(c, () => g.m.clock)
  const blocked = () =>
    g.m.heads(g.state, true).find((p) => p.cover >= 0 && g.m.hit(g.state, p)?.id === p.id)!
  let p = blocked()
  assert.ok(p)
  g.down(p)
  g.up({ x: p.x + 13, y: p.y })
  assert.equal(rows.length, 0)
  p = blocked()
  g.down(p)
  assert.equal(rows.length, 0)
  g.up(p)
  assert.deepEqual(
    rows.map((e) => e.id),
    ['bus_blocked_bonk'],
  )
  assert.ok(Math.abs(rows[0].pan - (p.x - 360) / 360) < 1e-6)
  assert.equal(g.state.removed, 0)
  g.cancel()
  for (let i = 0; i < 150; i++) {
    g.pilot()
    g.update(1 / 60)
  }
  assert.ok(g.state.removed > 0)
  const count = rows.length
  const reloaded = screw({ ...c, saved: g.save() })
  assert.equal(reloaded.score, g.score)
  assert.equal(rows.length, count)
})

test('sound / real harvest and screw routes vary all four recorded transients without layering extra chimes', () => {
  for (const hz of [30, 60]) {
    const ctx = mockCtx('screw', 2),
      g = screw(ctx)
    const screws = listen(ctx, () => g.m.clock)
    play(g, hz)
    rateLadder(screws, 'screw_ratchet_out')
    bothSides(hits(screws, 'screw_box_complete'))
    const v = mockCtx('harvest', 1),
      valley = new Valley(v)
    const harvest = listen(v, () => valley.clock)
    play(valley, hz)
    for (const id of ['harvest_stack_suck', 'coin_rollup_tick', 'harvest_whirl_cut']) rateLadder(harvest, id)
    const cuts = hits(harvest, 'harvest_whirl_cut')
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i].seconds - cuts[i - 1].seconds < 0.49)
        assert.ok(cuts[i].step >= cuts[i - 1].step, 'mid-chain pitch reset')
    }
  }
})

test('sound / dense loading has a real 1.2 s horn cooldown while every kitten chimes at the correct bay', () => {
  for (const hz of [30, 60]) {
    const c = mockCtx('bus', 3),
      g = new Bus(c)
    const rows = listen(c, () => g.clock)
    const parked = g.rides.find((r) => g.visible(r) && g.blocker(r))!
    assert.ok(parked)
    g.down(parked.pad)
    const bump = hits(rows, 'bus_blocked_bonk')[0]
    assert.ok(Math.abs(bump.pan - (parked.pad.x - 360) / 360) < 1e-6)
    play(g, hz)
    const chimes = hits(rows, 'combo_chime_c5'),
      horns = hits(rows, 'bus_full_drift')
    assert.equal(chimes.length, g.score)
    assert.equal(g.score, g.queue.length)
    assert.ok(horns.length >= 2 && horns.length < g.rides.length)
    for (let i = 1; i < horns.length; i++) assert.ok(horns[i].seconds - horns[i - 1].seconds >= 1.2)
    const parking = hits(rows, 'bus_tire_park')
    assert.equal(parking.length, g.rides.length)
    for (const e of [...chimes, ...horns, ...parking]) {
      assert.ok(
        bayX.some((x) => Math.abs(e.pan - (x - 360) / 360) < 1e-6),
        e.id,
      )
    }
    bothSides(chimes)
    bothSides(parking)
  }
})

test('sound / mirrored taps, charged pin and real particle waterfall follow the displayed side', () => {
  const c = mockCtx('rescue', 1),
    g = new Rescue(c)
  const rows = listen(c, () => g.time)
  function tap(i: number) {
    const p = { x: g.left(X(i)), y: Y(i) }
    g.down(p)
    g.up(p)
    const sound = hits(rows, 'rescue_gem_break').at(-1)!
    assert.ok(Math.abs(sound.pan - (p.x - 360) / 360) < 1e-6)
  }
  tap(opener)
  for (let i = 0; i < 30; i++) g.update(1 / 60)
  tap(at(4, 3))
  bothSides(hits(rows, 'rescue_gem_break'))
  assert.ok(hits(rows, 'cat_smirk_heh').length > 0)
  const pin = { x: g.left(pinX), y: g.pinHeight(0) }
  g.down(pin)
  g.up(pin)
  assert.ok(Math.abs(hits(rows, 'rescue_gem_break').at(-1)!.pan - (pin.x - 360) / 360) < 1e-6)
  assert.ok(hits(rows, 'rescue_rock_stream').some((e) => e.pan > 0.25))
})

test('sound / tower reaction waits for contact, not just a risky touch', () => {
  const c = mockCtx('tower', 1),
    g = new Tower(c)
  const rows = listen(c, () => g.time)
  const tap = (id: number) => {
    const p = g.pointFor(g.map.rooms[id])
    g.down(p)
    g.up(p)
  }
  tap(1)
  for (let j = 0; j < 24; j++) g.update(1 / 60)
  assert.equal(hits(rows, 'cat_charge_miao').length, 1)
  tap(3)
  assert.equal(hits(rows, 'cat_panic_yowl').length, 0)
  for (let j = 0; j < 60; j++) g.update(1 / 60)
  assert.equal(g.status, 'lost')
  const slap = hits(rows, 'tower_slap_bounce')[0]
  const yowl = hits(rows, 'cat_panic_yowl')[0]
  assert.ok(slap && yowl)
  assert.equal(yowl.seconds, slap.seconds)
  assert.ok(Math.abs(slap.pan - (g.map.rooms[3].x - 360) / 360) < 1e-6)
})

test('sound / normal play requests a contextual voice in all four modes and respects the shared 3.5 s cooldown', () => {
  const makers: Partial<Record<ModeId, (ctx: Context) => Session>> = {
    screw,
    bus: (ctx) => new Bus(ctx),
    rescue: (ctx) => new Rescue(ctx),
    tower: (ctx) => new Tower(ctx),
  }
  for (const [name, make] of Object.entries(makers)) {
    const ctx = mockCtx(name as ModeId, 1)
    let t = 0
    const events = listen(ctx, () => t)
    const m = make!(ctx)
    for (let i = 0; i < 1800 && m.status === 'playing'; i++, t += 1 / 60) {
      m.pilot()
      m.update(1 / 60)
    }
    assert.equal(m.status, 'won')
    const voices = events.filter((e) => e.id.startsWith('cat_') && e.cue)
    assert.ok(voices.length >= 2, name + ' voice count')
    assert.ok(voices[0].seconds < t - 1, name + ' voice only at settlement')
    for (let j = 1; j < voices.length; j++) assert.ok(voices[j].seconds - voices[j - 1].seconds >= 3.5 - 1e-9)
  }
})

test('rescue / normal L2 route reaches both ends of the heartbeat sweep before winning', () => {
  const ctx = mockCtx('rescue', 2),
    alarms: number[] = []
  ctx.fx.danger = (n) => alarms.push(n)
  const room = new Rescue(ctx)
  for (let i = 0; i < 1200 && room.status === 'playing'; i++) {
    room.pilot()
    room.update(1 / 30)
  }
  assert.equal(room.status, 'won')
  const first = alarms.find((n) => n > 0)!
  assert.ok(first >= 0.65 && first < 0.66)
  assert.equal(Math.max(...alarms), 1)
  assert.equal(alarms.at(-1), 0)
})
