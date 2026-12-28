import * as THREE from 'three'

/**
 * How arms move. In the files they trail behind the body on every step, and hang far out from it when someone
 * stands. Here each motion is corrected once, when it is loaded: a walking arm swings as far forward as back,
 * a running one is held in front, and a resting one hangs by the side. Nothing of this costs time in a scene.
 */
const RAD = Math.PI / 180
interface Swing { /** The middle of the swing, in degrees; ahead is positive. */ middle: number; /** The most it may swing to both sides of it. */ most: number }
const SWING: Record<string, Swing> = { walk: { middle: 3, most: 24 }, run: { middle: 2, most: 40 } }
/** How far an arm stands out from the body at rest: the sine of the angle. */
const OUT = 0.34, REST = /^(idle|talk|walk|run)$/

const bone = new THREE.Quaternion(), above = new THREE.Quaternion(), back = new THREE.Quaternion(), turn = new THREE.Quaternion(), way = new THREE.Vector3(), want = new THREE.Vector3(), down = new THREE.Vector3()

/** The turn that a bone's parent has in the body while nobody moves it. */
function frame(body: THREE.Object3D, of: THREE.Object3D, out: THREE.Quaternion) {
  out.identity()
  for (let o = of.parent; o && o !== body; o = o.parent) out.premultiply(o.quaternion)
  return out
}
/** A motion with its arms put right. Those who carry something in a bent arm keep it as it is. */
export function armed(clip: THREE.AnimationClip, body: THREE.Object3D) {
  if (!REST.test(clip.name)) return clip
  let mine = clip
  for (const side of ['L', 'R']) {
    const upper = body.getObjectByName(`upperArm${side}`), fore = body.getObjectByName(`foreArm${side}`), i = clip.tracks.findIndex((t) => t.name === `upperArm${side}.quaternion`)
    if (!upper || !fore || i < 0) continue
    const s = side === 'L' ? 1 : -1, was = clip.tracks[i], n = was.times.length, ways: THREE.Vector3[] = []
    frame(body, upper, above); back.copy(above).invert(); down.copy(fore.position).normalize()
    for (let k = 0; k < n; k++) ways.push(way.copy(down).applyQuaternion(bone.fromArray(was.values, k * 4)).applyQuaternion(above).clone())
    const angle = ways.map((w) => Math.atan2(w.z, -w.y) / RAD), low = Math.min(...angle), high = Math.max(...angle), middle = (low + high) / 2, half = Math.max(1, (high - low) / 2), swing = SWING[clip.name]
    // An arm that is raised is doing something.
    if (high > 80 || low < -100) continue
    const shift = swing && middle < -4 ? swing.middle - middle : 0, less = swing && shift ? Math.min(1, swing.most / half) : 1
    const values = Float32Array.from(was.values)
    for (let k = 0; k < n; k++) {
      const a = (middle + shift + (angle[k] - middle) * less) * RAD, side = ways[k].x * s, x = side <= OUT * 0.8 ? side : OUT * 0.8 + (side - OUT * 0.8) * 0.3, flat = Math.sqrt(1 - x * x)
      want.set(x * s, -Math.cos(a) * flat, Math.sin(a) * flat)
      turn.setFromUnitVectors(ways[k], want)
      bone.fromArray(was.values, k * 4).premultiply(above).premultiply(turn).premultiply(back).toArray(values, k * 4)
    }
    if (mine === clip) { mine = clip.clone() }
    mine.tracks[i] = new THREE.QuaternionKeyframeTrack(was.name, Array.from(was.times), Array.from(values))
  }
  return mine
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), one = new THREE.Vector3(), two = new THREE.Vector3(), world = new THREE.Quaternion()
function point(of: THREE.Object3D, from: THREE.Vector3, along: THREE.Vector3) {
  turn.setFromUnitVectors(from.normalize(), along.normalize()); of.parent!.getWorldQuaternion(world)
  of.quaternion.premultiply(world).premultiply(turn).premultiply(world.invert()); of.updateWorldMatrix(false, true)
}
/** Brings the end of a leg to a place in the world. The knee keeps to the side on which it is. */
export function limb(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, at: THREE.Vector3) {
  A.setFromMatrixPosition(upper.matrixWorld); B.setFromMatrixPosition(lower.matrixWorld); C.setFromMatrixPosition(end.matrixWorld)
  const a = A.distanceTo(B), b = B.distanceTo(C), d = THREE.MathUtils.clamp(A.distanceTo(at), Math.abs(a - b) + 0.01, a + b - 0.002)
  D.subVectors(at, A).normalize()
  P.subVectors(B, A); P.addScaledVector(D, -P.dot(D))
  if (P.lengthSq() < 1e-6) return
  P.normalize()
  const x = (a * a - b * b + d * d) / (2 * d)
  one.copy(D).multiplyScalar(x).addScaledVector(P, Math.sqrt(Math.max(0, a * a - x * x)))
  point(upper, two.subVectors(B, A), P.copy(one))
  B.setFromMatrixPosition(lower.matrixWorld); C.setFromMatrixPosition(end.matrixWorld)
  point(lower, two.subVectors(C, B), one.copy(A).addScaledVector(D, d).sub(B))
}
