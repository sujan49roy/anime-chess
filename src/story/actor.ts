import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { GALLOP, gallop } from './gallop'
import { armed, limb } from './limbs'
import { stride, striding } from './strides'

let gait: THREE.AnimationClip | undefined
const lent = new WeakMap<GLTF, THREE.AnimationClip[]>()
/** The motions of a file, with those that every horse, king and queen needs and that the files leave out. */
function motions(file: GLTF, body: THREE.Object3D) {
  let all = lent.get(file)
  if (all) return all
  const own = file.animations.map((c) => armed(c, body)), walk = own.find((c) => c.name === 'walk')
  all = own
  if (body.getObjectByName('hindHoofL')) all = [...own, (gait ??= gallop())]
  else if (walk && !own.some((c) => c.name === 'run') && body.getObjectByName('thighL')) {
    const kind = body.getObjectByName('sleeveL') ? 'queen' : 'king'
    all = [...own, stride(kind, 'run', walk, body), stride(kind, 'ride', walk, body)]
  }
  lent.set(file, all)
  return all
}
export type Point = [number, number, number]
/**
 * One step of a part: where the character is at `t`, and what it does until the next step. Two steps in
 * different places mean it goes from one to the other, and its feet keep pace with the ground.
 */
export interface Step { t: number; at: Point; /** Degrees; 0 faces +z. While moving it faces the way it goes. */ face?: number; do?: string; /** Speed of the motion. */ rate?: number; /** Where in the motion it begins, in seconds. */ from?: number; /** Appears here at once, behind a change of camera. */ cut?: boolean; /** Seconds it takes to go over into this motion. */ soft?: number }

const { clamp } = THREE.MathUtils, TAU = Math.PI * 2
/** How much faster than its own pace a walk may be played. What is missing after that comes from longer steps. */
const QUICK = 2.1
/**
 * Nobody starts, stops or turns at once: where someone is, which way they face and what they do is the mean of a
 * short time around each moment. These are the seconds to both sides of it, and how much each part of them counts.
 */
const EASE = 0.42, BLEND = 0.26, TIMES = Array.from({ length: 13 }, (_, i) => (i - 6) / 6.5), SHARE = TIMES.map((u) => Math.cos((u * Math.PI) / 2) ** 2)
const WHOLE = SHARE.reduce((a, b) => a + b)
/** From 0 to 1 while `u` goes from -1 to 1: the sum of all that has come by until then. */
const come = (u: number) => (u <= -1 ? 0 : u >= 1 ? 1 : 0.5 + u / 2 + Math.sin(u * Math.PI) / TAU)
const near = (a: number, b: number) => a + THREE.MathUtils.euclideanModulo(b - a + Math.PI, TAU) - Math.PI
/** Follows a value up to a limit and then ever more slowly, so that a joint comes to rest instead of stopping dead. */
const yield_ = (a: number, most: number) => { const free = most * 0.6; return Math.abs(a) <= free ? a : Math.sign(a) * (free + (most - free) * (1 - Math.exp(-(Math.abs(a) - free) / (most - free)))) }
const q = new THREE.Quaternion(), d = new THREE.Quaternion(), w = new THREE.Quaternion(), n = new THREE.Vector3(), low = new THREE.Vector3(), toe = new THREE.Vector3(), level = new THREE.Quaternion(), ONE = new THREE.Quaternion()
const LEGS = ['thighL', 'thighR', 'shinL', 'shinR', 'hindUpperL', 'hindUpperR', 'hindMidL', 'hindMidR', 'hindLowerL', 'hindLowerR', 'frontUpperL', 'frontUpperR', 'frontMidL', 'frontMidR', 'frontLowerL', 'frontLowerR'], FEET = ['footL', 'footR', 'hindHoofL', 'hindHoofR', 'frontHoofL', 'frontHoofR']
/** How far a wrist bends and turns, in radians. */
const BEND = 0.72, TWIST = 1.05

interface Part { t: number; until: number; from: THREE.Vector3; to: THREE.Vector3; yaw: number; clip: string; rate: number; /** How much longer than in its file each step is. */ reach: number; start: number; cut: boolean; /** Seconds to both sides over which its motion comes in. */ fade: number }

/** A character on the stage. Its pose depends only on the time, so a scene can be paused and shown again from anywhere. */
export class Actor {
  readonly group = new THREE.Group()
  readonly body: THREE.Object3D
  private mixer: THREE.AnimationMixer
  private actions = new Map<string, THREE.AnimationAction>()
  private parts: Part[] = []
  private speeds: Record<string, { speed?: number; loop?: boolean }> = {}
  /** What the motion alone gave each bone. A scene may turn bones further, and the next pose starts from here again. */
  private bones: { bone: THREE.Object3D; turn: THREE.Quaternion; at: THREE.Vector3 }[] = []
  private legs: { bone: THREE.Object3D; rest: THREE.Quaternion }[] = []; private feet: THREE.Object3D[] = []
  private hands: { bone: THREE.Object3D; fore: THREE.Object3D; sleeve?: THREE.Object3D; rest: THREE.Quaternion }[] = []
  private weights = new Map<Part, number>()
  /** Every change of direction, how far it goes, and the seconds to both sides of it that it takes: a large turn takes longer. */
  private turns: { t: number; by: number; half: number }[] = []
  /** Seconds after which the steps begin again, for people who go about their day. */
  loop = 0; shift = 0
  /** What it does now, and whether that takes it from one place to another. */
  doing = { clip: 'idle', moves: false }
  /** From the ground to the top of the head bone, before `size`. */
  tall = 1.6

  constructor(file: GLTF, steps: Step[], seed: number, size = 1) {
    this.body = clone(file.scene)
    this.group.add(this.body)
    this.group.scale.setScalar(size)
    this.body.traverse((o) => {
      if (o.userData.clips) this.speeds = o.userData.clips
      if (o instanceof THREE.Bone) this.bones.push({ bone: o, turn: o.quaternion.clone(), at: o.position.clone() })
      if (o instanceof THREE.Mesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true }
    })
    this.body.updateMatrixWorld(true)
    const top = this.body.getObjectByName('head')
    if (top) this.tall = top.getWorldPosition(new THREE.Vector3()).y / size
    for (const name of LEGS) { const bone = this.body.getObjectByName(name); if (bone) this.legs.push({ bone, rest: bone.quaternion.clone() }) }
    this.body.traverse((o) => { if (/^skirt\d_\d$/.test(o.name)) this.legs.push({ bone: o, rest: o.quaternion.clone() }) }) // cloth gives way to longer steps
    for (const name of ['neck', 'head', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR']) { const bone = this.body.getObjectByName(name); if (bone) this.soft.push({ bone, is: bone.quaternion.clone() }) }
    for (const name of FEET) { const bone = this.body.getObjectByName(name); if (bone) this.feet.push(bone) }
    for (const side of ['L', 'R']) { const bone = this.body.getObjectByName(`hand${side}`); if (bone) this.hands.push({ bone, fore: bone.parent!, sleeve: this.body.getObjectByName(`sleeve${side}`), rest: bone.quaternion.clone() }) }
    for (const side of ['L', 'R']) {
      const [thigh, shin, foot] = ['thigh', 'shin', 'foot'].map((name) => this.body.getObjectByName(name + side))
      if (thigh && shin && foot) this.steps.push({ thigh, shin, foot, rest: foot.getWorldPosition(new THREE.Vector3()).y / size, lock: null, off: new THREE.Vector3(), from: new THREE.Vector3(), last: new THREE.Vector3(), go: 1 })
    }
    this.mixer = new THREE.AnimationMixer(this.body)
    const kind = this.body.getObjectByName('sleeveL') ? 'queen' : 'king'
    this.speeds = { gallop: { speed: GALLOP }, run: { speed: striding(kind) }, ...this.speeds }
    for (const clip of motions(file, file.scene)) {
      const a = this.mixer.clipAction(clip)
      a.play(); a.paused = true; a.weight = 0
      this.actions.set(clip.name, a)
    }
    steps.forEach((s, i) => {
      const next = steps[i + 1]?.cut ? { ...steps[i + 1], at: s.at } : steps[i + 1], before = this.parts[i - 1], from = new THREE.Vector3(...s.at), to = new THREE.Vector3(...(next?.at ?? s.at))
      const long = Math.max(0.01, (next?.t ?? 1e4) - s.t), way = Math.hypot(to.x - from.x, to.z - from.z), moving = way > 0.02
      let clip = s.do ?? (moving ? 'walk' : 'idle')
      if (!this.actions.has(clip)) { if (import.meta.env.DEV) console.warn(`no motion "${clip}"`, s, file.animations.map((a) => a.name).join()); clip = moving ? 'walk' : 'idle' }
      // Someone in a hurry runs, a child sooner than the others.
      if (clip === 'walk' && moving && this.actions.has('run') && way / long / size > (this.tall < 1.25 ? 2.35 : 3.4) * (this.speeds.walk?.speed ?? 1)) clip = 'run'
      // Someone who has to go faster than their walk takes quicker steps, and longer ones.
      const speed = this.speeds[clip]?.speed, haste = moving && speed ? way / long / speed / size : 1, most = kind === 'queen' && top ? 1.3 : 1.75
      const quick = haste > 1 && clip !== 'gallop' ? Math.min(Math.max(Math.sqrt(haste), haste / most), QUICK) : haste, reach = haste > 1 && clip !== 'gallop' ? Math.min(haste / quick, most) : 1, rate = (s.rate ?? 1) * quick
      const start = s.from !== undefined ? s.from : before?.clip === clip ? before.start + (s.t - before.t) * before.rate : clip === 'idle' || clip === 'walk' ? seed * 1.37 : 0
      const yaw = s.face !== undefined ? THREE.MathUtils.degToRad(s.face) : moving ? Math.atan2(to.x - from.x, to.z - from.z) : before?.yaw ?? 0
      this.parts.push({ t: s.t, until: s.t + long, from, to, yaw, clip, rate, reach, start, cut: !!s.cut, fade: Math.max(BLEND, (s.soft ?? 0) / 2) })
      const by = before ? near(0, yaw - before.yaw) : 0
      this.turns.push({ t: s.t, by, half: Math.max(EASE, Math.abs(by) / 3.8) })
    })
    const [one, last] = [this.parts[0], this.parts.at(-1)!], by = near(0, one.yaw - last.yaw) // for those who begin again
    this.turns[0] = { t: 0, by, half: Math.max(EASE, Math.abs(by) / 3.8) }
  }

  /** Which part belongs to a moment, no further away than a cut from the part at the middle. */
  private at(t: number, mid: number) {
    const { parts, loop } = this
    if (loop) t = THREE.MathUtils.euclideanModulo(t, loop)
    let i = 0
    while (i < parts.length - 1 && t >= parts[i + 1].t) i++
    if (loop) return i
    for (let k = mid; k < i; k++) if (parts[k + 1].cut) return k
    for (let k = mid; k > i; k--) if (parts[k].cut) return k
    return i
  }
  /** Puts the character where it is at `t`, without moving a limb. */
  place(t: number) {
    const { parts, loop, group } = this
    if (loop) t = (t + this.shift) % loop
    let mid = 0
    while (mid < parts.length - 1 && t >= parts[mid + 1].t) mid++
    let x = 0, y = 0, z = 0
    for (const [k, u] of TIMES.entries()) {
      const at = t + u * EASE, p = parts[this.at(at, mid)], since = (loop ? THREE.MathUtils.euclideanModulo(at, loop) : at) - p.t, long = p.until - p.t, share = SHARE[k] / WHOLE
      // Beyond a cut the way goes on as it was.
      const free = !loop && ((since < 0 && (p.cut || p === parts[0])) || since > long), f = free && p.clip !== 'idle' ? since / long : clamp(since / long, 0, 1)
      x += (p.from.x + (p.to.x - p.from.x) * f) * share; y += (p.from.y + (p.to.y - p.from.y) * f) * share; z += (p.from.z + (p.to.z - p.from.z) * f) * share
    }
    group.position.set(x, y, z)
    // All turns since the last cut, each as far as it has come.
    let first = 0, yaw = 0
    if (loop) for (const { t: at, by, half } of this.turns) yaw += by * (come((t - at) / half) + come((t - at + loop) / half) - 1 + come((t - at - loop) / half))
    else { for (let i = mid; i > 0; i--) if (parts[i].cut) { first = i; break } for (let i = first + 1; i < parts.length && !parts[i].cut; i++) yaw += this.turns[i].by * come((t - this.turns[i].t) / this.turns[i].half) }
    const now = parts[mid]
    this.doing.clip = now.clip; this.doing.moves = t < now.until + EASE && now.from.distanceToSquared(now.to) > 4e-4
    return { mid, t, yaw: parts[first].yaw + yaw }
  }
  pose(now: number) {
    const { mid, t, yaw } = this.place(now), { weights, loop, parts } = this
    this.group.rotation.y = yaw
    for (const a of this.actions.values()) a.weight = 0
    weights.clear()
    const fade = parts[mid].fade
    for (const [k, u] of TIMES.entries()) { const p = parts[this.at(t + u * fade, mid)]; weights.set(p, (weights.get(p) ?? 0) + SHARE[k] / WHOLE) }
    let longer = 0, most = 0
    for (const [p, weight] of weights) {
      const a = this.actions.get(p.clip)!, long = a.getClip().duration
      // The steps keep to the way that has really been gone, which begins and ends gently.
      let gone = 0
      for (const [k, u] of TIMES.entries()) { let s = t + u * EASE - p.t; if (loop) s = THREE.MathUtils.euclideanModulo(s + loop / 2, loop) - loop / 2; gone += (p.cut && s < 0 ? s : clamp(s, 0, p.until - p.t)) * SHARE[k] / WHOLE }
      const at = p.start + gone * p.rate, once = this.speeds[p.clip]?.loop === false
      if (weight > most || !a.weight) { a.time = once ? clamp(at, 0, long - 1e-3) : THREE.MathUtils.euclideanModulo(at, long); most = weight }
      a.weight += weight; longer += (p.reach - 1) * weight
    }
    // The mixer writes a bone only when its motion gives something new. Without this, a turn that a scene adds
    // to a character who stands still would be added again at every frame, and the head would roll round and round.
    for (const b of this.bones) { b.bone.quaternion.copy(b.turn); b.bone.position.copy(b.at) }
    this.mixer.update(0)
    for (const b of this.bones) { b.turn.copy(b.bone.quaternion); b.at.copy(b.bone.position) }
    if (longer > 0.02) this.stretch(1 + longer)
  }
  /** How high the lowest foot is, in the character's own measure. */
  private ground() { let y = Infinity; for (const f of this.feet) { f.updateWorldMatrix(true, false); y = Math.min(y, low.setFromMatrixPosition(f.matrixWorld).y) } return y / this.group.scale.x }
  /** Makes the steps longer, and lowers the body by what the legs lose in height, so that the feet stay on the ground. */
  private stretch(k: number) {
    const hips = this.body.getObjectByName('hips'), was = this.ground()
    for (const { bone, rest } of this.legs) { q.copy(rest).invert().multiply(bone.quaternion); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const half = Math.acos(Math.min(1, q.w)), s = Math.sin(half); if (s < 1e-4) continue; const m = Math.sin(half * k) / s; q.set(q.x * m, q.y * m, q.z * m, Math.cos(half * k)); bone.quaternion.copy(rest).multiply(q) }
    if (hips) hips.position.y += was - this.ground()
  }
  /** Head and arms arrive a moment late, as muscles do, so that no gesture of a scene jumps. `now` is the time of the scene. */
  follow(now: number) {
    const dt = now - this.before, cut = this.parts.findLastIndex((p) => p.cut && p.t <= now), fresh = !(dt > 0 && dt < 0.2) || cut !== this.since
    this.before = now; this.since = cut
    const k = fresh ? 1 : 1 - Math.exp(-dt * 24)
    for (const s of this.soft) { if (k < 1) s.bone.quaternion.copy(s.is.slerp(s.bone.quaternion, k)); else s.is.copy(s.bone.quaternion) }
  }
  private before = NaN; private since = -1; private soft: { bone: THREE.Object3D; is: THREE.Quaternion }[] = []
  /**
   * A foot that has come down stays where it is until it is lifted, instead of sliding along with the body.
   * Someone who turns on the spot takes small steps, one foot after the other. `now` is the time of the scene.
   */
  plant(now: number) {
    const since = now - this.stood, fresh = !(since > 0 && since < 0.2), dt = fresh ? 0 : since, size = this.group.scale.x
    this.stood = now
    if (!this.steps.length || this.group.parent?.parent) return // riders keep their feet in the stirrups
    const ground = this.group.position.y, busy = this.steps.find((s) => s.go < 1)
    for (const s of this.steps) {
      s.foot.updateWorldMatrix(true, false); toe.setFromMatrixPosition(s.foot.matrixWorld)
      if (fresh || toe.distanceToSquared(s.last) > 1) { s.lock = null; s.off.set(0, 0, 0); s.go = 1 }
      s.last.copy(toe)
      const low = toe.y - ground < (s.rest + 0.035) * size, most = 0.15 * size
      if (s.go < 1) {
        // A small step to where the foot belongs.
        s.go = Math.min(1, s.go + dt / 0.3); s.off.copy(s.from).multiplyScalar(1 - come(s.go * 2 - 1))
        if (s.go === 1) s.lock = null
      } else if (low) {
        if (s.lock) s.off.set(s.lock.x - toe.x, 0, s.lock.y - toe.z); else s.lock = new THREE.Vector2(toe.x + s.off.x, toe.z + s.off.z)
        const far = s.off.length()
        if (far > most) {
          if (!this.doing.moves && (!busy || busy === s)) { s.go = 0; s.from.copy(s.off) }
          else if (this.doing.moves) { s.off.multiplyScalar(most / far); s.lock.set(toe.x + s.off.x, toe.z + s.off.z) }
          else if (far > most * 2) { s.off.multiplyScalar((most * 2) / far); s.lock.set(toe.x + s.off.x, toe.z + s.off.z) }
        }
      } else { s.lock = null; s.off.multiplyScalar(Math.exp(-dt * 11)) }
      const lift = s.go < 1 ? Math.sin(s.go * Math.PI) * 0.06 * size : 0
      if (s.off.lengthSq() < 1e-5 && !lift) continue
      s.foot.getWorldQuaternion(level); toe.add(s.off).setY(toe.y + lift)
      limb(s.thigh, s.shin, s.foot, toe)
      s.foot.quaternion.copy(s.shin.getWorldQuaternion(w).invert().multiply(level))
    }
  }
  private stood = NaN
  private steps: { thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D; /** Height of the ankle when it stands. */ rest: number; lock: THREE.Vector2 | null; off: THREE.Vector3; from: THREE.Vector3; last: THREE.Vector3; /** How far a small step has come. */ go: number }[] = []
  /** After a scene has had its say: no wrist bends or turns further than a wrist can. The forearm takes over a part of the turn. */
  settle() {
    for (const { bone, fore, sleeve, rest } of this.hands) {
      n.copy(bone.position).normalize()
      q.copy(bone.quaternion).multiply(w.copy(rest).invert()); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      const along = q.x * n.x + q.y * n.y + q.z * n.z, turn = 2 * Math.atan2(along, q.w), twist = near(0, turn)
      w.setFromAxisAngle(n, twist); d.copy(q).multiply(w.invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w)
      const bend = 2 * Math.acos(Math.min(1, d.w)), bent = yield_(bend, BEND), kept = yield_(twist, TWIST), over = clamp(twist - kept, -0.9, 0.9)
      if (bend - bent < 0.01 && Math.abs(over) < 0.01) continue
      if (bend > 1e-3) d.slerpQuaternions(ONE, d.clone(), bent / bend)
      fore.quaternion.multiply(w.setFromAxisAngle(n, over)); sleeve?.quaternion.premultiply(w.invert()) // cloth hangs as it did
      bone.quaternion.copy(d).multiply(w.setFromAxisAngle(n, kept)).multiply(rest)
    }
  }

  bone(name: string) { return this.body.getObjectByName(name) }
}
