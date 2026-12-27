import * as THREE from 'three'
import type { Color, PieceSymbol } from '../game/rules'
import { live } from './stage'
import { Cracks } from './cracks'
import { Living, MOTES, TINT, V, type Beats, type Form } from './living'
import type { PieceModel } from './models'
import type { Particles } from './particles'

/**
 * The pieces that come alive on two feet, each with its own way across the board:
 * a pawn marches, a bishop runs, the king's steps shake the ground, a rook rolls
 * itself up and rolls, and the queen vanishes and appears again.
 */

interface Gait {
  /** Height in squares. */
  tall: number
  /** Seconds until it stands and sets off. The great pieces take longer to wake. */
  wake: number
  /** Squares a second over a way this long. */
  pace(way: number): number
  /** Distance from which it strikes, and how much faster than its motion the blow runs. */
  reach: number; quick: number
  /** How it goes, if not simply on foot. */
  way?: 'rolls' | 'teleports'
  /** How hard each step shakes the board. */
  weight?: number
  /** Height of the bound between two running steps. */
  bounds?: number
  /** Strikes with light from its staff. */
  casts?: boolean
}
const GAITS: Record<Exclude<PieceSymbol, 'n'>, Gait> = {
  p: { tall: 1.28, wake: 0.74, pace: (way) => (way > 1.5 ? 1.15 : 0.92), reach: 0.86, quick: 1.25 },
  k: { tall: 1.86, wake: 0.86, pace: (way) => (way > 1.5 ? 0.95 : 0.74), reach: 0.8, quick: 1.35, weight: 1 },
  r: { tall: 1.42, wake: 0.86, pace: (way) => 1.35 + 0.5 * way, reach: 0.78, quick: 1.4, way: 'rolls' },
  b: { tall: 1.56, wake: 0.8, pace: (way) => 1.55 + 0.3 * way, reach: 1.2, quick: 1.55, casts: true, bounds: 0.085 },
  q: { tall: 1.72, wake: 0.84, pace: () => 1, reach: 1.3, quick: 1.55, way: 'teleports', casts: true },
}
/** Seconds to reach full pace, and to stop again. */
const RAMP = 0.2
/** No legs go faster than this many strides a second; a longer way is covered in longer bounds. */
const CADENCE = 2.7
/** Seconds the queen takes to dissolve, to be nowhere, and to form again. */
const OUT = 0.36, GONE = 0.12, BACK = 0.4
/** The rolled-up rook, in his file's units: the middle of the ball, how thick it is, and the seconds he takes to roll up. */
const BALL = { y: 1.13, z: 0.21, r: 0.6 }, TUCK = 0.3
/** Seconds two of them stand weapon to weapon before the last blow. */
const DUEL = 0.62
const { clamp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)

/** A stretch of the way, crossed at one pace. */
interface Leg { from: THREE.Vector3; to: THREE.Vector3; length: number; pace: number; start: number; end: number; yaw: number }
const walked = (l: Leg, t: number) => {
  const s = clamp(t - l.start, 0, l.end - l.start), all = l.end - l.start, ramp = Math.min(RAMP, all / 2), up = Math.min(s, ramp), down = Math.max(0, s - (all - ramp))
  return l.pace * ((up * up) / (2 * ramp) + Math.max(0, Math.min(s, all - ramp) - ramp) + down - (down * down) / (2 * ramp))
}
const bend = (to: number, by: number) => Math.atan2(Math.sin(to - by), Math.cos(to - by))

export class Walker extends Living {
  protected aura = 0.11
  private gait: Gait
  private stride: number
  private strike: number
  private mixer: THREE.AnimationMixer
  private idle: THREE.AnimationAction
  private march: THREE.AnimationAction
  private blow: THREE.AnimationAction
  private curl?: THREE.AnimationAction
  private cracks?: Cracks
  private legs: Leg[] = []
  /** When the blow begins, if there is one, and where it falls. */
  private blowAt = Infinity
  private target: THREE.Vector3 | null = null
  /** Each time the queen dissolves, and where she forms again. */
  private jumps: { at: number; from: THREE.Vector3; to: THREE.Vector3 }[] = []
  /** When the enemy's own blow is turned aside. */
  private parry?: number
  /** Turns of the rolling rook on each stretch of the way. */
  private turns: number[] = []

  constructor(form: Form, piece: PieceModel, color: Color, fx: Particles, type: PieceSymbol) {
    const gait = GAITS[type as keyof typeof GAITS]
    super(form, piece, color, fx, gait.tall)
    this.gait = gait; this.stride = form.stride * this.size; this.strike = form.strike / gait.quick
    this.body.rotation.order = 'YXZ'
    this.mixer = new THREE.AnimationMixer(this.skin)
    const motion = (name: string) => {
      const clip = THREE.AnimationClip.findByName(form.clips, name)
      if (!clip) throw new Error(`This body has no ${name} motion`)
      return this.mixer.clipAction(clip).play()
    }
    this.idle = motion('idle'); this.march = motion('walk'); this.blow = motion('attack')
    if (gait.way === 'rolls') { this.curl = motion('curl'); this.rolls = true }
    if (gait.weight) { this.cracks = new Cracks(TINT[color]); this.group.add(...this.cracks.marks) }
  }

  protected wake() { this.cracks?.clear() }

  protected plan(foe: THREE.Vector3 | null): Beats {
    if (this.gait.way === 'teleports') return this.planJumps(foe)
    const { from, to, gait, via } = this, go = gait.wake, change = go * 0.43, open = go * 0.92
    const leg = (a: THREE.Vector3, b: THREE.Vector3, start: number, pace: number): Leg => {
      const length = a.distanceTo(b)
      return { from: a, to: b, length, pace, start, end: start + length / pace + RAMP, yaw: length > 0.01 ? Math.atan2(b.x - a.x, b.z - a.z) : this.home }
    }
    const pace = gait.pace(from.distanceTo(to))
    this.target = foe; this.parry = undefined
    let hit: number
    if (foe && gait.way === 'rolls') {
      // He rolls straight through the enemy.
      this.blowAt = Infinity
      const all = leg(from.clone(), to.clone(), go, pace), reach = Math.max(0.1, all.length - gait.reach)
      this.legs = [all]
      for (hit = go; hit < all.end && walked(all, hit) < reach;) hit += 1 / 240
    } else if (foe) {
      // Up to the enemy, a blow, and on to the square. When a pawn takes in passing, the enemy stands beside that square.
      const stop = foe.clone().sub(from), near = stop.length()
      stop.setLength(Math.max(0.04, near - gait.reach)).add(from)
      const first = leg(from.clone(), stop, go, pace)
      first.yaw = Math.atan2(foe.x - from.x, foe.z - from.z)
      const parry = first.end + 0.2
      this.blowAt = first.end - 0.06 + DUEL
      hit = this.blowAt + this.strike
      this.parry = parry
      this.legs = [first, leg(stop, to.clone(), hit + 0.6, Math.max(1, Math.min(1.6, pace)))]
    } else {
      this.blowAt = Infinity
      this.legs = []
      let at = from.clone(), start = go
      for (const next of [...via, to]) { const l = leg(at, next.clone(), start, pace); this.legs.push(l); at = l.to; start = l.end - RAMP * 0.6 }
      hit = this.legs.at(-1)!.end
    }
    // Whole turns, so he comes out of the ball on his feet.
    this.turns = this.legs.map((l) => Math.max(1, Math.round(l.length / (2 * Math.PI * BALL.r * this.size))))
    const land = this.legs.at(-1)!.end, fold = land + 0.06, set = fold + 0.46, steps: number[] = []
    // Each foot meets the floor at a fixed point of the stride.
    if (!gait.way) for (let t = go, last = this.strides(go); t < land; t += 1 / 120) { const now = this.strides(t); if (Math.floor(now * 2 + 0.62) > Math.floor(last * 2 + 0.62)) steps.push(t); last = now }
    return { change, open, go, hit, land, fold, set, end: set + 0.3, steps, parry: this.parry }
  }
  /** The queen dissolves where she stands and forms again on her square, after a blow from beside the enemy if she takes one. */
  private planJumps(foe: THREE.Vector3 | null): Beats {
    const { from, to, gait } = this, go = gait.wake + 0.12, change = gait.wake * 0.43, open = gait.wake * 0.92, jump = OUT + GONE + BACK
    this.target = foe; this.legs = []; this.jumps = []; this.blowAt = Infinity; this.parry = undefined
    let at = go, here = from.clone(), hit = 0
    if (foe) {
      const near = foe.distanceTo(from)
      if (near > gait.reach + 0.4) {
        const beside = foe.clone().sub(from).setLength(near - gait.reach).add(from)
        this.jumps.push({ at, from: here, to: beside }); here = beside; at += jump - 0.1
      }
      this.parry = at + 0.24; at += 0.5
      this.blowAt = at; hit = at + this.strike; at = hit + 0.55
    }
    this.jumps.push({ at, from: here, to: to.clone() })
    const land = at + jump, fold = land + 0.12, set = fold + 0.46
    return { change, open, go, hit: foe ? hit : land, land, fold, set, end: set + 0.3, steps: [], parry: this.parry, blinks: this.jumps.flatMap((j) => [j.at, j.at + OUT + GONE]) }
  }
  protected away(t: number) {
    if (this.gait.way !== 'teleports') return 0
    return Math.max(0, ...this.jumps.map(({ at }) => smoothstep(t, at, at + OUT) * (1 - smoothstep(t, at + OUT + GONE, at + OUT + GONE + BACK))))
  }
  /** The queen, `t` seconds into her move. */
  private appear(t: number, delta: number) {
    const { body, beats: k, jumps, from, to } = this, last = jumps.findLast((j) => t >= j.at + OUT)
    body.position.copy(last ? last.to : from)
    const aim = this.target ?? to, yaw = bend(Math.atan2(aim.x - from.x, aim.z - from.z), this.home)
    body.rotation.set(0, this.home + yaw * smoothstep(t, k.change + 0.1, k.go) * (1 - smoothstep(t, k.land - 0.25, k.land + 0.2)), 0)
    if (t < k.change - 0.05 || t > k.set) return
    // Her sceptre goes up as the light takes her, and comes down as it lets her go.
    const up = Math.max(...jumps.map(({ at }) => smoothstep(t, at - 0.22, at + 0.1) * (1 - smoothstep(t, at + OUT + GONE + 0.15, at + OUT + GONE + BACK + 0.1))))
    const jab = (t - this.blowAt) * this.gait.quick, struck = this.strike * this.gait.quick
    const w = this.blowAt < Infinity ? smoothstep(jab, 0, 0.16) * (1 - smoothstep(jab, struck + 0.32, struck + 0.75)) : 0
    this.idle.time = t % this.idle.getClip().duration
    this.blow.time = w ? clamp(jab, 0, this.blow.getClip().duration - 1e-3) : 0.7
    const raised = Math.max(w, up)
    this.blow.setEffectiveWeight(raised); this.march.setEffectiveWeight(0); this.idle.setEffectiveWeight(1 - raised)
    this.mixer.update(0)
    const now = (at: number) => at <= t && at > t - delta, c = MOTES[this.color]
    for (const j of jumps) {
      if (now(j.at + 0.1)) this.fx.vanish(j.from.x, j.from.z, c)
      // A streak of light shows the eye where she went.
      if (now(j.at + OUT * 0.6)) this.fx.streak(j.from, j.to, c)
      if (now(j.at + OUT + GONE + 0.05)) { this.fx.vanish(j.to.x, j.to.z, c); this.fx.strike(j.to.x, j.to.z, c) }
    }
    if (this.target && now(k.hit)) this.fx.bolt(this.tip(), this.target, c)
  }

  /** Strides taken so far. The legs follow the ground covered, so the feet do not slide. */
  private strides(t: number) { return this.legs.reduce((s, l) => s + (walked(l, t) / this.stride) * Math.min(1, (CADENCE * this.stride) / l.pace), 0) }

  /** It has seen who is coming: weapon up, one blow of its own, and then it falls. */
  private meet(t: number) {
    const { fate, beats: k } = this, gone = this.fall(t), { struck, parry } = fate!, clip = this.blow.getClip(), full = this.strike * this.gait.quick
    if (t < k.change - 0.05) return
    const guard = smoothstep(t, k.open - 0.1, k.open + 0.3), jab = parry === null ? -9 : (t - parry) * this.gait.quick + full
    // The weapon hangs drawn back until the blow, and is drawn back again after it.
    const drawn = full * 0.55, at = parry === null || jab < drawn ? drawn + Math.sin(t * 7) * 0.02 : jab < full ? jab : Math.max(drawn, full - (jab - full) * 0.9)
    const w = guard * (1 - smoothstep(t, struck, struck + 0.12) * 0.75)
    this.idle.time = t % this.idle.getClip().duration
    this.blow.time = clamp(at, 0, clip.duration - 1e-3)
    this.march.time = (t * 2.2) % this.march.getClip().duration
    // Struck, its legs give way.
    const loose = smoothstep(gone, 0, 0.15) * 0.6
    this.blow.setEffectiveWeight(w * (1 - loose)); this.march.setEffectiveWeight(loose); this.idle.setEffectiveWeight((1 - w) * (1 - loose)); this.curl?.setEffectiveWeight(0)
    this.mixer.update(0)
  }

  protected act(t: number, delta: number) {
    if (this.fate) return this.meet(t)
    if (this.gait.way === 'teleports') return this.appear(t, delta)
    const { body, legs, gait, beats: k } = this, at = legs.findLast((l) => t >= l.start) ?? legs[0]
    body.position.lerpVectors(at.from, at.to, at.length ? walked(at, t) / at.length : 0)
    this.heart.copy(body.position)
    // It turns towards where it is going before it sets off, and back to face the enemy lines at the end.
    let yaw = this.home + bend(legs[0].yaw, this.home) * smoothstep(t, k.change + 0.1, k.go + 0.05)
    for (const l of legs.slice(1)) yaw += bend(l.yaw, yaw) * smoothstep(t, l.start - 0.22, l.start + 0.08)
    yaw += bend(this.home, yaw) * smoothstep(t, k.land - 0.1, k.set - 0.1)
    const pace = Math.max(...legs.map((l) => (l.length > 0.05 ? smoothstep(t, l.start - 0.05, l.start + 0.16) * (1 - smoothstep(t, l.end - 0.16, l.end + 0.08)) : 0)))
    // Both feet leave the ground between two running steps.
    if (gait.bounds) body.position.y = gait.bounds * pace * Math.abs(Math.sin((this.strides(t) * 2 + 0.62) * Math.PI))
    this.cracks?.age(t)
    // Speed leans it forwards.
    body.rotation.set(pace * (gait.way ? 0 : Math.min(0.2, 0.035 * at.pace)), yaw, 0)
    // The enemy's blow, caught on its own weapon, rocks it back.
    if (k.parry) body.rotation.x -= 0.2 * smoothstep(t, k.parry - 0.03, k.parry + 0.05) * (1 - smoothstep(t, k.parry + 0.08, k.parry + 0.34))
    if (t < k.change - 0.05 || t > k.set) return

    if (this.curl) return this.roll(t, delta, at)

    const { duration } = this.blow.getClip(), jab = (t - this.blowAt) * gait.quick, struck = this.strike * gait.quick
    const w = this.blowAt < Infinity ? smoothstep(jab, 0, 0.16) * (1 - smoothstep(jab, struck + 0.32, struck + 0.75)) : 0, stepping = pace
    this.idle.time = t % this.idle.getClip().duration
    this.march.time = ((this.strides(t) + 0.06) % 1) * this.march.getClip().duration
    this.blow.time = clamp(jab, 0, duration - 1e-3)
    this.blow.setEffectiveWeight(w); this.march.setEffectiveWeight(stepping * (1 - w)); this.idle.setEffectiveWeight((1 - stepping) * (1 - w))
    this.mixer.update(0)
    // Dust under each step, and an earthquake under the king's.
    for (const [i, s] of k.steps.entries()) if (s <= t && s > t - delta) {
      const out = (i % 2 ? 0.055 : -0.055) * gait.tall, x = body.position.x + Math.cos(yaw) * out, z = body.position.z - Math.sin(yaw) * out
      if (!gait.weight) { this.fx.footfall(x, z); continue }
      const fx = x + Math.sin(yaw) * 0.12, fz = z + Math.cos(yaw) * 0.12
      this.fx.stomp(fx, fz, MOTES[this.color]); this.cracks!.open(t, fx, fz); live.quake(fx, fz, gait.weight)
    }
    if (this.target && k.hit <= t && k.hit > t - delta) {
      if (gait.casts) this.fx.bolt(this.tip(), this.target, MOTES[this.color])
      if (gait.weight) live.quake(this.target.x, this.target.z, gait.weight * 1.2)
    }
  }

  /** The rook, `t` seconds into his move: he tucks himself in, rolls over the ground he covers, and gets up. */
  private roll(t: number, delta: number, at: Leg) {
    const { body, legs, turns, size, beats: k } = this, rise = k.land - 0.24
    const tucked = smoothstep(t, k.go - TUCK, k.go + 0.06) * (1 - smoothstep(t, rise, k.land + 0.16))
    const angle = legs.reduce((sum, l, i) => sum + (l.length ? (walked(l, t) / l.length) * turns[i] : 0), 0) * 2 * Math.PI
    this.idle.time = t % this.idle.getClip().duration
    this.curl!.time = 0.3
    this.curl!.setEffectiveWeight(tucked); this.idle.setEffectiveWeight(1 - tucked); this.march.setEffectiveWeight(0); this.blow.setEffectiveWeight(0)
    this.mixer.update(0)
    // The ball turns around its middle, which stays its own thickness above the floor. Where a turn is longer than the way, he tumbles over it in the air.
    const { x, z } = body.position, l = at.length || 1, over = Math.max(0, (2 * Math.PI * BALL.r * size) / l - 1.3), air = Math.min(0.42, 0.4 * over) * Math.sin(Math.PI * clamp(walked(at, t) / l, 0, 1))
    const high = BALL.r * size + (BALL.y * size - BALL.r * size) * (1 - tucked), middle = V().set(0, BALL.y * size, BALL.z * size)
    body.rotation.x = angle
    body.position.set(x, high + air, z).sub(middle.applyEuler(body.rotation)).add(middle.set(0, 0, BALL.z * size).applyAxisAngle(UP, body.rotation.y))
    this.heart.set(x, 0, z)
    if (this.target && k.hit <= t && k.hit > t - delta) live.quake(this.target.x, this.target.z, 0.7)
    if (k.land <= t && k.land > t - delta) live.quake(x, z, 0.45)
  }

  /** The head of the staff or sceptre. */
  private tip() {
    const bone = this.skeleton.bones.find((b) => b.name === 'weapon'), at = V()
    this.group.updateMatrixWorld(true)
    if (bone) this.skin.worldToLocal(bone.localToWorld(at.set(0, 0.6, 0)))
    else at.set(0, 1.2, 0.3)
    return this.body.localToWorld(at.multiplyScalar(this.size))
  }

  protected shed(t: number) {
    const { beats: k, body: { position: { x, z } } } = this, going = t > k.go && t < k.land
    if (!going) return
    if (this.curl) this.fx.grind(this.heart.x, this.heart.z)
    else if (this.gait.casts && !this.gait.way) this.fx.stream(x, z, MOTES[this.color])
  }
}
