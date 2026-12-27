import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PieceSymbol } from '../game/rules'

/** Both sides share the geometry and textures; only the glaze differs. */
export interface Part { geometry: THREE.BufferGeometry; w: THREE.Material; b: THREE.Material }
export interface PieceModel { parts: Part[]; height: number }
export type Models = Record<PieceSymbol, PieceModel>

/** Finished models, looked for in public/models. Anything missing uses the stand-in below. */
const FILES: Partial<Record<PieceSymbol, string>> = { k: 'king.glb', q: 'queen.glb', b: 'bishop.glb', n: 'knight.glb', r: 'rook.glb', p: 'pawn.glb' }
const BOARD: string | null = 'board.glb'

// Colours and roughness below are the approved chess set's own, as saved in its files.
export const GOLD = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.86, 0.62, 0.26), roughness: 0.26, metalness: 1 })

/** White porcelain, and the same porcelain glazed black for the other side. */
const glaze = (map: THREE.Texture | null = null, normalMap: THREE.Texture | null = null) => ({
  w: new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 0.6 }),
  b: new THREE.MeshPhysicalMaterial({ map, normalMap, color: new THREE.Color(0.04, 0.04, 0.058), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.6 }),
})

const lathe = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 40)
const FOOT: [number, number][] = [[0, 0], [0.34, 0], [0.35, 0.05], [0.33, 0.1], [0.34, 0.14], [0.3, 0.2], [0.26, 0.24], [0.25, 0.3]]
const ring = (r: number, y: number, t = 0.014) => new THREE.TorusGeometry(r, t, 8, 40).rotateX(Math.PI / 2).translate(0, y, 0)

function join(parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone()
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
    return n
  }))!
}

function standIns(): Models {
  const make = (height: number, body: THREE.BufferGeometry[], trim: THREE.BufferGeometry[] = []): PieceModel => ({
    height, parts: [
      { geometry: join(body), ...glaze() },
      { geometry: join([ring(0.35, 0.03), ring(0.255, 0.3), ...trim]), w: GOLD, b: GOLD },
    ],
  })
  const horse = new THREE.Shape()
  horse.moveTo(-0.2, 0.28).bezierCurveTo(-0.3, 0.6, -0.3, 0.95, -0.1, 1.2).lineTo(-0.06, 1.34).lineTo(0.03, 1.22)
    .bezierCurveTo(0.14, 1.18, 0.26, 1.02, 0.36, 0.9).lineTo(0.33, 0.79).lineTo(0.24, 0.78).bezierCurveTo(0.14, 0.86, 0.06, 0.82, 0.06, 0.76)
    .bezierCurveTo(0.08, 0.6, 0.2, 0.5, 0.2, 0.28).closePath()
  const horseBody = new THREE.ExtrudeGeometry(horse, { depth: 0.16, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 4, curveSegments: 10 })
    .translate(0, 0, -0.08).rotateY(-Math.PI / 2)
  const merlons = Array.from({ length: 6 }, (_, i) => new THREE.BoxGeometry(0.13, 0.13, 0.1).translate(0, 1.13, 0.2).rotateY((i * Math.PI) / 3))
  const points = Array.from({ length: 8 }, (_, i) => new THREE.ConeGeometry(0.045, 0.16, 8).translate(0, 1.62, 0.17).rotateY((i * Math.PI) / 4))
  return {
    p: make(0.98, [lathe([...FOOT, [0.16, 0.42], [0.12, 0.58], [0.19, 0.62], [0.19, 0.65], [0.1, 0.68]]), new THREE.SphereGeometry(0.17, 28, 18).translate(0, 0.81, 0)], [ring(0.19, 0.635)]),
    r: make(1.2, [lathe([...FOOT, [0.2, 0.45], [0.19, 0.85], [0.26, 0.93], [0.26, 1.08], [0.17, 1.08], [0.17, 1], [0, 1]]), ...merlons], [ring(0.262, 0.96)]),
    n: make(1.36, [lathe([...FOOT, [0.2, 0.31], [0, 0.31]]), horseBody]),
    b: make(1.46, [lathe([...FOOT, [0.16, 0.5], [0.12, 0.88], [0.2, 0.93], [0.19, 0.96], [0.1, 1], [0.17, 1.12], [0.16, 1.24], [0.06, 1.38], [0, 1.4]]), new THREE.SphereGeometry(0.05, 16, 12).translate(0, 1.42, 0)], [ring(0.2, 0.945)]),
    q: make(1.74, [lathe([...FOOT, [0.18, 0.5], [0.12, 1.1], [0.21, 1.17], [0.2, 1.21], [0.12, 1.25], [0.2, 1.54], [0.18, 1.56], [0, 1.5]]), new THREE.SphereGeometry(0.075, 18, 14).translate(0, 1.64, 0)], [ring(0.21, 1.19), ...points]),
    k: make(1.92, [lathe([...FOOT, [0.19, 0.5], [0.13, 1.18], [0.22, 1.26], [0.21, 1.3], [0.13, 1.34], [0.22, 1.6], [0.17, 1.67], [0, 1.7]])],
      [ring(0.22, 1.28), ring(0.21, 1.61), new THREE.BoxGeometry(0.055, 0.24, 0.055).translate(0, 1.8, 0), new THREE.BoxGeometry(0.17, 0.055, 0.055).translate(0, 1.82, 0)]),
  }
}

/** Takes the geometry and textures from a loaded model and applies this game's glazes and gold. */
function readModel(root: THREE.Object3D): PieceModel {
  root.updateMatrixWorld(true)
  const parts: Part[] = []
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const source = o.material as THREE.MeshStandardMaterial
    const geometry = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld)
    if (source.name === 'gold') parts.push({ geometry, w: GOLD, b: GOLD })
    else if (source.name === 'porcelain') parts.push({ geometry, ...glaze(source.map, source.normalMap) })
    else {
      const amber = source.clone()
      amber.color.set(new THREE.Color(1, 0.8, 0.45))
      parts.push({ geometry, w: source, b: amber })
    }
  })
  return { parts, height: new THREE.Box3().setFromObject(root).max.y }
}

/** Decodes textures through <img>, which also works on hosts whose security policy blocks fetching blob: links. */
function gltf() {
  const loader = new GLTFLoader()
  loader.register((parser) => {
    parser.textureLoader = new THREE.TextureLoader(parser.options.manager)
    return { name: 'img-textures' }
  })
  return loader
}

/** Some hosts will not serve .glb files. A build with VITE_MODELS=json reads them as base64 JSON instead (npm run build:preview). */
async function loadScene(file: string) {
  const url = `${import.meta.env.BASE_URL}models/${file}`
  if (import.meta.env.VITE_MODELS !== 'json') return (await gltf().loadAsync(url)).scene
  const text = atob((await (await fetch(url.replace('.glb', '.json'))).json()).glb)
  return (await gltf().parseAsync(Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer, '')).scene
}

export async function loadModels(): Promise<Models> {
  const models = standIns()
  await Promise.all(Object.entries(FILES).map(async ([type, file]) => {
    try { models[type as PieceSymbol] = readModel(await loadScene(file)) }
    catch (e) { console.warn(`Could not load ${file}; using the stand-in.`, e) }
  }))
  return models
}

export async function loadBoard(): Promise<THREE.Object3D | null> {
  if (!BOARD) return null
  try {
    const scene = await loadScene(BOARD)
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.receiveShadow = true
      if ((o.material as THREE.Material).name === 'gold') o.material = GOLD
    })
    return scene
  } catch (e) { console.warn('Could not load the board; using the stand-in.', e); return null }
}

