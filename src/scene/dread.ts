import * as THREE from 'three'
import type { Role } from './living'

/**
 * What goes through a king who is checkmated, in his face and in his whole body: the shock of seeing it, fear, trembling,
 * and despair, in which he sinks to his knees over his sword. Then he takes heart once more. He does not die of it.
 */

/** When each feeling takes hold of him, in seconds since he began to wake, and when he gets up again. */
export const DREAD = { shock: 1.3, fear: 2.15, tremble: 4, despair: 5.5, rises: 8 }

/** The parts of his face, each from 0 to 1. */
export interface Face { /** An open mouth. */ cry: number; /** Brows drawn up in the middle. */ brow: number; /** Eyes torn open. */ wide: number; /** Eyes pressed shut. */ shut: number; /** The blood gone from his cheeks. */ pale: number }
/** What his limbs do beyond what his motions say. */
export interface Dread { /** How far into the motion of going down on his knees he is, in seconds. */ sink: number; /** Turns of single bones, each about its parent's axes. */ bones: Record<string, [number, number, number]>; /** How much of his true face shows. */ show: number; face: Face }

const { smoothstep, lerp } = THREE.MathUtils
/** Comes from `a` to `b`, stays, and goes again from `c` to `d`. */
const spell = (t: number, a: number, b: number, c: number, d: number) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d))
const bend = (to: number, by: number) => Math.atan2(Math.sin(to - by), Math.cos(to - by))

/** He is `t` seconds into it. `still` leaves out what is quick, for those who want less motion. */
export function dread(t: number, still = false): Dread & { shock: number; fear: number; tremble: number; despair: number } {
  const { shock: s, fear: f, tremble: q, despair: d, rises: r } = DREAD
  const shock = spell(t, s, s + (still ? 0.5 : 0.14), f, f + 0.55), fear = spell(t, f - 0.1, f + 0.45, q, q + 0.6), tremble = spell(t, q - 0.1, q + 0.5, d + 0.1, d + 0.8), despair = spell(t, d, d + 0.9, r, r + 1)
  // The shiver begins in his hands, takes all of him, and leaves a sob now and then.
  const cold = still ? 0.25 : 1, quick = still ? 9 : 47
  const shiver = (0.35 * shock + 0.6 * fear + 1.25 * tremble + 0.3 * despair) * cold, a = Math.sin(t * quick) * shiver, b = Math.sin(t * quick * 1.31 + 1) * shiver, c = Math.sin(t * quick * 0.77 + 2) * shiver
  const sob = despair * Math.max(0, Math.sin((t - d) * 5.4)) ** 2, breath = Math.sin(t * (still ? 3 : 8.5)) * (0.6 * fear + 0.5 * tremble)
  // He looks for someone who might still help: to one side, to the other, and back at what is coming.
  const look = fear * (0.75 * spell(t, f + 0.35, f + 0.6, f + 0.95, f + 1.2) - 0.8 * spell(t, f + 1.05, f + 1.3, f + 1.6, f + 1.95)), up = spell(t, d + 1.05, d + 1.6, r + 0.1, r + 0.7)
  const bones: Dread['bones'] = {
    spine: [-0.16 * shock + 0.1 * fear + 0.16 * tremble + 0.012 * a, 0.18 * look, 0.01 * b],
    chest: [-0.2 * shock + 0.06 * fear + 0.14 * tremble + 0.035 * breath + 0.05 * sob - 0.1 * up, 0.2 * look, 0.012 * c],
    neck: [-0.02 * shock - 0.05 * fear + 0.02 * tremble - 0.14 * despair - 0.2 * up, 0.35 * look, 0],
    head: [0.06 * shock - 0.02 * fear + 0.05 * tremble - 0.16 * despair - 0.34 * up + 0.05 * sob + 0.012 * b, 0.55 * look + 0.03 * a + 0.06 * tremble * Math.sin(t * 6), 0.09 * shock - 0.1 * fear + 0.05 * tremble + 0.14 * up + 0.014 * c],
    shoulderL: [0, 0, 0.14 * (shock + fear) + 0.24 * tremble + 0.06 * sob], shoulderR: [0, 0, -0.1 * (shock + fear) - 0.24 * tremble - 0.06 * sob],
    // The free hand flies up, wards it off, and then clutches at his heart.
    upperArmL: [-0.75 * shock - 1.05 * fear - 0.35 * tremble + 0.42 * despair, 0.25 * shock - 0.1 * fear, 0.6 * shock + 0.3 * fear - 0.08 * tremble],
    foreArmL: [-0.75 * shock - 0.6 * fear - 0.75 * tremble + 0.03 * a, 0.35 * shock - 0.2 * fear, 0.15 * shock],
    handL: [-0.55 * shock - 0.75 * fear + 0.05 * b, 0.3 * shock, 0.06 * c],
    upperArmR: [0.02 * b + 0.42 * despair, 0, -0.1 * shock], foreArmR: [0.022 * a, 0, 0.02 * c], handR: [0.03 * c, 0, 0.03 * a],
  }
  const wince = Math.max(spell(t, q + 0.35, q + 0.5, q + 0.95, q + 1.1), spell(t, d + 0.05, d + 0.4, d + 1.2, d + 1.7)), chatter = still ? 0 : Math.abs(Math.sin(t * 29))
  return {
    shock, fear, tremble, despair, bones, sink: 0.2 * fear + 0.42 * tremble + lerp(0, 2.1, despair) * (1 - 0.2 * tremble),
    show: spell(t, s - 0.28, s + 0.02, r + 0.5, r + 1.1),
    face: {
      cry: Math.min(1, shock + fear * (0.42 + 0.14 * breath) + tremble * (0.16 + 0.2 * chatter) + despair * (0.16 + 0.5 * sob + 0.15 * up)),
      brow: Math.min(1, shock + fear + tremble + despair), wide: Math.max(0, shock + 0.85 * fear + 0.5 * tremble + 0.2 * up - wince), shut: Math.min(1, wince), pale: Math.min(1, 0.5 * shock + 0.8 * fear + tremble + 0.8 * despair),
    },
  }
}

/** Where the body is while he feels it, added to wherever it would be. With a `turn` he moves slowly and looks that way instead. `home` is the way he faces, and `threat` where it comes from. */
export function shrink(t: number, body: THREE.Group, at: THREE.Vector3, home: number, threat: THREE.Vector3, turn?: number) {
  const still = turn !== undefined, now = dread(t, still), { shock, fear, tremble, despair } = now, any = Math.min(1, shock + fear + tremble + despair), away = at.clone().sub(threat).setY(0).normalize()
  // Struck by the sight of it he jumps back, and gives a little more ground with every breath.
  const back = 0.11 * shock + 0.15 * fear + 0.17 * tremble + 0.13 * despair, hop = still ? 0 : 0.1 * Math.exp(-(((t - DREAD.shock - 0.14) / 0.09) ** 2)), cold = still ? 0 : Math.sin(t * 51) * (0.004 * fear + 0.009 * tremble)
  body.position.x += away.x * back + cold; body.position.z += away.z * back; body.position.y += hop
  // He turns only part of the way towards it, so that those who watch can see his face.
  body.rotation.y += turn ?? THREE.MathUtils.clamp(bend(Math.atan2(-away.x, -away.z), home), -0.6, 0.6) * any
  body.rotation.x -= 0.07 * shock
  return now
}

/** The whole of it, slowly, as a part to play before he turns back into his piece. The view does not come to him here, so he turns towards the `viewer`. */
export function alone(at: THREE.Vector3, home: number, threat: THREE.Vector3, viewer: THREE.Vector3): Role {
  const turn = bend(Math.atan2(viewer.x - at.x, viewer.z - at.z), home)
  return (t, body) => {
    body.position.copy(at); body.rotation.set(0, home, 0, 'YXZ')
    return { blows: [], guard: 0, loose: 0, dread: shrink(t, body, at, home, threat, turn * spell(t, DREAD.shock, DREAD.fear + 0.4, DREAD.rises, DREAD.rises + 1.2)) }
  }
}
