import * as THREE from 'three'
import type { Actor, Point } from './actor'
import { bolt, Fire, flurry, halo, Sparks } from './effects'
import { plait, reach, unarmed, wave } from './hands'
import { CAGE, COLD, STARS, trial, TRIAL, type Scene } from './scenes'
import { go } from './planets'
import { cards, film } from './script'
import { bread, during, dye, fireflies, footing, lanterns, letters, remember, roots, scratched, v, wagon, windows } from './props'
import { BOARD, muster, promise, river, RIVERSIDE, square, STONE } from './edward'
import type { Look, Stage } from './theatre'

/** King Richard's life, from the mountain side of the same river to tonight: five planets that open when his side is chosen. */

const { smoothstep: smooth, lerp } = THREE.MathUtils

// ---------------------------------------------------------------- B1

const friends: Scene = {
  id: 'b1', title: 'Two princes', seconds: 76, light: '#a99bff',
  lines: [
    { from: 1.4, to: 7, at: 'top', text: 'Every seventh day, a boy ran down a mountain to see his friend.' },
    { from: 8.2, to: 11.4, who: 'Stonecutter', of: 'mason', at: 'speech', text: 'Those are soft people, young prince!' },
    { from: 12, to: 15, who: 'Richard', of: 'youngrichard', at: 'speech', text: 'He beats me at chess!' },
    { from: 28.6, to: 31, who: 'Edward', of: 'youngedward', at: 'speech', text: 'Your move.' },
    { from: 34.4, to: 40.6, at: 'left', text: 'He let Edward win. He never told him.' },
    { from: 44.6, to: 48.4, who: 'Edward', of: 'youngedward', at: 'speech', text: 'We will settle everything on this board.' },
    { from: 49.2, to: 53, who: 'Richard', of: 'youngrichard', at: 'speech', text: 'And whoever loses gets the bread.' },
    { from: 66.6, to: 74.6, at: 'bottom', text: 'He thought: whatever happens, I have a friend down there.' },
  ],
  needs: RIVERSIDE,
  async build(s) {
    const { foot, pieces } = await river(s, (t) => smooth(t, 40, 45)), [ew, ez] = STONE.w, [rx, rz] = STONE.b, down: [number, number][] = [[30, -14], [28, -13], [24, -8.5], [18.5, -8], [14, -4.5], [12.5, 0.2], [9, 2.6], [6.6, 3.2]], over: [number, number][] = [[6.1, 2.9], [5.2, 2.5], [4.3, 2.8], [3.4, 2.4], [1.6, 2.6]]
    const run = foot.trail(0, 2.15, [...down, ...over], 'run', { face: -90 }), up = foot.trail(56, 1.75, [[6.6, 3.2], [9, 2.6], [12.5, 0.2], [14, -4.5]], 'run', { face: -70 }), top = up.at(-1)!.t
    const richard = await s.actor('youngrichard', [...run, { t: 26, at: foot.on(rx, rz), face: -90, cut: true }, { t: 49, at: foot.on(rx, rz), do: 'talk', rate: 0.7 }, { t: 53, at: foot.on(rx, rz) }, { ...up[0], cut: true }, ...up.slice(1)])
    const edward = await s.actor('youngedward', [{ t: 0, at: foot.on(-1.2, 2.7), face: 80 }, { t: 26, at: foot.on(ew, ez), face: 96, cut: true }, { t: 28.4, at: foot.on(ew, ez), do: 'talk', rate: 0.6 }, { t: 31.4, at: foot.on(ew, ez) }, { t: 44.4, at: foot.on(ew, ez), do: 'talk', rate: 0.6 }, { t: 48.6, at: foot.on(ew, ez) }, { t: 56, at: foot.on(-9.4, 4.8), face: 74, cut: true }])
    unarmed(richard); unarmed(edward)
    const mason = s.cast.mason = await s.actor('citizen', [{ t: 0, at: foot.on(12.6, -5.6), face: 60, do: 'bow', rate: 0.7 }, { t: 7.4, at: foot.on(12.6, -5.6), face: 90 }, { t: 10, at: foot.on(12.6, -5.6), face: 20 }, { t: 22, at: foot.on(12.6, -5.6), do: 'bow', rate: 0.7, face: 60 }]); unarmed(mason)
    mason.body.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.set('#8a86a4') } })
    s.look(mason, richard, 7, 21); s.look(richard, mason, 8, 9.6); s.look(edward, richard, 0, 25); s.look(edward, richard, 38, 54); s.look(richard, edward, 27, 32.4); s.look(richard, edward, 33.6, 36.4); s.look(richard, edward, 41, 54); s.look(richard, foot.on(-9.4, 4.8), top, 1e9); s.look(edward, foot.on(14, -4.5), 56, 1e9)
    promise(s, edward, richard, 45, 53.6)
    // The bread under his arm, and the two moves: the one that wins, and the one he plays.
    const [half, other] = bread(s, 1), p = v(), dark = pieces[1][2], from = dark.position.clone(), winning = square(3, 3), kind = square(6, 4), spark = halo('#ffd78a', 0.34); other.visible = false; s.scene.add(spark)
    half.scale.set(1.5, 2.3, 1.5)
    s.on((t) => {
      half.visible = t < 24; if (t < 24) { richard.group.updateMatrixWorld(true); half.position.set(0.17, 0.86, 0.1).applyMatrix4(richard.group.matrixWorld); reach(richard, 'L', p.set(0.17, 0.8, 0.17).applyMatrix4(richard.group.matrixWorld)) }
      const seen = during(t, 31.6, 34.2, 0.5); spark.position.copy(winning).add(v(0, 0.02, 0)); spark.material.opacity = seen
      const a = smooth(t, 31.6, 33), b = smooth(t, 35.8, 37), at = from.clone().lerp(winning, a * 0.8).lerp(kind, b); at.y += 0.13 * Math.max(during(t, 31.6, 37, 0.8), 0)
      dark.position.copy(at); reach(richard, 'L', p.copy(at).add(v(0, 0.05, 0)), during(t, 31, 38, 0.8))
    })
    // Far below, a small lantern waves until it is gone.
    const flame = halo('#ffc15a', 1.7), light = s.lamp('#ffb24a', 0, [0, 1, 0], 6), near = halo('#ffc15a', 0.5); s.scene.add(flame, near)
    s.on((t) => {
      wave(edward, 'R', t, during(t, 57, 74.5, 0.8)); wave(richard, 'L', t, during(t, top + 0.8, 75, 0.8))
      edward.group.updateMatrixWorld(true); edward.bone('handR')!.getWorldPosition(p); const on = smooth(t, 57, 58) * (1 - smooth(t, 74, 75.6)); flame.position.copy(p); near.position.copy(p); light.position.copy(p); flame.material.opacity = 0.9 * on; near.material.opacity = on; light.intensity = 5 * on
    })
    s.shots = [
      { t: 0, pos: [34, 13.4, -15.5], pos2: [28.6, 10.8, -11.6], look: [22, 7.6, -6], look2: [16, 4.4, -4.6], fov: 54, ease: true },
      { t: 6.2, pos: [12.4, 4.4, 1.2], pos2: [11, 3.4, 3], look: [16, 4, -6.4], look2: [13, 2.8, -1.6], fov: 48, ease: true },
      { t: 11.6, pos: [5.6, 1.9, 6.2], pos2: [3.4, 1.8, 6.4], look: [11, 2, 1.2], look2: [4.4, 1, 2.6], fov: 48, ease: true },
      { t: 17.4, pos: [1.7, 2.2, 6.8], pos2: [0.9, 1.9, 5.6], look: [4.6, 0.9, 2.6], look2: [1, 1.1, 2.4], fov: 48, ease: true },
      { t: 26, pos: [-0.35, 1.72, 3.75], pos2: [-0.2, 1.7, 3.6], look: [0.7, 1.2, 2], fov: 44 },
      { t: 31.2, pos: [0.5, 1.9, 3], pos2: [0.45, 1.75, 2.85], look: [0.32, 1.02, 2.02], fov: 40 },
      { t: 33.6, pos: [0.05, 1.5, 3.05], pos2: [0.12, 1.48, 2.95], look: [1.08, 1.34, 2.05], fov: 36 },
      { t: 37.6, pos: [0.4, 1.7, 4], pos2: [0.3, 1.8, 4.5], look: [0.25, 1.2, 2], fov: 44 },
      { t: 44, pos: [0.3, 1.85, 3.9], pos2: [0.28, 1.76, 3.6], look: [0.25, 1.14, 2], fov: 44 },
      { t: 55.6, pos: [7.4, 2.6, -1.4], pos2: [9.6, 4, -6.4], look: [7.4, 1.1, 3], look2: [13.4, 3.7, -4.4], fov: 48, ease: true },
      { t: 61.6, pos: [15.6, 5.1, -5.4], pos2: [16.8, 6.2, -6], look: [6, 2.6, -1], look2: [2, 1.4, 0], fov: 46, ease: true },
    ]
  },
}

// ---------------------------------------------------------------- Blackthorn

const VILLAGE = { ground: [-3, 5, -12, 14] as [number, number, number, number], wide: 3, high: 11, far: 10 }
const HOME = { ground: [-3, 3, -2.2, 2.6] as [number, number, number, number], wide: 0.5, high: 2.7, far: 4 }
const FIRESIDE: Look = { exposure: 1.3, env: 0.14, sky: ['#cdb6a4', '#6a564c', 1.05], sun: [[9, 5.5, 1], 0.7, '#8f9fe0', 8], background: '#1b1118' }
/** Gives a green place its first snow. */
function snowed(s: Stage, place: THREE.Object3D) {
  for (const [name, color] of [['ground', '#dfe8fa'], ['leaf', '#c9d6ee']]) { const m = s.material(place, name); m.vertexColors = false; m.color.set(color); m.needsUpdate = true }
}

// ---------------------------------------------------------------- B2

const feast: Scene = {
  id: 'b2', title: 'Edmund and Rose', seconds: 80, light: '#ffb26a',
  lines: [
    { from: 1.2, to: 6.4, at: 'top', text: 'The king of Blackthorn had never won a snowball fight.' },
    { from: 15.4, to: 18.2, who: 'Edmund', at: 'speech', text: 'It looks like a dog.' },
    { from: 19, to: 22.8, who: 'Richard', at: 'speech', text: 'It is the finest horse in the kingdom.' },
    { from: 26.6, to: 30.8, who: 'Edmund', at: 'speech', text: 'E for Edmund. So it always finds its way home.' },
    { from: 38.4, to: 42.4, who: 'Rose', at: 'speech', text: 'Again, Mother. The part with the moon.' },
    { from: 56, to: 59, who: 'Rose', at: 'speech', text: 'Will it always be like this?' },
    { from: 59.8, to: 62, who: 'Richard', at: 'speech', text: 'Always.' },
    { from: 71.4, to: 78.6, at: 'bottom', text: 'He thought his friend had come to visit.' },
  ],
  needs: ['blackthorn-before', 'family-hearth-warm', 'richard', 'margaret', 'edmund', 'rose', 'citizen', 'carved-horse', 'grain-cart', 'horse-white'],
  async build(s) {
    const EVE: Look = { exposure: 1.1, env: 0.2, sky: ['#9c9fe4', '#5d5678', 0.85], sun: [[-30, 14, 20], 1.5, '#ffb08a', 30], fog: ['#b392c4', 26, 120] }, NIGHT: Look = { exposure: 1.12, env: 0.13, sky: ['#6a74c4', '#4a3d5c', 0.7], sun: [[-30, 30, 16], 0.7, '#8ea2ff', 30], fog: ['#242a5e', 18, 84] }
    const home = 11, dance = 49
    s.stageLook(EVE); s.open(VILLAGE)
    const village = await s.place('blackthorn-before'), foot = footing(village), sky = s.material(village, 'sky') as unknown as THREE.MeshBasicMaterial; snowed(s, village); sky.fog = false
    const lit = s.material(village, 'lit'); lit.emissive.set('#ffb055'); lit.emissiveIntensity = 1
    const [rx, rz] = [1.7, 4.4], hearth = await s.place('family-hearth-warm'), [view] = dye(s, hearth, { view: '#4c4f8e' }), fires = [s.lamp('#ff9a48', 26, [-3.7, 0.95, 0], 9), s.lamp('#ffc070', 3, [0.87, 1.2, 0.03], 4), s.lamp('#ffc070', 3, [-0.75, 2.2, -3.2], 4)], bonfire = s.lamp('#ff9a4a', 0, [2.6, 2, 8.8], 15), logs = foot.on(3.3, 9.4); void view
    const by: Point = [-2.45, 0, 0.95], small: Point = [-1.95, 0, 0.35], king = await s.actor('richard', [{ t: 0, at: foot.on(rx, rz), face: 20 }, { t: 7, at: foot.on(rx, rz), do: 'bow', rate: 0.6 }, { t: 8.6, at: foot.on(rx, rz), face: 10 }, { t: home, at: by, face: 140, cut: true }, { t: 18.8, at: by, do: 'talk', rate: 0.4 }, { t: 23, at: by }, { t: dance, at: foot.on(1.7, 5), face: 25, cut: true }, { t: 64.6, at: foot.on(1.7, 5), face: 12 }]); unarmed(king)
    const edmund = await s.actor('edmund', [{ t: 0, at: foot.on(0.7, 8), face: 160 }, { t: 2.6, at: foot.on(0.7, 8), do: 'reach', rate: 1.6 }, { t: 4.6, at: foot.on(0.7, 8), do: 'cower' }, { t: 7.8, at: foot.on(0.7, 8), do: 'run', face: 30 }, { t: 10.4, at: foot.on(2.4, 10.4), face: 180 }, { t: home, at: small, face: 60, cut: true }, { t: 26.4, at: small, do: 'talk', rate: 0.3 }, { t: 31, at: small }, { t: dance, at: foot.on(2.32, 5.32), face: 20, cut: true }])
    const rose = await s.actor('rose', [{ t: 0, at: foot.on(2.7, 8.4), face: 190 }, { t: 4.6, at: foot.on(2.7, 8.4), do: 'hit' }, { t: 7.6, at: foot.on(2.7, 8.4), do: 'run', face: 20 }, { t: 10.2, at: foot.on(3.4, 10.6), face: 190 }, { t: home, at: [-0.55, 0, 0.75], face: -74, cut: true }, { t: 38, at: [-0.55, 0, 0.75], do: 'talk', rate: 0.4 }, { t: 42.6, at: [-0.55, 0, 0.75] }, { t: dance, at: foot.on(1.08, 5.4), face: 34, cut: true }, { t: 55.6, at: foot.on(1.08, 5.4), do: 'talk', rate: 0.5 }, { t: 59.2, at: foot.on(1.08, 5.4) }])
    const margaret = await s.actor('margaret', [{ t: 0, at: [0.12, 0, 0.98], face: -76 }, { t: dance, at: foot.on(0.35, 4.7), face: 40, cut: true }]); unarmed(margaret)
    s.look(edmund, king, 2, 10); s.look(king, edmund, 4.6, 6.8); s.look(king, edmund, 15, 31.4); s.look(edmund, king, 15, 18.4); s.look(edmund, king, 28.4, 31.4); s.look(rose, margaret, 38.4, 42.6); s.look(margaret, rose, 32, 48)
    s.look(rose, king, 55.6, 62.4); s.look(king, rose, 56, 62.6); for (const a of [edmund, rose, king, margaret]) { s.look(a, [2, 11, 8], 50, 55.4); s.look(a, [2, 1.6, 26], 67, 1e9) }
    // The snowball, and the one he makes himself.
    const snow = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), snow), own = ball.clone(), puff = new Sparks(40, '#ffffff', 0.1), p = v(), q = v(); own.scale.setScalar(1.5); s.scene.add(ball, own, puff.object)
    s.on((t) => {
      const k = smooth(t, 3.3, 4.2), head = king.bone('head')!.getWorldPosition(q); p.copy(edmund.group.position); p.y += 1.1
      ball.position.copy(p).lerp(head.clone().setY(head.y + 0.3), k); ball.position.y += 0.6 * Math.sin(k * Math.PI); ball.visible = t > 2.4 && t < 4.2
      const u = t - 4.2; for (let i = 0; i < 40; i++) { const a = i * 2.4, r = Math.max(0, u) * (0.6 + (i % 5) * 0.2); puff.set(i, head.x + Math.cos(a) * r, head.y + 0.35 + r * 0.6 - 2.4 * u * u, head.z + Math.sin(a) * r, u > 0 && u < 1.2 ? 1 - u / 1.2 : 0) } puff.flush()
      own.visible = t > 7.6 && t < home; if (own.visible) { king.group.updateMatrixWorld(true); own.position.set(-0.24, 1.02 + 0.5 * smooth(t, 8.6, 9.6), 0.42).applyMatrix4(king.group.matrixWorld); reach(king, 'R', p.copy(own.position).setY(own.position.y - 0.05)) }
    })
    // By the fire: his hands guide the boy's.
    const horse = await s.place('carved-horse'), blade = new THREE.Group(), steel = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.022), new THREE.MeshStandardMaterial({ color: '#dfe6f2', metalness: 0.9, roughness: 0.25 })), grip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.075, 8), new THREE.MeshStandardMaterial({ color: '#5a3a26' })); grip.position.y = 0.08; blade.add(steel, grip); s.scene.add(blade)
    const chips = flurry(26, [0.5, 0.5, 0.5], [-1.7, 0.8, 0.6], '#d79a5c', 0.035, [0.05, -0.6, 0.05]); s.scene.add(chips.object)
    const braid = plait('#3a2430', '#8a5ad0', 0.26); s.scene.add(braid.group)
    s.on((t) => {
      chips.time.value = t; chips.power.value = during(t, 12, 27, 1)
      if (t >= home && t < dance) {
        edmund.group.updateMatrixWorld(true); p.set(0.02, 0.92, 0.32).applyMatrix4(edmund.group.matrixWorld); horse.position.copy(p); horse.rotation.y = edmund.group.rotation.y + 0.25 + 0.5 * smooth(t, 27, 28)
        const work = 1 - smooth(t, 25.6, 26.6), cut = 0.018 * Math.sin(t * 5) * work
        blade.position.set(p.x - 0.04, p.y + 0.17 + cut, p.z + 0.08); blade.rotation.set(0.5, 0, 0.5); blade.visible = work > 0.02
        reach(edmund, 'L', q.copy(p).add(v(0.02, 0.0, 0.05))); reach(edmund, 'R', q.copy(blade.position).add(v(0.02, 0.07, 0)), work)
        reach(king, 'L', q.copy(blade.position).add(v(-0.03, 0.12, 0.05)), during(t, 19, 26, 0.9)); edmund.bone('head')!.rotateX(0.26 * work + 0.1)
        // Her mother plaits her hair, with a violet ribbon.
        const hair = rose.bone('hair1') ?? rose.bone('head')!, done = smooth(t, 32, 44); hair.getWorldPosition(p); p.x += 0.06; braid.group.position.copy(p).add(v(0.04, 0.02, 0.03)); braid.group.rotation.z = 0.14; braid.done(0.2 + 0.8 * done)
        const drop = 0.06 + 0.2 * done, busy = 1 - smooth(t, 44, 45)
        reach(margaret, 'L', q.set(p.x + 0.09, p.y - drop + 0.02 * Math.sin(t * 5) * busy, p.z + 0.08), busy); reach(margaret, 'R', q.set(p.x + 0.09, p.y - drop + 0.02 * Math.cos(t * 5) * busy, p.z - 0.04), busy)
      }
      fires.forEach((l, i) => { l.intensity = t >= home && t < dance ? [26, 3, 3][i] * (0.9 + 0.1 * Math.sin(t * 11 + i) * Math.sin(t * 7)) : 0 })
      bonfire.intensity = t < home ? 12 : t >= dance ? 30 * (0.9 + 0.1 * Math.sin(t * 9) * Math.sin(t * 5)) : 0
      if (t >= dance) { reach(king, 'L', p.copy(edmund.group.position).add(v(-0.14, 0.98, -0.04)), 0.9); reach(king, 'R', p.copy(rose.group.position).add(v(0.13, 0.84, -0.04)), 0.9) }
      sky.color.set(t < home ? '#a58fc8' : '#3b3f7c')
    })
    // Lanterns in the shapes of animals rise over the roofs.
    const lights = lanterns(s, 34, (i, t, out) => {
      const from = 49.4 + (i % 12) * 0.35, u = Math.max(0, t - from), a = i * 2.39996, r = 2.4 + 5.6 * Math.sqrt(i / 34)
      out.set(2 + Math.cos(a + u * 0.012) * r + u * 0.05, 1.5 + Math.min(u * 0.42, 8.6) * (0.6 + 0.4 * ((i * 0.618) % 1)) + 0.2 * Math.sin(t * 0.7 + i), 6 + Math.sin(a + u * 0.012) * r * 1.2 - u * 0.1)
      return smooth(u, 0, 0.8) * (0.8 + 0.3 * ((i * 0.37) % 1))
    }), flakes = flurry(420, [22, 11, 24], [1, 4.5, 6], '#ffffff', 0.05, [0.3, -0.7, 0.15]), stars = flurry(120, [60, 20, 60], [0, 26, 0], '#fff3d6', 0.06, [0, 0.02, 0]); s.scene.add(flakes.object, stars.object); s.on((t) => { flakes.time.value = t; stars.time.value = t })
    const blaze = new Fire(110, '#ffe08a', '#ff7a2a', (_, __, out) => { out.set(logs[0], logs[1] + 0.05, logs[2]); return true }, 1, 0.5), pile = new THREE.Group(); s.scene.add(blaze.object, pile)
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 7), new THREE.MeshStandardMaterial({ color: '#4a3024', roughness: 1 })); m.position.set(logs[0], logs[1] + 0.22, logs[2]); m.rotation.set(0.75, i * 0.9, 0, 'YXZ'); pile.add(m) }
    s.on((t) => { if (blaze.object.visible) blaze.burn(t) })
    const people = [
      await s.folk('citizen', [{ at: foot.on(3.6, 7.2), for: 3, do: 'bow', rate: 1.6 }, { at: foot.on(4, 8.8), for: 3, do: 'bow', rate: 1.5 }, { at: foot.on(4.4, 10.2), for: 3, do: 'bow', rate: 1.7 }], { tint: '#9d8fc4', bare: true, speed: 1.3 }),
      await s.folk('citizen', [{ at: foot.on(-1.1, 5.6), for: 3, do: 'bow', rate: 1.5 }, { at: foot.on(-1, 7.4), for: 2, do: 'bow', rate: 1.6 }, { at: foot.on(-0.7, 6.4), for: 3 }], { tint: '#c99b86', bare: true, speed: 1.3 }),
      await s.folk('citizen', [{ at: foot.on(-0.8, 3), for: 7, face: 40 }, { at: foot.on(-0.2, 1), for: 4, face: 30 }], { tint: '#8fa3b8', bare: true }),
      await s.folk('citizen', [{ at: foot.on(3.4, 2.2), for: 9, face: -30 }, { at: foot.on(2.6, -1), for: 5, face: 10 }], { tint: '#b7a77e', bare: true, size: 0.94 }),
      // Two children run after each other round the same three places, each always half a round away from the other.
      ...await Promise.all([{ tint: '#d08fa0', size: 0.62 }, { tint: '#8fc0a0', size: 0.6 }].map((look, i) => s.folk('citizen', [{ at: foot.on(0.2, 6.6), for: 2, face: 60 }, { at: foot.on(3.2, 6), for: 1 }, { at: foot.on(1.6, 9.8), for: 2 }], { ...look, bare: true, speed: 1.7, shift: 3 + i * 5.6 }))),
    ]
    const guests: THREE.Object3D[] = [], stations = [18.5, 24.5]
    for (const z of stations) guests.push(...await wagon(s, foot.trail(64, 0.95, [[1.2, z], [1.5, 20], [0.9, 15], [1.2, z - 9.5]].filter(([, a]) => a <= z && a >= z - 9.5) as [number, number][], 'walk', { face: 180 })))
    s.on((t) => { for (const g of guests) if (t < 64) g.visible = false; else if (t >= dance) g.visible = true })
    const royal = [king.group, edmund.group, rose.group]
    s.parts([
      { t: 0, look: EVE, things: [village, flakes.object, blaze.object, pile, ball, own, puff.object, ...royal, ...people.map((x) => x.group)], roam: VILLAGE },
      { t: home, look: FIRESIDE, things: [hearth, horse, blade, chips.object, braid.group, margaret.group, ...royal], roam: HOME },
      { t: dance, look: NIGHT, things: [village, flakes.object, stars.object, lights, blaze.object, pile, margaret.group, ...royal, ...people.map((x) => x.group), ...guests], roam: VILLAGE },
    ])
    s.shots = [
      { t: 0, pos: [-0.6, 1.5, 11.4], pos2: [0.4, 1.5, 9.8], look: [1.7, 1.5, 4.4], fov: 48 },
      { t: 4.6, pos: [0.8, 1.55, 6.9], pos2: [0.95, 1.55, 6.6], look: [1.7, 1.55, 4.4], fov: 42 },
      { t: 8.6, pos: [3.4, 1.7, 2.6], pos2: [3.2, 1.7, 2.8], look: [1.6, 1.2, 7.4], fov: 50 },
      { t: home, pos: [-0.35, 1.3, 1.9], pos2: [-0.7, 1.2, 1.65], look: [-2.15, 1.1, 0.6], fov: 44 },
      { t: 18.8, pos: [-0.9, 1.45, 1.3], pos2: [-1.0, 1.4, 1.2], look: [-2.3, 1.36, 0.75], fov: 44 },
      { t: 24, pos: [-1.2, 1.12, 0.95], pos2: [-1.3, 1.08, 0.85], look: [-1.72, 0.96, 0.5], fov: 40 },
      { t: 32, pos: [-1.5, 1.4, 2.1], pos2: [-1.3, 1.35, 1.9], look: [-0.2, 1.15, 0.9], fov: 46 },
      { t: dance, pos: [1.9, 1.5, 9.4], pos2: [1.8, 1.4, 8.6], look: [1.8, 2.6, 5], look2: [1.8, 3.6, 5], fov: 60, ease: true },
      { t: 55.4, pos: [1.9, 1.6, 7.6], pos2: [1.8, 1.55, 7.2], look: [1.65, 1.35, 5], fov: 42 },
      { t: 63.4, pos: [-1.4, 3.4, 1.6], pos2: [-0.8, 2.4, 2.6], look: [1.5, 1.4, 14], fov: 50, ease: true },
      { t: 70.6, pos: [2.5, 1.65, 6.7], pos2: [2.35, 1.6, 6.5], look: [1.7, 1.55, 5], fov: 38 },
    ]
  },
}

// ---------------------------------------------------------------- B3

const GRAVES = { ground: [-4, 6, -3, 7] as [number, number, number, number], wide: 2, high: 7, far: 8 }
const B3 = cards(142, [
  [1.4, 'Richard', 'Leave us the seed. Without it, there is no spring.'],
  [7.2, 'Officer', 'The order has already been signed.', 'speech', 'officer'],
  [13.8, 'Richard', 'Give this to Edward. He will understand.'],
  [19.6, 'Officer', 'I will tell the king.', 'speech', 'officer'],
  [29, null, 'He told no one.', 'right'],
  [41.6, 'Richard', 'It is his seal. There must be a mistake.'],
  [47.4, 'Margaret', 'Then make him hear us.'],
  [57.8, 'Rose', 'What about you?'],
  [60.8, 'Edmund', 'I already ate.'],
  [64.4, null, 'He was his father’s son.', 'left'],
  [70.6, null, 'The first month, they saved some for tomorrow.'],
  [77.6, null, 'The third month, they stopped asking.'],
  [84.2, null, 'By the fifth, the letters were still unanswered.'],
  [92.4, null, 'And when the children needed their parents most, love could not make bread.'],
  [107.4, null, 'The winter took more than the throne could count.', 'top'],
  [122.4, 'Margaret', 'They would have liked the sun today.'],
  [127.4, 'Richard', 'I kept telling them spring was coming.'],
  [134.6, null, 'Spring came. An answer never did.'],
])
const hunger: Scene = {
  id: 'b3', title: 'The winter', seconds: 142, light: '#bcd0ff', lines: B3,
  needs: ['blackthorn-after', 'blackthorn-before', 'family-hearth-hungry', 'winter-memorial', 'richard', 'margaret', 'edmund', 'rose', 'officer', 'citizen', 'carved-horse', 'grain-cart', 'horse-white'],
  async build(s) {
    const YARD: Look = { ...COLD, exposure: 1.04, sky: ['#cdd2ff', '#9a93bd', 1], sun: [[-26, 15, 22], 2.7, '#ffcfa0', 40] }, DARK: Look = { ...COLD, exposure: 1.2, env: 0.2, sky: ['#8fa4e0', '#525a86', 0.95], sun: [[24, 30, 16], 1.3, '#b9c8ff', 40] }, DARKER: Look = { ...DARK, sky: ['#7688cc', '#3f4672', 0.8], sun: [[24, 30, 16], 0.95, '#a9baff', 40] }, HUNGER: Look = { exposure: 1.45, env: 0.16, sky: ['#8ea2d8', '#4b4a68', 1.05], sun: [[9, 5.5, 1], 1.4, '#a9c0ff', 8], background: '#0f1020' }, THAW: Look = { exposure: 1.06, env: 0.3, sky: ['#ffe9d6', '#a99a92', 1], sun: [[-12, 9, 10], 3.4, '#ffd9a0', 14] }
    const ride0 = 24.4, one = 35, write = 40.4, table = 53, hunger = 69.6, vigil = 91.6, dawn = 100, three = 106, spring = 114, snowed = 134
    s.stageLook(YARD); s.open(VILLAGE)
    const village = await s.place('blackthorn-after'), foot = footing(village), sky = s.material(village, 'sky') as unknown as THREE.MeshBasicMaterial, day = sky.color.clone(), room = await s.place('family-hearth-hungry'), warm = await s.place('blackthorn-before'), panes = windows(s, warm); warm.removeFromParent()
    const flat = footing(room).y(0.62, -0.1, 1.2) + 0.006, candle = s.lamp('#ffb060', 0, [0.87, 1.2, 0.03], 4), ember = s.lamp('#ff6a38', 0, [-3.7, 0.7, 0], 6), [kx, kz] = [0.9, 7.2]
    const king = await s.actor('richard', [{ t: 0, at: foot.on(kx, kz), face: 60, do: 'talk', rate: 0.7 }, { t: 6.4, at: foot.on(kx, kz), face: 60 }, { t: 24, at: foot.on(kx, kz), face: 160 }, { t: write, at: [0.85, 0, -0.9], face: 4, cut: true }, { t: spring, at: [1.35, 0, 1.0], face: 164, cut: true }, { t: 135.4, at: [1.35, 0, 1.0] }, { t: 137, at: [1.75, 0, 0.75], do: 'defeat', rate: 0.7, soft: 1, face: 172 }]); unarmed(king)
    const hill = await s.place('winter-memorial'), [thaw] = dye(s, hill, { snow: '#c3dc93' }), ground = footing(hill), rest = hill.getObjectByName('horse')!.position;
    const officer = await s.actor('officer', [{ t: 0, at: foot.on(kx + 1.1, kz + 0.5), face: -116 }, { t: 7, at: foot.on(kx + 1.1, kz + 0.5), do: 'talk', rate: 0.4 }, { t: 10.4, at: foot.on(kx + 1.1, kz + 0.5) }])
    s.look(king, officer, 0, ride0); s.look(officer, king, 1.4, 18.6)
    // He rides away. The plea goes into a bag full of others.
    const ride = await s.rider('officer', 'horse-white', foot.trail(ride0, 1.6, [[1.7, 6], [1.6, 9], [0.9, 13], [1.2, 18], [1.4, 24]], 'walk')), page = letters(s, 9, (i, t, one) => {
      ride.group.updateMatrixWorld(true)
      const bag = v(-0.42, 1.06 + 0.012 * (i % 3), -0.34 + i * 0.03).applyMatrix4(ride.group.matrixWorld), k = smooth(t, 28.2, 29.6)
      if (i === 8) { const hand = v(-0.3, 1.62, 0.45).applyMatrix4(ride.group.matrixWorld); bag.lerpVectors(hand, bag, k); bag.y += 0.1 * Math.sin(k * Math.PI) }
      one.position.copy(bag); one.rotation.set(-0.2 + i * 0.05, ride.group.rotation.y + Math.PI / 2, 0.15 * Math.sin(i * 3)); one.scale.setScalar(0.85)
    }), pouch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.42), new THREE.MeshStandardMaterial({ color: '#7a4a2c', roughness: 0.7 })); s.scene.add(pouch)
    const far = s.actors.find((a) => a.group.parent === ride.group)!, p = v(), q = v()
    s.on((t) => {
      const riding = t >= ride0 && t < one; officer.group.visible = t < ride0; ride.group.visible = page.visible = pouch.visible = riding
      if (riding) { const down = smooth(t, 28.2, 29.6); ride.group.updateMatrixWorld(true); pouch.position.set(-0.44, 0.92, -0.24).applyMatrix4(ride.group.matrixWorld); pouch.rotation.y = ride.group.rotation.y; reach(far, 'R', q.set(-0.34, 1.6 - 0.36 * down, 0.42 - 0.6 * down).applyMatrix4(ride.group.matrixWorld), during(t, 26, 31)) }
      plea.visible = t > 12.4 && t < ride0
      if (t < ride0) {
        // The letter goes from one hand to the other, and the officer cannot look at it for long.
        const given = smooth(t, 17.2, 18.4), a = king.group.position, b = officer.group.position; p.lerpVectors(a, b, 0.44); p.y += 1.2; q.lerpVectors(a, b, 0.6); q.y += 1.2; plea.position.lerpVectors(p, q, given); plea.position.y += 0.07; plea.rotation.set(-0.35, -0.6, 0.08)
        reach(king, 'L', p.copy(b).add(v(-0.14, 1.12, 0.06)), during(t, 0.4, 6.6)); reach(king, 'R', p.copy(plea.position).add(v(-0.05, -0.08, -0.02)), during(t, 12.2, 18.8)); reach(officer, 'R', q.copy(plea.position).add(v(0.05, -0.08, 0.02)), during(t, 16.6, 24.6)); officer.bone('head')!.rotateX(0.36 * smooth(t, 18.6, 19.6))
      }
    })
    const plea = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.12), new THREE.MeshStandardMaterial({ color: '#f3e3c0', side: THREE.DoubleSide })), wax = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), new THREE.MeshStandardMaterial({ color: '#6a2fb0', side: THREE.DoubleSide })); wax.position.z = 0.003; plea.add(wax); s.scene.add(plea)
    // The last sacks are carried out.
    const sack = new THREE.MeshStandardMaterial({ color: '#c9ab78', roughness: 1 }), sacks: THREE.Object3D[] = [], men: THREE.Object3D[] = []
    for (let i = 0; i < 3; i++) {
      const m = await s.actor('citizen', foot.trail(i * 0.3, 0.6, [[3.4, 1 - i * 2.2], [2.95, 4.4 - i * 2.4], [2.9, 8.7 - i * 2.4]], 'walk', { face: 0 })), b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10).scale(1, 0.78, 1.2), sack); unarmed(m); b.castShadow = true; s.scene.add(b); sacks.push(b); men.push(m.group)
      s.on(() => { m.group.updateMatrixWorld(true); b.position.set(0.16, 1.52, -0.04).applyMatrix4(m.group.matrixWorld); b.rotation.y = m.group.rotation.y; reach(m, 'L', p.set(0.3, 1.5, 0.12).applyMatrix4(m.group.matrixWorld)) })
    }
    const carts = [...await wagon(s, [{ t: 0, at: foot.on(3.1, 12.5), face: 0 }, { t: 25, at: foot.on(3.1, 12.5) }, { t: 38, at: foot.on(3.2, 24) }])]
    // One long flight round the village, three times. The snow is deeper each time, and more windows are dark.
    const flakes = flurry(700, [30, 13, 34], [0, 5.5, 3], '#ffffff', 0.055, [1.2, -1.5, 0.5]), storm = flurry(900, [30, 13, 34], [0, 5.5, 3], '#eef3ff', 0.07, [2.6, -2, 1]), last = panes.reduce((a, b) => (b.at.z > a.at.z ? b : a), panes[0]), order = panes.filter((x) => x !== last).sort((a, b) => Math.sin(a.at.x * 9) - Math.sin(b.at.x * 9)); s.scene.add(flakes.object, storm.object)
    s.on((t) => {
      flakes.time.value = storm.time.value = t; storm.power.value = t < three ? 0 : 1 - smooth(t, three + 5.4, spring)
      sky.color.copy(day); if (t >= one) sky.color.lerp(NIGHTFALL, 0.72)
      const share = t < one ? 1 : t < write ? 1 - 0.25 * smooth(t, one, write) : 0.6 - 0.6 * smooth(t, three + 0.4, three + 5.2)
      order.forEach((x, i) => x.show(smooth(share * order.length - i, 0, 1))); last.show(1 - smooth(t, 112.2, 113.2))
    })
    // Letters at the window table, one after another.
    const paper = letters(s, 14, (i, t, one) => { const done = smooth(t, write + 1.2 + i * 0.6, write + 1.6 + i * 0.6); one.scale.setScalar(done > 0 ? 0.9 : 1e-4); one.position.set(0.56 + (i % 2) * 0.03, flat + i * 0.004, 0.16); one.rotation.set(-Math.PI / 2, 0, 0.3 * Math.sin(i * 5)) }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.235), new THREE.MeshStandardMaterial({ color: '#f0dfbd', side: THREE.DoubleSide })), quill = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.22, 5), new THREE.MeshStandardMaterial({ color: '#2a2440' })); quill.geometry.translate(0, 0.11, 0); sheet.rotation.x = -Math.PI / 2; sheet.position.set(0.86, flat, -0.12); s.scene.add(sheet, quill)
    const edmund = await s.actor('edmund', [{ t: 0, at: [0.5, 0, -0.62], face: 38 }, { t: 60.6, at: [0.5, 0, -0.62], do: 'talk', rate: 0.3 }, { t: 63.4, at: [0.5, 0, -0.62] }]), rose = await s.actor('rose', [{ t: 0, at: [1.02, 0, -0.62], face: -32 }]), halves = bread(s, 1.5)
    s.look(edmund, rose, 56.4, hunger); s.look(rose, edmund, 57.2, 64)
    s.on((t) => {
      const inside = t >= write && t < hunger; candle.intensity = inside ? (t < table ? 5 : 3.8) * (0.94 + 0.06 * Math.sin(t * 13)) : 0; ember.intensity = inside ? (t < table ? 12 : 8) : 0
      if (t >= write && t < table) { const w = (t * 0.7) % 1, x = 0.8 + 0.11 * w, z = -0.17 + ((Math.floor(t * 0.7) % 5) / 5) * 0.13; quill.position.set(x, flat + 0.004 + 0.008 * Math.abs(Math.sin(t * 17)), z); quill.rotation.set(-0.45, 0, -0.5); reach(king, 'R', p.set(x, flat + 0.1, z - 0.05), 1); reach(king, 'L', p.set(1.04, flat + 0.05, -0.24), 0.9); king.bone('head')!.rotateX(0.36 - 0.34 * during(t, 41, 45.6)); king.bone('head')!.rotateY(0.5 * during(t, 47.2, 51.4)) }
      if (t >= table && t < hunger) {
        const given = smooth(t, 55.4, 56.8), gap = 0.012 + 0.03 * smooth(t, 54.2, 55), a = v(0.63, 1, -0.36).lerp(v(0.6, 0.97, -0.34), given), b = v(0.63, 1, -0.36).lerp(v(0.92, 1, -0.36), given)
        halves[0].position.set(a.x - gap, a.y, a.z); halves[1].position.set(b.x + gap, b.y, b.z)
        reach(edmund, 'R', p.set(a.x - 0.06, a.y - 0.05, a.z)); reach(edmund, 'L', p.set(lerp(a.x + 0.09, 0.8, given), a.y - 0.05, a.z), 1 - 0.6 * smooth(t, 57, 58)); reach(rose, 'R', p.set(0.91, 0.94, -0.37), smooth(t, 55, 56.4)); reach(rose, 'L', p.set(1, 0.94, -0.36), smooth(t, 55.2, 56.6))
        edmund.bone('head')!.rotateX(0.16); rose.bone('head')!.rotateX(0.3 * (1 - given) + 0.05)
      }
    })
    const months = await starving(s, room, hunger, vigil, dawn, three)
    // Spring. Two small graves, and the horse between them.
    const horse = await s.place('carved-horse'), ribbon = plait('#8a5ad0', '#8a5ad0', 0.02).group, margaret = await s.actor('margaret', [{ t: 0, at: [2.7, 0, -2.0], face: -60 }, ...go(43.6, 0.7, [[2.7, 0, -2.0], [1.72, 0, -1.5]], 'walk', { face: -40 }), { t: spring, at: [3.05, 0, 0.95], face: -162, cut: true }, { t: 122.2, at: [3.05, 0, 0.95], do: 'talk', rate: 0.25 }, { t: 126, at: [3.05, 0, 0.95] }]); unarmed(margaret)
    horse.scale.setScalar(1.7); horse.rotation.y = -0.35; ribbon.scale.setScalar(1.5); s.scene.add(ribbon)
    const blooms = new THREE.Group(), petal = new THREE.IcosahedronGeometry(0.045, 0), stalk = new THREE.CylinderGeometry(0.006, 0.008, 0.16, 5), tones = ['#b98cff', '#ffffff', '#ffd86a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })), leafy = new THREE.MeshStandardMaterial({ color: '#7fae5c' })
    for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 0.7 + 3.4 * Math.sqrt(((i * 0.7548) % 1)), x = 2.2 + Math.cos(a) * r, z = 0.4 + Math.sin(a) * r, g = new THREE.Group(), f = new THREE.Mesh(petal, tones[i % 3]); f.position.y = 0.16; f.scale.y = 0.7; const st = new THREE.Mesh(stalk, leafy); st.position.y = 0.08; g.add(st, f); g.position.set(x, ground.y(x, z, 4), z); g.userData.y = g.position.y; g.scale.setScalar(0.8 + 0.5 * ((i * 0.37) % 1)); blooms.add(g) }
    s.scene.add(blooms)
    const green = thaw.color.clone(), frost = new THREE.Color('#dfe8ff'), blue = new THREE.Color('#8fa4e0'), hillSky = s.material(hill, 'sky') as unknown as THREE.MeshBasicMaterial, morning = new THREE.Color(1.5, 1.32, 1.3), petals = flurry(130, [13, 6, 11], [1.6, 2.6, 1], '#ffc4dc', 0.07, [0.7, -0.42, 0.3]), fall = flurry(520, [14, 7, 13], [1.6, 3, 1], '#ffffff', 0.05, [0.5, -0.9, 0.3]), BUDS = 520, crowned = blossom(hill, BUDS)
    s.scene.add(petals.object, fall.object, crowned)
    s.look(margaret, king, 47, 52); s.look(king, [2.2, 0.3, -0.3], spring, 1e9); s.look(margaret, [2.2, 0.3, -0.3], spring, 121); s.look(margaret, [-3, 9, 12], 121.4, 127); s.look(margaret, king, 127.4, 134)
    s.on((t) => {
      if (t < spring) return
      const set = smooth(t, 116.4, 118.8), tie = smooth(t, 119.4, 121.2), white = smooth(t, snowed, 138.6)
      king.group.updateMatrixWorld(true); p.set(-0.1, 1.0, 0.45).applyMatrix4(king.group.matrixWorld); horse.position.copy(p).lerp(q.set(rest.x, rest.y, rest.z + 0.1), set)
      reach(king, 'R', p.copy(horse.position).add(v(-0.06, 0.12, 0.05)), 1 - smooth(t, 118.8, 119.8)); reach(king, 'L', p.copy(horse.position).add(v(-0.14, 0.12, 0.05)), 1 - smooth(t, 118.6, 119.6)); king.bone('head')!.rotateX(0.2)
      ribbon.visible = t > 118.8; ribbon.position.copy(horse.position).add(v(0.02, 0.22 + 0.7 * (1 - tie), 0.02 + 0.3 * (1 - tie))); reach(margaret, 'R', p.copy(ribbon.position).add(v(0.06, 0.05, 0.05)), during(t, 118.4, 122)); margaret.bone('head')!.rotateX(0.2 * (1 - smooth(t, 120.6, 122)))
      // The flowers go back under the snow, and he is alone with the two stones.
      thaw.color.copy(green).lerp(frost, white); hillSky.color.copy(morning).lerp(NIGHTFALL, 0.8 * white); s.sun.intensity = 3.4 * (1 - 0.72 * white); s.sun.color.set('#ffd9a0').lerp(frost, white); s.sky.intensity = 1 - 0.35 * white; s.sky.color.set('#ffe9d6').lerp(blue, white)
      margaret.group.visible = t < 134.6; blooms.children.forEach((b, i) => { const k = smooth(white, (i % 9) * 0.07, 0.35 + (i % 9) * 0.07); b.position.y = b.userData.y - 0.2 * k; b.visible = k < 0.98 })
      fall.power.value = white; fall.time.value = petals.time.value = t; petals.power.value = 0.9 * (1 - smooth(t, snowed, snowed + 1.4)); crowned.count = Math.round(BUDS * (1 - white))
    })
    const life = [await s.folk('citizen', [{ at: foot.on(0.2, 3), for: 9, face: 30 }, { at: foot.on(0.8, -3), for: 6, face: 10 }], { tint: '#8fa3b8', bare: true, speed: 0.6 }), await s.folk('citizen', [{ at: foot.on(-1.4, 5.6), for: 12, face: 60 }, { at: foot.on(-1.1, 4), for: 6, face: 40 }], { tint: '#9d8fc4', bare: true, speed: 0.5 })], mourner = await s.folk('citizen', [{ at: ground.on(-1.6, 6, 6), for: 14, face: 150 }, { at: ground.on(-0.6, 4.2, 6), for: 12, face: 160, do: 'bow', rate: 0.4 }], { tint: '#8d86a8', bare: true, speed: 0.5 })
    const birdsong = fireflies(s, 40, [2.2, 0.2, 0.4], 4, (t) => (t >= spring ? 0.35 : 0)), lamps = panes.map((x) => x.light), out = [village, flakes.object, storm.object, ...lamps]
    s.parts([
      { t: 0, look: YARD, things: [village, flakes.object, ...lamps, king.group, officer.group, plea, ride.group, page, pouch, ...sacks, ...men, ...carts, ...life.map((l) => l.group)], roam: VILLAGE },
      { t: one, look: DARK, things: [...out, life[1].group], roam: VILLAGE },
      { t: write, look: HUNGER, things: [room, king.group, margaret.group, paper, sheet, quill], roam: HOME },
      { t: table, look: HUNGER, things: [room, margaret.group, edmund.group, rose.group, ...halves], roam: HOME },
      { t: hunger, look: HUNGER, things: [room, ...months.all], roam: HOME },
      { t: dawn, look: HUNGER, things: [room, ...months.left], roam: HOME },
      { t: three, look: DARKER, things: out, roam: VILLAGE },
      { t: spring, look: THAW, things: [hill, horse, ribbon, blooms, crowned, petals.object, fall.object, king.group, margaret.group, mourner.group, birdsong], roam: GRAVES },
    ])
    const round = (from: number, by: number, r: number, y: number) => (k: number): Point => { const a = from + by * k; return [1 + Math.sin(a) * r, y - 1.4 * k, 4 + Math.cos(a) * r] }
    s.shots = [
      ...film([
        [0, 48, [0.9, 2.3, 12.2], [1.5, 1.5, 7.4], [1.5, 1.65, 10], [1.45, 1.4, 7.4]],
        [3.8, 34, [1.95, 1.62, 9.1], [0.95, 1.5, 7.2], [1.85, 1.62, 8.9]],
        [7, 38, [0.25, 1.7, 8.0], [2, 1.48, 7.75], [0.4, 1.7, 8.05]],
        [12, 42, [1.35, 1.5, 9.3], [1.4, 1.36, 7.4], [1.4, 1.46, 8.95]],
        [18.6, 40, [0.35, 1.62, 8.15], [1.9, 1.4, 7.65], [0.5, 1.6, 8.15]],
        [ride0, 48, [-1.4, 1.9, 10.8], [1.6, 1.6, 7.4], [-1.2, 1.9, 13.4], [1.0, 1.7, 13.2]],
        [28, 46, [-1.0, 1.9, 12.7], [1.0, 1.62, 12.5], [-0.8, 2, 18.8], [1.3, 1.62, 19.4], { ease: false }],
      ]),
      { t: one, pos: [0, 8, 18], path: round(-0.3, 0.8, 11, 5.6), look: [-0.8, 2.6, -2], fov: 56 },
      ...film([
        [write, 48, [-0.35, 1.5, 0.75], [0.8, 1.2, -0.6], [-0.05, 1.42, 0.62]],
        [46.8, 40, [2.0, 1.5, 0.55], [1.42, 1.4, -1.35], [1.85, 1.48, 0.4]],
        [table, 44, [0.42, 1.42, 1.25], [0.76, 1.02, -0.5], [0.55, 1.36, 0.85]],
        [57.4, 34, [0.42, 1.2, 0.72], [0.86, 1.04, -0.55], [0.48, 1.18, 0.66]],
        [60.4, 32, [1.05, 1.18, 0.6], [0.56, 1.06, -0.6], [0.98, 1.18, 0.5]],
      ]),
      { t: hunger, pos: [-1, 1.7, 0.34], pos2: [0.42, 1.5, 0.22], look: [2.4, 1.24, 0.12], look2: [2.4, 1.08, 0.16], fov: 46 },
      ...film([
        [vigil, 50, [0.35, 1.7, 0.5], [2.35, 1.3, 0.02], [0.75, 1.55, 0.35], [2.35, 1.2, 0.02]],
        [dawn, 40, [0.0, 1.42, 0.5], [2.4, 1.14, 0.16], [0.35, 1.32, 0.3]],
      ]),
      { t: three, pos: [0, 8, 18], path: round(-0.3, 0.8, 11, 5.6), look: [-0.8, 2.6, -2], fov: 56 },
      ...film([
        [spring, 50, [2.2, 0.75, -2.5], [2.2, 1.3, 1], [2.2, 1.0, -2.1], [2.2, 1.2, 1]],
        [116.2, 40, [2.3, 0.95, 2.2], [2.2, 0.42, -0.3], [2.25, 0.85, 1.7]],
        [121.2, 36, [1.35, 1.35, -1.1], [3.05, 1.42, 1], [1.45, 1.35, -0.95]],
        [127.2, 36, [2.85, 1.35, -1.2], [1.38, 1.44, 1], [2.75, 1.35, -1.0]],
        [133.2, 48, [3.2, 1.5, 4.6], [2.0, 0.9, 0], [2.6, 3.3, 7.8], [1.7, 1.5, -1.5]],
      ]),
    ]
  },
}

/**
 * Six months at one table, in the time of a few breaths. Sun and moon run past the window, snow climbs up the
 * panes, the marks on the wall grow, and the bread, the sacks and the fire grow less. So do two children: they
 * fidget at first, and move a little less with every month.
 */
async function starving(s: Stage, room: THREE.Object3D, from: number, to: number, dawn: number, until: number) {
  const MONTH = (to - from) / 6, HEIGHT = 0.845, matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }), all: THREE.Object3D[] = []
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); o.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true }); s.scene.add(o); all.push(o); return o }
  const own = (who: Actor) => { const kept: THREE.MeshStandardMaterial[] = []; who.body.traverse((m) => { if (m instanceof THREE.Mesh) { const c = m.material = (m.material as THREE.MeshStandardMaterial).clone(); kept.push(c) } }); all.push(who.group); return kept }
  const edmund = await s.actor('edmund', [{ t: 0, at: [2.2, 0.17, -0.04], face: -90, rate: 0.5 }]), rose = await s.actor('rose', [{ t: 0, at: [2.2, 0.17, 0.36], face: -90, rate: 0.5 }])
  const margaret = await s.actor('margaret', [{ t: 0, at: [2.05, 0, 1.45], face: -118 }, { t: from + MONTH * 4, at: [2.62, 0, 0.98], face: -118, cut: true }]), king = await s.actor('richard', [{ t: 0, at: [2.75, 0, -0.95], face: -62 }]); unarmed(margaret); unarmed(king)
  const skins = [...own(edmund), ...own(rose)]; own(margaret); own(king)
  // What there is to eat.
  const crust = matte('#a8703c'), clay = matte('#8a5a3c'), broth = matte('#d9b57c'), linen = matte('#c9ab78')
  const loaves = [[1.02, 0.2, 0.5], [1.2, 0.12, 1], [1.05, 0.36, 1.5], [1.24, 0.3, 2.3], [1.13, 0.24, 3.3]].map(([x, z, until], i) => ({ until, o: add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.85, 0.8), crust), x, HEIGHT + (i === 4 ? 0.06 : 0), z) }))
  const bowls = [-0.12, 0.42, 1.0].map((z, i) => { const g = new THREE.Group(), fill = new THREE.Mesh(new THREE.CircleGeometry(0.095, 20).rotateX(-Math.PI / 2), broth); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.62, 1), new THREE.MeshStandardMaterial({ color: clay.color, roughness: 0.9, side: THREE.DoubleSide })), fill); add(g, i === 2 ? 1.5 : 1.66, HEIGHT + 0.07, i === 2 ? 0.66 : z); return { g, fill } })
  const sacks = [[3.72, 0, -1.75, 0.8], [3.5, 0, -2.25, 1.7], [3.74, 0.42, -1.98, 0.4], [3.3, 0, -1.72, 2.8]].map(([x, y, z, until]) => ({ until, o: add(new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12).scale(1, 0.95, 0.9).translate(0, 0.24, 0), linen), x, y, z) }))
  // One mark for every day, in fives.
  const days = 180, marks = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.085, 0.009), new THREE.MeshBasicMaterial({ color: '#c9cfe8' }), days)), one = new THREE.Object3D(); marks.frustumCulled = false; marks.castShadow = false
  const wall = new THREE.Raycaster(new THREE.Vector3(2, 1.9, -1.9), new THREE.Vector3(1, 0, 0)).intersectObject(room, true)[0]?.point.x ?? 4.2
  for (let i = 0; i < days; i++) { const row = i / 30 | 0, five = (i % 30) / 5 | 0, k = i % 5; one.position.set(wall - 0.012, 2.55 - row * 0.15, -2.25 + five * 0.15 + (k < 4 ? k * 0.024 : 0.036)); one.rotation.set(k < 4 ? 0.06 * Math.sin(i * 7) : 0.95, 0, 0); one.scale.y = k < 4 ? 1 : 1.25; one.updateMatrix(); marks.setMatrixAt(i, one.matrix) }
  // Outside the window: the sun, the moon, and the snow that climbs.
  const view = s.material(room, 'view') as unknown as THREE.MeshBasicMaterial, plain = view.color.clone(), sun = halo('#ffd48a', 1.5), moon = halo('#cfdcff', 1.1), drift = add(new THREE.Mesh(new THREE.PlaneGeometry(4, 2, 24, 1).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }))); drift.castShadow = false
  const top = drift.geometry.attributes.position; for (let i = 0; i < top.count; i++) if (top.getY(i) > 0) top.setY(i, 1 + 0.07 * Math.sin(top.getZ(i) * 3.1) + 0.03 * Math.sin(top.getZ(i) * 8))
  s.scene.add(sun, moon); all.push(sun, moon)
  const candle = s.lamp('#ffb060', 0, [1.25, 1.3, 0.1], 5), fire = s.lamp('#ff6a38', 0, [-3.4, 0.9, 0.2], 8), cold = s.lamp('#bcd0ff', 0, [3.4, 2.4, 0.1], 5), wick: THREE.Object3D[] = [], crumbs: THREE.Object3D[] = []
  room.getObjectByName('food')!.traverse((m) => { if (m instanceof THREE.Mesh) { if (m.material.name === 'flame') wick.push(m); if (m.material.name === 'bread') crumbs.push(m) } })
  const p = v(), pale = new THREE.Color('#c3cce6'), noon = new THREE.Color('#fff3da'), dusk = new THREE.Color('#ff9a5c'), night = new THREE.Color('#33447e')
  let shade = -1
  s.on((t) => {
    const on = t >= from && t < until, over = t >= dawn, u = Math.min((t - from) / MONTH, over ? 6.24 : 5.985)
    for (const m of [...wick, ...crumbs]) m.visible = true
    view.color.copy(plain); candle.intensity = fire.intensity = cold.intensity = 0
    if (!on) return
    const d = (u * 2) % 1, high = Math.max(0, Math.sin((d - 0.12) / 0.76 * Math.PI)) * (d > 0.12 && d < 0.88 ? 1 : 0), low = 1 - smooth(high, 0.1, 0.75), weak = smooth(u, 0.6, 4.8), last = smooth(u, 5.2, 5.9), side = lerp(-1.7, 1.9, (d - 0.12) / 0.76)
    // The sun crosses the window twice in a month, and never faster than the eye likes.
    view.color.copy(night).lerp(dusk, smooth(high, 0, 0.35)).lerp(noon, smooth(high, 0.3, 0.9)).multiplyScalar(0.55 + 0.45 * high)
    sun.position.set(5.35, 1 + 1.75 * high, side); sun.material.opacity = smooth(high, 0.02, 0.2); moon.position.set(5.35, 2.5, lerp(-1, 1.2, (u * 2 + 0.5) % 1)); moon.material.opacity = 1 - smooth(high, 0, 0.3)
    s.sun.position.set(9, 2.2 + 4.4 * high, side * 2.6); s.sun.intensity = 3 * high * (1 - 0.4 * weak); s.sun.color.copy(dusk).lerp(noon, high)
    s.sky.intensity = 0.42 + 0.6 * high - 0.2 * last; cold.intensity = 1.6 + 1.2 * low; const step = Math.floor(t * 12); if (step !== shade) { shade = step; s.sun.shadow.needsUpdate = true }
    drift.position.set(5.2, -0.35 + 1.15 * smooth(u, 0.4, 5.2), 0); (drift.material as THREE.MeshBasicMaterial).color.copy(night).lerp(noon, high)
    candle.intensity = (5.5 - 3.4 * weak) * (0.94 + 0.06 * Math.sin(t * 13)) * (1 - last); fire.intensity = 14 * (1 - weak) + 1.5; for (const m of wick) m.visible = last < 0.6
    marks.count = Math.min(days, Math.max(0, Math.floor(u * 30)))
    for (const x of [...loaves, ...sacks]) { const k = 1 - smooth(u, x.until, x.until + 0.12); x.o.scale.setScalar(Math.max(k, 1e-4)); x.o.visible = k > 0 }
    for (const m of crumbs) m.visible = u < 4.2
    const left = [1 - 0.9 * smooth(u, 0.5, 4), 1 - 0.85 * smooth(u, 0.5, 4.3), u < 2 ? 0.8 : 0.8 * (1 - smooth(u, 2.5, 2.8))]
    bowls.forEach((b, i) => { b.fill.scale.setScalar(0.35 + 0.65 * left[i]); b.fill.position.y = -0.062 + 0.055 * left[i]; b.fill.visible = left[i] > 0.13 })
    // In the third month the mother pushes her own bowl over to them.
    const given = smooth(u, 2.05, 2.5); bowls[2].g.position.set(lerp(1.5, 1.52, given), HEIGHT + 0.07, lerp(0.66, 0.17, given))
    reach(margaret, 'R', p.copy(bowls[2].g.position).add(v(0.06, 0.04, 0.13)), during(u, 1.85, 2.95, 0.2))
    for (const m of skins) m.color.set('#ffffff').lerp(pale, 0.75 * weak)
    for (const [i, who] of [edmund, rose].entries()) {
      const down = smooth(u, i ? 3.5 : 4.4, i ? 4.7 : 5.5), stir = 1 - smooth(u, 0.8, 4.4), lean = i ? -1 : 1, thin = 1 - 0.16 * weak
      const jig = (k: number) => (Math.sin(t * 5.1 * k + i * 2) + 0.6 * Math.sin(t * 8.3 * k + i)) * stir
      who.bone('hips')!.position.y -= 0.05 * down
      who.bone('spine')!.rotateX(0.1 + 0.2 * weak + 0.42 * down); who.bone('chest')!.rotateX(0.05 + 0.12 * weak + 0.25 * down); who.bone('chest')!.rotateZ(0.05 * jig(0.8) + lean * 0.12 * smooth(u, 2.8, 3.8))
      who.bone('neck')!.rotateX(0.1 * weak + 0.1 * down); who.bone('head')!.rotateX(0.05 + 0.22 * weak + 0.05 * jig(1)); who.bone('head')!.rotateY(0.3 * jig(0.6) - lean * 0.35 * down); who.bone('head')!.rotateZ(lean * (0.16 * smooth(u, 2.8, 3.8) + 0.3 * down))
      for (const b of ['upperArmL', 'upperArmR', 'foreArmL', 'foreArmR']) who.bone(b)!.scale.set(thin, 1, thin)
      const z = i ? 0.36 : -0.04, spoon = Math.max(0, Math.sin(t * 6 + i * 2)) * stir * (left[i] > 0.2 ? 1 : 0)
      reach(who, 'R', p.set(1.78 + 0.12 * spoon, HEIGHT + 0.07 + 0.2 * spoon, z - 0.12))
      if (i || u < 3) reach(who, 'L', p.set(1.78, HEIGHT + 0.06, z + 0.13))
      else { rose.group.updateMatrixWorld(true); reach(who, 'L', p.set(1.78, HEIGHT + 0.06, z + 0.13).lerp(rose.bone('neck')!.getWorldPosition(v()).add(v(0.09, 0, 0.02)), smooth(u, 3, 3.3))) }
    }
    king.group.visible = u > 4.95 && !over; margaret.bone('head')!.rotateX(0.18 + 0.15 * weak); king.bone('head')!.rotateX(0.35)
    if (u > 3.9) reach(margaret, 'R', rose.bone('head')!.getWorldPosition(p).add(v(0.08, 0.14, 0.1)), smooth(u, 4.2, 4.6))
    if (u > 4.95) reach(king, 'L', edmund.bone('chest')!.getWorldPosition(p).add(v(0.13, 0.1, -0.05)))
  })
  s.on(() => { if (!all[0].visible) king.group.visible = false })
  // The last night: a father holds the horse, and his son. Then a morning, and two chairs.
  const toy = await s.place('carved-horse'), chairs = [-0.04, 0.36].map((z) => { const g = seat(matte('#7a4c2c')); g.position.set(2.42, 0, z); s.scene.add(g); all.push(g); return g }); all.push(toy); void chairs
  s.on((t) => {
    if (t < from || t >= until) return
    const night = smooth(t, to - 1.4, to + 0.6); toy.visible = t > to - 0.4
    if (t < dawn) {
      king.group.updateMatrixWorld(true); toy.position.set(1.98, HEIGHT, -0.42); toy.rotation.y = 2.3
      if (night) reach(king, 'R', p.copy(toy.position).add(v(0.05, 0.15, -0.03)), night)
      candle.intensity += 2.1 * night * (0.8 + 0.2 * Math.sin(t * 9) * Math.sin(t * 5.3)) * (1 - 0.6 * smooth(t, dawn - 2.4, dawn - 0.4)); s.sky.intensity *= 1 - 0.25 * night
    } else { toy.position.set(1.28, HEIGHT, 0.14); toy.rotation.y = 2.5; const k = smooth(t, dawn, until - 1); view.color.set('#6d7fc0').lerp(new THREE.Color('#ffd2ae'), k); s.sun.position.set(9, 5.4, 0.9); s.sun.color.set('#ffc48f'); s.sun.intensity = 5 * k; s.sky.intensity = 0.6 + 0.5 * k; cold.intensity = 1.6; fire.intensity = 0; sun.material.opacity = 0; moon.material.opacity = 0; s.sun.shadow.needsUpdate = true }
  })
  return { all, left: [...all.filter((o) => ![edmund.group, rose.group, margaret.group, king.group, moon, sun].includes(o as never))] }
}
/** A small wooden chair, for a child. */
export function seat(wood: THREE.Material) {
  const g = new THREE.Group(), part = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m) }
  part(0.3, 0.035, 0.3, 0, 0.5, 0); for (const k of [-0.13, 0.13]) { part(0.035, 1.02, 0.035, 0.14, 0.51, k); part(0.035, 0.5, 0.035, -0.13, 0.25, k) }
  for (const h of [0.72, 0.86, 0.99]) part(0.025, 0.07, 0.27, 0.14, h, 0)
  return g
}
/** Blossoms on the bare tree of a place, on its thinner branches. */
export function blossom(place: THREE.Object3D, n: number) {
  const tips: THREE.Vector3[] = [], q = v(); place.updateMatrixWorld(true)
  place.traverse((m) => { if (m instanceof THREE.Mesh && (m.material as THREE.Material).name === 'bark') { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { q.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); tips.push(q.clone()) } } })
  const high = tips.map((t) => t.y).sort((a, b) => a - b), line = high[Math.floor(high.length * 0.55)] ?? 0, some = tips.filter((t) => t.y > line), one = new THREE.Object3D(), tint = new THREE.Color()
  const o = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: '#ff9ec4', emissiveIntensity: 0.12 }), n); o.castShadow = true; o.frustumCulled = false
  for (let i = 0; i < n; i++) { const t = some[Math.floor(((i * 0.6180339) % 1) * some.length)] ?? v(), w = (k: number) => Math.sin(i * 12.9 + k * 78.2); one.position.set(t.x + 0.16 * w(1), t.y + 0.14 * w(2), t.z + 0.16 * w(3)); one.scale.set(1 + 0.4 * w(4), 0.75, 1 + 0.4 * w(5)); one.rotation.y = i; one.updateMatrix(); o.setMatrixAt(i, one.matrix); o.setColorAt(i, tint.set(['#ffd3e4', '#fff1f6', '#ffb9d3'][i % 3])) }
  return o
}
const NIGHTFALL = new THREE.Color('#2a3566')

// ---------------------------------------------------------------- B4

const bargain: Scene = {
  id: 'b4', title: 'The bargain', seconds: 76, light: '#9a4dff',
  lines: [
    { from: 1.6, to: 7.4, at: 'top', text: 'He asked heaven only one question.' },
    { from: 15, to: 19, who: 'Richard', at: 'speech', text: 'Why did nobody come?' },
    { from: 27, to: 32, who: 'A voice', at: 'sky', text: 'Heaven did not answer. I will.' },
    { from: 36, to: 41, who: 'Richard', at: 'speech', text: 'He ate, and they starved. Let him learn how quiet a house can be.' },
    { from: 42, to: 45.4, who: 'Richard', at: 'speech', text: 'Whatever it costs.' },
    { from: 52, to: 57.6, at: 'left', text: 'They were not monsters. They were fathers.' },
    { from: 61.4, to: 64.8, who: 'Richard', at: 'speech', text: 'Leave it where his children sleep.' },
    { from: 66, to: 71.4, who: 'Margaret', at: 'speech', text: 'Not one hair of theirs, Richard. Swear it.' },
  ],
  needs: ['winter-memorial', 'carved-horse', 'richard', 'margaret', 'citizen', 'rider', 'horse-black'],
  async build(s) {
    const NIGHT: Look = { exposure: 1.12, env: 0.2, sky: ['#8f9be0', '#4d4c78', 0.9], sun: [[-14, 18, 16], 1.3, '#b4c2ff', 14], fog: ['#20234c', 14, 80] }
    s.stageLook(NIGHT); s.open(GRAVES)
    const hill = await s.place('winter-memorial'), foot = footing(hill), sky = s.material(hill, 'sky') as unknown as THREE.MeshBasicMaterial, clear = new THREE.Color('#4a5796'), black = new THREE.Color('#1b0c3a'), k = hill.getObjectByName('kneel')!.position, g = hill.getObjectByName('horse')!.position, y = (x: number, z: number) => foot.y(x, z, 3)
    sky.fog = false
    const plain = new THREE.Mesh(new THREE.CircleGeometry(90, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9d2f2', roughness: 1 })); plain.position.set(0, -1.1, 30); s.scene.add(plain) // the far snow behind him, where the place itself ends
    const spot: Point = [k.x, k.y, k.z - 0.15], stand: Point = [k.x + 0.2, k.y, k.z + 1.1]
    const king = await s.actor('richard', [{ t: 0, at: spot, face: 180, do: 'defeat', from: 2.15, rate: 0 }, { t: 41.6, at: spot, face: 180, soft: 1.8 }, ...go(57.6, 1, [spot, stand], 'walk', { face: 14 }), { t: 61, at: stand, do: 'talk', rate: 0.5, face: 14 }, { t: 65, at: stand, face: -40 }]); unarmed(king)
    // Three hundred stars, which go out one after another.
    const stars = new Sparks(300, '#e9efff', 0.9), candle = halo('#ffb454', 0.7), flame = s.lamp('#ffb050', 3, [g.x + 0.45, y(g.x + 0.45, g.z + 0.3) + 0.24, g.z + 0.3], 4), wax = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.16, 12), new THREE.MeshStandardMaterial({ color: '#f4ead6' })); candle.position.copy(flame.position); wax.position.copy(flame.position); wax.position.y -= 0.12; s.scene.add(stars.object, candle, wax)
    const horse = await s.place('carved-horse', [g.x, g.y, g.z + 0.1]); horse.scale.setScalar(1.7)
    const veins = roots(s, [g.x, 0, g.z + 0.2], 21, 6.4, y), violet = s.lamp('#9a4dff', 0, [k.x, k.y + 2.6, k.z - 2.4], 12), low = s.lamp('#b46bff', 0, [k.x - 1.2, k.y + 0.5, k.z - 1], 6), embers = flurry(260, [9, 4, 9], [k.x, k.y + 1.7, k.z], '#b87bff', 0.05, [0.1, 0.9, 0]), flakes = flurry(320, [12, 7, 12], [2, 2.6, 1], '#ffffff', 0.035, [0.35, -0.6, 0.15]), aura = halo('#8f4dff', 3.4), dust = new Sparks(60, '#ffffff', 0.05); s.scene.add(embers.object, flakes.object, aura, dust.object)
    const strike = bolt([k.x, k.y, k.z - 1.6], 16, '#a25cff', 4); s.scene.add(strike.object)
    const p = v(), q = v()
    s.on((t) => {
      const night = smooth(t, 23, 32), said = smooth(t, 33.6, 40), u = t - 26.6, flash = u < 0 || u > 0.8 ? 0 : (1 - u / 0.8) * (0.6 + 0.4 * Math.sin(u * 60)); strike.show(flash)
      sky.color.copy(clear).lerp(black, night); s.sun.intensity = 1.3 * (1 - 0.8 * night); s.sky.intensity = 0.9 * (1 - 0.45 * night)
      for (let i = 0; i < 300; i++) { const a = i * 2.39996, h = 0.12 + 0.8 * ((i * 0.618) % 1), r = 46; stars.set(i, Math.cos(a) * r * Math.sqrt(1 - h * h), h * r, Math.sin(a) * r * Math.sqrt(1 - h * h), (0.55 + 0.45 * Math.sin(t * 1.4 + i)) * (1 - smooth(t, 22 + ((i * 0.37) % 1) * 6, 22.4 + ((i * 0.37) % 1) * 6))) } stars.flush()
      const lit = 1 - smooth(t, 13.4, 14); candle.material.opacity = lit * (0.85 + 0.15 * Math.sin(t * 15)); flame.intensity = 3 * lit
      veins.grow(smooth(t, 24.4, 34), t); violet.intensity = 34 * night * (1 + 0.12 * Math.sin(t * 9)) + 200 * flash; low.intensity = 8 * said * (1 + 0.2 * Math.sin(t * 13)); embers.power.value = night; embers.time.value = t; flakes.time.value = t; flakes.power.value = 1 - 0.7 * night
      king.group.getWorldPosition(p); aura.position.set(p.x, p.y + 1.1, p.z); aura.material.opacity = 0.34 * said
      // Snow has lain down on his shoulders. It slides off when he stands.
      const off = smooth(t, 41.6, 43); for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 0.12 + 0.13 * ((i * 0.37) % 1); dust.set(i, p.x + Math.cos(a) * r * 1.5, p.y + 1.02 + 0.03 * (i % 3) - off * 1.2 * ((i * 0.618) % 1), p.z + Math.sin(a) * r * 0.7, 1 - smooth(off, 0.6, 1)) } dust.flush()
      if (t < 43) { king.group.updateMatrixWorld(true); for (const x of [-0.045, 0.045]) reach(king, x < 0 ? 'R' : 'L', q.set(x, 0.72, 0.4).applyMatrix4(king.group.matrixWorld), 1 - smooth(t, 41.4, 42.6)) } // folded in prayer
      if (t < 42) king.bone('head')!.rotateX(0.28 - 0.62 * during(t, 13.8, 22, 1.2) - 0.62 * during(t, 26.4, 35, 1.2))
      // He lifts the horse, looks at it, and gives it away.
      const up = smooth(t, 43, 45), given = smooth(t, 64.6, 65.6); king.group.updateMatrixWorld(true); q.set(-0.1, 1.16, 0.45).applyMatrix4(king.group.matrixWorld)
      horse.position.set(g.x, g.y, g.z + 0.1).lerp(q, up); if (given > 0) horse.position.lerp(rider.group.localToWorld(p.set(-0.44, 1.5, 0.24)), given); horse.scale.setScalar(lerp(1.7, 1, up)); horse.rotation.y = lerp(-0.35, king.group.rotation.y + 0.3, up)
      reach(king, 'L', q.copy(horse.position).add(v(0, -0.02, 0)), during(t, 42.6, 66, 1)); reach(king, 'R', q.copy(horse.position), during(t, 43, 60, 1)); reach(hands, 'R', q.copy(horse.position), smooth(t, 63.6, 64.6))
      // Margaret takes hold of the reins.
      reach(margaret, 'L', rider.group.localToWorld(q.set(-0.14, 1.22, 0.92)), smooth(t, 64.8, 65.8))
    })
    // Behind him the villagers get up from their knees, and what they held becomes something else.
    const men: [number, number][] = [[-0.6, 4.4], [0.6, 5.2], [2.2, 4.8], [3.8, 5.4], [5, 4.4], [1.4, 6.4], [3.2, 6.6]]
    for (const [i, [x, z]] of men.entries()) {
      const at = foot.on(x, z, 5), rise = 46.4 + i * 0.7, turn = rise + 2, a = await s.actor('citizen', [{ t: 0, at, face: 180, do: 'defeat', from: 2.15, rate: 0 }, { t: rise, at, face: 180, soft: 1.4 }]), b = await s.actor('rider', [{ t: 0, at, face: 180 }]), burst = halo('#a65cff', 2.6); s.scene.add(burst)
      a.body.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.set(['#8d86a8', '#a08b80', '#7f93a4'][i % 3]) } })
      s.on((t) => { a.group.visible = t < turn; b.group.visible = t >= turn; const f = Math.exp(-Math.abs(t - turn) * 5); burst.position.set(at[0], at[1] + 1, at[2]); burst.material.opacity = f; burst.scale.setScalar(1.4 + 2 * f) })
    }
    const way = foot.trail(56.4, 1.5, [[8, 4.8], [5.6, 3.7], [2.75, 3.4]], 'walk', { face: -92 }), rider = await s.rider('rider', 'horse-black', [...way, ...foot.trail(73, 1.2, [[2.75, 3.4], [0, 3.8], [-1.8, 6]], 'walk').map((x, i) => (i ? x : { ...x, soft: 0.5 }))]), hands = s.actors.find((a) => a.group.parent === rider.group)!
    s.on((t) => { rider.group.visible = t > 56.4 })
    const margaret = await s.actor('margaret', [{ t: 0, at: foot.on(5.4, 0.8, 5), face: -100 }, ...foot.trail(63, 1.5, [[5.4, 0.8], [2.4, 1.2], [1.25, 2.45]], 'walk', { face: 40 }), { t: 66, at: foot.on(1.25, 2.45, 5), do: 'talk', rate: 0.5, face: 84 }]); unarmed(margaret)
    s.look(king, hands, 60.4, 65.4); s.look(margaret, king, 65, 1e9); s.look(king, margaret, 66, 1e9); s.look(hands, king, 60, 66)
    s.shots = [
      { t: 0, pos: [-1.4, 3, 7], pos2: [k.x - 1.5, 1.5, k.z + 3.2], look: [k.x, 1, k.z - 0.4], fov: 50, ease: true },
      { t: 13, pos: [k.x - 1.2, k.y + 0.95, k.z - 1.7], pos2: [k.x - 1.05, k.y + 0.95, k.z - 1.5], look: [k.x, k.y + 1.12, k.z - 0.2], fov: 40 },
      { t: 21.6, pos: [k.x + 0.9, 1.3, k.z + 3.4], pos2: [k.x + 0.7, 1.2, k.z + 3], look: [k.x - 0.2, 3.4, k.z - 4], look2: [k.x - 0.2, 2.2, k.z - 3], fov: 60, ease: true },
      { t: 33.6, pos: [k.x + 0.8, k.y + 1, k.z - 1.5], pos2: [k.x + 0.66, k.y + 1.04, k.z - 1.3], look: [k.x, k.y + 1.12, k.z - 0.2], fov: 40 },
      { t: 41.6, pos: [k.x - 0.5, 1.2, k.z - 2], pos2: [k.x - 0.4, 1.5, k.z - 1.7], look: [k.x, 1.1, k.z], look2: [k.x, 1.5, k.z], fov: 42 },
      { t: 46.4, pos: [k.x - 0.2, 1.8, k.z - 2.7], pos2: [k.x - 0.2, 2.3, k.z - 3.4], look: [k.x + 0.1, 1.2, 4.6], fov: 52, ease: true },
      { t: 57.4, pos: [4.7, 1.8, 1.5], pos2: [4.4, 1.75, 1.7], look: [2.5, 1.45, 2.9], fov: 48 },
      { t: 65.4, pos: [2.5, 1.62, 1.0], pos2: [2.4, 1.62, 1.1], look: [1.45, 1.5, 2.6], fov: 50 },
      { t: 71.6, pos: [3.6, 1.9, 0.2], pos2: [4.4, 3, -0.8], look: [1.8, 1.4, 2.8], look2: [0.6, 1.4, 4], fov: 52, ease: true },
    ]
  },
}

// ---------------------------------------------------------------- B5

const tonight: Scene = {
  id: 'b5', title: 'Tonight', seconds: 72, light: '#a585ff',
  lines: [
    { from: 3.4, to: 6.6, who: 'Margaret', at: 'speech', text: 'Where did you learn that song?' },
    { from: 7.4, to: 12.6, who: 'Alice', at: 'speech', text: 'From Mother. Her nurse came from the mountains.' },
    { from: 18.4, to: 21.6, who: 'Margaret', at: 'speech', text: 'They sing Rose’s song.' },
    { from: 22.6, to: 27.4, who: 'Richard', at: 'speech', text: 'Then he will know how quiet it gets.' },
    { from: 33.4, to: 38.6, at: 'right', text: 'For a moment he wanted to wave.' },
    { from: 47, to: 53.6, who: 'Richard', at: 'speech', text: 'We promised to settle everything on this board, Edward.' },
    { from: 61.6, to: 70.6, at: 'bottom', text: 'Is this justice, or only grief with a sword? Stand with him, and see.' },
  ],
  needs: [...TRIAL, 'margaret', 'eleanor', 'rider', 'horse-black', 'youngedward', 'youngrichard'],
  async build(s) {
    const MOON: Look = { ...STARS, sky: ['#a996ff', '#3f2a66', 0.85], sun: [[8, 12, 8], 2.4, '#d9c6ff', 12] }
    s.stageLook(MOON); s.open(BOARD)
    await trial(s, 'b')
    const yard = CAGE.left[1], moon = new THREE.Mesh(new THREE.SphereGeometry(9, 40, 28), new THREE.MeshStandardMaterial({ color: '#7a52cc', roughness: 1, emissive: '#6a3fc4', emissiveIntensity: 0.55 })), glow = halo('#a06bff', 54); moon.position.set(46, 22, -40); glow.position.copy(moon.position); glow.material.opacity = 0.6; s.scene.add(moon, glow)
    const will = await s.actor('william', [{ t: 0, at: [0.86, yard, -4.7], face: -80 }], 1.12), alice = await s.actor('alice', [{ t: 0, at: [0.26, yard, -4.5], face: 72 }, { t: 7.2, at: [0.26, yard, -4.5], do: 'talk', rate: 0.25 }, { t: 12.8, at: [0.26, yard, -4.5] }], 1.12)
    const talk: Point = [1.9, 0, 0.9], margaret = await s.actor('margaret', [{ t: 0, at: [-0.27, yard - 0.42, -4.5], face: 80 }, { t: 14, at: [3.2, 0, -1.6], cut: true }, { t: 17.4, at: talk, face: 62 }, { t: 18.2, at: talk, do: 'talk', rate: 0.5 }, { t: 21.8, at: talk }, ...go(27.6, 1.1, [talk, [3.5, 0, 2.1]], 'walk', { face: -90 })]); unarmed(margaret)
    const spot: Point = [2.7, 0, 0.6], king = await s.actor('richard', [{ t: 0, at: spot, face: -90 }, { t: 22.2, at: spot, face: -84, do: 'talk', rate: 0.3 }, { t: 27.6, at: spot, face: -90 }, { t: 46.8, at: spot, do: 'talk', rate: 0.5 }, { t: 54, at: spot }, { t: 59, at: spot, face: -22 }]); unarmed(king)
    const edward = await s.actor('edward', [{ t: 0, at: [-3.2, 0, 0.6], face: 90 }]), boy = await s.actor('youngedward', [{ t: 0, at: [-3.2, 0, 0.6], face: 90 }]); unarmed(boy)
    remember(s, edward, boy, 30, 38.6)
    const eleanor = await s.actor('eleanor', [{ t: 0, at: [-4.1, 0, -0.4], face: 88 }]); s.on(() => { eleanor.group.visible = edward.group.visible }) // she is not in what he remembers
    s.look(will, alice, 0, 14); s.look(margaret, king, 15, 28); s.look(king, margaret, 18, 25.4); s.look(king, edward, 29, 57.6); s.look(king, [0, 1.6, 8], 59.4, 1e9); s.look(margaret, alice, 28.4, 38)
    // She mends a braid that is not her daughter's.
    const braid = plait('#5b3822', '#7d4fc0', 0.33), hair = alice.bone('head')!, tail = alice.bone('hair1')!, brow = margaret.bone('head')!, top = v(), l = v(), r = v(), lamp = s.lamp('#ffd2a0', 2.6, [0.2, 2.3, -3.2], 3.4), lantern = halo('#ffc15a', 0.8); void lamp; braid.group.scale.setScalar(1.3); s.scene.add(braid.group, lantern)
    s.on((t) => {
      if (t < 14) {
        const done = smooth(t, 0, 10), busy = 1 - smooth(t, 9.4, 10), still = smooth(t, 9.6, 10.6)
        brow.rotateX(0.3 - 0.26 * still); brow.rotateY(-0.12 - 0.2 * still); const down = 0.1 + 0.2 * done; hair.rotateX(0.06); tail.scale.setScalar(0.3); tail.getWorldPosition(top); top.x -= 0.03; top.y += 0.03; braid.done(0.35 + 0.65 * done)
        l.set(top.x - down * 0.16 - 0.05 + 0.025 * Math.sin(t * 6) * busy, top.y - down + 0.02 * Math.cos(t * 6) * busy, top.z - 0.05); r.set(top.x - down * 0.16 - 0.05 + 0.025 * Math.cos(t * 6) * busy, top.y - down - 0.02, top.z + 0.06); reach(margaret, 'L', l); reach(margaret, 'R', r)
      } else { tail.scale.setScalar(0.3); tail.getWorldPosition(top); top.x -= 0.03; top.y += 0.03; braid.done(1) }
      braid.group.position.copy(top); braid.group.rotation.z = -0.16
      // The boy with the lantern waves, and the hand of the king has half risen before he closes it.
      const seen = during(t, 30.4, 38.2, 0.4); wave(boy, 'R', t, during(t, 30, 38.4, 0.5)); boy.bone('handR')!.getWorldPosition(l); lantern.position.copy(l); lantern.material.opacity = seen
      king.group.updateMatrixWorld(true); r.set(-0.34, lerp(1.0, 1.42, smooth(t, 33.4, 35.6) * (1 - smooth(t, 39.4, 40.6))), 0.36).applyMatrix4(king.group.matrixWorld); reach(king, 'R', r, during(t, 33, 41, 0.9)); king.bone('head')!.rotateX(0.16 * during(t, 38.6, 41.4))
    })
    // The empty windows of Blackthorn hang in the sky like stars.
    const n = 64, pane = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.35), new THREE.MeshBasicMaterial({ map: casement(), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), n), one = new THREE.Object3D(), tone = new THREE.Color(), dead = new THREE.Color('#3b3466'), gold = new THREE.Color('#ffb45a'); pane.frustumCulled = false; s.scene.add(pane)
    s.on((t) => {
      for (let i = 0; i < n; i++) {
        const a = -0.9 + ((i * 0.618) % 1) * 3.6, r = 13 + ((i * 0.37) % 1) * 15, h = 2.2 + ((i * 0.7548) % 1) * 12; one.position.set(Math.sin(a) * r, h + 0.2 * Math.sin(t * 0.4 + i), -Math.cos(a) * r); one.lookAt(1, 2, 0); one.scale.setScalar(0.7 + 0.9 * ((i * 0.29) % 1)); one.updateMatrix(); pane.setMatrixAt(i, one.matrix)
        pane.setColorAt(i, tone.copy(dead).lerp(gold, smooth(t, 40.6 + ((i * 0.53) % 1) * 9, 41.4 + ((i * 0.53) % 1) * 9)))
      }
      pane.instanceMatrix.needsUpdate = true; pane.instanceColor!.needsUpdate = true
    })
    await muster(s, [['rider', [3.7, 0, -0.7], 1], ['rider', [4.4, 0, 2.6], 1], ['rider', [4.6, 0, 0.7], 1], ['rider', [4.5, 0, -1.8], 1], ['rider', [5.2, 0, 1.6], 1], ['rider', [5.3, 0, -0.5], 1], ['rider', [3.7, 0, 3.6], 1], ['rider', [5, 0, 3.5], 1]], -90, '#a86bff', 41)
    const old = scratched(11.2, '#c9a4ff'); old.position.y = 0.02; s.scene.add(old); const fire = s.lamp('#9a6bff', 0, [4.4, 2.6, 2.6], 10); s.on((t) => { old.material.opacity = 0.6 * during(t, 46, 60, 1.6) + 0.25 * smooth(t, 60, 62); fire.intensity = 8 + 30 * smooth(t, 41, 48) })
    s.shots = [
      { t: 0, pos: [-0.62, 1.95, -3.2], pos2: [-0.5, 1.9, -3.4], look: [0.08, 1.42, -4.5], fov: 48 },
      { t: 7, pos: [0.42, 1.7, -3.15], pos2: [0.3, 1.68, -3.3], look: [0, 1.52, -4.5], fov: 44 },
      { t: 14, pos: [0.9, 1.7, 3.6], pos2: [1.1, 1.65, 3.1], look: [2.5, 1.4, 0.4], fov: 46 },
      { t: 22, pos: [1.2, 1.62, 0.1], pos2: [1.35, 1.62, 0.05], look: [2.7, 1.52, 0.6], fov: 40 },
      { t: 28.6, pos: [3.7, 1.95, -0.1], pos2: [3.4, 1.9, 0], look: [-3.2, 1.05, 0.75], fov: 32 },
      { t: 34.4, pos: [1.3, 1.6, 0.0], pos2: [1.4, 1.6, 0.05], look: [2.7, 1.5, 0.6], fov: 40 },
      { t: 40.6, pos: [-1.6, 1.4, 4.2], pos2: [-0.8, 1.7, 4.8], look: [3.6, 2.4, -0.4], look2: [3.4, 1.9, 0], fov: 56, ease: true },
      { t: 46.8, pos: [1.1, 1.6, 1.3], pos2: [1.25, 1.6, 1.2], look: [2.7, 1.52, 0.55], fov: 40 },
      { t: 54.4, pos: [-0.6, 1.9, 5.2], pos2: [1.7, 1.66, 3.2], look: [3.2, 1.6, 0.2], look2: [3.0, 1.48, 0.4], fov: 46, ease: true },
    ]
  },
}
/** A small window with a cross in it. */
function casement() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 172
  const g = c.getContext('2d')!, f = g.createRadialGradient(64, 86, 8, 64, 86, 84); f.addColorStop(0, '#ffffff'); f.addColorStop(0.7, '#d8d8d8'); f.addColorStop(1, '#8a8a8a')
  g.fillStyle = f; g.beginPath(); g.moveTo(14, 164); g.lineTo(14, 64); g.arc(64, 64, 50, Math.PI, 0); g.lineTo(114, 164); g.fill()
  g.strokeStyle = '#171030'; g.lineWidth = 7; g.beginPath(); g.moveTo(64, 14); g.lineTo(64, 164); g.moveTo(14, 74); g.lineTo(114, 74); g.moveTo(14, 120); g.lineTo(114, 120); g.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
export const RICHARD: Scene[] = [friends, feast, hunger, bargain, tonight]
