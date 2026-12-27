import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { GALLOP, gallop } from './gallop'

let gait: THREE.AnimationClip | undefined
export type Point = [number, number, number]
/**
 * One step of a part: where the character is at `t`, and what it does until the next step. Two steps in
 * different places mean it goes from one to the other, and its feet keep pace with the ground.
 */
export interface Step { t: number; at: Point; /** Degrees; 0 faces +z. While moving it faces the way it goes. */ face?: number; do?: string; /** Speed of the motion. */ rate?: number; /** Where in the motion it begins, in seconds. */ from?: number; /** Appears here at once, behind a change of camera. */ cut?: boolean }

const { smoothstep, clamp } = THREE.MathUtils, TURN = 0.5, FADE = 0.35
/** Feet never go faster than this, however far the way: gowns and cloaks hide the rest. */
const HURRY = 2.8
const between = (a: number, b: number, k: number) => a + (THREE.MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI) * k

interface Part { t: number; until: number; from: THREE.Vector3; to: THREE.Vector3; yaw: number; clip: string; rate: number; start: number; cut: boolean }

/** A character on the stage. Its pose depends only on the time, so a scene can be paused and shown again from anywhere. */
export class Actor {
  readonly group = new THREE.Group()
  readonly body: THREE.Object3D
  private mixer: THREE.AnimationMixer
  private actions = new Map<string, THREE.AnimationAction>()
  private parts: Part[] = []
  private speeds: Record<string, { speed?: number; loop?: boolean }> = {}

  constructor(file: GLTF, steps: Step[], seed: number, size = 1) {
    this.body = clone(file.scene)
    this.group.add(this.body)
    this.group.scale.setScalar(size)
    this.body.traverse((o) => {
      if (o.userData.clips) this.speeds = o.userData.clips
      if (o instanceof THREE.Mesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true }
    })
    this.mixer = new THREE.AnimationMixer(this.body)
    const horse = !!this.body.getObjectByName('hindHoofL')
    if (horse) this.speeds = { ...this.speeds, gallop: { speed: GALLOP } }
    for (const clip of horse ? [...file.animations, (gait ??= gallop())] : file.animations) {
      const a = this.mixer.clipAction(clip)
      a.play(); a.paused = true; a.weight = 0
      this.actions.set(clip.name, a)
    }
    steps.forEach((s, i) => {
      const next = steps[i + 1]?.cut ? { ...steps[i + 1], at: s.at } : steps[i + 1], before = this.parts[i - 1], from = new THREE.Vector3(...s.at), to = new THREE.Vector3(...(next?.at ?? s.at))
      const long = Math.max(0.01, (next?.t ?? 1e4) - s.t), way = Math.hypot(to.x - from.x, to.z - from.z), moving = way > 0.02
      let clip = s.do ?? (moving ? 'walk' : 'idle')
      if (!this.actions.has(clip)) clip = 'idle'
      const speed = this.speeds[clip]?.speed, rate = (s.rate ?? 1) * (moving && speed ? Math.min(way / long / speed / size, HURRY) : 1)
      const start = s.from !== undefined ? s.from : before?.clip === clip ? before.start + (s.t - before.t) * before.rate : clip === 'idle' || clip === 'walk' ? seed * 1.37 : 0
      const yaw = s.face !== undefined ? THREE.MathUtils.degToRad(s.face) : moving ? Math.atan2(to.x - from.x, to.z - from.z) : before?.yaw ?? 0
      this.parts.push({ t: s.t, until: s.t + long, from, to, yaw, clip, rate, start, cut: !!s.cut })
    })
  }

  private weigh(p: Part, t: number, weight: number) {
    const a = this.actions.get(p.clip)!, long = a.getClip().duration, at = Math.max(0, p.start + (t - p.t) * p.rate)
    a.time = this.speeds[p.clip]?.loop === false ? Math.min(at, long - 1e-3) : at % long
    a.weight += weight
  }

  pose(t: number) {
    let i = 0
    while (i < this.parts.length - 1 && t >= this.parts[i + 1].t) i++
    const p = this.parts[i], before = p.cut ? undefined : this.parts[i - 1], since = t - p.t
    this.group.position.lerpVectors(p.from, p.to, clamp(since / (p.until - p.t), 0, 1))
    this.group.rotation.y = before ? between(before.yaw, p.yaw, smoothstep(since, 0, TURN)) : p.yaw
    for (const a of this.actions.values()) a.weight = 0
    const k = before && before.clip !== p.clip ? smoothstep(since, 0, FADE) : 1
    if (k < 1) this.weigh(before!, t, 1 - k)
    this.weigh(p, t, k)
    this.mixer.update(0)
  }

  bone(name: string) { return this.body.getObjectByName(name) }
}
