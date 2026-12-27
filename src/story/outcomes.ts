import * as THREE from 'three'
import type { Point } from './actor'
import { clash } from './clash'
import { flurry, halo, Sparks, writing } from './effects'
import { crownOf, doorsOf, plait, reach, unarmed } from './hands'
import { CAGE, captives, CHOICE, INTRO, LEAVING, orderBlack, orderWhite, STARS, trial, winter, type Scene } from './scenes'
import type { Look, Stage } from './theatre'

/** What the player learns during the match, and how it can end. */

const { smoothstep: smooth, lerp } = THREE.MathUtils, TAU = Math.PI * 2
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

// ---------------------------------------------------------------- memory 02, the winter

const DUSK: Look = { exposure: 1, env: 0.3, sky: ['#b9b4e8', '#6d6a92', 0.95], sun: [[-14, 9, 16], 1.9, '#ffd2b0', 14] }
const HUNGER: Look = { exposure: 1.45, env: 0.16, sky: ['#8ea2d8', '#4b4a68', 1.05], sun: [[9, 5.5, 1], 1.4, '#a9c0ff', 8], background: '#0f1020' }

/** The two small graves in the snow, with Edmund's horse between them. */
async function graves(s: Stage) {
  const hill = await s.place('winter-memorial'), at = hill.getObjectByName('horse')!.position, kneel = hill.getObjectByName('kneel')!.position
  const horse = await s.place('carved-horse', [at.x, at.y, at.z + 0.1]), snow = flurry(300, [12, 7, 12], [2, 2.6, 1], '#ffffff', 0.035, [0.35, -0.8, 0.15])
  horse.scale.setScalar(1.7); horse.rotation.y = -0.35
  s.scene.add(snow.object); s.on((t) => { snow.time.value = t + 20 })
  return { hill, horse, snow, at, kneel, all: [hill, horse, snow.object] }
}
/** The low table lit by one candle and the last of the fire. */
async function hearth(s: Stage) {
  const room = await s.place('family-hearth-hungry')
  return { all: [room, s.lamp('#ffb060', 3.4, [0.87, 1.2, 0.03], 4), s.lamp('#ff6a38', 7, [-3.7, 0.7, 0], 6), s.lamp('#ffc070', 2, [-0.75, 2.2, -3.2], 4)] }
}
const FACT = 'Edmund and Rose died that winter. E was Edmund.'
const bothGraves = (at: THREE.Vector3) => ({ pos: [at.x - 0.15, at.y + 0.75, at.z + 2.5] as Point, pos2: [at.x - 0.05, at.y + 0.56, at.z + 1.8] as Point, look: [at.x, at.y + 0.42, at.z - 0.3] as Point, look2: [at.x, at.y + 0.4, at.z - 0.3] as Point, fov: 44, ease: true })

const winterWhite: Scene = {
  id: 'winter-w', title: 'The winter', note: FACT, seconds: 5, light: '#cfd8ff', lines: [{ from: 2.7, to: 5, who: 'Edward', text: 'My name was on the order.' }],
  needs: ['banquet-hall', 'family-hearth-hungry', 'winter-memorial', 'carved-horse', 'edward', 'eleanor'],
  async build(s) {
    const FEAST: Look = { exposure: 1, env: 0.32, sky: ['#fff1e2', '#c2a294', 0.95], sun: [[-9, 11, -14], 2.6, '#ffe9c8', 9] }
    s.stageLook(FEAST)
    const hall = await s.place('banquet-hall'), { all: home } = await hearth(s), g = await graves(s)
    const edward = await s.actor('edward', [{ t: 0, at: [-0.75, 0, -1.45], face: 8 }]), eleanor = await s.actor('eleanor', [{ t: 0, at: [0.75, 0, -1.45], face: -12, do: 'talk' }])
    const feast = [hall, edward.group, eleanor.group]
    s.swap(1.3, feast, home, (second) => { if (!second) s.stageLook(FEAST) })
    s.swap(2.5, [], g.all)
    s.swap(2.5, [], [], (second) => { if (second) s.stageLook(DUSK) })
    let part = -1
    s.on((t) => {
      const now = t < 1.3 ? 0 : t < 2.5 ? 1 : 2
      for (const o of home) o.visible = now === 1
      if (now !== part) { part = now; s.stageLook([FEAST, HUNGER, DUSK][now]); s.sun.shadow.needsUpdate = true }
    })
    s.shots = [
      { t: 0, pos: [-1.5, 1.75, 2.7], pos2: [-1.2, 1.6, 2.2], look: [-0.1, 1.05, -0.4], fov: 50 },
      { t: 1.3, pos: [0.02, 1.3, 1.3], pos2: [0.05, 1.2, 1.12], look: [0.28, 0.84, 0.35], fov: 42 },
      { t: 2.5, ...bothGraves(g.at) },
    ]
  },
}
const winterBlack: Scene = {
  id: 'winter-b', title: 'The winter', note: FACT, seconds: 5, light: '#cfd8ff', lines: [],
  needs: ['family-hearth-hungry', 'winter-memorial', 'carved-horse', 'edmund', 'rose'],
  async build(s) {
    s.stageLook(HUNGER)
    const { all: home } = await hearth(s), g = await graves(s)
    const edmund = await s.actor('edmund', [{ t: 0, at: [0.5, 0, -0.62], face: 38 }]), rose = await s.actor('rose', [{ t: 0, at: [1.02, 0, -0.62], face: -32 }])
    // The last of the bread, which he breaks and gives to his sister.
    const crust = new THREE.MeshStandardMaterial({ color: '#5e4433', roughness: 0.95 }), crumb = new THREE.MeshStandardMaterial({ color: '#e0b878', roughness: 0.95 }), halves = [-1, 1].map((side) => {
      const half = new THREE.Group(), round = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), crust), cut = new THREE.Mesh(new THREE.CircleGeometry(0.066, 18).rotateX(Math.PI / 2), crumb)
      half.add(round, cut); half.scale.set(0.8, 1.3, 0.95); half.rotation.z = -side * Math.PI / 2; round.castShadow = true; s.scene.add(half)
      return half
    })
    const mine = v(0.63, 1.0, -0.36), hers = v(0.92, 1.0, -0.36), a = v(), b = v()
    s.on((t) => {
      const given = smooth(t, 0.7, 1.6), gap = 0.012 + 0.03 * smooth(t, 0.2, 0.6)
      a.copy(mine).lerp(v(0.66, 0.97, -0.34), given); b.copy(mine).lerp(hers, given)
      halves[0].position.set(a.x - gap, a.y, a.z); halves[1].position.set(b.x + gap, b.y, b.z)
      reach(edmund, 'R', v(a.x - 0.06, a.y - 0.05, a.z)); reach(edmund, 'L', v(lerp(a.x + 0.09, 0.84, given), a.y - 0.05, a.z))
      reach(rose, 'R', v(0.91, 0.94, -0.37), smooth(t, 0.4, 1.4)); reach(rose, 'L', v(1.0, 0.94, -0.36), smooth(t, 0.5, 1.5))
      edmund.bone('head')!.rotateX(0.16); rose.bone('head')!.rotateX(0.3 * (1 - given) + 0.05)
    })
    s.swap(2.6, [...home, edmund.group, rose.group, ...halves], g.all, (second) => s.stageLook(second ? DUSK : HUNGER))
    s.shots = [{ t: 0, pos: [0.42, 1.42, 1.25], pos2: [0.55, 1.36, 0.95], look: [0.76, 0.98, -0.5], fov: 42 }, { t: 2.6, ...bothGraves(g.at) }]
  },
}

// ---------------------------------------------------------------- memory 03, the bargain

const bargain = (side: 'w' | 'b'): Scene => ({
  id: `bargain-${side}`, title: 'The bargain', note: 'Richard accepted dark power. Black victory fulfils the bargain.', seconds: 5, light: '#a566ff',
  lines: [{ from: 0.7, to: 2.7, who: 'Demonic voice', text: 'Heaven did not answer. I will.' }, { from: 3, to: 5, who: 'Richard', text: 'Whatever it costs.' }],
  needs: ['winter-memorial', 'carved-horse', 'richard'],
  async build(s) {
    s.stageLook(DUSK)
    const g = await graves(s), k = g.kneel, spot: Point = [k.x, k.y, k.z - 0.15]
    const richard = await s.actor('richard', [{ t: 0, at: spot, face: 180, do: 'defeat', from: 2.15, rate: 0 }]), head = richard.bone('head')!
    const sky = s.material(g.hill, 'sky') as unknown as THREE.MeshBasicMaterial, clear = sky.color.clone(), black = new THREE.Color('#2a1550'), violet = s.lamp('#9a4dff', 0, [k.x, k.y + 2.6, k.z - 2.4], 11), low = s.lamp('#b46bff', 0, [k.x - 1.2, k.y + 0.5, k.z - 1], 5)
    const embers = flurry(140, [5, 3.4, 5], [k.x, k.y + 1.4, k.z - 0.8], '#b87bff', 0.045, [0.1, 0.9, 0])
    s.scene.add(embers.object)
    s.on((t) => {
      const dark = smooth(t, 0.2, 2.2), said = smooth(t, 2.7, 3.4)
      sky.color.copy(clear).lerp(black, dark); s.sun.intensity = 1.9 * (1 - 0.9 * dark); s.sky.intensity = 0.95 * (1 - 0.62 * dark)
      s.scene.environmentIntensity = 0.3 * (1 - 0.6 * dark)
      violet.intensity = 34 * dark * (1 + 0.12 * Math.sin(t * 9)); low.intensity = 5 * said * (1 + 0.2 * Math.sin(t * 13)); embers.power.value = dark; embers.time.value = t + 9
      head.rotateX(0.25 - 0.55 * smooth(t, 1.4, 2.9)) // he looks up
    })
    s.shots = side === 'w'
      ? [{ t: 0, pos: [k.x + 1.9, k.y + 1.5, k.z + 3.1], pos2: [k.x + 1.6, k.y + 1.35, k.z + 2.5], look: [k.x - 0.25, k.y + 1.15, k.z - 1.4], fov: 50 }, { t: 2.8, pos: [k.x - 1.3, k.y + 0.95, k.z - 1.55], pos2: [k.x - 1.15, k.y + 0.95, k.z - 1.4], look: [k.x, k.y + 1.12, k.z - 0.2], fov: 38 }]
      : [{ t: 0, pos: [k.x + 1.15, k.y + 1.3, k.z + 1.25], pos2: [k.x + 1.0, k.y + 1.25, k.z + 1.0], look: [k.x - 0.35, k.y + 0.95, k.z - 1.2], fov: 52 }, { t: 2.8, pos: [k.x + 0.75, k.y + 1.0, k.z - 1.35], pos2: [k.x + 0.65, k.y + 1.02, k.z - 1.15], look: [k.x, k.y + 1.15, k.z - 0.2], fov: 38 }]
  },
})

// ---------------------------------------------------------------- memory 04, the lullaby

const lullaby = (side: 'w' | 'b'): Scene => ({
  id: `lullaby-${side}`, title: 'The lullaby', note: 'Eleanor learned Rose’s lullaby from a Blackthorn nurse.', seconds: 5, light: '#ff9ad0', lines: [],
  needs: ['crystal-cage', 'astral-crown', 'william', 'alice', 'margaret'],
  async build(s) {
    s.stageLook(STARS)
    await trial(s)
    const y = CAGE.left[1]
    s.lamp('#ffd2a0', 2.6, [0.2, 2.3, -3.2], 3.4)
    await s.actor('william', [{ t: 0, at: [0.86, y, -4.7], face: -80 }], 1.12)
    const alice = await s.actor('alice', [{ t: 0, at: [0.26, y, -4.5], face: 72 }], 1.12), margaret = await s.actor('margaret', [{ t: 0, at: [-0.27, y - 0.42, -4.5], face: 80 }])
    // She kneels: her gown spreads over the floor that hides her knees.
    unarmed(margaret)
    const braid = plait('#5b3822', '#7d4fc0', 0.33), hair = alice.bone('head')!, tail = alice.bone('hair1')!, brow = margaret.bone('head')!, top = v(), l = v(), r = v()
    braid.group.scale.setScalar(1.3); s.scene.add(braid.group)
    s.on((t) => {
      const plaited = smooth(t, 0, 2.6), busy = 1 - smooth(t, 2.5, 3.2)
      hair.rotateX(0.06); tail.scale.setScalar(0.3)
      brow.rotateX(0.3 - 0.26 * smooth(t, 2.9, 3.8)); brow.rotateY(-0.12 - 0.2 * smooth(t, 2.9, 3.8))
      tail.getWorldPosition(top); top.x -= 0.03; top.y += 0.03
      braid.group.position.copy(top); braid.group.rotation.z = -0.16; braid.done(0.35 + 0.65 * plaited)
      const down = 0.1 + 0.2 * plaited
      l.set(top.x - down * 0.16 - 0.05, top.y - down, top.z - 0.05); r.set(top.x - down * 0.16 - 0.05, top.y - down - 0.02, top.z + 0.06)
      l.x += 0.025 * Math.sin(t * 6) * busy; r.x += 0.025 * Math.cos(t * 6) * busy; l.y += 0.02 * Math.cos(t * 6) * busy
      reach(margaret, 'L', l); reach(margaret, 'R', r)
    })
    s.shots = side === 'w'
      ? [{ t: 0, pos: [0.2, 1.66, -3.15], pos2: [0.1, 1.62, -3.28], look: [0.06, 1.44, -4.5], fov: 50 }, { t: 2.9, pos: [0.36, 1.66, -3.4], pos2: [0.3, 1.66, -3.5], look: [-0.06, 1.55, -4.5], fov: 42 }]
      : [{ t: 0, pos: [-0.62, 1.95, -3.4], pos2: [-0.5, 1.9, -3.4], look: [0.08, 1.4, -4.5], fov: 48 }, { t: 2.9, pos: [0.22, 1.66, -3.5], pos2: [0.14, 1.66, -3.6], look: [-0.16, 1.58, -4.5], fov: 38 }]
  },
})

// ---------------------------------------------------------------- White wins

const debt: Scene = {
  id: 'white-wins', title: 'The debt', note: 'White has won the board. The universe is restored.', seconds: 46, light: '#ffe08a',
  lines: [{ from: 21, to: 24.4, who: 'Edward', text: 'I cannot return Edmund and Rose.' }, { from: 24.8, to: 28.2, who: 'Edward', text: 'But I can return what we took.' }],
  needs: [...CHOICE, 'carved-horse', 'blackthorn-before', 'citizen', 'grain-cart', 'horse-white', 'roland', 'rider'],
  async build(s) {
    s.stageLook(STARS)
    const { sky, board, cage, crown, lamp } = await trial(s), swingDoors = doorsOf(cage), gems = new Sparks(64, '#ffc24d', 0.06), glow = halo('#ffd27a', 1), dawn = s.lamp('#ffe0b0', 0, [0, 5, 2.5], 16)
    glow.position.set(0, 4.8, -4.1); s.scene.add(gems.object, glow)
    const will = await s.actor('william', [{ t: 0, at: CAGE.left, face: 14 }, { t: 6.5, at: CAGE.left, do: 'run' }, { t: 7.15, at: [-0.12, 0.56, -2.95], do: 'run' }, { t: 7.45, at: [-0.42, 0, -2.2], do: 'run' }, { t: 9, at: [-2.27, 0, -0.17], face: -31, do: 'reach', rate: 0.6 }, { t: 10.2, at: [-2.27, 0, -0.17], face: -31 }], 1.12)
    const alice = await s.actor('alice', [{ t: 0, at: CAGE.right, face: -14 }, { t: 7.1, at: CAGE.right, do: 'run' }, { t: 7.75, at: [0.1, 0.56, -2.95], do: 'run' }, { t: 8.05, at: [-0.2, 0, -2.25], do: 'run' }, { t: 10.2, at: [-3.45, 0, -0.84], face: -47, do: 'reach', rate: 0.6 }, { t: 11.2, at: [-3.45, 0, -0.84], face: -47 }], 1.12)
    const meet: Point = [0.95, 0, 0.6], facing: Point = [1.18, 0, 0.02]
    const edward = await s.actor('edward', [{ t: 0, at: [-2.6, 0, 0.4], face: 149 }, { t: 7.8, at: [-2.6, 0, 0.4], face: 149, do: 'defeat', rate: 1.3 }, { t: 14, at: [-2.2, 0, 0.6], face: 90, cut: true }, { t: 18.2, at: meet, face: 90, do: 'talk', from: 1.5, rate: 0.05 }, { t: 20.6, at: meet, face: 90, do: 'defeat', rate: 1.2 }, { t: 28.4, at: facing, face: 113, do: 'talk', from: 1.5, rate: 0.05, cut: true }])
    const eleanor = await s.actor('eleanor', [{ t: 0, at: [-3.9, 0, -0.4], face: 133 }, { t: 8.8, at: [-3.9, 0, -0.4], face: 133, do: 'defeat', rate: 1.2 }, { t: 14, at: [-3.9, 0, -0.4], face: 80, cut: true }])
    const richard = await s.actor('richard', [{ t: 0, at: [2.1, 0, 0.6], face: -90 }]), margaret = await s.actor('margaret', [{ t: 0, at: [3.1, 0, -0.6], face: -80 }, { t: 28.4, at: [2.05, 0, -0.36], face: -67, cut: true }])
    unarmed(eleanor); unarmed(margaret)
    const royal = crownOf(edward), horse = await s.place('carved-horse'), hold = v(), a = v(), b = v(), q = new THREE.Quaternion(), flat = new THREE.Quaternion(), brow = richard.bone('head')!
    s.scene.add(royal.object, royal.hair)

    // Blackthorn, months later: the same road, with the grain coming back.
    const village = await s.place('blackthorn-before'), later: THREE.Object3D[] = [village], wood = new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.85 })
    const beam = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; s.scene.add(m); later.push(m); return m }
    for (let i = 0; i < 2; i++) {
      const z = 1.5 - i * 6, h = await s.actor('horse-white', [{ t: 0, at: [0.9, 0.02, z], face: 0 }, { t: 37.2, at: [0.9, 0.02, z] }, { t: 47, at: [1.1, 0.02, z + 6.4] }]), cart = await s.place('grain-cart')
      s.on(() => { const p = h.group.position; cart.position.set(p.x, 0.02, p.z - 2.7) })
      later.push(cart, h.group)
    }
    for (const [x, z, face, from] of [[-1.55, 9.2, -70, 0], [-1.7, 7.4, -95, 1.1], [3.5, 8.3, 95, 0.6]] as const) {
      const c = await s.actor('citizen', [{ t: 0, at: [x, 0.02, z], face, from }]); unarmed(c); later.push(c.group)
      // Hammering, each at their own pace.
      const hammer = new THREE.Group(), grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34), wood), iron = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.16), new THREE.MeshStandardMaterial({ color: '#5a5d66', roughness: 0.5, metalness: 0.6 })), ahead = v(Math.sin((face * Math.PI) / 180), 0, Math.cos((face * Math.PI) / 180))
      iron.position.y = 0.17; hammer.add(grip, iron); hammer.rotation.order = 'YXZ'; s.scene.add(hammer); later.push(hammer)
      s.on((t) => {
        const swing = Math.abs(Math.sin(t * 3.4 + from * 2)) ** 0.7, at = c.group.position.clone().addScaledVector(ahead, 0.36).add(v(ahead.z * -0.16, 1.02 + 0.3 * swing, ahead.x * 0.16))
        reach(c, 'R', at); hammer.position.copy(at).addScaledVector(ahead, 0.02); hammer.position.y += 0.1; hammer.rotation.set(1.25 - 1.1 * swing, (face * Math.PI) / 180, 0)
      })
    }
    // A knight of Whitehaven and a rider of Blackthorn carry one beam.
    const pair = [await s.actor('roland', [{ t: 0, at: [2.5, 0.02, 3.4] }, { t: 37.2, at: [2.5, 0.02, 3.4] }, { t: 47, at: [2.6, 0.02, 11.2] }]), await s.actor('rider', [{ t: 0, at: [2.5, 0.02, 1.4] }, { t: 37.2, at: [2.5, 0.02, 1.4] }, { t: 47, at: [2.6, 0.02, 9.2] }])], load = beam(0, 0, 0, 0.16, 0.16, 3.1)
    for (const p of pair) { unarmed(p); later.push(p.group) }
    for (const z of [6.6, 8.3, 10]) { beam(-2.6, 1.6, z, 0.11, 3.2, 0.11); beam(-3.5, 1.6, z, 0.11, 3.2, 0.11) }
    for (const y of [1.55, 3.05]) { beam(-3.05, y, 8.3, 1.05, 0.07, 3.8); beam(-2.6, y - 0.5, 8.3, 0.08, 0.08, 3.7) }
    for (let i = 0; i < 5; i++) beam(3.9 + (i % 2) * 0.17, 0.1 + Math.floor(i / 2) * 0.17, 7.4, 0.15, 0.15, 2.4)
    const stars: THREE.Object3D[] = [sky.group, board.group, cage, crown, gems.object, glow, lamp, dawn, horse, royal.object, royal.hair, will.group, alice.group, edward.group, eleanor.group, richard.group, margaret.group]
    const SPRING: Look = { exposure: 1.05, env: 0.35, sky: ['#dff0ff', '#a5a07e', 1.15], sun: [[-22, 28, 24], 3, '#fff1d6', 30] }
    s.swap(37.2, stars, later, (second) => s.stageLook(second ? SPRING : STARS))

    const dome = (sky.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms, was = { top: dome.top.value.clone(), low: dome.low.value.clone(), dust: dome.dust.value.clone() }, day = { top: new THREE.Color('#3f6fc4'), low: new THREE.Color('#ffc993'), dust: new THREE.Color('#fff0d0') }
    const violet = new THREE.Color('#8a5cff'), gold = new THREE.Color('#ffcf78')
    s.on((t) => {
      if (t >= 37.2) {
        const [front, back] = pair.map((p) => p.group.position)
        load.position.set((front.x + back.x) / 2 - 0.27, 1.5, (front.z + back.z) / 2); load.rotation.y = Math.atan2(front.x - back.x, front.z - back.z)
        for (const p of pair) reach(p, 'R', a.set(p.group.position.x - 0.27, 1.42, p.group.position.z + 0.28))
        return
      }
      const turn = smooth(t, 0.8, 4.4), light = smooth(t, 3.4, 9)
      for (let i = 0; i < 64; i++) { const k = (i / 64) * TAU + crown.rotation.y; gems.set(i, Math.sin(k) * 1.05, crown.position.y + 0.2, -4.1 + Math.cos(k) * 1.05, smooth(turn * 1.1, i / 64, i / 64 + 0.06)) }
      gems.flush()
      lamp.color.copy(violet).lerp(gold, turn); lamp.intensity = 20 + 26 * turn; glow.scale.setScalar(2 + 5 * turn); glow.material.opacity = 0.55 * turn
      for (const n of ['top', 'low', 'dust'] as const) dome[n].value.copy(was[n]).lerp(day[n], light)
      sky.dark.value = 0.45 * (1 - turn); dawn.intensity = 26 * light; s.sky.intensity = 0.8 + 0.45 * light
      swingDoors(smooth(t, 5.1, 6.5))
      if (t > 9 && t < 14) { // held close
        const near = smooth(t, 9, 9.8)
        alice.group.getWorldPosition(a); reach(eleanor, 'L', b.set(a.x - 0.02, 0.98, a.z - 0.12), smooth(t, 10, 10.8)); reach(eleanor, 'R', b.set(a.x + 0.16, 0.86, a.z + 0.02), smooth(t, 10.1, 10.9))
        will.group.getWorldPosition(a); reach(edward, 'L', b.set(a.x + 0.1, 1.05, a.z - 0.04), near)
      }
      // His crown: worn, lifted off, and laid on the board before Richard.
      if (t > 20.6 && t < 28.4) edward.bone('head')!.rotateX(0.2 - 0.95 * smooth(t, 23.4, 24.6))
      royal.worn()
      if (t > 18.6) {
        const up = smooth(t, 18.6, 19.4), off = smooth(t, 19.4, 20.5), down = smooth(t, 20.8, 22.2), done = smooth(t, 22.4, 23.2)
        hold.copy(royal.object.position); hold.z -= 0.14; hold.y += 0.03
        a.set(1.25, 1.32, 0.5); b.set(1.5, 0.01, 0.2)
        const at = royal.object.position.clone().lerp(a, off).lerp(b, down)
        if (t < 28.4) { reach(edward, 'L', at.clone().add(v(-0.03, 0.05, -0.13).lerp(v(-0.02, 0.06, -0.1), off)), up * (1 - done)) }
        royal.object.position.copy(at); q.copy(royal.object.quaternion); royal.object.quaternion.copy(q.slerp(flat, Math.max(off, down)))
      }
      // The horse goes from his hand to hers.
      horse.visible = t >= 28.4
      if (horse.visible) {
        const passed = smooth(t, 30.4, 31.5), home = smooth(t, 32.2, 33.6)
        a.set(1.62, 1.18, -0.2); b.set(1.78, 1.36, -0.23)
        hold.copy(a).lerp(b, home); horse.position.copy(hold); horse.position.y += 0.02; horse.rotation.y = lerp(0.35, 0.15, home)
        reach(edward, 'L', v(a.x - 0.03, a.y - 0.01, a.z - 0.01), 1 - smooth(t, 31.5, 32.4))
        reach(margaret, 'L', v(hold.x + 0.03, hold.y - 0.01, hold.z + 0.02), passed); reach(margaret, 'R', v(hold.x + 0.04, hold.y - 0.01, hold.z - 0.05), smooth(t, 31.2, 32.2))
        margaret.bone('head')!.rotateX(0.14 + 0.22 * home)
      }
      // Richard looks down at the crown, then at the horse, and turns his face away.
      const crownDown = smooth(t, 20.8, 22.2) * (1 - smooth(t, 28, 28.4)), toHorse = smooth(t, 32.4, 33.2), away = smooth(t, 35.3, 36.3)
      brow.rotateY(0.55 * toHorse - 1.15 * away); brow.rotateX(0.34 * crownDown + 0.22 * toHorse - 0.02 * away)
    })
    s.shots = [
      { t: 0, pos: [0.5, 3.7, 0.7], pos2: [0.2, 3.3, 1.7], look: [0, 4.6, -4.1], look2: [0, 3.4, -4.1], fov: 48, ease: true },
      { t: 4.8, pos: [0.9, 1.7, 0.1], pos2: [0.7, 1.6, 0.7], look: [0, 1.5, -4], fov: 46 },
      { t: 7.5, pos: [-0.2, 1.15, 1.6], pos2: [-0.9, 1.15, 1.9], look: [-0.6, 0.85, -2.2], look2: [-2.4, 0.85, -0.6], fov: 48 },
      { t: 9.4, pos: [-0.7, 1.25, -1.0], pos2: [-0.95, 1.2, -0.95], look: [-3, 0.95, -0.25], fov: 44 },
      { t: 11.6, pos: [-3.1, 1.3, 1.15], pos2: [-3.2, 1.25, 1], look: [-3.55, 0.98, -0.7], fov: 40 },
      { t: 14, pos: [-0.4, 1.7, 5], pos2: [0.6, 1.6, 4.4], look: [-0.6, 1.2, 0.5], look2: [1.2, 1.25, 0.5], fov: 44, ease: true },
      { t: 18.2, pos: [2.25, 1.62, -0.75], pos2: [2.15, 1.6, -0.65], look: [0.98, 1.52, 0.6], fov: 38 },
      { t: 20.8, pos: [1.35, 1.1, -2.1], pos2: [1.38, 1.0, -1.75], look: [1.5, 0.9, 0.5], fov: 46 },
      { t: 24.6, pos: [2, 1.2, -0.35], pos2: [1.92, 1.16, -0.25], look: [0.98, 1.05, 0.6], fov: 38 },
      { t: 28.4, pos: [1.45, 1.5, 1.9], pos2: [1.5, 1.45, 1.6], look: [1.62, 1.3, -0.2], fov: 40 },
      { t: 32.2, pos: [1.42, 1.5, 0.75], pos2: [1.46, 1.5, 0.65], look: [1.95, 1.42, -0.35], fov: 42 },
      { t: 34.6, pos: [0.95, 1.58, 1.1], pos2: [1.05, 1.58, 1.05], look: [2.1, 1.54, 0.6], fov: 36 },
      { t: 37.2, ...LEAVING, pos2: [3.9, 3.1, 16.2], look2: [0.5, 2.3, 0], ease: true },
    ]
  },
}

// ---------------------------------------------------------------- nobody wins

const unfinished: Scene = {
  id: 'draw', title: 'The unfinished trial', note: 'No victor. The oath remains unresolved.', seconds: 15, light: '#cfd4ff', lines: [],
  needs: [...CHOICE, 'roland', 'rider', 'citizen'],
  async build(s) {
    s.stageLook(STARS)
    const { sky, cage, crown, lamp } = await trial(s), gold = new Sparks(32, '#ffc24d', 0.07), violet = new Sparks(32, '#a66bff', 0.07), shell = halo('#dfe6ff', 6.4)
    void cage
    await captives(s)
    shell.position.set(0, 2, -4.1); s.scene.add(gold.object, violet.object, shell)
    const stand = (name: string, x: number, z: number, face: number) => s.actor(name, [{ t: 0, at: [x, 0, z], face }])
    await stand('edward', -2.5, 0.6, 90); await stand('eleanor', -3.3, -1.7, 80); await stand('roland', -3.5, 1.9, 95); await stand('citizen', -4.4, 0.7, 90); await stand('citizen', -4.6, 2.7, 95)
    await stand('richard', 2.5, 0.6, -90); await stand('margaret', 3.3, -1.7, -80); await stand('rider', 3.5, 1.9, -95); await stand('rider', 4.5, 0.7, -90); await stand('rider', 4.7, 2.7, -95)
    const words = writing(['No victor.'], 24), a = new THREE.Color('#ffcf78'), b = new THREE.Color('#9a63ff'), still = new THREE.Color('#e6ebff')
    words.object.position.set(0, 6.9, -4.3); s.scene.add(words.object)
    s.on((t) => {
      // It leans to one side, then the other, and falls quiet.
      const pull = Math.sin(t * 2.2) * (1 - smooth(t, 3.4, 5)), rest = smooth(t, 3.6, 5.2)
      for (let i = 0; i < 32; i++) for (const [set, side] of [[gold, 0], [violet, 1]] as const) {
        const k = ((i * 2 + side) / 64) * TAU + crown.rotation.y, on = side ? 0.5 - 0.5 * pull : 0.5 + 0.5 * pull
        set.set(i, Math.sin(k) * 1.05, crown.position.y + 0.2, -4.1 + Math.cos(k) * 1.05, lerp(on, 0.3, rest))
      }
      gold.flush(); violet.flush()
      lamp.color.copy(a).lerp(b, 0.5 - 0.5 * pull).lerp(still, rest); lamp.intensity = lerp(34, 20, rest)
      shell.material.opacity = 0.16 + 0.05 * Math.sin(t * 1.4); sky.dark.value = 0.2 * rest
      words.drawn.value = smooth(t, 9.6, 11.6); words.object.visible = t > 9.5
    })
    s.shots = [
      { t: 0, pos: [0.4, 3.7, 0.6], pos2: [0.2, 3.7, 0.2], look: [0, 4.5, -4.1], fov: 48 },
      { t: 5, pos: [-0.5, 1.8, 0.2], pos2: [-0.3, 1.75, -0.2], look: [0, 1.5, -4], fov: 46 },
      { t: 8.6, pos: [0, 2, 5.6], pos2: [0, 2.5, 6.8], look: [0, 2.3, -2.6], look2: [0, 3.2, -3], fov: 58, ease: true },
    ]
  },
}

export const MEMORIES: Record<'w' | 'b', Scene[]> = { w: [orderWhite, winterWhite, bargain('w'), lullaby('w')], b: [orderBlack, winterBlack, bargain('b'), lullaby('b')] }
/** The board alone decides which one is shown. */
export const ENDINGS = { w: debt, b: winter, draw: unfinished }
/** Every scene by name, for testing. */
export const EXTRA = [clash, ...Object.values(INTRO), ...MEMORIES.w, ...MEMORIES.b, ...Object.values(ENDINGS)]
