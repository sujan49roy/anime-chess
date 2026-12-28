import * as THREE from 'three'
import type { Point, Step } from './actor'
import { aurora, bolt, dissolve, Flock, flurry, halo, heavens, shaft, Sparks, squares } from './effects'
import { crownOf, reach } from './hands'
import { cave, during, footing, outskirts } from './props'
import { along, CAGE, CHOICE, HEAVENS, NORTH, SQUARE, STARS, TEMPLE, trial, type Scene } from './scenes'
import { cards, cast, CLOTHES, clamp, dressed, film, go, inHand, lerp, lifted, lights, Role, smooth, TAU } from './script'

/** The shared road, second half: a prayer, the way north, the Crown, and the trial of two kings. */

// ---------------------------------------------------------------- C5

const voice: Scene = {
  id: 'voice', title: 'The voice', seconds: 118, light: '#fff0b8',
  lines: cards(118, [
    [1, null, 'An entire kingdom had searched. Not a single door had brought them home.', 'top'],
    [13, 'Bishop', 'We have searched every road, my king.'],
    [17.4, 'Edward', 'Then we have been searching in the wrong world.'],
    [27, 'Edward', 'I have been called powerful all my life.'],
    [32.4, 'Edward', 'Today I have nothing to give but a prayer.'],
    [42, null, 'Nothing moved. Then the light came.'],
    [56, 'Heaven', 'In the north lies a crown of sixty-four stones.', 'sky'],
    [61.6, 'Heaven', 'It shall bind two kings to one board.', 'sky'],
    [66.6, 'Heaven', 'White’s victory will restore the universe and return the children.', 'sky'],
    [73.4, 'Heaven', 'Should Black prevail, demons will rule it.', 'sky'],
    [80.4, 'Edward', 'Roland. Anne. Find the Crown.'],
    [85, 'Eleanor', 'Ride as if they were your own.'],
    [93, 'Anne', 'We will not come back without it.', 'speech', 'annerides'],
    [98, 'Roland', 'Then we ride tonight.', 'speech', 'rolandrides'],
    [107, null, 'Hope did not end the fear. It gave them somewhere to go.', 'top'],
  ]),
  needs: ['cathedral-square', 'edward', 'eleanor', 'citizen', 'bishop', 'roland', 'anne', 'horse-white', 'carved-horse'],
  async build(s) {
    const L = this.lines
    s.stageLook({ ...SQUARE, exposure: 0.9, sun: [[14, 40, -26], 1.3, '#dfe2ff', 40] }); s.open({ ground: [-13, 13, -13.5, 12], wide: 3, high: 11, far: 11 })
    outskirts(s, 25)
    const square = await s.place('cathedral-square'), sky = s.material(square, 'sky') as unknown as THREE.MeshBasicMaterial
    square.getObjectByName('sky')!.rotation.y = 1.4
    const E: Point = [-0.75, 0, -8.6], Q: Point = [0.75, 0, -8.6]
    const mounts = [await s.rider('roland', 'horse-white', [{ t: 0, at: [-1, 0, -4.4], face: 0 }, ...go(103, 1.8, [[-1, 0, -4.4], [-0.7, 0, 6], [-0.7, 0, 22]], 'walk')]), await s.rider('anne', 'horse-white', [{ t: 0, at: [1, 0, -4.9], face: 0 }, ...go(103.7, 1.8, [[1, 0, -4.9], [0.8, 0, 6], [0.8, 0, 22]], 'walk')])]
    s.cast.rolandrides = s.cast.roland; s.cast.annerides = s.cast.anne
    const edward = await cast(s, 'edward', new Role(E, 178).turn(12.8, 128).turn(24.6, 176).do(29.6, 'defeat', 178, { rate: 0.62, soft: 0.7 }).do(77.6, 'idle', 178, { soft: 1.8 }).turn(79.8, 12), L)
    const royal = crownOf(edward)
    const eleanor = await cast(s, 'eleanor', new Role(Q, 180).do(33.4, 'defeat', 180, { rate: 0.62, soft: 0.7 }).do(80.8, 'idle', 180, { soft: 1.8 }).turn(83.4, -6), L)
    const bishop = await cast(s, 'bishop', new Role([-4.6, 0, -11.4], 60).go(8.6, 0.8, [[-2.3, 0, -9.9]], 'walk', { face: 50 }).do(36, 'defeat', 160, { rate: 0.7 }).do(84, 'idle', 60, { soft: 1.6 }), L)
    await cast(s, 'bishop', new Role([2.9, 0, -11], -40).do(36.8, 'defeat', 190, { rate: 0.7 }).do(84.6, 'idle', -30, { soft: 1.6 }), [], 1, 'other')
    const roland = await cast(s, 'roland', new Role([-1.5, 0, -5.6], 180).do(35, 'defeat', 180, { rate: 0.8 }).do(79, 'idle', 180, { soft: 1.4 }).go(82, 0.7, [[-1.1, 0, -6.3]], 'walk', { face: 184 })), anne = await cast(s, 'anne', new Role([1, 0, -5.5], 180).do(35.5, 'defeat', 180, { rate: 0.8 }).do(79.4, 'idle', 180, { soft: 1.4 }).go(82.4, 0.7, [[0.6, 0, -6.2]], 'walk', { face: 176 }))
    s.look(edward, bishop, 13, 17); s.look(edward, [-0.6, 0.9, -8.2], 17.8, 21); s.look(bishop, edward, 9, 30); s.look(edward, roland, 80, 92); s.look(eleanor, edward, 78, 83); s.look(eleanor, anne, 84.6, 92); s.look(roland, edward, 79, 84); s.look(roland, eleanor, 84.6, 91); s.look(anne, edward, 79, 84); s.look(anne, eleanor, 84.6, 91); s.look(edward, s.cast.rolandrides, 92, 1e9); s.look(eleanor, s.cast.annerides, 92, 1e9); s.look(s.cast.rolandrides, eleanor, 92, 102); s.look(s.cast.annerides, eleanor, 92, 102)
    // Everyone is there, each family with a candle. They kneel one after the other, and stand aside when the knights ride.
    const people: [number, number, number][] = [[-3.6, -4.2, 0], [-2.8, -2, 1], [2.8, -4, 2], [4, -5.6, 3], [2.4, -1.8, 4], [3.2, 0.4, 5], [-5, -5.8, 0], [4.9, -2.8, 1], [-2.4, 0.6, 2], [-4.4, -1, 3]], flames = new Sparks(people.length * 2, '#ffb14a', 0.11, true), wax = new THREE.MeshStandardMaterial({ color: '#f4ead2', roughness: 0.6 }), p = new THREE.Vector3(), q = new THREE.Vector3()
    s.scene.add(flames.object)
    for (const [i, [x, z, c]] of people.entries()) {
      const late = Math.hypot(x, z + 8.6) * 0.75 + (i % 3) * 0.3, side = Math.sign(x)
      const a = dressed(await cast(s, 'citizen', new Role([x, 0, z], 180 + side * 8).do(34 + late, 'defeat', 180, { rate: 0.8, soft: 0.6 }).do(82 + ((i * 3) % 7) * 0.4, 'idle', 180, { soft: 1.4 }).go(99 + (i % 4) * 0.4, 0.7, [[x + side * 0.7, 0, z]], 'walk', { face: -side * 70 }), [], 0.94 + (i % 3) * 0.04, `p${i}`), CLOTHES[c]), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.16, 8), wax)
      for (const n of ['weapon', 'shield']) a.bone(n)?.scale.setScalar(1e-4)
      s.scene.add(stick); s.look(a, [0, 14, -20], 47, 78); s.look(a, s.cast.rolandrides, 100, 1e9)
      s.on((t) => { const low = smooth(t, 34 + late, 36 + late) * (1 - smooth(t, 82, 84)), g = a.group.position, f = a.group.rotation.y; p.set(g.x + Math.sin(f) * 0.3, lerp(1.08, 0.78, low), g.z + Math.cos(f) * 0.3); reach(a, 'R', p, 1); a.bone('handR')!.getWorldPosition(q); stick.position.set(q.x, q.y + 0.08, q.z); const still = during(t, 41, 45) ? 0.02 : 0.14; flames.set(i, q.x, q.y + 0.19, q.z, 0.9 + still * Math.sin(t * 11 + i * 3)); flames.set(i + people.length, q.x, q.y + 0.22, q.z, 0.5) })
    }
    // The light, with no one in it: a ring of sixty-four small lights, and then a doorway in the ice.
    const beam = shaft(9, 5.5, 60, '#ffe3a6'), sun = halo('#ffe9b8', 62), core = halo('#fff', 24), motes = flurry(260, [18, 10, 18], [0, 5, -7], '#ffe9b8', 0.045, [0, -0.3, 0]), vision = new Sparks(64, '#ffc24a', 0.3, true), glint = halo('#ffd98a', 0.8)
    beam.object.position.set(0, 0, -9); sun.position.set(0, 56, -52); core.position.set(0, 56, -51)
    s.scene.add(beam.object, sun, core, motes.object, vision.object, glint)
    const doves = new Flock(16, '#fffaf0', (i, t, out) => {
      const u = Math.max(0, t - 46 - i * 0.7), a = u * 0.55 + i * 1.3, r = 3.2 + 2.6 * Math.sin(i * 2 + u * 0.12), low = 3.4 + (i % 5) * 0.9
      out.set(Math.cos(a) * r, low + 26 * Math.exp(-u * 0.22) + 0.4 * Math.sin(u + i), -8.5 + Math.sin(a) * r)
      return u > 0 ? 0.3 * smooth(u, 0, 1.5) : 0
    }, 6), horse = await s.place('carved-horse'), lamp = s.lamp('#ffe0a0', 0, [0, 9, -9], 26), dull = new THREE.Color('#7d8298'), lit = new THREE.Color('#fff2d8'), floor = new THREE.Vector3(-0.1, 0.02, -9.05), turned = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, 0))
    s.scene.add(doves.object, royal.object, royal.hair)
    s.on((t) => {
      const k = smooth(t, 45, 49), end = smooth(t, 78, 82), after = smooth(t, 78, 100), b = k * (1 - end * 0.75), say = during(t, 56, 78, 1), pulse = 0.8 + 0.2 * say * (0.8 + 0.2 * Math.sin(t * 4))
      beam.time.value = motes.time.value = t; beam.power.value = b * 0.32 * pulse; motes.power.value = b
      sun.material.opacity = b * 0.85 * pulse; core.material.opacity = b * pulse; lamp.intensity = 260 * b * pulse
      sky.color.copy(dull).lerp(lit, Math.max(b * 0.8, after * 0.9)); doves.fly(t); flames.flush()
      for (const [i, m] of mounts.entries()) { m.group.visible = t > 91.4; [roland, anne][i].group.visible = t <= 91.4 }
      const seen = during(t, 57, 79, 1.6), door = smooth(t, 65.6, 69)
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TAU + t * 0.12, d = (i / 63) * (3.4 * 2 + Math.PI * 1.7), arch = d < 3.4 ? [-1.7, d] : d > 3.4 + Math.PI * 1.7 ? [1.7, 3.4 - (d - 3.4 - Math.PI * 1.7)] : [-1.7 * Math.cos((d - 3.4) / 1.7), 3.4 + 1.7 * Math.sin((d - 3.4) / 1.7)]
        vision.set(i, lerp(Math.cos(a) * 2.7, arch[0], door), lerp(9.4 + Math.sin(a) * 2.7, 7 + arch[1], door), -13, seen * smooth(t, 57.4 + i * 0.05, 58 + i * 0.05) * (0.85 + 0.15 * Math.sin(t * 3 + i)))
      }
      vision.flush()
      // The crown leaves his head, waits on the stone while he prays, and is taken up again.
      royal.worn(); const off = smooth(t, 28.2, 31.4) * (1 - smooth(t, 78.8, 81.4)), lift = Math.sin(off * Math.PI)
      turned.copy(royal.object.quaternion); royal.hair.visible = off > 0.02; p.copy(royal.object.position)
      royal.object.position.lerp(floor, off); royal.object.position.z -= lift * 0.32; royal.object.position.y += lift * 0.12; royal.object.quaternion.copy(turned).slerp(flat, off)
      const by = Math.max(during(t, 27.4, 32, 0.7), during(t, 78.2, 82, 0.7)); reach(edward, 'L', q.copy(royal.object.position).setY(royal.object.position.y + 0.05).add(p.set(0.12, 0, -0.04)), by)
      const hold = 1 - smooth(t, 27, 28); reach(edward, 'L', p.copy(edward.group.position).add(q.set(Math.sin(edward.group.rotation.y) * 0.34, 1.02, Math.cos(edward.group.rotation.y) * 0.34)), hold); horse.visible = t < 27.4; inHand(edward.bone('handL')!, horse)
      lifted(eleanor, 0.5 * during(t, 46, 80, 1.6)); lifted(edward, 0.55 * during(t, 46, 78, 1.6)); lifted(bishop, 0.4 * during(t, 46, 78, 1.6))
      // A little of the gold stays on the queen, where she wears her daughter's ribbon.
      eleanor.bone('handL')!.getWorldPosition(q); reach(eleanor, 'L', p.copy(eleanor.group.position).add(q.set(-0.05, 1.12, 0.22 * Math.cos(eleanor.group.rotation.y))), during(t, 83, 92)); eleanor.bone('handL')!.getWorldPosition(q); glint.position.copy(q); glint.material.opacity = 0.4 * during(t, 79.4, 91, 1.2) * (0.8 + 0.2 * Math.sin(t * 6))
      reach(s.cast.rolandrides, 'R', p.copy(mounts[0].group.position).add(q.set(-0.05, 2.0, 0.3)), during(t, 97.4, 102))
    })
    s.shots = film([
      [0, 54, [5.4, 1.4, 4.6], [0, 1.5, -5], [2, 1.75, -2.6], [-0.3, 1.8, -9]],
      [9, 48, [1.4, 1.8, -12.6], [-1.4, 1.3, -8.4], [1, 1.6, -11.8], [-1.6, 1.4, -9.2]],
      [16.8, 38, [0.7, 1.5, -10.9], [-0.8, 1.45, -8.6], [0.5, 1.45, -10.7], [-0.8, 1.4, -8.6]],
      [26, 42, [0.9, 1.35, -11.4], [-0.6, 1.25, -8.6], [0.5, 1.1, -11.2], [-0.5, 0.95, -8.6]],
      [35.4, 54, [0.4, 1.9, -13.4], [0, 0.9, -5], [0.2, 1.5, -12.6], [0, 0.8, -5]],
      [41, 30, [-2.4, 0.9, -6], [-3.6, 0.85, -4.2], [-2.6, 0.95, -6], [-3.6, 0.95, -4.2]],
      [45, 66, [0, 1.4, -1.6], [0, 5, -20], [0, 1.3, -3], [0, 17, -25]],
      [55, 62, [0, 1.6, -0.6], [0, 7.4, -13], [0, 1.5, -1.6], [0, 7.6, -13]],
      [66, 54, [-5.6, 1.8, -3.4], [-0.4, 5.4, -12], [-4.8, 1.8, -3.6], [0, 5.8, -12]],
      [73.2, 44, [2.7, 1.3, -11.4], [-0.2, 1.05, -8.4], [2.5, 1.3, -11.2], [-0.2, 1.05, -8.4]],
      [78.6, 42, [0.6, 1.7, -4.7], [-0.4, 1.3, -8.6], [0.4, 1.65, -5.1], [-0.4, 1.45, -8.6]],
      [84.8, 34, [-0.5, 1.6, -6.7], [0.72, 1.45, -8.6], [-0.4, 1.58, -6.8], [0.72, 1.45, -8.6]],
      [91.6, 46, [-0.3, 1.9, -1.6], [0.7, 1.95, -4.9], [-0.1, 1.95, -1.9], [0.75, 1.98, -4.9]],
      [97.6, 40, [0.1, 1.95, -1.5], [-0.95, 1.98, -4.4], [0, 1.95, -1.7], [-0.95, 1.98, -4.4]],
      [103, 54, [0, 1.8, -9.6], [0, 1.8, 2], [0, 6, -7], [0, 3, 16]],
    ])
  },
}

// ---------------------------------------------------------------- C6

/** Where the door of the first empty house stands, and the step in front of it. */
const DOOR: Point = [-4.75, 0, 8.05], SHOE = new THREE.Vector3(-5.05, 0.12, 8.32)
/** The doorway of the ice temple, at the head of the stairs. */
const GATE = { x: 12.4, y: 9.7, z: -37.4 }

const road: Scene = {
  id: 'road', title: 'The northern road', seconds: 110, light: '#a9d2ff',
  lines: cards(110, [
    [1, null, 'They rode north for nine days, towards a place no map could name.', 'top'],
    [15.4, 'Anne', 'If they left willingly, why leave their shoes?', 'speech', 'annewalks'],
    [21, 'Roland', 'We cannot stop for every ghost.'],
    [28, 'Anne', 'A ghost was a person first.', 'speech', 'annewalks'],
    [32.6, 'Roland', 'I know. Come.'],
    [42, 'Roland', 'We turn back, and we leave them behind.'],
    [47.6, 'Anne', 'Then we go together.'],
    [58, null, 'Courage was not the absence of fear. It was not leaving the other behind.', 'left'],
    [72, 'Anne', 'Look up, Roland.'],
    [76, 'Roland', 'Nobody told us the north could be beautiful.'],
    [87, 'Anne', 'That light is coming from inside the mountain.', 'speech', 'annewalks'],
    [100, null, 'At the end of the road, the mountain opened its heart.', 'top'],
  ]),
  needs: ['northern-road', 'roland', 'anne', 'horse-white'],
  async build(s) {
    const L = this.lines
    s.stageLook({ ...NORTH, background: '#7f8ba8' }); s.open({ ground: [-9, 17, -27, 20], wide: 3, high: 14, far: 11 })
    const north = await s.place('northern-road'), foot = footing(north), sky = s.material(north, 'sky') as unknown as THREE.MeshBasicMaterial
    north.getObjectByName('sky')!.rotation.y = 1.2
    // The day's sky is drawn first and hides nothing, so that the night can be drawn over it.
    sky.depthWrite = false; north.getObjectByName('sky')!.traverse((o) => { o.renderOrder = -10 })
    s.scene.fog = new THREE.Fog('#dce5f4', 1e5, 1e6); const fog = s.scene.fog as THREE.Fog
    // They stop at the empty houses, behind a rock in the storm, and when the sky lights up. The horses wait at the stairs.
    const START = 3.2, stops = [11.6, 25.4, 30.6, 36.4]
    const ride = (back: number, side: number, late: number, faces: number[]): Step[] => {
      const at = (d: number) => along(0, 1, d - back, 0.01, side)[0].at, leg = (t: number, speed: number, a: number, b: number) => along(t, speed, a - back, b - a, side).map((x) => ({ ...x, cut: false }))
      return [...leg(0.01, 0.9, START, stops[0] + START).slice(0, -1), { t: 11.6 / 0.9, at: at(stops[0] + START), face: faces[0], soft: 0.8 }, ...leg(40.6 + late, 0.82, stops[0] + START, stops[1] + START).slice(0, -1), { t: 40.6 + late + 13.8 / 0.82, at: at(stops[1] + START), face: faces[1], soft: 0.8 }, ...leg(65 + late, 0.86, stops[1] + START, stops[2] + START).slice(0, -1), { t: 65 + late + 5.2 / 0.86, at: at(stops[2] + START), face: faces[2], soft: 0.8 }, ...leg(80 + late, 1, stops[2] + START, stops[3] + START).slice(0, -1), { t: 80 + late + 5.8, at: at(stops[3] + START), face: 184, soft: 0.8 }]
    }
    const one = await s.rider('roland', 'horse-white', ride(0, 0.45, 0, [214, 200, 214])), two = await s.rider('anne', 'horse-white', ride(1.3, -0.75, 0.4, [222, 150, 214]))
    const roland = s.cast.roland, anne = s.cast.anne, up: [number, number][] = [[12.4, -24.6], [12.4, -31.6], [12.4, -33.6], [12.4, -36]]
    const door = foot.on(DOOR[0], DOOR[2], 2.2), climb = (x: number, t: number, z = 0) => foot.trail(t, 1.35, up.map(([a, b], i): [number, number] => [a + x, b + (i === 3 ? z : 0)]), 'walk', { face: 180 }), leave = foot.on(-1.4, 7.6, 3)
    await cast(s, 'anne', new Role(leave, -90).go(14.4, 0.95, [door], 'walk', { face: -118 }).do(22.4, 'defeat', -118, { rate: 1.1, soft: 0.6 }).do(29.8, 'idle', -96, { soft: 1 }).go(35, 1.05, [foot.on(-3.4, 7.8, 2.4), leave], 'walk', { face: 60 }).then(climb(0.8, 88.6)), L, 1, 'annewalks')
    const walker = s.cast.annewalks
    const second = await s.actor('roland', [{ t: 0, at: foot.on(11.9, -24.4, 12), face: 180 }, ...climb(-0.32, 88.2, -0.5)]); s.cast.rolandwalks = second; s.cast.roland = roland; s.cast.anne = anne
    one.tall = two.tall = 2
    s.look(walker, [-5.6, 0.7, 8.2], 14, 22); s.look(walker, roland, 22.4, 26); s.look(roland, walker, 14, 36); s.look(walker, [-6, 1.4, 8.6], 29.4, 34); s.look(roland, [-60, 46, -50], 73.4, 83); s.look(anne, [-60, 46, -50], 70.4, 84); s.look(roland, anne, 41, 46); s.look(anne, roland, 45, 56); s.look(second, [12.4, 12, -38], 88, 1e9); s.look(walker, [12.4, 12, -38], 88, 1e9)
    // A child's shoe beside the door. She picks it up, and puts it back exactly where it was.
    const leather = new THREE.MeshStandardMaterial({ color: '#8a5230', roughness: 0.8 }), shoe = new THREE.Group(), sole = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10).scale(0.62, 0.5, 1.3), leather), heel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.09, 12, 1, true).translate(0, 0.045, -0.035), new THREE.MeshStandardMaterial({ color: '#8a5230', roughness: 0.8, side: THREE.DoubleSide })), v = new THREE.Vector3(), q = new THREE.Vector3()
    shoe.add(sole, heel); shoe.traverse((o) => { o.castShadow = true }); SHOE.y = foot.y(SHOE.x, SHOE.z, 1.2) + 0.03; s.scene.add(shoe)
    // A cart that never left, with a piece of red wax that says nothing any more.
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.015, 7), new THREE.MeshStandardMaterial({ color: '#7d1f22', roughness: 0.5 })); seal.position.set(SHOE.x + 0.5, foot.y(SHOE.x + 0.5, SHOE.z + 0.6, 1.2) + 0.02, SHOE.z + 0.6); s.scene.add(seal)
    // Rocks above the road, under which there is no wind, and the lantern they light there.
    const plain = (name: string, color: string) => { const m = s.material(north, name).clone(); m.vertexColors = false; m.color.set(color); return m }, stone = plain('rock', '#8f97b0'), white = plain('snow', '#f2f6ff'), ledge = new THREE.Group(), rough = new THREE.IcosahedronGeometry(1, 4), at0 = rough.getAttribute('position'), n0 = new THREE.Vector3()
    for (let i = 0; i < at0.count; i++) { n0.fromBufferAttribute(at0, i); n0.multiplyScalar(1 + 0.07 * Math.sin(n0.x * 7 + 1) * Math.sin(n0.y * 5) + 0.05 * Math.sin(n0.z * 11 + n0.x * 4)); at0.setXYZ(i, n0.x, n0.y, n0.z) } rough.computeVertexNormals()
    const [hx, hy, hz] = along(0, 1, stops[1] + START, 0.01, 0)[0].at
    for (const [x, y, z, a, b, c, snowy] of [[3.5, 1.1, -0.4, 1.7, 3.3, 2.6, 0], [2.4, 3.7, -0.5, 2.5, 0.75, 2.3, 0], [2.6, 4.25, -0.5, 2.4, 0.4, 2.2, 1], [2.7, 0.5, -3.1, 1.2, 1.3, 1.1, 0], [2.7, 1.6, -3.1, 1, 0.35, 0.95, 1], [2.8, 0.4, 2.4, 1, 1, 0.9, 0], [2.8, 1.25, 2.4, 0.85, 0.3, 0.75, 1]] as const) { const m = new THREE.Mesh(rough, snowy ? white : stone); m.position.set(hx + x, hy + y, hz + z); m.scale.set(a, b, c); m.rotation.y = x * 3; m.castShadow = m.receiveShadow = true; ledge.add(m) }
    s.scene.add(ledge); s.on((t) => { ledge.visible = t > 46 })
    const lantern = halo('#ffb65c', 1.5), flame = s.lamp('#ffa850', 0, [0, 0, 0], 9); s.scene.add(lantern)
    const snow = flurry(760, [28, 12, 28], [0, 4, 8], '#ffffff', 0.05, [1.5, -1.2, 0.6]), storm = flurry(1100, [22, 8, 22], [0, 3, 0], '#f6f9ff', 0.13, [7, -2.2, 2.4]), slide = new Sparks(120, '#ffffff', 0.5); s.scene.add(snow.object, storm.object, slide.object)
    const curtains = [aurora(170, 56), aurora(150, 50, '#5fd0ff', '#ff7ad9')], stars = heavens('#070b26', '#1c2f66', '#3fae9a')
    curtains[0].object.position.set(-66, 50, -54); curtains[0].object.rotation.y = 0.88; curtains[1].object.position.set(-40, 66, -104); curtains[1].object.rotation.y = 0.36
    s.scene.add(stars.group, ...curtains.map((l) => l.object))
    // The door in the ice: two leaves, a seam of amber light, and sixty-four points around it.
    const frosted = document.createElement('canvas'); frosted.width = frosted.height = 512; const pen = frosted.getContext('2d')!; pen.fillStyle = '#9fb9d6'; pen.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 60; i++) { let x = (i * 197) % 512, y = (i * 311) % 512; pen.strokeStyle = i % 3 ? '#ffffff55' : '#5d83b088'; pen.lineWidth = 1 + (i % 4); pen.beginPath(); pen.moveTo(x, y); for (let k = 0; k < 5; k++) { x += 40 * Math.sin(i * 3 + k * 1.7); y += 34 + 20 * Math.sin(i + k); pen.lineTo(x, y) } pen.stroke() }
    const veins = new THREE.CanvasTexture(frosted); veins.wrapS = veins.wrapT = THREE.RepeatWrapping; veins.repeat.set(0.3, 0.3); veins.colorSpace = THREE.SRGBColorSpace
    const ice = new THREE.MeshStandardMaterial({ map: veins, color: '#7ea6cf', roughness: 0.55, emissive: '#16406e', emissiveIntensity: 0.4 }), leaves = [-1, 1].map((side) => {
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(2.3, 0); shape.lineTo(2.3, 5.2); shape.absarc(0, 5.2, 2.3, 0, Math.PI / 2, false); shape.lineTo(0, 0)
      const g = new THREE.Group(), m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 16 }), ice); m.scale.x = side; if (side < 0) (m.material as THREE.Material) = Object.assign(ice.clone(), { side: THREE.BackSide }); m.position.x = -side * 2.3; m.castShadow = true
      g.add(m); g.position.set(GATE.x + side * 2.3, GATE.y - 0.05, GATE.z); s.scene.add(g); return { g, side }
    })
    const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 7.4), new THREE.MeshBasicMaterial({ color: '#ffb75a', transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false })), glow = halo('#ffb75a', 8), points = new Sparks(64, '#ffc04a', 0.36, true), gate = s.lamp('#ffc27a', 0, [GATE.x, GATE.y + 3, GATE.z + 2.4], 24); seam.position.set(GATE.x, GATE.y + 3.7, GATE.z + 0.4); glow.position.set(GATE.x, GATE.y + 3.4, GATE.z + 0.6); s.scene.add(seam, glow, points.object)
    const day = new THREE.Color('#ffffff'), grey = new THREE.Color('#a4adc2'), dusk = new THREE.Color('#141d44'), sun = new THREE.Color('#fff0e0'), moonlit = new THREE.Color('#8fb8ff'), power = s.sun.intensity, fill = s.sky.intensity, green = s.lamp('#7affd0', 0, [8, 16, -14], 60)
    s.on((t) => {
      const night = smooth(t, 62, 70), blow = smooth(t, 38, 43) * (1 - smooth(t, 66, 71)) * (1 - 0.45 * during(t, 58, 65.6)), g = one.group.position, at = t > 88 ? second.group.position : g
      snow.time.value = t + 40; storm.time.value = t + 9; storm.power.value = blow
      fog.near = blow > 0 ? 4 : 1e5; fog.far = blow > 0 ? 34 / blow ** 2 : 1e6
      ;(snow.object.material as THREE.ShaderMaterial).uniforms.mid.value.set(at.x, at.y + 4, at.z - 4); (storm.object.material as THREE.ShaderMaterial).uniforms.mid.value.set(g.x, g.y + 3, g.z)
      sky.color.copy(day).lerp(grey, blow).lerp(dusk, night)
      s.sun.color.copy(sun).lerp(moonlit, night); s.sun.intensity = power * (1 - 0.5 * night - 0.35 * blow * (1 - night)); s.sky.intensity = fill * (1 - 0.42 * night)
      stars.group.visible = night > 0.98; stars.time.value = t
      curtains.forEach((l, i) => { l.time.value = t + i * 7; l.power.value = smooth(t, 70 + i * 1.6, 76 + i * 2) * 1.5 })
      green.intensity = 260 * smooth(t, 71, 78) * (0.85 + 0.15 * Math.sin(t * 0.9)) * (1 - 0.6 * smooth(t, 88, 93))
      // Anne is on foot in the village, and both are at the mountain.
      const afoot = t > 13.9 && t < 40, end = t > 88; walker.group.visible = afoot || end; anne.group.visible = !walker.group.visible; second.group.visible = end; roland.group.visible = !end
      walker.bone('handR')!.getWorldPosition(q); const took = smooth(t, 23.4, 24.6) * (1 - smooth(t, 28.4, 29.6)); reach(walker, 'R', v.copy(SHOE).setY(lerp(SHOE.y + 0.05, SHOE.y + 0.5, took)), during(t, 22.6, 30.2)); reach(walker, 'L', v.set(-5.5, 1.35, 8.3), during(t, 31.6, 34.4))
      walker.bone('handR')!.getWorldPosition(q); shoe.position.copy(SHOE); if (took > 0) shoe.position.lerp(q.setY(q.y + 0.02), took); shoe.rotation.set(0, 0.7, 0)
      // His horse stumbles; she takes its rein. Above them a ledge of snow lets go.
      const trip = during(t, 46.4, 48.4, 0.5); one.group.position.y -= trip * 0.13; one.group.rotation.x = trip * 0.09; reach(anne, 'R', v.copy(g).add(q.set(-0.3, 1.6, -0.5)), during(t, 47.4, 53))
      const fall = t - 49.6; for (let i = 0; i < 120; i++) { const u = clamp(fall * 0.3 - ((i * 0.37) % 1) * 0.3, 0, 1); slide.set(i, g.x - 5 - ((i * 0.61) % 1) * 5 + u * 2.5, g.y + 6 - u * 6, g.z + 3 + ((i * 0.83) % 1) * 7, fall > 0 && u < 1 ? 0.5 * Math.sin(u * Math.PI) : 0) } slide.flush()
      const lit = smooth(t, 59.8, 60.8) * (1 - smooth(t, 84, 88)); reach(roland, 'L', v.copy(g).add(q.set(0.35, 2.05, -0.35)), smooth(t, 58.4, 59.6) * (1 - smooth(t, 71, 73))); roland.bone('handL')!.getWorldPosition(q); lantern.position.set(q.x, q.y - 0.16, q.z); flame.position.copy(lantern.position); lantern.material.opacity = lit * (0.9 + 0.1 * Math.sin(t * 9)); flame.intensity = 16 * lit
      // Light travels around the door from the place that he touches.
      const wake = smooth(t, 84, 90), touch = clamp((t - 98.6) / 3, 0, 1), open = smooth(t, 102, 108.6)
      for (let i = 0; i < 64; i++) { const d = (i / 63) * (10.4 + Math.PI * 2.45), a = (d - 5.2) / 2.45, [x, y] = d < 5.2 ? [-2.45, d] : d > 5.2 + Math.PI * 2.45 ? [2.45, 10.4 + Math.PI * 2.45 - d] : [-2.45 * Math.cos(a), 5.2 + 2.45 * Math.sin(a)]; points.set(i, GATE.x + x, GATE.y + y, GATE.z + 0.55, wake * (0.42 + 0.1 * Math.sin(t * 2 + i)) + 0.9 * smooth(touch * 1.1, i / 64, i / 64 + 0.06)) }
      points.flush(); seam.material.opacity = wake * (1 - open); glow.material.opacity = 0.14 * wake + 0.2 * open; gate.intensity = 9 * wake + 34 * open
      for (const { g: leaf, side } of leaves) leaf.rotation.y = side * open * -1.25
      reach(second, 'R', v.set(GATE.x - 0.3, GATE.y + 1.35, GATE.z + 0.42), during(t, 97.4, 102.4, 1));
    })
    const crows = new Flock(8, '#20243c', (i, t, out) => { const a = -t * 0.3 - i * 0.8, r = 5 + (i % 3) * 1.6; out.set(-7 + Math.cos(a) * r, 7.4 + Math.sin(i * 2 + t * 0.5), 5 + Math.sin(a) * r); return 0.3 * (1 - smooth(t, 37, 41)) }, 7)
    s.scene.add(crows.object); s.on((t) => crows.fly(t))
    s.shots = film([
      [0, 44, [7.5, 5.4, 25], [-4, 4.6, 6], [3.4, 2.6, 21], [-1.6, 2.8, 10]],
      [8, 54, [3.4, 2, 1.4], [-1, 1.8, 8], [3.6, 1.8, 3.4], [-0.6, 1.7, 7.4]],
      [13.8, 44, [-2.2, 1.9, 11.4], [-4, 1.4, 7.8], [-2.7, 1.8, 10.9], [-4.9, 1.2, 8.1]],
      [20.8, 42, [-1.5, 2, 4.6], [0.7, 2.05, 6.7], [-1.3, 2, 4.8], [0.7, 2.05, 6.7]],
      [24.4, 38, [-5.25, foot.y(-5.25, 10, 1.6) + 0.95, 10], [-4.8, SHOE.y + 0.45, 8.15], [-5.2, foot.y(-5.25, 10, 1.6) + 0.85, 9.8], [-4.85, SHOE.y + 0.4, 8.2]],
      [31, 42, [-3, 1.8, 10.4], [-4.9, 1.4, 8.1], [-1.4, 1.8, 10.6], [-2.6, 1.5, 7.8]],
      [40.4, 50, [5.8, 2, 2.4], [0.8, 1.9, 6], [6.4, 1.9, -1.4], [3.2, 1.9, 1.6]],
      [46.2, 42, [6.6, 1.8, -4.4], [3.6, 1.7, -0.8], [6.8, 1.9, -5.6], [3.8, 1.8, -2]],
      [51.4, 58, [0.2, 2.6, -8], [3.6, 1.7, -3], [0.4, 3, -9.6], [4, 1.8, -5]],
      [57.4, 50, [hx - 3.4, hy + 1.7, hz + 2.9], [hx + 0.6, hy + 1.6, hz], [hx - 2.7, hy + 1.6, hz + 2.4], [hx + 0.5, hy + 1.7, hz - 0.1]],
      [66, 50, [hx - 3.4, hy + 2.6, hz - 5], [hx + 0.4, hy + 1.7, hz - 1], [hx - 3, hy + 2.4, hz - 5.4], [hx + 0.8, hy + 1.9, hz - 2]],
      [71.4, 56, [13.2, 3.7, -11.8], [7, 4.6, -17], [13.4, 3.4, -11], [-14, 17, -42]],
      [78.6, 58, [14, 3.6, -13], [-12, 18, -42], [13.6, 4.2, -12.4], [12.4, 10, -36]],
      [86.6, 48, [12.4, 5.4, -20], [12.4, 9.4, -36], [12.5, 8.4, -25.6], [12.4, 11.4, -37]],
      [94, 40, [14.6, 11.2, -32.4], [12.2, 11.2, -36.8], [14, 11.1, -33.6], [12, 11, -37]],
      [101.6, 52, [12.4, 11.5, -31.6], [12.4, 12.4, -38], [12.4, 11.3, -34], [12.4, 11.6, -40]],
    ])
  },
}

// ---------------------------------------------------------------- C7

/** When each quarter of the stones wakes. */
const BEATS = [28, 34.6, 41, 46.4], LAST = 59

const crown: Scene = {
  id: 'crown', title: 'The Astral Crown', seconds: 115, light: '#ffcf6b',
  lines: cards(115, [
    [1, null, 'Under all that ice, something had been waiting.', 'top'],
    [14, 'Anne', 'What if it does not let us leave?'],
    [18.6, 'Roland', 'Then let it take us where they are.'],
    [28, 'Anne', 'One. Two.'],
    [32.4, null, 'For each stone, the mountain remembered a star.', 'left'],
    [44, 'Anne', 'Sixty-two. Sixty-three…'],
    [48.6, 'Roland', 'Hold on!'],
    [60.6, null, 'The walls did not fall. The world beyond them appeared.', 'top'],
    [73, null, 'Sixty-four stones. Sixty-four squares. One law.', 'top'],
    [88, null, 'The Crown called two kings who already knew one another.'],
    [104.4, null, 'They had been brought here to answer one question.'],
  ]),
  needs: ['ice-temple', 'astral-crown', 'crystal-cage', 'roland', 'anne', 'edward', 'richard', 'eleanor', 'margaret', 'william', 'alice', 'carved-horse'],
  async build(s) {
    const L = this.lines
    s.stageLook(TEMPLE); s.open({ ground: [-5.4, 5.4, -5.4, 8.4], wide: 3.4, high: 9, far: 11 })
    const temple = await s.place('ice-temple'), lit = new THREE.Vector3(-3, 0, 0)
    temple.add(cave()) // the ice of the mountain closes around it on every side
    const gone = dissolve(temple, '#ffd98a', lit, new THREE.Vector3(0, 2.7, 0)), relic = await s.place('astral-crown', [0, 2.5, 0]), sky = heavens(...HEAVENS.all), board = squares(1.4)
    board.group.position.y = -0.1; board.build(0); s.scene.add(sky.group, board.group)
    const roland = await cast(s, 'roland', new Role([0.35, 0.02, 8.6], 180).go(0.5, 0.85, [[0.7, 0.02, 4.4], [2.2, 0.02, 3]], 'walk', { face: -140 }).turn(18.4, -170).go(21.6, 0.7, [[0.9, 0.02, 3.3], [0.1, 0.02, 3.2]], 'walk', { face: 180 }).do(50, 'talk', 140, { rate: 0.8 }).turn(54, 176).turn(72, 160).go(86, 1.3, [[1.2, 0.02, 4.2], [1.5, 0.02, 5.6]], 'walk', { face: 180 }), L)
    const anne = await cast(s, 'anne', new Role([-0.75, 0.02, 8.9], 180).go(1.4, 0.85, [[-1, 0.02, 4.8], [-1.9, 0.02, 3.4]], 'walk', { face: 150 }).go(36, 0.6, [[-0.95, 0.02, 3.5]], 'walk', { face: 172 }).turn(72, 190).go(86, 1.3, [[-1.4, 0.02, 4.4], [-1.6, 0.02, 5.6]], 'walk', { face: 180 }), L)
    const up = new THREE.Vector3(), q = new THREE.Vector3()
    s.look(anne, [0, 2.8, 0], 5, 13.6); s.look(anne, roland, 13.8, 22); s.look(anne, [0, 2.8, 0], 22.6, 50); s.look(roland, [0, 2.8, 0], 5, 18); s.look(roland, anne, 18.4, 21.4); s.look(roland, [0, 2.8, 0], 22, 48); s.look(roland, anne, 48.4, 58); s.look(anne, roland, 50.4, 58); s.look(anne, [0, 5, -4], 60, 87); s.look(roland, [0, 5, -4], 60, 87)
    // The kings come down in light at either end of the board, and their queens a step behind them. Then the cage, and the children.
    const kings = [await s.actor('edward', [{ t: 0, at: [-4.9, 0, 0.7], face: 90 }]), await s.actor('richard', [{ t: 0, at: [4.9, 0, 0.7], face: -90 }])], queens = [await s.actor('eleanor', [{ t: 0, at: [-5.1, 0, -0.6], face: 86 }]), await s.actor('margaret', [{ t: 0, at: [5.1, 0, -0.6], face: -86 }])], beams = [shaft(1.1, 0.9, 16, '#ffdf9a'), shaft(1.1, 0.9, 16, '#a86bff')], shine = [s.lamp('#ffd48a', 0, [-4.9, 3, 1.6], 9), s.lamp('#a47bff', 0, [4.9, 3, 1.6], 9)]
    beams.forEach((b, i) => { b.object.position.set(i ? 4.9 : -4.9, 0, 0.7); s.scene.add(b.object) })
    const cage = await s.place('crystal-cage', [0, 0.02, -4.1]), kids = [await s.actor('william', [{ t: 0, at: CAGE.left, face: -20 }, { t: 108.6, at: CAGE.left, face: -34, do: 'reach', rate: 0.6, soft: 0.6 }], 1.12), await s.actor('alice', [{ t: 0, at: CAGE.right, face: -10 }], 1.12)], horse = await s.place('carved-horse'), spin = new Sparks(110, '#b07bff', 0.07); s.scene.add(spin.object)
    s.look(kids[0], kings[0], 107, 1e9); s.look(kids[1], kids[0], 107, 1e9); kings.forEach((k, i) => { s.look(k, kings[1 - i], 91 + i * 2, 105); s.look(k, kids[0], 105.4, 1e9); s.look(queens[i], queens[1 - i], 94, 105); s.look(queens[i], kids[1], 105.6, 1e9) })
    const gems = new Sparks(64, '#8fb4ff', 0.03), lamp = s.lamp('#ffcf90', 20, [0, 2.7, 0], 14), burst = halo('#ffd98a', 6), jewels = ['sapphire', 'crystal', 'prism'].map((n) => s.material(relic, n)), ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    burst.position.set(0, 2.6, 0); ball.position.set(0, 2.7, 0); s.scene.add(gems.object, burst, ball)
    jewels[0].emissive.set('#2f6dff'); jewels[1].emissive.set('#cfe0ff'); jewels[2].emissive.set('#ffffff')
    const frost = flurry(160, [16, 7, 16], [0, 3.4, 0], '#dcebff', 0.03, [0.1, -0.16, 0.05]), rising = flurry(420, [15, 8, 15], [0, 3.6, 0], '#ffffff', 0.05, [0.05, 0.75, 0.03]), bead = halo('#dff0ff', 0.22); s.scene.add(frost.object, rising.object, bead)
    const cold = new THREE.Color('#8fa6e8'), warm = new THREE.Color('#ffe9c8')
    s.on((t) => {
      // The cave is dark at first. Each quarter of the stones sends a ring of light through the ice, and what it has passed stays lit.
      const stones = smooth(t, 28, 52) * 0.984 + 0.016 * (t > LAST ? 1 : 0), beat = [...BEATS, LAST].findLast((b) => t >= b), since = beat ? t - beat : 0, day = smooth(t, 29, 50), hush = during(t, 55.6, LAST, 1.4)
      lit.set(t < BEATS[0] ? 0.9 : 2.2 + 15.5 * smooth(t, BEATS[0], 52), since * 5.2, beat ? Math.exp(-since * 0.75) : 0)
      s.sun.intensity = lerp(1.05, 2.4, day) * (1 - 0.35 * hush); s.sky.intensity = lerp(0.55, 1.05, day); s.scene.environmentIntensity = lerp(0.13, 0.36, day); s.sky.color.copy(cold).lerp(warm, day)
      const turn = t * 0.08 + 1.8 * smooth(t, 28, 80), open = clamp((t - 60) / 10, 0, 1), away = smooth(t, 74, 88)
      frost.time.value = rising.time.value = t; frost.power.value = 1 - open; rising.power.value = during(t, 46, 70, 2)
      bead.position.set(-1.35, 0.1 + 0.9 * smooth(t, 14, 26), 2.8); bead.material.opacity = 0.9 * during(t, 14, 28)
      reach(anne, 'R', up.set(-1.35, 1.35, 2.75), during(t, 13.6, 19)); reach(roland, 'R', up.set(0.22, 1.75, 2.6), during(t, 26.6, 48.4, 1)); reach(anne, 'R', up.copy(roland.group.position).add(q.set(-0.24, 1.15, 0.05)), during(t, 50.4, 70, 0.6))
      relic.rotation.y = turn; relic.position.set(0, lerp(2.5 + 0.05 * Math.sin(t) + 0.5 * smooth(t, 60, 70), 4.7, away), -4.1 * away)
      for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU + turn, on = i === 63 ? +(t > LAST) : smooth(stones * 1.1, i / 64, i / 64 + 0.06); gems.set(i, Math.sin(a) * 1.03, relic.position.y + 0.2, relic.position.z + Math.cos(a) * 1.03, on * (0.5 + 0.2 * Math.sin(t * 5 + i))) }
      gems.flush()
      for (const j of jewels) j.emissiveIntensity = stones * 1.2
      lamp.intensity = 17 + 72 * stones * (1 - 0.6 * hush) + (beat ? 34 * Math.exp(-since * 2.4) : 0) - 60 * away; lamp.position.set(0, relic.position.y + 0.2, relic.position.z + away * 1.3); burst.position.copy(relic.position); burst.position.y += 0.1
      burst.material.opacity = (0.06 + 0.3 * stones * (1 - 0.7 * hush) + (beat ? 0.3 * Math.exp(-since * 2.2) : 0)) * (1 - 0.55 * away)
      const out = (t - LAST - 0.6) / 3.6; ball.visible = out > 0 && out < 1; ball.scale.setScalar(0.6 + 15 * Math.max(0, out)); ball.material.opacity = 0.32 * (1 - out) ** 1.5
      gone.value = open; temple.visible = open < 1; sky.group.visible = open > 0; sky.time.value = t
      board.build(clamp((t - 71.6) / 12, 0, 1))
      kings.forEach((k, i) => { const at = i ? 89 : 87, on = smooth(t, at, at + 2.4); k.group.visible = on > 0; k.group.position.y = (1 - on) * 3.2; beams[i].time.value = t; beams[i].power.value = smooth(t, at - 0.8, at + 0.6) * (1 - 0.8 * smooth(t, at + 3, at + 7)) * 0.9; shine[i].intensity = 40 * smooth(t, at - 0.6, at + 1); const by = smooth(t, at + 0.9, at + 3.1); queens[i].group.visible = by > 0; queens[i].group.position.y = (1 - by) * 3.2 })
      // Under his cloak Edward still holds the little horse.
      reach(kings[0], 'L', up.set(-4.62, 1.08, 0.5), smooth(t, 95, 97)); horse.visible = t > 95; inHand(kings[0].bone('handL')!, horse); horse.rotation.y = Math.PI * 0.6
      const grown = smooth(t, 102.4, 105.6), here = t > 105.2; cage.visible = grown > 0; cage.scale.set(1.35, 1.35 * Math.max(0.01, grown), 1.35); kids.forEach((k) => { k.group.visible = here })
      for (let i = 0; i < 110; i++) { const u = (t * 0.4 + i * 0.618) % 1, a = i * 2.4 + t * 1.4; spin.set(i, Math.cos(a) * (1.3 - 0.3 * u), 0.1 + u * 3.4, -4.1 + Math.sin(a) * (1.3 - 0.3 * u), during(t, 101.6, 108.6, 1.4) * Math.sin(u * Math.PI)) } spin.flush()
    })
    s.shots = film([
      [0, 54, [0.9, 1.5, 11], [0, 2.3, 0], [0.4, 1.8, 8.6], [0, 2.3, 0]],
      [8.6, 46, [-3.4, 1.4, 5.6], [0, 1.9, 2], [-3.6, 1.5, 4.4], [-0.6, 1.8, 2.4]],
      [17.8, 42, [0.4, 1.6, 5.2], [2, 1.55, 3], [0.2, 1.6, 5.1], [1.6, 1.55, 3]],
      [22.6, 46, [1.9, 1.7, 5], [0, 1.9, 1.2], [1.5, 2, 4.4], [0, 2.2, 0.8]],
      [31.6, 42, [-1.6, 3.05, 2.9], [0, 2.65, 0], [1.4, 3, 2.9], [0, 2.65, 0]],
      [40.6, 36, [-2, 1.65, 1.5], [-0.6, 1.55, 3.4], [-1.8, 1.65, 1.6], [-0.6, 1.55, 3.4]],
      [47.8, 48, [2.6, 1.4, 5.9], [-0.2, 1.7, 2.9], [2.2, 1.4, 5.6], [-0.2, 1.8, 2.8]],
      [55.6, 34, [0, 2.9, 3.6], [0, 2.7, 0], [0, 2.85, 3], [0, 2.7, 0]],
      [60.4, 56, [2.2, 1.6, 7.4], [-0.2, 2.2, 1.6], [3, 2.6, 9.4], [0, 2.8, 0]],
      [71.4, 52, [0, 3.2, 9.8], [0, 2, 0], [0, 8.4, 14.4], [0, 1.2, -0.6]],
      [86.2, 48, [-2.4, 1.5, 3.6], [-4.7, 1.6, 0.8], [-2.8, 1.4, 2.9], [-4.85, 1.35, 0.5]],
      [89.4, 48, [2.4, 1.5, 3.6], [4.7, 1.6, 0.8], [2.8, 1.4, 2.9], [4.85, 1.35, 0.5]],
      [94.4, 30, [-3.1, 1.25, 1.6], [-4.75, 1.15, 0.6], [-3.3, 1.25, 1.5], [-4.75, 1.12, 0.6]],
      [99, 54, [0, 2, 7.6], [0, 1.6, -1], [0, 3.4, 5.6], [0, 1.8, -4]],
      [108, 40, [-1.7, 1.8, -1.6], [-0.1, 1.4, -4], [-1.5, 1.7, -2], [-0.15, 1.4, -4]],
    ])
  },
}

// ---------------------------------------------------------------- C8

const terms: Scene = {
  id: 'terms', title: 'The trial', seconds: 113, light: '#ffe2a0',
  lines: cards(113, [
    [1, 'Alice', 'Are we in the sky?'],
    [5, 'William', 'Wherever we are, stay near me.'],
    [13, 'Edward', 'Richard. Let me see my children.'],
    [18, 'Richard', 'You can see them perfectly.'],
    [27, 'Eleanor', 'They have done nothing to you.'],
    [32, 'Richard', 'I know. That is what makes it unbearable.'],
    [42, 'Edward', 'Take my throne. Take me.'],
    [47, 'Richard', 'A crown cannot teach you what you refuse to remember.'],
    [58, 'Richard', 'Win, and they go home. Lose, and they stay with me.'],
    [65, 'Edward', 'You would stake the world on this?'],
    [74, 'Richard', 'Some debts are never counted until the bill arrives.'],
    [88, null, 'One believed the broken could be mended. The other believed it must first be answered.', 'top'],
    [101, null, 'You have heard how the war began. You have not heard why.'],
    [107.8, null, 'Choose your side.'],
  ]),
  needs: CHOICE,
  async build(s) {
    const L = this.lines
    s.stageLook(STARS); s.open({ ground: [-5.2, 5.2, -2.6, 5.2], wide: 4, high: 9, far: 11 })
    const { lamp, crown: relic } = await trial(s), { left, right } = CAGE, squaresOn = lights(s, ['#8a4dff', '#ffb84a']), q = new THREE.Vector3(), p = new THREE.Vector3()
    const will = await cast(s, 'william', new Role(left, 30).turn(4.6, 60).turn(10, -24).do(14, 'reach', -30, { rate: 0.6 }).turn(20, 10).turn(60, 0), L, 1.12), alice = await cast(s, 'alice', new Role(right, -40).turn(10, -30).do(20.4, 'cower', -30).do(27, 'idle', -20, { soft: 0.9 }), L, 1.12)
    const edward = await cast(s, 'edward', new Role([-5.2, 0, 3], 120).go(8.4, 1.75, [[-3, 0, 0.6], [-1.55, 0, -1.7]], 'walk', { face: 146 }).turn(17.8, 62).turn(27, 70).turn(41.4, 62).go(80, 0.9, [[-2.6, 0, -0.4], [-3.6, 0, 0.5]], 'walk', { face: 90 }).turn(94, 30).turn(100.4, 90), L)
    const richard = await cast(s, 'richard', new Role([4.4, 0, 1.4], -90).go(11, 1.15, [[2.2, 0, 0], [1.35, 0, -1.25]], 'walk', { face: -100 }).turn(30.6, -128).turn(41, -100).turn(56.8, -78).turn(64, -100).go(80.4, 0.9, [[2.6, 0, -0.2], [3.6, 0, 0.5]], 'walk', { face: -90 }).turn(94, -30).turn(100.4, -90), L)
    const glass: Point = [-2.5, 0, -2.7], eleanor = await cast(s, 'eleanor', new Role([-5.4, 0, 3.8], 120).go(8.8, 1.75, [[-3.9, 0, 0.8], glass], 'walk', { face: 112 }).turn(26.6, 70).turn(38, 90).go(80.2, 0.95, [[-3.4, 0, -1.2], [-4.8, 0, -0.1]], 'walk', { face: 90 }).turn(94, 36).turn(100.4, 88), L), margaret = await cast(s, 'margaret', new Role([5.3, 0, 0.3], -90).go(11.4, 1, [[3.4, 0, -0.7], [2.55, 0, -1.6]], 'walk', { face: -96 }).go(80.6, 0.9, [[3.4, 0, -0.9], [4.8, 0, -0.1]], 'walk', { face: -90 }).turn(94, -36).turn(100.4, -88), L)
    s.look(will, alice, 0, 9); s.look(alice, [0.2, -0.5, -1], 0, 3); s.look(alice, will, 3.4, 9); s.look(will, edward, 9.6, 50); s.look(alice, edward, 9.6, 50); s.look(edward, will, 9, 12.6); s.look(edward, richard, 13, 80); s.look(richard, edward, 13, 30.4); s.look(richard, will, 31, 41); s.look(richard, edward, 46, 80); s.look(eleanor, alice, 10, 26); s.look(eleanor, margaret, 26.6, 38); s.look(eleanor, richard, 41, 80); s.look(margaret, eleanor, 27.6, 32); s.look(margaret, alice, 32.6, 56); s.look(margaret, edward, 58, 74); s.look(margaret, richard, 74.4, 80); s.look(eleanor, alice, 56, 74); s.look(will, richard, 57, 80); s.look(alice, richard, 57, 80)
    const you: Point = [0, 1.7, 8]; for (const a of [edward, richard, eleanor, margaret, will, alice]) s.look(a, you, 94.4, 100)
    // A line of violet light that no one may cross. It flares when he comes too near.
    const line = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.018, 8, 80, Math.PI), new THREE.MeshBasicMaterial({ color: '#b27bff', transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false })), wall = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 2.3, 60, 1, true, -Math.PI / 2, Math.PI).translate(0, 1.15, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 } }, vertexShader: 'varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float power; varying float h; void main(){ gl_FragColor = vec4(vec3(.62,.36,1.) * power * pow(1. - h, 2.2), 1.); }' }))
    line.rotation.x = Math.PI / 2; line.position.set(0, 0.03, -4.1); wall.position.set(0, 0.02, -4.1); s.scene.add(line, wall)
    const arc = bolt([-0.7, 0, -2.2], 2.6, '#b07bff', 9), cold = s.lamp('#a86bff', 0, [-0.6, 1.2, -1.8], 6); s.scene.add(arc.object)
    // The two halves of the sky take the colours of the two kings, and two worlds come up behind them.
    const sides = [new Sparks(170, '#ffc65a', 0.09), new Sparks(170, '#9a5bff', 0.09)], glow = [s.lamp('#ffcf7a', 0, [-3.6, 2.4, 1.6], 9), s.lamp('#9a6bff', 0, [3.6, 2.4, 1.6], 9)], clouds = [halo('#ffd58a', 90), halo('#7a3dff', 90)], worlds = [new THREE.Mesh(new THREE.SphereGeometry(9, 48, 32), new THREE.MeshStandardMaterial({ color: '#f7efe2', emissive: '#b98f4a', emissiveIntensity: 0.45, roughness: 0.5, fog: false })), new THREE.Mesh(new THREE.SphereGeometry(9, 48, 32), new THREE.MeshStandardMaterial({ color: '#171022', emissive: '#4a1f9a', emissiveIntensity: 0.55, roughness: 0.3, fog: false }))], rims = [halo('#ffe2a8', 34), halo('#8a4dff', 34)]
    s.scene.add(...sides.map((x) => x.object), ...clouds, ...worlds, ...rims); worlds.forEach((w, i) => { w.position.set(i ? 46 : -46, 23, -92); rims[i].position.set(i ? 46 : -46, 23, -80); clouds[i].position.set(i ? 78 : -78, 20, -120) })
    const royal = crownOf(edward), hand = edward.bone('handL')!, held = new THREE.Vector3(), turned = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1, 0)); s.scene.add(royal.object, royal.hair)
    s.on((t) => {
      const flare = t < 15.4 ? 0 : Math.exp(-(t - 15.4) * 1.1), on = smooth(t, 11, 13), u = t - 15.4, pulse = 1 + 0.8 * Math.exp(-((t - 77.6) ** 2) * 1.2)
      line.material.opacity = on * (0.45 + 0.55 * flare) * (1 - smooth(t, 95, 100)); (wall.material as THREE.ShaderMaterial).uniforms.power.value = on * (0.1 + 0.5 * flare) * (1 - smooth(t, 95, 100)); arc.show(u > 0 && u < 0.7 ? 0.7 * (1 - u / 0.7) : 0); cold.intensity = 50 * flare + 4 * on
      lamp.intensity = 26 * pulse * (1 - 0.35 * smooth(t, 58, 62)); relic.scale.setScalar(1 + 0.05 * (pulse - 1))
      reach(edward, 'R', p.set(-1.0, 1.25, -2.15), during(t, 14.2, 17.4, 0.8))
      squaresOn(t, clamp((t - 57.4) / 4, 0, 1), 0.15 + 0.1 * during(t, 58, 72)); reach(richard, 'R', p.set(2, 1.2, -0.5), during(t, 58, 64))
      sides.forEach((x, i) => { const k0 = smooth(t, 84, 90); glow[i].intensity = k0 * 30; clouds[i].material.opacity = 0.42 * k0; const up = smooth(t, 91, 100); worlds[i].visible = rims[i].visible = up > 0; worlds[i].position.y = rims[i].position.y = lerp(6, 23, up); worlds[i].scale.setScalar(Math.max(0.01, up)); rims[i].material.opacity = 0.45 * up; for (let k = 0; k < 170; k++) { const life = (t * 0.16 + k * 0.618) % 1, x0 = 0.25 + ((k * 0.377) % 1) * 5.2, z0 = -4.6 + ((k * 0.733) % 1) * 9.6; x.set(k, (i ? 1 : -1) * x0 + Math.sin(t + k) * 0.1, 0.05 + life * 2.2, z0, smooth(t, 78, 84) * Math.sin(life * Math.PI) * 0.75) } x.flush() })
      // He holds out his crown. Nobody takes it.
      royal.worn(); const off = smooth(t, 39.6, 42) * (1 - smooth(t, 55, 57.6)); royal.hair.visible = off > 0.02; turned.copy(royal.object.quaternion)
      const e = edward.group.position; held.set(e.x + 0.5, 1.22, e.z + 0.16); reach(edward, 'L', p.copy(royal.object.position).lerp(held, off).setY(lerp(royal.object.position.y + 0.02, 1.2, off)), during(t, 39, 58.2, 0.8)); hand.getWorldPosition(q)
      royal.object.position.lerp(p.copy(q).setY(q.y + 0.03), off); royal.object.quaternion.copy(turned).slerp(flat, off)
      reach(margaret, 'L', p.copy(margaret.group.position).add(q.set(-0.2, 1.12, 0.12)), during(t, 75, 81))
    })
    s.shots = film([
      [0, 44, [-1.5, 1.75, -1.3], [0.05, 1.35, -4.05], [-1.3, 1.65, -1.6], [0.05, 1.35, -4.05]],
      [8.2, 48, [1.2, 1.7, -2], [-2.4, 1.3, 0.6], [0.7, 1.65, -0.4], [-1.4, 1.35, -2.4]],
      [17.4, 42, [-0.5, 1.6, 0.4], [1.3, 1.5, -1.3], [-0.4, 1.6, 0.3], [1.3, 1.5, -1.3]],
      [26, 36, [-1.1, 1.6, -2.85], [-2.5, 1.48, -2.65], [-1.2, 1.6, -2.85], [-2.5, 1.48, -2.65]],
      [30.6, 36, [-0.15, 1.6, -2.1], [1.5, 1.5, -1.3], [0, 1.6, -2.2], [1.5, 1.5, -1.3]],
      [41, 40, [0.4, 1.55, -0.2], [-1.4, 1.35, -1.7], [0.2, 1.5, -0.3], [-1.35, 1.35, -1.7]],
      [46.8, 32, [-0.5, 1.6, -0.7], [1.35, 1.55, -1.25], [-0.4, 1.6, -0.75], [1.35, 1.55, -1.25]],
      [56.8, 54, [0, 3, 6], [0, 0.8, -1.6], [0, 3.8, 7], [0, 0.6, -1.4]],
      [64.6, 34, [0.4, 1.6, -0.6], [-1.5, 1.5, -1.7], [0.3, 1.6, -0.65], [-1.5, 1.5, -1.7]],
      [73.4, 34, [0, 1.6, 0.1], [1.5, 1.52, -1.3], [0.1, 1.6, 0], [1.55, 1.5, -1.3]],
      [80, 50, [0, 2, 6.2], [0, 1.4, -1], [0, 2.4, 7], [0, 1.5, -1]],
      [87.4, 52, [0, 13, 5], [0, 0, -1.2], [0, 4.4, 10.6], [0, 7, -20]],
      [100.4, 30, [0, 1.75, 8.6], [0, 1.5, 0.3], [0, 1.75, 9.2], [0, 1.5, 0.3]],
      [106.6, 46, [0, 2, 9.4], [0, 2.4, 0], [0, 6.4, 21], [0, 8.6, -20]],
    ])
  },
}

export const SHARED_TWO: Scene[] = [voice, road, crown, terms]
