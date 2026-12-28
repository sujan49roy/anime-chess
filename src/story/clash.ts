import * as THREE from 'three'
import type { Actor, Point, Step } from './actor'
import { bolt, Fire, halo, heavens, ring, shaft, Sparks, speed, Splinters, squares } from './effects'
import { reach } from './hands'
import { HEAVENS, type Scene } from './scenes'
import { scratched } from './props'
import { cards } from './script'

/**
 * The last scene before the match. The whole board from above, both armies on it, and the children behind it. Swords
 * are raised, the lines ride at each other, and time slows down before the kings meet: his eyes, his eyes, and the
 * old stone with their first board. The camera falls into the light of the blow, which carries it on into the chess
 * universe (see `breach.ts`).
 */

const { smoothstep: smooth, lerp } = THREE.MathUtils
/** Begin and end of each stretch of the ride, and how far from the middle the first horse is at both. Every stretch has its own camera. */
interface Leg { t: number; until: number; from: number; to: number; who: 'w' | 'b' | 'both' }
/** When the blades meet, and when the light of it begins to take the picture over. */
export const BLOW = 40.2, TAKEN = 40.7
const RAISE = 8.4, LINES = 11.4, DARK = 15, MOTHER = 18, CAGED = 20.4, BOTH = 23, GO = 25.6, HOOVES = 27.4, NIGHT = 28.4, EYES = 30.2, OTHER = 30.95, OPEN = 31.7, SLOW = 32.5, HERS = 34.3, STONE = 36.1, LAST = 38.7, HIT = BLOW, NEAR = 1.3, END = 41.4
/** Where the first board lies while it is seen, and where the children wait. */
const OLD: Point = [0, 34, 46], PRISON: Point = [0, 1.6, -25]
/** The time that manes, cloth and hooves live in: it all but stops before the blow. */
const lived = (t: number) => (t < SLOW ? t : SLOW + (t - SLOW) * 0.24)
const LEGS: Leg[] = [
  { t: GO, until: HOOVES, from: 18.5, to: 7.5, who: 'w' }, { t: HOOVES, until: NIGHT, from: 13, to: 6.6, who: 'w' }, { t: NIGHT, until: EYES, from: 18.5, to: 7.5, who: 'b' },
  { t: EYES, until: OTHER, from: 10, to: 5.4, who: 'w' }, { t: OTHER, until: OPEN, from: 10, to: 5.4, who: 'b' }, { t: OPEN, until: SLOW, from: 9.4, to: 5.4, who: 'both' },
  { t: SLOW, until: HERS, from: 5.4, to: 4.9, who: 'w' }, { t: HERS, until: STONE, from: 5.4, to: 4.9, who: 'b' }, { t: STONE, until: LAST, from: 4.9, to: 4.6, who: 'both' }, { t: LAST, until: HIT, from: 4.6, to: NEAR, who: 'both' },
]
const leg = (t: number) => LEGS.find((l) => t >= l.t && t < l.until)
/** How far from the middle the first horse is. */
const far = (t: number) => { const l = leg(t); return l ? lerp(l.from, l.to, (t - l.t) / (l.until - l.t)) : t < GO ? 14.6 : NEAR }

export const clash: Scene = {
  id: 'clash', title: 'The clash', seconds: END, light: '#ffffff', lines: cards(END, [
    [1.4, null, 'One board. Two promises. Everything they could not undo.'],
    [33.2, null, 'Long ago, two boys had sworn it on a stone.'],
  ]),
  needs: ['astral-crown', 'crystal-cage', 'william', 'alice', 'edward', 'eleanor', 'richard', 'margaret', 'roland', 'anne', 'rider', 'citizen', 'horse-white', 'horse-black'],
  async build(s) {
    s.stageLook({ exposure: 1.06, env: 0.24, sky: ['#a99cf0', '#4b3560', 0.75], sun: [[-9, 16, 12], 2.4, '#ffe0b0', 22], background: '#0d0a2a' })
    const sky = heavens(...HEAVENS.all), board = squares(5)
    board.build(1); s.scene.add(sky.group, board.group)
    const crown = await s.place('astral-crown', [0, 10, -9]); crown.scale.setScalar(3)
    const above = halo('#ffd27a', 16); above.position.set(0, 10.6, -9.5); s.scene.add(above)
    // Each side has its own weather behind it.
    const storms = ([['#ffb04a', -40], ['#8a3dff', 40]] as const).map(([color, x]) => { const h = halo(color, 74); h.position.set(x, 9, -40); s.scene.add(h); return h })
    // The children wait far behind the board, out of reach of all of it.
    const cage = await s.place('crystal-cage', PRISON), glow = halo('#b9a2ff', 9), warm = s.lamp('#ffd9b0', 0, [PRISON[0], PRISON[1] + 3.4, PRISON[2] + 2.4], 9), inside = [cage, glow] as THREE.Object3D[]; cage.scale.setScalar(2); glow.position.set(PRISON[0], PRISON[1] + 2, PRISON[2] - 1.6); s.scene.add(glow)
    for (const [name, x, face] of [['william', -0.5, 24], ['alice', 0.5, 6]] as const) inside.push((await s.actor(name, [{ t: 0, at: [PRISON[0] + x, PRISON[1] + 0.8, PRISON[2] + 0.12], face }], 1.66)).group)
    // The stone at the river, and a pebble and a piece of slate that move towards each other.
    const rock = new THREE.Group(), slab = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, 0.5, 11, 1), new THREE.MeshStandardMaterial({ color: '#585366', roughness: 0.95, flatShading: true })), carved = scratched(1.62, '#ffdf9a'), stones: THREE.Mesh[] = []
    slab.position.y = -0.25; carved.position.y = 0.006; carved.material.opacity = 0.95; rock.add(slab, carved); rock.position.set(...OLD); s.scene.add(rock)
    const pebble = new THREE.SphereGeometry(0.075, 16, 10).scale(1, 0.62, 1), at = (file: number, row: number) => [(file - 3.5) * 0.193, 0.045, (row - 3.5) * 0.193] as Point
    for (const [side, file, row] of [[0, 2, 3], [1, 5, 4], [0, 1, 6], [0, 0, 1], [0, 2, 1], [1, 6, 6], [1, 7, 2], [1, 5, 1]] as const) { const m = new THREE.Mesh(pebble, new THREE.MeshStandardMaterial({ color: side ? '#3d3550' : '#f7efe0', roughness: 0.5 })); m.position.set(...at(file, row)); if (stones.length > 1) m.scale.setScalar(0.8); m.castShadow = true; rock.add(m); stones.push(m) }
    const ember = s.lamp('#ffc27a', 0, [OLD[0] - 1.6, OLD[1] + 1.8, OLD[2] + 1.2], 6)
    // Eleanor's light runs through the ranks as thin lines of gold.
    const threads = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.075).rotateX(-Math.PI / 2).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#ffcf6a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.position.set(-12.6, 0.03, -4 + i * 1.05); m.rotation.y = Math.PI; s.scene.add(m); return m })

    // [who, on what, how far behind the first of the line, how far to the side]
    const white = [['roland', 'horse-white', 0.8, -0.9], ['anne', 'horse-white', 1.7, -2.7], ['citizen', '', 3.4, 2.2], ['citizen', '', 3.9, -0.5], ['citizen', '', 4.4, -3.4]] as const
    const black = [['rider', 'horse-black', 0.8, -0.9], ['rider', 'horse-black', 1.7, -2.7], ['rider', '', 3.6, 0.7], ['rider', '', 4.2, 3.5]] as const
    /** The whole way of one of them: where it waits, and then every stretch of the ride. */
    const ride = (side: -1 | 1, back: number, z: number, wait: Step, how: string): Step[] => {
      const steps = [wait]
      for (const l of LEGS) steps.push({ t: l.t, at: [side * (l.from + back), 0, z], face: -side * 90, do: how, from: back * 0.3 + (l.t >= SLOW ? 0.14 : 0), rate: l.t >= SLOW ? 0.24 : 1, cut: true }, { t: l.until, at: [side * (l.to + back), 0, z], face: -side * 90, do: how, rate: 0.02 })
      return steps
    }
    const riders: { horse: Actor; who: Actor; side: -1 | 1; king: boolean; phase: number }[] = [], sides: [Actor, -1 | 1][] = []
    const mount = async (name: string, side: -1 | 1, back: number, z: number, wait: Step) => {
      const from = s.actors.length, horse = await s.rider(name, side < 0 ? 'horse-white' : 'horse-black', ride(side, back, z, wait, 'gallop')), who = s.actors[from + 1]
      sides.push([horse, side], [who, side]); riders.push({ horse, who, side, king: name === 'edward' || name === 'richard', phase: back * 0.3 })
      return who
    }
    const line = async (who: readonly (readonly [string, string, number, number])[], side: -1 | 1) => {
      for (const [name, horse, back, z] of who) {
        const wait: Step = { t: 0, at: [side * (15.5 + back * 0.55), 0, z], face: -side * 90 }
        if (horse) await mount(name, side, back, z, wait); else sides.push([await s.actor(name, ride(side, back, z, wait, name === 'citizen' ? 'walk' : 'run')), side])
      }
    }
    await line(white, -1); await line(black, 1)
    // Both kings and both queens ride with their lines, and are there when the lines meet.
    const edward = await mount('edward', -1, 0.3, 2.6, { t: 0, at: [-13.5, 0, -0.75], face: 112 }); const eleanor = await mount('eleanor', -1, 0.1, 0.9, { t: 0, at: [-14.2, 0, 0.95], face: 118 })
    const richard = await mount('richard', 1, 0.3, 2.6, { t: 0, at: [13.5, 0, -0.75], face: -112 }); const margaret = await mount('margaret', 1, 0.1, 0.9, { t: 0, at: [14.2, 0, 0.95], face: -118 })

    // They ride with the horse: they lean into the gallop, rise with every stride, and cloth and hair fly behind.
    const p = new THREE.Vector3(), loose = riders.map(({ who }) => { const all: [THREE.Object3D, number, number][] = []; who.body.traverse((o) => { const m = /^(cape|hair)(\d)(?:_(\d))?$/.exec(o.name); if (m) all.push(m[1] === 'cape' ? [o, +m[3], +m[2]] : [o, +m[2], 2]) }); return all })
    const hand = (r: (typeof riders)[number], x: number, y: number, z: number, k: number) => { r.horse.group.updateMatrixWorld(true); reach(r.who, 'R', p.set(x, y, z).applyMatrix4(r.horse.group.matrixWorld), k) }
    s.on((t) => {
      const riding = t >= GO, now = lived(t), slow = smooth(t, SLOW - 0.1, SLOW + 0.25), beat = 0.56
      for (const [i, r] of riders.entries()) {
        if (!r.horse.group.visible) continue
        const own = r.who === edward ? RAISE + 1.1 : r.who === richard ? DARK + 1.1 : -1, up = own < 0 || riding ? 0 : smooth(t, own - 0.3, own + 0.6), rear = r.king && !riding ? smooth(t, own, own + 0.5) * (1 - smooth(t, own + 0.75, own + 1.35)) : 0
        // The kings' horses rise before the charge.
        r.horse.group.rotation.order = 'YXZ'; r.horse.group.rotation.x = -0.62 * rear; r.horse.group.position.y = 0.5 * rear
        if (rear > 0) for (const [b, a] of [['frontUpperL', -0.9], ['frontUpperR', -0.6], ['frontLowerL', 1.3], ['frontLowerR', 1.1], ['neck', -0.25]] as const) r.horse.bone(b)?.rotateX(a * rear)
        const w = (now / beat + r.phase) * Math.PI * 2, wind = riding ? 1 - 0.35 * slow : 0.16 + 0.5 * rear
        if (riding) { r.who.group.position.y += 0.045 * Math.sin(w); r.who.bone('spine')!.rotateX(0.2 + 0.07 * Math.sin(w + 0.8)); r.who.bone('chest')!.rotateX(0.1 + 0.05 * Math.sin(w + 0.4)); r.who.bone('head')!.rotateX(-0.36 - 0.06 * Math.sin(w + 0.4)) } else if (rear) { r.who.bone('spine')!.rotateX(0.35 * rear) }
        for (const [o, link, of] of loose[i]) { const q = now * 13 - link * 1.1 + of * 0.7; o.rotateX(wind * ((link ? 0.16 : 0.42) + 0.17 * Math.sin(q))); o.rotateZ(wind * 0.1 * Math.sin(q * 0.7 + of)) }
        if (r.who === eleanor && !riding) { hand(r, -0.4, 2.75, 0.45, smooth(t, LINES + 0.3, LINES + 1.2)); r.who.bone('head')!.rotateX(-0.1) }
        if (r.who === margaret && t < GO) r.who.bone('head')!.rotateY(-0.35 * smooth(t, MOTHER + 0.5, MOTHER + 1.2) * (1 - smooth(t, CAGED + 2, BOTH + 0.6)))
        // The sword goes up, forward, and down on the other.
        if (r.king) {
          const strike = smooth(t, HIT - 0.5, HIT), high = riding ? 1 : up
          hand(r, lerp(-0.42, 0.12, strike), lerp(2.85, 2.35, strike) + (riding ? 0.05 * Math.sin(w) : 0), lerp(0.25, 1.0, Math.max(strike, riding ? 0.35 : 0)), high)
          const blade = r.who.bone('weapon'); if (blade && strike) blade.rotateX(0.5 * strike)
        }
      }
    })

    // White burns gold; Black burns crimson, and violet lightning walks with it.
    const lit = { from: 0 }, trail = (who: typeof white | typeof black, side: -1 | 1) => (i: number, t: number, out: THREE.Vector3) => {
      const [, , back, z] = who[i % who.length], twin = i >= who.length ? 0.3 : -0.3
      if (t < GO) { out.set(side * (16.6 + (i % 3) * 0.4), 0, (i - who.length + 0.5) * 1.15); return lit.from === 0 }
      out.set(side * (far(t) + back + 0.7), 0.1, z + twin); return t >= lit.from && t < HIT
    }
    const gold = new Fire(460, '#fff0b0', '#ff9a2a', trail(white, -1), white.length * 2), red = new Fire(460, '#ff9a6a', '#d81f3c', trail(black, 1), black.length * 2)
    // Dust that the hooves throw up, and splinters of the squares they break.
    const dust = new Sparks(150, '#d9cbe6', 0.42), chips: ConstructorParameters<typeof Splinters>[0] = []
    const wild = (i: number) => (Math.sin(i * 127.1) * 43758.5) % 1
    for (const l of LEGS) if (l.until <= SLOW) for (const side of l.who === 'both' ? [-1, 1] : [l.who === 'w' ? -1 : 1]) for (let i = 0; i < 26; i++) { const t = l.t + ((i + 0.5) / 26) * (l.until - l.t); chips.push({ t, at: [side * (far(t) + 0.6 + wild(i)), 0, [2.6, 0.9, -0.9, 2.4][i % 4] + 0.4 * wild(i + 9)], go: [-side * (1.5 + 2 * Math.abs(wild(i + 3))), 1.6 + 2 * Math.abs(wild(i + 5)), 1.6 * wild(i + 7)], size: 0.05 + 0.09 * Math.abs(wild(i + 11)), turn: 9 * wild(i + 13) }) }
    for (let i = 0; i < 90; i++) { const a = i * 2.39996, r = 0.3 + 1.6 * Math.abs(wild(i)); chips.push({ t: HIT, at: [Math.cos(a) * r, 0, 1.8 + Math.sin(a) * r], go: [Math.cos(a) * (2 + 5 * Math.abs(wild(i + 1))), 3 + 6 * Math.abs(wild(i + 2)), Math.sin(a) * (2 + 4 * Math.abs(wild(i + 4)))], size: 0.08 + 0.26 * Math.abs(wild(i + 6)), turn: 8 * wild(i + 8) }) }
    const splinters = new Splinters(chips), lines = speed(), flat = ring('#ffe2a0'), upright = ring('#ffffff', false)
    upright.object.position.set(0, 2.3, 2.6); flat.object.position.set(0, 0.06, 1.8); s.scene.add(dust.object, splinters.object, lines.object, flat.object, upright.object)

    const strikes = [[DARK + 0.3, 17, -4], [DARK + 1.15, 16.5, 3.4], [DARK + 1.9, 18, -1.5], [GO + 0.9, 4, -8], [NIGHT + 0.5, 9, -6.5], [NIGHT + 1.2, 12, 5], [OPEN + 0.3, 5, -6], [LAST + 0.6, 2.4, -4.2], [HIT, 0, 2.2], [5.2, 21, -12], [BOTH + 1, 18, -9]].map(([t, x, z], i) => ({ t, bolt: bolt([x, 0, z], 15, i === 8 ? '#ffd9a0' : '#a25cff', i + 1), x, z }))
    const beams = [[RAISE + 0.8, -17, -4], [RAISE + 1.6, -17.4, 4.4], [GO + 1.1, -10, -6.5], [OPEN + 0.6, -6.4, -6], [LAST + 0.9, -2.8, -4.4], [LINES + 1.6, -18, -2.5]].map(([t, x, z]) => { const g = halo('#ffcf6a', 7), up = shaft(1.5, 0.7, 24, '#ffc45a'); g.position.set(x, 0.4, z); up.object.position.set(x, -0.5, z); s.scene.add(g, up.object); return { t, x, z, g, up } })
    s.scene.add(gold.object, red.object, ...strikes.map((k) => k.bolt.object))
    const spark = new Sparks(200, '#ffe9b8', 0.05), burst = halo('#fff2d0', 1), left = s.lamp('#ffb24a', 0, [-15, 1.6, 2], 13), right = s.lamp('#b05cff', 0, [15, 2.4, 2], 15), mid = s.lamp('#fff0cc', 0, [0, 2, 2], 18)
    burst.position.set(0, 2.4, 2.6); s.scene.add(spark.object, burst)
    const pulse = (t: number, at: number) => (t < at ? 0 : Math.exp(-(t - at) * 5.5) * (0.65 + 0.35 * Math.cos((t - at) * 46)))
    s.on((t) => {
      const l = leg(t), x = far(t), after = t - HIT; lit.from = l ? (l.t >= SLOW ? OPEN : l.t) : t < GO ? 0 : OPEN
      sky.time.value = t; crown.rotation.y = t * 0.3; above.material.opacity = 0.4 + 0.12 * Math.sin(t * 3)
      // Only those in the picture are drawn.
      const seen = l?.who ?? (t < RAISE ? 'both' : t < DARK ? 'w' : t < CAGED ? 'b' : 'both')
      // What belongs to one shot only.
      const caged = t < RAISE || (t >= CAGED && t < SLOW), stone = t >= STONE && t < LAST; for (const o of inside) o.visible = caged; warm.intensity = t >= CAGED && t < BOTH ? 20 : 0; glow.material.opacity = 0.42 + 0.08 * Math.sin(t * 2); rock.visible = stone; ember.intensity = stone ? 12 : 0; board.group.visible = !stone
      if (stone) { const k = smooth(t, STONE + 0.2, LAST - 0.1); stones[0].position.set(...at(lerp(2, 3.28, k), lerp(3, 3.5, k))); stones[1].position.set(...at(lerp(5, 3.74, k), lerp(4, 3.5, k))) }
      storms.forEach((h, i) => { h.material.opacity = 0.34 + 0.05 * Math.sin(t * 1.3 + i * 2) })
      threads.forEach((m, i) => { const run = smooth(t, LINES + 0.7 + i * 0.09, LINES + 2.1 + i * 0.09); m.visible = t > LINES && t < DARK; m.scale.x = Math.max(0.001, run * 8); m.material.opacity = 0.9 * run * (0.75 + 0.25 * Math.sin(t * 7 + i)) })
      for (const [a, side] of sides) a.group.visible = !stone && (t < CAGED || t >= BOTH) && (seen === 'both' || (seen === 'w') === (side < 0))
      gold.object.visible = !stone && seen !== 'b'; red.object.visible = !stone && seen !== 'w'
      if (gold.object.visible) gold.burn(t, smooth(t, 0.2, 1)); if (red.object.visible) red.burn(t, smooth(t, 0.6, 1.4))
      let flash = 0
      for (const k of strikes) { const on = pulse(t, k.t); k.bolt.show(on); flash = Math.max(flash, on) }
      for (const k of beams) { const on = pulse(t, k.t) * 0.9; k.g.material.opacity = on; k.up.power.value = on * 1.3; k.up.time.value = t * 9; k.g.visible = k.up.object.visible = on > 0.02 }
      left.position.x = -x; right.position.x = x; left.intensity = (t >= SLOW && t < LAST ? 13 : 26) + 7 * Math.sin(t * 17) * Math.sin(t * 7); right.intensity = 18 + 90 * flash
      s.sky.intensity = 0.75 + 0.7 * flash
      for (let i = 0; i < 150; i++) {
        const u = (lived(t) * 1.5 + i * 0.618) % 1, born = t < SLOW ? t - u / 1.5 : t, side = seen === 'both' ? (i % 2 ? 1 : -1) : seen === 'w' ? -1 : 1, on = born >= lit.from && t >= GO && t < HIT && !stone ? 1 : 0, z = [2.6, 0.9, -0.9, -2.7][(i >> 1) % 4]
        dust.set(i, side * (far(born) + 0.9 + 0.8 * wild(i)), 0.1 + 0.8 * u, z + 0.5 * wild(i + 5), on * 0.7 * (1 - u) * smooth(u, 0, 0.15) * (0.6 + u))
      }
      dust.flush(); splinters.fly(t)
      // Lines of speed, and the one drawn picture of the blow.
      const still = smooth(t, SLOW - 0.15, SLOW + 0.1)
      lines.time.value = t; lines.way.value = seen === 'b' ? -1 : 1
      lines.rush.value = (l && l.until <= EYES ? 0.55 * smooth(t, l.t, l.t + 0.3) : 0) + (l?.t === EYES || l?.t === OTHER ? 1 : 0)
      lines.burst.value = l?.t === OPEN ? 0.55 * (1 - still) : after > 0 ? Math.max(0, 1 - after * 1.4) : 0
      lines.ink.value = after >= 0.06 && after < 0.2 ? 1 : 0
      s.shake = l && l.until <= SLOW ? (l.t === HOOVES ? 0.075 : l.t === EYES || l.t === OTHER ? 0.03 : 0.04) * (1 - 0.8 * still) : after > 0 ? 0.32 * Math.exp(-after * 3.2) : 0.1 * pulse(t, DARK + 1.15)
      // Where the two lines are about to meet, the air itself begins to burn.
      const near = smooth(t, LAST - 0.1, HIT), white = smooth(t, HIT + 0.45, END - 0.12)
      mid.intensity = 60 * near * near + (after > 0 ? 160 * Math.exp(-after * 3) : 0)
      for (let i = 0; i < 200; i++) {
        const a = i * 2.39996
        if (after > 0) { const go = (2 + 7 * Math.abs(wild(i))) * (1 - Math.exp(-after * 2.6)), lift = wild(i + 3); spark.set(i, Math.cos(a) * go, 2.4 + lift * go - 1.2 * after * after, 2.6 + Math.sin(a) * go * 0.7, Math.max(0, 1.3 - after)) }
        else { const r = (0.3 + ((i * 0.618) % 1) * 3.4) * (1 - 0.75 * near); spark.set(i, Math.cos(a) * r, 0.3 + ((i * 0.37 + t * 0.6 * (1 - 0.8 * still)) % 1) * 3.2, 1.8 + Math.sin(a) * r * 0.7, near) }
      }
      spark.flush()
      flat.show(after / 1.1, 34); upright.show(after / 0.8, 15); upright.object.lookAt(s.camera.position)
      burst.scale.setScalar(0.4 + 1.6 * near * near + (after > 0 ? 5 * Math.exp(-after * 2) : 0) + 80 * white * white); burst.material.opacity = Math.min(1, near * 0.6 + (after > 0 ? 0.6 : 0) + white)
    })
    /** A camera that rides along. */
    const beside = (l: Leg, side: -1 | 1, pos: Point, to: Point, look: Point) => ({
      pos: [side * (l.from + pos[0]), pos[1], pos[2]] as Point, pos2: [side * (l.to + to[0]), to[1], to[2]] as Point, look: [side * (l.from + look[0]), look[1], look[2]] as Point, look2: [side * (l.to + look[0]), look[1], look[2]] as Point,
    })
    s.shots = [
      { t: 0, pos: [0, 30, 40], path: (k) => { const e = smooth(k, 0, 1), a = lerp(0.05, -1.02, e), far = lerp(50, 27, e); return [Math.sin(a) * far, lerp(31, 4.2, e ** 0.8), Math.cos(a) * far - 6 * e] }, look: [0, 1, -5], look2: [2, 4.6, -5], fov: 48 },
      { t: RAISE, pos: [-9.8, 1.3, 3.6], pos2: [-10.5, 1.5, 3.1], look: [-14, 2.2, 0], fov: 52 },
      { t: LINES, pos: [-10.9, 3.1, 0.9], pos2: [-11.3, 3.0, 0.8], look: [-14.6, 2.0, 0.8], fov: 40, ease: true },
      { t: DARK, pos: [9.8, 1.3, 3.6], pos2: [10.5, 1.5, 3.1], look: [14, 2.25, 0], fov: 52 },
      { t: MOTHER, pos: [11.3, 3.1, 0.7], pos2: [11.6, 3.05, 0.65], look: [14.3, 2.25, 0.85], fov: 34, ease: true },
      { t: CAGED, pos: [1.6, 3.4, -16.4], pos2: [1.2, 3.5, -18.4], look: [0, 3.7, -25], fov: 40, ease: true },
      { t: BOTH, pos: [0, 0.9, 19], pos2: [0, 1.5, 15.5], look: [0, 4.4, -6], fov: 62, ease: true },
      { t: GO, ...beside(LEGS[0], -1, [-3.4, 0.85, 6.4], [-3.2, 0.8, 5.6], [0.4, 1.55, 0.6]), fov: 48 },
      { t: HOOVES, ...beside(LEGS[1], -1, [-2.6, 0.32, 4.1], [-2.0, 0.3, 3.9], [0.7, 0.75, 1.6]), fov: 46 },
      { t: NIGHT, ...beside(LEGS[2], 1, [-3.4, 0.85, 6.4], [-3.0, 0.8, 5.4], [0.4, 1.65, 0.6]), fov: 48 },
      { t: EYES, ...beside(LEGS[3], -1, [-2.9, 2.0, 3.75], [-2.45, 2.0, 3.6], [0.3, 2.32, 2.62]), fov: 30 },
      { t: OTHER, ...beside(LEGS[4], 1, [-2.9, 2.0, 3.75], [-2.45, 2.0, 3.6], [0.3, 2.32, 2.62]), fov: 30 },
      { t: OPEN, pos: [0, 1.3, 13.5], pos2: [0, 1.15, 11.4], look: [0, 2.1, 0], look2: [0, 1.9, 0], fov: 56 },
      { t: SLOW, ...beside(LEGS.find((l) => l.t === SLOW)!, -1, [-1.9, 2.62, 3.5], [-1.75, 2.6, 3.42], [0.3, 2.14, 2.6]), fov: 21 },
      { t: HERS, ...beside(LEGS.find((l) => l.t === HERS)!, 1, [-1.9, 2.62, 3.5], [-1.75, 2.6, 3.42], [0.3, 2.14, 2.6]), fov: 21 },
      { t: STONE, pos: [OLD[0] + 0.5, OLD[1] + 1.9, OLD[2] + 1.9], pos2: [OLD[0] + 0.15, OLD[1] + 1.05, OLD[2] + 1.0], look: [...OLD], fov: 40, ease: true },
      { t: LAST, pos: [0, 1.15, 11.4], pos2: [0.5, 1.2, 8.4], look: [0, 1.9, 0], look2: [0, 2.1, 1.5], fov: 56, fov2: 46 },
      // Thrown back by the blow for a moment, and then drawn into its light.
      { t: HIT, pos: [0.5, 1.2, 8.4], path: (k) => { const back = Math.sin(Math.min(1, k * 2.6) * Math.PI) * 0.55, fall = Math.max(0, k - 0.22) / 0.78; return [0.5 * (1 - fall), lerp(1.2, 2.3, fall), 8.4 + back - 6.6 * fall ** 2.4] }, look: [0, 2.1, 1.5], look2: [0, 2.35, 0], fov: 46, fov2: 88 },
    ]
  },
}
