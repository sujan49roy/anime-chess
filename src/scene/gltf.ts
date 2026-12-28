import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { model, packed } from '../files'
import { pictures, shedAll } from './bitmaps'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

/** Settles once the board and its pieces are here: whatever only adorns the sky is asked for after them. */
let boardIsHere = () => {}
export const afterBoard = new Promise<void>((done) => { boardIsHere = done })
export const boardHere = () => boardIsHere()

function gltf(half: boolean) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register((parser) => {
    parser.textureLoader = pictures(half)
    return { name: 'pictures' }
  })
  return loader
}

/** Reads a binary file from the public folder. */
export async function loadBytes(path: string): Promise<ArrayBuffer> {
  const answer = await fetch(model(path))
  if (!answer.ok) throw new Error(`${path}: the server answered ${answer.status}`)
  if (!packed) return answer.arrayBuffer()
  const text = atob((await answer.json()).glb)
  return Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer
}

/** Loads a model from the public folder, such as `models/king.glb`. */
export async function loadFile(path: string) {
  // Those who live far out in the sky never fill a phone's screen.
  const loader = gltf(path.startsWith('characters/')), file = packed ? await loader.parseAsync(await loadBytes(path), '') : await loader.loadAsync(model(path))
  shedAll(file.scene)
  return file
}
