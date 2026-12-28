import * as THREE from 'three'
import { breathe } from '../pace'
import { isSmall } from './stage'

/** Whether pictures can be unpacked beside the page. Older versions of Safari turn them wrongly, and on an iPhone every browser is one. */
const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent
const safari = Number(/(?:iPhone|CPU) OS (\d+)_/.exec(agent)?.[1] ?? (/^((?!chrome|android).)*safari/i.test(agent) ? /Version\/(\d+)/.exec(agent)?.[1] : undefined) ?? 99)
const able = typeof createImageBitmap === 'function' && safari >= 17

/** A phone unpacks two pictures at a time: a dozen large ones at once would fill its memory. */
const queue: (() => void)[] = []
let busy = 0
async function inTurn<T>(work: () => Promise<T>) {
  if (isSmall() && busy >= 2) await new Promise<void>((go) => queue.push(go)); else busy++
  try { return await work() } finally { const next = queue.shift(); if (next) next(); else busy-- }
}

const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const
/** Fetches a picture and unpacks it on another thread, so that giving it to the graphics card never stops the page. */
async function bitmap(url: string, turned: boolean, half = false) {
  if (!able) throw new Error('not here')
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url}: the server answered ${answer.status}`)
  const packed = await answer.blob()
  return inTurn(async () => {
    const whole = await createImageBitmap(packed, { ...RAW, imageOrientation: turned ? 'flipY' : 'none' }), w = whole.width >> 1, h = whole.height >> 1
    if (!half || w < 256) return whole
    const small = await createImageBitmap(whole, { ...RAW, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }).catch(() => null)
    if (!small) return whole
    whole.close()
    return small
  })
}
/** The same for browsers that cannot do it there. */
function halved(image: HTMLImageElement) {
  const c = document.createElement('canvas'); c.width = image.width >> 1; c.height = image.height >> 1
  if (c.width < 256) return image
  c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height)
  return c
}

/**
 * For the pictures inside models. Hosts whose security policy blocks fetching blob: links get them through <img> instead.
 * `half` is for figures that a phone only ever shows small: there their pictures are kept at half their size, a quarter of the memory.
 */
export const pictures = (half = false) => ({
  isImageBitmapLoader: true,
  load(url: string, done: (image: ImageBitmap | HTMLImageElement | HTMLCanvasElement) => void, _: unknown, failed?: (e: unknown) => void) {
    half &&= isSmall()
    void bitmap(url, false, half).then(done, () => new THREE.ImageLoader().load(url, (image) => done(half ? halved(image) : image), undefined, failed))
  },
}) as unknown as THREE.TextureLoader

/** One picture as a texture. A bitmap cannot be turned over on its way to the graphics card, so it is stored that way already. */
export async function texture(url: string) {
  let image: ImageBitmap
  try { image = await bitmap(url, true) } catch { return new THREE.TextureLoader().loadAsync(url) }
  const t = new THREE.Texture(image)
  t.flipY = false; t.needsUpdate = true
  return shed(t)
}
/** On a phone the unpacked picture goes as soon as the graphics card has it: otherwise it would lie in memory twice. */
export function shed(t: THREE.Texture) {
  if (isSmall()) t.onUpdate = () => { t.onUpdate = null; if (typeof ImageBitmap === 'function' && t.image instanceof ImageBitmap) t.image.close() }
  return t
}
/** Every texture of a model. */
export function texturesOf(root: THREE.Object3D) {
  const all = new Set<THREE.Texture>()
  root.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) for (const t of Object.values(m)) if (t instanceof THREE.Texture) all.add(t) })
  return all
}
/** Has the pictures of a model shed. One that several textures share stays, because each of them reads it again. */
export function shedAll(root: THREE.Object3D) {
  const users = new Map<unknown, number>(), all = texturesOf(root)
  for (const t of all) users.set(t.source, (users.get(t.source) ?? 0) + 1)
  for (const t of all) if (users.get(t.source) === 1) shed(t)
}

/** Gives pictures to the graphics card before they are needed, a few in every frame. */
export async function settle(gl: THREE.WebGLRenderer, all: Iterable<THREE.Texture>) { for (const t of new Set(all)) { await breathe(); gl.initTexture(t) } }
