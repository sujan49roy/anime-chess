import * as THREE from 'three'
import type { Actor } from './actor'

/** What the characters do with their hands and what they hold, on top of the motions in their files. */

const V = () => new THREE.Vector3(), S = V(), E = V(), H = V(), T = V(), D = V(), P = V(), to = V(), Q = new THREE.Quaternion(), W = new THREE.Quaternion(), ONE = new THREE.Quaternion()

/** Turns a bone so that what pointed along `from` points along `along`, both in the world. */
function swing(bone: THREE.Object3D, from: THREE.Vector3, along: THREE.Vector3, k: number) {
  Q.setFromUnitVectors(from.normalize(), along.normalize())
  if (k < 1) Q.slerpQuaternions(ONE, Q.clone(), k)
  bone.parent!.getWorldQuaternion(W)
  bone.quaternion.premultiply(W).premultiply(Q).premultiply(W.invert())
  bone.updateWorldMatrix(false, true)
}
/** Brings one hand to a place in the world, as far as the arm goes. `k` runs from 0, the motion as it is, to 1. */
export function reach(actor: Actor, side: 'L' | 'R', at: THREE.Vector3, k = 1) {
  if (k <= 0) return
  const upper = actor.bone(`upperArm${side}`)!, fore = actor.bone(`foreArm${side}`)!, hand = actor.bone(`hand${side}`)!
  const sleeve = actor.bone(`sleeve${side}`), hang = new THREE.Quaternion()
  hand.updateWorldMatrix(true, false)
  sleeve?.getWorldQuaternion(hang)
  upper.getWorldPosition(S); fore.getWorldPosition(E); hand.getWorldPosition(H)
  const a = S.distanceTo(E), b = E.distanceTo(H), d = THREE.MathUtils.clamp(S.distanceTo(at), Math.abs(a - b) + 0.01, a + b - 0.004)
  D.subVectors(at, S).normalize(); T.copy(S).addScaledVector(D, d)
  // The elbow hangs down and a little out.
  P.set(side === 'L' ? 0.7 : -0.7, -1, -0.35).applyQuaternion(actor.group.quaternion); P.addScaledVector(D, -P.dot(D)).normalize()
  const x = (a * a - b * b + d * d) / (2 * d), elbow = S.clone().addScaledVector(D, x).addScaledVector(P, Math.sqrt(Math.max(0, a * a - x * x)))
  swing(upper, E.clone().sub(S), to.subVectors(elbow, S).clone(), k)
  fore.getWorldPosition(E); hand.getWorldPosition(H)
  swing(fore, H.clone().sub(E), to.subVectors(k < 1 ? T.clone().lerp(H, 1 - k) : T, E).clone(), 1)
  if (sleeve) sleeve.quaternion.copy(sleeve.parent!.getWorldQuaternion(W).invert().multiply(hang)) // cloth hangs as it did
}

/**
 * Turns the head towards a place, no further than a neck can. `k` runs from 0, the motion as it is, to 1.
 * Half of the turn is done by the neck.
 */
export function gaze(actor: Actor, at: THREE.Vector3, k = 1) {
  if (k <= 0) return
  const head = actor.bone('head')!, neck = actor.bone('neck')!, yaw = actor.group.rotation.y
  head.updateWorldMatrix(true, false); head.getWorldPosition(H)
  D.subVectors(at, H)
  const side = THREE.MathUtils.euclideanModulo(Math.atan2(D.x, D.z) - yaw + Math.PI, Math.PI * 2) - Math.PI, behind = 1 - THREE.MathUtils.smoothstep(Math.abs(side), 1.7, 2.5)
  const round = THREE.MathUtils.clamp(side, -1, 1) * k * behind, up = THREE.MathUtils.clamp(Math.atan2(D.y - 0.08, Math.hypot(D.x, D.z)), -0.5, 0.6) * k * behind * 0.8
  P.set(Math.cos(yaw + round), 0, -Math.sin(yaw + round))
  for (const bone of [neck, head]) {
    bone.parent!.getWorldQuaternion(W)
    Q.setFromAxisAngle(P, -up / 2).multiply(TURN.setFromAxisAngle(UP, round / 2))
    bone.quaternion.premultiply(W).premultiply(Q).premultiply(W.invert())
    bone.updateWorldMatrix(false, true)
  }
}
const UP = new THREE.Vector3(0, 1, 0), TURN = new THREE.Quaternion()
/** Raises one hand and waves it. */
export function wave(actor: Actor, side: 'L' | 'R', t: number, k: number) {
  if (k <= 0) return
  const s = side === 'L' ? 1 : -1, size = actor.group.scale.x, high = actor.tall * size
  to.set(s * (0.3 + 0.07 * Math.sin(t * 9)) * high * 0.8, high * 1.02, 0.16 * high).applyQuaternion(actor.group.quaternion).add(actor.group.position)
  reach(actor, side, to.clone(), k)
}

/** Takes the loose pieces that `pick` names out of a shape. Pieces are found by which triangles hold together. */
function split(source: THREE.BufferGeometry, space: THREE.Matrix4, pick: (box: THREE.Box3) => boolean) {
  const at = source.getAttribute('position'), index = source.getIndex()!, n = at.count, root = new Int32Array(n), same = new Map<string, number>(), v = V()
  const find = (i: number) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  for (let i = 0; i < n; i++) {
    root[i] = i
    const key = `${at.getX(i)},${at.getY(i)},${at.getZ(i)}`, twin = same.get(key)
    if (twin === undefined) same.set(key, i); else root[i] = find(twin)
  }
  for (let i = 0; i < index.count; i += 3) { root[find(index.getX(i))] = find(index.getX(i + 1)); root[find(index.getX(i))] = find(index.getX(i + 2)) }
  const boxes = new Map<number, THREE.Box3>()
  for (let i = 0; i < n; i++) { const r = find(i); let b = boxes.get(r); if (!b) boxes.set(r, (b = new THREE.Box3())); b.expandByPoint(v.fromBufferAttribute(at, i).applyMatrix4(space)) }
  const taken = new Set([...boxes].filter(([, b]) => pick(b)).map(([r]) => r)), out: [number[], number[]] = [[], []], box = new THREE.Box3()
  for (const r of taken) box.union(boxes.get(r)!)
  for (let i = 0; i < index.count; i += 3) out[taken.has(find(index.getX(i))) ? 1 : 0].push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  const [rest, part] = out.map((list) => { const g = new THREE.BufferGeometry(); for (const k in source.attributes) g.setAttribute(k, source.attributes[k]); g.setIndex(list); return g })
  return { rest, part, box }
}

/** Lifts the crown off a king's head as a thing of its own. Call it before the scene moves. */
export function crownOf(king: Actor, locks = '#b3adb6') {
  king.group.updateMatrixWorld(true)
  let mesh!: THREE.SkinnedMesh
  king.body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) mesh = o })
  const head = king.bone('head')!, rest = head.matrixWorld.clone(), space = rest.clone().multiply(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(head as THREE.Bone)]).multiply(mesh.bindMatrix)
  const cut = split(mesh.geometry, space, (b) => b.min.y > 1.755), low = new THREE.Vector3((cut.box.min.x + cut.box.max.x) / 2, cut.box.min.y, (cut.box.min.z + cut.box.max.z) / 2)
  mesh.geometry = cut.rest
  const crown = new THREE.Group(), shape = new THREE.Mesh(cut.part, mesh.material)
  shape.matrixAutoUpdate = false; shape.matrix.makeTranslation(-low.x, -low.y, -low.z).multiply(space); shape.castShadow = shape.receiveShadow = true; shape.frustumCulled = false
  crown.add(shape)
  // The hair that the crown covered: locks that fall from the top of the head on all sides.
  const hair = new THREE.Group(), grey = new THREE.MeshStandardMaterial({ color: locks, roughness: 0.62 }), wide = (cut.box.max.x - cut.box.min.x) / 2
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, bend = 0.25 * Math.sin(i * 2.4), way = (r: number, y: number, turn: number) => new THREE.Vector3(Math.sin(a + turn) * r * wide, y, Math.cos(a + turn) * r * wide)
    const lock = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([way(0.05, 0.135, 0), way(0.5, 0.118, bend * 0.5), way(0.88, 0.06, bend), ...(Math.cos(a) > 0.25 ? [way(0.98, 0.045, bend)] : [way(1.02, -0.03, bend * 1.2), way(1.0, -0.085, bend)])]), 12, 0.028, 7), grey)
    lock.castShadow = lock.receiveShadow = true; hair.add(lock)
  }
  const seat = rest.invert().multiply(new THREE.Matrix4().makeTranslation(low.x, low.y, low.z)), m = new THREE.Matrix4(), one = V()
  return { object: crown, hair, /** Puts it where it sits on his head. */ worn() { head.updateWorldMatrix(true, false); m.multiplyMatrices(head.matrixWorld, seat).decompose(crown.position, crown.quaternion, one); hair.position.copy(crown.position); hair.quaternion.copy(crown.quaternion) } }
}

/** Gives the two leaves of the cage door their own hinges. `open` turns them out, from 0 to 1. */
export function doorsOf(cage: THREE.Object3D) {
  const doors = cage.getObjectByName('doors')!, leaves: [THREE.Group, number][] = []
  doors.updateMatrix()
  for (const side of [-1, 1]) {
    const leaf = new THREE.Group(), hinge = new THREE.Vector3(side * 0.31, 0, 0.87)
    leaf.position.copy(hinge); cage.add(leaf); leaves.push([leaf, side])
    doors.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const m = new THREE.Mesh(split(o.geometry, doors.matrix, (b) => (b.min.x + b.max.x) / 2 * side > (side > 0 ? 0 : -1e-6)).part, o.material)
      m.matrixAutoUpdate = false; m.matrix.makeTranslation(-hinge.x, 0, -hinge.z).multiply(doors.matrix); m.castShadow = o.castShadow; leaf.add(m)
    })
  }
  doors.visible = false
  return (open: number) => { for (const [leaf, side] of leaves) leaf.rotation.y = side * open * 1.9 }
}

/** Hides what a character carries. */
export function unarmed(actor: Actor) { for (const n of ['weapon', 'shield']) actor.bone(n)?.scale.setScalar(1e-4) }

/** A plait of hair that hangs down from the origin, tied with a ribbon. `done` plaits it from the top. */
export function plait(hair: string, ribbon: string, long = 0.3) {
  const group = new THREE.Group(), brown = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.7 }), silk = new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.45, side: THREE.DoubleSide }), knot = new THREE.SphereGeometry(1, 14, 10), lumps: THREE.Mesh[] = [], n = 9
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const m = new THREE.Mesh(knot, brown), k = 1 - 0.35 * (i / n)
    m.position.set(side * 0.017 * k, -((i + (side > 0 ? 0.5 : 0)) / n) * long, 0); m.scale.set(0.029 * k, 0.034 * k, 0.026 * k); m.rotation.z = side * 0.7; m.castShadow = true
    group.add(m); lumps.push(m)
  }
  const bow = new THREE.Group()
  bow.position.set(0, -long * 1.02, -0.012)
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 18), silk); loop.scale.set(1.25, 0.8, 1.6); loop.position.set(side * 0.036, 0.004, 0); loop.rotation.z = side * 0.25
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.1), silk); tail.position.set(side * 0.02, -0.055, 0); tail.rotation.z = side * 0.3
    bow.add(loop, tail)
  }
  bow.add(new THREE.Mesh(knot, silk)); bow.children.at(-1)!.scale.setScalar(0.016)
  group.add(bow)
  return { group, done(k: number) { lumps.forEach((m, i) => { m.visible = i / lumps.length < k * 1.02 }); bow.visible = k > 0.98 } }
}
