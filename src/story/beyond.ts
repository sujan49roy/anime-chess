import * as THREE from 'three'
import made from './beyond.json'

/**
 * The land beyond the places of the story. Their files end in the open; here meadows and snowfields go on
 * from their edges into rolling hills, so that nobody who looks around sees the end of the world. The heights
 * and colours were measured from the files once, and are only read here.
 */
const RINGS = 22, ROUND = 64
/** What the land of each place is made of, so that it changes with it: in light, and from winter to spring. */
const SOIL: Record<string, string> = { 'palace-garden': 'grass', 'cathedral-square': 'grass', 'border-river': 'ground', 'northern-road': 'snow', 'blackthorn-before': 'ground', 'blackthorn-after': 'ground', 'winter-memorial': 'snow' }
const shapes = new Map<string, THREE.BufferGeometry>()

function shape(name: string) {
  let g = shapes.get(name)
  if (g) return g
  const { at: mid, land } = (made as Record<string, { at: number[]; land: string }>)[name], raw = Uint8Array.from(atob(land), (c) => c.charCodeAt(0)), n = RINGS * ROUND
  const at = new Float32Array(n * 3), tint = new Float32Array(n * 3), index: number[] = [], c = new THREE.Color()
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < ROUND; i++) {
    const k = j * ROUND + i, turn = (i / ROUND) * Math.PI * 2, r = 6 + 144 * (j / (RINGS - 1)) ** 1.35
    at.set([mid[0] + Math.sin(turn) * r, ((raw[k * 2] << 8) + raw[k * 2 + 1] - 1000) / 10, mid[1] + Math.cos(turn) * r], k * 3)
    c.setRGB(raw[n * 2 + k * 3] / 255, raw[n * 2 + k * 3 + 1] / 255, raw[n * 2 + k * 3 + 2] / 255, THREE.SRGBColorSpace).toArray(tint, k * 3)
  }
  // A height of nothing at all marks the place's own ground: no hills there.
  const there = (...all: number[]) => all.every((k) => raw[k * 2] || raw[k * 2 + 1])
  for (let j = 0; j < RINGS - 1; j++) for (let i = 0; i < ROUND; i++) {
    const k = j * ROUND + i, next = j * ROUND + ((i + 1) % ROUND)
    if (there(k, k + ROUND, next)) index.push(k, k + ROUND, next)
    if (there(next, k + ROUND, next + ROUND)) index.push(next, k + ROUND, next + ROUND)
  }
  g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('color', new THREE.BufferAttribute(tint, 3)); g.setIndex(index); g.computeVertexNormals()
  shapes.set(name, g)
  return g
}

/** The hills around a place, or nothing for a room. */
export function beyond(name: string, place: THREE.Object3D) {
  const soil = SOIL[name]
  if (!soil) return
  let material: THREE.Material | undefined
  place.traverse((o) => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === soil) material ??= o.material as THREE.Material })
  if (!material) return
  const hills = new THREE.Mesh(shape(name), material)
  hills.name = 'beyond'; hills.receiveShadow = true
  return hills
}
