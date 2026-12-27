import * as THREE from 'three'
import type { Color, MoveEvent, Piece, PieceSymbol } from '../game/rules'
import type { Particles } from './particles'
import { facing, live, reducedMotion, squareToWorld } from './stage'

const ease = (t: number) => t * t * (3 - 2 * t)
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const LEAP = 2.2

interface Track { wait: number; time: number; length: number; pose(t: number): void; cues: [number, () => void][]; done(): void }

/** Acts out moves the rules engine has already accepted. It runs on elapsed time, so speed never depends on frame rate. */
export class Animator {
  actors = new Map<string, { object: THREE.Object3D; color: Color }>()
  onPromoted: (id: string, type: PieceSymbol) => void = () => {}
  private tracks: Track[] = []
  private fx: Particles
  constructor(fx: Particles) { this.fx = fx }

  get busy() { return this.tracks.length > 0 }

  /** Puts every piece exactly where the rules say it is. */
  place(pieces: Piece[]) {
    this.tracks = []
    for (const p of pieces) this.rest(p.id, p.square)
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

  finish() {
    let guard = 0
    while (this.tracks.length && guard++ < 50) for (const t of [...this.tracks]) this.end(t)
  }
  private end(t: Track) {
    this.tracks.splice(this.tracks.indexOf(t), 1)
    for (const [, cue] of t.cues.splice(0)) cue()
    t.done()
    live.shadowsDirty = true
  }

  update(delta: number) {
    for (const t of [...this.tracks]) {
      let dt = delta
      if (t.wait > 0) { t.wait -= dt; if (t.wait > 0) continue; dt = -t.wait; t.wait = 0 }
      t.time += dt
      const p = t.time / t.length
      if (p >= 1) { this.end(t); continue }
      t.pose(p)
      while (t.cues.length && t.cues[0][0] <= p) t.cues.shift()![1]()
      live.shadowsDirty = true
    }
  }

  play(e: MoveEvent, dropped: boolean) {
    this.finish()
    const actor = this.actors.get(e.id)!
    const { object: o } = actor
    const to = squareToWorld(e.to)
    const victim = e.captured ? this.actors.get(e.captured) : undefined
    const hit = () => {
      if (!victim) return
      victim.object.visible = false
      if (!reducedMotion()) { const v = squareToWorld(e.capturedOn!); this.fx.capture(v.x, v.z, victim.color === 'w') }
    }
    const arrive = () => {
      this.rest(e.id, e.to)
      if (e.promotion) {
        this.onPromoted(e.id, e.promotion)
        if (!reducedMotion()) this.fx.promotion(to.x, to.z)
      }
    }
    if (reducedMotion()) {
      hit(); arrive()
      if (e.rook) this.rest(e.rook.id, e.rook.to)
      live.shadowsDirty = true
      return
    }
    let length: number
    if (dropped) {
      // The player carried the piece here, so it only settles onto its square.
      const from = o.position.clone()
      length = 0.18
      this.tracks.push({
        wait: 0, time: 0, length, cues: [[0.75, hit]],
        pose: (t) => { o.position.lerpVectors(from, to, ease(t)); o.position.y = from.y * (1 - t * t) },
        done: () => { arrive(); this.fx.puff(to.x, to.z) },
      })
    } else length = this.travel(actor, e, to, hit, arrive)
    if (e.rook) {
      const { id } = e.rook, rook = this.actors.get(id)!.object
      const a = squareToWorld(e.rook.from), b = squareToWorld(e.rook.to), edge = Math.sign(a.z) * 0.78
      this.tracks.push({
        wait: length, time: 0, length: 0.85, cues: [],
        // Behind the king, on the board-edge side, so the two never overlap.
        pose: (t) => {
          rook.position.lerpVectors(a, b, ease(span(t, 0.15, 0.85)))
          rook.position.z = a.z + edge * Math.min(ease(span(t, 0, 0.22)), 1 - ease(span(t, 0.78, 1)))
        },
        done: () => { this.rest(id, e.rook!.to); this.fx.puff(b.x, b.z) },
      })
    }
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
    let length = Math.min(1.2, 0.35 + 0.12 * squares)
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
    this.tracks.push({ wait: 0, time: 0, length, cues, pose, done: () => { arrive(); if (e.type !== 'n') this.fx.puff(to.x, to.z) } })
    return length
  }
}
