import * as THREE from 'three'
import type { Color, PieceSymbol } from '../game/rules'
import { live } from './stage'
import type { Model } from './court'
import type { Dread } from './dread'
import { Visage } from './visage'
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
  /** How often the weapons meet before the last blow. */
  clashes: number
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
  p: { tall: 1.28, wake: 1.15, pace: (way) => (way > 1.5 ? 0.95 : 0.74), reach: 0.86, quick: 1.15, clashes: 2 },
  k: { tall: 1.86, wake: 1.4, pace: (way) => (way > 1.5 ? 0.8 : 0.62), reach: 0.8, quick: 1.15, clashes: 2, weight: 1 },
  r: { tall: 1.42, wake: 1.3, pace: (way) => 1.05 + 0.36 * way, reach: 0.86, quick: 1.2, clashes: 2, way: 'rolls' },
  b: { tall: 1.56, wake: 1.2, pace: (way) => 1.2 + 0.24 * way, reach: 1.15, quick: 1.3, clashes: 2, casts: true, bounds: 0.085 },
  q: { tall: 1.72, wake: 1.25, pace: () => 1, reach: 1.25, quick: 1.3, clashes: 2, way: 'teleports', casts: true },
}
/** Seconds to reach full pace, and to stop again. */
const RAMP = 0.2
/** No legs go faster than this many strides a second; a longer way is covered in longer bounds. */
const CADENCE = 2.7
/** Seconds the queen takes to dissolve, to be nowhere, and to form again. */
const OUT = 0.75, GONE = 0.2, BACK = 0.85
/** The rolled-up rook, in his file's units: the middle of the ball, how thick it is, and the seconds he takes to roll up. */
const BALL = { y: 1.13, z: 0.21, r: 0.6 }, TUCK = 0.42
/** Nobody strikes before the one attacked is awake, and before each has shown the other its power, one after the other. From one clash to the next, from the last one to the final blow, and from there until the winner steps on. */
const READY = 2.05, SHOW = 1.1, AGAIN = 0.52, LOCK = 0.9, REST = 0.85
/** Seconds to turn back into porcelain, and for the last light to go out. */
const FOLD = 0.85, FADE = 0.45
/** The rolling rook leaves an earthquake every so many squares. */
const RUMBLE = 0.8
/** Whole turns the ball spins on the spot, held up by the enemy. */
const SPIN = 4
const { clamp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), TURN = new THREE.Quaternion(), ANGLE = new THREE.Euler()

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
  /** How a king goes down on his knees, and the face he shows then. */
  private despair?: THREE.AnimationAction
  private visage?: Visage
  /** Bones that fear has turned, as his motions left them. */
  private turned = new Map<THREE.Object3D, THREE.Quaternion>()
  private cracks?: Cracks
  private legs: Leg[] = []
  /** Where its blow falls, if there is one. */
  private target: THREE.Vector3 | null = null
  /** Each time the queen dissolves, and where she forms again. */
  private jumps: { at: number; from: THREE.Vector3; to: THREE.Vector3 }[] = []
  private clashes: number[] = []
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
    if (type === 'k' && THREE.AnimationClip.findByName(form.clips, 'defeat')) { this.despair = motion('defeat'); this.despair.setEffectiveWeight(0) }
    if (gait.weight || gait.way === 'rolls') { this.cracks = gait.weight ? new Cracks(TINT[color], 1.7, 4, 1.5) : new Cracks(TINT[color], 0.95, 8, 1.2); this.group.add(...this.cracks.marks) }
  }

  protected wake() { this.cracks?.clear(); this.unmask() }
  /** His court's own figure of him has arrived. */
  know(model: Model) { if (!this.visage) { this.visage = new Visage(model, this.skeleton.bones, this.size, TINT[this.color], this.color === 'b'); this.body.add(this.visage.mesh) } return this.visage.mesh }
  protected unmask() { this.visage?.wear(0); this.straighten(); this.despair?.setEffectiveWeight(0); this.bare(false); this.shell.visible = true }
  /** While his true face shows, the plain body only casts the shadow. */
  private bare(yes: boolean) { const m = this.skin.material as THREE.Material; m.colorWrite = m.depthWrite = !yes }
  private straighten() { for (const [bone, was] of this.turned) bone.quaternion.copy(was); this.turned.clear() }
  private tremble({ bones, show, face }: Dread) {
    for (const [name, [x, y, z]] of Object.entries(bones)) {
      const bone = this.skeleton.bones.find((b) => b.name === name)
      if (!bone) continue
      this.turned.set(bone, bone.quaternion.clone())
      bone.quaternion.premultiply(TURN.setFromEuler(ANGLE.set(x, y, z)))
    }
    // No light from behind him may shine through his beard.
    this.shell.visible = !this.visage || show < 0.5
    this.visage?.wear(show, face); this.bare(!!this.visage && show > 0.999)
  }

  protected plan(foe: THREE.Vector3 | null): Beats {
    if (this.gait.way === 'teleports') return this.planJumps(foe)
    const { from, to, gait, via } = this, go = gait.wake, change = go * 0.43, open = go * 0.92
    const leg = (a: THREE.Vector3, b: THREE.Vector3, start: number, pace: number): Leg => {
      const length = a.distanceTo(b)
      return { from: a, to: b, length, pace, start, end: start + length / pace + RAMP, yaw: length > 0.01 ? Math.atan2(b.x - a.x, b.z - a.z) : this.home }
    }
    const pace = gait.pace(from.distanceTo(to))
    this.target = foe; this.clashes = []
    /** The weapons meet some times, then power pushes against power, then comes the last blow. */
    const duel = (from: number) => { const first = Math.max(from, READY - 0.2) + SHOW; this.clashes = Array.from({ length: gait.clashes }, (_, i) => first + i * AGAIN); return this.clashes.at(-1)! + LOCK }
    let hit: number
    if (foe && gait.way === 'rolls') {
      // He rolls up to the enemy, who holds him for a moment, and breaks through.
      const near = foe.distanceTo(from), stop = foe.clone().sub(from).setLength(Math.max(0.06, near - gait.reach)).add(from), first = leg(from.clone(), stop, go, pace)
      first.yaw = Math.atan2(foe.x - from.x, foe.z - from.z)
      hit = duel(first.end)
      const on = leg(stop, to.clone(), hit - 0.05, 2.2)
      on.yaw = first.yaw
      this.legs = [first, on]
    } else if (foe) {
      // Up to the enemy, a blow, and on to the square. When a pawn takes in passing, the enemy stands beside that square.
      const stop = foe.clone().sub(from), near = stop.length()
      stop.setLength(Math.max(0.04, near - gait.reach)).add(from)
      const first = leg(from.clone(), stop, go, pace)
      first.yaw = Math.atan2(foe.x - from.x, foe.z - from.z)
      hit = duel(first.end + 0.25)
      this.legs = [first, leg(stop, to.clone(), hit + REST, Math.max(0.8, Math.min(1.3, pace)))]
    } else {
      this.legs = []
      let at = from.clone(), start = go
      for (const next of [...via, to]) { const l = leg(at, next.clone(), start, pace); this.legs.push(l); at = l.to; start = l.end - RAMP * 0.6 }
      hit = this.legs.at(-1)!.end
    }
    // Whole turns, so he comes out of the ball on his feet.
    this.turns = this.legs.map((l) => Math.max(1, Math.round(l.length / (2 * Math.PI * BALL.r * this.size))))
    const land = this.legs.at(-1)!.end, fold = land + 0.3, set = fold + FOLD, steps: number[] = []
    // Each foot meets the floor at a fixed point of the stride.
    if (!gait.way) for (let t = go, last = this.strides(go); t < land; t += 1 / 120) { const now = this.strides(t); if (Math.floor(now * 2 + 0.62) > Math.floor(last * 2 + 0.62)) steps.push(t); last = now }
    return { change, open, go, hit, land, fold, set, end: set + FADE, steps, clashes: this.clashes }
  }
  /** The queen dissolves where she stands and forms again on her square, after a blow from beside the enemy if she takes one. */
  private planJumps(foe: THREE.Vector3 | null): Beats {
    const { from, to, gait } = this, go = gait.wake + 0.12, change = gait.wake * 0.43, open = gait.wake * 0.92, jump = OUT + GONE + BACK
    this.target = foe; this.legs = []; this.jumps = []; this.clashes = []
    let at = go, here = from.clone(), hit = 0
    if (foe) {
      const near = foe.distanceTo(from)
      if (near > gait.reach + 0.4) {
        const beside = foe.clone().sub(from).setLength(near - gait.reach).add(from)
        this.jumps.push({ at, from: here, to: beside }); here = beside; at += jump - 0.1
      }
      const first = Math.max(at + 0.35, READY - 0.2) + SHOW
      this.clashes = Array.from({ length: gait.clashes }, (_, i) => first + i * AGAIN)
      hit = this.clashes.at(-1)! + LOCK; at = hit + REST
    }
    this.jumps.push({ at, from: here, to: to.clone() })
    const land = at + jump, fold = land + 0.15, set = fold + FOLD
    return { change, open, go, hit: foe ? hit : land, land, fold, set, end: set + FADE, steps: [], clashes: this.clashes, blinks: this.jumps.flatMap((j) => [j.at, j.at + OUT + GONE]) }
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
    const w = this.fighting(t)
    this.idle.time = t % this.idle.getClip().duration
    this.blow.time = w ? this.wield(t, [...this.clashes, k.hit]) : 0.7
    body.rotation.x = this.recoil(t)
    const raised = Math.max(w, up)
    this.blow.setEffectiveWeight(raised); this.march.setEffectiveWeight(0); this.idle.setEffectiveWeight(1 - raised)
    this.mixer.update(0)
    const now = (at: number) => at <= t && at > t - delta, c = MOTES[this.color], tint = TINT[this.color], { power } = this.fx
    for (const j of jumps) {
      // The air turns around her where she goes and where she comes, and bends whoever stands near.
      if (now(j.at - 0.25)) { power.wind(j.from.x, j.from.z, 1.15, 2.5, OUT + 0.75, tint); live.gust(j.from.x, j.from.z, 0.8); live.hear('gust', j.from) }
      if (now(j.at + OUT)) { power.wind(j.to.x, j.to.z, 1.35, 2.7, GONE + BACK + 0.8, tint); live.gust(j.to.x, j.to.z, 1); power.ring(j.to.x, j.to.z, 2.6, 1.3, tint, 0.7) }
      if (now(j.at + 0.1)) this.fx.vanish(j.from.x, j.from.z, c)
      // A streak of light shows the eye where she went.
      if (now(j.at + OUT * 0.6)) this.fx.streak(j.from, j.to, c)
      if (now(j.at + OUT + GONE + 0.05)) { this.fx.vanish(j.to.x, j.to.z, c); this.fx.strike(j.to.x, j.to.z, c) }
    }
    if (this.target && now(k.hit)) this.fx.bolt(this.tip(), this.target, c)
  }

  /** Strides taken so far. The legs follow the ground covered, so the feet do not slide. */
  private strides(t: number) { return this.legs.reduce((s, l) => s + (walked(l, t) / this.stride) * Math.min(1, (CADENCE * this.stride) / l.pace), 0) }

  /** Where in its attack the body is, when its weapon falls at these moments: drawn back between them, and right through the last. */
  private wield(t: number, blows: number[]) {
    const { quick } = this.gait, full = this.strike * quick, next = blows.find((b) => b >= t), last = blows.findLast((b) => b < t)
    const to = next === undefined ? -1 : full - (next - t) * quick, back = last === undefined ? -1 : next === undefined ? full + (t - last) * quick : full - (t - last) * quick * 0.9
    return clamp(Math.max(full * 0.5 + Math.sin(t * 7) * 0.02, to, back), 0, this.blow.getClip().duration - 1e-3)
  }
  /** How much of the body the fight takes: weapon up before the first clash, down again after the last blow. */
  private fighting(t: number) {
    const { hit } = this.beats, first = this.clashes[0]
    return first === undefined ? 0 : smoothstep(t, first - SHOW - 0.1, first - SHOW + 0.2) * (1 - smoothstep(t, hit + 0.35, hit + 0.85))
  }
  /** Each clash throws it back a little, and it leans in while power pushes against power. */
  private recoil(t: number) {
    if (!this.clashes.length) return 0
    return this.clashes.reduce((sum, c) => sum - 0.2 * smoothstep(t, c - 0.02, c + 0.06) * (1 - smoothstep(t, c + 0.1, c + 0.4)), 0.16 * this.surge(t))
  }

  /** It plays a part outside of any move. */
  private play(t: number) {
    const { beats: k } = this, { blows, guard, loose, dread } = this.part!(t, this.body)
    if (t < k.change - 0.05 || t > k.set) return
    this.idle.time = t % this.idle.getClip().duration
    this.blow.time = this.wield(t, blows)
    this.march.time = (t * 1.6) % this.march.getClip().duration
    this.blow.setEffectiveWeight(guard * (1 - loose)); this.march.setEffectiveWeight(loose); this.idle.setEffectiveWeight((1 - guard) * (1 - loose) * (dread && this.despair ? 0 : 1)); this.curl?.setEffectiveWeight(0)
    if (this.despair) { this.despair.setEffectiveWeight(dread ? (1 - guard) * (1 - loose) : 0); this.despair.time = dread ? Math.min(dread.sink, this.despair.getClip().duration - 1e-3) : 0 }
    this.straighten()
    this.mixer.update(0)
    if (dread) this.tremble(dread)
  }

  /** It has seen who is coming: weapon up, blow against blow, and then it falls. */
  private meet(t: number) {
    const { fate, beats: k } = this, gone = this.fall(t), { struck, clashes } = fate!
    if (t < k.change - 0.05) return
    const guard = smoothstep(t, k.open, k.open + 0.5)
    const w = guard * (1 - smoothstep(t, struck, struck + 0.12) * 0.75)
    this.idle.time = t % this.idle.getClip().duration
    this.blow.time = this.wield(t, [...clashes, 1e4])
    this.march.time = (t * 2.2) % this.march.getClip().duration
    // Struck, its legs give way.
    const loose = smoothstep(gone, 0, 0.15) * 0.6
    this.blow.setEffectiveWeight(w * (1 - loose)); this.march.setEffectiveWeight(loose); this.idle.setEffectiveWeight((1 - w) * (1 - loose)); this.curl?.setEffectiveWeight(0)
    this.mixer.update(0)
  }

  protected act(t: number, delta: number) {
    if (this.fate) return this.meet(t)
    if (this.part) return this.play(t)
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
    body.rotation.x += this.recoil(t)
    if (t < k.change - 0.05 || t > k.set) return

    if (this.curl) return this.roll(t, delta, at)

    const w = this.fighting(t), stepping = pace
    this.idle.time = t % this.idle.getClip().duration
    this.march.time = ((this.strides(t) + 0.06) % 1) * this.march.getClip().duration
    this.blow.time = this.wield(t, [...this.clashes, k.hit])
    this.blow.setEffectiveWeight(w); this.march.setEffectiveWeight(stepping * (1 - w)); this.idle.setEffectiveWeight((1 - stepping) * (1 - w))
    this.mixer.update(0)
    // Dust under each step, and an earthquake under the king's.
    for (const [i, s] of k.steps.entries()) if (s <= t && s > t - delta) {
      const out = (i % 2 ? 0.055 : -0.055) * gait.tall, x = body.position.x + Math.cos(yaw) * out, z = body.position.z - Math.sin(yaw) * out
      if (!gait.weight) { this.fx.footfall(x, z); continue }
      const fx = x + Math.sin(yaw) * 0.12, fz = z + Math.cos(yaw) * 0.12
      this.fx.stomp(fx, fz, MOTES[this.color]); this.cracks!.open(t, fx, fz); live.quake(fx, fz, gait.weight, 2.8); this.fx.power.ring(fx, fz, 4.2, 1.5, TINT[this.color], 0.85)
    }
    if (this.target && k.hit <= t && k.hit > t - delta) {
      if (gait.casts) this.fx.bolt(this.tip(), this.target, MOTES[this.color])
      if (gait.weight) { live.quake(this.target.x, this.target.z, gait.weight * 1.3, 4); this.cracks!.open(t, this.target.x, this.target.z) }
    }
  }

  /** The rook, `t` seconds into his move: he tucks himself in, rolls over the ground he covers, and gets up. */
  private roll(t: number, delta: number, at: Leg) {
    const { body, legs, turns, size, beats: k } = this, rise = k.land - 0.3
    const tucked = smoothstep(t, k.go - TUCK, k.go + 0.06) * (1 - smoothstep(t, rise, k.land + 0.3))
    // Held up by the enemy, the ball goes on spinning where it is, faster and faster.
    const held = this.clashes[0] ? clamp((t - legs[0].end + 0.1) / (k.hit - legs[0].end), 0, 1) : 0
    const angle = (legs.reduce((sum, l, i) => sum + (l.length ? (walked(l, t) / l.length) * turns[i] : 0), 0) + SPIN * held ** 1.5) * 2 * Math.PI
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
    this.cracks!.age(t)
    // The earthquake follows him as he rolls.
    const gone = legs.reduce((sum, l) => sum + walked(l, t), 0), before = legs.reduce((sum, l) => sum + walked(l, t - delta), 0)
    if (Math.floor(gone / RUMBLE) > Math.floor(before / RUMBLE) && t < k.land) { this.cracks!.open(t, x, z); live.quake(x, z, 0.42, 1.3); this.fx.stomp(x, z, MOTES[this.color]) }
    if (this.target && k.hit <= t && k.hit > t - delta) { live.quake(this.target.x, this.target.z, 0.9, 2); this.cracks!.open(t, this.target.x, this.target.z) }
    if (k.land <= t && k.land > t - delta) { live.quake(x, z, 0.6, 1.8); this.cracks!.open(t, x, z); this.fx.power.ring(x, z, 2.6, 1.1, TINT[this.color], 0.8) }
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
    // Weapon against stone.
    if (this.curl && this.clashes.length && t > this.clashes[0] && t < k.hit && this.target) this.fx.trail(this.heart.x + (this.target.x - this.heart.x) * 0.45, 0.6, this.heart.z + (this.target.z - this.heart.z) * 0.45, V().set((this.heart.x - this.target.x) * 9, 6, (this.heart.z - this.target.z) * 9), ['#fff', '#ffe08a', '#ffb13b'])
    if (this.curl) this.fx.grind(this.heart.x, this.heart.z)
    else if (this.gait.casts && !this.gait.way) this.fx.stream(x, z, MOTES[this.color])
  }
}
