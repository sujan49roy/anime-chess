import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { model, packed } from '../files'
import { fetchAhead } from '../keep'
import { pictures, shedAll, texturesOf } from '../scene/bitmaps'
import { isSmall } from '../scene/stage'

/**
 * The story's own models, from `public/story`. They are packed with meshopt, so they need their own loader.
 * Each file is fetched once and kept until `release` drops it.
 */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.register((parser) => {
  parser.textureLoader = pictures()
  return { name: 'pictures' }
})
const kept = new Map<string, Promise<GLTF>>()
/** The characters come back in scene after scene, so they stay for as long as the story is open. */
const people = new Set<string>()
const address = (name: string) => model(`story/${name}.glb`)

/** Brings files into the browser's own store, so that later scenes find them there. */
export const store = (names: string[]) => fetchAhead(names.map(address))
/** What came out of a file. Scenes borrow it, and only `release` may free it. */
const lent = new WeakSet<object>()
export const isLent = (thing: object) => lent.has(thing)

async function read(name: string): Promise<GLTF> {
  const url = address(name)
  if (!packed) return loader.loadAsync(url)
  // The browser reads the packed text itself, which is many times faster than going through it letter by letter.
  const { glb } = await (await fetch(url)).json()
  return loader.parseAsync(await (await fetch(`data:application/octet-stream;base64,${glb}`).catch(() => new Response(Uint8Array.from(atob(glb), (c) => c.charCodeAt(0))))).arrayBuffer(), '')
}

export function load(name: string): Promise<GLTF> {
  let file = kept.get(name)
  if (!file) {
    file = read(name).catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => read(name)))
    file.catch(() => kept.delete(name)) // so that the next try asks again
    void file.then(({ scene }) => { shedAll(scene); for (const t of texturesOf(scene)) lent.add(t); scene.traverse((o) => { if (o instanceof THREE.Mesh) { lent.add(o.geometry); for (const m of [o.material].flat()) lent.add(m) } }) }, () => {})
    if (!isSmall()) void file.then(({ scene }) => { let body = false; scene.traverse((o) => { body ||= o instanceof THREE.SkinnedMesh }); if (body) people.add(name) }, () => {})
    kept.set(name, file)
  }
  return file
}

/** Frees every place that is not in `keep`, and the characters too if this is the `end` of the story. */
export function release(keep: Set<string>, end = false) {
  for (const [name, file] of kept) {
    if (keep.has(name) || (!end && people.has(name))) continue
    kept.delete(name)
    void file.then(({ scene }) => {
      for (const t of texturesOf(scene)) t.dispose()
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) m.dispose() } })
    }, () => {})
  }
}
