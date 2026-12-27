// Makes the living form of a piece, such as public/models/steed.glb, from the two detailed characters.
//
//   npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node scripts/alive.mjs knight <folder with white-knight.glb and black-knight.glb> public/models
//   node scripts/alive.mjs pawn <the same for pawns> public/models <file with the motions to use>   (also king, queen, bishop, rook)
//
// Both sides share one shape. Each point also stores where it sits on the porcelain
// piece (`_FOLD`, `_FOLDN`), so the game can melt one shape into the other. The
// paint is a short list of materials per side, kept in the file's extras.
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, resample, simplify, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [piece, from, to, motions] = process.argv.slice(2), TRIANGLES = { knight: 21000, pawn: 17000, rook: 16000 }[piece] ?? 20000, OUT = piece === 'knight' ? 'steed' : `alive-${piece}`
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const [white, black] = await Promise.all(['white', 'black'].map((c) => io.read(join(from, `${c}-${piece}.glb`))))
const skin = (d) => d.getRoot().listMeshes()[0].listPrimitives()[0]

// One slot for each pair of materials a point has on the two sides.
const paints = await Promise.all([white, black].map(async (d) => {
  const m = skin(d).getMaterial(), read = async (t) => ({ ...(await sharp(t.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true })) })
  const base = await read(m.getBaseColorTexture()), mr = await read(m.getMetallicRoughnessTexture()), uv = skin(d).getAttribute('TEXCOORD_0')
  return (i) => {
    const [u, v] = uv.getElement(i, []), at = (t) => { const { width: w, height: h, channels: c } = t.info, o = (Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))) * c; return [...t.data.subarray(o, o + 3)] }
    const [r, g, b] = at(base), [, rough, metal] = at(mr)
    return [r, g, b, metal, rough]
  }
}))
const slots = new Map(), prim = skin(white), uv = prim.getAttribute('TEXCOORD_0'), slotOf = []
for (let i = 0; i < uv.getCount(); i++) {
  const pair = [paints[0](i), paints[1](i)], key = pair.join()
  if (!slots.has(key)) slots.set(key, { index: slots.size, pair })
  slotOf.push(slots.get(key).index)
}
const flat = new Float32Array(slotOf.length * 2)
slotOf.forEach((s, i) => { flat[i * 2] = (s + 0.5) / slots.size; flat[i * 2 + 1] = 0.5 })
prim.setAttribute('TEXCOORD_0', white.createAccessor().setType('VEC2').setArray(flat))
white.getRoot().listAnimations().forEach((a) => a.dispose())
if (motions) {
  const bones = new Map(white.getRoot().listNodes().map((n) => [n.getName(), n]))
  const moves = (await io.read(motions)).getRoot(), about = (r) => r.listNodes().find((n) => n.getExtras().clips)
  about(white.getRoot()).setExtras(about(moves).getExtras())
  for (const a of moves.listAnimations()) {
    const copy = white.createAnimation(a.getName()), read = (x) => white.createAccessor().setType(x.getType()).setArray(x.getArray().slice()).setNormalized(x.getNormalized())
    for (const c of a.listChannels()) {
      const sampler = white.createAnimationSampler().setInput(read(c.getSampler().getInput())).setOutput(read(c.getSampler().getOutput())).setInterpolation(c.getSampler().getInterpolation())
      copy.addSampler(sampler).addChannel(white.createAnimationChannel().setSampler(sampler).setTargetNode(bones.get(c.getTargetNode().getName())).setTargetPath(c.getTargetPath()))
    }
  }
  await white.transform(resample())
}
prim.setMaterial(white.createMaterial(OUT))
await MeshoptSimplifier.ready
await white.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: TRIANGLES / (prim.getIndices().getCount() / 3), error: 0.004 }), prune({ keepAttributes: true }), dedup())

// Where every bone of the horse goes when it is folded into the piece: [x, y, z], size, tilt in degrees.
const REST = piece !== 'knight' ? {} : {
  head: [[0, 0.97, 0.16], 0.84, 12], neck2: [[0, 0.78, 0.03], 0.86, 4], neck: [[0, 0.5, -0.02], 0.86, 0],
  mane0: [[0, 1.15, 0.08], 0.85, -25], mane1: [[-0.05, 1.05, -0.18], 0.85, -35], mane2: [[0, 0.85, -0.12], 0.85, -30], mane3: [[-0.06, 0.7, -0.28], 0.85, -40],
  chest: [[0, 0.3, 0.02], 0.62, 0], spine: [[0, 0.2, 0], 0.6, 0], hips: [[0, 0.16, -0.06], 0.6, 0], root: [[0, 0, 0], 0.4, 0], tassel: [[0, 0.3, 0.2], 0.6, 0],
  tail0: [[0, 0.5, -0.3], 0.6, 10], tail1: [[0, 0.36, -0.32], 0.5, 0], tail2: [[0, 0.22, -0.3], 0.4, 0], tail3: [[0, 0.1, -0.3], 0.35, 0],
}
for (const [s, x] of [['L', 1], ['R', -1]]) if (piece === 'knight') Object.assign(REST, {
  [`ear${s}`]: [[0.07 * x, 1.09, 0.13], 0.9, 8], [`flap${s}`]: [[0.24 * x, 0.24, 0.05], 0.4, 0], [`rump${s}`]: [[0.22 * x, 0.24, -0.12], 0.4, 0],
  [`frontUpper${s}`]: [[0.14 * x, 0.24, 0.16], 0.5, 0], [`frontMid${s}`]: [[0.2 * x, 0.17, 0.2], 0.4, 0], [`frontLower${s}`]: [[0.22 * x, 0.12, 0.22], 0.3, 0], [`frontHoof${s}`]: [[0.23 * x, 0.04, 0.24], 0.6, 0],
  [`hindUpper${s}`]: [[0.14 * x, 0.22, -0.16], 0.4, 0], [`hindMid${s}`]: [[0.2 * x, 0.16, -0.2], 0.4, 0], [`hindLower${s}`]: [[0.22 * x, 0.12, -0.22], 0.3, 0], [`hindHoof${s}`]: [[0.23 * x, 0.04, -0.24], 0.6, 0],
})
const horse = skin(white), joints = white.getRoot().listSkins()[0].listJoints(), at = joints.map((j) => j.getWorldTranslation())

// The piece as a cloud of surface points with normals.
const cloud = []
for (const node of (await io.read(join(to, `${piece}.glb`))).getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
  if (p.getMaterial().getName() === 'eye') continue
  const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = p.getIndices()
  for (let t = 0; t < I.getCount(); t += 3) {
    const v = [0, 1, 2].map((k) => [P.getElement(I.getScalar(t + k), []), N.getElement(I.getScalar(t + k), [])])
    const [a, b, c] = v.map((q) => q[0]), u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i])
    const area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2
    for (let n = Math.max(1, Math.round(area * 14000)), k = 0; k < n; k++) {
      let r = ((k * 0.7549 + t * 0.31) % 1), s = ((k * 0.5698 + t * 0.17) % 1); if (r + s > 1) { r = 1 - r; s = 1 - s }
      cloud.push([0, 1].map((q) => v[0][q].map((x, i) => x + (v[1][q][i] - x) * r + (v[2][q][i] - x) * s)))
    }
  }
}
/** Where a point of the character belongs on the piece, before it is moved to the surface nearest to that. */
const lerp = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c)
// Heights that belong together: the floor, the hem, the shoulders and the crown.
const LEVELS = {
  king: [[0, 0.3, 1.45, 2.04], [0, 0.28, 1.3, 1.9]], queen: [[0, 0.3, 1.45, 1.97], [0, 0.26, 1.1, 1.54]],
  bishop: [[0, 0.3, 1.45, 1.98], [0, 0.26, 0.98, 1.41]], rook: [[0, 0.35, 1.68, 2.14], [0, 0.26, 0.82, 1.2]],
}[piece]
function person([x, y, z]) {
  const [a, b] = LEVELS, i = y < a[1] ? 0 : y < a[2] ? 1 : 2, wide = i ? 0.72 : lerp(y, 0, a[1], 1.25, 0.72), far = Math.hypot(x, z) * wide, k = wide * Math.min(1, (i ? 0.26 : 0.36) / (far || 1))
  return [x * k, lerp(y, a[i], a[i + 1], b[i], b[i + 1]), z * k]
}
const place = {
  knight(p, j, w) {
    const q = [0, 0, 0], total = w[0] + w[1] + w[2] + w[3]
    for (let k = 0; k < 4; k++) if (w[k]) {
      const [goal, size, tilt] = REST[joints[j[k]].getName()], o = at[j[k]], [x, y, z] = p.map((v, c) => (v - o[c]) * size), c = Math.cos((tilt * Math.PI) / 180), s = Math.sin((tilt * Math.PI) / 180)
      ;[x, y * c - z * s, y * s + z * c].forEach((v, d) => { q[d] += ((goal[d] + v) * w[k]) / total })
    }
    return q
  },
  // The piece is the same soldier on a foot: his legs become the foot, his spear and shield their own carvings.
  pawn([x, y, z], j) {
    const part = joints[j[0]].getName()
    if (part === 'weapon') return [SPEAR[0] + (x + 0.312) * 0.5, lerp(y, 0.1, 1.62, 0.3, 0.984), SPEAR[1] + (z - 0.253) * 0.5]
    if (part === 'shield') return [SHIELD[0] + (x - 0.295) * 0.5, SHIELD[1] + (y - 0.807) * 0.5, SHIELD[2] + (z - 0.041) * 0.5]
    if (y > 0.5) return [x * 0.72, lerp(y, 0.5, 1.53, 0.31, 0.88), z * 0.8]
    const wide = lerp(y, 0, 0.5, 2.1, 1)
    return [x * wide * 0.9, lerp(y, 0, 0.5, 0, 0.3), z * wide * 1.3]
  },
}[piece] ?? person
const SPEAR = [-0.165, 0.1], SHIELD = [0.145, 0.47, 0.07]
const P = horse.getAttribute('POSITION'), N = horse.getAttribute('NORMAL'), J = horse.getAttribute('JOINTS_0'), W = horse.getAttribute('WEIGHTS_0'), count = P.getCount()
const fold = new Float32Array(count * 3), foldN = new Float32Array(count * 3)
for (let i = 0; i < count; i++) {
  const p = P.getElement(i, []), n = N.getElement(i, []), j = J.getElement(i, []), w = W.getElement(i, []), q = place(p, j, w)
  let best = Infinity, hit
  for (const s of cloud) {
    const [a, b] = s, facing = a[0] === undefined ? 0 : b[0] * n[0] + b[1] * n[1] + b[2] * n[2]
    const d = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2 + (facing < 0 ? 0.004 : 0)
    if (d < best) { best = d; hit = s }
  }
  fold.set(hit[0], i * 3)
  const l = Math.hypot(...hit[1]) || 1
  foldN.set(hit[1].map((v) => v / l), i * 3)
}
const buffer = white.getRoot().listBuffers()[0]
horse.setAttribute('_FOLD', white.createAccessor().setType('VEC3').setArray(Int16Array.from(fold, (v) => Math.round(v * 16000))).setBuffer(buffer))
horse.setAttribute('_FOLDN', white.createAccessor().setType('VEC3').setArray(Int8Array.from(foldN, (v) => Math.round(v * 127))).setNormalized(true).setBuffer(buffer))
white.getRoot().setExtras({ ...white.getRoot().getExtras(), paint: Object.fromEntries(['w', 'b'].map((side, k) => [side, [...slots.values()].map((s) => s.pair[k])])) })
await white.transform(quantize({ pattern: /^(NORMAL|TEXCOORD|COLOR|WEIGHTS)/ }))
await io.write(join(to, `${OUT}.glb`), white)
console.log(horse.getIndices().getCount() / 3, 'triangles', count, 'points', slots.size, 'paints', cloud.length, 'samples')
