import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { pictures } from './bitmaps'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

/** Settles once the board and its pieces are here: whatever only adorns the sky is asked for after them. */
let boardIsHere = () => {}
export const afterBoard = new Promise<void>((done) => { boardIsHere = done })
export const boardHere = () => boardIsHere()

function gltf() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register((parser) => {
    parser.textureLoader = pictures
    return { name: 'pictures' }
  })
  return loader
}

/**
 * Reads a binary file from the public folder. Some hosts will not serve .glb or .bin files: a build
 * with VITE_MODELS=json reads them as base64 JSON instead (npm run build:preview).
 */
export async function loadBytes(path: string): Promise<ArrayBuffer> {
  const packed = import.meta.env.VITE_MODELS === 'json', url = `${import.meta.env.BASE_URL}${packed ? path.replace(/\.(glb|bin)$/, '.json') : path}`
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${path}: the server answered ${answer.status}`)
  if (!packed) return answer.arrayBuffer()
  const text = atob((await answer.json()).glb)
  return Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer
}

/** Loads a model from the public folder, such as `models/king.glb`. */
export async function loadFile(path: string) {
  if (import.meta.env.VITE_MODELS !== 'json') return gltf().loadAsync(`${import.meta.env.BASE_URL}${path}`)
  return gltf().parseAsync(await loadBytes(path), '')
}
