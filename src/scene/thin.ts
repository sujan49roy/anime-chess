import type { BufferGeometry } from 'three'

/** How far the thinner shape may be from the real one, in parts of its size, and how many of its triangles to leave at the least. */
const ERROR = 0.006, LEAST = 0.3

/**
 * Leaves out the triangles that a phone cannot show: all 32 pieces stand on a screen as wide as a hand, so most of theirs
 * are smaller than a pixel, and each is drawn a second time for the shadows. The outline and the shine stay, because the
 * edges and the direction of the surface count as much as its place. The points themselves are not touched.
 */
export async function thin(shapes: BufferGeometry[]) {
  const { MeshoptSimplifier: simplifier } = await import('three/addons/libs/meshopt_simplifier.module.js')
  if (!simplifier.supported) return
  await simplifier.ready
  for (const g of shapes) {
    const { position, normal, uv } = g.attributes, index = g.index
    if (!index || !normal) continue
    const n = position.count, at = new Float32Array(n * 3), rest = new Float32Array(n * 5)
    for (let i = 0; i < n; i++) {
      at.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3)
      rest.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv?.getX(i) ?? 0, uv?.getY(i) ?? 0], i * 5)
    }
    const [kept] = simplifier.simplifyWithAttributes(new Uint32Array(index.array), at, 3, rest, 5, [0.5, 0.5, 0.5, 1, 1], null, Math.floor((index.count * LEAST) / 3) * 3, ERROR, ['LockBorder'])
    g.setIndex(n > 65535 ? Array.from(kept) : [...kept])
  }
}
