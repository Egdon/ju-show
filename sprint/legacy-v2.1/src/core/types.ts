import type * as T from 'three'
export const modes = ['gate', 'screw', 'harvest', 'bus', 'rescue', 'tower'] as const
export type ModeId = (typeof modes)[number]
export const powers = ['break', 'magnet', 'smash'] as const
export type Power = (typeof powers)[number]
export type Quality = 'high' | 'med' | 'low'
export type Status = 'playing' | 'won' | 'lost'
export interface Point {
  x: number
  y: number
}
export interface Level {
  mode: ModeId
  index: number // one-based level within this mode
  stage: number // one-based campaign stage or level
  seed: number // uint32
  channel: 'campaign' | 'endless' | 'daily'
  difficulty: number // 0..1
  seconds: number // budget, 0 if no override
  beat: 'tutorial' | 'breeze' | 'standard' | 'spike' | 'climax' | 'carnival'
}
export type Canvas = CanvasRenderingContext2D
export interface FX {
  sound(name: string, combo?: number): void
  hit(x: number, y: number, tier: 1 | 2 | 3, color?: string): void
  pop(x: number, y: number, caption: string | number, color?: string): void
  danger(value: number): void
}
export interface Context {
  level: Level
  fx: FX
  copy: any // copy-zh.json .modes[thisMode]
  ui: Record<string, string> // extra local labels
  quality: Quality
  reduce: boolean
  skin: number // checkin skin stage, 0..7
  buff: number // city bonus ratio 0..0.10
  kitchen?: number
  barracks?: number
  saved?: unknown
}
export type CatPose = 'idle' | 'happy' | 'worried' | 'run' | 'jump' | 'wave'
export type Face =
  'panic_roll' | 'smirk_scheming' | 'shades_jackpot' | 'berserk_redeye' | 'wronged_tears' | 'throne_rain'
export interface CatRig {
  root: T.Group // approx 3.2 high, feet at 0, face toward +Z
  pose(time: number, action?: CatPose, amount?: number): void
  face(expression: Face): void
}
export type Bucket = 'matte' | 'gloss' | 'gold' | 'jewel' | 'acrylic'
export interface Stage {
  group: T.Group
  scene: T.Scene
  camera: T.PerspectiveCamera
  width: number
  height: number
  stretch: number
  quality: Quality
  angle(yaw: number, pitch: number, distance?: number): void // degrees, initial 0,0,1330
  point(x: number, y: number, z?: number): T.Vector3 // design x and y, world z
  project(p: T.Vector3): Point // world to design x,y
  box(w: number, h: number, d: number, color: T.ColorRepresentation, r?: number): T.Mesh
  ball(x: number, y: number, z: number, color: T.ColorRepresentation): T.Mesh
  disc(radius: number, depth: number, color: T.ColorRepresentation): T.Mesh // facing +Z
  batch(g: T.Group): void // merge static vertex-colored parts of a group
  mat(color: T.ColorRepresentation, kind?: Bucket): T.Material
  model(id: string, height?: number, tint?: T.ColorRepresentation): T.Group // normalized floor origin +Y, native rotations, auto-mixer, no extension
  geometry(id: string, lod?: boolean): T.BufferGeometry // static merged vertex colors, bottom-centre at 0, height 1
  action(group: T.Group, name: string, fade?: number, loop?: boolean): void
  cub?(detail: 'near' | 'far' | 'tiny', paintable?: boolean): T.BufferGeometry
  cat(): CatRig
}
export interface Board {
  sync(time: number, dt: number): void // local total game seconds, zero dt when paused
  hud?(c: Canvas, time: number): void
  dispose?(): void
}
export interface Mode {
  readonly status: Status // set terminal when payoff is done
  readonly progress: number // 0..1
  readonly score: number // raw value for end rollup
  readonly badge?: string // tiny numeric or icon text if wanted
  down(p: Point): void
  move(p: Point): void
  up(p: Point): void
  cancel(): void
  update(dt: number): void // seconds, <=1/30
  use(p: Power): boolean // return true iff applied, host manages cost
  canUse?(p: Power): boolean
  revive(): boolean // from lost to playable
  save(): unknown // serializable stable checkpoint < 48 KiB
  mount(k: Stage): Board // recreate on resize, no logic side effects
  lite(c: Canvas, time: number): void // playable 2D fallback
  pilot(): void // optional test/reel driver using identical inputs; only called explicitly by QA
  dispose?(): void
}
export interface Pack {
  create(ctx: Context): Mode
}
export type Check = { ok: boolean; steps: number; size: number; reason?: string }
