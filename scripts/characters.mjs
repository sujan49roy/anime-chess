// Shrinks the character models for the web, without changing how they look.
//
//   npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions sharp meshoptimizer
//   node scripts/characters.mjs <folder with white-king-real.glb and the others> public/characters
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, resample, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

await MeshoptEncoder.ready
const [from, to] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
/** He is always seen from the front: what stands nearest is drawn first, so that what it hides costs nothing. */
function frontFirst(model) {
  for (const mesh of model.getRoot().listMeshes()) for (const part of mesh.listPrimitives()) {
    const index = part.getIndices(), all = index.getArray(), at = part.getAttribute('POSITION').getArray(), step = at.length / part.getAttribute('POSITION').getCount()
    const faces = Array.from({ length: all.length / 3 }, (_, i) => [all[i * 3], all[i * 3 + 1], all[i * 3 + 2]]), deep = (f) => at[f[0] * step + 2] + at[f[1] * step + 2] + at[f[2] * step + 2]
    index.setArray(new all.constructor(faces.sort((f, g) => deep(g) - deep(f)).flat()))
  }
}
const courts = ['white', 'black'].flatMap((court) => ['king', 'queen', 'bishop', 'knight', 'rook', 'pawn'].map((piece) => [`${court}-${piece}-real`, `${court}-${piece}`, 1024]))
for (const [source, name, fine] of [...courts, ['celestial', 'titan-light', 2048], ['abyssal', 'titan-dark', 2048], ['moon', 'moon-lord', 2048]]) {
  const file = join(from, `${source}.glb`)
  if (!existsSync(file)) { console.log('missing', file); continue }
  const model = await io.read(file)
  await model.transform(dedup(), resample(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, slots: /baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, slots: /normal/, resize: [fine, fine] }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 74, slots: /metallic/, resize: [fine / 2, fine / 2] }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  if (name === 'moon-lord') frontFirst(model)
  await io.write(join(to, `${name}.glb`), model)
}
