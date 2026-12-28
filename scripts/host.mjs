// Bakes the marching hosts of the chess universe: four of the characters, simplified to a few hundred
// faces, with every frame of their walk and of one blow stored as plain positions so that hundreds can be drawn at once.
//
//   npm install --no-save meshoptimizer
//   npx vite --port 5199      (in another window)
//   node scripts/host.mjs <path to Chrome>
import { writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const FACES = { pawn: 1300, knight: 2300 }, FRAMES = 14, FIGHT = 14
const browser = await chromium.launch({ executablePath: process.argv[2], args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.error(e.message))
await page.goto('http://localhost:5199/')
await page.addScriptTag({ type: 'module', content: `
  import * as THREE from '/node_modules/three/build/three.module.js'
  import { MeshoptSimplifier } from '/node_modules/meshoptimizer/index.js'
  import { loadFile } from '/src/scene/gltf.ts'
  window.bake = async (name, faces, frames, fight) => {
    const { scene, animations } = await loadFile('characters/' + name + '.glb')
    let skin; scene.traverse((o) => { if (o.isSkinnedMesh) skin = o })
    const g = skin.geometry, p = g.attributes.position, uv = g.attributes.uv, image = skin.material.map.image
    const c = document.createElement('canvas'); c.width = c.height = 512
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0, 512, 512)
    const texels = x.getImageData(0, 0, 512, 512).data, flip = skin.material.map.flipY
    // Corners that share a place become one, whatever their paint.
    const seen = new Map(), to = [], keep = []
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(4)).join(); if (!seen.has(k)) { seen.set(k, keep.length); keep.push(i) } to.push(seen.get(k)) }
    const index = new Uint32Array(Array.from(g.index.array, (i) => to[i])), flat = new Float32Array(keep.flatMap((i) => [p.getX(i), p.getY(i), p.getZ(i)]))
    await MeshoptSimplifier.ready
    let [small] = MeshoptSimplifier.simplify(index, flat, 3, faces * 3, 0.2)
    if (small.length > faces * 3.6) [small] = MeshoptSimplifier.simplifySloppy(index, flat, 3, null, faces * 3, 0.2)
    const used = [...new Set(small)], place = new Map(used.map((v, i) => [v, i]))
    const mixer = new THREE.AnimationMixer(scene), walk = THREE.AnimationClip.findByName(animations, 'walk'), blow = THREE.AnimationClip.findByName(animations, 'attack')
    let strike = 0.9; scene.traverse((o) => { strike = o.userData.clips?.attack?.strike ?? strike })
    const at = [], v = new THREE.Vector3(); let tall = 0
    scene.updateMatrixWorld(true); tall = new THREE.Box3().setFromObject(scene).max.y
    for (let f = 0; f < frames + fight; f++) {
      // The walk goes round; the blow begins and ends.
      const strikes = f >= frames, act = mixer.clipAction(strikes ? blow : walk)
      if (f === 0 || f === frames) { mixer.stopAllAction(); act.play() }
      mixer.setTime(strikes ? ((f - frames) / (fight - 1)) * (blow.duration - 1e-3) : (f / frames) * walk.duration); scene.updateMatrixWorld(true)
      for (const u of used) { skin.getVertexPosition(keep[u], v); v.applyMatrix4(skin.matrixWorld).divideScalar(tall); at.push(v.x, v.y, v.z) }
    }
    const color = used.flatMap((u) => { const i = keep[u], a = Math.min(511, Math.floor(uv.getX(i) * 512)), w = flip ? 1 - uv.getY(i) : uv.getY(i), b = Math.min(511, Math.floor(w * 512)); return [...texels.slice((b * 512 + a) * 4, (b * 512 + a) * 4 + 3)] })
    return { index: [...small].map((i) => place.get(i)), at, color, count: used.length, strike: strike / blow.duration }
  }
  window.ready = true` })
await page.waitForFunction('window.ready')
const units = [], parts = []
let offset = 0
const put = (a) => { const b = Buffer.from(a.buffer), pad = Buffer.alloc((4 - (b.length % 4)) % 4), at = offset; parts.push(b, pad); offset += b.length + pad.length; return at }
for (const name of ['white-pawn', 'black-pawn', 'white-knight', 'black-knight']) {
  const u = await page.evaluate((a) => window.bake(...a), [name, FACES[name.split('-')[1]], FRAMES, FIGHT])
  // Two units each way hold every pose in 16 bits.
  units.push({ name, strike: u.strike, count: u.count, faces: u.index.length / 3, index: put(new Uint16Array(u.index)), at: put(Int16Array.from(u.at, (n) => Math.round(Math.max(-1, Math.min(1, n / 2)) * 32767))), color: put(new Uint8Array(u.color)) })
}
await browser.close()
const head = Buffer.from(JSON.stringify({ frames: FRAMES, fight: FIGHT, units })), pad = Buffer.alloc((4 - (head.length % 4)) % 4, ' ')
const size = Buffer.alloc(4); size.writeUInt32LE(head.length + pad.length)
await mkdir('public/war', { recursive: true })
await writeFile('public/war/host.bin', Buffer.concat([size, head, pad, ...parts]))
console.log(units.map((u) => `${u.name} ${u.faces} faces`).join(', '), `${(offset / 1024).toFixed(0)} KB`)
