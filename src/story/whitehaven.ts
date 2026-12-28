import * as THREE from 'three'
import type { Point } from './actor'
import { bolt, Flock, flurry, halo, portal, Sparks } from './effects'
import { reach, wave } from './hands'
import { blend, bread, during, footing, stall, tears, wagon } from './props'
import { MORNING, NIGHT, NURSERY, POSTS, type Scene } from './scenes'
import { birds, bridge, butterflies, cards, cast, CLOTHES, clamp, dressed, film, GARDEN, go, inHand, lerp, lifted, mountains, Role, smooth, TAU } from './script'
import type { Look, Stage } from './theatre'

/** The shared road, first half: Whitehaven at peace, one evening of its royal family, and the night that ends it. */

// ---------------------------------------------------------------- C1

const morning: Scene = {
  id: 'morning', title: 'Whitehaven', seconds: 104, light: '#ffd48a',
  lines: cards(104, [
    [1, null, 'Whitehaven woke each morning to the smell of bread.', 'top'],
    [5.6, null, 'Its people believed that was what peace smelled like.', 'top'],
    [13, 'Alice', 'Catch me, Your Majesty!'],
    [17, 'William', 'A king never runs. He advances strategically.'],
    [26, 'Alice', 'You can have the bigger one.'],
    [30, 'William', 'Then you will say I cheated at breakfast.'],
    [40, 'Baker', 'Every oven is full, my king.'],
    [43.4, 'Edward', 'And every table?'],
    [46.6, 'Baker', 'Every table in Whitehaven.'],
    [54, 'Edward', 'Let no child learn what an empty table means.'],
    [68, 'Roland', 'The northern roads are silent, my king.'],
    [72.4, 'Edward', 'Then let us be grateful for one quiet day.'],
    [82, null, 'He heard laughter and mistook it for the whole world.', 'left'],
    [95, null, 'Peace is sweetest just before it is tested.'],
  ]),
  needs: ['palace-garden', 'william', 'alice', 'edward', 'roland', 'horse-white', 'citizen', 'bishop', 'anne', 'grain-cart'],
  async build(s) {
    s.stageLook(MORNING); s.open(GARDEN)
    await s.place('palace-garden')
    const L = this.lines, chase = (z: number): Point[] => [[-15, 0.02, 0.4], [-14.2, 0.02, z], ...bridge(z), [-3, 0.03, 1.4], [-0.6, 0.03, 0.2], [2.2, 0.03, 1.6]]
    // The baker opens his stall on the square. The children end their race there.
    stall(s, [4.6, 0.03, 6.1], Math.PI)
    const alice = await cast(s, 'alice', new Role([-15, 0.02, -7], 10).go(12, 2.35, [...chase(2.4), [3.5, 0.03, 4.4]], 'run', { face: 40 }).turn(29.4, -92).go(38.5, 1.7, [[1.6, 0.03, 5.6], [-0.7, 0.03, 9.5]], 'run', { face: 220 }).go(82, 1.9, [[-0.9, 0.03, 5], [-2.4, 0.03, 0.4]], 'run', { face: 60 }).go(91, 2.2, [[1.6, 0.03, -3.6], [2.2, 0.03, -8.4]], 'run'), L)
    const will = await cast(s, 'william', new Role([-15.4, 0.02, -9.4], 10).go(12.4, 2.3, [...chase(1.7).slice(0, -1), [1.6, 0.03, 2.2], [2.5, 0.03, 4.35]], 'run', { face: 88 }).go(38.9, 1.7, [[0.8, 0.03, 5.6], [-1.5, 0.03, 8.8]], 'run', { face: 40 }).go(82.4, 1.9, [[-1.7, 0.03, 4.2], [-3.2, 0.03, 1.2]], 'run', { face: 40 }).go(91.4, 2.2, [[0.8, 0.03, -3.4], [1.4, 0.03, -8]], 'run'), L)
    s.look(alice, will, 14, 17); s.look(will, alice, 15, 38); s.look(alice, will, 29, 38)
    const old = dressed(await cast(s, 'citizen', new Role([-3, 0.03, 7.6], 120).go(3.4, 1.05, [[1, 0.03, 7.4], [4.2, 0.03, 7.2]], 'walk', { face: 184 }).do(26, 'bow', 184, { rate: 0.6 }).turn(29, 200).go(36.6, 1, [[2.7, 0.03, 6.9], [2.6, 0.03, 4.9]], 'walk', { face: 124 }).do(40.2, 'bow', 124, { rate: 0.7 }).turn(43, 124).turn(62, 150).go(80, 1, [[2.8, 0.03, 7], [4.2, 0.03, 7.2]], 'walk', { face: 184 }), [], 1.02), CLOTHES[2])
    s.cast.baker = old; s.polite(old); for (const n of ['weapon', 'shield']) old.bone(n)?.scale.setScalar(1e-4)
    // The king walks through the market alone, and kneels for a toy that a child has dropped.
    const edward = await cast(s, 'edward', new Role([10.4, 0.03, -3.4], -60).go(37, 1.25, [[6.6, 0.03, 0.8], [4.75, 0.03, 3]], 'walk', { face: -70 }).do(43.2, 'defeat', -64, { rate: 1.5, soft: 0.5 }).do(47.4, 'idle', -58, { soft: 1.3 }).turn(53.4, -30).do(58.4, 'talk', 20, { rate: 0.6 }).turn(63, 150).turn(83, -110), L)
    const child = dressed(await cast(s, 'citizen', new Role([4.2, 0.03, 4.1], 150).go(50, 1.1, [[4.4, 0.03, 5], [2.4, 0.03, 5.9]], 'walk', { face: -100 }), [], 0.62), CLOTHES[5])
    for (const n of ['weapon', 'shield']) child.bone(n)?.scale.setScalar(1e-4)
    s.look(edward, child, 39, 45); s.look(edward, old, 45, 53); s.look(old, edward, 39, 61); s.look(child, edward, 40, 52); s.look(edward, will, 83, 1e9)
    const toy = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 12), new THREE.MeshStandardMaterial({ color: '#c8503c', roughness: 0.6 })); toy.castShadow = true; s.scene.add(toy)
    // Roland comes over the bridge, and his horse bows its head.
    const mount = await s.rider('roland', 'horse-white', [{ t: 0, at: [-15, 0.02, -26], face: 0 }, ...go(60, 3.1, [[-15, 0.02, -11], [-15, 0.02, 0], [-14.2, 0.02, 2], ...bridge(2), [-2.4, 0.03, 1], [1.7, 0.03, 0.9]], 'walk', { face: 74 }), { t: 81, at: [1.7, 0.03, 0.9], face: 74 }, ...go(84, 1.4, [[1.7, 0.03, 0.9], [4, 0.03, -4], [9, 0.03, -8]], 'walk')])
    s.look(edward, s.cast.roland, 65, 82); s.look(s.cast.roland, edward, 66, 80)
    // Flour goes by in the background; nobody asks where it comes from.
    const cart = await wagon(s, [{ t: 0, at: [11.6, 0.03, -13], face: 0 }, ...go(38, 1.05, [[11.6, 0.03, -13], [11, 0.03, -4], [10.4, 0.03, 3], [9.6, 0.03, 12]], 'walk', { face: 0 })])
    s.on((t) => { for (const o of cart) o.visible = t > 37 })
    await s.folk('citizen', [{ at: [0.4, 0.03, 8.6], for: 7, do: 'bow', face: 160, rate: 0.6 }, { at: [-2.4, 0.03, 4.6], for: 5 }, { at: [0.2, 0.03, -3.6], for: 6, face: 40 }, { at: [2.6, 0.03, -6.8], for: 5, face: 200 }, { at: [-2.8, 0.03, 0.2] }], { tint: CLOTHES[0], bare: true, shift: 0 })
    await s.folk('citizen', [{ at: [7.4, 0.03, 7.6], for: 12, face: -100 }, { at: [10.6, 0.03, 6.6], for: 9, face: -150 }, { at: [9, 0.03, 4.4], for: 4 }], { tint: CLOTHES[1], bare: true, size: 0.96 })
    await s.folk('citizen', [{ at: [6.2, 0.03, 7.1], for: 16, face: 190 }, { at: [5.9, 0.03, 12], for: 5, face: 180 }], { tint: CLOTHES[4], bare: true, shift: 1 })
    await s.folk('citizen', [{ at: [13.6, 0.03, -9], for: 4, face: -90 }, { at: [13.6, 0.03, 9], for: 4, face: -90 }], { speed: 0.9 })
    await s.folk('bishop', [{ at: [-15.6, 0.02, 12], for: 6, face: 70 }, { at: [-15.2, 0.02, 7.4], for: 5, face: 90, do: 'bow', rate: 0.6 }, { at: [-15.6, 0.02, 15.4], for: 3 }], { speed: 0.8 })
    const anne = await s.folk('anne', [{ at: [11.4, 0.03, -6], for: 20, face: -30 }, { at: [12, 0.03, -1.6], for: 14, face: -90 }], { shift: 2 })
    s.look(anne, will, 24, 31)
    // When the bells ring, people come out onto the square and look up.
    for (const [i, [x, z]] of ([[-0.6, 6.4], [0.4, 2.6], [7.6, 5.4], [8.4, 2.4], [6.6, -1.2]] as const).entries()) {
      const out = i === 2 ? 8.2 : x * 1.6 - 1.5, a = dressed(await cast(s, 'citizen', new Role([out, 0.03, z + 5], 180).go(48 + i * 0.8, 1.2, [[x, 0.03, z]], 'walk', { face: Math.atan2(4 - x, 4 - z) * 57.3 }).go(84 + i, 1, [[out, 0.03, z + 5]], 'walk'), [], 0.94 + i * 0.02), CLOTHES[i])
      for (const n of ['weapon', 'shield']) a.bone(n)?.scale.setScalar(1e-4)
      s.look(a, [22, 40, -60], 58, 66); s.polite(a)
    }
    butterflies(s, [[-14, 1, 6.5], [-3.4, 1.1, 6], [-6, 1, -5], [1.4, 1.4, -11], [5.4, 1.4, 10.5], [-12.4, 1, -8]])
    birds(s, 9, '#ffffff', [2, 17, -4], 19, 0.34)
    const ridge = mountains(s, [-60, -3, -150], 190, 46, '#b3abc6', '#ecd3cf'), veil = new THREE.Color('#8d88a4'), bright = new THREE.Color('#ffffff')
    const up = 21.4, doves = new Flock(44, '#ffffff', (i, t, out) => {
      const a = i * 2.39996, r = 0.4 + Math.sqrt(i / 44) * 2.4, u = Math.max(0, t - up - ((i * 0.37) % 1) * 0.7), k = smooth(u, 0, 1.4), way = a + u * 0.75, wide = r + u * 1.05
      out.set(-0.8 + lerp(Math.cos(a) * r, Math.cos(way) * wide, k), 0.1 + 0.02 * Math.sin(t * 5 + i) * (1 - k) + u * (1.1 + ((i * 0.61) % 1) * 0.9) * k, 0.2 + lerp(Math.sin(a) * r, Math.sin(way) * wide, k))
      if (!u) { out.x += Math.sin(t * 0.8 + i) * 0.1; out.z += Math.cos(t * 0.7 + i * 2) * 0.1 }
      return u > 15 ? 0 : 0.27
    }, 13), petals = flurry(180, [30, 8, 30], [0, 3.5, 1], '#ffc4d6', 0.05, [0.35, -0.3, 0.18])
    s.scene.add(doves.object, petals.object)
    // Two rolls: one stays whole for Alice. William breaks his and gives half of it back.
    const rolls = bread(s, 1.15), other = bread(s, 1), loaf = bread(s, 1.5), p = new THREE.Vector3(), q = new THREE.Vector3(), warm = s.lamp('#ffd59a', 0, [4, 6, 3], 22)
    const hold = (two: THREE.Object3D[], x: number, y: number, z: number, on: boolean, apart = 0) => two.forEach((h, i) => { h.visible = on; h.position.set(x + (i ? 1 : -1) * apart, y, z) })
    s.on((t) => {
      doves.fly(t); petals.time.value = t
      wave(alice, 'R', t, smooth(t, 13, 13.6) * (1 - smooth(t, 15.8, 16.4)))
      const give = smooth(t, 28.8, 30), back = smooth(t, 33.4, 35.2), a = alice.group.position, w = will.group.position, mid = (a.x + w.x) / 2
      reach(alice, 'R', p.set(lerp(a.x + 0.1, mid + 0.05, give), 0.84, lerp(a.z + 0.28, a.z + 0.14, give)), during(t, 26.8, 32.6)); reach(alice, 'L', q.set(a.x - 0.02, 0.8, a.z + 0.27), during(t, 27, 38.4)); reach(will, 'L', p.set(mid - 0.05, 0.86, w.z + 0.15), during(t, 29.4, 38)); reach(will, 'R', q.set(lerp(w.x + 0.16, mid + 0.06, back), 0.86, w.z + 0.2), during(t, 32.6, 38))
      const eaten = t > 38.6
      hold(rolls, lerp(lerp(a.x + 0.1, mid + 0.05, give), mid - 0.05, smooth(t, 30, 31)), 0.9, a.z + 0.16, t > 27.2 && !eaten, 0)
      if (t > 32.6 && !eaten) { rolls[0].position.set(mid - 0.09, 0.9, w.z + 0.16); rolls[1].position.set(lerp(mid - 0.02, mid + 0.12, back), 0.9, w.z + 0.18) }
      hold(other, a.x - 0.02, 0.86, a.z + 0.28, t > 27.6 && !eaten)
      // A child has let its ball fall. The king picks it up and gives it back.
      const taken = smooth(t, 43.6, 44.6), given = smooth(t, 45.4, 47)
      reach(edward, 'R', p.set(lerp(4.3, 4.32, given), lerp(0.16, 0.72, given), lerp(3.4, 3.72, given)), during(t, 42.6, 48.8))
      reach(child, 'R', p.set(4.24, 0.62, 3.86), during(t, 45.2, 50))
      if (t < 41) toy.position.set(4.24, 0.62 - 0.52 * clamp((t - 39.4) * 1.6, 0, 1) ** 2, 3.9 - 0.5 * clamp((t - 39.6) * 0.8, 0, 1)); else if (t < 47) { edward.bone('handR')!.getWorldPosition(q); toy.position.set(4.24, 0.1, 3.4).lerp(q, taken) } else { child.bone('handR')!.getWorldPosition(q); toy.position.copy(q) }
      toy.visible = t > 37 && t < 80
      // He lifts a loaf for everyone to see, and the bells begin.
      const show = during(t, 53.4, 61, 1); old.bone('handR')!.getWorldPosition(q)
      reach(old, 'R', p.set(old.group.position.x + 0.24, 1.95, old.group.position.z - 0.1), show)
      hold(loaf, t < 24 ? q.x : q.x, q.y + 0.07, q.z, (t > 3 && t < 7.8) || show > 0.02); if (t < 8) reach(old, 'R', p.set(old.group.position.x + 0.32, 1.05, old.group.position.z), 1)
      warm.intensity = 90 * during(t, 56, 68, 2)
      // At the report his hand closes on the sword, before he has thought about it.
      const head = mount.bone('neck') ?? mount.bone('neckLow') ?? mount.bone('head'); if (head) head.rotation.x += 0.42 * during(t, 71, 76.4, 1.2)
      ;(ridge.material as THREE.MeshBasicMaterial).color.copy(bright).lerp(veil, smooth(t, 82, 90) * 0.75)
    })
    s.shots = film([
      [0, 58, [-32, 7, 40], [2, 8, -20], [-19, 5.4, 15], [1, 2.6, -4]],
      [6.8, 46, [0.2, 1.05, 9.4], [2, 1.1, 6.6], [2.2, 1.05, 9], [3.6, 1, 6.4]],
      [12, 48, [-17.4, 0.8, -1.4], [-15, 0.8, -7.4], [-16.9, 0.9, 1.4], [-14.6, 0.95, -0.6]],
      [16.4, 46, [-3.6, 1.35, 3.8], [-9.6, 1.5, 2.1], [-1.2, 1.1, 4.2], [-4.2, 0.95, 1.7]],
      [20.4, 56, [4.6, 0.7, 2.6], [-1.4, 0.8, 0.6], [4.8, 0.95, 3], [-0.4, 3, 0.2]],
      [25, 40, [1.6, 1.12, 6.5], [3.1, 0.85, 4.5], [2, 1.05, 6.1], [3.05, 0.86, 4.5]],
      [32.4, 32, [2.55, 1.02, 5.9], [3.02, 0.86, 4.5], [2.7, 1, 5.75], [3.02, 0.86, 4.5]],
      [38.4, 44, [1.6, 1.4, 1.1], [4.6, 1, 3.4], [2.4, 0.95, 1.7], [4.4, 0.85, 3.6]],
      [46, 40, [6.5, 1.2, 5.3], [3.8, 1.15, 3.7], [6.3, 1.3, 5.1], [3.8, 1.3, 3.8]],
      [53, 46, [6.7, 1.45, 5], [3.8, 1.55, 3.7], [6.2, 1.4, 4.8], [3.8, 1.5, 3.7]],
      [59.4, 54, [-0.4, 1.3, -2.4], [4.6, 1.9, 4.6], [-1.6, 3.6, -4.4], [5, 2, 4.4]],
      [67, 48, [6.2, 1.55, 4.8], [2.4, 1.85, 1.2], [5.9, 1.6, 4.7], [2.7, 1.75, 1.3]],
      [72.2, 36, [3, 1.62, 1.2], [4.72, 1.5, 3], [3.1, 1.6, 1.3], [4.72, 1.45, 3]],
      [75.4, 26, [3.5, 1.3, 1.9], [4.5, 1.05, 2.8], [3.7, 1.25, 1.95], [4.42, 0.98, 2.75]],
      [81, 48, [6.2, 1.8, 5.2], [3.8, 1.5, 2], [8.6, 5, 9.6], [-3, 2.4, -14]],
      [94, 52, [2, 2, 3], [1.8, 0.9, -6], [2, 27, 24], [2, 0, -4]],
    ])
  },
}

// ---------------------------------------------------------------- C2

const family: Scene = {
  id: 'family', title: 'The royal family', seconds: 110, light: '#ffb7c8',
  lines: cards(110, [
    [1, 'Alice', 'Mother, can the stars come down?'],
    [5, 'Eleanor', 'Only for someone who knows how to listen.'],
    [14, 'Alice', 'I am a queen!'],
    [18.4, 'Eleanor', 'A crown is not what makes a queen.'],
    [27, 'William', 'I defeated the king!'],
    [31, 'Edward', 'Then tell me what a king is for.'],
    [41, 'William', 'To protect everyone.'],
    [45, 'Edward', 'Even the people who cannot thank you. Especially them.'],
    [57, 'William', 'And if they hurt us?'],
    [62, 'Edward', 'Strength is easy. Choosing what to do with it is harder.'],
    [71, 'Alice', 'Promise we will always be together.'],
    [75.4, 'Edward', 'I promise I will always come for you.'],
    [86, null, 'A promise is easy when the world is kind.', 'top'],
    [99, null, 'That night, the sky changed its mind.'],
  ]),
  needs: ['palace-garden', 'william', 'alice', 'edward', 'eleanor', 'citizen', 'anne', 'bishop'],
  async build(s) {
    const L = this.lines, DAY: Look = { ...MORNING, sun: [[-26, 20, 14], 3.3, '#ffd9a6', 30], sky: ['#ffe9dc', '#b59a80', 1] }, DUSK: Look = { ...DAY, env: 0.2, sun: [[-26, 24, 6], 1.1, '#b7a4ff', 30], sky: ['#8c84d8', '#453a68', 0.85] }
    s.stageLook(DAY); s.open(GARDEN)
    const garden = await s.place('palace-garden'), sky = s.material(garden, 'sky') as unknown as THREE.MeshBasicMaterial, glass = s.material(garden, 'glass'), bright = sky.color.clone(), dim = new THREE.Color('#3b3b78')
    const moon = new THREE.Mesh(new THREE.SphereGeometry(6.4, 40, 24), new THREE.MeshBasicMaterial({ color: '#f4efff', transparent: true, fog: false, toneMapped: false })), ring = halo('#a878ff', 40), silver = new THREE.Color('#f6f2ff'), violet = new THREE.Color('#a35cff')
    glass.emissive.set('#ffb55a'); s.scene.add(moon, ring)
    const lights = POSTS.map((p, i) => { const h = halo('#ffb65c', 1.1); h.position.set(...p); s.scene.add(h); return { h, l: i % 2 ? null : s.lamp('#ffa24a', 0, [p[0], p[1] + 0.5, p[2]], 6), at: 86.4 + i * 0.35 } })
    // Beside the fountain, the queen kneels to be as tall as her daughter; the king and his son fence on the grass.
    const A: Point = [3.05, 0.03, 9.2], E: Point = [3.95, 0.03, 9.05], W: Point = [1.1, 0.03, 6.6], K: Point = [2, 0.03, 7.35]
    const alice = await cast(s, 'alice', new Role(A, 104).turn(12.2, 150).do(13.6, 'reach', 196, { rate: 0.6, soft: 0.6 }).do(17.6, 'idle', 110, { soft: 0.6 }).turn(26, -140).go(69, 1.9, [[1.9, 0.03, 8.5], [1.2, 0.03, 7.9], [1.38, 0.03, 7.1]], 'run', { face: 140 }).go(83, 0.95, [[4.4, 0.03, 5], [8.6, 0.03, 2.4], [12.6, 0.03, 0.8]], 'walk'), L)
    const eleanor = await cast(s, 'eleanor', new Role(E, -96, 'defeat').do(24.4, 'idle', -100, { soft: 1.4 }).go(70.4, 1.2, [[3.2, 0.03, 8.4], [2.75, 0.03, 7.85]], 'walk', { face: -166 }).go(83.4, 0.95, [[5.2, 0.03, 5.6], [9, 0.03, 3.2], [12.6, 0.03, 1.8]], 'walk'), L)
    const will = await cast(s, 'william', new Role(W, 50, 'shield').do(6, 'hit', 50, { rate: 0.8 }).do(9, 'shield', 50).do(24.6, 'hit', 50, { rate: 0.9 }).turn(26.4, 50, { soft: 0.4 }).turn(38.6, 60).do(41, 'talk', 52, { rate: 0.7 }).turn(44.4, 50).turn(56.8, 50).go(68.8, 1.1, [[1.7, 0.03, 6.3], [2.6, 0.03, 6.75]], 'walk', { face: -150 }).go(83, 1, [[3.6, 0.03, 4.6], [8, 0.03, 1.6], [12.6, 0.03, -0.2]], 'walk'), L)
    const edward = await cast(s, 'edward', new Role(K, -130).do(25.4, 'defeat', -130, { rate: 1.3, soft: 0.5 }).do(67.4, 'idle', -178, { soft: 1.6 }).go(83.8, 0.95, [[4.2, 0.03, 5.4], [8.6, 0.03, 2.2], [12.6, 0.03, 0.4]], 'walk'), [])
    s.look(edward, will, 0, 68); s.look(will, edward, 0, 38); s.look(will, eleanor, 38, 40.6); s.look(will, edward, 41, 70); s.look(alice, eleanor, 0, 12); s.look(alice, eleanor, 17, 24); s.look(alice, will, 27, 68); s.look(eleanor, alice, 0, 25); s.look(eleanor, will, 27, 70); s.look(alice, edward, 70, 83); s.look(edward, alice, 70, 83)
    // Tiny lights answer the queen's hand, dance, and close into a crown that nobody can hold.
    const n = 24, sparks = new Sparks(n, '#ffab1f', 0.12, true), dust = new Sparks(n * 4, '#ffb83d', 0.034, true), from = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3()
    s.scene.add(sparks.object, dust.object)
    const spot = (i: number, u: number, out: THREE.Vector3) => {
      const born = smooth(u, 6.6 + i * 0.12, 8 + i * 0.12), a = (i / n) * TAU + u * (i % 2 ? 1.3 : 0.9), r = 0.62 + 0.22 * Math.sin(u * 1.7 + i * 1.3), k = smooth(u, 11.6, 13.6), h = alice.group.position, c = (i / n) * TAU + u * 0.8, up = smooth(u, 17, 24)
      out.set(lerp(from.x, h.x + Math.cos(a) * r, born), lerp(from.y, 0.95 + 0.5 * Math.sin(u * 1.4 + i * 2.1), born), lerp(from.z, h.z + Math.sin(a) * r, born))
      out.x = lerp(out.x, h.x + Math.cos(c) * (0.2 + up * 2.2), k); out.y = lerp(out.y, 1.36 + (i % 3 === 0 ? 0.13 : 0) + up * 4.5, k); out.z = lerp(out.z, h.z + Math.sin(c) * (0.2 + up * 2.2), k)
      return born * (1 - smooth(u, 21, 25))
    }
    const curl = new THREE.CatmullRomCurve3([[-0.05, 0.02], [-0.02, 0.09], [0.03, 0.03], [0.07, 0.1], [0.12, 0.02]].map(([x, y], i) => new THREE.Vector3(x, y, 0.02 * (i % 2)))), ribbon = new THREE.Mesh(new THREE.TubeGeometry(curl, 30, 0.012, 5), new THREE.MeshStandardMaterial({ color: '#f08aa6', roughness: 0.55 })); s.scene.add(ribbon)
    // The moon lies on the water of the fountain.
    const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#b57bff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); mirror.position.set(4.75, 0.615, 11.25); s.scene.add(mirror)
    // One petal falls onto the water, and a dove finds no rest.
    const petal = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10).scale(1, 0.7, 1), new THREE.MeshStandardMaterial({ color: '#ff9dbd', side: THREE.DoubleSide, roughness: 0.7 })); s.scene.add(petal)
    const dove = new Flock(1, '#ffffff', (_, t, out) => { const u = Math.max(0, t - 91); out.set(4.6 + Math.sin(u * 2.2) * 0.9 - u * 0.5, 2 + 0.5 * Math.sin(u * 3) * Math.exp(-u * 0.3) + u * u * 0.09, 6 - u * u * 0.32); return t > 89.6 && t < 101 ? 0.36 : 0 }, 12); s.scene.add(dove.object)
    s.on((t) => {
      const late = smooth(t, 83, 92), up = smooth(t, 88, 94), turned = smooth(t, 98.6, 105.6)
      if (t > 80) blend(s, DAY, DUSK, late)
      s.sun.color.lerp(violet, turned * 0.7); sky.color.copy(bright).lerp(dim, late * 0.92); glass.emissiveIntensity = 0.9 * smooth(t, 86, 91)
      moon.position.set(-46, lerp(6, 40, smooth(t, 87, 98)), -118); ring.position.copy(moon.position); ring.position.z += 8
      moon.material.opacity = up; moon.material.color.copy(silver).lerp(violet, turned); ring.material.opacity = up * (0.3 + 0.6 * turned); moon.visible = ring.visible = up > 0
      for (const { h, l, at } of lights) { const k = smooth(t, at, at + 0.7); h.material.opacity = k * (0.9 + 0.1 * Math.sin(t * 8 + at)); if (l) l.intensity = 2.6 * k }
      const lift = during(t, 6, 14.6, 1); reach(eleanor, 'L', p.set(3.55, 1.3, 9.2), lift); eleanor.bone('handL')!.getWorldPosition(from)
      for (let i = 0; i < n; i++) { const on = spot(i, t, p); sparks.set(i, p.x, p.y, p.z, on); for (let k = 0; k < 4; k++) { spot(i, t - 0.08 * (k + 1), p); dust.set(i * 4 + k, p.x, p.y, p.z, on * (0.8 - k * 0.18)) } }
      sparks.flush(); dust.flush()
      wave(will, 'R', t * 1.4, during(t, 27, 30.6))
      // He turns the boy's shield, so that it stands between William and those behind him.
      const on = during(t, 45.6, 56, 1); reach(edward, 'L', p.set(1.62, 0.86, 7.05), on); reach(edward, 'R', p.set(1.42, 1.02, 6.72), during(t, 62.6, 69, 1))
      lifted(eleanor, 0.55 * (1 - smooth(t, 24.4, 25.6)) + 0.001); lifted(edward, 0.4 * smooth(t, 25.4, 26.4) * (1 - smooth(t, 67.4, 68.6)))
      // Alice's ribbon has slipped. She ties it again, held by everyone she has.
      const near = during(t, 71.6, 83.4, 1.2); reach(edward, 'R', p.copy(alice.group.position).setY(0.98), near); reach(edward, 'L', p.copy(will.group.position).setY(1.02), near)
      reach(alice, 'R', q.copy(alice.group.position).add(p.set(-0.12, 1.12, 0.1)), during(t, 78.4, 82.8)); alice.bone('head')!.getWorldPosition(q); const tied = smooth(t, 78.4, 80.4), slip = smooth(t, 70, 71.6); ribbon.position.set(q.x - 0.13, q.y + lerp(0.08, -0.28, slip * (1 - tied)), q.z - 0.08); ribbon.rotation.z = slip * (1 - tied) * 0.9; ribbon.visible = t < 90
      const f = clamp(t / 4.6, 0, 1), trembling = t > 100 ? 0.012 * Math.sin(t * 38) * during(t, 102, 107) : 0
      petal.position.set(4.7 + 0.35 * Math.sin(f * 7) * (1 - f), lerp(3.3, 0.62, f) + trembling, 11.4 + 0.2 * Math.cos(f * 6) * (1 - f)); petal.rotation.set(-1.5 + (1 - f) * Math.sin(f * 14), 0, f * 4)
      mirror.material.opacity = 0.75 * smooth(t, 96, 103); mirror.scale.set(1 + 0.05 * Math.sin(t * 2.3) + trembling * 5, 1, 0.82 + 0.06 * Math.sin(t * 3.1 + 1) - trembling * 5)
      dove.fly(t); petals.time.value = t; petals.power.value = 0.35 + 0.65 * smooth(t, 70, 74)
    })
    await s.folk('citizen', [{ at: [-1.6, 0.03, 6.6], for: 9, do: 'bow', rate: 0.5, face: -130 }, { at: [-3.6, 0.03, 3.8], for: 6, face: -90 }, { at: [-3.2, 0.03, -1.4], for: 8, do: 'bow', rate: 0.5, face: -100 }], { tint: CLOTHES[4], bare: true })
    await s.folk('citizen', [{ at: [-15, 0.02, -3], for: 5, face: 90 }, { at: [-15, 0.02, 9], for: 8, face: 90 }], { tint: CLOTHES[3], bare: true })
    await s.folk('citizen', [{ at: [13.6, 0.03, 8], for: 5, face: -90 }, { at: [13.6, 0.03, -8], for: 5, face: -90 }], { speed: 0.9 })
    await s.folk('anne', [{ at: [9.8, 0.03, -5.6], for: 12, face: -60 }, { at: [4, 0.03, -7.4], for: 9, face: 160 }, { at: [0.4, 0.03, -4.4], for: 5 }])
    await s.folk('bishop', [{ at: [11.6, 0.03, 4.8], for: 15, face: -110 }, { at: [10.6, 0.03, 7], for: 10, face: -150 }], { speed: 0.7 })
    butterflies(s, [[7, 1.2, 9.6], [0, 1, 9.4], [-3.6, 1, 6], [8, 1.3, 9.4], [6.6, 1.3, 2.4]])
    birds(s, 7, '#fff3e2', [0, 15, 0], 16, 0.32)
    const petals = flurry(300, [22, 9, 22], [4, 3.6, 6], '#ffb3cc', 0.06, [0.5, -0.42, 0.2]); s.scene.add(petals.object)
    s.shots = film([
      [0, 44, [2.7, 2.5, 7.2], [4.8, 2.6, 11.6], [2, 1.05, 7.7], [3.7, 0.9, 9.5]],
      [5, 36, [2.5, 1.15, 7.3], [3.5, 1.05, 9.2], [2.6, 1.1, 7.45], [3.5, 1.05, 9.2]],
      [11.8, 42, [2.7, 0.95, 6.9], [3.3, 1.15, 9.2], [2.9, 0.95, 7.1], [3.3, 1.2, 9.2]],
      [18, 36, [2.7, 1.15, 7.6], [3.6, 1.05, 9.2], [2.5, 1.2, 7.4], [3.55, 1.1, 9.2]],
      [23.6, 44, [3.5, 1.05, 5.2], [1.6, 0.9, 7], [3.2, 0.95, 5.1], [1.6, 0.9, 7]],
      [30.6, 36, [2.6, 1.05, 5.5], [1.55, 0.95, 7], [0.6, 1.05, 8.4], [1.5, 0.95, 6.95], { path: (k) => [1.55 + Math.sin(0.6 - k * 1.1) * 1.8, 1.08, 7 - Math.cos(0.6 - k * 1.1) * 1.8] }],
      [40, 38, [2.9, 1.1, 5.7], [1.5, 0.95, 7], [2.7, 1.05, 5.8], [1.5, 0.95, 7]],
      [47, 34, [2, 1.05, 5.5], [1.6, 1.02, 7], [1.7, 1.05, 5.5], [1.6, 1, 7]],
      [56, 28, [2.35, 1.1, 5.95], [1.12, 1.04, 6.6], [2.2, 1.1, 6], [1.12, 1.05, 6.6]],
      [61.6, 32, [0.7, 1.25, 5.6], [1.95, 1.08, 7.3], [0.8, 1.2, 5.75], [1.95, 1.05, 7.3]],
      [70, 40, [1.8, 1.25, 4.5], [2, 1.1, 7.3], [1.9, 1.25, 4.1], [2.05, 1.1, 7.3]],
      [77.4, 40, [1.9, 1.25, 4.1], [2.05, 1.1, 7.3], [1.2, 1.7, 2.4], [2.1, 1.2, 7.4]],
      [84.6, 52, [-1, 2, 9.4], [8, 1.6, 2], [-2.6, 2.8, 11], [6, 4.4, -6]],
      [91, 50, [3.6, 1.4, 8.6], [4, 2.4, 0], [3.2, 1.6, 8.4], [-6, 7, -20]],
      [98.4, 40, [6, 2, 6], [-14, 12.6, -38], [6.2, 2, 6.4], [-14, 13.4, -38], { fov2: 26 }],
      [104.4, 36, [3.3, 1.9, 8.9], [4.8, 0.6, 11.4], [3.7, 1.5, 9.5], [4.75, 0.6, 11.3]],
    ])
  },
}

// ---------------------------------------------------------------- C3

const invasion: Scene = {
  id: 'invasion', title: 'The invasion', seconds: 105, light: '#a67bff',
  lines: cards(105, [
    [1, 'Guard', 'Have you ever seen a moon like that?', 'speech', 'first'],
    [5.6, 'Second guard', 'Keep your eyes on the road.', 'speech', 'second'],
    [14, 'Guard', 'Riders! To the square!', 'speech', 'first'],
    [26, 'Second guard', 'Hold the bridge!', 'speech', 'second'],
    [31, 'Rider', 'Stand aside. We are not here for you.', 'speech', 'rider'],
    [41, null, 'The invaders passed the treasury without looking.', 'left'],
    [54, 'Rider', 'Leave the gold.', 'speech', 'rider'],
    [58.6, 'Rider', 'Find the children.', 'speech', 'rider'],
    [68, null, 'They came for something no treasury could replace.', 'top'],
    [81, 'Eleanor', 'William. Alice.'],
    [85.4, 'Edward', 'To the nursery!'],
    [96, null, 'Two children woke before their parents could reach them.'],
  ]),
  needs: ['palace-garden', 'rider', 'horse-black', 'horse-white', 'roland', 'citizen', 'edward', 'eleanor'],
  async build(s) {
    s.stageLook(NIGHT); s.open(GARDEN)
    const garden = await s.place('palace-garden'), foot = footing(garden), sky = s.material(garden, 'sky') as unknown as THREE.MeshBasicMaterial, glass = s.material(garden, 'glass')
    sky.color.set('#43307a'); glass.emissive.set('#ffb55a')
    const moon = halo('#b06bff', 46), disc = new THREE.Mesh(new THREE.CircleGeometry(6.4, 48), new THREE.MeshBasicMaterial({ color: '#c08aff', toneMapped: false, fog: false })), sick = new THREE.Color('#b06bff')
    moon.position.set(-47, 41, -128); disc.position.set(-46, 40, -122); disc.lookAt(-4, 2, 4); s.scene.add(moon, disc); s.sun.color.set('#8ea2e8').lerp(sick, 0.6)
    // The lamps along the river go out as the riders pass them.
    const lights = POSTS.map((p, i) => { const h = halo('#ffb65c', 1.1); h.position.set(...p); s.scene.add(h); return { i, h, l: i % 2 ? null : s.lamp('#ffa24a', 2.6, [p[0], p[1] + 0.5, p[2]], 6), out: i < 4 ? 39.6 + i * 0.5 : 42 + (i - 4) * 0.5 } })
    const strikes: [ReturnType<typeof bolt>, number][] = ([[[-17, 0, -16], 15], [[-9, 0, -20], 19.4], [[14, 0, 11.4], 68], [[14.4, 0, -11.6], 71]] as [Point, number][]).map(([at, t], i) => { const b = bolt(at, 26, '#a86bff', i + 3); s.scene.add(b.object); return [b, t] })
    const flash = s.lamp('#b98aff', 0, [2, 12, 0], 60), wave0 = halo('#b678ff', 1)
    wave0.position.set(-4.6, 1.2, 2); s.scene.add(wave0)
    const last = halo('#ffc36b', 9); last.position.set(26.3, 34.2, -101); s.scene.add(last)
    s.on((t) => {
      glass.emissiveIntensity = 0.9 * (1 - smooth(t, 70, 78)); last.material.opacity = (0.4 + 0.6 * smooth(t, 56, 62)) * (0.9 + 0.1 * Math.sin(t * 7)) * (t > 95 ? 0.75 + 0.25 * Math.sin(t * 31) : 1)
      for (const { i, h, l, out } of lights) { const p = (1 - smooth(t, out, out + 0.5)) * (0.88 + 0.12 * Math.sin(t * 9 + out * 40)) * (i === 5 ? smooth(t, 2.4, 3) : 1); h.material.opacity = p; if (l) l.intensity = 2.6 * p }
      let lit = 0
      for (const [b, at] of strikes) { const u = t - at, p = u < 0 || u > 0.8 ? 0 : (1 - u / 0.8) * (0.6 + 0.4 * Math.sin(u * 60)); b.show(p); lit = Math.max(lit, p) }
      const u = t - 34.4, pulse = u < 0 || u > 1.6 ? 0 : 1 - u / 1.6
      flash.intensity = lit * 620 + pulse * 260; wave0.scale.setScalar(2 + Math.max(0, u) * 9); wave0.material.opacity = pulse * 0.6
    })
    // Two guards by the bridge. One lights a lamp, the other cannot look away from the moon.
    const first = await cast(s, 'citizen', new Role([-2.5, 0.03, 3.3], -130).turn(9.4, -60).turn(13.4, -120).turn(15.8, 80).go(18.6, 1.6, [[-4.4, 0.03, 2.6]], 'walk', { face: -92 }).do(35, 'defeat', -92, { rate: 1.7, soft: 0.2 }).do(39, 'idle', 0, { soft: 1.6 }).go(41, 1.5, [[-2.4, 0.03, 3.6], [-2.1, 0.03, 6.4], [-1.4, 0.03, 10.4]], 'walk'), [], 1, 'first')
    const second = await cast(s, 'citizen', new Role([-3.2, 0.03, 4.0], -150).turn(16, -100).go(18.2, 1.7, [[-4.4, 0.03, 1.4]], 'walk', { face: -88 }).do(34.8, 'defeat', -88, { rate: 1.9, soft: 0.2 }).do(37.4, 'idle', 0, { soft: 1.4 }).go(41.4, 1.5, [[-2.7, 0.03, 2.8], [-1.7, 0.03, 4.8], [0.2, 0.03, 8.6]], 'walk'), [], 0.98, 'second')
    s.polite(first, second)
    s.look(first, [-46, 40, -122], 0.6, 5); s.look(second, first, 5, 9); s.look(second, [-46, 40, -122], 0, 5)
    const p = new THREE.Vector3()
    s.on((t) => { reach(second, 'R', p.set(-3.45, 1.7, 4.75), during(t, 1, 5)); reach(second, 'R', p.set(-4.35, 1.05, 2.4), during(t, 37.8, 41)); reach(first, 'L', p.set(-4.35, 1.05, 1.7), during(t, 37.8, 41)) })
    // Four riders in one file: along the river, over the bridge and round the square, to the steps of the palace.
    const mounts: Awaited<ReturnType<Stage['rider']>>[] = []
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 0.45 : -0.45, z = 2 + side, late = i * 0.55, end = ([[9.4, 0.03, 0.4], [7.6, 0.03, -2.6], [7.2, 0.03, 3], [5.2, 0.03, 0.2]] as Point[])[i], gate = [-12.9 - i * 1.7, i ? 0.02 : 0.2, z] as Point
      const rest: Point = i ? [-14.6 - (i - 1) * 0.9, 0.02, i === 1 ? 2.3 : 4 + i] : gate
      const m = await s.rider('rider', 'horse-black', [{ t: 0, at: [-15 + side, 0.02, -36 - i * 2.4] }, { t: 11, at: [-15 + side, 0.02, -36 - i * 2.4], do: 'gallop' }, ...go(12.6 + late * 0.4, 4.6, [[-15 + side, 0.02, -36 - i * 2.4], [-15 + side, 0.02, -8], [-14.8, 0.02, 0.4], rest], 'gallop', { do: 'idle', face: 88, soft: 0.8 }), ...go(37.4 + late, 4.2, [rest, [-13.4, 0.03, z], ...bridge(z), [-2.6, 0.03, z - 0.4], [1.2, 0.03, -5 + side], [5.6, 0.03, -5.8 + side], end], 'gallop', { do: 'idle', face: 84, soft: 0.9 }), ...(i ? [] : go(63, 1.6, [end, [11, 0.03, -1.4]], 'walk', { face: 150 }))])
      if (!i) s.cast.rider = s.actors.at(-1)!
      mounts.push(m)
    }
    const lead = s.cast.rider
    s.on((t) => { for (const m of mounts) m.group.visible = t > 11; const q = lead.group.getWorldPosition(p); reach(lead, 'R', q.set(q.x + 0.3, q.y + 1.95, q.z + 0.1), during(t, 52.4, 56.4)) })
    s.look(lead, [14, 4, 0.6], 53, 57.4); s.look(lead, [22.8, 34.6, -103], 57.6, 80)
    // People run for shelter; a baker pulls a child out of the way.
    for (const [i, [a, b]] of ([[[1.4, 0.03, 0.4], [1, 0.03, 9.6]], [[4.4, 0.03, -3], [12.6, 0.03, -7.8]], [[2.6, 0.03, 3.2], [9.8, 0.03, 8.4]], [[-0.4, 0.03, -2.6], [5.4, 0.03, -11]]] as [Point, Point][]).entries()) {
      const c = dressed(await cast(s, 'citizen', new Role(a, -80).go(38.6 + i * 0.5, 2.4, [b], 'walk'), [], 0.96), CLOTHES[i]); for (const n of ['weapon', 'shield']) c.bone(n)?.scale.setScalar(1e-4)
      if (i) s.polite(c)
      s.on((t) => { c.group.visible = t > 34 && t < 52 })
      if (!i) { const small = dressed(await cast(s, 'citizen', new Role([0.7, 0.03, 0.2], -80).go(38.6, 2.4, [[0.4, 0.03, 9.4]], 'walk'), [], 0.62), CLOTHES[5]); for (const n of ['weapon', 'shield']) small.bone(n)?.scale.setScalar(1e-4); s.on((t) => { small.group.visible = c.group.visible; reach(c, 'L', p.copy(small.group.position).setY(0.7), smooth(t, 38, 38.8)) }) }
    }
    // Sir Roland is there, at the far end, and cannot get through.
    const white = await s.rider('roland', 'horse-white', [{ t: 0, at: [2.6, 0.03, -16], face: 0 }, ...go(44, 3.6, [[2.6, 0.03, -16], [2.8, 0.03, -10.4]], 'gallop', { do: 'idle', face: 10, soft: 0.6 })])
    s.on((t) => { white.group.visible = t > 42 && t < 60 })
    const mist = flurry(420, [9, 4, 3], [2.8, 1.8, -8], '#8b4ce0', 0.34, [3.2, 0.4, 0.5]), smoke = flurry(260, [30, 5, 30], [2, 2.2, 2], '#8b5ce6', 0.09, [0.9, 0.5, -0.4]), flies = flurry(70, [30, 2.4, 30], [-2, 1.2, 4], '#ffe08a', 0.06, [0.1, 0.05, 0.08])
    s.scene.add(mist.object, smoke.object, flies.object); s.on((t) => { mist.time.value = smoke.time.value = flies.time.value = t; mist.power.value = during(t, 45, 58, 1.2); smoke.power.value = 0.7 * smooth(t, 14, 24); flies.power.value = 1 - smooth(t, 8, 14) })
    birds(s, 12, '#1c1533', [4, 13, -6], 14, 0.4, 0.3)
    // Inside the arcade of the palace the parents run for the stairs.
    const run = (z: number): Point[] => [-7, -3, 1, 5, 8].map((v) => foot.on(18.3 + (z ? 0.95 : 0), v + z, 2.4))
    const eleanor = await cast(s, 'eleanor', new Role(run(0)[0], 0).go(80.2, 2.5, run(0).slice(1), 'run', { face: 0 }).turn(87.2, 10), []), edward = await cast(s, 'edward', new Role(run(-0.5)[0], 0).go(80.6, 2.6, run(-0.4).slice(1), 'run', { face: 0 }), [])
    const torch = [-6, 0, 6].map((z) => s.lamp('#ffb05a', 0, [18.4, 3.3, z], 9))
    s.on((t) => { const on = t > 79.4 && t < 95; eleanor.group.visible = edward.group.visible = on; torch.forEach((l, i) => { l.intensity = on ? 11 * (0.8 + 0.2 * Math.sin(t * 11 + i * 2)) : 0 }); reach(edward, 'R', p.copy(eleanor.group.position).setY(eleanor.group.position.y + 1.05), during(t, 85.4, 90)) })
    s.shots = film([
      [0, 44, [-1.4, 1.5, 7], [-4.2, 1.5, 3.9], [-1.7, 1.45, 6.7], [-4.2, 1.6, 3.8]],
      [5.4, 50, [-2.4, 1.1, 6.6], [-6, 2.2, 1], [-2.2, 1.2, 6.9], [-10, 6.4, -9]],
      [12, 52, [-16.1, 0.8, 0.6], [-14.9, 1.7, -14], [-16.3, 0.9, 2.4], [-14.9, 1.7, -9]],
      [18.4, 46, [-18.4, 1.2, 6.6], [-14.9, 1.6, -2], [-17.6, 1.5, 6.8], [-14.2, 1.6, 1]],
      [25, 46, [-1.6, 1.5, 3.9], [-7.4, 1.5, 1.9], [-1.9, 1.4, 3.6], [-7.4, 1.5, 1.9]],
      [30.6, 38, [-9.4, 2.5, 2.5], [-12.9, 2.25, 1.6], [-9.7, 2.45, 2.4], [-12.9, 2.25, 1.6]],
      [34, 48, [-0.6, 1.3, 0.2], [-5, 1.1, 2.1], [-0.9, 1.2, 0.4], [-4.6, 0.95, 2.1]],
      [39.4, 54, [0.4, 1.35, 3.6], [-8, 1.9, 2], [3, 1.2, 1.4], [1, 1.3, -3.6]],
      [46, 50, [4.4, 1.3, -1.6], [2.8, 1.9, -9.6], [4.2, 1.3, -1.2], [2.8, 1.9, -9.6]],
      [52, 40, [12, 1.35, 3], [9, 2, 0.4], [11.8, 1.3, 2.7], [9.1, 2.1, 0.4]],
      [57.8, 32, [11, 1.7, 2.3], [9.3, 2.35, 0.4], [10.8, 1.7, 2], [9.3, 2.38, 0.4]],
      [66.6, 60, [5.4, 1.2, 5.6], [13, 4.6, 0], [4.4, 1.4, 6.8], [15, 6.6, -2]],
      [72.4, 50, [4.4, 1.7, 6.4], [16, 24, -104], [5, 2, 4.4], [21, 31, -104], { fov2: 32 }],
      [80, 52, [18.6, 1.9, 6.6], [18.5, 1.8, -4], [18.6, 1.9, 11.6], [18.6, 1.8, 2]],
      [85.6, 40, [17.5, 1.95, 10.8], [18.75, 1.9, 7.5], [17.6, 1.95, 11.1], [18.75, 1.9, 7.8]],
      [94, 34, [5, 2.2, 3], [25, 33, -101], [6, 2.2, 0], [26.3, 34.2, -101], { fov2: 7 }],
    ])
  },
}

// ---------------------------------------------------------------- C4

const lost: Scene = {
  id: 'lost', title: 'The lost heirs', seconds: 120, light: '#c88bff',
  lines: cards(120, [
    [1, 'Alice', 'William, the whole garden went dark.'],
    [6, 'William', 'Stay beside me.'],
    [14, 'Rider', 'Come with me. You will not be harmed.'],
    [19, 'William', 'Then leave us alone.'],
    [27, 'Alice', 'I want Mother.'],
    [32, 'William', 'Look at me, Alice. Not him.'],
    [41, 'William', 'You cannot take my sister.'],
    [47, 'Rider', 'I have orders.'],
    [56, 'Eleanor', 'William!'],
    [60.4, 'Alice', 'Mother!'],
    [73.4, null, 'The room was exactly as they had left it.', 'top'],
    [78, null, 'Except for the children.', 'top'],
    [83.4, 'Edward', 'E. Is that meant for me?'],
    [89, 'Eleanor', 'Who steals a child and leaves a toy?'],
    [97, 'Edward', 'I cannot promise it will be easy.'],
    [102, 'Edward', 'I promise I will bring them home.'],
    [111, null, 'For the first time, Whitehaven knew the sound of an empty room.'],
  ]),
  needs: ['royal-nursery', 'william', 'alice', 'rider', 'eleanor', 'edward', 'carved-horse'],
  async build(s) {
    const L = this.lines
    s.stageLook(NURSERY); s.open({ ground: [-2.9, 2.9, -1.6, 3.2], wide: 0.75, high: 2.9, far: 4.4 })
    await s.place('royal-nursery'); const leaf = fourth(s)
    const lamps = [s.lamp('#ffb870', 5, [0.24, 1.35, -3.2], 7), s.lamp('#ffb870', 5, [3.5, 2.1, -1.35], 7), s.lamp('#ffdcc0', 6, [0, 3.6, 1.5], 9)], full = lamps.map((l) => l.intensity)
    const gate = portal(1.05), burn = s.lamp('#b56bff', 0, [2.1, 1.4, 0], 9), GONE = 64.6
    gate.object.position.set(2.75, 1.32, -0.1); gate.object.rotation.y = -Math.PI / 2 + 0.25; s.scene.add(gate.object)
    const will = await cast(s, 'william', new Role([0.7, 0, -1.4], -40).turn(4.6, -84).go(8, 1.3, [[-0.1, 0, -0.9], [0.1, 0, -0.5]], 'walk', { face: 84 }).do(15.6, 'shield', 84, { soft: 0.4 }).do(31, 'idle', -118, { soft: 0.6 }).turn(37.4, 84).do(41.4, 'hit', 84, { rate: 0.75, soft: 0.4 }).turn(44.6, 84).go(52, 1.2, [[-0.3, 0, -0.52]], 'walk', { face: 88 }), L)
    const alice = await cast(s, 'alice', new Role([-0.75, 0, -1.5], 40).go(9, 1.2, [[-0.62, 0, -0.75]], 'walk', { face: 80 }).turn(26.6, 76).do(39, 'cower', 80, { soft: 0.6 }).do(59.8, 'reach', 40, { rate: 0.7, soft: 0.4 }), L)
    const rider = await cast(s, 'rider', new Role([2.75, 0, -0.1], -90).go(13, 0.9, [[1.75, 0, -0.25]], 'walk', { face: -98 }).go(26.4, 0.7, [[1.05, 0, -0.35]], 'walk', { face: -100 }).do(56, 'command', -100, { rate: 0.6, soft: 0.8 }), L)
    const eleanor = await cast(s, 'eleanor', new Role([1.05, 0, 5.15], 188).go(63.6, 1.9, [[0.7, 0, 3], [-0.2, 0, 1.4], [-0.95, 0, 0.45]], 'run', { face: -170 }).do(70, 'bow', -170, { rate: 0.6, soft: 0.8 }).turn(74.4, 118, { soft: 1.6 }).turn(80.4, 70, { soft: 0.9 }).turn(96, 82), L)
    const edward = await cast(s, 'edward', new Role([1.4, 0, 5.75], 180).go(65, 1.5, [[1.1, 0, 3.1]], 'walk', { face: 200 }).go(79.4, 0.9, [[0.55, 0, 0.75]], 'walk', { face: -120, do: 'defeat', rate: 1.2, soft: 0.6 }).turn(91.6, -80, { soft: 1.4 }), L)
    s.look(alice, will, 0, 12); s.look(alice, rider, 13, 31); s.look(alice, will, 32, 38); s.look(will, alice, 4, 8); s.look(will, rider, 13, 31); s.look(will, alice, 31.4, 37); s.look(will, rider, 38, 60); s.look(rider, will, 13, 62)
    s.look(edward, eleanor, 92, 95); s.look(edward, [0.9, 0.4, 1.8], 95.6, 99.4); s.look(edward, eleanor, 100.4, 1e9); s.look(eleanor, edward, 81, 1e9)
    const horse = await s.place('carved-horse', [0.15, 0, 0.15]), shield = will.bone('shield')
    const curl = new THREE.CatmullRomCurve3([[-0.16, 0.05], [-0.08, 0.1], [-0.01, 0.04], [0.06, 0.09], [0.13, 0.02], [0.2, 0.05]].map(([x, z], i) => new THREE.Vector3(x - 0.18, 0.008 + 0.012 * (i % 2), z + 0.2)))
    const ribbon = new THREE.Mesh(new THREE.TubeGeometry(curl, 50, 0.014, 5), new THREE.MeshStandardMaterial({ color: '#f08aa6', roughness: 0.55 })); ribbon.castShadow = true; s.scene.add(ribbon)
    // His shield, once the rider has taken it from him and laid it down.
    const down = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 24), new THREE.MeshStandardMaterial({ color: '#8a5c34', roughness: 0.75 })), rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, 32).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d6a84e', metalness: 0.6, roughness: 0.35 })); down.add(rim); down.castShadow = true; s.scene.add(down)
    const held = new THREE.Vector3(), up = new THREE.Vector3(), floor = new THREE.Vector3(0.15, 0, 0.15), motes = flurry(90, [7, 3, 7], [0, 1.5, 0], '#cdbcff', 0.022, [0.05, -0.06, 0.04]), embers = new Sparks(70, '#b56bff', 0.05); s.scene.add(motes.object, embers.object)
    tears(s, eleanor, (t) => during(t, 82, 112))
    const violet = new THREE.Color('#9fb4ff'), dawn = new THREE.Color('#ffd8b8')
    s.on((t) => {
      motes.time.value = gate.time.value = t
      gate.open.value = smooth(t, 11.6, 14) * (1 - smooth(t, GONE, GONE + 0.8))
      burn.intensity = 26 * gate.open.value * (1 + 0.2 * Math.sin(t * 13)) + 60 * smooth(t, 57, GONE) * (t < GONE ? 1 : 0) + 100 * Math.exp(-((t - GONE) ** 2) * 9)
      const out = 1 - 0.75 * smooth(t, 6, 8) * (1 - 0.35 * smooth(t, 70, 76)); lamps.forEach((l, i) => { l.intensity = full[i] * out * (0.95 + 0.05 * Math.sin(t * 8 + i * 3)) * (1 - 0.6 * during(t, 95, 121, 2)) })
      s.sun.color.copy(violet).lerp(dawn, smooth(t, 109, 119)); s.sky.intensity = 0.75 + 0.35 * smooth(t, 109, 119)
      for (let i = 0; i < 70; i++) { const u = (t * 0.35 + i * 0.618) % 1, a = i * 2.4 + t * 1.6, r = (1 - u) ** 1.5 * 2.6; embers.set(i, 2.6 - (1 - u) * 1.9 * ((i * 0.37) % 1), 1.3 + Math.sin(a) * r * 0.45, -0.1 + Math.cos(a) * r * 0.6, gate.open.value * Math.sin(u * Math.PI)) }
      embers.flush()
      const gone = t >= GONE; leaf(2.75 * smooth(t, 62.6, 64.2))
      will.group.visible = alice.group.visible = !gone; rider.group.visible = t > 12.6 && !gone; eleanor.group.visible = t > 55; edward.group.visible = t > 62; reach(eleanor, 'L', up.set(1.2, 1.25, 4.5), during(t, 55.4, 62.6))
      // The shield is not struck away. The rider takes it gently, and puts it on the floor.
      const took = smooth(t, 44.6, 46), laid = smooth(t, 48.6, 50.6); shield?.scale.setScalar(t > 45.4 ? 1e-4 : 1); down.visible = t > 45.4
      reach(rider, 'R', up.set(lerp(0.42, 0.72, laid), lerp(0.95, 0.3, laid), lerp(-0.4, 0.1, laid)), during(t, 43.8, 51.4)); rider.group.position.y -= 0; down.position.set(lerp(0.4, 0.75, laid), lerp(0.95, 0.03, laid), lerp(-0.38, 0.25, laid)); down.rotation.set(0, 0, lerp(-1.5, 0, laid)); if (took < 1 && t < 45.4) down.visible = false
      reach(alice, 'R', up.copy(will.group.position).setY(0.95), Math.max(during(t, 27, 38), smooth(t, 52, 53.4) * (1 - smooth(t, 59.6, 60.2))))
      if (t > 57) { rider.bone('handR')!.getWorldPosition(held); reach(rider, 'R', up.set(0.75, 1.55, -0.4), smooth(t, 57, 58.4)) }
      const lift = smooth(t, 82.6, 84.6), fall = clamp((t - GONE) / 0.55, 0, 1); horse.visible = gone; ribbon.visible = gone
      reach(edward, 'L', up.copy(floor).setY(lerp(0.3, 0.74, lift)).lerp(held.set(lerp(0.2, 0.3, smooth(t, 91.6, 93.4)), lerp(0.74, 1.2, smooth(t, 91.6, 93.4)), lerp(0.4, 0.9, smooth(t, 91.6, 93.4))), lift), smooth(t, 81.4, 82.6) * (1 - 0.55 * smooth(t, 99, 101)))
      if (t > 82.8) { inHand(edward.bone('handL')!, horse); horse.rotation.set(0, 0.3 + Math.PI * (1 - smooth(t, 91.4, 92.6)), 0) } else { horse.position.copy(floor).setY((1 - fall * fall) * 0.9 + 0.09 * Math.abs(Math.sin(clamp((t - GONE - 0.55) * 5, 0, Math.PI)))); horse.rotation.set(0, -0.5, (1 - fall) * 1.4) }
      // She lifts the ribbon to her face, and later holds it with both hands.
      const h = eleanor.group.position, face = smooth(t, 77.4, 79.4), low = smooth(t, 90, 92.6)
      if (t > 74.6) { up.set(h.x + 0.24 * face, lerp(lerp(0.4, 1.32, face), 1.05, low), h.z + lerp(-0.25, 0.12, face)); reach(eleanor, 'R', up, smooth(t, 74.6, 76)); reach(eleanor, 'L', held.copy(up).setY(up.y - 0.04), low * (1 - smooth(t, 101, 102.4))); if (t > 76) { eleanor.bone('handR')!.getWorldPosition(held); ribbon.position.set(held.x + 0.16, held.y - 0.03, held.z - 0.18) } } else ribbon.position.set(0, 0, 0)
      reach(edward, 'R', up.set(h.x + 0.22, 1.05, h.z + 0.14), smooth(t, 100.6, 102))
    })
    s.shots = film([
      [0, 44, [1.7, 1.1, 1.5], [-0.3, 0.9, -1.5], [1.3, 1.05, 1.1], [-0.3, 0.9, -1.4]],
      [8.6, 46, [-1.7, 0.95, 0.5], [1, 1.1, -0.7], [-1.9, 0.95, 0.35], [1.8, 1.2, -0.4]],
      [18.6, 40, [1.5, 1.05, 0.9], [-0.1, 0.95, -0.6], [1.35, 1, 0.75], [-0.1, 0.95, -0.6]],
      [26, 34, [0.9, 1, 0.65], [-0.35, 0.92, -0.65], [0.7, 0.98, 0.55], [-0.38, 0.92, -0.66]],
      [36.8, 38, [-1.1, 1.1, 0.4], [1, 1.35, -0.4], [-1, 1.1, 0.35], [1, 1.4, -0.4]],
      [40, 44, [-0.4, 1, 1.9], [0.45, 0.95, -0.4], [-0.2, 0.95, 1.7], [0.55, 0.9, -0.3]],
      [46.8, 26, [-0.2, 1.25, 0.6], [1.05, 1.62, -0.35], [-0.15, 1.25, 0.55], [1.05, 1.6, -0.35]],
      [55, 40, [0.1, 1.45, 4.3], [1.05, 1.42, 5.15], [0.2, 1.45, 4.3], [1.05, 1.42, 5.1]],
      [59.4, 46, [-2.5, 1.15, 1.2], [0.4, 1.05, -0.4], [-2.3, 1.1, 1.1], [0.5, 1.05, 0.4]],
      [66.6, 50, [-2.6, 1.5, 2.6], [0, 0.6, -0.6], [-2.2, 1.3, 2.4], [0, 0.55, -0.6]],
      [73.4, 40, [1.5, 0.85, -0.7], [-0.9, 0.95, 0.5], [1.3, 0.85, -0.6], [-0.9, 1, 0.5]],
      [81, 34, [-0.95, 1, -0.45], [0.4, 0.95, 0.65], [-0.8, 1.02, -0.35], [0.4, 1.02, 0.65]],
      [85.4, 24, [-0.45, 1, -0.4], [0.24, 0.9, 0.45], [-0.4, 1, -0.35], [0.24, 0.9, 0.45]],
      [88.8, 34, [0.75, 1.5, 2.1], [-0.85, 1.35, 0.45], [0.65, 1.48, 2], [-0.85, 1.35, 0.45]],
      [95.6, 34, [-1.5, 1.5, 1.7], [0.5, 1.5, 0.75], [-1.4, 1.5, 1.65], [0.5, 1.5, 0.75]],
      [101, 36, [-0.2, 1.5, 2.9], [-0.2, 1.38, 0.6], [-0.2, 1.5, 2.6], [-0.2, 1.4, 0.6]],
      [109.4, 50, [0.8, 1.5, 2.9], [-0.1, 1.2, 0], [1, 1.6, 6.2], [0.3, 1.1, 0]],
    ])
  },
}
/** The nursery has only three walls in its file. This is the fourth, with the door that comes open too late. */
function fourth(s: Stage) {
  const plaster = new THREE.MeshStandardMaterial({ color: '#a893b4', roughness: 0.9 }), gilt = new THREE.MeshStandardMaterial({ color: '#d6a84e', roughness: 0.35, metalness: 0.7 }), wood = new THREE.MeshStandardMaterial({ color: '#7d6a92', roughness: 0.8 }), oak = new THREE.MeshStandardMaterial({ color: '#6b4436', roughness: 0.7 })
  const slab = (w: number, h: number, d: number, x: number, y: number, m: THREE.Material, z = 4.06, to: THREE.Object3D = s.scene) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.receiveShadow = true; to.add(b) }
  slab(4.4, 4.6, 0.1, -1.8, 2.3, plaster); slab(2.4, 4.6, 0.1, 2.8, 2.3, plaster); slab(1.2, 2.2, 0.1, 1, 3.5, plaster)
  for (const [w, x] of [[4.4, -1.8], [2.4, 2.8]]) { slab(w, 0.9, 0.06, x, 0.45, wood, 3.99); slab(w, 0.05, 0.1, x, 0.92, gilt, 3.98) } slab(8, 0.1, 0.12, 0, 3.4, gilt, 3.98)
  for (const x of [-3.9, -1.95, 0, 2.2, 3.9]) { slab(0.2, 3.4, 0.14, x, 1.7, wood, 3.97); slab(0.3, 0.12, 0.2, x, 3.3, gilt, 3.95) }
  for (const x of [0.36, 1.64]) slab(0.1, 2.5, 0.2, x, 1.25, gilt, 4.04); slab(1.38, 0.12, 0.2, 1, 2.5, gilt, 4.04)
  // The passage behind the door.
  slab(5, 3, 0.1, 1, 1.5, plaster, 7); slab(5, 0.05, 3, 1, -0.03, oak, 5.6); slab(5, 0.1, 3, 1, 3, plaster, 5.6)
  const door = new THREE.Group(); door.position.set(0.41, 0, 4.04); s.scene.add(door); slab(1.18, 2.42, 0.07, 0.59, 1.21, oak, 0, door); for (const y of [0.65, 1.75]) slab(0.8, 0.8, 0.09, 0.59, y, wood, 0, door)
  for (const z of [-0.07, 0.07]) slab(0.05, 0.16, 0.05, 1.05, 1.1, gilt, z, door); s.lamp('#ffb870', 4, [1.4, 2.2, 5.6], 5)
  return (open: number) => { door.rotation.y = open }
}

export const SHARED_ONE: Scene[] = [morning, family, invasion, lost]
