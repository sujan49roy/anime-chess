import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { loadFile } from './gltf'

/** One of the twelve characters, such as `wking` or `bqueen`. */
export type Kind = `${'w' | 'b'}${'king' | 'queen' | 'bishop' | 'knight' | 'rook' | 'pawn'}`

/** A character model: a skinned body facing +Z with its feet at y = 0, its motions, and how tall it stands. */
export interface Model { scene: THREE.Object3D; idle: THREE.AnimationClip; walk: THREE.AnimationClip; attack: THREE.AnimationClip; strike: number; height: number; /** How far one walking second carries it, as a share of its height. */ stride: number }

export async function loadCharacter(kind: Kind): Promise<Model> {
  const { scene, animations } = await loadFile(`characters/${kind[0] === 'w' ? 'white' : 'black'}-${kind.slice(1)}.glb`)
  const clip = (name: string) => {
    const found = THREE.AnimationClip.findByName(animations, name)
    if (!found) throw new Error(`${kind} has no ${name} motion`)
    return found
  }
  let strike = 0.9, speed = 0.4
  scene.traverse((o) => { strike = o.userData.clips?.attack?.strike ?? strike; speed = o.userData.clips?.walk?.speed ?? speed })
  scene.updateMatrixWorld(true)
  const height = new THREE.Box3().setFromObject(scene).max.y
  return { scene, idle: clip('idle'), walk: clip('walk'), attack: clip('attack'), strike, height, stride: speed / height }
}

const common = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vAt; varying vec3 vN;
void pose(float grow){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vAt = (modelMatrix * vec4(transformed, 1.)).xyz + vN * grow;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`
const dither = 'if (fade < .99 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > fade) discard;'

/** The paint lit in flat bands with a coloured rim, and an ink outline drawn as a slightly larger shell. */
function painted(haze: string, map: THREE.Texture, size: number) {
  const uniforms = { map: { value: map }, fade: { value: 1 }, ink: { value: size * 0.0035 } }
  return {
    body: new THREE.ShaderMaterial({
      uniforms, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: common + 'varying vec2 vUv; void main(){ vUv = uv; pose(0.); }',
      fragmentShader: haze + /* glsl */ `uniform sampler2D map; uniform float fade; varying vec2 vUv; varying vec3 vN; varying vec3 vAt;
        void main(){
          ${dither}
          vec3 paint = texture2D(map, vUv).rgb;
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), eye = normalize(cameraPosition - vAt);
          float side = step(0., vAt.z), l = dot(n, normalize(vec3(eye.x * .7 - .35, .75, eye.z * .7 + .2)));
          vec3 c = paint * mix(mix(vec3(.56, .46, .80), vec3(.76, .66, .82), side), mix(vec3(.98, .94, 1.04), vec3(1.02, 1., .96), side), smoothstep(-.10, .14, l)) * .97;
          c += paint * .05 * smoothstep(.70, .78, l);
          // Dark armour against a dark sky needs its edge lit.
          float rim = smoothstep(.55, 1., 1. - abs(dot(n, eye))) * step(-.35, n.y);
          c = mix(c, mix(vec3(1., .70, .46), vec3(1., .95, .80), side), rim * mix(.55, .4, side));
          gl_FragColor = vec4(haze(c, vAt, .4), 1.);
        }`,
    }),
    outline: new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, toneMapped: false,
      vertexShader: common + 'uniform float ink; void main(){ pose(ink); }',
      fragmentShader: haze + `uniform float fade; varying vec3 vAt; void main(){ ${dither} gl_FragColor = vec4(haze(mix(vec3(.80, .60, .38), vec3(.33, .19, .25), step(0., vAt.z)), vAt, .4), 1.); }`,
    }),
    fade: uniforms.fade,
  }
}

/** One character of the court, `size` units tall with its feet on its own origin. */
export function perform({ scene, idle, walk, attack, strike, height }: Model, haze: string, size: number) {
  const root = new THREE.Group(), body = clone(scene), lines: THREE.Mesh[] = []
  body.scale.setScalar(size / height)
  root.add(body)
  let fade = { value: 1 }
  const skins: THREE.SkinnedMesh[] = []
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o) })
  for (const skin of skins) {
    const map = (skin.material as THREE.MeshStandardMaterial).map!
    map.colorSpace = THREE.NoColorSpace // painted straight to the screen
    map.anisotropy = 4
    const look = painted(haze, map, size), line = new THREE.SkinnedMesh(skin.geometry, look.outline)
    fade = look.fade
    skin.material = look.body
    line.bind(skin.skeleton, skin.bindMatrix)
    line.position.copy(skin.position); line.quaternion.copy(skin.quaternion); line.scale.copy(skin.scale)
    // Capes swing and the horse rears outside the resting bounds; the caller checks what is in view.
    skin.frustumCulled = line.frustumCulled = false
    skin.parent!.add(line)
    lines.push(line)
  }
  const mixer = new THREE.AnimationMixer(body), rest = mixer.clipAction(idle), step = mixer.clipAction(walk), blow = mixer.clipAction(attack)
  rest.play(); step.play(); blow.play()
  return {
    root, fade,
    outline(on: boolean) { for (const l of lines) l.visible = on },
    /** Poses the body: idling at `time`, walking by `stroll`, or striking so that the blow lands when `hit` reaches 0. */
    pose(time: number, hit = -9, stroll = 0) {
      const at = hit + strike, w = THREE.MathUtils.smoothstep(at, 0, 0.2) * (1 - THREE.MathUtils.smoothstep(at, attack.duration - 0.25, attack.duration))
      rest.time = time % idle.duration
      blow.time = THREE.MathUtils.clamp(at, 0, attack.duration - 1e-3)
      step.time = time % walk.duration
      rest.setEffectiveWeight((1 - w) * (1 - stroll)); step.setEffectiveWeight((1 - w) * stroll); blow.setEffectiveWeight(w)
      mixer.update(0)
    },
  }
}
