import * as THREE from 'three'
import type { Color } from '../game/rules'
import { Living, MOTES, V, type Beats, type Form } from './living'
import type { PieceModel } from './models'
import type { Particles } from './particles'

/** The knight comes alive as a horse, which rears, leaps and lands. */

const BEATS: Beats = { change: 0.8, open: 1.6, go: 2.35, hit: 3.85, land: 3.85, fold: 4.25, set: 5.1, end: 5.55, steps: [] }
/** Height of the horse, in squares. */
const TALL = 1.42
/** How high it leaps, in squares: a long low stride over open ground, a little more between two pieces on its way. */
const HOP = 0.26, OVER = 0.52
const { clamp, smoothstep } = THREE.MathUtils
const RAD = Math.PI / 180

// ---------------------------------------------------------------- motion

/** Degrees each joint bends forwards. Legs: shoulder or hip, knee or stifle, cannon, hoof. `split` sets left and right apart. */
interface Pose { pitch: number; spine: number; chest: number; neck: number; neck2: number; head: number; front: number[]; hind: number[]; split: number; splitH: number }
const P = (pitch: number, spine: number, chest: number, neck: number, neck2: number, head: number, front: number[], hind: number[], split: number, splitH: number): Pose =>
  ({ pitch, spine, chest, neck, neck2, head, front, hind, split, splitH })
const STAND = P(0, 0, 0, 0, 0, 0, [0, 0, 0, 0], [0, 0, 0, 0], 0, 0)
const KEYS: [number, Pose][] = [
  [BEATS.change, P(-14, 0, 0, 6, 10, 8, [-30, -8, 60, 40], [4, 10, -8, 4], 6, 3)],
  [BEATS.open, P(-30, -4, -4, 12, 18, 14, [-62, -22, 98, 55], [18, 22, -4, 6], 13, 6)],
  [BEATS.open + 0.35, P(-26, -4, -4, 16, 20, 16, [-54, -16, 88, 50], [4, 38, -26, 20], 16, 6)],
  [BEATS.go, P(-18, 2, 2, 2, 2, -4, [-58, -10, 76, 46], [46, -4, 14, 34], 9, 5)],
  [BEATS.go + 0.62, P(-3, 3, 3, -4, -2, -6, [-62, 0, 62, 50], [40, 34, -14, 44], 8, 8)],
  [BEATS.land - 0.22, P(16, 0, -2, -14, -6, -2, [-42, -4, 14, 4], [-14, 58, -34, 40], 7, 7)],
  [BEATS.land, P(13, -2, -3, -10, 2, 6, [-22, -4, 4, 0], [-22, 46, -30, 22], 5, 6)],
  [BEATS.land + 0.24, P(3, 2, 4, 14, 14, 8, [-12, 0, 18, -4], [-20, 34, -20, 8], 4, 3)],
  [BEATS.fold + 0.15, P(0, 0, 0, 6, 14, 12, [-4, 0, 8, 2], [-2, 4, -3, 0], 3, 1)],
  [BEATS.set, STAND],
]
const list = (p: Pose) => [p.pitch, p.spine, p.chest, p.neck, p.neck2, p.head, ...p.front, ...p.hind, p.split, p.splitH]
const REAR = [-36, ...list(KEYS[2][1]).slice(1)], AIR = list(KEYS[5][1])
const FRAMES = KEYS.map(([t, p]) => ({ t, v: list(p) }))
/** Smooth through every key, without stopping at each. */
function sample(t: number) {
  const last = FRAMES.length - 1, i = Math.max(0, Math.min(last - 1, FRAMES.findIndex((f, k) => k === last || t < FRAMES[k + 1].t)))
  const a = FRAMES[i], b = FRAMES[i + 1], h = b.t - a.t, u = clamp((t - a.t) / h, 0, 1)
  const slope = (k: number, c: number) => {
    if (k === 0 || k === last) return 0
    const l = FRAMES[k - 1], m = FRAMES[k], r = FRAMES[k + 1], d0 = (m.v[c] - l.v[c]) / (m.t - l.t), d1 = (r.v[c] - m.v[c]) / (r.t - m.t)
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1) // never overshoots
  }
  const u2 = u * u, u3 = u2 * u
  return a.v.map((x, c) => (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * h * slope(i, c) + (3 * u2 - 2 * u3) * b.v[c] + (u3 - u2) * h * slope(i + 1, c))
}

/** Hair and cloth hang from the body as damped springs: stiffness, how much they hang rather than follow, damping, and air drag. */
const LOOSE: [string[], [number, number, number], [number, number, number, number]][] = [
  [['tail0', 'tail1', 'tail2', 'tail3'], [0, -0.35, -0.02], [60, 0.55, 5, 5]],
  [['mane0', 'mane1'], [-0.05, 0.02, -0.28], [90, 0.2, 6, 4]],
  [['mane2', 'mane3'], [-0.05, -0.02, -0.28], [90, 0.2, 6, 4]],
  [['tassel'], [0, -0.25, 0.03], [80, 0.8, 5, 2]],
  [['flapL'], [0, -0.46, 0], [90, 0.6, 7, 2]], [['flapR'], [0, -0.46, 0], [90, 0.6, 7, 2]],
  [['rumpL'], [0, -0.43, -0.1], [90, 0.5, 7, 2]], [['rumpR'], [0, -0.43, -0.1], [90, 0.5, 7, 2]],
]

interface Joint { bone: THREE.Bone; parent: Joint | null; rest: THREE.Vector3; at: THREE.Vector3; turn: THREE.Quaternion }

class Rig {
  private joints: Joint[] = []
  private by = new Map<string, Joint>()
  private links: { joint: Joint; arm: THREE.Vector3; length: number; tip: THREE.Vector3; speed: THREE.Vector3; spring: number[] }[] = []
  private left = 0
  private fresh = true
  constructor(skeleton: THREE.Skeleton) {
    for (const bone of skeleton.bones) this.add(bone)
    for (const [names, end, spring] of LOOSE) names.forEach((name, i) => {
      const arm = i + 1 < names.length ? this.by.get(names[i + 1])!.rest.clone() : new THREE.Vector3(...end)
      this.links.push({ joint: this.by.get(name)!, arm: arm.clone().normalize(), length: arm.length(), tip: V(), speed: V(), spring })
    })
  }
  private add(bone: THREE.Bone): Joint {
    const known = this.by.get(bone.name)
    if (known) return known
    const parent = bone.parent instanceof THREE.Bone ? this.add(bone.parent) : null
    const j = { bone, parent, rest: bone.position.clone(), at: V(), turn: new THREE.Quaternion() }
    this.joints.push(j); this.by.set(bone.name, j)
    return j
  }
  private solve(j: Joint) {
    if (!j.parent) { j.at.copy(j.bone.position); j.turn.copy(j.bone.quaternion); return }
    j.at.copy(j.rest).applyQuaternion(j.parent.turn).add(j.parent.at)
    j.turn.copy(j.parent.turn).multiply(j.bone.quaternion)
  }
  /** Sets the joints, stands the horse on its lowest hoof as far as `ground` says, and lets hair and cloth swing. */
  pose(v: number[], ground: number, delta: number, push: THREE.Vector3, wind: THREE.Vector3) {
    const bend = (name: string, x: number, z = 0) => this.by.get(name)!.bone.rotation.set(x * RAD, 0, z * RAD)
    const [pitch, spine, chest, neck, neck2, head, fu, fm, fl, fh, hu, hm, hl, hh, split, splitH] = v
    bend('hips', pitch); bend('spine', spine); bend('chest', chest); bend('neck', neck); bend('neck2', neck2); bend('head', head)
    for (const [s, k] of [['L', 1], ['R', -1]] as const) {
      bend(`frontUpper${s}`, fu + split * k, 3 * k); bend(`frontMid${s}`, fm); bend(`frontLower${s}`, fl - split * k * 1.5); bend(`frontHoof${s}`, fh)
      bend(`hindUpper${s}`, hu + splitH * k); bend(`hindMid${s}`, hm); bend(`hindLower${s}`, hl - splitH * k); bend(`hindHoof${s}`, hh)
      bend(`ear${s}`, 0.35 * pitch)
    }
    const root = this.by.get('root')!.bone, sole = V()
    root.position.set(0, 0, 0)
    for (const j of this.joints) this.solve(j)
    let low = Infinity
    for (const h of ['frontHoofL', 'frontHoofR', 'hindHoofL', 'hindHoofR']) { const j = this.by.get(h)!; low = Math.min(low, sole.set(0, -0.19, 0.03).applyQuaternion(j.turn).add(j.at).y) }
    root.position.y = -low * ground
    for (const j of this.joints) this.solve(j)

    const want = V(), pull = V(), hang = V(), inverse = new THREE.Quaternion(), STEP = 1 / 120
    this.left = this.fresh ? STEP : Math.min(this.left + delta, 0.1)
    for (; this.left >= STEP; this.left -= STEP) {
      for (const l of this.links) {
        const { joint: j, arm, length, tip, speed, spring: [stiff, slack, damp, air] } = l, parent = j.parent!
        j.at.copy(j.rest).applyQuaternion(parent.turn).add(parent.at)
        want.copy(arm).applyQuaternion(parent.turn)
        want.lerp(hang.copy(arm), slack).normalize().multiplyScalar(length).add(j.at)
        if (this.fresh) { tip.copy(want); speed.set(0, 0, 0) }
        else {
          pull.copy(want).sub(tip).multiplyScalar(stiff).addScaledVector(speed, -damp).add(push).addScaledVector(wind, air)
          speed.addScaledVector(pull, STEP); tip.addScaledVector(speed, STEP)
        }
        tip.sub(j.at).setLength(length).add(j.at)
        want.copy(tip).sub(j.at).normalize().applyQuaternion(inverse.copy(parent.turn).invert())
        j.bone.quaternion.setFromUnitVectors(arm, want)
        j.turn.copy(parent.turn).multiply(j.bone.quaternion)
      }
      this.fresh = false
    }
  }
  still() { this.fresh = true; this.left = 0 }
  where(name: string, out: THREE.Vector3) { return out.copy(this.by.get(name)!.at) }
}

// ---------------------------------------------------------------- the move

export class Steed extends Living {
  private rig: Rig
  private turn = 0
  private past = V()
  private speed = V()
  constructor(form: Form, piece: PieceModel, color: Color, fx: Particles) { super(form, piece, color, fx, TALL); this.rig = new Rig(this.skeleton) }

  protected plan() {
    const turn = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z) - this.home
    this.turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    return BEATS
  }
  protected wake() { this.past.copy(this.from); this.speed.set(0, 0, 0); this.rig.still() }

  /** Someone comes for it: it rears, strikes with its hooves, and falls. */
  private meet(t: number, delta: number) {
    const { fate, beats: k } = this, gone = this.fall(t), { clashes } = fate!
    if (t < k.change - 0.1) return
    const up = smoothstep(t, k.change, k.open + 0.1), down = Math.max(0, ...clashes.map((c) => smoothstep(t, c - 0.16, c) * (1 - smoothstep(t, c + 0.06, c + 0.36)))), paw = Math.sin(t * 9) * 9
    const v = REAR.map((x, i) => x * up * (1 - down * 0.85) + AIR[i] * gone * 0.8)
    v[6] += paw * up; v[8] -= paw * up; v[16] += paw * up * 0.6
    this.rig.pose(v, 1 - smoothstep(gone, 0, 0.1), delta, V(), V())
  }

  protected act(t: number, delta: number) {
    if (this.fate) return this.meet(t, delta)
    const { body, size } = this, k = BEATS
    const air = clamp((t - k.go) / (k.land - k.go), 0, 1)
    body.position.lerpVectors(this.from, this.to, air)
    body.position.y = 4 * (this.via.length ? OVER : HOP) * air * (1 - air)
    body.rotation.y = this.home + this.turn * smoothstep(t, 0.45, 1.5) * (1 - smoothstep(t, k.fold - 0.05, k.set))
    if (t > k.change - 0.1 && t < k.set) {
      // Hair and cloth feel the horse speed up, stop and turn, and the air it moves through.
      const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -body.rotation.y), push = V(), wind = V()
      if (delta > 0) {
        const now = body.position.clone().sub(this.past).divideScalar(delta)
        push.copy(this.speed).sub(now).divideScalar(Math.max(delta, 1 / 60)).clampLength(0, 30).multiplyScalar(0.45 / size).applyQuaternion(spin)
        this.speed.copy(now); wind.copy(now).negate().divideScalar(size).applyQuaternion(spin)
        wind.y *= 0.4
      }
      this.rig.pose(sample(t), 1 - smoothstep(t, k.go - 0.02, k.go + 0.12) * (1 - smoothstep(t, k.land - 0.1, k.land)), delta, push, wind)
    }
    this.past.copy(body.position)
  }

  protected shed(t: number) {
    if (t <= BEATS.go || t >= BEATS.land) return
    const at = V(), { body } = this
    for (const name of ['tail2', 'mane3', 'hindHoofL', 'hindHoofR']) {
      this.rig.where(name, at).multiplyScalar(this.size).applyAxisAngle(new THREE.Vector3(0, 1, 0), body.rotation.y).add(body.position)
      this.fx.trail(at.x, at.y, at.z, this.speed, MOTES[this.color])
    }
  }
}
