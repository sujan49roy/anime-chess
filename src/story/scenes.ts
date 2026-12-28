import * as THREE from 'three'
import type { Point, Step } from './actor'
import { heavens, squares } from './effects'
import { Stage, type Look } from './theatre'

const { lerp } = THREE.MathUtils

// ---------------------------------------------------------------- light

export const MORNING: Look = { exposure: 1.05, env: 0.35, sky: ['#dfe4ff', '#b59a80', 1], sun: [[-34, 24, -30], 3.4, '#ffe0b8', 34] }
export const NIGHT: Look = { exposure: 1.1, env: 0.16, sky: ['#7a6ad0', '#2c2350', 0.85], sun: [[-26, 26, -30], 1.7, '#a88cff', 34] }
export const NURSERY: Look = { exposure: 1.15, env: 0.28, sky: ['#cdbff0', '#7a6068', 0.75], sun: [[-9, 6.5, -2], 3.2, '#9fb4ff', 7], background: '#1c1838' }
export const SQUARE: Look = { exposure: 1, env: 0.35, sky: ['#e6ecff', '#b5a79a', 1.1], sun: [[24, 40, 26], 2.6, '#fff0d8', 46] }
export const NORTH: Look = { exposure: 1, env: 0.35, sky: ['#cfdcff', '#8f93b0', 1.2], sun: [[-26, 30, 22], 2.4, '#fff0e0', 40] }
export const COLD: Look = { exposure: 1, env: 0.3, sky: ['#c3d4ff', '#8493bb', 1.15], sun: [[-30, 30, 16], 1.7, '#d9e4ff', 40] }
export const TEMPLE: Look = { exposure: 1, env: 0.35, sky: ['#a9bdf5', '#3f4870', 1], sun: [[0.5, 20, 1], 2.2, '#ffe6bd', 14], background: '#0d0a2a' }
export const STARS: Look = { exposure: 1.05, env: 0.3, sky: ['#b9b0ff', '#4a3470', 0.8], sun: [[-7, 14, 9], 2.6, '#ffe2b4', 12], background: '#0d0a2a' }

// ---------------------------------------------------------------- places used more than once

/** The arch of the garden bridge, so that feet stay on it. */
export const BRIDGE: [number, number][] = [[-13.4, 0.02], [-12.6, 0.3], [-12, 0.55], [-11, 0.85], [-10, 1.02], [-9.2, 1.07], [-8.4, 1.02], [-7, 0.74], [-6, 0.4], [-5.1, 0.03]]
/** Steps along the bridge from one bank to the other, starting at `t` at a steady speed. */
export function over(t: number, speed: number, z: number, east: boolean, motion: string): Step[] {
  const way = east ? BRIDGE : [...BRIDGE].reverse()
  return way.map(([x, y]) => ({ t: t + Math.abs(x - way[0][0]) / speed, at: [x, y, z] as Point, do: motion }))
}

export const POSTS: Point[] = [[-15, 1.75, -0.75], [-15, 1.75, 4.75], [-13.05, 1.75, 0.6], [-13.05, 1.75, 3.3], [-5.4, 1.75, 0.6], [-5.4, 1.75, 3.3], [-3.4, 1.75, -0.75], [-3.4, 1.75, 4.75]]

/** The northern road, from the empty cottages to the foot of the temple steps. */
export const ROAD: Point[] = [[-3, 0.05, 20], [-1.5, 0.05, 15], [0.3, 0.05, 6.7], [3.6, 0.05, 0.2], [3.9, 0.07, -3], [3.9, 0.39, -6.3], [4.8, 0.86, -9], [5.8, 1.45, -11.7], [8, 1.94, -13.8], [10.6, 2.43, -16], [11.6, 2.92, -18.5], [12.3, 3.28, -21], [12.4, 3.43, -24.5]]
export const FAR = ROAD.map((p, i) => ROAD.slice(1, i + 1).reduce((d, q, k) => d + Math.hypot(q[0] - ROAD[k][0], q[2] - ROAD[k][2]), 0))
/** Steps along the road for `n` metres, starting `from` metres along it at time `t`, a little to one side. */
export function along(t: number, speed: number, from: number, n: number, side = 0): Step[] {
  const spot = (d: number): Point => {
    const i = Math.min(ROAD.length - 2, Math.max(0, FAR.findLastIndex((f) => f <= d))), k = (d - FAR[i]) / (FAR[i + 1] - FAR[i]), a = ROAD[i], b = ROAD[i + 1]
    return [lerp(a[0], b[0], k) + side, lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
  }
  const end = Math.min(from + n, FAR.at(-1)!), stops = [from, ...FAR.filter((f) => f > from && f < end), end]
  return stops.map((d, i) => ({ t: t + (d - from) / speed, at: spot(d), cut: i === 0 }))
}

/** The sky of each universe: neon light that belongs to neither king, Edward's white one, and Richard's dark one. */
export const HEAVENS: Record<'all' | 'w' | 'b', Parameters<typeof heavens>> = {
  all: ['#050b24', '#140a3a', '#12c8e6', '#f02fb4'],
  w: ['#ffffff', '#f1f3ff', '#ffe6bd', '#cfe0ff', true],
  b: ['#000003', '#06020f', '#2f0f78', '#4c0a28'],
}

/** The board under the stars, where the trial is held: the two kings, the glass cage and the Crown. */
export async function trial(s: Stage, whose: keyof typeof HEAVENS = 'all') {
  const sky = heavens(...HEAVENS[whose]), board = squares(1.4)
  s.scene.add(sky.group, board.group)
  board.build(1)
  const [cage, crown] = [await s.place('crystal-cage', [0, 0.02, -4.1]), await s.place('astral-crown', [0, 4.7, -4.1])]
  cage.scale.setScalar(1.35)
  s.on((t) => { sky.time.value = t; crown.rotation.y = t * 0.12; crown.position.y = 4.7 + Math.sin(t * 0.8) * 0.06 })
  const lamp = s.lamp('#ffcf90', 26, [0, 4.2, -2.8], 14)
  s.lamp('#ff9ad0', 9, [-6, 3, 4], 14); s.lamp('#6f8dff', 14, [7, 3.5, 1], 15)
  return { sky, board, cage, crown, lamp }
}
export const TRIAL = ['crystal-cage', 'astral-crown', 'william', 'alice', 'edward', 'richard']
/** The floor of the cage, and where its two children stand. */
export const CAGE: { left: Point; right: Point } = { left: [-0.36, 0.56, -4.03], right: [0.36, 0.56, -4.1] }

// ---------------------------------------------------------------- scenes

/** Where words stand: over the picture's edge, in the sky, or beside the head of whoever speaks. */
export type Spot = 'bottom' | 'top' | 'left' | 'right' | 'sky' | 'speech'
export interface Line { from: number; to: number; who?: string; text: string; at?: Spot; /** Whose head the words belong to, by name in the scene's cast. */ of?: string }
export interface Scene {
  id: string; title: string; seconds: number; lines: Line[]; /** The colour of its light. */ light: string; needs: string[]
  build(s: Stage): Promise<void>
}

// ---------------------------------------------------------------- the two sides

/** William and Alice in the cage, holding still. */
export async function captives(s: Stage) {
  await s.actor('william', [{ t: 0, at: CAGE.left, face: 14 }], 1.12)
  await s.actor('alice', [{ t: 0, at: CAGE.right, face: -14 }], 1.12)
}
export const CHOICE = [...TRIAL, 'eleanor', 'margaret']

/** How the road out of Blackthorn is seen. */
export const LEAVING = { pos: [3.4, 1.7, 14.6] as Point, pos2: [3.1, 1.9, 14.2] as Point, look: [0.8, 1.9, 0] as Point, fov: 52 }
