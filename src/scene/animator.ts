import * as THREE from 'three'
import type { Color, MoveEvent, Piece, PieceSymbol } from '../game/rules'
import { now as time } from '../clock'
import { calm } from '../settings'
import type { Particles } from './particles'
import { facing, live, squareToWorld } from './stage'
import { AFRAID, cower, LAST, lastFight, lastStand, quietFear } from './drama'
import { DREAD } from './dread'
import { hushed, say, speaks } from '../words'
import { FALLS, gone, MOTES, TINT, type Beats, type Living } from './living'

const ease = (t: number) => t * t * (3 - 2 * t)
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const LEAP = 2.2
/** How high or low the sign that goes with someone's words is. */
const PITCH: Record<PieceSymbol, number> = { p: 1.26, n: 1.12, b: 1, q: 0.94, r: 0.84, k: 0.75 }
/** How high the view aims while it is close to a king's face, less what it always adds. */
const CLOSE = 0.82
/** How wide the power of each kind runs when two of them push against each other. */
const WIDE: Record<PieceSymbol, number> = { p: 0.12, n: 0.18, b: 0.18, r: 0.32, q: 0.24, k: 0.3 }
/** How much faster a living piece moves while the next move waits for it. */
const RUSH = 1.8
/** The moment around a blow runs this much slower, from so long before it until so long after. */
const SLOW = 0.4, BEFORE = 0.2, AFTER = 0.12
/** How much faster than its own time a living piece acts: swift in a fight, brisk on the way, and the leap of a knight unhurried. */
const pace = (type: PieceSymbol, fights: boolean) => (type === 'n' ? (fights ? 1.2 : 1) : fights ? 1.4 : 1.25)
/** The real seconds that pass until `t` seconds into a fight at this pace whose blow falls at `hit`. */
const real = (t: number, hit: number, pace = 1) => (t + clamp((t - hit + BEFORE) / (BEFORE + AFTER)) * (BEFORE + AFTER) * (1 / SLOW - 1)) / pace

/** What each kind sounds like as its weapon flies, and as it meets another. */
const SWING: Record<PieceSymbol, string> = { p: 'swing', n: 'swing-heavy', b: 'swing-light', r: 'swing-heavy', q: 'swing-wind', k: 'swing-heavy' }
const MEETS: Record<PieceSymbol, string> = { p: 'steel', n: 'stonehit', b: 'spellhit', r: 'stonehit', q: 'spellhit', k: 'steel' }
/** Seconds that a swing is heard before it lands. */
const FLY = 0.22

interface Track { ids: string[]; living?: Living; /** Whoever it strikes down, awake too. */ foe?: Living; /** When the blow falls, if the moment is drawn out. */ blow?: number; /** How much faster than real time it is acted out. */ pace?: number; /** The fear of a king: cut short when he is called to move, or is safe again. */ fear?: Beats; /** A piece that still has to form out of light. */ born?: boolean; wait: number; time: number; length: number; pose(t: number): void; cues: [number, () => void][]; done(): void }

/** What the pieces feel, from nothing more than anyone can see on the board. */
export interface Mood {
  /** The king in check, and where those who threaten him stand. */
  king: { id: string; at: THREE.Vector3 } | null; threats: { id: string; at: THREE.Vector3 }[]
  /** Pieces that the one now chosen could take, and where it stands. */
  marked: Set<string>; by: THREE.Vector3 | null
  /** Who has won by checkmate. */
  winner: Color | null
}
export const EVEN: Mood = { king: null, threats: [], marked: new Set(), by: null, winner: null }
interface Feeling { x: number; z: number; y: number; shiver: number }
/** Who feels it from how far, in squares. */
const NEAR = 2.3

/** The pieces a move involves. */
const touched = (e: MoveEvent) => [e.id, e.captured, e.rook?.id].filter((id) => id !== undefined)

/** Acts out moves the rules engine has already accepted. It runs on elapsed time, so speed never depends on frame rate. */
export class Animator {
  actors = new Map<string, { object: THREE.Object3D; color: Color }>()
  /** What kind of piece this is. */
  typeOf: (id: string) => PieceSymbol = () => 'p'
  onPromoted: (id: string, type: PieceSymbol) => void = () => {}
  /** The living bodies, a pair for each side and kind of piece, once their models have arrived. */
  living: Partial<Record<PieceSymbol, Record<Color, Living[]>>> = {}
  private tracks: Track[] = []
  /** Moves that wait, in order, until a living piece they touch has turned back into its piece. */
  private queue: { e: MoveEvent; dropped: boolean }[] = []
  private fx: Particles
  /** Shocks running out across the board. */
  private shocks: { x: number; z: number; power: number; reach: number; age: number }[] = []
  private gusts: { x: number; z: number; power: number; age: number }[] = []
  mood: Mood = EVEN
  private feelings = new Map<string, Feeling>()
  /** Things to begin once so many seconds have been acted out. */
  private later: { at: number; run: () => void }[] = []
  private shaken = new Set<string>()
  constructor(fx: Particles) {
    this.fx = fx
    live.returns = (id, wait) => this.returns(id, wait)
    live.quake = (x, z, power, reach = 1) => { if (calm()) return; this.shocks.push({ x, z, power, reach, age: 0 }); live.tremor = Math.min(1.7, live.tremor + power) }
    live.gust = (x, z, power) => { if (!calm()) this.gusts.push({ x, z, power, age: 0 }) }
  }

  /** What one piece feels now. */
  private feel(i: number, id: string, o: THREE.Object3D, color: Color): Feeling {
    const { king, threats, marked, by, winner } = this.mood, f = { x: 0, z: 0, y: 0, shiver: 0 }, { x, z } = o.position, t = live.clock
    const lean = (to: THREE.Vector3, much: number) => { const dx = to.x - x, dz = to.z - z, d = Math.hypot(dx, dz) || 1; f.x += (dx / d) * much; f.z += (dz / d) * much }
    if (winner) {
      // The winners leap for joy, and the others bow their heads.
      if (color === winner) f.y = 0.16 * Math.max(0, Math.sin(t * 4.2 + i * 1.7)); else f.z = Math.cos(facing(color)) * 0.2
    } else if (king) {
      if (id === king.id) f.shiver = 0.05
      else if (threats.some((s) => s.id === id)) lean(king.at, 0.13 + 0.05 * Math.sin(t * 3))
      else if (this.actors.get(king.id)?.color === color && Math.hypot(x - king.at.x, z - king.at.z) < NEAR) { lean(king.at, 0.1); f.shiver = 0.016; f.y = 0.05 * Math.max(0, Math.sin(t * 5 + i * 2.1)) }
    }
    if (by && marked.has(id)) { lean(by, -0.1); f.shiver = 0.034 }
    return f
  }

  /** Shocks throw the standing pieces off the marble, the near ones first and highest; gusts bend them; and what they feel shows. */
  private stir(delta: number) {
    live.tremor *= Math.exp(-5.2 * delta)
    const still = calm()
    if (still) { this.shocks = []; this.gusts = [] }
    for (const s of [...this.shocks, ...this.gusts]) s.age += delta
    this.shocks = this.shocks.filter((s) => s.age < 1.5); this.gusts = this.gusts.filter((s) => s.age < 1.7)
    const moody = !still && (this.mood !== EVEN || this.feelings.size > 0)
    if (!this.shocks.length && !this.gusts.length && !moody && !this.shaken.size) return
    const busy = new Set(this.tracks.flatMap((t) => (t.wait > 0 && t.fear ? [] : t.ids))), t = live.clock
    if (live.dragging) busy.add(live.dragging)
    let i = 0
    for (const [id, { object: o, color }] of this.actors) {
      i++
      if (busy.has(id) || !o.visible) { this.shaken.delete(id); this.feelings.delete(id); continue }
      let y = 0, x = 0, z = 0
      for (const s of this.shocks) {
        const far = Math.hypot(o.position.x - s.x, o.position.z - s.z), t = s.age - far * 0.045, v = (1.25 * s.power) / (1 + (far * 0.32) / s.reach)
        // Thrown up and pulled back by gravity, then a smaller second hop.
        const up = (2 * v) / 9.8, hop = t < 0 ? 0 : t < up ? v * t - 4.9 * t * t : t < up * 1.45 ? 0.45 * v * (t - up) - 4.9 * (t - up) ** 2 : 0
        y = Math.max(y, hop)
      }
      x = y * Math.sin(i * 2.4) * 1.3; z = y * Math.cos(i * 1.7) * 1.3
      for (const s of this.gusts) {
        const dx = o.position.x - s.x, dz = o.position.z - s.z, far = Math.hypot(dx, dz), t = s.age - far * 0.07
        if (far < 0.4 || far > 4.5 || t < 0) continue
        // Bent away and a little round, then swaying back upright.
        const k = 0.42 * s.power * Math.exp(-far * 0.42) * Math.sin(t * 7.5) * Math.exp(-t * 2.6)
        x += ((dx - dz * 0.5) / far) * k; z += ((dz + dx * 0.5) / far) * k
      }
      if (moody) {
        const to = this.feel(i, id, o, color), f = this.feelings.get(id) ?? { x: 0, z: 0, y: 0, shiver: 0 }, k = 1 - Math.exp(-7 * delta)
        for (const key of ['x', 'z', 'y', 'shiver'] as const) f[key] += (to[key] - f[key]) * k
        if (Math.abs(f.x) + Math.abs(f.z) + f.y + f.shiver > 0.002) this.feelings.set(id, f); else this.feelings.delete(id)
        x += f.x + Math.sin(t * 43 + i) * f.shiver; z += f.z + Math.sin(t * 37 + i * 2) * f.shiver; y = Math.max(y, f.y)
      }
      const moved = Math.abs(x) + Math.abs(z) + y > 0.0005
      if (!moved && !this.shaken.has(id)) continue
      if (moved) this.shaken.add(id); else this.shaken.delete(id)
      const home = facing(color)
      o.position.y = moved ? y : 0
      // `x` and `z` say which way it leans over the board, whichever way it faces.
      o.rotation.set(moved ? z : 0, home, moved ? -x * Math.cos(home) : 0)
    }
    if (this.shocks.length || this.gusts.length || (this.mood.winner && live.level < 2)) live.shadowsDirty = true
  }

  moving(id: string) { return this.waiting(id) || this.tracks.some((t) => t.ids.includes(id)) }
  /** Whether a move of this piece has been played but not yet begun to show. */
  waiting(id: string) { return this.queue.some(({ e }) => touched(e).includes(id)) }

  /** Puts every piece exactly where the rules say it is. */
  place(pieces: Piece[]) {
    this.shocks = []; this.gusts = []; this.shaken.clear(); this.feelings.clear(); this.later = []; this.mood = EVEN; live.tremor = 0
    this.fx.power.clear(); hushed()
    this.tracks = []
    this.queue = []
    live.film = null
    live.settled = time()
    this.release()
    for (const id of [...this.faded.keys()]) this.unfade(id)
    for (const p of pieces) this.rest(p.id, p.square)
    live.shadowsDirty = true
  }
  /** A piece back from the stands forms on its square when its light arrives. */
  private returns(id: string, wait: number) {
    const o = this.actors.get(id)?.object
    if (!o) return
    this.tracks = this.tracks.filter((t) => !t.born || t.ids[0] !== id)
    o.scale.setScalar(0.001)
    this.tracks.push({ ids: [id], born: true, wait, time: 0, length: 0.45, cues: [[0.01, () => { live.hear('form', o.position, 0.8); this.fx.vanish(o.position.x, o.position.z, MOTES[this.actors.get(id)!.color]) }]], pose: (t) => { const k = 1 - (1 - t) ** 3; o.scale.set(k, k + 0.4 * Math.sin(t * Math.PI), k) }, done: () => o.scale.setScalar(1) })
  }
  /** Returns a piece the player let go of. The others carry on. */
  home(p: Piece) {
    this.finish([p.id])
    this.release()
    this.rest(p.id, p.square)
    live.shadowsDirty = true
  }
  private release() {
    for (const l of Object.values(this.living).flatMap((s) => [...s.w, ...s.b])) if (!this.tracks.some((t) => t.living === l || t.foe === l)) l.hide()
  }
  /** Whether this piece comes alive instead of being carried by hand. */
  rides(id: string, type: PieceSymbol) { return !!this.living[type] && !calm() && this.actors.has(id) }
  /** The body already standing in for this piece, or a free one. */
  private body(id: string, type: PieceSymbol, color: Color) { const all = this.living[type]![color]; return all.find((l) => l.rider === id) ?? all.find((l) => !l.rider) }
  /** The player is holding a piece: it stays on its square and fills with light, once any move of its own is over. */
  hold(p: Piece, delta: number) {
    const living = this.moving(p.id) ? undefined : this.body(p.id, p.type, p.color)
    if (!living) return
    const a = this.actors.get(p.id)!
    a.object.visible = false
    living.hold(p.id, squareToWorld(p.square!), facing(p.color), delta)
    live.shadowsDirty = true
  }
  private rest(id: string, square: Piece['square']) {
    const a = this.actors.get(id)
    if (!a) return
    a.object.visible = !!square
    if (square) squareToWorld(square, a.object.position)
    a.object.rotation.set(0, facing(a.color), 0)
    a.object.scale.setScalar(1)
  }

  /** Completes at once whatever these pieces are doing. */
  finish(ids: string[]) {
    for (const t of [...this.tracks]) if (t.ids.some((id) => ids.includes(id))) this.end(t)
  }
  private end(t: Track) {
    this.tracks.splice(this.tracks.indexOf(t), 1)
    for (const [, cue] of t.cues.splice(0)) cue()
    t.done()
    live.shadowsDirty = true
  }

  update(delta: number) {
    live.clock += delta
    if (this.later.length) { const due = this.later.filter((l) => l.at <= live.clock); this.later = this.later.filter((l) => l.at > live.clock); for (const l of due) l.run() }
    this.stir(delta)
    for (const t of this.tracks) if (t.fear && (this.mood.king?.id !== t.ids[0] || live.dragging === t.ids[0] || this.queue.some(({ e }) => touched(e).includes(t.ids[0])))) this.calmDown(t)
    // The longer the line of waiting moves, the greater the hurry.
    const rush = Math.min(4, RUSH + 0.7 * Math.max(0, this.queue.length - 1))
    for (const t of [...this.tracks]) {
      let dt = t.living && (this.queue.length || t.ids[0] === live.dragging) ? delta * rush : delta
      if (t.blow !== undefined && !this.queue.length && t.time > t.blow - BEFORE && t.time < t.blow + AFTER) dt *= SLOW
      if (t.wait > 0) { t.wait -= dt; if (t.wait > 0) continue; dt = -t.wait; t.wait = 0 }
      dt *= t.pace ?? 1
      t.time += dt
      const p = t.time / t.length
      if (p >= 1) { this.end(t); continue }
      t.pose(p)
      while (t.cues.length && t.cues[0][0] <= p) t.cues.shift()![1]()
      live.shadowsDirty = true
    }
    while (this.queue.length && this.ready(this.queue[0].e)) { const { e, dropped } = this.queue.shift()!; this.start(e, dropped) }
    live.away.clear()
    for (const t of this.tracks) if (t.living) live.away.add(t.ids[0])
    for (const { e } of this.queue) live.away.add(e.id)
  }

  /** Runs something once so many seconds have been acted out, unless the board is set up anew before. */
  after(seconds: number, run: () => void) { this.later.push({ at: live.clock + seconds, run }) }

  /** The king in check comes alive and is afraid. */
  fear(id: string, threat: THREE.Vector3) {
    const actor = this.actors.get(id)
    if (!actor || !this.rides(id, 'k') || this.moving(id) || live.dragging === id) return
    const living = this.body(id, 'k', actor.color)
    if (!living || living.rider) return
    const { beats, part } = cower(actor.object.position.clone().setY(0), facing(actor.color), threat)
    living.perform(id, actor.object.position.clone().setY(0), facing(actor.color), beats, part)
    actor.object.visible = false
    const track: Track = { ids: [id], living, fear: beats, wait: 0, time: 0, length: beats.end, cues: [], pose: (p) => living.pose(p * track.length), done: () => { living.hide(); const o = actor.object; o.visible = true; o.position.y = 0; o.rotation.set(0, facing(actor.color), 0) } }
    this.tracks.push(track)
  }
  /** Safe, or called to move: he takes heart and turns back at once. */
  private calmDown(t: Track) {
    const b = t.fear!, fold = Math.max(b.open + 0.1, t.time + 0.2)
    t.fear = undefined
    if (fold >= b.fold) return
    b.land = fold - 0.1; b.fold = fold; b.set = fold + 0.7; b.end = fold + 1
    t.length = b.end
  }

  /** Seconds that the end of a king takes: his fear, and the last fight of the two. */
  static readonly LAST = AFRAID + real(LAST.end, LAST.hit) + 0.4
  /** Seconds that the fear of a king takes when no fight follows it. */
  static readonly QUIET = DREAD.rises + 2.6
  /** What is heard while a king is afraid, and seen from close by. */
  private dreads(at: THREE.Vector3, home: number): [number, () => void][] {
    const beat = (t: number, loud: number): [number, () => void] => [t, () => live.hear('heart', null, loud)]
    return [
      [0.05, () => live.hear('wake-k', at, 0.7)], [DREAD.shock, () => live.hear('gasp', at)],
      // His heart beats faster and faster, and stops for a moment as his knees give way.
      ...[1.7, 2.3, 2.8, 3.25, 3.65, 4, 4.3, 4.58, 4.85, 5.1, 5.34].map((t, i) => beat(t, 0.55 + i * 0.045)),
      [DREAD.tremble + 0.1, () => live.hear('tremble', at)], [DREAD.despair + 0.75, () => { live.hear('knees', at); live.quake(at.x, at.z, 0.35, 1.6); this.fx.footfall(at.x + Math.sin(home) * 0.2, at.z + Math.cos(home) * 0.2) }],
      [DREAD.despair + 1.3, () => live.hear('despair', at)],
    ]
  }
  /** With reduced effects: he wakes, is afraid, and turns back into his piece. */
  quietly(loser: string, threat: THREE.Vector3) {
    const actor = this.actors.get(loser), living = this.living.k && actor && this.body(loser, 'k', actor.color)
    if (!actor || !living) return
    if (this.tracks.length || this.queue.length) return this.after(0.1, () => this.quietly(loser, threat))
    const at = actor.object.position.clone().setY(0), home = facing(actor.color), { beats, part } = quietFear(at, home, threat, live.eye)
    living.perform(loser, at, home, beats, part)
    actor.object.visible = false
    this.tracks.push({ ids: [loser], living, wait: 0, time: 0, length: beats.end, cues: this.dreads(at, home).map(([t, cue]) => [t / beats.end, cue]), pose: (p) => living.pose(p * beats.end), done: () => { living.hide(); actor.object.visible = true; actor.object.rotation.set(0, home, 0) } })
  }
  /** The king who lost comes alive and is afraid. Then the other one wakes too, both rise over the board and fight. The whole arena shakes with it, and the one who lost goes to his seat. */
  finale(winner: string, loser: string, threat: THREE.Vector3) {
    const a = this.actors.get(winner), b = this.actors.get(loser)
    if (!a || !b || !this.rides(winner, 'k') || !this.rides(loser, 'k')) return
    if (this.tracks.length || this.queue.length) return this.after(0.1, () => this.finale(winner, loser, threat))
    const [one, two] = [this.body(winner, 'k', a.color), this.body(loser, 'k', b.color)]
    if (!one || !two) return
    const side = a.object.position.x < b.object.position.x ? -1 : 1, at = (o: THREE.Object3D) => o.position.clone().setY(0)
    const first = lastFight(at(a.object), facing(a.color), side, true), second = lastStand(at(b.object), facing(b.color), side < 0 ? 1 : -1, threat)
    two.perform(loser, at(b.object), facing(b.color), second.beats, second.part, second.lost)
    b.object.visible = false
    const { fx } = this, way = new THREE.Vector3(-side, 0, 0), mid = new THREE.Vector3(0, LAST.high + 1, 0), ta = TINT[a.color], tb = TINT[b.color], cues: [number, () => void][] = []
    const blow = (n: number) => () => {
      fx.clash(mid.x, mid.y, mid.z); fx.power.dome(mid, way, 1.6 + n * 0.8, 0.9, ta, tb); fx.power.ring(0, 0, 6 + n * 2, 1.6, n % 2 ? tb : ta); fx.power.slash(mid, 0, n * 2.1, 1.5, n % 2 ? tb : ta)
      fx.crumble(0.7 + n * 0.3); live.quake(0, 0, 1 + n * 0.2, 9); live.hear('duel-steel', mid); live.hear(n ? 'quake' : 'earthquake', null, 0.8)
    }
    LAST.clashes.forEach((c, n) => cues.push([c - FLY, () => live.hear('swing-heavy', mid, 1, FLY)], [c, blow(n)]))
    // Time slows down before the last blow, and so does its sound.
    cues.push([LAST.hit - FLY, () => { live.hear('silence', null, 1, FLY / SLOW); live.hear('swing-heavy', mid, 1, FLY / SLOW) }])
    cues.push([1.0, () => live.hear('wake-k', a.object.position)], [2.4, () => live.hear('leap')])
    // Power against power: the colosseum trembles from the board to the highest row.
    const from = LAST.clashes[2] + 0.35
    cues.push([from, () => { fx.power.dome(mid, way, 3.6, LAST.hit - from + 0.2, ta, tb, 1.2); live.hear('surge') }])
    for (let t = from; t < LAST.hit; t += 0.17) cues.push([t, () => { live.quake(0, 0, 0.34, 9); fx.crumble(0.25); fx.clash(mid.x, mid.y, mid.z) }])
    cues.push([LAST.hit, () => {
      fx.power.bolt(0, 0, ta, 0.9, 14); fx.power.dome(mid, way, 6.5, 1.5, ta, ta); fx.power.ring(0, 0, 13, 2.2, ta, 1.2); fx.power.ring(0, 0, 8, 1.5, tb)
      fx.crumble(2.2); live.quake(0, 0, 1.7, 9); live.hear('blow-k', mid); live.hear('bolt', mid); live.hear('earthquake')
    }])
    for (let t = LAST.hit + 0.3, n = 0; n < 5; t += 0.32, n++) cues.push([t, () => { live.quake(0, 0, 0.5 - n * 0.09, 9); fx.crumble(0.5 - n * 0.08) }])
    cues.push([LAST.hit + 0.5, () => live.hear('die-k', mid)], [LAST.felled - 0.3, () => live.felled(loser, new THREE.Vector3(-side * 2.3, LAST.high + 1.3, 0))])
    cues.push([8.7, () => { live.hear('end'); fx.landing(a.object.position.x, a.object.position.z); live.quake(a.object.position.x, a.object.position.z, 0.5, 2) }])
    // First from before his face, sinking with him as he goes down, and then from beside the two in the air.
    const king = at(b.object), home = facing(b.color), close = this.portrait(loser, king, home, threat)
    let fights = false
    const away = king.clone().sub(threat).setY(0).normalize()
    live.settled = Math.max(live.settled, time() + Animator.LAST * 1000)
    const whole = AFRAID + LAST.end
    this.tracks.push({
      ids: [winner, loser], living: one, foe: two, blow: AFRAID + LAST.hit, wait: 0, time: 0, length: whole,
      cues: [...this.dreads(king, home), ...cues.map(([t, cue]): [number, () => void] => [t + AFRAID, cue])].sort((x, y) => x[0] - y[0]).map(([t, cue]) => [t / whole, cue]),
      pose: (p) => {
        const t = p * whole
        two.pose(t)
        close.at.copy(king).addScaledVector(away, 0.14).y = CLOSE - 0.42 * ease(span(t, DREAD.despair, DREAD.despair + 1)) + 0.42 * ease(span(t, DREAD.rises, DREAD.rises + 1))
        if (t < AFRAID) return
        if (!fights) {
          fights = true
          one.perform(winner, at(a.object), facing(a.color), first.beats, first.part)
          a.object.visible = false
          live.film = { at: new THREE.Vector3(0, LAST.high + 0.1, 0), way: new THREE.Vector3(1, 0, 0), others: [], from: live.clock + 1.1, until: live.clock + real(8.9, LAST.hit), reach: 2.1 }
        }
        one.pose(t - AFRAID)
      },
      done: () => { one.hide(); two.hide(); a.object.visible = true; a.object.position.y = 0; a.object.rotation.set(0, facing(a.color), 0) },
    })
  }

  /** The view from before a king's face, a little to the side where fewer pieces stand in the way. */
  portrait(id: string, at: THREE.Vector3, home: number, threat: THREE.Vector3) {
    const turn = home + THREE.MathUtils.clamp(Math.atan2(Math.sin(Math.atan2(threat.x - at.x, threat.z - at.z) - home), Math.cos(Math.atan2(threat.x - at.x, threat.z - at.z) - home)), -0.6, 0.6)
    const others = [...this.actors].flatMap(([k, a]) => (k !== id && a.object.visible ? [a.object.position.clone()] : []))
    return (live.film = { at: at.clone().setY(CLOSE), way: new THREE.Vector3(-Math.cos(turn), 0, Math.sin(turn)), others, from: live.clock + 0.35, until: live.clock + AFRAID + 1.1, reach: 0.44, front: true, blow: live.clock + DREAD.tremble + 0.6 })
  }

  /** Every piece finishes its change: a move that touches a living one, or needs a body when none is free, has to wait. */
  private ready(e: MoveEvent) {
    const ids = touched(e)
    return !this.tracks.some((t) => t.living && ids.includes(t.ids[0])) && (!this.rides(e.id, e.type) || !!this.body(e.id, e.type, this.actors.get(e.id)!.color)) && (!e.captured || !this.wakes(e) || !!this.prey(e.captured))
  }

  /** Whether whoever is taken comes alive to face it. */
  wakes(e: MoveEvent) { return !!e.captured && this.rides(e.id, e.type) && this.rides(e.captured, this.typeOf(e.captured)) }
  private prey(id: string) { return this.body(id, this.typeOf(id), this.actors.get(id)!.color) }

  play(e: MoveEvent, dropped: boolean) {
    if (!this.queue.length && this.ready(e)) return this.start(e, dropped)
    const now = time(), alive = this.rides(e.id, e.type)
    const rest = this.tracks.filter((t) => t.living).map((t) => (t.fear ? 1.2 : (t.length - t.time) / RUSH / (t.pace ?? 1)))
    const starts = Math.max(0, ...rest, this.queue.length ? (live.settled - now) / 1000 : 0)
    // A piece keeps its pace from square to square, so a move like this one tells how long it will take.
    const beats = alive ? this.living[e.type]![this.actors.get(e.id)!.color][0].rehearse(...this.way(e)) : null
    this.announce(beats, starts, 0.75, e)
    live.settled = now + (starts + (beats ? (this.wakes(e) ? real(this.whole(e, beats), beats.hit, pace(e.type, true)) : beats.end / pace(e.type, false)) : 1.3)) * 1000
    this.queue.push({ e, dropped })
  }

  /** A fight is over when the winner is porcelain again and nothing is left of the other. */
  private whole(e: MoveEvent, beats: Beats) { return Math.max(beats.end, beats.hit + gone(e.type) + 0.05) }

  private start(e: MoveEvent, dropped: boolean) {
    // Other pieces may still be arriving; only those in this move have to be ready for it.
    this.finish(touched(e))
    this.tracks = this.tracks.filter((t) => !t.ids[0].startsWith('words-')); hushed()
    const actor = this.actors.get(e.id)!
    const { object: o } = actor
    const to = squareToWorld(e.to)
    const victim = e.captured ? this.actors.get(e.captured) : undefined
    const hit = () => {
      if (!victim) return
      victim.object.visible = false
      const v = squareToWorld(e.capturedOn!)
      if (!calm()) { live.hear('shatter', v); this.fx.capture(v.x, v.z, victim.color === 'w') }
      live.felled(e.captured!, v)
    }
    const arrive = () => {
      this.rest(e.id, e.to)
      if (e.promotion) {
        this.onPromoted(e.id, e.promotion)
        live.risen(e.id, e.promotion, to)
        if (!calm()) this.fx.promotion(to.x, to.z)
      }
    }
    live.lands = 0.1; live.alive = null
    let length: number
    const alive = this.rides(e.id, e.type), still = calm()
    if (still) length = this.glide(o, e, dropped, to, hit, arrive)
    else if (alive) length = this.ride(actor, e, to, hit, arrive)
    else if (dropped) {
      // The player carried the piece here, so it only settles onto its square.
      const from = o.position.clone()
      length = 0.18
      this.tracks.push({
        ids: [e.id], wait: 0, time: 0, length, cues: [[0.75, hit]],
        pose: (t) => { o.position.lerpVectors(from, to, ease(t)); o.position.y = from.y * (1 - t * t) },
        done: () => { arrive(); this.fx.puff(to.x, to.z) },
      })
    } else length = this.travel(actor, e, to, hit, arrive)
    if (!alive) this.announce(null, 0, still ? length : dropped ? 0.12 : e.type === 'n' ? 0.7 : 0.75, e)
    live.settled = Math.max(live.settled, time() + length * 1000)
    if (e.rook && this.rides(e.rook.id, 'r') && this.body(e.rook.id, 'r', actor.color)) this.follow(e.rook, actor.color, length)
    else if (e.rook) {
      const { id } = e.rook, rook = this.actors.get(id)!.object
      const a = squareToWorld(e.rook.from), b = squareToWorld(e.rook.to), edge = Math.sign(a.z) * 0.78
      this.tracks.push({
        ids: [id], wait: length, time: 0, length: still ? 1.5 : 0.85, cues: [],
        // Behind the king, on the board-edge side, so the two never overlap.
        pose: (t) => {
          rook.position.lerpVectors(a, b, ease(span(t, 0.15, 0.85)))
          rook.position.z = a.z + edge * Math.min(ease(span(t, 0, 0.22)), 1 - ease(span(t, 0.78, 1)))
        },
        done: () => { this.rest(id, e.rook!.to); if (!still) this.fx.puff(b.x, b.z) },
      })
    }
  }

  private way(e: MoveEvent): [THREE.Vector3, THREE.Vector3, number, THREE.Vector3 | null, THREE.Vector3[]] {
    const from = squareToWorld(e.from), to = squareToWorld(e.to), mid = from.clone().lerp(to, 0.5)
    // A knight passes between the two squares in the middle of its way, and leaps higher when someone stands there.
    const over = e.type === 'n' ? [...this.actors].filter(([id, { object: o }]) => id !== e.id && id !== e.captured && o.visible && Math.hypot(o.position.x - mid.x, o.position.z - mid.z) < 0.6).map(([, a]) => a.object.position.clone()) : []
    return [from, to, facing(this.actors.get(e.id)!.color), e.captured ? squareToWorld(e.capturedOn!) : null, over]
  }
  /** Tells the sounds and panels when the move will reach its moments. */
  private announce(beats: Beats | null, late: number, lands: number, e: MoveEvent) {
    const fight = !!beats && this.wakes(e), quick = pace(e.type, fight), at = (t: number) => late + (fight ? real(t, beats!.hit, quick) : t / quick)
    live.lands = beats ? at(e.captured ? beats.hit : beats.land) : late + lands
    live.alive = beats && { type: e.type, wakes: late, goes: at(beats.go), steps: beats.steps.map(at), blinks: (beats.blinks ?? []).map(at), rolls: e.type === 'r' ? [[at(beats.go), at(beats.land)]] : [], folds: at(beats.fold), soars: fight ? at(beats.hit + gone(e.type) - 1.2) : undefined }
  }

  /** The piece comes alive on its square, makes the move, and turns back into porcelain where it arrives. */
  private ride({ object, color }: { object: THREE.Object3D; color: Color }, e: MoveEvent, to: THREE.Vector3, hit: () => void, arrive: () => void) {
    const living = this.body(e.id, e.type, color)!, way = this.way(e), [from] = way, horse = e.type === 'n', quick = pace(e.type, this.wakes(e))
    const lead = living.begin(e.id, ...way), { beats } = living, length = this.wakes(e) ? this.whole(e, beats) : beats.end, tint = TINT[color]
    object.visible = false
    const foe = this.wakes(e) ? this.prey(e.captured!) : undefined, fight = foe ? this.fight(e, foe, beats, lead) : []
    const { power } = this.fx, cues: Track['cues'] = [
      [beats.go, () => { if (horse) { live.hear('leap', from); this.fx.puff(from.x, from.z); this.fx.strike(from.x, from.z, MOTES[color]); power.ring(from.x, from.z, 1.6, 0.9, tint, 0.8) } }],
      ...(foe ? fight : [[beats.hit, hit] as Track['cues'][number]]),
      [beats.land, () => {
        if (!horse) { this.fx.puff(to.x, to.z); return }
        // The horse comes down with the thunder.
        this.fx.landing(to.x, to.z); this.fx.strike(to.x, to.z, MOTES[color]); power.bolt(to.x, to.z, tint); power.ring(to.x, to.z, 3, 1.2, tint); live.quake(to.x, to.z, 0.6, 1.6); live.hear('hoofland', to); live.hear('bolt', to, 0.55)
      }],
    ]
    // A horse has no voice on the board, and in a fight even its hooves are silent: only its landing and the blow are heard.
    if (horse && !e.captured) cues.push([beats.go - 0.45, () => live.hear('hooves', from)])
    if (e.type === 'b') cues.push([beats.go - 0.55, () => { power.seal(from.x, from.z, 0.95, 1.5, tint); live.hear('light', from, 0.45) }], [beats.land - 0.15, () => power.seal(to.x, to.z, 0.95, 1.8, tint)])
    this.tracks.push({
      ids: [e.id], living, foe, blow: foe && beats.hit, pace: quick, wait: 0, time: lead, length, cues: cues.sort((a, b) => a[0] - b[0]).map(([at, cue]) => [at / length, cue]),
      pose: (t) => { living.pose(t * length); foe?.pose(t * length) },
      done: () => { living.hide(); foe?.hide(); arrive() },
    })
    this.announce(beats, -lead / quick, 0, e)
    return (foe ? real(length, beats.hit, quick) : length / quick) - lead / quick
  }

  /** The other side of a capture: the one attacked wakes, faces the blow, and goes up in light on its way to its seat. */
  private fight(e: MoveEvent, foe: Living, beats: Beats, lead: number): Track['cues'] {
    const id = e.captured!, victim = this.actors.get(id)!, at = squareToWorld(e.capturedOn!), from = squareToWorld(e.from), way = at.clone().sub(from).normalize(), { hit, clashes = [] } = beats, colors = MOTES[victim.color]
    const struck = e.type === 'n' ? hit - 0.15 : hit, over = struck + gone(e.type), type = this.typeOf(id)
    foe.face(id, at, facing(victim.color), { by: e.type, way, struck, clashes, faces: Math.atan2(-way.x, -way.z) })
    foe.pose(lead)
    victim.object.visible = false
    const quick = pace(e.type, true), now = live.clock - lead / quick, { fx } = this, mine = TINT[this.actors.get(e.id)!.color], theirs = TINT[victim.color]
    live.film = { at: at.clone().addScaledVector(way, -0.45), way, others: [...this.actors].flatMap(([k, a]) => (k !== id && k !== e.id && a.object.visible ? [a.object.position.clone()] : [])), from: now + Math.max(0.3, beats.go - (e.type === 'n' ? 1 : 0.5)) / quick, until: now + real(over, hit, quick) - 0.4, blow: now + real(struck, hit, quick), reach: e.type === 'n' ? 1.25 : 1 }
    /** Alike against alike, power answers power and the shock runs far. */
    const equal = type === e.type, mid = at.clone().addScaledVector(way, -0.5).setY(0.95), yaw = Math.atan2(way.x, way.z)
    const cues: [number, () => void][] = clashes.map((c, n) => [c, () => {
      fx.clash(mid.x, mid.y, mid.z); fx.power.dome(mid, way, (equal ? 1.1 : 0.75) + n * 0.2, 0.6, mine, theirs); if (equal) fx.power.ring(mid.x, mid.z, 3.4 + n * 0.5, 1, n % 2 ? theirs : mine, 0.8)
      live.quake(mid.x, mid.z, (equal ? 0.4 : 0.24) + n * 0.06, equal ? 2 : 1.2); live.hear(MEETS[e.type], mid); live.hear(MEETS[type], mid, equal ? 1 : 0.6, 0.03)
      if (n % 2) this.power(e.type, mid, way, yaw, mine, n); else this.power(type, mid, way, yaw + Math.PI, theirs, n)
    }])
    // First each shows the power it has: the attacker, and then the one who answers.
    const stands = at.clone().addScaledVector(way, -0.95), shows = clashes.length ? clashes[0] - 1.05 : beats.go - 0.75
    cues.push([shows, () => this.unleash(e.type, clashes.length ? stands : from, yaw, mine)], [shows + 0.55, () => { this.unleash(type, at, yaw + Math.PI, theirs) }])
    // A swing begins a moment before it lands, in real seconds, and time slows down before the last one.
    const flies = (c: number) => Math.max(0, c - FLY * quick), lasts = (c: number) => real(c, hit, quick) - real(flies(c), hit, quick)
    for (const c of clashes) cues.push([flies(c), () => live.hear(SWING[e.type], mid, 1, lasts(c))])
    cues.push([flies(struck), () => { live.hear(SWING[e.type], mid, 1, lasts(struck)); if (clashes.length) live.hear('silence', null, 0.7, lasts(struck)) }])
    // Whoever is attacked wakes with a start.
    if (type !== 'n') cues.push([Math.min(0.5, struck / 2), () => live.hear(`wake-${type}`, at, 0.8)])
    // Both gather all they have, and the ground trembles between them.
    if (clashes.length) for (let t = clashes.at(-1)! + 0.3, n = 0; t < hit - 0.1; t += 0.15, n++) cues.push([t, () => { if (!n) { const lasts = real(hit, hit, quick) - real(t, hit, quick); fx.power.dome(mid, way, equal ? 1 : 0.7, lasts, mine, theirs, 0.9); fx.power.stream(stands.clone().setY(mid.y), mid, WIDE[e.type], lasts, mine); fx.power.stream(at.clone().setY(mid.y), mid, WIDE[type], lasts, theirs); live.hear('surge') } live.quake(mid.x, mid.z, equal ? 0.2 : 0.12, 1.5); if (n % 2) fx.clash(mid.x, mid.y, mid.z) }])
    // Who sees a horse coming raises a shield of its own light. It does not hold.
    else cues.push([beats.go - 0.35, () => fx.power.dome(at.clone().setY(0.7), way, 1.05, (hit - beats.go + 0.4) / quick, theirs, theirs, 0.8)])
    cues.push([struck, () => { live.hear(`blow-${e.type}`, at); if (type !== 'n') live.hear(`die-${type}`, at, 1, 0.12); fx.fell(at.x, at.z, way, colors); live.quake(at.x, at.z, 0.7, 1.8); fx.power.ring(at.x, at.z, 3.4, 1.3, mine); this.fells(e.type, at, yaw, mine) }])
    // Their words fill the time in which they show their powers, and there is no time for an answer when a horse comes.
    const [strike, answer, fall] = this.exchange(e, [clashes.length ? shows - 0.35 : beats.go - 0.95, clashes.length ? shows + 0.6 : null, struck + 0.12])
    cues.push(strike, answer, fall, [over + 0.1, hushed])
    cues.push([struck + FALLS[e.type].life * 0.7 + 0.3, () => live.felled(id, at.clone().addScaledVector(way, FALLS[e.type].back).setY(1.1))])
    return cues
  }

  /** What the attacker and whoever is taken say, at three moments: a challenge, an answer if there is time for one, and a last word. Most captures pass without any, and a horse never speaks. */
  private exchange(e: MoveEvent, [strike, answer, fall]: [number, number | null, number]): Track['cues'] {
    const id = e.captured!, a = this.actors.get(e.id)!.color, b = this.actors.get(id)!.color, type = this.typeOf(id), at = squareToWorld(e.capturedOn!), from = squareToWorld(e.from)
    let left: boolean | null = null
    const words = (e.type !== 'n' || type !== 'n') && speaks()
    const speak = (who: 'strike' | 'answer' | 'fall') => {
      // The one who strikes stands left or right for the whole exchange, as it looked when the first word was said.
      left ??= at.clone().sub(from).dot(live.right) >= 0
      const own = who === 'strike', color = own ? a : b, kind = own ? e.type : type
      if (!words || kind === 'n') return
      say({ color, type: kind, part: who, left: own ? left : !left }, own ? type : e.type)
      live.hear(`say-${color}`, at, PITCH[kind])
    }
    return [[strike, () => speak('strike')], [answer ?? strike, () => { if (answer !== null) speak('answer') }], [fall, () => speak('fall')]]
  }

  /** Before the first blow each kind calls up its own power, around itself. */
  private unleash(type: PieceSymbol, at: THREE.Vector3, yaw: number, tint: THREE.Color) {
    const { power } = this.fx, { x, z } = at, high = at.clone().setY(0.9), soon = (seconds: number, run: () => void) => this.after(seconds, run)
    // The pawn: courage, drawn as three quick strokes of the sword.
    if (type === 'p') { live.hear('swing', at, 0.8, 0.28); power.ring(x, z, 1.8, 1, tint); for (let i = 0; i < 3; i++) soon(i * 0.14, () => power.slash(high, yaw + 0.4, 0.5 + i * 2.1, 0.95, tint, 0.5)) }
    // The knight: a storm around it.
    else if (type === 'n') { live.hear('bolt', at, 0.7); power.ring(x, z, 2.4, 1.1, tint); for (let i = 0; i < 3; i++) soon(i * 0.16, () => power.bolt(x + Math.sin(yaw + 1.6 + i * 2.1) * 0.5, z + Math.cos(yaw + 1.6 + i * 2.1) * 0.5, tint, 0.5, 7)) }
    // The bishop: a holy seal, and light from above.
    else if (type === 'b') { live.hear('light', at); power.seal(x, z, 1.25, 1.7, tint); power.pillar(x, z, 0.5, 6, 1.5, tint) }
    // The rook: the strength of a fortress. The ground breaks into waves and a wall of light stands round him.
    else if (type === 'r') { live.hear('quake', at); live.quake(x, z, 0.5, 2); power.dome(at.clone().setY(0.55), new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), 1.05, 1.1, tint, tint); for (let i = 0; i < 3; i++) soon(i * 0.17, () => power.ring(x, z, 1.7 + i * 0.9, 1, tint)) }
    // The queen: a whirlwind.
    else if (type === 'q') { live.hear('gust', at); live.gust(x, z, 1.1); power.wind(x, z, 1, 2.4, 1.2, tint, 0.85); power.ring(x, z, 2.6, 1.2, tint, 0.8) }
    // The king: his whole realm answers him.
    else { live.hear('quake', at); live.hear('bolt', at, 0.5); live.quake(x, z, 0.6, 3); power.pillar(x, z, 0.65, 8, 1.5, tint); power.ring(x, z, 5.5, 1.6, tint); power.slash(high, yaw + 0.4, 1.2, 1.35, tint, 0.6) }
  }
  /** The power of each kind, as its weapon meets another. */
  private power(type: PieceSymbol, at: THREE.Vector3, way: THREE.Vector3, yaw: number, tint: THREE.Color, n: number) {
    const { power } = this.fx, x = at.x - way.x * 0.4, z = at.z - way.z * 0.4
    if (type === 'p') power.slash(at, yaw + 0.5, n * 2.3 + 0.4, 0.75, tint)
    else if (type === 'k') { power.slash(at, yaw + 0.4, n * 2.1, 1.05, tint); power.ring(at.x, at.z, 5, 1.4, tint, 0.7) }
    else if (type === 'q') { power.ring(at.x, at.z, 2.6, 0.9, tint, 0.8); live.gust(at.x, at.z, 0.6) }
    else if (type === 'b') power.seal(x, z, 1, 1, tint)
    else if (type === 'n') power.bolt(at.x, at.z, tint, 0.4, 5)
    else power.ring(x, z, 2.4, 0.9, tint, 0.8)
  }
  /** And as it strikes the last blow. */
  private fells(type: PieceSymbol, at: THREE.Vector3, yaw: number, tint: THREE.Color) {
    const { power } = this.fx, high = at.clone().setY(0.9)
    if (type === 'p') { power.slash(high, yaw + 0.5, 0.6, 1.15, tint, 0.6); power.slash(high, yaw + 0.5, 2.6, 1.15, tint, 0.7) }
    else if (type === 'k') { power.slash(high, yaw + 0.4, 1.2, 1.7, tint, 0.7); power.ring(at.x, at.z, 8, 2, tint) }
    else if (type === 'q') { power.wind(at.x, at.z, 1.2, 3.2, 2.6, tint, 1.2); live.gust(at.x, at.z, 1.3); }
    else if (type === 'b') { power.seal(at.x, at.z, 1.3, 2.4, tint); power.pillar(at.x, at.z, 0.6, 7, 2.2, tint) }
    else if (type === 'n') { power.bolt(at.x, at.z, tint, 0.8, 11) }
    else { power.ring(at.x, at.z, 4.6, 1.6, tint) }
  }

  /** Castling: once the king has arrived, his rook comes round behind him, on the side of the board's edge. */
  private follow(rook: NonNullable<MoveEvent['rook']>, color: Color, wait: number) {
    const living = this.body(rook.id, 'r', color)!, a = squareToWorld(rook.from), b = squareToWorld(rook.to), edge = Math.sign(a.z) * 0.8, { object } = this.actors.get(rook.id)!
    const way = Math.sign(b.x - a.x) * 0.45
    living.begin(rook.id, a, b, facing(color), null, [new THREE.Vector3(a.x + way, 0, a.z + edge), new THREE.Vector3(b.x - way * 0.6, 0, b.z + edge)])
    const { beats } = living, length = beats.end, quick = pace('r', false)
    object.visible = false
    living.pose(0)
    this.tracks.push({ ids: [rook.id], living, pace: quick, wait, time: 0, length, cues: [[beats.land / length, () => this.fx.puff(b.x, b.z)]], pose: (t) => living.pose(t * length), done: () => { living.hide(); this.rest(rook.id, rook.to) } })
    if (live.alive) live.alive.rolls.push([wait + beats.go / quick, wait + beats.land / quick])
    live.settled = Math.max(live.settled, time() + (wait + length / quick) * 1000)
  }

  /** With reduced effects a piece only slides over to its square, without haste, and whoever is taken fades away. */
  private glide(o: THREE.Object3D, e: MoveEvent, dropped: boolean, to: THREE.Vector3, hit: () => void, arrive: () => void) {
    const from = dropped ? o.position.clone() : squareToWorld(e.from), path = to.clone().sub(from), over = this.way(e)[4].length ? 0.62 : 0.05
    const length = dropped ? 0.3 : Math.min(2.2, 1 + 0.16 * Math.max(Math.abs(path.x), Math.abs(path.z)))
    this.tracks.push({
      ids: [e.id], wait: 0, time: 0, length, cues: [], done: arrive,
      pose: (t) => { o.position.lerpVectors(from, to, ease(t)); o.position.y = dropped ? from.y * (1 - ease(t)) : over * Math.sin(Math.PI * ease(t)) ** 0.8 },
    })
    const victim = e.captured && this.actors.get(e.captured)?.object
    if (victim) {
      const fade = this.fade(e.captured!, victim), long = 0.7
      this.tracks.push({ ids: [`words-${e.id}`], wait: 0.1, time: 0, length: length + 1.5, pose: () => {}, done: hushed, cues: this.exchange(e, [0.01, null, Math.min(0.9, (length * 0.72 - 0.1) / (length + 1.5))]) })
      this.tracks.push({
        ids: [e.captured!], wait: Math.max(0, length * 0.72 - long), time: 0, length: long, cues: [[0.01, () => live.hear('vanish', victim.position, 0.6)]],
        pose: (t) => fade(1 - ease(t)), done: () => { hit(); this.unfade(e.captured!) },
      })
    }
    return length
  }
  /** Pieces share their materials, so one that fades gets its own until it is gone. */
  private faded = new Map<string, () => void>()
  private fade(id: string, o: THREE.Object3D) {
    this.unfade(id)
    const own: THREE.Material[] = [], back: [THREE.Mesh, THREE.Material][] = []
    return (left: number) => {
      if (!own.length) {
        o.traverse((m) => {
          if (!(m instanceof THREE.Mesh)) return
          const was = m.material as THREE.Material, mine = was.clone()
          mine.onBeforeCompile = was.onBeforeCompile; mine.customProgramCacheKey = was.customProgramCacheKey; mine.transparent = true
          back.push([m, was]); own.push(mine); m.material = mine
        })
        this.faded.set(id, () => { for (const [m, was] of back) m.material = was; for (const m of own) m.dispose() })
      }
      for (const m of own) m.opacity = left
    }
  }
  private unfade(id: string) { this.faded.get(id)?.(); this.faded.delete(id) }

  private travel(actor: { object: THREE.Object3D; color: Color }, e: MoveEvent, to: THREE.Vector3, hit: () => void, arrive: () => void) {
    const { object: o, color } = actor
    const from = squareToWorld(e.from)
    const path = to.clone().sub(from), distance = path.length()
    const squares = Math.max(Math.abs(path.x), Math.abs(path.z))
    const strikes = !!e.captured && e.capturedOn === e.to
    const home = facing(color)
    let turn = Math.atan2(path.x, path.z) - home
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    const lean = new THREE.Vector3(path.z, 0, -path.x).normalize() // axis that tips the piece forwards
    const tip = new THREE.Quaternion(), yaw = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
    const orient = (t: number, forward: number, sway = 0) => {
      const k = ease(span(t, 0, 0.18)) * (1 - ease(span(t, 0.84, 1)))
      yaw.setFromAxisAngle(UP, home + turn * k + sway)
      o.quaternion.copy(tip.setFromAxisAngle(lean, forward)).multiply(yaw)
    }
    let length = Math.min(1.3, 0.5 + 0.12 * squares)
    const cues: Track['cues'] = []
    let pose: Track['pose']

    if (e.type === 'n') {
      length = 0.8
      pose = (t) => {
        const crouch = Math.sin(span(t, 0, 0.2) * Math.PI) + 0.8 * Math.sin(span(t, 0.88, 1) * Math.PI)
        const air = span(t, 0.16, 0.9)
        o.position.lerpVectors(from, to, air)
        o.position.y = 4 * LEAP * air * (1 - air)
        o.scale.set(1 + crouch * 0.08, 1 - crouch * 0.16, 1 + crouch * 0.08)
        orient(t, air > 0 && air < 1 ? (air - 0.5) * 0.9 : 0)
      }
      cues.push([0.88, () => { hit(); this.fx.landing(to.x, to.z) }])
    } else {
      // An attacker stops just short, strikes, then steps onto the square.
      const short = strikes ? Math.max(0, distance - 0.78) / distance : 1
      if (strikes) length = Math.min(1.45, length + 0.3)
      const heavy = e.type === 'r'
      // Up, across, and down again. A rook is too heavy to rise far.
      const lift = { p: 0.26, r: 0.16, b: 0.38, q: 0.42, k: 0.24, n: 0 }[e.type]
      const along = (t: number) => {
        if (!strikes) return heavy ? Math.pow(t, 2.4) * (1 - span(t, 0.8, 1)) + span(t, 0.8, 1) * ease(t) : ease(t)
        const approach = ease(span(t, 0, 0.55)) * short
        const back = Math.sin(span(t, 0.55, 0.7) * Math.PI) * 0.1 / distance
        return approach - back + ease(span(t, 0.7, 0.98)) * (1 - short)
      }
      pose = (t) => {
        const p = Math.min(1, along(t))
        o.position.lerpVectors(from, to, p)
        const moving = Math.sin(clamp(t) * Math.PI), stride = p * squares * Math.PI
        o.position.y = lift * ease(span(t, 0, 0.2)) * (1 - span(t, 0.84, 0.97) ** 2)
        // A small give on landing.
        const settle = Math.sin(span(t, 0.93, 1) * Math.PI)
        o.scale.set(1 + settle * 0.05, 1 - settle * 0.07, 1 + settle * 0.05)
        let forward = 0, sway = 0
        if (e.type === 'p') { forward = Math.sin(stride * 2) * 0.07 * moving; sway = Math.sin(stride * 2) * 0.1 * moving }
        if (e.type === 'k') { forward = Math.sin(stride) * 0.09; sway = Math.sin(stride * 2) * 0.05 }
        if (e.type === 'b') forward = moving * 0.13
        if (e.type === 'q') { forward = moving * 0.17; sway = Math.sin(p * Math.PI * 2) * 0.35 * moving }
        if (heavy) { forward = moving * -0.05; o.position.x += Math.sin(t * 150) * 0.018 * span(t, 0.88, 0.94) * (1 - span(t, 0.94, 1)) }
        if (strikes) forward += Math.sin(span(t, 0.68, 0.86) * Math.PI) * 0.32
        orient(t, forward, sway)
      }
      cues.push([0.02, () => this.fx.puff(from.x, from.z)])
      if (e.captured) cues.push([strikes ? 0.76 : 0.6, hit])
    }
    this.tracks.push({ ids: [e.id], wait: 0, time: 0, length, cues, pose, done: () => { arrive(); if (e.type === 'r' || e.type === 'q') this.fx.landing(to.x, to.z); else if (e.type !== 'n') this.fx.puff(to.x, to.z) } })
    return length
  }
}
