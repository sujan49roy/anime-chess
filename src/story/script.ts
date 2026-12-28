import * as THREE from 'three'
import type { Actor, Point, Step } from './actor'
import { Flock } from './effects'
import type { Line, Spot } from './scenes'
import type { Shot, Stage } from './theatre'
import { BRIDGE } from './scenes'

/** The words that the scenes of the director script are written in: cards, roles and shots, each at its second. */

export const { smoothstep: smooth, clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2

// ---------------------------------------------------------------- words

/** When a card comes, who says it (nobody: it is told), what it says, where it stands, and whose head it belongs to. */
export type Card = [at: number, who: string | null, text: string, where?: Spot, of?: string]
/** How long someone needs to read a card, at an unhurried pace. */
const reading = (text: string) => 2.1 + text.length / 15
/** Cards follow each other one at a time, and each stays for at least as long as it takes to read. */
export function cards(seconds: number, all: Card[]): Line[] {
  let free = 0
  return all.map(([at, who, text, where, of], i) => {
    const from = Math.max(at, free), next = all[i + 1]?.[0] ?? seconds, need = reading(text), to = Math.min(Math.max(from + need, Math.min(next - 0.25, from + need + 1.6)), seconds)
    free = to + 0.15
    return { from, to, who: who ?? undefined, text, at: where ?? (who ? 'speech' : 'bottom'), of }
  })
}

// ---------------------------------------------------------------- people

type How = Partial<Omit<Step, 't' | 'at'>>
/** What one character does in a scene. Where they are is remembered, so that only changes have to be written. */
export class Role {
  steps: Step[]
  constructor(private at: Point, face = 0, motion = 'idle') { this.steps = [{ t: 0, at, face, do: motion }] }
  /** Begins something where they stand. */
  do(t: number, motion: string, face?: number, how: How = {}) { this.steps.push({ t, at: this.at, do: motion, face, ...how }); return this }
  /** Turns, and stands. */
  turn(t: number, face: number, how: How = {}) { return this.do(t, 'idle', face, { soft: 0.6, ...how }) }
  /** Goes through some places at so many metres a second, and then stands there. */
  go(t: number, speed: number, way: Point[], motion = 'walk', then: How = {}) { this.steps.push(...go(t, speed, [this.at, ...way], motion, then)); this.at = way.at(-1)!; return this }
  /** Is somewhere else at once, behind a change of camera. */
  cut(t: number, at: Point, face = 0, motion = 'idle', how: How = {}) { this.at = at; this.steps.push({ t, at, face, do: motion, cut: true, ...how }); return this }
  /** Goes on with steps that were made elsewhere, behind a change of camera. */
  then(steps: Step[]) { this.steps.push(...steps.map((x, i) => ({ ...x, cut: !i }))); this.at = steps.at(-1)!.at; return this }
  /** Moves the hands while speaking, wherever they only stand. */
  speaks(lines: Line[], name: string) {
    for (const l of lines) {
      if (l.at !== 'speech' || (l.of ?? l.who?.toLowerCase()) !== name) continue
      const t = l.from - 0.15, i = this.steps.findLastIndex((s) => s.t <= t), on = this.steps[i], next = this.steps[i + 1], end = Math.min(l.to - 0.4, t + 3.4, (next?.t ?? 1e9) - 0.1)
      if (!on || on.do !== 'idle' || end - t < 1 || (next && Math.hypot(next.at[0] - on.at[0], next.at[2] - on.at[2]) > 0.02 && !next.cut)) continue
      this.steps.splice(i + 1, 0, { t, at: on.at, do: 'talk', rate: 0.75, soft: 0.5 }, { t: end, at: on.at, do: 'idle', soft: 0.7 })
    }
    return this
  }
}
/** Puts a role on the stage, with the gestures that go with its words. */
export const cast = (s: Stage, name: string, role: Role, lines: Line[] = [], size = 1, as = name) => s.actor(name, (lines.length && !/bishop|citizen/.test(name) ? role.speaks(lines, as) : role).steps, size).then((a) => { if (as !== name) s.cast[as] = a; return a })

/** A way on foot through some points, starting at `t`, at `speed` metres a second. The last step stands there. */
export function go(t: number, speed: number, way: Point[], motion: string, then: Partial<Step> = {}): Step[] {
  let at = t
  return way.map((p, i) => {
    if (i) at += Math.hypot(p[0] - way[i - 1][0], p[2] - way[i - 1][2]) / speed
    return i < way.length - 1 ? { t: at, at: p, do: motion } : { t: at, at: p, do: 'idle', ...then }
  })
}
/** Over the bridge of the palace garden, from the river path to the square. */
export const bridge = (z: number): Point[] => BRIDGE.map(([x, y]) => [x, y, z])

// ---------------------------------------------------------------- the camera

/** One shot: when, how wide, from where, at what, and where both have gone by its end. */
export type Cut = [t: number, fov: number, pos: Point, look: Point, pos2?: Point, look2?: Point, more?: Partial<Shot>]
/** Shots begin and end gently, unless they say otherwise. */
export const film = (all: Cut[]): Shot[] => all.map(([t, fov, pos, look, pos2, look2, more]) => ({ t, fov, pos, look, pos2, look2, ease: true, ...more }))

// ---------------------------------------------------------------- life around the scenes

/** Something small that floats through the air around a place: butterflies by day. */
export function butterflies(s: Stage, spots: Point[], colors = ['#ffd257', '#ff9ec4']) {
  for (const [c, color] of colors.entries()) {
    const n = 5, f = new Flock(n, color, (i, t, out) => {
      const [x, y, z] = spots[(i + c * 2) % spots.length], u = t * 0.35 + i * 2.1 + c
      out.set(x + Math.sin(u * 1.3) * 1.5 + Math.sin(u * 3.7) * 0.3, y + 0.35 * Math.sin(u * 2.3 + i), z + Math.cos(u) * 1.5 + Math.cos(u * 2.9) * 0.3)
      return 0.075
    }, 15)
    s.scene.add(f.object); s.on((t) => f.fly(t))
  }
}
/** Birds that circle high above. */
export function birds(s: Stage, n: number, color: string, at: Point, wide: number, size: number, speed = 0.16) {
  const f = new Flock(n, color, (i, t, out) => {
    const a = t * speed * (1 + (i % 3) * 0.12) + i * 0.9, r = wide * (0.7 + 0.3 * Math.sin(i * 2.4 + t * 0.1))
    out.set(at[0] + Math.cos(a) * r, at[1] + Math.sin(i * 1.7 + t * 0.4) * 1.4, at[2] + Math.sin(a) * r)
    return size
  }, 6)
  s.scene.add(f.object); s.on((t) => f.fly(t))
}
export const GARDEN = { ground: [-19, 14.5, -17, 20] as [number, number, number, number], wide: 3, high: 9, far: 11 }
/** Townspeople of Whitehaven, in clothes of their own. */
export const CLOTHES = ['#ffd9c4', '#cfe2ff', '#ffe7a8', '#dcd0ff', '#c9f0d4', '#ffc9d6']
/** Gives someone clothes of another colour. */
export function dressed(a: Actor, color: string) { const tint = new THREE.Color(color); a.body.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.multiply(tint) } }); return a }
/** Far mountains in haze, on the northern side of a place. */
export function mountains(s: Stage, at: Point, wide: number, high: number, color = '#a9a6c4', low = '#e6d2d2') {
  const n = 90, p: number[] = [], c: number[] = [], idx: number[] = [], top = new THREE.Color(color), foot = new THREE.Color(low)
  for (let i = 0; i <= n; i++) {
    const u = i / n, h = high * Math.sin(u * Math.PI) ** 0.6 * (0.42 + 0.3 * Math.abs(Math.sin(u * 17 + 1)) + 0.2 * Math.abs(Math.sin(u * 41)) + 0.1 * Math.sin(u * 97)), x = (u - 0.5) * wide
    p.push(x, 0, 0, x, h, 0); c.push(foot.r, foot.g, foot.b, top.r, top.g, top.b); if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx)
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); m.position.set(...at); m.lookAt(0, at[1], 0); s.scene.add(m)
  return m
}
/** A small toy horse on the ground, or in someone's hand. */
export const inHand = (hand: THREE.Object3D, thing: THREE.Object3D, off: Point = [-0.03, 0.045, 0.02]) => { hand.getWorldPosition(thing.position); thing.position.x += off[0]; thing.position.y += off[1]; thing.position.z += off[2] }
/** Raises the head of someone whose motion lets it hang, such as when kneeling. */
export function lifted(a: Actor, by: number) { const head = a.bone('head'), neck = a.bone('neck'); if (neck) neck.rotation.x -= by * 0.5; if (head) head.rotation.x -= by * (neck ? 0.5 : 1) }
/** The squares of the board under the stars, lit one after another in two colours. `on` goes from 0 to 1. */
export function lights(s: Stage, colors = ['#ffc65a', '#8a4dff']) {
  const plane = new THREE.PlaneGeometry(1.26, 1.26).rotateX(-Math.PI / 2), m = new THREE.Matrix4(), tint = new THREE.Color()
  const o = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 64)
  for (let i = 0; i < 64; i++) { o.setMatrixAt(i, m.makeTranslation(((i % 8) - 3.5) * 1.4, 0.012, (Math.floor(i / 8) - 3.5) * 1.4)); o.setColorAt(i, tint.set('#000')) }
  o.frustumCulled = false; o.renderOrder = 2; s.scene.add(o)
  return (t: number, on: number, power = 0.5) => {
    o.visible = on > 0; if (!o.visible) return
    for (let i = 0; i < 64; i++) { const x = i % 8, z = Math.floor(i / 8), k = smooth(on * 1.5, (x + z) / 14 * 0.9, (x + z) / 14 * 0.9 + 0.35); o.setColorAt(i, tint.set(colors[(x + z) % 2]).multiplyScalar(k * power * (0.8 + 0.2 * Math.sin(t * 1.7 + i)))) }
    o.instanceColor!.needsUpdate = true
  }
}
