import * as THREE from 'three'
import { alone, DREAD, shrink } from './dread'
import type { Beats, Role } from './living'

/** The parts that kings play outside of any move: fear when one is in check, and the last fight of both at checkmate. */

const { smoothstep } = THREE.MathUtils
const bend = (to: number, by: number) => Math.atan2(Math.sin(to - by), Math.cos(to - by))

/** A king in check comes alive, sees who threatens him, and shrinks back behind his weapon. `stay` is how long, unless he is called. */
export function cower(at: THREE.Vector3, home: number, threat: THREE.Vector3, stay = 3): { beats: Beats; part: Role } {
  const change = 0.7, open = 1.35, go = 1.5, fold = go + stay
  const beats: Beats = { change, open, go, hit: 1e4, land: fold - 0.1, fold, set: fold + 0.8, end: fold + 1.2, steps: [] }
  const away = at.clone().sub(threat).setY(0).normalize(), faces = Math.atan2(-away.x, -away.z)
  return {
    beats,
    part: (t, body) => {
      const fear = smoothstep(t, open - 0.3, open + 0.3) * (1 - smoothstep(t, beats.fold - 0.25, beats.fold + 0.15)), start = Math.exp(-(((t - open - 0.1) / 0.16) ** 2))
      const shiver = Math.sin(t * 44) * 0.014 + Math.sin(t * 61 + 1) * 0.009
      body.position.set(at.x + away.x * (0.1 * fear + 0.1 * start) + shiver * fear, 0.1 * start, at.z + away.z * (0.1 * fear + 0.1 * start))
      // He looks over his shoulder now and then, for someone to stand by him.
      const look = 0.45 * Math.sin((t - open) * 1.9) * smoothstep(t, open + 0.7, open + 1.3)
      body.rotation.set(-0.12 * fear - 0.06 * start, home + (bend(faces, home) + look) * fear + shiver * 1.6 * fear, 0, 'YXZ')
      return { blows: [], guard: 0.7 * fear, loose: 0 }
    },
  }
}

/** The two kings rise over the board and fight it out: three clashes, power against power, and one last blow. */
export const LAST = { clashes: [3.6, 4.25, 4.9], hit: 6.4, felled: 8.5, end: 10.3, high: 2.7 }
export function lastFight(at: THREE.Vector3, home: number, side: 1 | -1, wins: boolean): { beats: Beats; part: Role; lost?: [number, number] } {
  const change = 0.95, open = 1.85, leap = 2.4, meet = LAST.clashes[0] - 0.1, down = 7.3, fold = 9.0
  const beats: Beats = { change, open, go: leap, hit: wins ? LAST.hit : 1e4, land: wins ? 8.7 : 1e4, fold: wins ? fold : 1e4, set: wins ? fold + 0.85 : 1e4 + 1, end: wins ? LAST.end : 1e4 + 2, steps: [], clashes: LAST.clashes }
  const spot = new THREE.Vector3(side * 0.58, LAST.high, 0), faces = -side * Math.PI / 2
  return {
    beats, lost: wins ? undefined : [7.1, 9.6],
    part: (t, body) => {
      const up = smoothstep(t, leap, meet), back = wins ? smoothstep(t, down, 8.7) : 0
      body.position.lerpVectors(at, spot, up).lerp(at, back)
      body.position.y += Math.sin(up * Math.PI) * 1.1 + Math.sin(back * Math.PI) * 0.5 + Math.sin(t * 2.3 + side) * 0.05 * up * (1 - back)
      const push = LAST.clashes.reduce((sum, c) => sum + 0.26 * smoothstep(t, c + 0.02, c + 0.12) * (1 - smoothstep(t, c + 0.2, c + 0.55)), 0), lock = smoothstep(t, LAST.clashes[2] + 0.55, LAST.hit - 0.3) * (1 - smoothstep(t, LAST.hit, LAST.hit + 0.2))
      let lean = -0.7 * push + 0.2 * lock, spin = 0
      body.position.x += side * push + (Math.sin(t * 57) * 0.018 - side * 0.05) * lock
      if (!wins) {
        const k = smoothstep(t, LAST.hit, LAST.hit + 1.5), flung = 1 - (1 - k) ** 3
        body.position.x += side * 1.7 * flung; body.position.y += 0.55 * Math.sin(k * Math.PI * 0.8) + 0.7 * smoothstep(t, 7.4, 9.6)
        lean -= 1.15 * flung; spin = -0.5 * flung
      }
      const turned = smoothstep(t, open - 0.2, leap + 0.3) * (1 - smoothstep(t, 8.2, 9.1) * (wins ? 1 : 0))
      body.rotation.set(lean, home + bend(faces, home) * turned + spin, 0, 'YXZ')
      const struck = wins ? 0 : smoothstep(t, LAST.hit, LAST.hit + 0.3)
      return { blows: wins ? [...LAST.clashes, LAST.hit] : [...LAST.clashes, 1e4], guard: smoothstep(t, open, open + 0.5) * (1 - smoothstep(t, 7.4, 8.4)) * (1 - 0.7 * struck), loose: Math.max(0.35 * Math.sin(up * Math.PI), 0.5 * struck) }
    },
  }
}

/** The last fight begins this many seconds after the king who lost began to wake: he is afraid first. */
export const AFRAID = DREAD.rises - 0.8
/** Checkmate as the one who lost lives through it: his fear, and then the fight he cannot win. */
export function lastStand(at: THREE.Vector3, home: number, side: 1 | -1, threat: THREE.Vector3): { beats: Beats; part: Role; lost: [number, number] } {
  const fight = lastFight(at, home, side, false), rest = { blows: [], guard: 0, loose: 0 }
  return {
    beats: { ...fight.beats, change: 0.7, open: 1.35, go: 1.5, clashes: LAST.clashes.map((c) => c + AFRAID) }, lost: [fight.lost![0] + AFRAID, fight.lost![1] + AFRAID],
    part: (t, body) => {
      const now = t - AFRAID
      body.position.copy(at); body.rotation.set(0, home, 0, 'YXZ')
      const does = now > 0 ? fight.part(now, body) : rest
      if (now > 2.2) return { ...does, blows: does.blows.map((b) => b + AFRAID) }
      return { ...does, blows: does.blows.map((b) => b + AFRAID), dread: shrink(t, body, at, home, threat) }
    },
  }
}
/** With reduced effects he is only afraid, slowly, and turns back into his piece. */
export function quietFear(at: THREE.Vector3, home: number, threat: THREE.Vector3, viewer: THREE.Vector3): { beats: Beats; part: Role } {
  const fold = DREAD.rises + 1.2
  return { beats: { change: 0.7, open: 1.35, go: 1.5, hit: 1e4, land: fold - 0.1, fold, set: fold + 0.8, end: fold + 1.2, steps: [] }, part: alone(at, home, threat, viewer) }
}
