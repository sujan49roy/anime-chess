import * as THREE from 'three'
import type { Point } from './actor'
import { flurry, halo, Sparks } from './effects'
import { reach, unarmed, wave } from './hands'
import { along, CAGE, MORNING, NORTH, NURSERY, SQUARE, STARS, trial, TRIAL, type Scene } from './scenes'
import { birds, butterflies, CLOTHES, GARDEN, go } from './planets'
import { baby, blend, bread, cat, cradle, dragonflies, during, dye, fireflies, footing, letters, remember, scratched, sheep, stall, v, wagon } from './props'
import { cards, film } from './script'
import type { Look, Stage } from './theatre'

/** King Edward's life, from one summer at a river to tonight: five planets that open when his side is chosen. */

const { smoothstep: smooth, clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2

// ---------------------------------------------------------------- the river, which both kings remember

export const NOON: Look = { exposure: 1.05, env: 0.34, sky: ['#e4eeff', '#a59f84', 1.05], sun: [[-16, 24, 18], 3, '#fff0d2', 20] }
export const DUSK: Look = { exposure: 1.06, env: 0.24, sky: ['#b9a6e6', '#8a6a70', 0.85], sun: [[-24, 9, 14], 2.5, '#ff9d5e', 20] }
export const RIVER = { ground: [-22, 24, -10, 14] as [number, number, number, number], wide: 3, high: 15, far: 12 }
/** The stone with the board on it, and where each of the boys stands. */
export const STONE = { x: 0.25, y: 0.99, z: 2.05, w: [-0.62, 2.2] as [number, number], b: [1.12, 2.0] as [number, number] }
/** A square of the scratched board, counted from its middle. */
export const square = (file: number, row: number) => v(STONE.x + (file - 3.5) * 0.108, STONE.y + 0.03, STONE.z + (row - 3.5) * 0.108)
/** Everything at the river that does not belong to the story: pebbles, sheep, two men on a bench. `dusk` runs from day to evening. */
export async function river(s: Stage, dusk: (t: number) => number) {
  s.stageLook(NOON); s.open(RIVER)
  const place = await s.place('border-river'), foot = footing(place), sky = s.material(place, 'sky') as unknown as THREE.MeshBasicMaterial, water = s.material(place, 'water'), day = sky.color.clone(), sea = water.color.clone(), low = new THREE.Color('#d98a72')
  water.roughness = 0.6
  s.on((t) => { const k = dusk(t); blend(s, NOON, DUSK, k); sky.color.copy(day).lerp(low, k * 0.85); water.color.copy(sea).lerp(low, k * 0.3) })
  // Pebbles for one side, bits of slate for the other.
  const stone = new THREE.SphereGeometry(0.034, 12, 8).scale(1, 0.62, 1), pieces = ['#f7efe0', '#3d3550'].map((color, side) => Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Mesh(stone, new THREE.MeshStandardMaterial({ color, roughness: 0.55 })), row = side ? 7 - (i % 3) : i % 3
    m.position.copy(square(side ? 7 - (i >> 1) - (i % 2) : (i >> 1) + (i % 2) * 2, row)); m.castShadow = true; s.scene.add(m)
    return m
  }))
  sheep(s, [[-13, 0, 7.5], [-15, 0, 4.5], [-10.6, 0, 10], [-19, 0, 8], [9.4, 0, 6.4]], foot.y)
  dragonflies(s, [[-2.6, 0, 3.6], [2.8, 0, 3.8], [-3.6, 0, 0.6], [3.4, 0, 0.2]])
  butterflies(s, [[-9, 1, 5], [-12, 1.1, 1], [-8, 0.9, 8.6]]); birds(s, 7, '#ffffff', [0, 15, -4], 17, 0.3)
  // A fisherman of Whitehaven and a stonecutter of Blackthorn, who share a bench and never speak of borders.
  for (const [x, z, face, tint, shift] of [[-7.9, -0.55, 64, CLOTHES[1], 1], [-6.7, -0.4, 96, '#8d86a8', 5]] as const) await s.folk('citizen', [{ at: foot.on(x, z), for: 13, face }, { at: foot.on(x - 1.1, z + 1.6), for: 7, face: face + 40 }], { tint, bare: true, shift, speed: 0.6 })
  await s.folk('horse-white', [{ at: foot.on(-12.4, -2.2), for: 14, face: 40 }, { at: foot.on(-14.8, 0.8), for: 10, face: 130 }], { size: 0.68, speed: 0.5 }); await s.folk('horse-black', [{ at: foot.on(8.8, 9.2), for: 16, face: -110 }, { at: foot.on(9.4, 11.4), for: 9, face: -60 }], { size: 0.7, speed: 0.5 })
  // Fish jump where nobody looks.
  const fish = [0, 1].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.05, 0.07, 0.17), new THREE.MeshStandardMaterial({ color: '#c9d8e6', roughness: 0.25, metalness: 0.5 })); s.scene.add(m); s.on((t) => { const u = (t + i * 3.4) % 7.3, k = u / 0.9, p = i ? [2.9, 6.8] : [-3.1, 7.6]; m.visible = k < 1; m.position.set(p[0], -0.5 + Math.sin(k * Math.PI) * 0.75, p[1] + k * 0.9); m.rotation.x = (k - 0.5) * 2 }); return m })
  void fish
  const flies = fireflies(s, 90, [0, 0.2, 2], 9, (t) => smooth(dusk(t), 0.5, 1))
  void flies
  return { place, foot, pieces }
}
export const RIVERSIDE = ['border-river', 'youngedward', 'youngrichard', 'citizen', 'horse-white', 'horse-black']
/** The hands of both boys on the board, for the promise. */
export function promise(s: Stage, edward: Stage['actors'][number], richard: Stage['actors'][number], from: number, to: number) {
  const mark = scratched(0.88); mark.position.set(STONE.x, STONE.y + 0.025, STONE.z); s.scene.add(mark)
  const p = v()
  s.on((t) => {
    const k = during(t, from, to, 0.9)
    reach(edward, 'R', p.set(STONE.x - 0.24, STONE.y + 0.07, STONE.z + 0.06), k); reach(richard, 'L', p.set(STONE.x + 0.24, STONE.y + 0.07, STONE.z + 0.05), k)
    mark.material.opacity = 0.85 * during(t, from + 0.8, to + 2, 1.6)
  })
}

// ---------------------------------------------------------------- W1

const princes: Scene = {
  id: 'w1', title: 'Two princes', seconds: 72, light: '#9fdc8a',
  lines: [
    { from: 1.4, to: 6.6, at: 'top', text: 'Before there were two kings, there were two boys.' },
    { from: 10.6, to: 12.8, who: 'Edward', of: 'youngedward', at: 'speech', text: 'Check.' },
    { from: 13.4, to: 17, who: 'Richard', of: 'youngrichard', at: 'speech', text: 'You moved it when I sneezed!' },
    { from: 25.2, to: 27.6, who: 'Richard', of: 'youngrichard', at: 'speech', text: 'I have you!' },
    { from: 28.4, to: 31.4, who: 'Edward', of: 'youngedward', at: 'speech', text: 'Do not tell my father.' },
    { from: 36.4, to: 42.4, at: 'left', text: 'Richard always gave away the bigger half.' },
    { from: 47, to: 50.6, who: 'Richard', of: 'youngrichard', at: 'speech', text: 'When we are kings, we will never fight.' },
    { from: 51.4, to: 55.6, who: 'Edward', of: 'youngedward', at: 'speech', text: 'We will settle everything on this board.' },
    { from: 56.6, to: 59, who: 'Both', of: 'youngrichard', at: 'speech', text: 'Brothers.' },
    { from: 65, to: 71, at: 'bottom', text: 'It was the easiest promise they ever made.' },
  ],
  needs: RIVERSIDE,
  async build(s) {
    const { foot, pieces } = await river(s, (t) => smooth(t, 42, 47)), [ew, ez] = STONE.w, [rx, rz] = STONE.b, race = 20
    const stones: [number, number][] = [[-9, 4.6], [-6.4, 3.4], [-5, 2.6], [-4.1, 2.9]], island: [number, number][] = [[-3.2, 2.4], [-1.9, 2.75]]
    const edward = await s.actor('youngedward', [{ t: 0, at: foot.on(ew, ez), face: 96 }, { t: 9, at: foot.on(ew, ez), do: 'talk', rate: 0.6 }, { t: 13, at: foot.on(ew, ez) }, { ...foot.trail(race, 2.3, [[-11, 5.6], ...stones], 'run')[0], cut: true }, ...foot.trail(race, 2.3, [[-11, 5.6], ...stones], 'run', { do: 'hit', face: 70 }).slice(1), { t: 25.6, at: foot.on(-4.1, 2.9), face: 78, do: 'talk', rate: 0.7, soft: 0.5 }, { t: 32, at: foot.on(-0.95, 3.0), face: 96, cut: true }, { t: 43, at: foot.on(-0.95, 3.0) }, { t: 44, at: foot.on(ew, ez), face: 96, cut: true }, ...foot.trail(60.6, 1.45, [[ew, ez], ...[...island].reverse(), ...[...stones].reverse(), [-14, 7], [-22, 9]], 'run')])
    const richard = await s.actor('youngrichard', [{ t: 0, at: foot.on(rx, rz), face: -90 }, { t: 12.6, at: foot.on(rx, rz), do: 'hit', soft: 0.2 }, { t: 13.6, at: foot.on(rx, rz), do: 'talk', rate: 1.2 }, { t: 17.2, at: foot.on(rx, rz) }, { ...foot.trail(race - 0.75, 2.3, [[-11, 5.9], ...stones, ...island], 'run')[0], cut: true }, ...foot.trail(race - 0.75, 2.3, [[-11, 5.9], ...stones, island[0]], 'run', { do: 'reach', face: -72, rate: 0.6 }).slice(1), { t: 29, at: foot.on(...island[0]), face: -72 }, { t: 32, at: foot.on(-0.3, 3.05), face: -92, cut: true }, { t: 43, at: foot.on(-0.3, 3.05) }, { t: 44, at: foot.on(rx, rz), face: -90, cut: true }, ...foot.trail(60.9, 1.45, [[rx, rz], [3.4, 2.4], [4.3, 2.8], [5.2, 2.5], [6.1, 2.9], [6.6, 3.2], [9, 2.6], [12.5, 0.2], [14, -4.5], [18.5, -8]], 'run')])
    for (const a of [edward, richard]) unarmed(a)
    s.look(edward, richard, 12.6, 18); s.look(richard, edward, 12, 18); s.look(edward, richard, 24.6, 43); s.look(richard, edward, 25, 43); s.look(edward, richard, 46, 60.6); s.look(richard, edward, 46, 60.6)
    promise(s, edward, richard, 51.6, 59.8)
    // The move that Richard did not see.
    const queen = pieces[0][4], from = queen.position.clone(), to = square(5, 5), held = v()
    s.on((t) => {
      const k = smooth(t, 9.2, 10.2); held.copy(from).lerp(to, k); held.y += 0.12 * Math.sin(k * Math.PI)
      queen.position.copy(held); held.y += 0.05; reach(edward, 'R', held, during(t, 8.2, 11, 0.8))
    })
    // Edward slips on the wet stone, and a hand is there.
    const hand = v(), a = v(), b = v()
    s.on((t) => {
      const slip = during(t, 23.9, 26.6, 0.35); edward.group.rotation.z = -0.42 * slip; edward.group.position.y -= 0.12 * slip
      const hold = during(t, 24.3, 28, 0.35)
      if (hold > 0) { a.copy(edward.group.position); b.copy(richard.group.position); hand.set(lerp(a.x, b.x, 0.5), a.y + 0.82, lerp(a.z, b.z, 0.5)); reach(richard, 'L', hand, hold); reach(edward, 'R', hand, hold) }
    })
    const halves = bread(s, 1.5)
    s.on((t) => {
      const on = t > 32 && t < 43, given = smooth(t, 35.4, 36.8), gap = 0.012 + 0.05 * smooth(t, 34, 35)
      for (const h of halves) h.visible = on
      if (!on) return
      const y = edward.group.position.y + 0.92 // he keeps the small one
      halves[1].position.set(lerp(-0.5, -0.76, given) - gap, y, 3.04); halves[0].position.set(-0.47 + gap, y, 3.04); halves[1].rotation.z = Math.PI / 2; halves[0].rotation.z = -Math.PI / 2
      reach(richard, 'L', a.copy(halves[0].position).setY(y - 0.03)); reach(richard, 'R', a.copy(halves[1].position).setY(y - 0.03).setX(halves[1].position.x + 0.05), 1 - smooth(t, 37, 38)); reach(edward, 'R', a.copy(halves[1].position).setY(y - 0.04).setX(halves[1].position.x - 0.05), given)
    })
    // They turn on the way home, and wave once more.
    s.on((t) => { wave(edward, 'L', t, during(t, 63.4, 66)); wave(richard, 'R', t, during(t, 63.8, 66.4)) })
    s.shots = [
      { t: 0, pos: [-9, 5.2, 21], pos2: [-2.2, 1.9, 5.6], look: [0, 1.6, 0], look2: [0.2, 1.0, 2.2], fov: 54, ease: true },
      { t: 8, pos: [0.5, 1.75, 4.1], pos2: [0.4, 1.6, 3.8], look: [0.25, 1.05, 2], fov: 44 },
      { t: 12.6, pos: [-0.5, 1.6, 3.5], pos2: [-0.4, 1.58, 3.4], look: [1.05, 1.28, 2.05], fov: 40 },
      { t: 17.2, pos: [1.4, 1.9, 4.6], pos2: [0.9, 2.1, 5.4], look: [0.2, 1.1, 2], fov: 46 },
      { t: 20, pos: [-7.4, 1.1, 7.4], pos2: [-4.6, 1.2, 6.2], look: [-9.6, 0.7, 5], look2: [-4, 0.75, 2.8], fov: 46, ease: true },
      { t: 24.6, pos: [-3.7, 1.35, 4.9], pos2: [-3.7, 1.3, 4.6], look: [-3.65, 0.85, 2.7], fov: 40 },
      { t: 32, pos: [-0.7, 1.45, 5.1], pos2: [-0.65, 1.36, 4.75], look: [-0.62, 1.18, 3], fov: 40 },
      { t: 43.5, pos: [0.9, 1.7, 5.4], pos2: [0.6, 1.55, 4.3], look: [0.25, 1.25, 1.8], fov: 46, ease: true },
      { t: 51, pos: [0.3, 1.75, 3.7], pos2: [0.28, 1.66, 3.4], look: [0.25, 1.1, 2], fov: 42 },
      { t: 60, pos: [0.3, 3.2, 8.4], pos2: [0.4, 6.4, 13.5], look: [0.2, 1.2, 1.8], look2: [0.4, 0.6, 0], fov: 50, ease: true },
    ]
  },
}

// ---------------------------------------------------------------- the hall of records at night

const RAIN: Look = { exposure: 1.08, env: 0.1, sky: ['#6f7cb8', '#3a3048', 0.62], sun: [[-14, 9, 3], 0.75, '#8fa6ff', 10], background: '#0c0f22' }
const HALL = { ground: [-3.4, 3.4, -2.8, 3.6] as [number, number, number, number], wide: 0.7, high: 3.6, far: 5 }
const DESK = 0.8
async function hallAtNight(s: Stage) {
  const hall = await s.place('hall-of-records'); dye(s, hall, { view: '#1c2750' })
  return { hall, lamp: s.lamp('#ffb45e', 7, [1, 1.12, 0.35], 7), glow: s.lamp('#ffc98a', 3, [0.2, 2.4, 1.4], 6) }
}

// ---------------------------------------------------------------- W2

const order: Scene = {
  id: 'w2', title: 'The order', seconds: 78, light: '#ffc274',
  lines: [
    { from: 1.4, to: 7.4, at: 'top', text: 'He was king for one hungry year, and he had not slept in it.' },
    { from: 11.4, to: 15.2, who: 'Officer', at: 'speech', text: 'Our stores are empty, my king.' },
    { from: 15.8, to: 19, who: 'Officer', at: 'speech', text: 'Blackthorn’s are full.' },
    { from: 21, to: 24.2, who: 'Edward', of: 'kingedward', at: 'speech', text: 'And what will they eat?' },
    { from: 25, to: 27.4, who: 'Officer', at: 'speech', text: 'They have enough.' },
    { from: 28.4, to: 31.2, who: 'Edward', of: 'kingedward', at: 'speech', text: 'Did you count it?' },
    { from: 34, to: 37.6, who: 'Officer', at: 'speech', text: 'They have enough, my king.' },
    { from: 46, to: 50.4, at: 'right', text: 'He could have asked once more.' },
    { from: 54, to: 60.4, at: 'left', text: 'Forty wagons went north, and forty wagons came back full.' },
    { from: 69.4, to: 76, at: 'bottom', text: 'Whitehaven ate. He thought that was the end of it.' },
  ],
  needs: ['hall-of-records', 'kingedward', 'officer', 'citizen', 'northern-road', 'grain-cart', 'horse-white', 'palace-garden'],
  async build(s) {
    s.stageLook(RAIN); s.open(HALL)
    const { hall, lamp, glow } = await hallAtNight(s), at: Point = [0.2, 0, -1.05], out = 52, dawn = 65
    const king = await s.actor('kingedward', [{ t: 0, at, face: 0 }, { t: 21, at, do: 'talk', rate: 0.6 }, { t: 24.4, at }, { t: 28.2, at, do: 'talk', rate: 0.5 }, { t: 31.4, at }, { t: dawn, at: [7.1, 0.03, 4.2], face: -62, cut: true }, { t: 74, at: [7.1, 0.03, 4.2], face: -30 }])
    unarmed(king)
    const officer = await s.actor('officer', [...go(7.6, 1.3, [[2.6, 0, 3.6], [1.5, 0, 2.6], [0.75, 0, 1.75]], 'walk', { face: 200 }), { t: 11.2, at: [0.75, 0, 1.75], do: 'talk', rate: 0.6 }, { t: 19.4, at: [0.75, 0, 1.75] }, { t: 24.8, at: [0.75, 0, 1.75], do: 'talk', rate: 0.4 }, { t: 27.6, at: [0.75, 0, 1.75] }, { t: 33.8, at: [0.75, 0, 1.75], do: 'talk', rate: 0.35 }, { t: 37.8, at: [0.75, 0, 1.75] }])
    s.on((t) => { if (t < 7.6) officer.group.visible = false; else if (t < out) officer.group.visible = true })
    s.look(king, officer, 9.6, 38); s.look(officer, king, 9.6, 31.6); s.look(officer, [1, 1, 0.35], 32, 39) // he looks at the candle, and not at the king
    // One sheet, the pen, and the hot wax.
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.36), new THREE.MeshStandardMaterial({ color: '#f3e3c0', roughness: 0.9, side: THREE.DoubleSide })), quill = new THREE.Group(), feather = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.24, 5), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 })), wax = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.012, 20), new THREE.MeshStandardMaterial({ color: '#b3202e', roughness: 0.3 })), seal = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.13, 14), new THREE.MeshStandardMaterial({ color: '#e0a53c', metalness: 0.8, roughness: 0.3 }))
    feather.position.y = 0.14; feather.scale.z = 0.3; quill.add(feather); s.scene.add(sheet, quill, wax, seal)
    const p = v(), q = v(), ember = halo('#ff6a3a', 0.35); s.scene.add(ember)
    s.on((t) => {
      const laid = smooth(t, 9.4, 11), inside = t < out
      sheet.position.set(lerp(0.62, 0.2, laid), DESK + 0.018 + 0.16 * (1 - laid), lerp(1.35, 0.32, laid)); sheet.rotation.set(-Math.PI / 2, 0, 0.1 * (1 - laid)); sheet.visible = inside && t > 9
      reach(officer, 'R', p.copy(sheet.position).add(v(0.08, 0, 0.16)), during(t, 9, 11.6, 0.5))
      // The name is written slowly.
      const signing = during(t, 39.8, 44, 0.5), w = smooth(t, 41, 43.4)
      quill.position.set(lerp(0.44, lerp(0.12, 0.28, w), signing), DESK + 0.03 + 0.012 * Math.abs(Math.sin(t * 14)) * signing, lerp(0.12, 0.42, signing)); quill.rotation.set(-0.5, 0, -0.5 * signing - 0.9 * (1 - signing)); quill.visible = inside && t > 38.5
      const press = during(t, 44, 46.6, 0.45), low = smooth(t, 44.8, 45.05) * (1 - smooth(t, 45.6, 46.1)); seal.position.set(0.28, DESK + 0.24 - 0.14 * low, 0.44); seal.visible = inside && t > 43.9 && t < 46.7
      wax.position.set(0.28, DESK + 0.025, 0.44); wax.visible = inside && t > 44.2; ember.position.copy(wax.position); ember.material.opacity = inside ? 0.7 * during(t, 44.2, 47.4, 0.4) : 0
      if (inside) { reach(king, 'R', q.copy(t < 44 ? quill.position : seal.position).add(v(0.02, 0.05, -0.03)), Math.max(signing, press)); king.bone('head')!.rotateX(t < 9 ? 0.5 - 0.16 * Math.sin(t * 0.9) * (1 - smooth(t, 7.4, 8.6)) - 0.5 * smooth(t, 7.8, 9) : 0.34 * during(t, 38.6, 51, 0.7)) }
      // Wagons pass below the windows, and their lamps go round the walls like the hand of a clock.
      const flash = t < out ? Math.exp(-Math.abs(((t + 1.2) % 7.2) - 0.2) * 9) : 0
      lamp.intensity = inside ? 7 * (0.92 + 0.08 * Math.sin(t * 11)) - 3 * during(t, 32, 38) : 0; glow.intensity = inside ? 3 : 0; passing.intensity = inside ? 9 : 0; passing.position.set(-4.2, 2.1, 5 - ((t * 0.9) % 9)); storm.intensity = 60 * flash
    })
    const passing = s.lamp('#ffb060', 9, [-4, 2, 0], 6), storm = s.lamp('#a9bcff', 0, [-3.6, 3, 0.4], 9)
    const puss = cat(s, [-3.0, 0.56, 2.5], 1.2), clerk = await s.folk('citizen', [{ at: [-1.9, 0, -2.6], for: 12, face: 170 }, { at: [1.5, 0, -2.7], for: 9, face: 186 }], { tint: '#b9b0c8', bare: true, speed: 0.6 })
    s.look(clerk, king, 26, 38)

    // The road north, in the rain.
    const road = await s.place('northern-road'), night = dye(s, road, { sky: '#3a4470' }), wagons: THREE.Object3D[] = [], drops = flurry(900, [16, 9, 16], [2, 4, 8], '#cfdcff', 0.022, [-0.8, -9, 0.6]); void night
    s.scene.add(drops.object); s.on((t) => { drops.time.value = t })
    for (let i = 0; i < 3; i++) wagons.push(...await wagon(s, along(out - 1, 1.15, 9.5 - i * 5.4, 16)))
    const guard = await s.actor('officer', along(out - 1, 1.15, 12.6, 16, -0.9)), torches = [0, 1, 2].map(() => { const h = halo('#ffb050', 1.8); s.scene.add(h); return h })
    s.on(() => torches.forEach((h, i) => { const c = wagons[i * 2 + 1].position; h.position.set(c.x + 0.5, c.y + 1.75, c.z) }))

    // The morning after: ovens, bread, and children who run.
    const garden = await s.place('palace-garden'), table = stall(s, [5.2, 0.03, 5.2], 0.5), folk: THREE.Object3D[] = [clerk.group]
    const morning = [
      await s.folk('citizen', [{ at: [4.4, 0.03, 4.1], for: 9, face: 30, do: 'bow', rate: 0.6 }, { at: [6, 0.03, 6.2], for: 6, face: -150 }], { tint: CLOTHES[2], bare: true, speed: 0.8 }),
      ...await Promise.all([[2.6, 7.6, 0.66, 0], [7.4, 6.6, 0.6, 3], [3.4, 3.2, 0.64, 1], [8.4, 5.6, 0.58, 4]].map(([x, z, size, tint], i) => s.folk('citizen', [{ at: [x, 0.03, z], for: 3 + i, face: 100 }, { at: [5.4 + i * 0.3, 0.03, 6.3 - i * 0.7], for: 4, face: 200 - i * 40, do: 'bow' }, { at: [9.6 - i, 0.03, 1.6 + i], for: 2 }], { tint: CLOTHES[tint], bare: true, size, speed: 1.6 }))),
      await s.folk('citizen', [{ at: [1.4, 0.03, 4.6], for: 6, face: 90 }, { at: [3.6, 0.03, 6.8], for: 9, face: 120 }], { tint: CLOTHES[5], bare: true }),
    ]
    s.look(king, morning[1], dawn, 1e9)
    const steam = flurry(60, [2.4, 1.6, 1.4], [5.2, 1.8, 5.2], '#ffffff', 0.12, [0.05, 0.5, 0]); steam.power.value = 0.35; s.scene.add(steam.object); s.on((t) => { steam.time.value = t })
    s.parts([
      { t: 0, look: RAIN, things: [hall, king.group, officer.group, sheet, quill, wax, seal, ember, puss, ...folk], roam: HALL },
      { t: out, look: { ...NORTH, exposure: 1.05, env: 0.16, sky: ['#7f8cc8', '#40466a', 0.8], sun: [[-26, 30, 22], 0.9, '#9fb2ff', 40] }, things: [road, drops.object, guard.group, ...wagons, ...torches], roam: { ground: [-6, 9, -10, 16], wide: 2, high: 9, far: 9 } },
      { t: dawn, look: { ...MORNING, sky: ['#ffeeda', '#b59a80', 1.05] }, things: [garden, table, king.group, steam.object, ...morning.map((m) => m.group)], roam: GARDEN },
    ])
    s.shots = [
      { t: 0, pos: [-2.4, 1.9, 3], pos2: [-1.2, 1.6, 2.3], look: [0.1, 1.3, -0.6], fov: 48, ease: true },
      { t: 8.6, pos: [-0.9, 1.6, -1.7], pos2: [-0.75, 1.58, -1.6], look: [0.65, 1.42, 1.4], fov: 46 },
      { t: 20, pos: [0.95, 1.62, 1.1], pos2: [0.8, 1.6, 0.9], look: [0.2, 1.5, -1.05], fov: 38 },
      { t: 24.6, pos: [-0.25, 1.62, -0.35], pos2: [-0.1, 1.62, -0.2], look: [0.75, 1.52, 1.75], fov: 36 },
      { t: 28, pos: [0.7, 1.6, 0.6], pos2: [0.65, 1.6, 0.45], look: [0.2, 1.52, -1.05], fov: 34 },
      { t: 31.8, pos: [0.2, 1.5, -0.2], pos2: [0.4, 1.48, 0.1], look: [0.85, 1.5, 1.7], fov: 34 },
      { t: 39, pos: [0.55, 1.5, 0.9], pos2: [0.32, 1.2, 0.66], look: [0.2, 0.9, 0.1], look2: [0.22, 0.8, 0.38], fov: 44, ease: true },
      { t: 46.4, pos: [0.9, 1.7, 1.7], pos2: [1.4, 1.9, 2.6], look: [0.2, 1.3, -1], fov: 40 },
      { t: out, pos: [-3.6, 1.5, 3.2], pos2: [-2, 3.4, 8.8], look: [0.4, 1.2, 6.4], look2: [3.8, 1.2, -3], fov: 54, ease: true },
      { t: dawn, pos: [3.2, 1.7, 8.2], pos2: [4, 1.5, 7.4], look: [5.6, 1, 4.6], look2: [6.6, 1.2, 4.2], fov: 46, ease: true },
    ]
  },
}

// ---------------------------------------------------------------- W3

/** What stands outside the nursery on a spring day: green hills, and far behind them the mountains of Blackthorn, where no chimney smokes. */
function view() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640
  const g = c.getContext('2d')!, sky = g.createLinearGradient(0, 0, 0, 460); sky.addColorStop(0, '#7fb8ee'); sky.addColorStop(1, '#fbe6cf'); g.fillStyle = sky; g.fillRect(0, 0, 1024, 640)
  const ridge = (y: number, high: number, color: string, k: number) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, 640); for (let x = 0; x <= 1024; x += 8) g.lineTo(x, y - high * (0.5 + 0.3 * Math.sin(x * 0.011 * k + k) + 0.2 * Math.sin(x * 0.031 * k + 2 * k))); g.lineTo(1024, 640); g.fill() }
  ridge(420, 210, '#f3f0fb', 1.3); ridge(440, 180, '#9d9cc4', 1.32); ridge(470, 90, '#7e83aa', 2)
  g.fillStyle = '#4a4666'; for (let i = 0; i < 9; i++) { const x = 300 + i * 46 + (i % 3) * 9, y = 424 + (i % 2) * 9; g.fillRect(x, y, 15, 10); g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 7, y - 8); g.lineTo(x + 18, y); g.fill(); g.fillRect(x + 10, y - 11, 3, 8) }
  ridge(520, 70, '#8fbf74', 1.7); ridge(580, 60, '#6fa957', 2.6)
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
  const m = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 6), new THREE.MeshBasicMaterial({ map })); m.rotation.y = Math.PI / 2; m.position.set(-6.4, 2.2, -0.7)
  return m
}

const promised: Scene = {
  id: 'w3', title: 'The promise', seconds: 74, light: '#ffcfa8',
  lines: [
    { from: 1.4, to: 4.4, who: 'Roland', at: 'speech', text: 'You were calmer in the war.' },
    { from: 5.2, to: 9, who: 'Edward', of: 'kingedward', at: 'speech', text: 'I was not so afraid in the war.' },
    { from: 16.4, to: 22, at: 'top', text: 'His name was William, and he was very loud.' },
    { from: 27.4, to: 30.6, who: 'Eleanor', at: 'speech', text: 'He will not break, Edward.' },
    { from: 32, to: 38.6, who: 'Edward', of: 'kingedward', at: 'speech', text: 'I will protect you, my child. As long as I live.' },
    { from: 43, to: 46, who: 'William', at: 'speech', text: 'She is very small.' },
    { from: 47, to: 51, who: 'Edward', of: 'kingedward', at: 'speech', text: 'So you must be very brave.' },
    { from: 54, to: 59.4, at: 'right', text: 'Alice slept only when her mother sang.' },
    { from: 64, to: 72, at: 'bottom', text: 'From this window you could see the mountains. He never looked.' },
  ],
  needs: ['royal-nursery', 'kingedward', 'eleanor', 'roland', 'william', 'citizen', 'cathedral-square'],
  async build(s) {
    const LATE: Look = { ...NURSERY, env: 0.2, sky: ['#c9b6e8', '#7a6068', 0.7] }, SPRING: Look = { exposure: 1.06, env: 0.36, sky: ['#fff4e4', '#c2a6a0', 1.05], sun: [[-9, 6.5, -2], 3.4, '#ffe4b4', 7], background: '#bfe0ff' }, SNOW: Look = { ...SQUARE, exposure: 1.05, env: 0.16, sky: ['#8f9ae0', '#4c4668', 0.75], sun: [[24, 40, 26], 0.9, '#aebcff', 46], fog: ['#2a2f5c', 30, 120] }
    const ROOM = { ground: [-2.9, 2.9, -1.6, 3.2] as [number, number, number, number], wide: 0.75, high: 2.9, far: 4.4 }, born = 13, home = 26, later = 40
    s.stageLook(LATE); s.open(ROOM)
    const room = await s.place('royal-nursery'), panes: THREE.Object3D[] = [], outside = view()
    room.traverse((o) => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === 'night') panes.push(o) }); s.scene.add(outside)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 4.6, 0.1), new THREE.MeshStandardMaterial({ color: '#a893b4', roughness: 0.9 })); wall.position.set(0, 2.3, 4.06); wall.receiveShadow = true; s.scene.add(wall)
    const lamps = [s.lamp('#ffb870', 5, [0.24, 1.35, -3.2], 7), s.lamp('#ffb870', 5, [3.5, 2.1, -1.35], 7), s.lamp('#ffdcc0', 5, [0, 3.4, 1.5], 9)]
    const walk = (t: number, from: number): ReturnType<typeof go> => go(t, 1.25, Array.from({ length: 7 }, (_, i) => [(i + from) % 2 ? -0.5 : 2.3, 0, from ? 0.6 : 1.5] as Point), 'walk')
    const king = await s.actor('kingedward', [...walk(0, 0).filter((x) => x.t < 11.4), { t: 11.6, at: [0.6, 0, 1.5], face: 170 }, { t: home, at: [-0.5, 0, 0.35], face: 34, cut: true }, { t: 31.6, at: [-0.5, 0, 0.35], do: 'idle', face: 14 }, { t: later, at: [-0.95, 0, -0.35], face: 78, cut: true }, { t: 46.8, at: [-0.95, 0, -0.35], do: 'talk', rate: 0.6 }, { t: 51.4, at: [-0.95, 0, -0.35] }, { t: 60, at: [-0.95, 0, -0.35], face: 84 }])
    const roland = await s.actor('roland', [...walk(0.5, 1).filter((x) => x.t < 11.4), { t: 11.6, at: [1.8, 0, 0.6], face: 190 }]); unarmed(roland); unarmed(king)
    const eleanor = await s.actor('eleanor', [{ t: 0, at: [0.95, 0, -2.0], face: 160 }, { t: home, at: [0.42, 0, 0.62], face: -98, cut: true }, { t: 27.2, at: [0.42, 0, 0.62], do: 'talk', rate: 0.5 }, { t: 31, at: [0.42, 0, 0.62] }, { t: later, at: [0.75, 0, -0.6], face: -70, cut: true }, { t: 53, at: [0.75, 0, -0.6], do: 'talk', rate: 0.25 }, { t: 60, at: [0.75, 0, -0.6] }]); unarmed(eleanor)
    const will = await s.actor('william', [{ t: 0, at: [-0.55, 0, 0.35], face: 100 }, { t: 42.6, at: [-0.55, 0, 0.35], do: 'reach', rate: 0.4 }, { t: 46, at: [-0.55, 0, 0.35] }, { t: 60, at: [-0.55, 0, 0.35], do: 'idle' }], 0.72)
    const nurse = await s.folk('citizen', [{ at: [-0.75, 0, -2.0], for: 12, face: 176 }, { at: [2.3, 0, -1.9], for: 8, face: 120 }], { tint: '#cbb7e6', bare: true, speed: 0.7 })
    s.look(king, roland, 1, 10); s.look(roland, king, 1, 10); s.look(will, king, 47, 51.6); s.look(king, will, 46.4, 52)
    const child = baby(s), bed = cradle(s, [0.05, 0, -0.15], 0.5), second = baby(s, '#ffe3ea'), p = v(), gaze = v()
    s.look(eleanor, [-0.3, 1.2, 0.5], home, later); s.look(king, [-0.2, 1.1, 0.6], home, later - 1); s.look(will, [0.05, 0.6, -0.15], later, 46.4); s.look(eleanor, [0.05, 0.6, -0.15], later, 1e9)
    s.on((t) => {
      const held = t >= home && t < later, spring = t >= later; void gaze
      child.visible = held; second.visible = spring
      if (held) {
        // He holds the child as if it were made of glass.
        king.group.updateMatrixWorld(true); p.set(0.02, 1.16 + 0.012 * Math.sin(t * 1.4), 0.34).applyMatrix4(king.group.matrixWorld)
        child.position.copy(p); child.rotation.order = 'YXZ'; child.rotation.set(-0.25, king.group.rotation.y, 1.25)
        reach(king, 'L', v(0.13, 1.08, 0.33).applyMatrix4(king.group.matrixWorld), smooth(t, 26, 26.2)); reach(king, 'R', v(-0.12, 1.06, 0.33).applyMatrix4(king.group.matrixWorld), smooth(t, 26, 26.2))
        king.bone('head')!.rotateX(0.16 - 0.1 * smooth(t, 32, 33)); reach(eleanor, 'R', p.add(v(0.06, 0.02, 0.1)), during(t, 28.6, 38, 1))
      }
      if (spring) { second.position.set(0.05, 0.66, -0.13); second.rotation.set(-1.35, 0.5 + 0.0, 0); reach(eleanor, 'R', p.set(0.24, 0.9, -0.2), 0.6 + 0.3 * Math.sin(t * 1.5) * during(t, 53, 62)) }
      for (const m of panes) m.visible = !spring; outside.visible = spring
      lamps.forEach((l, i) => { l.intensity = t >= born && t < home ? 0 : spring ? 1.2 : 5 * (0.95 + 0.05 * Math.sin(t * 9 + i)) })
    })
    const petals = flurry(60, [3, 2.6, 3], [-2.4, 1.6, -0.6], '#ffc4d6', 0.05, [0.35, -0.24, 0.1]); s.scene.add(petals.object); s.on((t) => { petals.time.value = t })
    // Below the window, the whole city holds candles.
    const square = await s.place('cathedral-square'), shade = dye(s, square, { sky: '#2a2f5c' }), snow = flurry(700, [34, 14, 34], [0, 7, 2], '#ffffff', 0.06, [0.5, -0.9, 0.2]), pane = s.material(square, 'glass'); void shade
    pane.emissive.set('#ffb55a'); pane.emissiveIntensity = 0.8; s.scene.add(snow.object); s.on((t) => { snow.time.value = t })
    const crowd: THREE.Object3D[] = [], spots: [number, number][] = [[-2.4, 3.6], [-0.9, 4.6], [0.8, 3.4], [2.3, 4.8], [-4.2, 5.4], [3.9, 3.9], [-3, 7], [1.7, 6.9], [-5.6, 3.2], [5.6, 6]]
    for (const [i, [x, z]] of spots.entries()) { const c = await s.actor('citizen', [{ t: 0, at: [x, 0, z], face: 180 + (i % 3) * 14 - 14 }], 0.96 + (i % 3) * 0.03); unarmed(c); crowd.push(c.group); const tint = new THREE.Color(CLOTHES[i % 6]); c.body.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.multiply(tint) } }); s.on((t) => { if (t >= born && t < home) reach(c, i % 2 ? 'R' : 'L', v(x + 0.12 * (i % 2 ? 1 : -1), 1.3 + 0.12 * smooth(t, 15, 17), z - 0.42)) }) }
    const flames = new Sparks(190, '#ffb84a', 0.2), warm = s.lamp('#ffb055', 0, [0, 2, 4.4], 14); s.scene.add(flames.object)
    s.on((t) => {
      const on = t >= born && t < home; warm.intensity = on ? 26 : 0
      if (!on) return
      for (let i = 0; i < 190; i++) { const near = spots[i], a = i * 2.39996, r = 4 + Math.sqrt(i) * 1.15, lit = smooth(t, 13.2 + (i % 40) * 0.07, 14 + (i % 40) * 0.07); if (near) flames.set(i, near[0] + 0.12 * (i % 2 ? 1 : -1), 1.44 + 0.12 * smooth(t, 15, 17), near[1] - 0.44, lit); else flames.set(i, Math.cos(a) * r, 1.1 + 0.2 * ((i * 0.37) % 1), 4 + Math.sin(a) * r * 0.8, lit * (0.7 + 0.3 * Math.sin(t * 8 + i))) }
      flames.flush()
    })
    s.parts([
      { t: 0, look: LATE, things: [room, wall, king.group, roland.group, eleanor.group, nurse.group], roam: ROOM },
      { t: born, look: SNOW, things: [square, snow.object, flames.object, ...crowd], roam: { ground: [-9, 9, -6, 12], wide: 3, high: 12, far: 11 } },
      { t: home, look: LATE, things: [room, wall, king.group, eleanor.group, nurse.group, child], roam: ROOM },
      { t: later, look: SPRING, things: [room, wall, king.group, eleanor.group, will.group, nurse.group, bed, second, petals.object], roam: ROOM },
    ])
    s.shots = [
      { t: 0, pos: [-1.9, 1.7, 2.9], pos2: [-1.6, 1.65, 2.8], look: [1.2, 1.35, 1.1], fov: 50 },
      { t: 5, pos: [-0.9, 1.6, 2.7], pos2: [-0.7, 1.6, 2.6], look: [1.0, 1.4, 1.2], fov: 48 },
      { t: born, pos: [0, 1.9, 9.4], pos2: [0, 5.6, 14.4], look: [0, 2.4, 0], look2: [0, 7, -12], fov: 54, ease: true },
      { t: home, pos: [0.3, 1.62, 2.3], pos2: [0.15, 1.56, 2], look: [-0.1, 1.36, 0.45], fov: 40 },
      { t: 31.4, pos: [-0.12, 1.6, 1.95], pos2: [-0.16, 1.58, 1.75], look: [-0.38, 1.47, 0.45], fov: 40 },
      { t: later, pos: [0.75, 1.75, 2.9], pos2: [0.6, 1.6, 2.5], look: [-0.12, 1.08, -0.3], fov: 48 },
      { t: 46.6, pos: [0.65, 1.25, 1.2], pos2: [0.6, 1.25, 1.1], look: [-0.75, 1.1, 0], fov: 44 },
      { t: 53, pos: [-0.62, 1.5, 1.5], pos2: [-0.5, 1.42, 1.3], look: [0.42, 1.16, -0.45], fov: 46 },
      { t: 60, pos: [1.5, 1.6, 1.6], pos2: [0.6, 1.7, 0.3], look: [-0.4, 1.1, -0.3], look2: [-4, 1.7, -0.7], fov: 48, ease: true },
    ]
  },
}

// ---------------------------------------------------------------- W4

/** When each of the four letters comes to his hand, and when it leaves it again. */
const READ = [[26.6, 32], [32.4, 38], [52.8, 58.6], [59.6, 68]] as const, WAY = 99, GATHER = 100.6
const W4 = cards(118, [
  [1.2, 'Edward', 'Find everything with Richard’s name on it.'],
  [12.6, 'Clerk', 'We were told to file them away.', 'speech', 'citizen'],
  [18.6, 'Edward', 'File them? They were addressed to me.'],
  [27.6, 'Richard', 'Edward, leave us the seed. Spring depends on it.', 'right'],
  [33.4, 'Richard', 'The children are cold. Please answer.', 'left'],
  [40.6, 'Bishop', 'The officer buried the letters, my king.'],
  [46.4, 'Edward', 'And I buried my questions.'],
  [53.8, 'Richard', 'Do you still have our board?', 'right'],
  [61, 'Richard', 'Edmund died this morning.', 'left'],
  [73, 'Edward', 'E. Edmund.'],
  [77, 'Edward', 'It was never meant for me.'],
  [85, 'Bishop', 'You did not know.'],
  [89.2, 'Edward', 'My name was on the order. I had the power to know.'],
  [99, null, 'He had not known. He had chosen not to see.'],
  [105.2, 'Edward', 'No more excuses.'],
  [110.4, null, 'Saving his children would not erase what he had done.'],
])
const found: Scene = {
  id: 'w4', title: 'The letters', seconds: 118, light: '#b7a0ff', lines: W4,
  needs: ['hall-of-records', 'edward', 'bishop', 'citizen', 'officer', 'carved-horse'],
  async build(s) {
    const LATE: Look = { ...RAIN, env: 0.16, sky: ['#a9a4d8', '#5a4a58', 0.85], sun: [[-14, 9, 3], 1.5, '#ffd9ae', 10] }
    s.stageLook(LATE); s.open(HALL)
    const hall = await s.place('hall-of-records'), [view] = dye(s, hall, { view: '#8d86c8' }), day = view.color.clone(), lamp = s.lamp('#ffb45e', 7, [1, 1.12, 0.35], 7), moon = s.lamp('#9fb4ff', 0, [-1.6, 2.6, 1.4], 8), drawer: Point = [1.35, 0.95, -2.95]
    const stand: Point = [1.15, 0, -2.25], desk: Point = [0.35, 0, 1.55], KNEEL: Point = [-2.05, 0, 1.0]
    const king = await s.actor('edward', [{ t: 0, at: [-1.4, 0, -2.4], face: 180, do: 'talk', rate: 0.9 }, { t: 4.4, at: [-1.4, 0, -2.4], do: 'walk' }, { t: 6.2, at: [0, 0, -2.4], do: 'talk', face: 180, rate: 1 }, { t: 8.6, at: [0, 0, -2.4] }, { t: 10, at: stand, face: 120 }, { t: 14.6, at: stand, face: 160 }, { t: 18.4, at: stand, face: 78, do: 'talk', rate: 0.4 }, { t: 22.6, at: stand, face: 60 }, ...go(24.4, 0.95, [stand, [1.9, 0, -0.8], [1.8, 0, 1.2], desk], 'walk', { face: 180 }), { t: 46, at: desk, face: 150, do: 'talk', rate: 0.3 }, { t: 50.6, at: desk, face: 180 }, { t: 89, at: desk, do: 'talk', rate: 0.3, face: 180 }, { t: 94.2, at: desk }, ...go(94.4, 1.25, [desk, [-1.5, 0, 1.8], KNEEL], 'walk', { face: 150 }), { t: WAY - 1.6, at: KNEEL, do: 'defeat', rate: 0.8, soft: 0.9, face: 150 }])
    unarmed(king)
    const bishop = await s.actor('bishop', [{ t: 0, at: [2.3, 0, 2.6], face: 200 }, ...go(25.4, 0.8, [[2.3, 0, 2.6], [2.3, 0, 0.4]], 'walk', { face: 250 }), { t: 84.6, at: [2.3, 0, 0.4], face: -70 }, { t: 92.6, at: [2.3, 0, 0.4], face: -104, soft: 1.4 }])
    const clerk = await s.actor('citizen', [{ t: 0, at: [2.15, 0, -2.2], face: -80 }, { t: 12.2, at: [2.15, 0, -2.2], face: -80, do: 'bow', rate: 0.35 }, { t: 19, at: [2.15, 0, -2.2], face: -60 }, ...go(23.4, 0.9, [[2.15, 0, -2.2], [2.75, 0, -1.3]], 'walk', { face: 200, do: 'defeat', rate: 0.6 })]); unarmed(clerk)
    clerk.body.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.set('#c9c2d4') } })
    s.look(king, bishop, 46, 50); s.look(bishop, king, 40, 44); s.look(bishop, king, 84.6, 90)
    // The officer, as Edward pictures him: he takes a letter from the snow, and hides it.
    const SEEN = 39.8, GONE = 46, ghost: Point = [-1.55, 0, -0.35], officer = await s.actor('officer', [{ t: 0, at: ghost, face: 74 }]), veil = halo('#8fa6ff', 3.4), glassy: THREE.MeshStandardMaterial[] = []
    officer.body.traverse((m) => { if (m instanceof THREE.Mesh) { const c = m.material = (m.material as THREE.MeshStandardMaterial).clone(); c.transparent = true; c.emissive = new THREE.Color('#5f78d8'); c.emissiveIntensity = 0.35; glassy.push(c) } }); unarmed(officer)
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.34), new THREE.MeshStandardMaterial({ color: '#7a4a2c', roughness: 0.7, transparent: true, emissive: '#3a2a50' })); glassy.push(pouch.material); veil.position.set(ghost[0], 1.1, ghost[2]); s.scene.add(pouch, veil)
    // The board of two boys, for a moment, behind the third letter. And the order, with his own name under it.
    const old = scratched(2.3); old.rotation.x = -Math.PI / 2; old.position.set(1.1, 1.75, 2.75); s.scene.add(old)
    const order = decree(); order.position.set(-0.19, DESK + 0.044, 0.375); s.scene.add(order)
    const horse = await s.place('carved-horse', [0.75, DESK, 0.62]), p = v(), q = v(), n = 230, hand = v()
    horse.scale.setScalar(1.15)
    // The letters rise out of the drawer, hang in the air all round him, and at last lie on the floor. Eight of them he
    // gathers with his own hands. The others go up as light.
    const held = (i: number) => { king.group.updateMatrixWorld(true); return p.set(0.13, 0.56 + i * 0.008, 0.42).applyMatrix4(king.group.matrixWorld) }, floor = (i: number) => q.set(-0.34 + 0.1 * (i % 4), 0.03, 0.52 + 0.13 * (i % 3)).applyMatrix4(king.group.matrixWorld)
    letters(s, n, (i, t, one) => {
      const born = 14.6 + (i / n) * 3.4, up = smooth(t, born, born + 2.2), a = i * 2.39996, r = 0.75 + 2.5 * Math.sqrt((i * 0.7548) % 1), down = smooth(t, 95 + ((i * 0.37) % 1) * 2, 98.4 + ((i * 0.37) % 1) * 2.4), drift = t < 66 ? t : 66 + (1 - Math.exp((66 - t) * 0.4)) / 0.4, slow = drift * 0.05
      let hx = Math.sin(a + slow) * r + 0.1, hz = Math.cos(a + slow) * r * 0.95 + 0.2
      const y = 0.6 + 2.5 * ((i * 0.733) % 1) + 0.07 * Math.sin(drift * 0.8 + i)
      // Around the desk the air stays free, so that nothing comes between him and what he reads.
      const ox = hx - 0.4, oz = hz - 1.05, wide = Math.hypot(ox, oz) || 1, free = Math.max(1, 1.15 / wide)
      hx = 0.4 + ox * lerp(1, free, smooth(t, 22, 27)); hz = 1.05 + oz * lerp(1, free, smooth(t, 22, 27))
      one.position.set(lerp(drawer[0], hx, up), lerp(drawer[1], y, up) + 0.7 * Math.sin(up * Math.PI), lerp(drawer[2], hz, up)); one.rotation.set(0.3 * Math.sin(drift * 0.7 + i) + a, a * 1.7 + drift * 0.12, 0.4 * Math.sin(drift * 0.5 + i * 2))
      one.scale.setScalar(up < 0.01 ? 1e-4 : 1)
      const k = i - 90
      if (down > 0) {
        if (k >= 0 && k < 8) { floor(k); one.position.set(lerp(one.position.x, q.x, down), lerp(one.position.y, q.y, down), lerp(one.position.z, q.z, down)); const mine = smooth(t, GATHER + 0.7 + k * 1.15, GATHER + 1.3 + k * 1.15); one.position.lerp(held(k), mine); one.position.y += 0.08 * Math.sin(mine * Math.PI) }
        else one.position.set(one.position.x + 0.3 * Math.sin(down * 9 + i) * (1 - down), lerp(one.position.y, 0.012 + (i % 9) * 0.002, down), one.position.z)
        const flat = smooth(down, 0.5, 1); one.rotation.x = lerp(one.rotation.x % TAU, -Math.PI / 2, flat); one.rotation.y *= 1 - flat
        if (k < 0 || k > 7) one.scale.setScalar(1 - smooth(t, LIGHT + r * 0.8, LIGHT + 1.2 + r * 0.8))
      }
      const read = READ.findIndex(([from, to], j) => i === 40 + j * 9 && t > from && t < to + 0.6)
      if (read >= 0) { const [from, to] = READ[read], near = during(t, from, to + 0.6, 1); king.group.updateMatrixWorld(true); p.set(-0.16, 1.3, 0.42).applyMatrix4(king.group.matrixWorld); one.position.lerp(p, near); one.rotation.set(lerp(one.rotation.x % TAU, -0.6, near), lerp(one.rotation.y % TAU, king.group.rotation.y + Math.PI, near), lerp(one.rotation.z, 0, near)) }
    })
    const LIGHT = 108.4, flecks = new Sparks(n, '#fff0c4', 0.055), rise = s.lamp('#ffe6b4', 0, [-1.6, 0.9, 0.0], 7); s.scene.add(flecks.object)
    s.on((t) => {
      const reads = READ.reduce((k, [from, to]) => Math.max(k, during(t, from + 0.4, to, 0.8)), 0), last = during(t, 61, 69, 0.8)
      king.group.updateMatrixWorld(true); reach(king, 'R', hand.set(-0.18, 1.22 + 0.006 * Math.sin(t * 23) * smooth(t, 60, 62), 0.4).applyMatrix4(king.group.matrixWorld), reads); king.bone('head')!.rotateX(0.24 * reads + 0.3 * during(t, 70, 83.6) + 0.34 * during(t, 88.4, 97.4) + 0.16 * last)
      reach(king, 'L', hand.set(0.62, DESK + 0.03, 1.02), last) // he holds on to the desk
      // With each letter it grows darker, until only the moon is left.
      const dim = (smooth(t, 27, 28.4) + smooth(t, 33.2, 34.6) + smooth(t, 53.4, 54.8)) / 3, out = smooth(t, 60.4, 62), warm = smooth(t, LIGHT, LIGHT + 3)
      lamp.intensity = 7 * (1 - 0.45 * dim) * (1 - out) * (0.94 + 0.06 * Math.sin(t * 12)); s.sun.intensity = 1.5 * (1 - 0.6 * dim - 0.36 * out); s.sky.intensity = 0.85 * (1 - 0.35 * dim - 0.2 * out); view.color.copy(day).lerp(TINT, 0.7 * dim + 0.25 * out); moon.intensity = 8 * out
      rise.intensity = 3.2 * warm
      snow.power.value = 0.9 * smooth(t, 27, 34) * (1 - smooth(t, 94, 100)); snow.time.value = t
      const seen = during(t, SEEN, GONE, 0.9), hide = smooth(t, 42.4, 44); officer.group.visible = pouch.visible = seen > 0.01; veil.material.opacity = 0.4 * seen; for (const m of glassy) m.opacity = 0.8 * seen
      if (seen > 0.01) { officer.group.updateMatrixWorld(true); pouch.position.set(0.2, 0.92, 0.04).applyMatrix4(officer.group.matrixWorld); pouch.rotation.y = officer.group.rotation.y; reach(officer, 'R', hand.set(lerp(-0.2, 0.24, hide), lerp(1.3, 1.06, hide), lerp(0.42, 0.12, hide)).applyMatrix4(officer.group.matrixWorld), 1); plea.position.copy(hand).y += 0.05; plea.rotation.set(-0.3, officer.group.rotation.y + 0.5, 0.2); officer.bone('head')!.rotateX(0.3 * hide) }
      plea.visible = seen > 0.01 && hide < 0.98; plea.material.opacity = seen
      old.material.opacity = 0.85 * during(t, 55, 57.6, 0.8)
      // The horse from the nursery, turned until the letter on its side catches the light. He puts it down with care.
      const up = during(t, 69.6, 84.2, 1.4), turn = smooth(t, 71.2, 73.2)
      p.set(-0.1, 1.24, 0.44).applyMatrix4(king.group.matrixWorld); horse.position.set(0.75, DESK, 0.62).lerp(p, up); horse.rotation.set(0, lerp(0.4, king.group.rotation.y + Math.PI * (1 - turn), up), 0)
      const both = during(t, 69, 85, 1.2)
      if (both > 0) { reach(king, 'L', hand.copy(horse.position).setY(horse.position.y - 0.02), both); reach(king, 'R', hand.copy(horse.position).add(v(0.05 * Math.sin(t * 1.3) * turn, 0.02 + 0.02 * turn, 0)), both * 0.9) }
      // One palm raised: not another word. Then he makes himself look at his own name.
      const palm = during(t, 86.8, 89.6, 0.5); if (palm) reach(king, 'L', hand.set(0.36, 1.32, 0.34).applyMatrix4(king.group.matrixWorld), palm)
      const point = during(t, 89.8, 94.4, 0.7); if (point) reach(king, 'R', hand.set(0.02, DESK + 0.05, 0.86), point)
      // He gathers them himself, one by one.
      if (t > WAY - 1) {
        king.group.updateMatrixWorld(true); reach(king, 'L', held(0), smooth(t, WAY - 1, WAY))
        const g = (t - GATHER) / 1.15, i = clamp(Math.floor(g), 0, 7), u = g - i, busy = g > 0 && g < 8 ? 1 : 0, far = floor(i).clone(), near = held(i).clone()
        reach(king, 'R', hand.copy(near).lerp(far, busy * Math.sin(clamp(u / 1.1, 0, 1) * Math.PI)), smooth(t, WAY - 1, WAY))
        king.bone('head')!.rotateX(-0.12 + 0.12 * busy * Math.sin(u * Math.PI) - 0.5 * smooth(t, LIGHT + 1, LIGHT + 4))
      }
      flecks.object.visible = t > LIGHT
      if (t > LIGHT) { for (let i = 0; i < n; i++) { const a = i * 2.39996 + 66 * 0.05 + 0.125, r = 0.75 + 2.5 * Math.sqrt((i * 0.7548) % 1), age = Math.max(0, t - LIGHT - 0.5 - r * 0.8), high = 0.03 + age * (0.28 + 0.3 * ((i * 0.37) % 1)); flecks.set(i, Math.sin(a) * r + 0.1 + 0.16 * Math.sin(age + i), high, Math.cos(a) * r * 0.95 + 0.2 + 0.16 * Math.cos(age * 0.8 + i), age > 0 ? Math.min(1, age * 2) * (0.75 + 0.25 * Math.sin(t * 3 + i)) : 0) } flecks.flush() }
    })
    const plea = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.235), new THREE.MeshStandardMaterial({ color: '#f0dfbd', side: THREE.DoubleSide, transparent: true, emissive: '#8a7a5a' })); s.scene.add(plea)
    const TINT = new THREE.Color('#10142e'), snow = flurry(260, [7, 3.6, 7], [0, 1.7, 0.2], '#ffffff', 0.035, [0.12, -0.4, 0.05]); s.scene.add(snow.object)
    s.shots = film([
      [0, 46, [0.75, 1.5, -0.6], [-1.5, 1.4, -2.35], [1.5, 1.55, -0.7], [0.1, 1.45, -2.4]],
      [10, 46, [0.2, 1.5, -0.3], [1.7, 1.3, -2.4], [0.4, 1.5, -0.6]],
      [14.4, 58, [0.2, 1.5, 1.6], [1, 1.5, -2], [-0.6, 1.9, 2.6], [0.7, 1.6, -1.2]],
      [18.6, 42, [2.7, 1.6, -1.3], [1.2, 1.5, -2.2], [2.5, 1.6, -1.4]],
      [24, 52, [-1.6, 1.65, 0.4], [1.6, 1.4, -0.6], [-0.8, 1.55, 0.3], [0.4, 1.4, 1.4]],
      [32.4, 44, [-0.55, 1.6, 0.35], [0.32, 1.45, 1.5], [-0.35, 1.6, 0.45]],
      [39, 44, [0.55, 1.5, 1.0], [-1.5, 1.2, -0.35], [0.1, 1.42, 0.65]],
      [46, 40, [1.05, 1.6, 0.35], [0.38, 1.48, 1.55], [0.95, 1.56, 0.45]],
      [52.4, 46, [-0.5, 1.6, 0.05], [0.5, 1.5, 1.6], [-0.3, 1.58, 0.2]],
      [59.4, 40, [0.95, 1.58, 0.1], [0.32, 1.42, 1.5], [0.66, 1.52, 0.5]],
      [69.4, 38, [0.55, 1.5, 0.45], [0.3, 1.3, 1.4], [0.42, 1.42, 0.68], [0.3, 1.26, 1.3]],
      [84.4, 44, [0.1, 1.6, -0.9], [1.6, 1.5, 0.75], [0.3, 1.6, -0.8]],
      [89, 38, [0.72, 1.62, 0.35], [0.36, 1.46, 1.55], [0.66, 1.58, 0.42]],
      [92.4, 34, [-0.17, 1.52, 0.56], [-0.19, DESK, 0.39], [-0.18, 1.36, 0.5]],
      [94.5, 50, [-1.9, 1.5, -1.3], [-0.5, 1.2, 1.7], [-1.7, 1.15, -1.0], [-1.95, 0.9, 1.1]],
      [WAY + 0.4, 46, [-1.05, 0.6, 0.0], [-1.95, 0.42, 1.0], [-1.2, 0.52, -0.05]],
      [105, 36, [-1.45, 1.0, -0.1], [-2.02, 0.94, 0.95], [-1.55, 1.0, 0.05]],
      [109, 50, [-1.3, 1.05, -0.7], [-2.0, 0.9, 0.9], [0.4, 2.5, -2.3], [-1.6, 1.2, 0.9]],
    ])
  },
}
/** The order that sent forty wagons north, with a name under it that everyone can read. */
function decree() {
  const c = document.createElement('canvas'); c.width = 380; c.height = 512
  const g = c.getContext('2d')!; g.fillStyle = '#f3e3c0'; g.fillRect(0, 0, 380, 512); g.strokeStyle = '#b08d4a'; g.lineWidth = 5; g.strokeRect(16, 16, 348, 480)
  g.fillStyle = '#4a3420'; g.textAlign = 'center'; g.font = '700 25px "Cinzel", Georgia, serif'; g.fillText('BY ORDER OF THE KING', 190, 66)
  g.font = 'italic 22px Georgia, serif'; for (const [i, line] of ['All grain of Blackthorn', 'is to be brought', 'to Whitehaven.'].entries()) g.fillText(line, 190, 120 + i * 32)
  g.fillStyle = '#4a342055'; for (let i = 0; i < 5; i++) g.fillRect(50, 218 + i * 18, 280 - ((i * 53) % 90), 4)
  g.fillStyle = '#1d1440'; g.font = 'italic 700 64px "Segoe Script", "Brush Script MT", Georgia, serif'; g.save(); g.translate(150, 390); g.rotate(-0.07); g.fillText('Edward', 0, 0); g.restore(); g.strokeStyle = '#1d1440'; g.lineWidth = 3; g.beginPath(); g.moveTo(46, 414); g.bezierCurveTo(130, 398, 210, 414, 262, 392); g.stroke()
  g.fillStyle = '#a8202c'; g.beginPath(); g.arc(306, 430, 34, 0, TAU); g.fill(); g.strokeStyle = '#ffb0a0'; g.lineWidth = 3; g.beginPath(); g.arc(306, 430, 23, 0, TAU); g.stroke()
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.364).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.12 })); m.receiveShadow = true
  return m
}

// ---------------------------------------------------------------- W5

/** The board among the stars, where the present day is. */
export const BOARD = { ground: [-5.2, 5.2, -2.6, 5.2] as [number, number, number, number], wide: 4, high: 9, far: 11 }
/** Soldiers of one side who come into being where they are to stand, one after another. */
export async function muster(s: Stage, who: [string, Point, number][], face: number, color: string, from: number) {
  const sparks = new Sparks(who.length * 14, color, 0.09); s.scene.add(sparks.object)
  const all = []
  for (const [i, [name, at, size]] of who.entries()) {
    const a = await s.actor(name, [{ t: 0, at, face }], size), t0 = from + i * 0.85; all.push(a)
    s.on((t) => {
      const k = smooth(t, t0, t0 + 0.8); a.group.visible = k > 0.02; a.group.scale.setScalar(size * (0.7 + 0.3 * k)); a.group.position.y = at[1] + 0.5 * (1 - k)
      for (let j = 0; j < 14; j++) { const q = j / 14 * TAU + t * 2, up = (t - t0) * 1.3 - (j % 5) * 0.16; sparks.set(i * 14 + j, at[0] + Math.cos(q) * 0.45, at[1] + Math.max(0, up), at[2] + Math.sin(q) * 0.45, up > 0 && up < 2 ? 1 - up / 2 : 0) }
    })
  }
  s.on(() => sparks.flush())
  return all
}
const tonight: Scene = {
  id: 'w5', title: 'Tonight', seconds: 64, light: '#ffe0a0',
  lines: [
    { from: 2, to: 8, at: 'top', text: 'And so, after all those years, they were to play again.' },
    { from: 14.6, to: 18.4, who: 'Edward', at: 'speech', text: 'I know what I did to him.' },
    { from: 19.2, to: 24.6, who: 'Eleanor', at: 'speech', text: 'Then win, and spend your life mending it.' },
    { from: 27, to: 30.6, who: 'Alice', at: 'speech', text: 'William, he is looking at us!' },
    { from: 32.4, to: 36.4, who: 'Edward', at: 'speech', text: 'I promised you.' },
    { from: 46.6, to: 50.4, who: 'Roland', at: 'speech', text: 'For William and Alice.' },
    { from: 55.6, to: 62.6, at: 'bottom', text: 'Can a man mend what he has broken? Stand with him, and see.' },
  ],
  needs: [...TRIAL, 'eleanor', 'margaret', 'roland', 'anne', 'bishop', 'citizen', 'carved-horse', 'youngrichard'],
  async build(s) {
    const DAWN: Look = { ...STARS, sky: ['#d9c4ff', '#6a4470', 0.95], sun: [[-9, 8, 7], 3, '#ffd49a', 12] }
    s.stageLook(DAWN); s.open(BOARD)
    const { board, sky } = await trial(s, 'w'), spot: Point = [-2.2, 0, 0.8], near: Point = [-1.35, 0, -2.15]
    const old = scratched(11.2); old.position.y = 0.02; s.scene.add(old)
    const will = await s.actor('william', [{ t: 0, at: CAGE.left, face: -20 }, ...go(25.4, 0.7, [CAGE.left, [-0.42, 0.56, -3.5]], 'walk', { face: -30 })], 1.12), alice = await s.actor('alice', [{ t: 0, at: CAGE.right, face: -30 }, { t: 26.6, at: CAGE.right, do: 'talk', rate: 1 }, { t: 30.8, at: CAGE.right }], 1.12)
    const king = await s.actor('edward', [{ t: 0, at: spot, face: 90, do: 'defeat', from: 2.15, rate: 0 }, { t: 8.6, at: spot, soft: 1.4 }, { t: 14.4, at: spot, do: 'talk', rate: 0.5 }, { t: 18.6, at: spot, face: 100 }, ...go(25.6, 1.35, [spot, near], 'walk', { face: 146 }), { t: 32.2, at: near, do: 'talk', rate: 0.3 }, { t: 36.6, at: near }, ...go(39, 1.2, [near, spot], 'walk', { face: 90 }), { t: 52.4, at: spot, face: 20 }]); unarmed(king)
    const eleanor = await s.actor('eleanor', [{ t: 0, at: [-3.3, 0, 1.4], face: 80 }, { t: 19, at: [-3.3, 0, 1.4], face: 118, do: 'talk', rate: 0.6 }, { t: 24.8, at: [-3.3, 0, 1.4], face: 100 }])
    const richard = await s.actor('richard', [{ t: 0, at: [3.4, 0, 0.6], face: -90 }]), boy = await s.actor('youngrichard', [{ t: 0, at: [3.4, 0, 0.6], face: -90 }]); unarmed(boy)
    const margaret = await s.actor('margaret', [{ t: 0, at: [4.3, 0, -0.4], face: -88 }]); s.on(() => { margaret.group.visible = richard.group.visible }) // she is not in what he remembers
    s.look(king, richard, 10, 18.4); s.look(king, eleanor, 19, 24.8); s.look(eleanor, king, 12, 25); s.look(king, will, 26, 38.4); s.look(will, king, 25, 1e9); s.look(alice, will, 26.4, 28.6); s.look(alice, king, 29.4, 1e9); s.look(king, [0.4, 1.6, 7], 53, 1e9)
    remember(s, richard, boy, 11.6, 14.6)
    // The horse goes inside his cloak, over his heart.
    const horse = await s.place('carved-horse'), p = v(), glass = halo('#ffd9a0', 0.9); s.scene.add(glass)
    s.on((t) => {
      king.group.updateMatrixWorld(true); const put = smooth(t, 5, 7.4)
      p.set(lerp(-0.12, 0.05, put), lerp(0.86, 1.02, put), lerp(0.5, 0.3, put)).applyMatrix4(king.group.matrixWorld); horse.position.copy(p); horse.rotation.y = king.group.rotation.y; horse.visible = t < 7.6
      reach(king, 'R', p.add(v(0, -0.02, 0)), 1 - smooth(t, 7.6, 8.8)); if (t < 6) king.bone('head')!.rotateX(0.3 * (1 - smooth(t, 4.6, 6)))
      // One hand on the glass, and one on the air before it.
      const k = during(t, 27.6, 38.6, 1); p.set(-0.62, 1.32, -3.12); reach(will, 'R', p, smooth(t, 26.6, 27.6)); glass.position.copy(p); glass.material.opacity = 0.55 * smooth(t, 30, 31.4) * (1 - smooth(t, 37, 39)); reach(king, 'L', p.set(-0.85, 1.42, -2.62), k)
      old.material.opacity = 0.55 * during(t, 1.4, 9, 1.8) + 0.3 * during(t, 50, 70, 2); board.build(1); sky.dark.value = 0
    })
    const guard = await muster(s, [['roland', [-3.4, 0, -0.5], 1], ['anne', [-4.2, 0, 2.4], 1], ['bishop', [-4.6, 0, 0.4], 1], ['citizen', [-4.4, 0, -1.6], 1], ['citizen', [-5.1, 0, 1.4], 1], ['citizen', [-5.2, 0, -0.6], 1], ['citizen', [-3.6, 0, 3.4], 1], ['citizen', [-4.9, 0, 3.3], 1]], 90, '#ffcf6a', 37.6)
    s.look(guard[0], king, 45.6, 51); s.look(guard[1], will, 44, 50); s.on((t) => wave(guard[1], 'L', t, during(t, 45, 48)))
    const morning = s.lamp('#ffcf7a', 0, [-4.4, 2.6, 2.6], 9); s.on((t) => { morning.intensity = 10 + 26 * smooth(t, 38, 46) })
    s.shots = [
      { t: 0, pos: [0, 7.4, 6.4], pos2: [-0.8, 2, 3.8], look: [0, 0, 0], look2: [-2.2, 0.9, 0.7], fov: 52, ease: true },
      { t: 9, pos: [-3.4, 1.9, -0.1], pos2: [-3, 1.85, 0], look: [3.2, 1.2, 0.7], fov: 34 },
      { t: 14.3, pos: [-0.7, 1.6, 1.9], pos2: [-0.85, 1.6, 1.8], look: [-2.5, 1.48, 0.9], fov: 40 },
      { t: 25, pos: [1.5, 1.8, -1.2], pos2: [1.0, 1.7, -1.5], look: [-0.5, 1.4, -3.2], fov: 48 },
      { t: 31.6, pos: [0.25, 1.62, -1.7], pos2: [0.1, 1.6, -1.8], look: [-0.95, 1.42, -2.7], fov: 48 },
      { t: 37.4, pos: [1, 1.6, 4.6], pos2: [0.4, 1.9, 5.4], look: [-3.6, 1.2, 0.6], fov: 52 },
      { t: 45.4, pos: [-1.9, 1.7, -1.7], pos2: [-2, 1.68, -1.5], look: [-3.6, 1.45, -0.2], fov: 46 },
      { t: 51.6, pos: [-0.6, 1.7, 4.4], pos2: [-1.5, 1.66, 3.3], look: [-2.3, 1.45, 0.7], look2: [-2.75, 1.45, 0.6], fov: 42, ease: true },
    ]
  },
}

export const EDWARD: Scene[] = [princes, order, promised, found, tonight]
