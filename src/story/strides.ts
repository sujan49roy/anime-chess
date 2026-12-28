import * as THREE from 'three'
import made from './strides.json'

/**
 * The kings' and queens' files can only walk. Their run and their seat on a horse are made here: hips, legs and
 * hem move as a knight's do, and arms and head keep to their own walk, so that a sceptre stays in the hand.
 */
interface Stride { long: number; speed?: number; tracks: Record<string, number[]> }
const strides = made as Record<string, Stride>
/** How high the hips of those they were measured from stand. */
const HIPS: Record<string, number> = { king: 1.03, queen: 0.99 }

export const striding = (kind: 'king' | 'queen') => strides[`${kind}-run`].speed!

export function stride(kind: 'king' | 'queen', what: 'run' | 'ride', own: THREE.AnimationClip, body: THREE.Object3D) {
  const { long, tracks } = strides[`${kind}-${what}`], up = body.getObjectByName('hips')!.position.y - HIPS[kind], out: THREE.KeyframeTrack[] = []
  for (const [name, turns] of Object.entries(tracks)) {
    if (!body.getObjectByName(name.split('.')[0])) continue
    const place = name.endsWith('position'), size = place ? 3 : 4, n = turns.length / size, times = Array.from({ length: n }, (_, i) => (n > 1 ? (i / (n - 1)) * long : 0))
    if (place) out.push(new THREE.VectorKeyframeTrack(name, times, turns.map((v, i) => (i % 3 === 1 ? v + up : v))))
    else out.push(new THREE.QuaternionKeyframeTrack(name, times, turns))
  }
  const pace = what === 'run' ? long / own.duration : 0
  for (const track of own.tracks) {
    if (tracks[track.name]) continue
    const kept = track.clone()
    if (pace) kept.times = kept.times.map((t) => t * pace)
    else { kept.times = new Float32Array([0]); kept.values = kept.values.slice(0, kept.getValueSize()) }
    out.push(kept)
  }
  return new THREE.AnimationClip(what, long, out)
}
