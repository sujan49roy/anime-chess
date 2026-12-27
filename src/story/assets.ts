import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

/**
 * The story's own models, from `public/story`. They are packed with meshopt, so they need their own loader.
 * Each file is fetched once and kept until `release` drops it.
 */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.register((parser) => {
  // Decodes pictures through <img>, which also works on hosts that block fetching blob: links.
  parser.textureLoader = new THREE.TextureLoader(parser.options.manager)
  return { name: 'img-textures' }
})
const kept = new Map<string, Promise<GLTF>>()

async function read(name: string): Promise<GLTF> {
  const url = `${import.meta.env.BASE_URL}story/${name}.glb`
  if (import.meta.env.VITE_MODELS !== 'json') return loader.loadAsync(url)
  const text = atob((await (await fetch(url.replace('.glb', '.json'))).json()).glb)
  return loader.parseAsync(Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer, '')
}

export function load(name: string): Promise<GLTF> {
  let file = kept.get(name)
  if (!file) {
    file = read(name).catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => read(name)))
    file.catch(() => kept.delete(name)) // so that the next try asks again
    kept.set(name, file)
  }
  return file
}

/** Frees every model that is not in `keep`. */
export function release(keep: Set<string>) {
  for (const [name, file] of kept) {
    if (keep.has(name)) continue
    kept.delete(name)
    void file.then(({ scene }) => scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose() }
    }), () => {})
  }
}
