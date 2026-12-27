// Shrinks the light character models for the web, without changing how they look.
//
//   npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions sharp
//   node scripts/characters.mjs <folder with white-king-far.glb and the others> public/characters
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, quantize, resample, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'

const [from, to] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
for (const court of ['white', 'black']) for (const piece of ['king', 'queen', 'bishop', 'knight', 'rook', 'pawn']) {
  const model = await io.read(join(from, `${court}-${piece}-far.glb`))
  await model.transform(dedup(), resample(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), quantize())
  await io.write(join(to, `${court}-${piece}.glb`), model)
}
