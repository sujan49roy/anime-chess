import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { loadFile } from './gltf'

/** One of the twelve characters, such as `wking` or `bqueen`. */
export type Kind = `${'w' | 'b'}${'king' | 'queen' | 'bishop' | 'knight' | 'rook' | 'pawn'}`

/** A character model: a skinned body facing +Z with its feet at y = 0, its motions, and how tall it stands. */
export interface Model { scene: THREE.Object3D; idle: THREE.AnimationClip; walk: THREE.AnimationClip; attack: THREE.AnimationClip; strike: number; height: number; /** How far one walking second carries it, as a share of its height. */ stride: number }

const known = new Map<Kind, Promise<Model>>()
/** Each character is read once, whoever asks for it. One that failed is asked for again. */
export function loadCharacter(kind: Kind): Promise<Model> {
  const model = known.get(kind) ?? readCharacter(kind)
  known.set(kind, model)
  model.catch(() => known.delete(kind))
  return model
}
export const forgetCharacters = () => known.clear()
async function readCharacter(kind: Kind): Promise<Model> {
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

/** The model's own steel, cloth, stone and skin, in the light of its half of the sky. */
function lifelike(haze: string, from: THREE.MeshStandardMaterial) {
  const m = from.clone(), fade = { value: 1 }
  for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4
  m.envMapIntensity = 0.55
  m.onBeforeCompile = (s) => {
    s.uniforms.fade = fade
    s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;')
    s.fragmentShader = `uniform float fade; varying vec3 vAt;\n${haze}\n` + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (fade < .99 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > fade) discard;`)
      // A low sun behind the light court, a cold moon over the dark one, and the open sky along every edge.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float day = smoothstep(-14., 14., vAt.z); vec3 up = inverseTransformDirection(normal, viewMatrix), eye = normalize(cameraPosition - vAt);
        vec3 lamp = normalize(vec3(eye.x * .8 - .5, .85, eye.z * .8 + .25)); float key = max(0., dot(up, lamp)), edge = pow(1. - max(0., dot(up, eye)), 3.) * smoothstep(-.5, .4, up.y);
        reflectedLight.directDiffuse += diffuseColor.rgb * mix(vec3(.62, .60, .92), vec3(.80, .68, .52), day) * key;
        reflectedLight.directSpecular += material.specularColor * mix(vec3(.75, .72, 1.1), vec3(1.1, .92, .68), day) * pow(max(0., dot(up, normalize(lamp + eye))), mix(90., 6., material.roughness)) * mix(1.5, .15, material.roughness);
        reflectedLight.directDiffuse += mix(vec3(.62, .40, .85), vec3(1., .82, .58), day) * edge * .35;`)
      .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb = haze(gl_FragColor.rgb, vAt, .30);')
  }
  m.customProgramCacheKey = () => 'lifelike'
  return { material: m, fade }
}

/** One character of the court, `size` units tall with its feet on its own origin. */
export function perform({ scene, idle, walk, attack, strike, height }: Model, haze: string, size: number) {
  const root = new THREE.Group(), body = clone(scene)
  body.scale.setScalar(size / height)
  root.add(body)
  let fade = { value: 1 }
  const skins: THREE.SkinnedMesh[] = []
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o) })
  for (const skin of skins) {
    const look = lifelike(haze, skin.material as THREE.MeshStandardMaterial)
    fade = look.fade
    skin.material = look.material
    // Capes swing and the horse rears outside the resting bounds; the caller checks what is in view.
    skin.frustumCulled = false
  }
  const mixer = new THREE.AnimationMixer(body), rest = mixer.clipAction(idle), step = mixer.clipAction(walk), blow = mixer.clipAction(attack)
  rest.play(); step.play(); blow.play()
  return {
    root, fade, skins,
    /** Poses the body: idling at `time`, walking by `stroll`, or striking so that the blow lands when `hit` reaches 0. */
    pose(time: number, hit = -9, stroll = 0) {
      const at = hit + strike, w = THREE.MathUtils.smoothstep(at, 0, 0.2) * (1 - THREE.MathUtils.smoothstep(at, attack.duration - 0.25, attack.duration))
      // The mouth opens just before the blow and closes slowly after it; now and then it draws breath.
      const cry = THREE.MathUtils.smoothstep(hit, -0.55, -0.15) * (1 - THREE.MathUtils.smoothstep(hit, 0.7, 1.4))
      for (const s of skins) if (s.morphTargetInfluences) s.morphTargetInfluences[0] = Math.max(cry, 0.10 + 0.10 * Math.sin(time * 1.3))
      rest.time = time % idle.duration
      blow.time = THREE.MathUtils.clamp(at, 0, attack.duration - 1e-3)
      step.time = time % walk.duration
      rest.setEffectiveWeight((1 - w) * (1 - stroll)); step.setEffectiveWeight((1 - w) * stroll); blow.setEffectiveWeight(w)
      mixer.update(0)
    },
  }
}
