import * as THREE from 'three'
import type { Point, Step } from './actor'
import { dissolve, flurry, halo, heavens, portal, shaft, Sparks, squares, writing } from './effects'
import { Stage, type Look } from './theatre'

const { smoothstep: smooth, clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2

// ---------------------------------------------------------------- light

export const MORNING: Look = { exposure: 1.05, env: 0.35, sky: ['#dfe4ff', '#b59a80', 1], sun: [[-34, 24, -30], 3.4, '#ffe0b8', 34] }
export const NIGHT: Look = { exposure: 1.1, env: 0.16, sky: ['#7a6ad0', '#2c2350', 0.85], sun: [[-26, 26, -30], 1.7, '#a88cff', 34] }
export const NURSERY: Look = { exposure: 1.15, env: 0.28, sky: ['#cdbff0', '#7a6068', 0.75], sun: [[-9, 6.5, -2], 3.2, '#9fb4ff', 7], background: '#1c1838' }
const SQUARE: Look = { exposure: 1, env: 0.35, sky: ['#e6ecff', '#b5a79a', 1.1], sun: [[24, 40, 26], 2.6, '#fff0d8', 46] }
const NORTH: Look = { exposure: 1, env: 0.35, sky: ['#cfdcff', '#8f93b0', 1.2], sun: [[-26, 30, 22], 2.4, '#fff0e0', 40] }
const TEMPLE: Look = { exposure: 1, env: 0.35, sky: ['#a9bdf5', '#3f4870', 1], sun: [[0.5, 20, 1], 2.2, '#ffe6bd', 14], background: '#0d0a2a' }
export const STARS: Look = { exposure: 1.05, env: 0.3, sky: ['#b9b0ff', '#4a3470', 0.8], sun: [[-7, 14, 9], 2.6, '#ffe2b4', 12], background: '#0d0a2a' }

// ---------------------------------------------------------------- places used more than once

/** The arch of the garden bridge, so that feet stay on it. */
const BRIDGE: [number, number][] = [[-13.4, 0.02], [-12.6, 0.3], [-12, 0.55], [-11, 0.85], [-10, 1.02], [-9.2, 1.07], [-8.4, 1.02], [-7, 0.74], [-6, 0.4], [-5.1, 0.03]]
/** Steps along the bridge from one bank to the other, starting at `t` at a steady speed. */
function over(t: number, speed: number, z: number, east: boolean, motion: string): Step[] {
  const way = east ? BRIDGE : [...BRIDGE].reverse()
  return way.map(([x, y]) => ({ t: t + Math.abs(x - way[0][0]) / speed, at: [x, y, z] as Point, do: motion }))
}

const POSTS: Point[] = [[-15, 1.75, -0.75], [-15, 1.75, 4.75], [-13.05, 1.75, 0.6], [-13.05, 1.75, 3.3], [-5.4, 1.75, 0.6], [-5.4, 1.75, 3.3], [-3.4, 1.75, -0.75], [-3.4, 1.75, 4.75]]

/** The northern road, from the empty cottages to the foot of the temple steps. */
const ROAD: Point[] = [[-3, 0.05, 20], [-1.5, 0.05, 15], [0.3, 0.05, 6.7], [3.6, 0.05, 0.2], [3.9, 0.07, -3], [3.9, 0.39, -6.3], [4.8, 0.86, -9], [5.8, 1.45, -11.7], [8, 1.94, -13.8], [10.6, 2.43, -16], [11.6, 2.92, -18.5], [12.3, 3.28, -21], [12.4, 3.43, -24.5]]
const FAR = ROAD.map((p, i) => ROAD.slice(1, i + 1).reduce((d, q, k) => d + Math.hypot(q[0] - ROAD[k][0], q[2] - ROAD[k][2]), 0))
/** Steps along the road for `n` metres, starting `from` metres along it at time `t`, a little to one side. */
function along(t: number, speed: number, from: number, n: number, side = 0): Step[] {
  const spot = (d: number): Point => {
    const i = Math.min(ROAD.length - 2, Math.max(0, FAR.findLastIndex((f) => f <= d))), k = (d - FAR[i]) / (FAR[i + 1] - FAR[i]), a = ROAD[i], b = ROAD[i + 1]
    return [lerp(a[0], b[0], k) + side, lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
  }
  const end = Math.min(from + n, FAR.at(-1)!), stops = [from, ...FAR.filter((f) => f > from && f < end), end]
  return stops.map((d, i) => ({ t: t + (d - from) / speed, at: spot(d), cut: i === 0 }))
}

/** The board under the stars, where the trial is held: the two kings, the glass cage and the Crown. */
export async function trial(s: Stage) {
  const sky = heavens(), board = squares(1.4)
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

// ---------------------------------------------------------------- the eight scenes everyone sees

export interface Line { from: number; to: number; who?: string; text: string }
export interface Scene { id: string; title: string; note: string; seconds: number; lines: Line[]; /** Colour of its light on the trail. */ light: string; needs: string[]; build(s: Stage): Promise<void> }

const morning: Scene = {
  id: 'morning', title: 'Whitehaven', note: 'A kingdom at peace.', seconds: 16, light: '#ffd48a',
  lines: [{ from: 1.2, to: 5.4, text: 'There was a kingdom where no child had known hunger.' }],
  needs: ['palace-garden', 'william', 'alice', 'edward', 'roland', 'horse-white', 'citizen'],
  async build(s) {
    s.stageLook(MORNING)
    await s.place('palace-garden')
    await s.actor('william', [...over(4.6, 1.75, 1.75, false, 'run'), { t: 9.6, at: [-14, 0.02, 4.5], do: 'run' }, { t: 12, at: [-14, 0.02, 8.5] }])
    await s.actor('alice', [...over(5.3, 1.75, 2.4, false, 'run'), { t: 10.3, at: [-14, 0.02, 4.5], do: 'run' }, { t: 12.6, at: [-14, 0.02, 8.5] }])
    await s.actor('edward', [{ t: 0, at: [3.7, 0.03, 0.9], face: -52 }, { t: 10.6, at: [3.7, 0.03, 0.9], do: 'talk', face: -50 }])
    await s.actor('citizen', [{ t: 0, at: [2.1, 0.03, 1.5], face: 108 }, { t: 11.2, at: [2.1, 0.03, 1.5], do: 'bow' }, { t: 13.6, at: [2.1, 0.03, 1.5] }])
    await s.actor('citizen', [{ t: 0, at: [2.3, 0.03, 0.1], face: 60 }, { t: 12.2, at: [2.3, 0.03, 0.1], do: 'bow' }, { t: 14.6, at: [2.3, 0.03, 0.1] }])
    await s.rider('roland', 'horse-white', [{ t: 0, at: [9.5, 0.03, -4.4] }, { t: 10, at: [9.5, 0.03, -4.4], rate: 1 }, { t: 16.5, at: [-1, 0.03, -4.4] }])
    s.shots = [
      { t: 0, pos: [-20, 5.2, 15.5], pos2: [-17.4, 2.7, 12.6], look: [1, 4.2, -9], look2: [1.6, 1.8, -7], fov: 56, ease: true },
      { t: 5.4, pos: [-15.4, 2, 0.4], pos2: [-16, 1.75, 0.9], look: [-8.6, 1.5, 2.2], look2: [-12, 0.9, 2.5], fov: 46 },
      { t: 10, pos: [0.4, 1.75, 5.2], pos2: [-0.2, 1.65, 4.9], look: [3, 1.35, -0.4], fov: 46 },
    ]
  },
}

const family: Scene = {
  id: 'family', title: 'The royal family', note: 'The promise of home.', seconds: 17, light: '#ffb7c8',
  lines: [
    { from: 9.4, to: 12.2, who: 'William', text: 'Will you teach me to be a king?' },
    { from: 12.8, to: 16, who: 'Edward', text: 'First learn to be kind.' },
  ],
  needs: ['palace-garden', 'william', 'alice', 'edward', 'eleanor'],
  async build(s) {
    s.stageLook({ ...MORNING, sun: [[-22, 30, 14], 3.2, '#fff0d2', 30] })
    await s.place('palace-garden')
    const alice: Point = [6.2, 0.03, 1.1]
    await s.actor('alice', [{ t: 0, at: alice, face: -38 }, { t: 2, at: alice, do: 'talk', face: -60, rate: 0.6 }, { t: 5, at: alice, face: -10, do: 'talk', rate: 0.6 }, { t: 7.6, at: alice, face: 10 }])
    await s.actor('eleanor', [{ t: 0, at: [7.35, 0.03, 0.75], face: -62 }, { t: 1, at: [7.35, 0.03, 0.75], do: 'talk', rate: 0.7 }, { t: 7.4, at: [7.35, 0.03, 0.75], face: -30 }])
    await s.actor('william', [{ t: 0, at: [2.2, 0.03, 4.2], face: 30, do: 'shield' }, { t: 7.2, at: [2.2, 0.03, 4.2], do: 'run', face: 40 }, { t: 8.1, at: [3, 0.03, 5], do: 'reach', face: 45 }, { t: 9.3, at: [3, 0.03, 5], do: 'talk', face: 48 }, { t: 12.4, at: [3, 0.03, 5], face: 48 }])
    await s.actor('edward', [{ t: 0, at: [3.95, 0.03, 5.9], face: -134 }, { t: 7.9, at: [3.95, 0.03, 5.9], do: 'defeat', rate: 1.3 }])
    const father = s.actors[3].bone('head')!, chin = s.actors[3].bone('neck')!
    s.on((t) => { const up = smooth(t, 8.6, 9.8); father.rotateX(-0.3 * up); chin.rotateX(-0.18 * up) }) // he looks up at the boy
    const sparks = new Sparks(8, '#ffab1f', 0.13, true), dust = new Sparks(40, '#ffb83d', 0.035, true)
    s.scene.add(sparks.object, dust.object)
    s.on((t) => {
      for (let i = 0; i < 8; i++) {
        const born = smooth(t, 0.6 + i * 0.28, 1.6 + i * 0.28), at = (u: number): Point => {
          const a = (i / 8) * TAU + u * 1.5, r = 0.62 + 0.08 * Math.sin(u * 2 + i)
          return [lerp(7.1, alice[0] + Math.cos(a) * r, born), lerp(1.35, 1.05 + 0.32 * Math.sin(u * 1.7 + i * 2.1), born), lerp(1, alice[2] + Math.sin(a) * r, born)]
        }
        sparks.set(i, ...at(t), born)
        for (let k = 0; k < 5; k++) dust.set(i * 5 + k, ...at(t - 0.07 * (k + 1)), born * (0.8 - k * 0.15))
      }
      sparks.flush(); dust.flush()
    })
    s.shots = [
      { t: 0, pos: [3.6, 1.3, 4.1], pos2: [4.3, 1.2, 3.7], look: [6.7, 1.12, 0.9], fov: 42 },
      { t: 7, pos: [1.1, 1.45, 8.3], pos2: [1.5, 1.35, 8], look: [3.5, 0.95, 5.3], fov: 40 },
      { t: 12.6, pos: [2, 1.62, 7.5], pos2: [2.1, 1.6, 7.3], look: [3.6, 1.12, 5.6], fov: 34 },
    ]
  },
}

const invasion: Scene = {
  id: 'invasion', title: 'The invasion', note: 'They did not come for treasure.', seconds: 21, light: '#a67bff', lines: [],
  needs: ['palace-garden', 'rider', 'horse-black'],
  async build(s) {
    s.stageLook(NIGHT)
    const garden = await s.place('palace-garden'), sky = s.material(garden, 'sky') as unknown as THREE.MeshBasicMaterial, glass = s.material(garden, 'glass')
    glass.emissive.set('#ffb55a')
    const calm = new THREE.Color('#33406f'), violet = new THREE.Color('#43307a'), moon = halo('#fff', 46), disc = new THREE.Mesh(new THREE.CircleGeometry(6.4, 48), new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false, fog: false }))
    moon.position.set(6.3, 64.4, -134); disc.position.set(6, 62, -127); disc.lookAt(-15, 2, 14); s.scene.add(moon, disc)
    const pale = new THREE.Color('#eef1ff'), sick = new THREE.Color('#b06bff'), night = new THREE.Color('#8ea2e8'), tint = new THREE.Color()
    const lights = POSTS.map((p, i) => { const h = halo('#ffb65c', 1.1); h.position.set(...p); s.scene.add(h); return { h, l: i % 2 ? null : s.lamp('#ffa24a', 2.6, [p[0], p[1] + 0.5, p[2]], 6), out: i < 4 ? 8.4 + i * 0.18 : 12.4 + (i - 4) * 0.2 } })
    s.on((t) => {
      const k = smooth(t, 1.6, 4.6)
      sky.color.copy(calm).lerp(violet, k)
      tint.copy(pale).lerp(sick, k); disc.material.color.copy(tint); moon.material.color.copy(tint)
      s.sun.color.copy(night).lerp(tint, k * 0.6); glass.emissiveIntensity = 0.9 * (1 - smooth(t, 16.5, 19.5))
      for (const { h, l, out } of lights) { const p = (1 - smooth(t, out, out + 0.5)) * (0.88 + 0.12 * Math.sin(t * 9 + out * 40)); h.material.opacity = p; if (l) l.intensity = 2.6 * p }
    })
    // Four riders, one file: along the far path, over the bridge, across the plaza, and up to the palace.
    for (let i = 0; i < 4; i++) {
      const late = i * 0.62, side = i % 2 ? 0.42 : -0.42, z = 2.05 + side
      await s.rider('rider', 'horse-black', [
        { t: 0, at: [-14.2, 0.02, 26 + i * 3], do: 'gallop' }, { t: 5.4 + late * 0.8, at: [-14.2 + side, 0.02, 6], do: 'gallop' },
        { t: 7.2, at: [-15.4 - i * 2.6, 0.02, z], cut: true, do: 'gallop' }, ...over(7.2 + 0.34 + i * 0.42, 6.2, z, true, 'gallop'), { t: 11.7, at: [5 - i * 2.6, 0.03, z], do: 'gallop' },
        { t: 11.9, at: [-3.5 - i * 2.4, 0.03, 1 + side * 2], cut: true, do: 'gallop' }, { t: 16, at: [21 - i * 2.4, 0.03, 1 + side * 2], do: 'gallop' },
      ])
    }
    s.shots = [
      { t: 0, pos: [-18.6, 3, 14.6], pos2: [-17.6, 2.7, 13.4], look: [0, 15, -14], look2: [-1, 7.5, -10], fov: 58, ease: true },
      { t: 7.2, pos: [-3.6, 1.7, 4.4], pos2: [-3.2, 1.6, 4.9], look: [-11.4, 1.9, 2], look2: [-7.5, 1.7, 2], fov: 50 },
      { t: 11.9, pos: [3.6, 1, 8.2], pos2: [5.2, 1.05, 8.2], look: [-1, 1.5, 0], look2: [13, 1.7, 0], fov: 48 },
      { t: 15.6, pos: [-9, 1.9, 9.6], pos2: [-9.4, 2.6, 10.4], look: [6, 4.2, -9], fov: 56 },
    ]
  },
}

const lost: Scene = {
  id: 'lost', title: 'The lost heirs', note: 'Two children. No ransom.', seconds: 24, light: '#c88bff',
  lines: [{ from: 14.6, to: 17.6, who: 'Edward', text: 'E… is it meant for me?' }, { from: 19.8, to: 23, who: 'Edward', text: 'I will bring them home.' }],
  needs: ['royal-nursery', 'william', 'alice', 'rider', 'eleanor', 'edward', 'carved-horse'],
  async build(s) {
    s.stageLook(NURSERY)
    await s.place('royal-nursery')
    const lamps = [s.lamp('#ffb870', 5, [0.24, 1.35, -3.2], 7), s.lamp('#ffb870', 5, [3.5, 2.1, -1.35], 7), s.lamp('#ffdcc0', 6, [0, 3.6, 1.5], 9)], full = lamps.map((l) => l.intensity)
    const gate = portal(1.05), burn = s.lamp('#b56bff', 0, [2.1, 1.4, 0], 9)
    gate.object.position.set(2.75, 1.32, -0.1); gate.object.rotation.y = -Math.PI / 2 + 0.25; s.scene.add(gate.object)
    const will = await s.actor('william', [{ t: 0, at: [0.2, 0, -0.4], face: 20 }, { t: 1.7, at: [0.2, 0, -0.4], do: 'shield', face: 84 }])
    const alice = await s.actor('alice', [{ t: 0, at: [-0.75, 0, -0.7], face: 50 }, { t: 1.9, at: [-0.75, 0, -0.7], do: 'cower', face: 76 }])
    const rider = await s.actor('rider', [{ t: 0, at: [2.75, 0, -0.1], face: -90 }, { t: 4.4, at: [2.75, 0, -0.1], face: -92 }, { t: 7.6, at: [1.35, 0, -0.25], face: -92, do: 'command' }])
    const eleanor = await s.actor('eleanor', [{ t: 0, at: [-1.6, 0, 2.7] }, { t: 8.7, at: [-1.6, 0, 2.7] }, { t: 11.2, at: [-0.75, 0, 0.55], face: 130, do: 'bow', rate: 0.8 }, { t: 14.2, at: [-0.75, 0, 0.55], face: 60 }, { t: 18.6, at: [-0.75, 0, 0.55], face: 80 }])
    const edward = await s.actor('edward', [{ t: 0, at: [1.4, 0, 3.6] }, { t: 11.4, at: [1.4, 0, 3.6] }, { t: 13.7, at: [0.62, 0, 0.75], face: -80, do: 'idle' }, { t: 14.4, at: [0.62, 0, 0.75], do: 'talk', rate: 0.6 }, { t: 18, at: [0.62, 0, 0.75], do: 'talk', rate: 0.7, face: -92 }])
    const horse = await s.place('carved-horse', [0.15, 0, 0.15])
    horse.rotation.y = -0.5
    const curl = new THREE.CatmullRomCurve3([[-0.16, 0.05], [-0.08, 0.1], [-0.01, 0.04], [0.06, 0.09], [0.13, 0.02], [0.2, 0.05]].map(([x, z], i) => new THREE.Vector3(x - 0.18, 0.008 + 0.012 * (i % 2), z + 0.2)))
    const ribbon = new THREE.Mesh(new THREE.TubeGeometry(curl, 50, 0.014, 5), new THREE.MeshStandardMaterial({ color: '#f08aa6', roughness: 0.55 }))
    ribbon.castShadow = true; s.scene.add(ribbon)
    const hand = edward.bone('handL')!, held = new THREE.Vector3()
    s.on((t) => {
      gate.time.value = t
      gate.open.value = smooth(t, 1, 2.6) * (1 - smooth(t, 8, 8.7))
      burn.intensity = 26 * gate.open.value * (1 + 0.2 * Math.sin(t * 13)) + 90 * Math.exp(-((t - 7.95) ** 2) * 14)
      const dim = 1 - 0.7 * smooth(t, 0.8, 2) * (1 - 0.6 * smooth(t, 8.6, 11))
      lamps.forEach((l, i) => { l.intensity = full[i] * dim })
      will.group.visible = alice.group.visible = t < 7.95; rider.group.visible = t > 4.2 && t < 7.95
      eleanor.group.visible = t > 8.6; edward.group.visible = t > 11.2
      horse.visible = ribbon.visible = t > 7.95
      if (t > 14.1) { hand.getWorldPosition(held); horse.position.set(held.x - 0.03, held.y + 0.045, held.z + 0.02); horse.rotation.y = 0.3 } else { horse.position.set(0.15, 0, 0.15); horse.rotation.y = -0.5 }
      if (t > 13) ribbon.visible = false
    })
    s.shots = [
      { t: 0, pos: [-2.9, 1.5, 3], pos2: [-2.4, 1.35, 2.5], look: [0.7, 1.05, -0.7], fov: 50 },
      { t: 5, pos: [-2.3, 1.15, 0.75], pos2: [-2.1, 1.1, 0.6], look: [1.5, 1.12, -0.6], fov: 46 },
      { t: 8.7, pos: [1.9, 1.5, 3.1], pos2: [1.4, 1.35, 2.8], look: [-0.6, 0.95, 0.2], fov: 46 },
      { t: 11.9, pos: [0.32, 0.3, 0.62], pos2: [0.28, 0.25, 0.54], look: [0.12, 0.04, 0.17], fov: 30 },
      { t: 14.1, pos: [-0.85, 1.5, 2.1], pos2: [-0.72, 1.48, 1.95], look: [0.42, 1.34, 0.85], fov: 36 },
      { t: 18.3, pos: [-0.05, 1.45, 3.3], pos2: [-0.05, 1.5, 4], look: [-0.05, 1.15, 0.6], fov: 44 },
    ]
  },
}

const voice: Scene = {
  id: 'voice', title: 'The Astral Crown', note: 'The last hope.', seconds: 20, light: '#fff0b8',
  lines: [
    { from: 7.4, to: 11, who: 'Heavenly voice', text: 'Beneath the north lies the Astral Crown.' },
    { from: 11.4, to: 15, who: 'Heavenly voice', text: 'If White wins, the universe is restored.' },
    { from: 15.4, to: 19, who: 'Heavenly voice', text: 'If Black wins, demons will rule it.' },
  ],
  needs: ['cathedral-square', 'edward', 'eleanor', 'citizen', 'bishop'],
  async build(s) {
    s.stageLook({ ...SQUARE, exposure: 0.92, sun: [[14, 40, -26], 1.6, '#ffe9c4', 40] })
    const square = await s.place('cathedral-square'), sky = s.material(square, 'sky') as unknown as THREE.MeshBasicMaterial
    square.getObjectByName('sky')!.rotation.y = 1.4
    const kneel = (x: number, z: number, t: number): Step[] => [{ t: 0, at: [x, 0, z], face: 180 }, { t, at: [x, 0, z], do: 'defeat', face: 180, rate: 0.8 }]
    await s.actor('edward', kneel(-0.75, -8.6, 0.9)); await s.actor('eleanor', kneel(0.75, -8.6, 0.6))
    const people: Point[] = [[-3.4, 0, -4.6], [-1.9, 0, -5.4], [2.1, 0, -5.2], [3.7, 0, -4.4], [-2.7, 0, -2], [0.2, 0, -3.1], [2.9, 0, -1.6]]
    for (const [i, [x, , z]] of people.entries()) await s.actor('citizen', kneel(x, z, 1.3 + ((i * 5) % 7) * 0.28))
    await s.actor('bishop', kneel(-2.7, -11, 1.1)); await s.actor('bishop', kneel(2.7, -11, 1.5))
    const beam = shaft(9, 5.5, 60, '#ffe3a6'), sun = halo('#ffe9b8', 62), core = halo('#fff', 24), motes = flurry(160, [16, 9, 16], [0, 4.5, -7], '#ffe9b8', 0.035, [0, -0.25, 0])
    beam.object.position.set(0, 0, -9); sun.position.set(0, 56, -52); core.position.set(0, 56, -51)
    s.scene.add(beam.object, sun, core, motes.object)
    const lamp = s.lamp('#ffe0a0', 0, [0, 9, -9], 26), dull = new THREE.Color('#8f93a6'), lit = new THREE.Color('#fff2d8')
    s.on((t) => {
      const k = smooth(t, 4.6, 8), end = smooth(t, 18.6, 20), p = k * (1 - end * 0.6)
      beam.time.value = motes.time.value = t; beam.power.value = p * 0.32; motes.power.value = p
      sun.material.opacity = p * 0.9; core.material.opacity = p; lamp.intensity = 260 * p
      sky.color.copy(dull).lerp(lit, p * 0.8)
    })
    s.shots = [
      { t: 0, pos: [0, 2.3, 6.4], pos2: [0, 2.6, 4.2], look: [0, 6, -20], look2: [0, 9.5, -22], fov: 62, ease: true },
      { t: 7, pos: [0.5, 1.15, -13.4], pos2: [0.1, 1.05, -12.9], look: [0, 1.25, -6], fov: 48 },
      { t: 11.2, pos: [0, 1.5, -3], pos2: [0, 1.4, -3.6], look: [0, 15, -24], look2: [0, 21, -26], fov: 66 },
    ]
  },
}

const road: Scene = {
  id: 'road', title: 'The northern road', note: 'A relic beneath the snow.', seconds: 21, light: '#a9d2ff',
  lines: [{ from: 9.2, to: 12.4, who: 'Roland', text: 'For William and Alice.' }],
  needs: ['northern-road', 'roland', 'anne', 'horse-white'],
  async build(s) {
    s.stageLook({ ...NORTH, background: '#7f8ba8' })
    const north = await s.place('northern-road')
    north.getObjectByName('sky')!.rotation.y = 1.2
    await s.rider('roland', 'horse-white', [...along(0, 1.35, 4.6, 9), ...along(7.2, 1.35, 17, 9.4, 0.35), ...along(14.1, 1.35, 37, 12, 0.3)])
    await s.rider('anne', 'horse-white', [...along(0, 1.35, 2, 9, -0.6), ...along(7.2, 1.35, 14.6, 9.4, -0.5), ...along(14.1, 1.35, 34.4, 12, -0.6)])
    const snow = flurry(520, [26, 12, 26], [0, 4, 8], '#ffffff', 0.05, [1.3, -1.1, 0.6]); s.scene.add(snow.object)
    const mid: Point[] = [[0, 4, 14], [4, 4, 0], [11, 6, -18]]
    s.on((t) => { snow.time.value = t + 40; (snow.object.material as THREE.ShaderMaterial).uniforms.mid.value.set(...mid[t < 7.2 ? 0 : t < 14.1 ? 1 : 2]) })
    s.shots = [
      { t: 0, pos: [1.3, 1.9, 20.4], pos2: [0.6, 2.3, 18.4], look: [0.4, 2.4, -2], look2: [2, 3, -10], fov: 56, ease: true },
      { t: 7.2, pos: [4.9, 2, -6.4], pos2: [5.2, 2.05, -8], look: [1.9, 1.75, 4], look2: [3.7, 1.75, -3], fov: 42 },
      { t: 14.1, pos: [8.6, 4.3, -10.2], pos2: [9.2, 4.9, -11.8], look: [12.4, 6.4, -32], look2: [12.5, 8.6, -33], fov: 54, ease: true },
    ]
  },
}

const crown: Scene = {
  id: 'crown', title: 'The Astral Crown', note: 'Sixty-four squares. One trial.', seconds: 18, light: '#ffcf6b', lines: [],
  needs: ['ice-temple', 'astral-crown', 'roland'],
  async build(s) {
    s.stageLook(TEMPLE)
    const temple = await s.place('ice-temple'), gone = dissolve(temple), relic = await s.place('astral-crown', [0, 2.5, 0]), sky = heavens(), board = squares(1.4)
    sky.group.visible = false; board.group.position.y = -0.1; board.build(0)
    s.scene.add(sky.group, board.group)
    await s.actor('roland', [{ t: 0, at: [0.1, 0.02, 7.6] }, { t: 4.6, at: [0, 0.02, 3.3], face: 180 }, { t: 5, at: [0, 0.02, 3.3], do: 'command', face: 180, rate: 0.8 }, { t: 7.5, at: [0, 0.02, 3.3], face: 180 }])
    const gems = new Sparks(64, '#8fb4ff', 0.03), lamp = s.lamp('#ffcf90', 20, [0, 2.7, 0], 14), burst = halo('#ffd98a', 6), jewels = ['sapphire', 'crystal', 'prism'].map((n) => s.material(relic, n))
    burst.position.set(0, 2.6, 0); s.scene.add(gems.object, burst)
    jewels[0].emissive.set('#2f6dff'); jewels[1].emissive.set('#cfe0ff'); jewels[2].emissive.set('#ffffff')
    s.on((t) => {
      const lit = smooth(t, 6.1, 9.4), turn = t * 0.12 + 1.2 * smooth(t, 6, 18), open = clamp((t - 10.6) / 5.4, 0, 1)
      relic.rotation.y = turn; relic.position.y = 2.5 + 0.05 * Math.sin(t) + 0.7 * smooth(t, 10, 16)
      for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU + turn, on = smooth(lit * 1.15, i / 64, i / 64 + 0.08); gems.set(i, Math.sin(a) * 1.03, relic.position.y + 0.2, Math.cos(a) * 1.03, on * (0.5 + 0.2 * Math.sin(t * 5 + i))) }
      gems.flush()
      for (const j of jewels) j.emissiveIntensity = lit * 1.2
      lamp.intensity = 20 + 60 * lit; lamp.position.y = relic.position.y + 0.2; burst.position.y = relic.position.y + 0.1
      burst.material.opacity = 0.25 * lit + 0.75 * Math.exp(-((t - 6) ** 2) * 5)
      gone.value = open; temple.visible = open < 1; sky.group.visible = open > 0; sky.time.value = t
      board.build(clamp((t - 11.4) / 5, 0, 1))
    })
    s.shots = [
      { t: 0, pos: [0.9, 1.5, 10.6], pos2: [0.6, 1.7, 8.2], look: [0, 2.3, 0], fov: 54 },
      { t: 5, pos: [1.9, 1.9, 4.9], pos2: [1.5, 2.2, 4], look: [0, 2.3, 0.6], fov: 46 },
      { t: 7.4, pos: [-0.9, 3.05, 3.1], pos2: [0.9, 3, 3], look: [0, 2.65, 0], fov: 42 },
      { t: 10.2, pos: [0, 2.9, 8.4], pos2: [0, 7.6, 14.2], look: [0, 2.4, 0], look2: [0, 1.4, 0], fov: 50, ease: true },
    ]
  },
}

export const TERMS = ['If White wins, the universe is restored.', 'If Black wins, demons will rule it.', 'The board alone decides.']

const terms: Scene = {
  id: 'terms', title: 'The trial', note: 'The board decides their fate.', seconds: 23, light: '#ffe2a0',
  lines: [
    { from: 1.4, to: 5.2, who: 'William', text: 'Stay behind me. Father is coming.' },
    { from: 7.6, to: 12.2, who: 'Richard', text: 'Win, and take them home. Lose, and they remain.' },
  ],
  needs: TRIAL,
  async build(s) {
    s.stageLook(STARS)
    await trial(s)
    await s.actor('william', [{ t: 0, at: CAGE.left, face: 12, do: 'talk' }, { t: 5.4, at: CAGE.left, face: -16 }], 1.12)
    await s.actor('alice', [{ t: 0, at: CAGE.right, face: -14 }], 1.12)
    await s.actor('edward', [{ t: 0, at: [-2.6, 0, 0.4], face: 90 }])
    await s.actor('richard', [{ t: 0, at: [2.6, 0, 0.4], face: -90 }, { t: 7.2, at: [2.6, 0, 0.4], face: -90, do: 'talk' }, { t: 12.4, at: [2.6, 0, 0.4], face: -90 }])
    const words = writing(TERMS, 12.5); words.object.position.set(0, 7.6, -4.3); s.scene.add(words.object)
    s.on((t) => { words.drawn.value = clamp((t - 13.6) / 5.5, 0, 1); words.object.visible = t > 13.4 })
    s.shots = [
      { t: 0, pos: [-0.5, 1.75, 0.2], pos2: [-0.35, 1.65, -0.3], look: [0, 1.35, -4], fov: 46 },
      { t: 5.6, pos: [0, 1.9, 6.6], pos2: [0, 1.85, 6], look: [0, 1.5, -0.6], fov: 48 },
      { t: 7.4, pos: [-0.4, 1.7, 1.9], pos2: [-0.1, 1.68, 1.75], look: [2.5, 1.45, 0.3], fov: 38 },
      { t: 12.6, pos: [0, 2.2, 7.6], pos2: [0, 3.2, 9], look: [0, 3.6, -3], look2: [0, 4.5, -3.6], fov: 54, ease: true },
    ]
  },
}

export const SHARED: Scene[] = [morning, family, invasion, lost, voice, road, crown, terms]

// ---------------------------------------------------------------- the two sides

/** William and Alice in the cage, holding still. */
export async function captives(s: Stage) {
  await s.actor('william', [{ t: 0, at: CAGE.left, face: 14 }], 1.12)
  await s.actor('alice', [{ t: 0, at: CAGE.right, face: -14 }], 1.12)
}
export const CHOICE = [...TRIAL, 'eleanor', 'margaret']
/** The two courts across the board from each other, while the player chooses. `lean` is -1 towards White and 1 towards Black. */
export async function buildChoice(s: Stage) {
  s.stageLook(STARS)
  await trial(s); await captives(s)
  await s.actor('edward', [{ t: 0, at: [-2.7, 0, 0.9], face: 32 }]); await s.actor('eleanor', [{ t: 0, at: [-4, 0, 0.1], face: 38 }])
  await s.actor('richard', [{ t: 0, at: [2.7, 0, 0.9], face: -32 }]); await s.actor('margaret', [{ t: 0, at: [4, 0, 0.1], face: -38 }])
  const gold = s.lamp('#ffcf7a', 0, [-3, 2.8, 3], 8), violet = s.lamp('#9a6bff', 0, [3, 2.8, 3], 8), lean = { goal: 0, now: 0 }
  let before = 0
  s.fly = (camera, t, aspect) => {
    lean.now += (lean.goal - lean.now) * (1 - Math.exp(-Math.min(0.1, Math.max(0, t - before)) * 4)); before = t
    const x = lean.now, tall = Math.max(1, 1.45 / aspect)
    gold.intensity = 26 * Math.max(0, -x); violet.intensity = 34 * Math.max(0, x)
    camera.position.set(x * 1.5, 2.1 + Math.sin(t * 0.3) * 0.05, (8.4 - Math.abs(x) * 1.7) * tall)
    camera.lookAt(x * 1.9, lerp(1.75, 0.7, clamp(tall - 1, 0, 1)), -0.6); camera.fov = 44
  }
  return lean
}

const white: Scene = {
  id: 'white', title: 'White', note: 'Win the trial. Bring them home.', seconds: 15, light: '#fff3d6',
  lines: [
    { from: 1, to: 5.4, who: 'Edward', text: 'No matter what they demand, we must bring them home.' },
    { from: 6.4, to: 10.4, who: 'Eleanor', text: 'Then remember who we are fighting for.' },
  ],
  needs: CHOICE,
  async build(s) {
    s.stageLook(STARS)
    await trial(s); await captives(s)
    await s.actor('edward', [{ t: 0, at: [-3.1, 0, 0.5], face: 50, do: 'talk' }, { t: 5.8, at: [-3.1, 0, 0.5], face: 20 }, { t: 10.6, at: [-3.1, 0, 0.5], face: 90 }, { t: 11.2, at: [-3.1, 0, 0.5] }, { t: 15.5, at: [-1.6, 0, 0.5] }])
    await s.actor('eleanor', [{ t: 0, at: [-3.9, 0, 1.6], face: 120 }, { t: 6.2, at: [-3.9, 0, 1.6], face: 96, do: 'talk' }, { t: 10.6, at: [-3.9, 0, 1.6], face: 100 }])
    await s.actor('richard', [{ t: 0, at: [3.2, 0, 0.5], face: -90 }])
    s.shots = [
      { t: 0, pos: [-1.1, 1.7, 2.9], pos2: [-1.3, 1.68, 2.7], look: [-3.25, 1.45, 0.8], fov: 38 },
      { t: 6, pos: [-2, 1.6, 1.9], pos2: [-2.15, 1.6, 1.85], look: [-3.8, 1.5, 1.6], fov: 38 },
      { t: 10.6, pos: [-6.2, 2.1, -0.9], pos2: [-5.4, 2, -0.9], look: [2.6, 1.4, -1], fov: 50 },
    ]
  },
}
const black: Scene = {
  id: 'black', title: 'Black', note: 'Win the trial. Fulfil your king’s demand.', seconds: 15, light: '#8a63e0',
  lines: [
    { from: 1, to: 5.6, who: 'Richard', text: 'They heard nothing when we begged. Tonight they will hear us.' },
    { from: 6.4, to: 10.4, who: 'Margaret', text: 'The children are not the ones who wronged us.' },
  ],
  needs: CHOICE,
  async build(s) {
    s.stageLook({ ...STARS, sky: ['#a996ff', '#3f2a66', 0.75], sun: [[7, 14, 9], 2.3, '#e6d4ff', 12] })
    await trial(s); await captives(s)
    s.lamp('#ffd9a8', 9, [1.2, 2.6, 3.4], 7)
    await s.actor('richard', [{ t: 0, at: [3.1, 0, 0.5], face: -50, do: 'talk' }, { t: 5.8, at: [3.1, 0, 0.5], face: -20 }, { t: 10.6, at: [3.1, 0, 0.5], face: -90 }, { t: 11.2, at: [3.1, 0, 0.5] }, { t: 15.5, at: [1.6, 0, 0.5] }])
    await s.actor('margaret', [{ t: 0, at: [3.9, 0, 1.6], face: -120 }, { t: 6.2, at: [3.9, 0, 1.6], face: -96, do: 'talk' }, { t: 10.6, at: [3.9, 0, 1.6], face: -150 }])
    await s.actor('edward', [{ t: 0, at: [-3.2, 0, 0.5], face: 90 }])
    s.shots = [
      { t: 0, pos: [1.1, 1.7, 2.9], pos2: [1.3, 1.68, 2.7], look: [3.25, 1.45, 0.8], fov: 38 },
      { t: 6, pos: [2, 1.6, 1.9], pos2: [2.15, 1.6, 1.85], look: [3.8, 1.5, 1.6], fov: 38 },
      { t: 10.6, pos: [6.2, 2.1, -0.9], pos2: [5.4, 2, -0.9], look: [-2.6, 1.4, -1], fov: 50 },
    ]
  },
}
export const INTRO: Record<'w' | 'b', Scene> = { w: white, b: black }

// ---------------------------------------------------------------- the memories that come back during the match

/** The grain wagons of Whitehaven, leaving Blackthorn in the snow. Both sides remember this. */
async function wagons(s: Stage) {
  const village = await s.place('blackthorn-after'), all = [village], snow = flurry(360, [18, 9, 22], [1, 4, 6], '#ffffff', 0.05, [0.8, -1.3, 0.4])
  s.scene.add(snow.object); s.on((t) => { snow.time.value = t + 30 })
  for (let i = 0; i < 2; i++) {
    const z = 9.5 - i * 5.2, at: Point = [1.2, 0.02, z], horse = await s.actor('horse-white', [{ t: 0, at: [at[0], at[1], at[2]] }, { t: 12, at: [0.4, 0.02, z - 14] }])
    const cart = await s.place('grain-cart'); cart.rotation.y = Math.PI
    s.on(() => { const g = horse.group.position; cart.position.set(g.x, 0.02, g.z + 2.7) })
    all.push(cart); all.push(horse.group)
  }
  return [...all, snow.object]
}
export const COLD: Look = { exposure: 1, env: 0.3, sky: ['#c3d4ff', '#8493bb', 1.15], sun: [[-30, 30, 16], 1.7, '#d9e4ff', 40] }
export const LEAVING = { pos: [3.4, 1.7, 14.6] as Point, pos2: [3.1, 1.9, 14.2] as Point, look: [0.8, 1.9, 0] as Point, fov: 52 }

export const orderWhite: Scene = {
  id: 'order-w', title: 'The order', note: 'Edward signed the grain order. An officer hid Richard’s plea.', seconds: 5, light: '#ffe2ad', lines: [],
  needs: ['hall-of-records', 'blackthorn-after', 'grain-cart', 'horse-white', 'edward'],
  async build(s) {
    const HALL: Look = { exposure: 1.02, env: 0.3, sky: ['#f3ecff', '#b59f92', 0.95], sun: [[-14, 9, 3], 2.4, '#fff0d4', 10] }
    s.stageLook(HALL)
    const hall = await s.place('hall-of-records'), later = await wagons(s), seal = s.lamp('#ffb14a', 0, [0.4, 1.05, 0.6], 1.2)
    const king = await s.actor('edward', [{ t: 0, at: [0.2, 0, -1.05], face: 0 }])
    s.swap(2.9, [hall, king.group, seal], later, (second) => s.stageLook(second ? COLD : HALL))
    s.on((t) => { seal.intensity = t < 2.9 ? 0.5 * smooth(t, 0.9, 1.6) : 0 })
    s.shots = [{ t: 0, pos: [0.25, 1.62, 1.75], pos2: [0.24, 1.3, 1.05], look: [0.18, 0.95, 0.1], look2: [0.2, 0.8, 0.4], fov: 52, ease: true }, { t: 2.9, ...LEAVING }]
  },
}
export const orderBlack: Scene = {
  id: 'order-b', title: 'The order', note: 'Edward signed the grain order. An officer hid Richard’s plea.', seconds: 5, light: '#ffb36b', lines: [],
  needs: ['family-hearth-warm', 'blackthorn-after', 'grain-cart', 'horse-white', 'edmund', 'rose', 'carved-horse'],
  async build(s) {
    const HEARTH: Look = { exposure: 1.35, env: 0.14, sky: ['#cdb6a4', '#6a564c', 1.15], sun: [[9, 5.5, 1], 1.6, '#fff0d8', 8], background: '#1b1118' }
    s.stageLook(HEARTH)
    const home = await s.place('family-hearth-warm'), later = await wagons(s)
    const edmund = await s.actor('edmund', [{ t: 0, at: [-1.5, 0, 0.5], face: 35, do: 'talk', from: 1.4, rate: 0.12 }]), rose = await s.actor('rose', [{ t: 0, at: [-0.6, 0, 0.1], face: 10, do: 'talk', rate: 0.7 }])
    const horse = await s.place('carved-horse'), hand = edmund.bone('handL')!, held = new THREE.Vector3()
    const fire = [s.lamp('#ff9a48', 26, [-3.7, 0.95, 0], 9), s.lamp('#ffc070', 3, [0.87, 1.2, 0.03], 4), s.lamp('#ffc070', 3, [-0.75, 2.2, -3.2], 4)]
    s.on((t) => { hand.getWorldPosition(held); horse.position.set(held.x + 0.05, held.y + 0.045, held.z + 0.08); horse.rotation.y = 0.15; fire[0].intensity = t < 2.9 ? 26 * (0.9 + 0.1 * Math.sin(t * 11) * Math.sin(t * 7)) : 0 })
    s.swap(2.9, [home, edmund.group, rose.group, horse, ...fire], later, (second) => s.stageLook(second ? { ...COLD, background: '#8a97b5' } : HEARTH))
    s.shots = [{ t: 0, pos: [-0.75, 1.15, 2.2], pos2: [-0.85, 1.08, 1.75], look: [-1.12, 0.9, 0.35], fov: 44 }, { t: 2.9, ...LEAVING }]
  },
}

// ---------------------------------------------------------------- the end

export const winter: Scene = {
  id: 'black-wins', title: 'The long winter', note: 'Black has won the board.', seconds: 46, light: '#5a37a8',
  lines: [{ from: 13.6, to: 17.2, who: 'Edward', text: 'My name was on the order.' }, { from: 38.6, to: 45, text: 'He won the board. The universe belonged to the demons.' }],
  needs: [...CHOICE, 'carved-horse', 'palace-garden', 'royal-nursery'],
  async build(s) {
    s.stageLook(STARS)
    const { sky, board, cage, crown, lamp } = await trial(s); await captives(s)
    const gems = new Sparks(32, '#ffc24d', 0.07), pall = new THREE.Color('#5b3aa8'), warm = new THREE.Color('#ffcf90'), dusk = new THREE.Color(), seal = halo('#a566ff', 7)
    seal.position.set(0, 2, -4.1); s.scene.add(gems.object, seal)
    const face = [-3.4, 0, 0.6] as Point, meet = [0.98, 0, 0.6] as Point
    const edward = await s.actor('edward', [{ t: 0, at: face, face: 90 }, { t: 8.4, at: face }, { t: 13, at: meet, face: 90, do: 'talk', from: 1.5, rate: 0.05 }, { t: 30, at: [0.25, 0, -1.1], face: 184, cut: true }])
    const richard = await s.actor('richard', [{ t: 0, at: [2, 0, 0.6], face: -90 }, { t: 20.2, at: [2, 0, 0.6], do: 'talk', from: 1.5, rate: 0.05 }, { t: 25.2, at: [2, 0, 0.6], face: 60 }])
    const margaret = await s.actor('margaret', [{ t: 0, at: [2.1, 0, -3.1], face: -40 }, { t: 7, at: [2.1, 0, -3.1], face: -66 }])
    const horse = await s.place('carved-horse'), a = new THREE.Vector3(), b = new THREE.Vector3(), give = edward.bone('handL')!, take = richard.bone('handL')!, bow = richard.bone('head')!, low = edward.bone('head')!
    // The two places that show what the victory costs.
    const garden = await s.place('palace-garden'), nursery = await s.place('royal-nursery'), air = s.material(garden, 'sky') as unknown as THREE.MeshBasicMaterial, glass = s.material(garden, 'glass'), leaves = [s.material(garden, 'leaf'), s.material(garden, 'grass')], fresh = leaves.map((m) => m.color.clone()), dead = [new THREE.Color('#6b5a55'), new THREE.Color('#5d5566')]
    glass.emissive.set('#ffb55a')
    const lampNursery = s.lamp('#ffb870', 0, [0.24, 1.35, -3.2], 7)
    const stars = [sky.group, board.group, cage, crown, gems.object, seal, s.actors[0].group, s.actors[1].group, richard.group, margaret.group, horse, lamp]
    let shown = -1
    s.on((t) => {
      const part = t < 28.6 ? 0 : t < 34 ? 1 : 2
      if (part !== shown) {
        shown = part
        s.stageLook(part === 0 ? STARS : part === 1 ? { ...NIGHT, sky: ['#6b56c0', '#241a45', 0.8] } : { ...NURSERY, exposure: 0.95, sky: ['#8f82c8', '#4a3f55', 0.6] })
        for (const o of stars) o.visible = part === 0
        garden.visible = part === 1; nursery.visible = part === 2; edward.group.visible = part !== 1; lampNursery.intensity = part === 2 ? 2.2 : 0
        s.sun.shadow.needsUpdate = true
      }
      const out = smooth(t, 1, 8.4), fall = smooth(t, 24, 28.4)
      if (part === 0) {
        for (let i = 0; i < 32; i++) { const k = (i / 32) * TAU + crown.rotation.y, on = 1 - smooth(out * 1.1, i / 32, i / 32 + 0.05); gems.set(i, Math.sin(k) * 1.04, crown.position.y + 0.2, -4.1 + Math.cos(k) * 1.04, on) }
        gems.flush()
        lamp.color.copy(dusk.copy(warm).lerp(pall, out)); seal.material.opacity = 0.75 * smooth(t, 7.6, 8.4) * (1 - 0.4 * smooth(t, 9, 12)) + 0.3 * fall
        sky.dark.value = 0.35 * out + 0.65 * fall; s.sun.intensity = 2.6 * (1 - 0.35 * out - 0.45 * fall); s.sky.intensity = 0.8 * (1 - 0.3 * out - 0.3 * fall)
        give.getWorldPosition(a); take.getWorldPosition(b)
        const passed = smooth(t, 21, 22)
        bow.rotateX(0.32 * smooth(t, 17.6, 19) - 0.1 * smooth(t, 25, 26))
        horse.position.copy(a.lerp(b, passed)); horse.position.x += lerp(0.07, -0.07, passed); horse.position.y += 0.045 + 0.05 * Math.sin(passed * Math.PI); horse.rotation.y = lerp(Math.PI / 2 - 0.4, -Math.PI / 2 - 0.4, passed)
        horse.visible = t > 8.4
      } else if (part === 2) low.rotateX(0.34)
      else {
        const k = smooth(t, 28.8, 33.4)
        air.color.set('#4a3a92').lerp(dusk.set('#120a26'), k); glass.emissiveIntensity = 0.8 * (1 - smooth(t, 30.4, 32.4))
        leaves.forEach((m, i) => m.color.copy(fresh[i]).lerp(dead[i], k)); s.sun.intensity = 1.7 * (1 - 0.6 * k); s.sky.intensity = 0.8 * (1 - 0.55 * k)
      }
    })
    s.shots = [
      { t: 0, pos: [0.4, 3.6, 0.9], pos2: [0.1, 3.4, 1.8], look: [0, 4.3, -4.1], look2: [0, 3.2, -4.1], fov: 48, ease: true },
      { t: 6.6, pos: [0.5, 1.9, 1.2], pos2: [0.6, 1.85, 0.8], look: [0.7, 1.35, -4], fov: 46 },
      { t: 9.6, pos: [-0.6, 1.7, 5.2], pos2: [0.4, 1.6, 4.6], look: [-0.8, 1.2, 0.6], look2: [1, 1.25, 0.6], fov: 44, ease: true },
      { t: 13.4, pos: [2.05, 1.55, -0.75], pos2: [1.95, 1.52, -0.6], look: [1.05, 1.36, 0.55], fov: 38 },
      { t: 17.4, pos: [0.5, 1.55, -0.9], pos2: [0.62, 1.52, -0.75], look: [1.85, 1.4, 0.55], fov: 40 },
      { t: 20.4, pos: [1.5, 1.5, 2.3], pos2: [1.5, 1.48, 2.1], look: [1.5, 1.24, 0.5], fov: 36 },
      { t: 24.2, pos: [1.7, 1.45, 1.7], pos2: [2, 1.9, 3.6], look: [0.8, 1.2, 0.6], look2: [0.4, 1.6, -1], fov: 40, ease: true },
      { t: 28.6, pos: [-17.4, 2.7, 12.6], pos2: [-18.4, 3.3, 13.8], look: [1.6, 1.8, -7], fov: 56 },
      { t: 34, pos: [0.75, 1.45, 1.4], pos2: [0.3, 1.8, 3.7], look: [0.25, 1.15, -2.4], look2: [0.27, 1.15, -2], fov: 50, ease: true },
    ]
  },
}
