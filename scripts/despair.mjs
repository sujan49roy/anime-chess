// Takes the motion in which a king sinks to his knees over his sword out of his story model, for the king on the board.
//
//   npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node scripts/despair.mjs public/story/edward.glb public/models/despair.glb
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, resample } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'

await MeshoptDecoder.ready
const [from, to] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const model = await io.read(from), root = model.getRoot()
for (const a of root.listAnimations()) if (a.getName() !== 'defeat') a.dispose()
for (const n of root.listNodes()) n.setMesh(null).setSkin(null)
for (const all of [root.listSkins(), root.listMeshes(), root.listMaterials(), root.listTextures()]) for (const x of all) x.dispose()
for (const x of root.listExtensionsUsed()) x.dispose()
await model.transform(resample({ tolerance: 5e-4 }), dedup(), prune({ keepLeaves: true }))
await io.write(to, model)
