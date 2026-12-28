/**
 * Fuller crowns for the trees of the story. The trees were made of thousands of single flat leaves; this puts one larger card with
 * a painted sprig on it (see `paintings` in src/story/kit.ts) in the place of every two, facing out of its crown, so a tree
 * looks fuller and has about half as many triangles. Whatever is not a single leaf, such as fruit, stays as it is.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions meshoptimizer
 *   node scripts/leaves.mjs public/story/palace-garden.glb orchard
 *   node scripts/leaves.mjs public/story/border-river.glb tree
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [file, name, out = file] = process.argv.slice(2)
/** How much larger a card is than a leaf was, and how far two leaves may be apart to become one, in leaves. */
const LARGE = 1.7, NEAR = 3
/** A spot in the middle of one painted leaf, for all that has no leaves on it: the painting has holes elsewhere. */
const PLAIN = [145.5 / 512, 73.5 / 512]
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(file), node = doc.getRoot().listNodes().find((n) => n.getName() === name), part = node.getMesh().listPrimitives().find((p) => p.getMaterial()?.getName() === 'leaf')
const P = part.getAttribute('POSITION'), N = part.getAttribute('NORMAL'), C = part.getAttribute('COLOR_0'), I = part.getIndices(), get = (a, i) => a.getElement(i, [])
if (part.getAttribute('TEXCOORD_0')) throw new Error('These trees have been done already.')
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a), norm = (a) => { const l = len(a) || 1; return a.map((v) => v / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// Which triangles hang together.
const up = [...Array(P.getCount()).keys()], find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x }, met = new Map()
for (let i = 0; i < up.length; i++) { const k = get(P, i).map((v) => v.toFixed(5)).join(); if (met.has(k)) up[find(i)] = find(met.get(k)); else met.set(k, i) }
const tri = Array.from({ length: I.getCount() / 3 }, (_, t) => [0, 1, 2].map((k) => I.getScalar(t * 3 + k)))
for (const [a, b, c] of tri) { up[find(a)] = find(b); up[find(b)] = find(c) }
const groups = new Map(); for (const t of tri) { const g = find(t[0]); if (groups.has(g)) groups.get(g).push(t); else groups.set(g, [t]) }

const leaves = [], solid = []
for (const g of groups.values()) {
  if (g.length !== 2) { solid.push(...g); continue }
  const all = [...new Set(g.flat())], at = all.map((i) => get(P, i)), mid = at.reduce((s, p) => add(s, p), [0, 0, 0]).map((v) => v / at.length)
  leaves.push({ mid, size: Math.max(...at.map((p) => len(sub(p, mid)))) * 2, color: all.map((i) => get(C, i)).reduce((s, c) => add(s, c), [0, 0, 0, 0]).map((v) => v / all.length) })
}
const usual = leaves.map((l) => l.size).sort((a, b) => a - b)[leaves.length >> 1], cell = usual * 6, grid = new Map(), key = (p) => p.map((v) => Math.floor(v / cell)).join()
for (const l of leaves) { const k = key(l.mid); if (grid.has(k)) grid.get(k).push(l); else grid.set(k, [l]) }
const around = (p) => { const [x, y, z] = p.map((v) => Math.floor(v / cell)), all = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) all.push(...(grid.get([x + i, y + j, z + k].join()) ?? [])); return all }

const pos = [], nor = [], col = [], tex = [], idx = [], map = new Map()
for (const t of solid) for (const i of t) { if (!map.has(i)) { map.set(i, pos.length); pos.push(get(P, i)); nor.push(get(N, i)); col.push(get(C, i)); tex.push(PLAIN) } idx.push(map.get(i)) }
let cards = 0
for (const l of leaves) {
  if (l.used) continue
  l.used = true
  const near = around(l.mid), mate = near.filter((x) => !x.used && len(sub(x.mid, l.mid)) < usual * NEAR).sort((a, b) => len(sub(a.mid, l.mid)) - len(sub(b.mid, l.mid)))[0]
  if (mate) mate.used = true
  const mid = mate ? add(l.mid, mate.mid).map((v) => v / 2) : l.mid, size = Math.max(usual * 0.8, Math.min(usual * 1.5, mate ? (l.size + mate.size) / 2 : l.size)) * LARGE * (0.9 + rnd() * 0.25) / 2
  // Out of the crown: away from the middle of the leaves around it, and a little upwards.
  const heart = near.reduce((s, x) => add(s, x.mid), [0, 0, 0]).map((v) => v / near.length), away = norm(add(norm(sub(mid, heart)), [0, 1, 0], 0.4))
  const face = norm(add(away, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 1.5)), any = norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), right = norm(cross(any, face)), top = cross(face, right), from = pos.length, { color } = l, set = add(mid, away, -size * 0.25) // a little inwards, so that the fruit still shows
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(add(add(set, right, x * size), top, y * size)); nor.push(norm(add(away, norm(add([0, 0, 0], add(right.map((v) => v * x), top, y))), 0.35))); col.push(color); tex.push([(x * 0.48 + 0.5) / 2, (y * 0.48 + 0.5) / 2]) }
  idx.push(from, from + 1, from + 2, from, from + 2, from + 3); cards++
}
// Cards may reach a little over the old bounds, and quantized positions must stay within one: the node takes up the difference.
const most = Math.max(...pos.flat().map(Math.abs)), k = Math.max(1, most)
if (k > 1 && P.getNormalized()) { for (const a of pos) for (let i = 0; i < 3; i++) a[i] = Math.max(-1, Math.min(1, a[i])) }
const buffer = P.getBuffer(), fill = (like, rows, type = like.getType(), Kind = like.getArray().constructor, normalized = like.getNormalized()) => { const n = rows[0].length, a = doc.createAccessor().setType(type).setNormalized(normalized).setArray(new Kind(rows.length * n)).setBuffer(buffer); rows.forEach((r, i) => a.setElement(i, r)); return a }
part.setAttribute('POSITION', fill(P, pos)).setAttribute('NORMAL', fill(N, nor)).setAttribute('COLOR_0', fill(C, col)).setAttribute('TEXCOORD_0', fill(P, tex, 'VEC2', Uint16Array, true))
part.setIndices(doc.createAccessor().setType('SCALAR').setArray(pos.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(buffer))
for (const a of [P, N, C, I]) if (a.listParents().length < 2) a.dispose()
await io.write(out, doc)
console.log(`${name}: ${leaves.length} leaves became ${cards} sprigs, ${tri.length} triangles became ${idx.length / 3}`, most > 1 ? `(largest ${most.toFixed(3)})` : '')
