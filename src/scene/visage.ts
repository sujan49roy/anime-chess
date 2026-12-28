import * as THREE from 'three'
import type { Model } from './court'
import type { Face } from './dread'

/**
 * The true face of a king. The body that a piece turns into on the board has only one expression, so while he is
 * afraid the detailed figure from his court, the same man, takes its place on the same bones, and his features move.
 */

const { smoothstep, lerp } = THREE.MathUtils
/** Where his features lie, in the units of his model: the middle of an eye, how far his brows reach, and the line between nose and mouth. */
const EYE = { x: 0.0445, y: 1.7345 }, BROW = { from: 0.012, to: 0.08, low: 1.744, high: 1.782 }, LIP = 1.712

/** The shapes his face can take, as morph targets: open mouth, brows of fear, eyes torn open, eyes shut. */
function features(source: THREE.BufferGeometry, inverse: THREE.Matrix4, head: THREE.Vector3, stern: boolean) {
  const at = source.attributes.position, speak = source.morphAttributes.position?.[0], g = new THREE.BufferGeometry(), p = new THREE.Vector3(), d = new THREE.Vector3()
  g.setIndex(source.index); for (const [name, a] of Object.entries(source.attributes)) g.setAttribute(name, a)
  // The file keeps its points in units of its own.
  const unit = inverse.getMaxScaleOnAxis(), shapes = [0, 1, 2, 3].map(() => new Float32Array(at.count * 3)), skin = new Float32Array(at.count)
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).applyMatrix4(inverse).add(head)
    if (p.y < 1.55 || p.y > 1.86 || p.z < 0.02) continue
    const x = Math.abs(p.x), dy = p.y - EYE.y
    if (speak) { d.fromBufferAttribute(speak, i).multiplyScalar(1 - smoothstep(p.y, LIP - 0.004, LIP + 0.012)); shapes[0].set(d.toArray(), i * 3) }
    // Drawn up in the middle and down at the ends. The skin over the eyes goes with them.
    const along = smoothstep(x, BROW.from, BROW.to), band = smoothstep(p.y, BROW.low - 0.004, BROW.low + 0.006) * (1 - smoothstep(p.y, BROW.high, BROW.high + 0.02)) * (1 - smoothstep(x, 0.084, 0.1)) * smoothstep(p.z, 0.045, 0.06)
    shapes[1][i * 3 + 1] = (band * lerp(stern ? 0.034 : 0.021, stern ? -0.013 : -0.003, along)) / unit
    const near = 1 - smoothstep(Math.hypot((x - EYE.x) / 0.036, dy / 0.02), 0.55, 1), front = smoothstep(p.z, 0.055, 0.066)
    shapes[2][i * 3 + 1] = (dy * 0.55 * near * front) / unit
    shapes[3][i * 3 + 1] = (-dy * 0.93 * near * front) / unit
    skin[i] = smoothstep(p.y, 1.6, 1.66) * (1 - smoothstep(p.y, 1.8, 1.815)) * (1 - smoothstep(x, 0.085, 0.1)) * smoothstep(p.z, 0.03, 0.05)
  }
  g.morphAttributes.position = shapes.map((s) => new THREE.BufferAttribute(s, 3))
  g.morphTargetsRelative = true
  g.setAttribute('skin', new THREE.BufferAttribute(skin, 1))
  return g
}

export class Visage {
  readonly mesh: THREE.SkinnedMesh
  private look = { size: { value: 1 }, show: { value: 0 }, pale: { value: 0 }, tint: { value: new THREE.Color() } }
  /** `bones` are those of the body on the board, which moves for both of them. A `stern` king frowns by nature, so his brows have further to go. */
  constructor({ scene }: Model, bones: THREE.Bone[], size: number, tint: THREE.Color, stern: boolean) {
    let from: THREE.SkinnedMesh | undefined
    scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) from ??= o })
    if (!from) throw new Error('This king has no body')
    const { skeleton } = from, i = skeleton.bones.findIndex((b) => b.name === 'head'), head = new THREE.Vector3()
    for (let b: THREE.Object3D | null = skeleton.bones[i]; b instanceof THREE.Bone; b = b.parent) head.add(b.position)
    const own = skeleton.bones.map((b) => { const same = bones.find((o) => o.name === b.name); if (!same) throw new Error(`The body on the board has no ${b.name}`); return same })
    const { look } = this, m = (from.material as THREE.MeshStandardMaterial).clone()
    look.size.value = size; look.tint.value = tint
    m.envMapIntensity = 0.85; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2
    m.customProgramCacheKey = () => 'visage'
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, look)
      s.vertexShader = `uniform float size; attribute float skin; varying float vSkin; varying vec3 vHere;\n${s.vertexShader}`.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed *= size; vHere = transformed; vSkin = skin;')
      s.fragmentShader = `uniform float show, pale; uniform vec3 tint; varying float vSkin; varying vec3 vHere; float edge = 0.;
        float speck(vec3 p){ return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n${s.fragmentShader}`
        // It comes over him from the head down, as specks of light.
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float here = show * 1.6 - .6 * (1. - vHere.y / 1.9) - speck(vHere * 90.) * .8; if (show < .999) { if (here < .15) discard; edge = 1. - smoothstep(.15, .4, here); }`)
        // Only skin turns pale: beard, brows and eyes keep their colours.
        .replace('#include <map_fragment>', `#include <map_fragment>
          float warm = smoothstep(.05, .22, diffuseColor.r - diffuseColor.b) * vSkin * pale; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.35, .5, .15))) * vec3(1.10, 1.12, 1.18) + .04, warm * .62);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += tint * edge * 1.2;')
    }
    this.mesh = new THREE.SkinnedMesh(features(from.geometry, skeleton.boneInverses[i], head, stern), m)
    this.mesh.bind(new THREE.Skeleton(own, skeleton.boneInverses), new THREE.Matrix4())
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false
  }
  wear(show: number, face?: Face) {
    this.mesh.visible = show > 0.01
    this.look.show.value = show
    if (!face) return
    this.look.pale.value = face.pale
    const to = this.mesh.morphTargetInfluences!
    to[0] = face.cry; to[1] = face.brow; to[2] = face.wide; to[3] = face.shut
  }
}
