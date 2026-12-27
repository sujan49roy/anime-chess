import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const FLOOR = -0.7
const BAYS = 48
const WALL = 18.5
const STOREY = 3.1
const TAU = Math.PI * 2
/** Seats and wall fill 45 degrees either side of the X axis. Both ends stay open to the sky. */
const HALF = Math.PI / 4
const OPEN = Math.cos(HALF)
/** The ground is a rounded rectangle: long under the seats, short at the open ends. */
const edge = (a: number) => {
  const c = Math.abs(Math.cos(a)) / 21.4, s = Math.abs(Math.sin(a)) / 14.6
  return Math.pow(c ** 4 + s ** 4, -0.25)
}

/** Storeys standing in each bay: tall at the sides, broken down at both ends so the nebula shows. */
function storeys(i: number) {
  const a = ((i + 0.5) / BAYS) * TAU // 0 is +X
  const side = Math.abs(Math.cos(a)) // 1 at the sides, 0 at the ends
  const ragged = [0, 0.06, -0.05, 0.03][(i * 7) % 4]
  const h = side + ragged
  return side < OPEN ? -1 : h > 0.93 ? 3 : h > 0.84 ? 2 : h > 0.77 ? 1 : 0
}

function archBay(width: number) {
  const s = new THREE.Shape()
  s.moveTo(-width / 2, 0).lineTo(width / 2, 0).lineTo(width / 2, STOREY).lineTo(-width / 2, STOREY).closePath()
  const w = width * 0.29, spring = STOREY * 0.5
  const hole = new THREE.Path()
  hole.moveTo(-w, 0.28).lineTo(w, 0.28).lineTo(w, spring).absarc(0, spring, w, 0, Math.PI, false).lineTo(-w, 0.28)
  s.holes.push(hole)
  return new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.65)
}

function instances(geometry: THREE.BufferGeometry, material: THREE.Material, spots: THREE.Matrix4[], cast = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length)
  spots.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.castShadow = cast
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  mesh.computeBoundingSphere()
  return mesh
}

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 2048
  const g = c.getContext('2d')!
  g.translate(1024, 1024)
  const rings = 21
  for (let r = rings; r > 0; r--) {
    const n = 8 + r * 5, R = (r / rings) * 1024
    for (let i = 0; i < n; i++) {
      const v = Math.sin(i * 91.7 + r * 47.3) * 0.5 + 0.5
      g.fillStyle = r % 4 === 0 ? `hsl(${338 + v * 10} ${26 + v * 8}% ${50 + v * 7}%)` : `hsl(${20 + v * 10} ${34 + v * 12}% ${62 + v * 11}%)`
      g.beginPath(); g.arc(0, 0, R, (i / n) * TAU, ((i + 1) / n) * TAU); g.lineTo(0, 0); g.fill()
      g.strokeStyle = 'rgba(92,46,66,.55)'; g.lineWidth = 3; g.stroke()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** The arena floor, textured from above and reaching the edge of the rock. */
function ground() {
  const g = new THREE.CircleGeometry(1, 128).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv
  for (let i = 1; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), r = edge(a)
    p.setXYZ(i, Math.cos(a) * r, 0, Math.sin(a) * r)
  }
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 48, 0.5 + p.getZ(i) / 48)
  return g
}

function build() {
  const group = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: '#f0dcc3', roughness: 0.82, envMapIntensity: 0.8 })
  const shade = new THREE.MeshStandardMaterial({ color: '#d3a08e', roughness: 0.9, envMapIntensity: 0.8 })
  const gold = new THREE.MeshStandardMaterial({ color: '#e0a63a', roughness: 0.3, metalness: 1 })

  const floor = new THREE.Mesh(ground(), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.75, envMapIntensity: 0.7 }))
  floor.position.y = FLOOR
  floor.receiveShadow = true
  group.add(floor)

  // Seating: stepped rings, spun from one profile.
  const steps: THREE.Vector2[] = [new THREE.Vector2(10.8, FLOOR - 0.5), new THREE.Vector2(10.8, FLOOR + 0.9), new THREE.Vector2(11.3, FLOOR + 0.9)]
  let y = FLOOR + 0.5
  for (let i = 0; i < 8; i++) {
    const r = 11.3 + i * 0.8
    steps.push(new THREE.Vector2(r, y), new THREE.Vector2(r + 0.8, y))
    y += 0.42
  }
  steps.push(new THREE.Vector2(19.4, y - 0.42), new THREE.Vector2(19.4, FLOOR - 1))
  steps.reverse()
  // Lathe angle 0 points to +Z, so each bank is centred on a quarter turn.
  const seats = mergeGeometries([Math.PI / 2, -Math.PI / 2].flatMap((mid) => {
    const bank = new THREE.LatheGeometry(steps, 40, mid - HALF, HALF * 2)
    const profile = new THREE.ShapeGeometry(new THREE.Shape(steps))
    const ends = [-1, 1].map((side) => {
      const cap = profile.clone().rotateY(mid + side * HALF - Math.PI / 2)
      return cap
    })
    return [bank, ...ends]
  })).toNonIndexed()
  seats.computeVertexNormals()
  const bowl = new THREE.Mesh(seats, Object.assign(stone.clone(), { side: THREE.DoubleSide }))
  bowl.castShadow = bowl.receiveShadow = true
  group.add(bowl)

  // Stairways down through the seating.
  const flight = mergeGeometries(Array.from({ length: 8 }, (_, i) =>
    new THREE.BoxGeometry(1, 0.7, 0.8).translate(0, FLOOR + 0.27 + i * 0.42, -(11.6 + i * 0.8))))
  group.add(instances(flight, shade, [-0.5, 0, 0.5].flatMap((a) => [a + Math.PI / 2, a - Math.PI / 2]).map((a) => new THREE.Matrix4().makeRotationY(a))))

  // Outer wall: arched bays with half-columns and a cornice, stacked up to three high.
  const width = (TAU * WALL) / BAYS, base = y - 0.42
  const arches: THREE.Matrix4[] = [], columns: THREE.Matrix4[] = [], ledges: THREE.Matrix4[] = [], caps: THREE.Matrix4[] = []
  const at = (i: number, r: number, h: number) => {
    const a = (i / BAYS) * TAU
    return new THREE.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * r, h, Math.sin(a) * r)
  }
  for (let i = 0; i < BAYS; i++) {
    const n = storeys(i), beside = storeys((i + 1) % BAYS)
    if (n < 0 && beside < 0) continue
    // One storey also stands below seat level, facing outwards.
    for (let k = n < 0 ? 0 : -1; k < n; k++) {
      const h = base + k * STOREY
      arches.push(at(i + 0.5, WALL, h))
      ledges.push(at(i + 0.5, WALL, h + STOREY))
    }
    for (let k = -1; k < Math.max(n, beside); k++) columns.push(at(i + 1, WALL, base + k * STOREY))
    if (n === 3) caps.push(at(i + 0.5, WALL, base + 3 * STOREY))
  }
  group.add(instances(archBay(width * 1.03), stone, arches))
  const column = mergeGeometries([-0.75, 0.75].flatMap((z) => [
    new THREE.CylinderGeometry(0.17, 0.2, STOREY - 0.5, 10).translate(0, STOREY / 2, z),
    new THREE.BoxGeometry(0.5, 0.25, 0.42).translate(0, 0.12, z),
    new THREE.BoxGeometry(0.5, 0.25, 0.42).translate(0, STOREY - 0.13, z),
  ]))
  group.add(instances(column, stone, columns))
  group.add(instances(new THREE.BoxGeometry(width * 1.1, 0.22, 1.85), shade, ledges))
  group.add(instances(new THREE.BoxGeometry(width * 1.12, 0.09, 1.95).translate(0, 0.16, 0), gold, caps))

  // Long banners hang inside the tall sides.
  const cloth = new THREE.Shape().moveTo(-0.62, 0).lineTo(0.62, 0).lineTo(0.62, -4.1).lineTo(0, -4.9).lineTo(-0.62, -4.1).closePath()
  const banner = new THREE.ShapeGeometry(cloth)
  for (const [color, turn] of [['#c8415c', 0], ['#4a3488', 1]] as const) {
    const spots: THREE.Matrix4[] = []
    for (let i = turn * 2; i < BAYS; i += 4) if (storeys(i) === 3 && storeys((i + 47) % BAYS) === 3) spots.push(at(i, WALL - 1.05, base + STOREY * 2.95).multiply(new THREE.Matrix4().makeRotationY(0)))
    group.add(instances(banner, new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.6 }), spots, false))
  }

  // The floating rock the arena stands on.
  const rock = new THREE.CylinderGeometry(1, 1, 1, 56, 14, true).toNonIndexed()
  const p = rock.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), depth = 0.5 - p.getY(i) // 0 at the rim, 1 at the tip
    const rough = Math.min(1, depth * 6)
    const bump = 1 + (Math.sin(a * 5 + depth * 9) * 0.1 + Math.sin(a * 11 - depth * 17) * 0.07 + Math.sin(a * 3 + 2) * 0.09) * rough
    const r = edge(a) * Math.pow(1 - depth, 0.62) * bump
    p.setXYZ(i, Math.cos(a) * r, -depth * 21 + Math.sin(a * 7 + depth * 23) * 0.6 * rough, Math.sin(a) * r)
  }
  rock.computeVertexNormals()
  const island = new THREE.Mesh(rock, new THREE.MeshStandardMaterial({ color: '#a9788f', roughness: 0.95, flatShading: true, envMapIntensity: 1 }))
  island.position.y = FLOOR - 0.01
  group.add(island)

  // Loose rocks drifting around it.
  const spots = Array.from({ length: 26 }, (_, i) => {
    const a = i * 2.4, r = 24 + (i % 5) * 3.2, s = 0.5 + (i % 4) * 0.55
    return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, -9 - ((i * 5) % 13), Math.sin(a) * r),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(i, i * 2, i * 3)), new THREE.Vector3(s, s * 1.4, s))
  })
  group.add(instances(new THREE.DodecahedronGeometry(1), island.material, spots, false))

  // Plinth under the board.
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.7, 7.1, 0.35, 8, 1).rotateY(Math.PI / 8), stone)
  plinth.position.y = FLOOR + 0.17
  plinth.castShadow = plinth.receiveShadow = true
  group.add(plinth)
  group.updateMatrixWorld(true)
  return group
}

export function Arena() {
  const group = useMemo(build, [])
  return <primitive object={group} />
}
