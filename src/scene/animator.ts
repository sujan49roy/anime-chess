import * as THREE from 'three'
import type { Color, MoveEvent, Piece, PieceSymbol } from '../game/rules'
import { calm } from '../settings'
import type { Particles } from './particles'
import { facing, live, squareToWorld } from './stage'
import { FALLS, MOTES, type Beats, type Living } from './living'

const ease = (t: number) => t * t * (3 - 2 * t)
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const LEAP = 2.2
/** How much faster a living piece moves while the next move waits for it. */
const RUSH = 1.8
/** The moment around a blow runs this much slower, from so long before it until so long after. */
const SLOW = 0.36, BEFORE = 0.24, AFTER = 0.14
/** The real seconds that pass until `t` seconds into a fight whose blow falls at `hit`. */
const real = (t: number, hit: number) => t + clamp((t - hit + BEFORE) / (BEFORE + AFTER)) * (BEFORE + AFTER) * (1 / SLOW - 1)

interface Track { ids: string[]; living?: Living; /** Whoever it strikes down, awake too. */ foe?: Living; /** When the blow falls, if the moment is drawn out. */ blow?: number; wait: number; time: number; length: number; pose(t: number): void; cues: [number, () => void][]; done(): void }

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
  private shocks: { x: number; z: number; power: number; age: number }[] = []
  private shaken = new Set<string>()
  constructor(fx: Particles) {
    this.fx = fx
    live.returns = (id, wait) => this.returns(id, wait)
    live.quake = (x, z, power) => { this.shocks.push({ x, z, power, age: 0 }); live.tremor = Math.min(1.2, live.tremor + power) }
  }

  /** Each shock throws the standing pieces off the marble for a moment, the near ones first and highest. */
  private quake(delta: number) {
    live.tremor *= Math.exp(-6.5 * delta)
    if (!this.shocks.length) return
    for (const s of this.shocks) s.age += delta
    this.shocks = this.shocks.filter((s) => s.age < 1)
    const busy = new Set(this.tracks.flatMap((t) => t.ids))
    if (live.dragging) busy.add(live.dragging)
    let i = 0
    for (const [id, { object: o }] of this.actors) {
      i++
      if (busy.has(id)) { this.shaken.delete(id); continue }
      let y = 0
      for (const s of this.shocks) {
        const far = Math.hypot(o.position.x - s.x, o.position.z - s.z), t = s.age - far * 0.045, v = (1.25 * s.power) / (1 + far * 0.32)
        // Thrown up and pulled back by gravity, then a smaller second hop.
        const up = (2 * v) / 9.8, hop = t < 0 ? 0 : t < up ? v * t - 4.9 * t * t : t < up * 1.45 ? 0.45 * v * (t - up) - 4.9 * (t - up) ** 2 : 0
        y = Math.max(y, hop)
      }
      if (!y && !this.shaken.has(id)) continue
      if (y) this.shaken.add(id); else this.shaken.delete(id)
      o.position.y = y
      o.rotation.x = y * Math.sin(i * 2.4) * 1.3; o.rotation.z = y * Math.cos(i * 1.7) * 1.3
    }
    live.shadowsDirty = true
  }

  moving(id: string) { return this.waiting(id) || this.tracks.some((t) => t.ids.includes(id)) }
  /** Whether a move of this piece has been played but not yet begun to show. */
  waiting(id: string) { return this.queue.some(({ e }) => touched(e).includes(id)) }

  /** Puts every piece exactly where the rules say it is. */
  place(pieces: Piece[]) {
    this.shocks = []; this.shaken.clear(); live.tremor = 0
    this.tracks = []
    this.queue = []
    live.film = null
    live.settled = performance.now()
    this.release()
    for (const p of pieces) this.rest(p.id, p.square)
    live.shadowsDirty = true
  }
  /** A piece back from the stands forms on its square when its light arrives. */
  private returns(id: string, wait: number) {
    const o = this.actors.get(id)?.object
    if (!o) return
    o.scale.setScalar(0.001)
    this.tracks.push({ ids: [id], wait, time: 0, length: 0.45, cues: [[0.01, () => this.fx.vanish(o.position.x, o.position.z, MOTES[this.actors.get(id)!.color])]], pose: (t) => { const k = 1 - (1 - t) ** 3; o.scale.set(k, k + 0.4 * Math.sin(t * Math.PI), k) }, done: () => o.scale.setScalar(1) })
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
    this.quake(delta)
    // The longer the line of waiting moves, the greater the hurry.
    const rush = Math.min(4, RUSH + 0.7 * Math.max(0, this.queue.length - 1))
    for (const t of [...this.tracks]) {
      let dt = t.living && (this.queue.length || t.ids[0] === live.dragging) ? delta * rush : delta
      if (t.blow !== undefined && !this.queue.length && t.time > t.blow - BEFORE && t.time < t.blow + AFTER) dt *= SLOW
      if (t.wait > 0) { t.wait -= dt; if (t.wait > 0) continue; dt = -t.wait; t.wait = 0 }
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

  /** Every piece finishes its change: a move that touches a living one, or needs a body when none is free, has to wait. */
  private ready(e: MoveEvent) {
    const ids = touched(e)
    return !this.tracks.some((t) => t.living && ids.includes(t.ids[0])) && (!this.rides(e.id, e.type) || !!this.body(e.id, e.type, this.actors.get(e.id)!.color)) && (!e.captured || !this.wakes(e) || !!this.prey(e.captured))
  }

  /** Whether whoever is taken comes alive to face it. */
  private wakes(e: MoveEvent) { return !!e.captured && this.rides(e.id, e.type) && this.rides(e.captured, this.typeOf(e.captured)) }
  private prey(id: string) { return this.body(id, this.typeOf(id), this.actors.get(id)!.color) }

  play(e: MoveEvent, dropped: boolean) {
    if (!this.queue.length && this.ready(e)) return this.start(e, dropped)
    const now = performance.now(), alive = this.rides(e.id, e.type)
    const rest = this.tracks.filter((t) => t.living).map((t) => (t.length - t.time) / RUSH)
    const starts = Math.max(0, ...rest, this.queue.length ? (live.settled - now) / 1000 : 0)
    // A piece keeps its pace from square to square, so a move like this one tells how long it will take.
    const beats = alive ? this.living[e.type]![this.actors.get(e.id)!.color][0].rehearse(...this.way(e)) : null
    this.announce(beats, starts, 0.75, e)
    live.settled = now + (starts + (beats ? (this.wakes(e) ? real(beats.end, beats.hit) : beats.end) : 1.3)) * 1000
    this.queue.push({ e, dropped })
  }

  private start(e: MoveEvent, dropped: boolean) {
    // Other pieces may still be arriving; only those in this move have to be ready for it.
    this.finish(touched(e))
    const actor = this.actors.get(e.id)!
    const { object: o } = actor
    const to = squareToWorld(e.to)
    const victim = e.captured ? this.actors.get(e.captured) : undefined
    const hit = () => {
      if (!victim) return
      victim.object.visible = false
      const v = squareToWorld(e.capturedOn!)
      if (!calm()) this.fx.capture(v.x, v.z, victim.color === 'w')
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
    if (calm()) {
      hit(); arrive()
      if (e.rook) this.rest(e.rook.id, e.rook.to)
      live.shadowsDirty = true
      return
    }
    let length: number
    const alive = this.rides(e.id, e.type)
    if (alive) length = this.ride(actor, e, to, hit, arrive)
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
    if (!alive) this.announce(null, 0, dropped ? 0.12 : e.type === 'n' ? 0.7 : 0.75, e)
    live.settled = Math.max(live.settled, performance.now() + length * 1000)
    if (e.rook && this.rides(e.rook.id, 'r') && this.body(e.rook.id, 'r', actor.color)) this.follow(e.rook, actor.color, length)
    else if (e.rook) {
      const { id } = e.rook, rook = this.actors.get(id)!.object
      const a = squareToWorld(e.rook.from), b = squareToWorld(e.rook.to), edge = Math.sign(a.z) * 0.78
      this.tracks.push({
        ids: [id], wait: length, time: 0, length: 0.85, cues: [],
        // Behind the king, on the board-edge side, so the two never overlap.
        pose: (t) => {
          rook.position.lerpVectors(a, b, ease(span(t, 0.15, 0.85)))
          rook.position.z = a.z + edge * Math.min(ease(span(t, 0, 0.22)), 1 - ease(span(t, 0.78, 1)))
        },
        done: () => { this.rest(id, e.rook!.to); this.fx.puff(b.x, b.z) },
      })
    }
  }

  private way(e: MoveEvent): [THREE.Vector3, THREE.Vector3, number, THREE.Vector3 | null] {
    return [squareToWorld(e.from), squareToWorld(e.to), facing(this.actors.get(e.id)!.color), e.captured ? squareToWorld(e.capturedOn!) : null]
  }
  /** Tells the sounds and panels when the move will reach its moments. */
  private announce(beats: Beats | null, late: number, lands: number, e: MoveEvent) {
    const fight = !!beats && this.wakes(e), at = (t: number) => late + (fight ? real(t, beats!.hit) : t)
    live.lands = beats ? at(e.captured ? beats.hit : beats.land) : late + lands
    live.alive = beats && { type: e.type, wakes: late, goes: late + beats.go, steps: beats.steps.map(at), blinks: (beats.blinks ?? []).map(at), rolls: e.type === 'r' ? [[late + beats.go, at(beats.land)]] : [], folds: at(beats.fold), parry: fight && beats.parry ? at(beats.parry) : undefined }
  }

  /** The piece comes alive on its square, makes the move, and turns back into porcelain where it arrives. */
  private ride({ object, color }: { object: THREE.Object3D; color: Color }, e: MoveEvent, to: THREE.Vector3, hit: () => void, arrive: () => void) {
    const living = this.body(e.id, e.type, color)!, way = this.way(e), [from] = way, horse = e.type === 'n'
    const lead = living.begin(e.id, ...way), { beats } = living, length = beats.end
    object.visible = false
    const foe = this.wakes(e) ? this.prey(e.captured!) : undefined, fight = foe ? this.fight(e, foe, beats, lead) : []
    const cues: Track['cues'] = [
      [beats.go, () => { if (horse) { this.fx.puff(from.x, from.z); this.fx.strike(from.x, from.z, MOTES[color]) } }],
      ...(foe ? fight : [[beats.hit, hit] as Track['cues'][number]]),
      [beats.land, () => { if (horse) { this.fx.landing(to.x, to.z); this.fx.strike(to.x, to.z, MOTES[color]) } else this.fx.puff(to.x, to.z) }],
    ]
    this.tracks.push({
      ids: [e.id], living, foe, blow: foe && beats.hit, wait: 0, time: lead, length, cues: cues.sort((a, b) => a[0] - b[0]).map(([at, cue]) => [at / length, cue]),
      pose: (t) => { living.pose(t * length); foe?.pose(t * length) },
      done: () => { living.hide(); foe?.hide(); arrive() },
    })
    this.announce(beats, -lead, 0, e)
    return (foe ? real(length, beats.hit) : length) - lead
  }

  /** The other side of a capture: the one attacked wakes, faces the blow, and goes up in light on its way to its seat. */
  private fight(e: MoveEvent, foe: Living, beats: Beats, lead: number): Track['cues'] {
    const id = e.captured!, victim = this.actors.get(id)!, at = squareToWorld(e.capturedOn!), from = squareToWorld(e.from), way = at.clone().sub(from).normalize(), { hit, parry } = beats, colors = MOTES[victim.color]
    foe.face(id, at, facing(victim.color), { by: e.type, way, struck: e.type === 'n' ? hit - 0.15 : hit, parry: parry ?? null, faces: Math.atan2(-way.x, -way.z) })
    foe.pose(lead)
    victim.object.visible = false
    const now = live.clock - lead, gone = hit + FALLS[e.type].life
    live.film = { at: at.clone().addScaledVector(way, -0.45), way, others: [...this.actors].flatMap(([k, a]) => (k !== id && k !== e.id && a.object.visible ? [a.object.position.clone()] : [])), from: now + Math.max(0.35, beats.go - 0.35), until: now + real(gone, hit) + 0.35 }
    return [
      ...(parry ? [[parry, () => { this.fx.clash(at.x - way.x * 0.5, 0.95, at.z - way.z * 0.5); live.tremor = Math.max(live.tremor, 0.25) }] as [number, () => void]] : []),
      [hit, () => { this.fx.fell(at.x, at.z, way, colors); live.quake(at.x, at.z, 0.45) }],
      [gone - 0.18, () => live.felled(id, at.clone().addScaledVector(way, FALLS[e.type].back).setY(0.9))],
    ]
  }

  /** Castling: once the king has arrived, his rook comes round behind him, on the side of the board's edge. */
  private follow(rook: NonNullable<MoveEvent['rook']>, color: Color, wait: number) {
    const living = this.body(rook.id, 'r', color)!, a = squareToWorld(rook.from), b = squareToWorld(rook.to), edge = Math.sign(a.z) * 0.8, { object } = this.actors.get(rook.id)!
    const way = Math.sign(b.x - a.x) * 0.45
    living.begin(rook.id, a, b, facing(color), null, [new THREE.Vector3(a.x + way, 0, a.z + edge), new THREE.Vector3(b.x - way * 0.6, 0, b.z + edge)])
    const { beats } = living, length = beats.end
    object.visible = false
    living.pose(0)
    this.tracks.push({ ids: [rook.id], living, wait, time: 0, length, cues: [[beats.land / length, () => this.fx.puff(b.x, b.z)]], pose: (t) => living.pose(t * length), done: () => { living.hide(); this.rest(rook.id, rook.to) } })
    if (live.alive) live.alive.rolls.push([wait + beats.go, wait + beats.land])
    live.settled = Math.max(live.settled, performance.now() + (wait + length) * 1000)
  }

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
