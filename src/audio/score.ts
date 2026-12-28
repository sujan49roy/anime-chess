import made from './music.json'
import { useSettings } from '../settings'
import { context, flowing, softened, whenHeard } from './engine'

/**
 * The music. Every piece is a finished recording (scripts/music.mjs makes them from what is written in `pieces.ts`),
 * played by the browser as it plays any song. That costs almost nothing and is read far ahead, so the music goes on
 * even while a scene is being built. One piece at a time; a new one fades in over the old.
 */
export type { Mood } from './pieces'
import type { Mood } from './pieces'
type Piece = Mood | 'match-hot' | 'hum'
const book = made as Record<Piece, { long: number; mark: string }>
/** How loud a piece is heard; all files are equally loud, at -19 LUFS. The story and the match are the same, and only the charge stands out. */
const LOUD: Partial<Record<Piece, number>> = { road: 0.36, clash: 0.4, charge: 0.46, 'match-hot': 0.36, match: 0.29, winter: 0.28, win: 0.46, lose: 0.44, draw: 0.44, begin: 0.4, hum: 0.28 }
const USUAL = 0.32
const ONCE = new Set<Piece>(['win', 'lose', 'draw', 'begin', 'hum'])
/** A breath between the end of a piece and its beginning. */
const BREATH = 500

/** How much of the music the player wants to hear. */
const share = () => useSettings.getState().music
/** Whether music can be heard now. Where it is turned all the way down it stands still, which also works on a phone that lets no page set a loudness. */
const sounds = () => flowing() && share() > 0
/** Whether this device lets a page say how loud its music is. An iPhone does not. */
export const canTurnDown = () => { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5 }

/** One piece that is heard, or fades away. */
class Track {
  level = 0
  private el = new Audio()
  private moved = performance.now(); private at = -1; private due = 0; private blocked = false
  readonly piece: Piece; goal: number; private slow: number
  constructor(piece: Piece, goal: number, slow: number) {
    this.piece = piece; this.goal = goal; this.slow = slow
    this.el.preload = 'auto'; this.el.src = `${import.meta.env.BASE_URL}sounds/music/${piece}.mp3?v=${book[piece].mark}`
    this.el.volume = 0
    this.step(0, sounds())
  }
  fade(to: number, slow: number) { this.goal = to; this.slow = slow }
  /** Comes nearer to the loudness it should have. False once it is over. */
  step(dt: number, on: boolean): boolean {
    const { el } = this, t = performance.now(), way = dt / Math.max(0.05, this.slow) * Math.max(this.goal, this.level, 0.1)
    if (!on) { if (!el.paused) el.pause(); this.moved = t; return true }
    this.level += Math.max(-way, Math.min(way, this.goal - this.level))
    if (this.goal === 0 && this.level < 0.001) { this.stop(); return false }
    el.volume = Math.min(1, this.level * softened() * share())
    if (el.ended) {
      if (ONCE.has(this.piece)) return false
      this.due ||= t + BREATH
      if (t < this.due) return true
      this.due = 0; el.load() // from its beginning, also where a server cannot jump inside a file
    }
    if (el.paused && !this.blocked) { this.blocked = true; el.play().then(() => { this.blocked = false }, () => { setTimeout(() => { this.blocked = false }, 1000) }) }
    // It should be playing and does not move: it is fetched again.
    if (el.currentTime !== this.at) { this.at = el.currentTime; this.moved = t } else if (t - this.moved > 8000) { this.moved = t; el.load() }
    return true
  }
  stop() { this.el.pause(); this.el.removeAttribute('src'); this.el.load() }
  get playing() { return !this.el.paused }
  get time() { return this.el.currentTime }
}

let current: Track | null = null, wanted: Piece | null = null, heat = 0, turned = 0, ends = 0, timer: ReturnType<typeof setInterval> | undefined, last = 0
const tracks = new Set<Track>()
function run() {
  last = performance.now()
  timer ??= setInterval(() => {
    const t = performance.now(), dt = Math.min(0.5, (t - last) / 1000), on = sounds(); last = t
    for (const x of tracks) if (!x.step(dt, on)) { tracks.delete(x); if (current === x) current = null }
  }, 60)
}
function begin(piece: Piece, fade: number) {
  current?.fade(0, fade)
  current = new Track(piece, LOUD[piece] ?? USUAL, ONCE.has(piece) ? 0.05 : fade)
  tracks.add(current); run()
}
/** Plays this from now on, or as soon as sound is allowed. `null` lets the music fade out. */
export function music(mood: Mood | null, { fade = 2.4 } = {}) {
  if (!mood) return stopMusic(fade)
  // The match changes its music when it grows dangerous, but never back and forth.
  const now = performance.now(), hot = wanted === 'match-hot', piece: Piece = mood !== 'match' ? mood : now - turned < 25000 && (hot || wanted === 'match') ? wanted! : heat > (hot ? 0.4 : 0.5) ? 'match-hot' : 'match'
  if (wanted === piece && (current?.piece === piece || !context())) return
  if (mood === 'match' && piece !== wanted) { turned = now; if (hot || wanted === 'match') fade = 4 }
  wanted = piece
  whenHeard(() => { if (wanted === piece && current?.piece !== piece) begin(piece, fade) })
}
export function stopMusic(fade = 1.6) { wanted = null; current?.fade(0, fade); current = null }
/** Something short that is played once. Then the music is free again. */
export const stinging = () => performance.now() < ends
export function sting(mood: 'win' | 'lose' | 'draw' | 'begin') {
  if (!sounds()) return
  wanted = mood; ends = performance.now() + (book[mood].long - 5) * 1000
  begin(mood, 0.5)
}
/** How much tension there is, from 0 to 1. */
export function tension(to: number) { heat = to }

/** The lullaby, hummed over a scene. The music makes way for it. */
let humming: Track | null = null
export function hum(gain = 1) { humming?.fade(0, 0.5); humming = new Track('hum', LOUD.hum! * gain, 0.3); tracks.add(humming); run() }
export function hushHum(fade = 1) { humming?.fade(0, fade); humming = null }
if (import.meta.env.DEV) Object.assign(window, { __music: () => [...tracks].map((t) => ({ piece: t.piece, level: t.level * softened() * share(), playing: t.playing, time: t.time })) })
