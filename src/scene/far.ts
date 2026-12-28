import * as THREE from 'three'

/**
 * A lighter version of a shape, for when it is far off: corners that fall in the same small cell become one, and
 * faces that vanish are left out. Every corner keeps its paint, and shares its numbers with the original.
 */
const known = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
export function lighter(g: THREE.BufferGeometry, cells = 26): THREE.BufferGeometry {
  const old = known.get(g)
  if (old) return old
  const p = g.attributes.position, box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute), size = box.getSize(new THREE.Vector3()), cell = Math.max(size.x, size.y, size.z) / cells
  const first = new Map<number, number>(), to = new Uint32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const key = Math.floor((p.getX(i) - box.min.x) / cell) + 1024 * (Math.floor((p.getY(i) - box.min.y) / cell) + 1024 * Math.floor((p.getZ(i) - box.min.z) / cell))
    if (!first.has(key)) first.set(key, i)
    to[i] = first.get(key)!
  }
  const list = g.index?.array, n = list ? list.length : p.count, index: number[] = []
  for (let i = 0; i < n; i += 3) {
    const corner = (k: number) => (list ? list[i + k] : i + k), a = corner(0), b = corner(1), c = corner(2)
    if (to[a] !== to[b] && to[b] !== to[c] && to[a] !== to[c]) index.push(a, b, c)
  }
  const light = new THREE.BufferGeometry()
  for (const [k, v] of Object.entries(g.attributes)) light.setAttribute(k, v)
  const at = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) at.set([p.getX(to[i]), p.getY(to[i]), p.getZ(to[i])], i * 3)
  light.setAttribute('position', new THREE.BufferAttribute(at, 3))
  light.morphAttributes = g.morphAttributes; light.morphTargetsRelative = g.morphTargetsRelative
  light.setIndex(index); light.boundingBox = g.boundingBox; light.boundingSphere = g.boundingSphere
  known.set(g, light)
  return light
}
/** Shows a mesh in its light or its full shape. */
export function setFar(mesh: THREE.Mesh, far: boolean, cells?: number) {
  const full = (mesh.userData.full ??= mesh.geometry) as THREE.BufferGeometry, want = far ? lighter(full, cells) : full
  if (mesh.geometry !== want) mesh.geometry = want
}
