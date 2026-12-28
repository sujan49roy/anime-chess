import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { pictures } from '../scene/bitmaps'
import { isSmall } from '../scene/stage'

/**
 * The story's own models, from `public/story`. They are packed with meshopt, so they need their own loader.
 * Each file is fetched once and kept until `release` drops it.
 */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.register((parser) => {
  parser.textureLoader = pictures
  return { name: 'pictures' }
})
const kept = new Map<string, Promise<GLTF>>()
/** The characters come back in scene after scene, so they stay for as long as the story is open. */
const people = new Set<string>()
const address = (name: string) => `${import.meta.env.BASE_URL}story/${name}.${import.meta.env.VITE_MODELS === 'json' ? 'json' : 'glb'}`

const later: string[] = [], stored = new Set<string>()
let fetching = false
/** Brings files into the browser's own store, one after another and behind everything else, so that later scenes find them there. */
export function store(names: string[]) {
  for (const n of names) if (!stored.has(n)) { stored.add(n); later.push(n) }
  if (fetching) return
  fetching = true
  void (async () => {
    for (let n; (n = later.shift()); ) if (!kept.has(n)) await fetch(address(n), { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {})
    fetching = false
  })()
}

async function read(name: string): Promise<GLTF> {
  const url = address(name)
  if (import.meta.env.VITE_MODELS !== 'json') return loader.loadAsync(url)
  // The browser reads the packed text itself, which is many times faster than going through it letter by letter.
  const { glb } = await (await fetch(url)).json()
  return loader.parseAsync(await (await fetch(`data:application/octet-stream;base64,${glb}`).catch(() => new Response(Uint8Array.from(atob(glb), (c) => c.charCodeAt(0))))).arrayBuffer(), '')
}

export function load(name: string): Promise<GLTF> {
  let file = kept.get(name)
  if (!file) {
    file = read(name).catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => read(name)))
    file.catch(() => kept.delete(name)) // so that the next try asks again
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
    void file.then(({ scene }) => scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose() }
    }), () => {})
  }
}
