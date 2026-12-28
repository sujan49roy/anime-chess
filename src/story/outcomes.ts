import * as THREE from 'three'
import { breathe } from '../pace'
import type { Point } from './actor'
import { clash } from './clash'
import { flurry, halo, Sparks, writing } from './effects'
import { go } from './planets'
import { crownOf, doorsOf, plait, reach, unarmed } from './hands'
import { during, dye, fireflies, footing, remember, roots, scratched, shaking, tears } from './props'
import { blossom, seat } from './richard'
import { cards, film } from './script'
import { CAGE, captives, CHOICE, LEAVING, NIGHT, STARS, trial, type Scene } from './scenes'
import type { Look } from './theatre'

/** How it can end, after the match. */

const { smoothstep: smooth, clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** A fresh loaf, with three cuts in its crust. */
function loaf() {
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 14).scale(1.5, 0.78, 0.95), new THREE.MeshStandardMaterial({ color: '#8f6238', roughness: 0.9 })), pale = new THREE.MeshStandardMaterial({ color: '#f0cf94', roughness: 0.95 })
  m.position.y = 0.05; m.castShadow = m.receiveShadow = true; g.add(m)
  for (const x of [-0.065, 0, 0.065]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8).scale(0.2, 0.22, 1), pale); c.position.set(x, 0.05 + 0.074 * Math.sqrt(1 - (x / 0.15) ** 2), 0); c.rotation.y = 0.5; g.add(c) }
  return g
}

// ---------------------------------------------------------------- White wins

/** When the picture leaves the family, when the Black King turns to the edge, when two men are boys for a moment, and the last two places. */
const ACROSS = 25.6, WALK = 31, REGRET = 62, BOYS = 92, SPRING_AT = 101, HILL_AT = 112.6, TITLE = 123
/** The meeting on the board was made to its own clock. These tell when each of its moments is seen. */
const SEEN: [number, number][] = [[0, 0], [13.9, 13.9], [13.901, WALK], [23.3, 40.3], [28.2, 48], [37.2, 57], [37.21, 1e4]]
const seen = (t: number) => { const i = Math.max(1, SEEN.findIndex(([a]) => t <= a)), [a, x] = SEEN[i - 1], [b, y] = SEEN[i]; return lerp(x, y, (t - a) / (b - a)) }
const past = (now: number) => { if (now >= 13.9 && now < WALK) return 13.9; if (now >= 57) return 37.19; const i = Math.max(1, SEEN.findIndex(([, y]) => now <= y)), [a, x] = SEEN[i - 1], [b, y] = SEEN[i]; return lerp(a, b, (now - x) / (y - x)) }

const debt: Scene = {
  id: 'white-wins', title: 'The debt', seconds: 131, light: '#ffe08a',
  lines: cards(131, [
    [0.8, null, 'Darkness was promised a universe. It received none.', 'top'],
    [14.2, 'William', 'You came, Father.'],
    [17.8, 'Edward', 'I said I would.'],
    [21.4, 'Alice', 'Your beard is wet.'],
    [26, null, 'Some doors had opened. Others never would.'],
    [37.6, 'Edward', 'I cannot return Edmund and Rose.', 'bottom'],
    [42.4, 'Edward', 'I can return what we took, and rebuild what we broke.', 'bottom'],
    [53, 'Margaret', 'They would have liked to see the stars tonight.'],
    [67.4, 'Richard', 'I thought if you felt it, mine would hurt less.'],
    [73.6, 'Richard', 'They are still gone.'],
    [80.6, 'Edward', 'I will not ask you to forgive me.'],
    [86.4, 'Richard', 'Then start with the people who are still here.'],
    [102.4, null, 'That spring, forty wagons went north. This time, they went to give, not to take.'],
    [114.4, null, 'Victory saved the living. The debt belonged to every day that followed.'],
  ]),
  needs: [...CHOICE, 'youngedward', 'youngrichard', 'carved-horse', 'blackthorn-before', 'winter-memorial', 'citizen', 'grain-cart', 'horse-white', 'roland', 'rider'],
  async build(s) {
    s.stageLook(STARS)
    const { sky, board, cage, crown, lamp } = await trial(s), swingDoors = doorsOf(cage), gems = new Sparks(64, '#ffc24d', 0.06), glow = halo('#ffd27a', 1), dawn = s.lamp('#ffe0b0', 0, [0, 5, 2.5], 16)
    glow.position.set(0, 4.8, -4.1); s.scene.add(gems.object, glow)
    const will = await s.actor('william', [{ t: 0, at: CAGE.left, face: 14 }, { t: 6.5, at: CAGE.left, do: 'run' }, { t: 7.15, at: [-0.12, 0.56, -2.95], do: 'run' }, { t: 7.45, at: [-0.42, 0, -2.2], do: 'run' }, { t: 9, at: [-2.27, 0, -0.17], face: -31, do: 'reach', rate: 0.6 }, { t: 10.2, at: [-2.27, 0, -0.17], face: -31 }, { t: 13.9, at: [-2.92, 0, -0.1], face: 24, cut: true }, { t: WALK, at: [-2.27, 0, -0.17], face: -31, cut: true }], 1.12)
    const alice = await s.actor('alice', [{ t: 0, at: CAGE.right, face: -14 }, { t: 7.1, at: CAGE.right, do: 'run' }, { t: 7.75, at: [0.1, 0.56, -2.95], do: 'run' }, { t: 8.05, at: [-0.2, 0, -2.25], do: 'run' }, { t: 10.2, at: [-3.45, 0, -0.84], face: -47, do: 'reach', rate: 0.6 }, { t: 11.2, at: [-3.45, 0, -0.84], face: -47 }, { t: 13.9, at: [-2.25, 0, -0.2], face: -31, cut: true }, { t: WALK, at: [-3.45, 0, -0.84], face: -47, cut: true }], 1.12)
    const EDGE: Point = [4.2, 0, 2.8], WIDOW: Point = [2.5, 0, 0.1], NEAR: Point = [2.35, 0, 1.75], meet: Point = [0.95, 0, 0.6], facing: Point = [1.18, 0, 0.02]
    const edward = await s.actor('edward', [{ t: 0, at: [-2.6, 0, 0.4], face: 149 }, { t: 7.8, at: [-2.6, 0, 0.4], face: 149, do: 'defeat', rate: 1.3 }, { t: WALK, at: [-2.2, 0, 0.6], face: 90, cut: true }, { t: seen(18.2), at: meet, face: 90, do: 'talk', from: 1.5, rate: 0.05 }, { t: seen(20.6), at: meet, face: 90, do: 'defeat', rate: 1.2 }, { t: seen(28.4), at: facing, face: 113, do: 'talk', from: 1.5, rate: 0.05, cut: true }, { t: REGRET, at: [-0.4, 0, 0.4], face: 60, cut: true }, { t: 72.4, at: [-0.4, 0, 0.4], face: 64 }, { t: 76.6, at: NEAR, face: 64 }, { t: 77.6, at: NEAR, face: 60, do: 'defeat', rate: 0.8 }])
    const eleanor = await s.actor('eleanor', [{ t: 0, at: [-3.9, 0, -0.4], face: 133 }, { t: 8.8, at: [-3.9, 0, -0.4], face: 133, do: 'defeat', rate: 1.2 }, { t: WALK, at: [-3.9, 0, -0.4], face: 80, cut: true }])
    const richard = await s.actor('richard', [{ t: 0, at: [2.1, 0, 0.6], face: -90 }, { t: REGRET, at: [2.6, 0, 1.6], cut: true }, { t: REGRET + 2.4, at: EDGE, face: 64 }, { t: 65.8, at: EDGE, face: 64, do: 'defeat', rate: 0.8 }, { t: 85.6, at: EDGE, face: -122, do: 'defeat', from: 2.15, rate: 0, cut: true }]), margaret = await s.actor('margaret', [{ t: 0, at: [3.1, 0, -0.6], face: -80 }, { t: seen(28.4), at: [2.05, 0, -0.36], face: -67, cut: true }, { t: REGRET + 0.2, at: [2.05, 0, -0.36], face: 34 }, ...go(68.6, 0.9, [[2.05, 0, -0.36], WIDOW], 'walk', { face: 38 })])
    unarmed(eleanor); unarmed(margaret); unarmed(richard); s.look(margaret, [1, 9, 12], 53, 58.6)
    const royal = crownOf(edward), horse = await s.place('carved-horse'), hold = v(), a = v(), b = v(), q = new THREE.Quaternion(), flat = new THREE.Quaternion(), brow = richard.bone('head')!
    s.scene.add(royal.object, royal.hair)

    // Blackthorn, months later: the same road, with the grain coming back.
    const village = await s.place('blackthorn-before'), later: THREE.Object3D[] = [village], wood = new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.85 })
    const beam = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; s.scene.add(m); later.push(m); return m }
    for (let i = 0; i < 2; i++) {
      const z = 1.5 - i * 6, h = await s.actor('horse-white', [{ t: 0, at: [0.9, 0.02, z], face: 0 }, { t: SPRING_AT, at: [0.9, 0.02, z] }, { t: SPRING_AT + 9.8, at: [1.1, 0.02, z + 6.4] }]), cart = await s.place('grain-cart')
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
    const pair = [await s.actor('roland', [{ t: 0, at: [2.5, 0.02, 3.4] }, { t: SPRING_AT, at: [2.5, 0.02, 3.4] }, { t: SPRING_AT + 9.8, at: [2.6, 0.02, 11.2] }]), await s.actor('rider', [{ t: 0, at: [2.5, 0.02, 1.4] }, { t: SPRING_AT, at: [2.5, 0.02, 1.4] }, { t: SPRING_AT + 9.8, at: [2.6, 0.02, 9.2] }])], load = beam(0, 0, 0, 0.16, 0.16, 3.1)
    for (const p of pair) { unarmed(p); later.push(p.group) }
    for (const z of [6.6, 8.3, 10]) { beam(-2.6, 1.6, z, 0.11, 3.2, 0.11); beam(-3.5, 1.6, z, 0.11, 3.2, 0.11) }
    for (const y of [1.55, 3.05]) { beam(-3.05, y, 8.3, 1.05, 0.07, 3.8); beam(-2.6, y - 0.5, 8.3, 0.08, 0.08, 3.7) }
    for (let i = 0; i < 5; i++) beam(3.9 + (i % 2) * 0.17, 0.1 + Math.floor(i / 2) * 0.17, 7.4, 0.15, 0.15, 2.4)
    // The dark that hung over the board, and the ring of light that breaks it.
    const storm = Array.from({ length: 16 }, (_, i) => { const h = halo('#0a0220', 34 + (i % 4) * 9); h.material.blending = THREE.NormalBlending; const a = -1.25 + (i / 15) * 2.5; h.userData.at = v(Math.sin(a) * 26, 6 + ((i * 5) % 7) * 2, -Math.cos(a) * 26); h.renderOrder = 1; s.scene.add(h); return h }), burst = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 90), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })), rain = flurry(160, [26, 12, 14], [0, 6, -14], '#c79aff', 0.09, [0, -1.6, 0])
    burst.position.set(0, 4.8, -4.4); s.scene.add(burst, rain.object)
    // Richard at the edge of the board, and Edward a few steps from him. Between them their first board shines through
    // the marble, and for a moment two boys are where the two men are.
    const mid = v((EDGE[0] + NEAR[0]) / 2, 0.012, (EDGE[2] + NEAR[2]) / 2), old = scratched(1.25), mine = v(), boys = [await s.actor('youngedward', [{ t: 0, at: NEAR }], 1), await s.actor('youngrichard', [{ t: 0, at: EDGE }], 1)], sorrow = s.lamp('#ffd9a0', 0, [mid.x - 0.4, 2.2, mid.z + 1], 6), stones = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 8).scale(1, 0.62, 1), new THREE.MeshStandardMaterial({ color: i % 2 ? '#3d3550' : '#f7efe0', roughness: 0.5, transparent: true })); m.castShadow = true; s.scene.add(m); return m })
    old.position.copy(mid); old.rotation.y = -Math.atan2(EDGE[2] - NEAR[2], EDGE[0] - NEAR[0]); s.scene.add(old); for (const b of boys) unarmed(b)
    s.on((t) => { if (t < SPRING_AT) edward.group.visible = richard.group.visible = true })
    remember(s, edward, boys[0], BOYS, BOYS + 5.2); remember(s, richard, boys[1], BOYS, BOYS + 5.2)
    tears(s, edward, (t) => during(t, 9.6, WALK - 0.2, 0.4)); tears(s, richard, (t) => during(t, 64, BOYS, 0.6))
    // A hill in the same spring: two stones, two fresh loaves, and a horse with a ribbon.
    const hill = await s.place('winter-memorial'), [thaw] = dye(s, hill, { snow: '#b9d98c' }), dusky = s.material(hill, 'sky') as unknown as THREE.MeshBasicMaterial, toy = await s.place('carved-horse', [2.2, -0.02, -0.2]), bow = plait('#8a5ad0', '#8a5ad0', 0.02).group, crowned = blossom(hill, 520), petals = flurry(150, [13, 6, 11], [1.6, 2.6, 1], '#ffc4dc', 0.07, [0.7, -0.42, 0.3]), meadow = new THREE.Group(), title = writing(['THE DEBT'], 27, '#ffe3a0'), fire = fireflies(s, 60, [2.2, 0.5, 0.6], 4.5, (t) => (t >= HILL_AT ? 0.7 * smooth(t, TITLE - 5, TITLE) : 0)), above = new Sparks(260, '#fff3d8', 0.075), hills = footing(hill); void thaw
    toy.scale.setScalar(1.7); toy.rotation.y = -0.35; bow.scale.setScalar(0.95); bow.position.set(2.2, 0.19, -0.13); title.object.position.set(-6.2, 9.4, -14)
    for (const x of [1.42, 2.96]) for (const k of [0]) { const l = loaf(); l.position.set(x, hills.y(x, -0.32 + k, 4) + 0.02, -0.32 + k); l.rotation.y = x > 2 ? -0.5 : 0.4; meadow.add(l) }
    const petal = new THREE.IcosahedronGeometry(0.045, 0), stalk = new THREE.CylinderGeometry(0.006, 0.008, 0.16, 5), tones = ['#b98cff', '#ffffff', '#ffd86a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })), leafy = new THREE.MeshStandardMaterial({ color: '#7fae5c' })
    for (let i = 0; i < 90; i++) { if (i % 8 === 0) await breathe(); const a = i * 2.4, r = 0.8 + 3.8 * Math.sqrt(((i * 0.7548) % 1)), x = 2.2 + Math.cos(a) * r, z = 0.5 + Math.sin(a) * r, g = new THREE.Group(), f = new THREE.Mesh(petal, tones[i % 3]), st = new THREE.Mesh(stalk, leafy); f.position.y = 0.16; f.scale.y = 0.7; st.position.y = 0.08; g.add(st, f); g.position.set(x, hills.y(x, z, 4), z); g.scale.setScalar(0.8 + 0.5 * ((i * 0.37) % 1)); meadow.add(g) }
    s.scene.add(bow, crowned, petals.object, meadow, title.object, above.object)
    const stars: THREE.Object3D[] = [...storm, burst, rain.object, old, sorrow, ...stones, ...boys.map((b) => b.group), sky.group, board.group, cage, crown, gems.object, glow, lamp, dawn, horse, royal.object, royal.hair, will.group, alice.group, edward.group, eleanor.group, richard.group, margaret.group]
    const SPRING: Look = { exposure: 1.05, env: 0.35, sky: ['#dff0ff', '#a5a07e', 1.15], sun: [[-22, 28, 24], 3, '#fff1d6', 30] }
    const EVENING: Look = { exposure: 1.06, env: 0.28, sky: ['#ffe2d0', '#a08c9a', 1], sun: [[-12, 8, 10], 3.2, '#ffcf94', 14] }, gold = new THREE.Color(1.5, 1.3, 1.2), night = new THREE.Color('#434f9c'), roam = { ground: [-5, 5, -5, 5] as [number, number, number, number], wide: 2, high: 6, far: 8 }
    s.parts([{ t: 0, look: STARS, things: stars, roam }, { t: SPRING_AT, look: SPRING, things: later, roam }, { t: HILL_AT, look: EVENING, things: [hill, toy, bow, crowned, petals.object, meadow, fire, title.object, above.object], roam }])

    const dome = (sky.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms, was = { top: dome.top.value.clone(), low: dome.low.value.clone(), dust: dome.dust.value.clone() }, day = { top: new THREE.Color('#3f6fc4'), low: new THREE.Color('#ffc993'), dust: new THREE.Color('#fff0d0') }
    const violet = new THREE.Color('#8a5cff'), amber = new THREE.Color('#ffcf78')
    s.on((now) => {
      const t = past(now)
      if (now >= HILL_AT) {
        // The evening goes, the stars come back, and the name of it is written among them.
        const k = smooth(now, TITLE - 4.6, TITLE + 1); petals.time.value = now; petals.power.value = 0.9 * (1 - 0.6 * k); dusky.color.copy(gold).lerp(night, k); s.sun.intensity = 3.2 * (1 - 0.72 * k); s.sky.intensity = 1 - 0.4 * k
        title.drawn.value = smooth(now, TITLE, TITLE + 2.4); title.object.visible = now > TITLE
        for (let i = 0; i < 260; i++) { const a = (i * 0.618034) % 1, h = ((i * 0.7548) % 1) ** 0.8; above.set(i, -2 + (a - 0.5) * 38, 5.6 + h * 13, -15 + 2 * Math.sin(i), k * (0.45 + 0.55 * Math.sin(now * (0.6 + a) + i) ** 2) * (0.4 + 0.6 * ((i * 0.37) % 1))) }
        above.flush()
        return
      }
      if (now >= SPRING_AT) {
        const [front, back] = pair.map((p) => p.group.position)
        load.position.set((front.x + back.x) / 2 - 0.27, 1.5, (front.z + back.z) / 2); load.rotation.y = Math.atan2(front.x - back.x, front.z - back.z)
        for (const p of pair) reach(p, 'R', a.set(p.group.position.x - 0.27, 1.42, p.group.position.z + 0.28))
        return
      }
      for (const [i, h] of storm.entries()) { const gone = smooth(t, 3.4 + (i % 5) * 0.35, 5.6 + (i % 5) * 0.5); h.visible = gone < 1; h.position.copy(h.userData.at as THREE.Vector3).multiplyScalar(1 + gone * 0.7); h.material.opacity = 0.97 * (1 - gone) }
      const wide = smooth(t, 3.2, 6); burst.visible = wide > 0 && wide < 1; burst.scale.setScalar(0.5 + wide * 34); burst.material.opacity = 1 - wide
      rain.time.value = now; rain.power.value = smooth(t, 4.4, 5.4) * (1 - smooth(t, 9, 12)); rain.object.visible = t < 12.5
      const turn = smooth(t, 0.8, 4.4), light = smooth(t, 3.4, 9)
      for (let i = 0; i < 64; i++) { const k = (i / 64) * TAU + crown.rotation.y; gems.set(i, Math.sin(k) * 1.05, crown.position.y + 0.2, -4.1 + Math.cos(k) * 1.05, smooth(turn * 1.1, i / 64, i / 64 + 0.06)) }
      gems.flush()
      lamp.color.copy(violet).lerp(amber, turn); lamp.intensity = 20 + 26 * turn; glow.scale.setScalar(2 + 5 * turn); glow.material.opacity = 0.55 * turn
      for (const n of ['top', 'low', 'dust'] as const) dome[n].value.copy(was[n]).lerp(day[n], light)
      sky.dark.value = 0.45 * (1 - turn); dawn.intensity = 26 * light; s.sky.intensity = 0.8 + 0.45 * light
      swingDoors(smooth(t, 5.1, 6.5))
      if (t > 9 && t < 14) { // held close
        const near = smooth(t, 9, 9.8)
        alice.group.getWorldPosition(a); reach(eleanor, 'L', b.set(a.x - 0.02, 0.98, a.z - 0.12), smooth(t, 10, 10.8)); reach(eleanor, 'R', b.set(a.x + 0.16, 0.86, a.z + 0.02), smooth(t, 10.1, 10.9))
        will.group.getWorldPosition(a); reach(edward, 'L', b.set(a.x + 0.1, 1.05, a.z - 0.04), near)
      }
      if (now < REGRET) edward.bone('weapon')?.scale.setScalar(t > 8.6 && now < WALK ? 1e-4 : 1)
      if (now >= 13.9 && now < WALK) { alice.group.getWorldPosition(a); reach(edward, 'R', b.set(a.x - 0.02, 0.98, a.z + 0.1)); edward.bone('head')!.rotateX(-0.22 * during(now, 17, 21.4, 0.6)) }
      if (now > 14 && now < WALK) { // the youngest dries his face, and he has to laugh
        const merry = smooth(now, 23.4, 24.2), wipe = during(now, 20, 25, 0.6)
        edward.bone('head')!.getWorldPosition(a); reach(alice, 'R', b.set(a.x + 0.09, a.y + 0.03 + 0.02 * Math.sin(now * 7), a.z - 0.1), wipe)
        shaking(edward, now, 0.5 + merry, 0.3 * merry); shaking(alice, now + 0.2, merry, 0.18); shaking(will, now + 0.5, merry, 0.15)
      }
      // The Black King, for whom no light comes. He looks into his empty hands, and later there is nothing left that he could hold.
      const empty = during(now, ACROSS - 0.4, WALK + 0.2, 0.3), alone = now > REGRET
      if (empty > 0) { richard.bone('head')!.rotateX(0.42 * empty); richard.group.updateMatrixWorld(true); for (const [x, side] of [[-0.13, 'R'], [0.13, 'L']] as const) reach(richard, side, mine.set(x, 1.1, 0.42).applyMatrix4(richard.group.matrixWorld), empty) }
      if (alone) {
        shaking(richard, now * 0.6, during(now, 65, 79, 0.8) * 0.8); richard.bone('head')!.rotateX(0.05 - 0.42 * during(now, 86, 91.6, 0.8))
        richard.group.updateMatrixWorld(true); for (const [x, side] of [[-0.05, 'R'], [0.05, 'L']] as const) reach(richard, side, mine.set(x, 0.7, 0.38).applyMatrix4(richard.group.matrixWorld), smooth(now, 66.4, 67.6))
        edward.bone('weapon')?.scale.setScalar(1e-4)
        if (now > 77.6) { edward.group.updateMatrixWorld(true); for (const x of [-0.12, 0.12]) reach(edward, x < 0 ? 'R' : 'L', mine.set(x, 0.62, 0.4).applyMatrix4(edward.group.matrixWorld), smooth(now, 77.8, 79)); edward.bone('head')!.rotateX(-0.3 * smooth(now, 79.4, 80.6)) }
      }
      const again = during(now, BOYS - 0.6, BOYS + 6.4, 1), lit = during(now, 63, SPRING_AT + 2, 2); old.material.opacity = (0.4 + 0.55 * again) * lit; sorrow.intensity = 6 * lit + 5 * again
      stones.forEach((m, i) => { const set = smooth(now, BOYS + i * 0.42, BOYS + 0.5 + i * 0.42), side = i % 2 ? 1 : -1, c = 0.156 * 0.96; m.visible = set > 0 && again > 0; (m.material as THREE.MeshStandardMaterial).opacity = again; a.set(side * (c * (1.5 + (i % 3)) * (1 - 0.0 * set)), 0.045 + 0.5 * (1 - set), ((((i * 3) % 7) - 3) * c)).applyAxisAngle(v(0, 1, 0), old.rotation.y).add(mid); m.position.copy(a) })
      if (again > 0) { const k = 0.5 + 0.5 * Math.sin(now * 3.7); for (const [i, b] of boys.entries()) reach(b, 'R', a.copy(mid).setY(0.55).lerp(b.group.position.clone().setY(0.7), 0.35 + 0.25 * (i ? k : 1 - k)), 0.9); for (const b of boys) b.bone('head')!.rotateX(0.3) }
      // His crown: worn, lifted off, and laid on the board before Richard.
      if (t > 20.6 && t < 28.4) edward.bone('head')!.rotateX(0.2 - 0.95 * smooth(t, 23.4, 24.6))
      royal.worn(); royal.hair.visible = edward.group.visible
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
        if (now < REGRET) margaret.bone('head')!.rotateX((0.14 + 0.22 * home) * (1 - 0.9 * during(now, 52.6, 58.6)))
        else { // she keeps it in her hands when she runs to him, and when she goes down on her knees
          margaret.group.updateMatrixWorld(true); hold.set(0.03, 1.06, 0.32).applyMatrix4(margaret.group.matrixWorld)
          horse.position.copy(hold); horse.rotation.y = margaret.group.rotation.y + 1.2
          reach(margaret, 'L', a.set(0.08, 0, 0).applyQuaternion(margaret.group.quaternion).add(hold)); reach(margaret, 'R', a.set(-0.08, 0, 0).applyQuaternion(margaret.group.quaternion).add(hold))
        }
      }
      // Richard looks down at the crown, then at the horse, and turns his face away.
      const crownDown = smooth(t, 20.8, 22.2) * (1 - smooth(t, 28, 28.4)), toHorse = smooth(t, 32.4, 33.2), away = smooth(t, 35.3, 36.3)
      if (!alone) brow.rotateY(0.55 * toHorse - 1.15 * away); if (!alone) brow.rotateX(0.34 * crownDown + 0.22 * toHorse - 0.02 * away)
    })
    s.shots = [
      { t: 0, pos: [0.5, 3.7, 0.7], pos2: [0.2, 3.3, 1.7], look: [0, 4.6, -4.1], look2: [0, 3.4, -4.1], fov: 48, ease: true },
      { t: 4.8, pos: [0.9, 1.7, 0.1], pos2: [0.7, 1.6, 0.7], look: [0, 1.5, -4], fov: 46 },
      { t: 7.5, pos: [-0.2, 1.15, 1.6], pos2: [-0.9, 1.15, 1.9], look: [-0.6, 0.85, -2.2], look2: [-2.4, 0.85, -0.6], fov: 48 },
      { t: 9.4, pos: [-0.7, 1.25, -1.0], pos2: [-0.95, 1.2, -0.95], look: [-3, 0.95, -0.25], fov: 44 },
      { t: 11.6, pos: [-3.1, 1.3, 1.15], pos2: [-3.2, 1.25, 1], look: [-3.55, 0.98, -0.7], fov: 40 },
      ...film([
        [13.9, 36, [-1.75, 1.55, 1.5], [-2.85, 1.18, -0.05], [-1.9, 1.5, 1.35]],
        [17.6, 40, [-2.35, 1.5, -1.5], [-2.55, 1.12, 0.35], [-2.42, 1.44, -1.25]],
        [21.2, 38, [-0.85, 1.3, 0.75], [-2.4, 1.08, 0.08], [-1.15, 1.26, 0.6]],
        [ACROSS, 40, [0.1, 1.5, 1.5], [2.1, 1.3, 0.6], [0.45, 1.45, 1.35]],
        [WALK, 44, [-0.4, 1.7, 5], [-0.6, 1.2, 0.5], [0.6, 1.6, 4.4], [1.2, 1.25, 0.5]],
        [seen(18.2), 38, [2.25, 1.62, -0.75], [0.98, 1.52, 0.6], [2.15, 1.6, -0.65]],
        [seen(20.8), 46, [1.35, 1.1, -2.1], [1.5, 0.9, 0.5], [1.38, 1.0, -1.75]],
        [42.2, 38, [2, 1.2, -0.35], [0.98, 1.05, 0.6], [1.92, 1.16, -0.25]],
        [seen(28.4), 44, [1.4, 1.62, 2.3], [1.6, 1.4, -0.2], [1.46, 1.55, 1.95]],
        [52.2, 38, [1.42, 1.5, 0.75], [1.98, 1.46, -0.35], [1.5, 1.48, 0.6]],
        [58.4, 36, [0.95, 1.58, 1.1], [2.1, 1.54, 0.6], [1.05, 1.58, 1.05]],
        [REGRET, 44, [7.4, 1.9, 5.6], [3.9, 1.2, 2.4], [6.6, 1.7, 4.9]],
        [66.6, 36, [5.9, 1.05, 3.9], [4.2, 0.95, 2.8], [5.6, 1.0, 3.75]],
        [72.4, 42, [6.6, 1.5, 3.3], [3.4, 0.95, 2.2], [6.3, 1.3, 3.9]],
        [79.6, 38, [3.75, 1.2, 3.35], [2.35, 1.0, 1.75], [3.6, 1.15, 3.15]],
        [85.6, 36, [2.95, 1.1, 3.3], [4.2, 0.98, 2.8], [3.05, 1.08, 3.2]],
        [BOYS - 0.6, 46, [2.35, 2.1, 4.6], [mid.x, 0.55, mid.z], [2.6, 1.75, 4.15]],
      ]),
      { t: SPRING_AT, ...LEAVING, pos2: [3.9, 3.1, 16.2], look2: [0.5, 2.3, 0], ease: true },
      ...film([
        [HILL_AT, 44, [3.3, 0.9, 2.6], [2.2, 0.42, -0.4], [2.2, 1.5, 5.2], [2.2, 0.8, -0.8]],
        [TITLE - 3.4, 50, [2.2, 1.5, 5.2], [2.2, 0.8, -0.8], [2.6, 2.0, 7.4], [-4, 6.8, -14]],
      ]),
    ]
  },
}

// ---------------------------------------------------------------- Black wins

/** When the crown falls from his hand, when the horse changes hands, when a face shows in the marble, when the cage goes up, and the last three places. */
const DROP = 17.6, HAND = 30.4, FACE = 32.4, RISE = 41.6, STILL = 66, GARDEN = 80, BACK = 91, DEEP = 107.6, NAME = 114
/** How far the cage has gone up. */
const lift = (t: number) => 5.2 * smooth(t, RISE, 62) ** 1.4
const winter: Scene = {
  id: 'black-wins', title: 'The long winter', seconds: 122, light: '#5a37a8',
  lines: cards(122, [
    [1.4, null, 'The Crown had named its victor. The price of victory was the whole sky.', 'top'],
    [14.4, 'Edward', 'Take the throne. Take everything I have. Let them go.'],
    [21, 'Richard', 'I asked you for so much less.'],
    [27, 'Edward', 'I know whose it was now.'],
    [36.6, 'Richard', 'You learned his name too late.'],
    [42.6, 'Alice', 'Father!'],
    [46.6, 'William', 'I have you, Alice. Look at me.'],
    [53.4, 'Edward', 'I was supposed to come for you.'],
    [60, null, 'The promise broke. Its weight did not leave him.'],
    [67, 'Margaret', 'They are still children.'],
    [71.6, 'Margaret', 'And ours are still gone.'],
    [81.4, null, 'Black won the board. Demons inherited the universe.', 'top'],
    [93, 'Richard', 'Edmund. Rose.'],
    [98, null, 'He had made another father understand. It had not made him one again.'],
    [107.8, null, 'He had won everything, except what he had lost.'],
  ]),
  needs: [...CHOICE, 'edmund', 'carved-horse', 'palace-garden'],
  async build(s) {
    s.stageLook(STARS)
    const { sky, board, cage, crown, lamp } = await trial(s, 'b'); await captives(s)
    const [will, alice] = s.actors, gems = new Sparks(32, '#ffc24d', 0.07), embers = flurry(260, [15, 7, 12], [0, 3, -1], '#a45cff', 0.06, [0.15, 0.8, 0]), pall = new THREE.Color('#5b3aa8'), warm = new THREE.Color('#ffcf90'), dusk = new THREE.Color(), seal = halo('#a566ff', 7)
    seal.position.set(0, 2, -4.1); s.scene.add(gems.object, seal, embers.object)
    // The dark comes over White's side of the sky first, and then over all of it.
    const dark = Array.from({ length: 26 }, (_, i) => { const h = halo('#030009', 40 + (i % 5) * 8), a = -Math.PI * 0.95 + (i / 25) * Math.PI * 1.9; h.material.blending = THREE.NormalBlending; h.userData.at = v(Math.sin(a) * 30, 2 + ((i * 5) % 9) * 2.4, -Math.cos(a) * 30); h.renderOrder = 1; s.scene.add(h); return h }), veins = roots(s, [0, 0.02, -2.4], 16, 9, () => 0), marbles = board.group.children[0] as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, pale = marbles.material.color.clone(), dim = new THREE.Color('#4a3f6c')
    const face = [-3.4, 0, 0.6] as Point, meet = [0.98, 0, 0.6] as Point, FALL: Point = [-0.5, 0, -1.2], THRONE: Point = [1.1, 0, 1.4], WITH: Point = [2.74, 0, 0.12]
    const edward = await s.actor('edward', [{ t: 0, at: face, face: 90 }, { t: 8.4, at: face }, { t: 13, at: meet, face: 90, do: 'talk', from: 1.5, rate: 0.05 }, { t: RISE + 0.4, at: meet, face: 200 }, { t: 45.4, at: meet, do: 'run' }, { t: 47, at: FALL, face: 172 }, { t: 51.6, at: FALL, face: 172, do: 'defeat', rate: 1 }])
    const richard = await s.actor('richard', [{ t: 0, at: [2, 0, 0.6], face: -90 }, { t: 20.8, at: [2, 0, 0.6], do: 'talk', from: 1.5, rate: 0.05 }, { t: RISE + 0.6, at: [2, 0, 0.6], face: 60 }, { t: BACK, at: THRONE, face: 12, cut: true }, { t: 97, at: THRONE, face: 12, do: 'defeat', rate: 0.7, soft: 0.9 }]); unarmed(richard)
    // Margaret looks up at the cage, and then at him, and he does not look at her. Eleanor stays where Edward fell.
    const margaret = await s.actor('margaret', [{ t: 0, at: [2.1, 0, -3.1], face: -40 }, { t: 7, at: [2.1, 0, -3.1], face: -66 }, { t: STILL, at: WITH, face: -40, cut: true }, { t: 70.6, at: WITH, face: -52 }, ...go(76, 0.85, [WITH, [1.9, 0, -1.5], [1.2, 0, -2.6]], 'walk', { face: 200 }), { t: BACK, at: [1.6, 0, -3.4], face: 190, cut: true }]); unarmed(margaret)
    const SHE: Point = [-1.3, 0, -0.75], eleanor = await s.actor('eleanor', [{ t: 0, at: [-3.9, 0, -0.6], face: 90 }, { t: RISE + 0.6, at: [-3.9, 0, -0.6], face: 130 }, ...go(43, 2, [[-3.9, 0, -0.6], SHE], 'run', { face: 158, do: 'talk', rate: 0.6 }), { t: 52.4, at: SHE, face: 158, do: 'defeat', rate: 1 }]); unarmed(eleanor)
    const royal = crownOf(edward), horse = await s.place('carved-horse'), a = v(), b = v(), give = edward.bone('handL')!, take = richard.bone('handL')!, bow = richard.bone('head')!, low = edward.bone('head')!, cold = s.lamp('#c9b4ff', 0, [-1.5, 2.4, 0.9], 6), glow = s.lamp('#a45cff', 0, [2.3, 2.5, 3.1], 7), gleam = s.lamp('#ffd9a0', 0, [2.8, 1.5, 3.6], 3)
    s.scene.add(royal.object, royal.hair); unarmed(edward); s.look(margaret, [1.2, 6, 3], STILL, 70)
    tears(s, edward, (t) => during(t, 47, STILL, 0.6)); tears(s, richard, (t) => (t > BACK ? smooth(t, 94, 96) : during(t, 34, RISE, 1))); tears(s, margaret, (t) => during(t, 70, 79, 0.6))
    // A boy's face in the marble, for a moment: a memory, and not a return.
    const boy = await s.actor('edmund', [{ t: 0, at: [3.2, 0, 2.6], face: -26 }]), shine = halo('#ffd58a', 2.2), dream: THREE.MeshStandardMaterial[] = []
    boy.body.traverse((m) => { if (m instanceof THREE.Mesh) { const c = m.material = (m.material as THREE.MeshStandardMaterial).clone(); c.transparent = true; c.emissive = new THREE.Color('#ffc477'); c.emissiveIntensity = 0.28; dream.push(c) } })
    // Two small chairs that nobody sits on, drawn in light on the dark floor. And the ribbon that Alice wore.
    const faint = new THREE.MeshStandardMaterial({ color: '#d9a066', emissive: '#c98a4a', emissiveIntensity: 0.55, transparent: true, opacity: 0 }), chairs = [0, 0.5].map((z) => { const g = seat(faint); g.position.set(2.45 - z * 0.25, 0, 1.55 + z); g.rotation.y = -0.45; s.scene.add(g); return g })
    const ribbon = plait('#ff8fb4', '#ff8fb4', 0.02).group; ribbon.scale.setScalar(2.2); s.scene.add(shine, ribbon)
    const title = writing(['THE LONG WINTER'], 25, '#c9a4ff'), snow = flurry(420, [16, 9, 12], [0.8, 3.5, 0], '#e4dcff', 0.05, [0.4, -0.7, 0.2]); title.object.position.set(0.9, 5.2, -9); s.scene.add(title.object, snow.object)
    // What the victory costs: the garden of Whitehaven goes dark and dies.
    const garden = await s.place('palace-garden'), air = s.material(garden, 'sky') as unknown as THREE.MeshBasicMaterial, glass = s.material(garden, 'glass'), leaves = [s.material(garden, 'leaf'), s.material(garden, 'grass')], fresh = leaves.map((m) => m.color.clone()), dead = [new THREE.Color('#6b5a55'), new THREE.Color('#5d5566')]
    glass.emissive.set('#ffb55a')
    const stars = [sky.group, board.group, cage, crown, gems.object, seal, embers.object, veins.object, ...dark, will.group, alice.group, richard.group, margaret.group, eleanor.group, edward.group, royal.object, royal.hair, horse, lamp, boy.group, shine, ribbon, title.object, snow.object, ...chairs]
    let shown = -1
    s.on((t) => {
      const part = t < GARDEN ? 0 : t < BACK ? 1 : 2
      if (part !== shown) {
        shown = part
        s.stageLook(part === 1 ? { ...NIGHT, sky: ['#6b56c0', '#241a45', 0.8] } : STARS)
        for (const o of stars) o.visible = part !== 1
        garden.visible = part === 1
        s.sun.shadow.needsUpdate = true
      }
      if (part === 1) {
        const k = smooth(t, GARDEN + 1.2, GARDEN + 9)
        air.color.set('#4a3a92').lerp(dusk.set('#07030f'), k); glass.emissiveIntensity = 0.8 * (1 - smooth(t, GARDEN + 3, GARDEN + 6.4))
        leaves.forEach((m, i) => m.color.copy(fresh[i]).lerp(dead[i], k)); s.sun.intensity = 1.7 * (1 - 0.75 * k); s.sky.intensity = 0.8 * (1 - 0.7 * k)
        return
      }
      const last = part === 2, out = smooth(t, 1, 8.4), fall = Math.max(smooth(t, RISE - 0.8, RISE + 6) * 0.6, last ? 1 : 0), end = smooth(t, DEEP + 1.4, NAME - 0.4)
      for (let i = 0; i < 32; i++) { const k = (i / 32) * TAU + crown.rotation.y, on = 1 - smooth(out * 1.1, i / 32, i / 32 + 0.05); gems.set(i, Math.sin(k) * 1.04, crown.position.y + 0.2, -4.1 + Math.cos(k) * 1.04, on) }
      gems.flush(); lamp.color.copy(dusk.copy(warm).lerp(pall, out)); marbles.material.color.copy(pale).lerp(dim, smooth(t, 3, 10) * 0.55 + 0.45 * fall)
      veins.grow(smooth(t, 1.6, 9), t); embers.time.value = t; embers.power.value = 0.35 * out + 0.65 * fall
      for (const [i, h] of dark.entries()) { const k = smooth(t, 1.6 + i * 0.22, 5 + i * 0.26); h.position.copy(h.userData.at as THREE.Vector3).multiplyScalar(1.6 - 0.6 * k); h.material.opacity = (last ? 0.93 : 0.78) * k }
      seal.material.opacity = 0.75 * smooth(t, 7.6, 8.4) * (1 - 0.4 * smooth(t, 9, 12)) * (1 - fall)
      sky.dark.value = 0.35 * out + 0.45 * fall; s.sun.intensity = 2.6 * (1 - 0.35 * out - 0.4 * fall) * (1 - end); s.sky.intensity = 0.8 * (1 - 0.3 * out - 0.25 * fall) * (1 - end)
      cold.intensity = 12 * during(t, 44, STILL, 1.5); glow.intensity = last ? 26 * (1 - end) * (0.9 + 0.1 * Math.sin(t * 7)) : 0
      // The cage goes up into the dark, with the children in it.
      const up = last ? 9 : lift(t), high = up + 0.05 * Math.sin(t * 1.3) * Math.min(1, up)
      cage.position.y = 0.02 + high; for (const c of [will, alice]) c.group.position.y += high
      if (t > RISE - 0.2 && t < 46.2) { reach(alice, 'R', b.set(0.2, 1.5 + high, -3.1), smooth(t, 42.4, 43.2)); reach(will, 'L', b.set(-0.3, 1.45 + high, -3.1), smooth(t, 43.2, 44.2)) }
      // He turns to her, away from the dark, and she looks at him.
      if (t >= 46.2 && !last) { will.group.rotation.y = 1.25; alice.group.rotation.y = -1.45; will.group.updateMatrixWorld(true); alice.group.updateMatrixWorld(true); a.lerpVectors(will.group.position, alice.group.position, 0.5); a.y += 0.92; for (const [who, side] of [[will, 'R'], [will, 'L'], [alice, 'R'], [alice, 'L']] as const) reach(who, side, b.copy(a).add(v(0, 0, side === 'R' ? 0.05 : -0.05)), 1); alice.bone('head')!.rotateX(-0.12) }
      // The crown: lifted off, held out, and let go. Nobody takes it.
      royal.worn(); const off = smooth(t, 13.6, 15); royal.hair.visible = off > 0.05
      if (off > 0) {
        const held = v(1.16, 1.24, 0.98); a.copy(royal.object.position).lerp(held, off); a.y += 0.22 * Math.sin(off * Math.PI)
        const gone = clamp((t - DROP) / 0.52, 0, 1), roll = smooth(t, DROP + 0.5, DROP + 3)
        if (t < DROP) { royal.object.position.copy(a); royal.object.rotation.set(0.16 * off, 0, 0) } else { royal.object.position.set(lerp(1.16, 1.34, gone) + 0.36 * roll, lerp(1.24, 0.13, gone * gone) + 0.1 * Math.sin(roll * Math.PI) * (1 - roll), 0.98 + 0.5 * roll); royal.object.rotation.set(lerp(0.16, Math.PI / 2 - 0.1, gone), 0, -6.4 * roll + 6.4) }
        reach(edward, 'R', b.copy(a).add(v(-0.05, 0.02, 0.1)), smooth(t, 13, 13.8) * (1 - smooth(t, DROP + 0.3, DROP + 1.4)))
        if (last || t > STILL) royal.object.visible = !last || t < NAME
      }
      // The horse goes from Edward's hand to Richard's, who turns it until the letter shows.
      give.getWorldPosition(a); take.getWorldPosition(b)
      const passed = smooth(t, HAND, HAND + 1), see = smooth(t, HAND + 1.4, HAND + 2.6)
      if (!last) bow.rotateX(0.36 * smooth(t, HAND - 0.6, HAND + 0.6) - 0.14 * during(t, 36.2, RISE - 0.6))
      if (last || t > STILL) { richard.group.updateMatrixWorld(true); a.set(0.05, last ? lerp(1.12, 0.78, smooth(t, 97, 98.4)) : 1.12, last ? 0.35 : 0.33).applyMatrix4(richard.group.matrixWorld) } else a.lerp(b, passed)
      horse.position.copy(a); if (!last && t < STILL) { horse.position.x += lerp(0.07, -0.07, passed); horse.position.y += 0.045 + 0.05 * Math.sin(passed * Math.PI) }
      horse.rotation.y = last ? 1.7 : t > STILL ? richard.group.rotation.y + Math.PI : lerp(lerp(Math.PI / 2 - 0.4, -Math.PI / 2 - 0.4, passed), -0.2, see); horse.visible = t > 8.4
      if (t > STILL && !last) { reach(richard, 'L', b.copy(horse.position).add(v(0.03, -0.03, 0))); bow.rotateX(0.3); reach(margaret, 'R', b.copy(horse.position).add(v(0.06, 0.1, -0.08)), during(t, 71, 75.8, 0.9)); margaret.bone('head')!.rotateX(0.18 * smooth(t, 70.6, 71.6)) }
      const mind = during(t, FACE + 0.8, 36.6, 0.7); boy.group.visible = mind > 0.02; shine.material.opacity = 0.5 * mind; shine.position.set(3.45, 0.95, 2.2); for (const m of dream) m.opacity = 0.9 * mind; gleam.intensity = 5 * mind + (last ? 1.6 * during(t, 99.4, DEEP + 5, 2) : 0); gleam.position.set(last ? 1.5 : 2.8, last ? 0.9 : 1.5, last ? 1.9 : 3.6)
      // He gets as far as a man can get.
      if (t > 46.6 && !last) {
        const plead = during(t, 46.8, 52, 0.5), sob = during(t, 52, STILL, 0.8)
        reach(edward, 'R', b.set(-0.2, 1.9 + 0.35 * Math.min(1, high), -3), plead); reach(edward, 'L', b.set(-0.5, 1.8 + 0.35 * Math.min(1, high), -3), plead)
        shaking(edward, t * 0.7, sob * 0.8); low.rotateX(-0.5 * during(t, 52, 60.6, 0.8) + 0.3 * smooth(t, 61, 62.4))
        edward.group.updateMatrixWorld(true); for (const [x, side] of [[-0.13, 'R'], [0.13, 'L']] as const) reach(edward, side, a.set(x, 0.72, 0.36).applyMatrix4(edward.group.matrixWorld), smooth(t, 52.4, 53.6))
        const near = smooth(t, 54.6, 56); eleanor.group.updateMatrixWorld(true); reach(eleanor, 'L', edward.bone('chest')!.getWorldPosition(a).add(v(-0.2, 0.16, 0.04)), near)
      }
      const drift = (t - 57.6) / 8.4; ribbon.visible = drift > 0 && t < STILL; ribbon.position.set(-0.3 + 0.5 * Math.sin(t * 0.9) + 0.5 * drift, lerp(3.7, 0.55, drift), -2.3 + 0.35 * Math.cos(t * 0.7)); ribbon.rotation.set(0.5 * Math.sin(t * 1.3), t * 0.8, 0.5 * Math.sin(t))
      // He is alone with what he has. The chairs are only light, and the light goes.
      faint.opacity = 0.6 * during(t, 99, DEEP - 0.4, 1.8); for (const c of chairs) c.visible = faint.opacity > 0.01
      snow.object.visible = last; snow.time.value = t; snow.power.value = smooth(t, BACK, BACK + 4) * 0.8
      title.object.visible = t > NAME; title.object.scale.setScalar(Math.min(1, 0.55 + s.camera.aspect * 0.55)); crown.visible = cage.visible = t < NAME - 0.5; for (const c of [will, alice]) c.group.visible = cage.visible; title.drawn.value = smooth(t, NAME, NAME + 2.6)
      if (last) { reach(richard, 'L', b.copy(horse.position).add(v(0.03, -0.03, 0))); reach(richard, 'R', b.copy(horse.position).add(v(-0.04, -0.02, 0.02)), smooth(t, 97.6, 99)); bow.rotateX(-0.3 * during(t, 92, 97, 0.8) + 0.1); shaking(richard, t * 0.6, 0.5 * smooth(t, 99, 101)) }
    })
    s.shots = [
      { t: 0, pos: [0.4, 3.6, 0.9], pos2: [0.1, 3.2, 2.6], look: [0, 4.3, -4.1], look2: [0, 4.2, -6], fov: 50, ease: true },
      { t: 5, pos: [-3.5, 4.6, 7.6], pos2: [-2, 4, 7], look: [0, 1.8, -5], fov: 58 },
      { t: 9.4, pos: [-0.6, 1.7, 5.2], pos2: [0.4, 1.6, 4.6], look: [-0.8, 1.2, 0.6], look2: [1, 1.25, 0.6], fov: 44, ease: true },
      ...film([
        [13.2, 42, [2.5, 1.62, 2.0], [1.05, 1.36, 0.6], [2.35, 1.58, 1.9]],
        [DROP - 0.3, 46, [1.5, 0.45, 2.9], [1.45, 0.55, 0.8], [1.6, 0.42, 2.7]],
        [20.6, 38, [0.5, 1.6, 1.9], [1.95, 1.46, 0.6], [0.62, 1.58, 1.8]],
        [26.6, 36, [1.95, 1.6, -0.6], [1.1, 1.36, 0.55], [1.85, 1.55, -0.45]],
        [HAND - 0.6, 32, [1.5, 1.5, 2.1], [1.5, 1.24, 0.5], [1.55, 1.42, 1.85]],
        [FACE + 1.1, 30, [2.15, 1.12, 4.3], [3.24, 0.94, 2.6], [2.3, 1.1, 4.1]],
        [36.2, 34, [0.75, 1.55, 1.75], [1.95, 1.5, 0.6], [0.85, 1.55, 1.65]],
        [RISE - 0.6, 52, [0.4, 1.3, 2.6], [0, 1.6, -4], [0.2, 1.1, 1.4], [0, 2.4, -4]],
      ]),
      { t: 46.4, pos: [0.3, 2.4, -2.1], path: (k) => { const y = lift(46.4 + k * 4.6); return [0.55 - 0.35 * k, 1.5 + y, -2.0] }, look: [0, 1.4 + lift(46.4), -4.06], look2: [0, 1.4 + lift(51), -4.06], fov: 40 },
      ...film([
        [51, 46, [-2.4, 1.15, -3.5], [-0.5, 1.0, -0.9], [-2.1, 1.05, -3.2]],
        [53.2, 38, [-1.15, 1.05, -3.0], [-0.5, 0.98, -1.15], [-0.95, 1.05, -2.7]],
        [59.8, 48, [0.7, 1.15, 1.5], [-0.4, 1.5, -2.2], [0.9, 0.9, 1.7], [-0.5, 1.2, -2.0]],
        [STILL, 36, [3.35, 1.55, 2.1], [2.56, 1.5, 0.15], [3.3, 1.55, 1.95]],
        [70.6, 38, [3.7, 1.6, 2.7], [2.36, 1.32, 0.35], [3.5, 1.55, 2.5]],
        [76, 46, [3.6, 1.7, 2.9], [1.7, 1.3, -0.8], [3.4, 1.8, 3.2], [1.4, 1.5, -1.6]],
      ]),
      { t: GARDEN, pos: [-17.4, 2.7, 12.6], pos2: [-18.4, 3.3, 13.8], look: [1.6, 1.8, -7], fov: 56 },
      ...film([
        [BACK, 40, [2.1, 1.3, 4], [1.12, 1.25, 1.4], [1.65, 1.45, 3.1], [1.12, 1.44, 1.4]],
        [97.8, 46, [0.1, 1.5, 5.3], [1.2, 0.6, 1.8], [0.5, 1.2, 4.7], [1.2, 0.62, 1.8]],
        [DEEP, 30, [1.55, 1.0, 2.75], [1.16, 0.84, 1.76], [1.42, 0.95, 2.4]],
        [NAME - 0.6, 50, [0.9, 1.6, 6.4], [0.9, 3.0, -3], [0.9, 2.0, 7.4], [0.9, 3.3, -3]],
      ]),
    ]
  },
}

// ---------------------------------------------------------------- nobody wins

const unfinished: Scene = {
  id: 'draw', title: 'The unfinished trial', seconds: 17, light: '#cfd4ff',
  lines: [{ from: 1, to: 5, text: 'The Crown names nobody.', at: 'top' }, { from: 5.6, to: 9, text: 'The children stay in the cage.', at: 'top' }, { from: 12, to: 16.6, text: 'The trial must be played again.' }],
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

/** The board alone decides which one is shown. */
export const ENDINGS = { w: debt, b: winter, draw: unfinished }
/** Every scene by name, for testing. */
export const EXTRA = [clash, ...Object.values(ENDINGS)]
