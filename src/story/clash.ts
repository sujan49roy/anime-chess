import * as THREE from 'three'
import { bolt, Fire, halo, heavens, shaft, squares, Sparks } from './effects'
import type { Scene } from './scenes'

/** The last scene before the match: the two armies ride at each other across the board. It ends in white, and the chess universe opens out of it. */

const { smoothstep: smooth } = THREE.MathUtils
/** When the charge begins, when the two lines meet, and how far each side comes. */
const GO = 5.2, MEET = 10.7, FAR = 17, NEAR = 1.15
export const FLASH = '#fff6e0'

export const clash: Scene = {
  id: 'clash', title: 'The clash', note: 'Two crowns. One board.', seconds: 11, light: '#ffffff', lines: [],
  needs: ['astral-crown', 'edward', 'eleanor', 'richard', 'margaret', 'roland', 'anne', 'rider', 'citizen', 'horse-white', 'horse-black'],
  async build(s) {
    s.stageLook({ exposure: 1.06, env: 0.24, sky: ['#a99cf0', '#4b3560', 0.75], sun: [[-9, 16, 12], 2.4, '#ffe0b0', 22], background: '#0d0a2a' })
    const sky = heavens('#0a0820', '#3a1c58', '#b06ad8'), board = squares(5)
    board.build(1); s.scene.add(sky.group, board.group)
    const crown = await s.place('astral-crown', [0, 10, -9]); crown.scale.setScalar(3)
    const above = halo('#ffd27a', 16); above.position.set(0, 10.6, -9.5); s.scene.add(above)

    const speed = (FAR - NEAR) / (MEET - GO)
    // [who, on what, how far behind the first of the line, how far to the side]
    const white = [['roland', 'horse-white', 0, 0.9], ['anne', 'horse-white', 1.1, -1.9], ['citizen', '', 3.4, 2.7], ['citizen', '', 3.9, -0.5], ['citizen', '', 4.4, -3.4]] as const
    const black = [['rider', 'horse-black', 0, -0.9], ['rider', 'horse-black', 1.2, 2.1], ['rider', 'horse-black', 1.5, -3.6], ['rider', '', 3.6, 0.7], ['rider', '', 4.2, 3.5]] as const
    const line = async (who: readonly (readonly [string, string, number, number])[], side: -1 | 1) => {
      for (const [name, horse, back, z] of who) {
        const wait = side * (FAR - 1.5 + back * 0.55), from = side * (FAR + back), to = side * (NEAR + back), steps = [{ t: 0, at: [wait, 0, z] as [number, number, number], face: -side * 90 }, { t: GO, at: [from, 0, z] as [number, number, number], do: horse ? 'gallop' : name === 'citizen' ? 'walk' : 'run', cut: true }, { t: MEET, at: [to, 0, z] as [number, number, number], do: horse ? 'gallop' : 'idle', face: -side * 90 }]
        if (horse) await s.rider(name, horse, steps); else await s.actor(name, steps)
      }
    }
    await line(white, -1)
    const light = s.actors.length
    await line(black, 1)
    const lines = s.actors.length
    await s.actor('edward', [{ t: 0, at: [-13.6, 0, -0.5], face: 90 }, { t: GO, at: [-24, 0, 0], face: 90, cut: true }]); await s.actor('eleanor', [{ t: 0, at: [-14.1, 0, 1.0], face: 84, do: 'talk' }, { t: GO, at: [-24.5, 0, 1.4], face: 90, cut: true }])
    await s.actor('richard', [{ t: 0, at: [13.6, 0, 0.5], face: -90 }, { t: GO, at: [24, 0, 0], face: -90, cut: true }]); await s.actor('margaret', [{ t: 0, at: [14.1, 0, -1.0], face: -84, do: 'talk' }, { t: GO, at: [24.5, 0, -1.4], face: -90, cut: true }])

    // White burns gold; Black burns crimson, and violet lightning walks with it.
    const trail = (who: typeof white | typeof black, side: -1 | 1) => (i: number, t: number, out: THREE.Vector3) => {
      const [, , back, z] = who[i % who.length], twin = i >= who.length ? 0.3 : -0.3
      if (t < GO) { out.set(side * (FAR - 0.4 + (i % 3) * 0.4), 0, (i - who.length + 0.5) * 1.15); return true }
      out.set(side * (FAR - (t - GO) * speed + back + 0.7), 0.1, z + twin); return t < MEET + 0.4
    }
    const gold = new Fire(460, '#fff0b0', '#ff9a2a', trail(white, -1), white.length * 2), red = new Fire(460, '#ff9a6a', '#d81f3c', trail(black, 1), black.length * 2)
    const strikes = [[2.9, 17, -4], [3.7, 16.5, 4.6], [4.5, 18, -1.5], [5.9, 14, -7], [7.5, 9, -6.5], [8.1, 12, 5], [9.1, 5, -6], [9.8, 2.4, -4.2]].map(([t, x, z], i) => ({ t, bolt: bolt([x, 0, z], 15, '#a25cff', i + 1), x, z }))
    const beams = [[0.8, -17, -4], [1.7, -17.4, 4.4], [6.5, -10, -6.5], [8.6, -6.4, -6], [9.5, -2.8, -4.4]].map(([t, x, z]) => { const g = halo('#ffcf6a', 7), up = shaft(1.5, 0.7, 24, '#ffc45a'); g.position.set(x, 0.4, z); up.object.position.set(x, -0.5, z); s.scene.add(g, up.object); return { t, x, z, g, up } })
    s.scene.add(gold.object, red.object, ...strikes.map((k) => k.bolt.object))
    const spark = new Sparks(160, '#ffe9b8', 0.05), burst = halo('#fff2d0', 1), left = s.lamp('#ffb24a', 0, [-15, 1.6, 2], 13), right = s.lamp('#b05cff', 0, [15, 2.4, 2], 15), mid = s.lamp('#fff0cc', 0, [0, 2, 2], 18)
    burst.position.set(0, 1.5, 0); s.scene.add(spark.object, burst)
    const beat = (t: number, at: number) => (t < at ? 0 : Math.exp(-(t - at) * 5.5) * (0.65 + 0.35 * Math.cos((t - at) * 46)))
    s.on((t) => {
      sky.time.value = t; crown.rotation.y = t * 0.3; above.material.opacity = 0.4 + 0.12 * Math.sin(t * 3)
      gold.burn(t, smooth(t, 0.2, 1)); red.burn(t, smooth(t, 2.4, 3))
      const x = t < GO ? 14.6 : Math.max(NEAR, FAR - (t - GO) * speed)
      let flash = 0
      for (const k of strikes) { const p = beat(t, k.t); k.bolt.show(p); flash = Math.max(flash, p) }
      for (const k of beams) { const p = beat(t, k.t) * 0.9; k.g.material.opacity = p; k.up.power.value = p * 1.3; k.up.time.value = t * 9; k.g.visible = k.up.object.visible = p > 0.02 }
      left.position.x = -x; right.position.x = x; left.intensity = 26 + 7 * Math.sin(t * 17) * Math.sin(t * 7); right.intensity = 18 + 90 * flash
      s.sky.intensity = 0.75 + 0.7 * flash
      // Only those in the picture are drawn.
      s.actors.forEach((a, i) => { a.group.visible = i >= lines ? (t < 2.6 ? i < lines + 2 : t < GO && i >= lines + 2) : i < light ? t < 2.6 || (t >= GO && t < 7.2) || t >= 8.9 : (t >= 2.6 && t < GO) || t >= 7.2 })
      // Where the two lines are about to meet, the air itself begins to burn.
      const near = smooth(t, 8.8, MEET), white = smooth(t, 10.15, 10.95)
      mid.intensity = 60 * near * near
      for (let i = 0; i < 160; i++) { const a = i * 2.39996, r = (0.3 + ((i * 0.618) % 1) * 3.4) * (1 - 0.75 * near); spark.set(i, Math.cos(a) * r, 0.3 + ((i * 0.37 + t * 0.6) % 1) * 3.2, Math.sin(a) * r * 0.7, near) }
      spark.flush()
      burst.scale.setScalar(0.5 + 5 * near * near + 70 * white * white); burst.material.opacity = Math.min(1, near * 0.8 + white)
    })
    s.shots = [
      { t: 0, pos: [-9.6, 0.7, 2.9], pos2: [-10.4, 0.9, 2.5], look: [-14.4, 1.75, -0.2], fov: 50 },
      { t: 2.6, pos: [9.6, 0.7, 2.9], pos2: [10.4, 0.9, 2.5], look: [14.4, 1.85, -0.2], fov: 50 },
      { t: GO, pos: [-12.6, 0.85, 5.2], pos2: [-6.4, 0.8, 4.6], look: [-16.4, 1.5, 0], look2: [-10.6, 1.4, 0], fov: 46 },
      { t: 7.2, pos: [8.2, 0.85, 4.9], pos2: [3.6, 0.8, 4.3], look: [11.6, 1.6, 0], look2: [7, 1.5, 0], fov: 46 },
      { t: 8.9, pos: [0, 1.5, 10.5], pos2: [0, 1.2, 6.2], look: [0, 2, 0], look2: [0, 1.5, 0], fov: 54, fov2: 46 },
    ]
  },
}
