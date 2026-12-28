import * as THREE from 'three'
import { breathe } from '../pace'

/** Whether pictures can be unpacked beside the page. Older versions of Safari turn them wrongly. */
const old = typeof navigator !== 'undefined' && /^((?!chrome|android).)*safari/i.test(navigator.userAgent) && Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 99) < 17
const able = typeof createImageBitmap === 'function' && !old

/** Fetches a picture and unpacks it on another thread, so that giving it to the graphics card never stops the page. */
async function bitmap(url: string, turned: boolean) {
  if (!able) throw new Error('not here')
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url}: the server answered ${answer.status}`)
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: turned ? 'flipY' : 'none' })
}

/** For the pictures inside models. Hosts whose security policy blocks fetching blob: links get them through <img> instead. */
export const pictures = {
  isImageBitmapLoader: true,
  load(url: string, done: (image: ImageBitmap | HTMLImageElement) => void, _: unknown, failed?: (e: unknown) => void) {
    void bitmap(url, false).then(done, () => new THREE.ImageLoader().load(url, done, undefined, failed))
  },
} as unknown as THREE.TextureLoader

/** One picture as a texture. A bitmap cannot be turned over on its way to the graphics card, so it is stored that way already. */
export async function texture(url: string) {
  let image: ImageBitmap
  try { image = await bitmap(url, true) } catch { return new THREE.TextureLoader().loadAsync(url) }
  const t = new THREE.Texture(image)
  t.flipY = false; t.needsUpdate = true
  return t
}

/** Gives pictures to the graphics card before they are needed, a few in every frame. */
export async function settle(gl: THREE.WebGLRenderer, all: Iterable<THREE.Texture>) { for (const t of new Set(all)) { await breathe(); gl.initTexture(t) } }
