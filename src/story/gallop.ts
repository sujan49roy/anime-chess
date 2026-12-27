import * as THREE from 'three'

/** The horses' files can only walk. This is their gallop, made here for the same bones. */
const LONG = 0.56, FRAMES = 28, RAD = Math.PI / 180, STANCE = 0.34
export const GALLOP = 6.2 // units a second

const swing = (u: number) => (u < STANCE ? -Math.cos((Math.PI * u) / STANCE) : Math.cos((Math.PI * (u - STANCE)) / (1 - STANCE)))
const fold = (u: number) => (u < STANCE ? 0 : Math.sin((Math.PI * (u - STANCE)) / (1 - STANCE)) ** 1.2)

export function gallop() {
  const times: number[] = [], turns = new Map<string, number[]>(), up: number[] = [], q = new THREE.Quaternion(), e = new THREE.Euler()
  const bend = (bone: string, x: number, z = 0) => {
    q.setFromEuler(e.set(x * RAD, 0, z * RAD))
    if (!turns.has(bone)) turns.set(bone, [])
    turns.get(bone)!.push(q.x, q.y, q.z, q.w)
  }
  for (let i = 0; i <= FRAMES; i++) {
    const w = i / FRAMES, a = w * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
    times.push(w * LONG)
    up.push(0, 1.15 + 0.05 * Math.sin(a + 2.4), -0.37)
    bend('hips', 7 * s); bend('spine', -3 * s); bend('chest', -3 * s)
    bend('neck', 12 - 7 * Math.sin(a - 0.4)); bend('neck2', 6 - 4 * Math.sin(a - 0.7)); bend('head', -4 + 5 * s)
    for (const [side, k, hind, front] of [['L', 1, 0, 0.42], ['R', -1, 0.13, 0.57]] as const) {
      const h = (w + hind) % 1, f = (w + front) % 1
      bend(`hindUpper${side}`, 4 + 31 * swing(h)); bend(`hindMid${side}`, 34 * fold(h)); bend(`hindLower${side}`, -22 * fold(h)); bend(`hindHoof${side}`, 38 * fold(h))
      bend(`frontUpper${side}`, -6 + 34 * swing(f), 2 * k); bend(`frontMid${side}`, -16 * fold(f)); bend(`frontLower${side}`, 84 * fold(f)); bend(`frontHoof${side}`, 44 * fold(f))
      bend(`flap${side}`, 8 + 8 * c, k * (6 + 5 * s)); bend(`rump${side}`, 10 + 8 * s, k * (6 + 5 * c))
    }
    bend('tail0', 26 + 8 * s); bend('tail1', 22 + 9 * Math.sin(a - 0.8), 5 * c); bend('tail2', 14 + 10 * Math.sin(a - 1.5), 6 * c); bend('tail3', 4 + 12 * Math.sin(a - 2.2), 6 * c)
    bend('mane0', 14 + 8 * c); bend('mane1', 8 + 10 * Math.sin(a - 0.8)); bend('mane2', 14 + 8 * c); bend('mane3', 8 + 10 * Math.sin(a - 0.8)); bend('tassel', 10 * s)
  }
  return new THREE.AnimationClip('gallop', LONG, [
    new THREE.VectorKeyframeTrack('hips.position', times, up),
    ...[...turns].map(([bone, v]) => new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, v)),
  ])
}
