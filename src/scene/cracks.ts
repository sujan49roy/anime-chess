import * as THREE from 'three'

/** Glowing cracks that burst open in the marble under a heavy foot, with a wave running out from it, and close again. */
export class Cracks {
  readonly marks: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]
  private born: number[] = []
  private next = 0
  private life: number
  /** `size` is how many times wider than one stride the cracks reach. */
  constructor(tint: THREE.Color, size = 1, count = 4, life = 1.1) {
    this.life = life
    const plane = new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2)
    this.marks = Array.from({ length: count }, (_, i) => {
      const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
        uniforms: { tint: { value: tint }, age: { value: 0 }, seed: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
        vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 tint; uniform float age, seed; varying vec2 v;
          float h(float n){ return fract(sin(n * 91.7 + seed * 17.3) * 43758.5453); }
          float bent(float r, float n){ float i = floor(r * 9.), f = fract(r * 9.); return mix(h(i + n * 13.), h(i + 1. + n * 13.), f) - .5; }
          void main(){
            float r = length(v), a = atan(v.y, v.x) / 6.2832 + .5, l = 0., reach = .95 * (1. - pow(1. - min(1., age * 5.), 3.));
            for (float n = 0.; n < 9.; n++) { // each crack wanders outwards and thins to nothing
              float far = reach * (.45 + .55 * h(n)), to = (n + .5 * h(n + 40.)) / 9. + bent(r, n) * .05;
              float d = abs(fract(a - to + .5) - .5) * 6.2832 * r, wide = .02 * (1. - r / max(far, .01));
              if (r < far) l += smoothstep(wide + .008, wide * .3, d) * 1.5 + .25 * smoothstep(.09, 0., d) * (1. - r / far);
            }
            l *= pow(1. - age, 1.5);
            float wave = .12 + 1.4 * (1. - pow(1. - min(1., age * 1.9), 2.));
            l += smoothstep(.09, 0., abs(r - wave)) * .55 * pow(max(0., 1. - age * 1.9), 1.3) + .8 * exp(-r * r * 30.) * max(0., 1. - age * 4.);
            if (l < .004) discard; gl_FragColor = vec4(tint * l, 1.);
          }`,
      }))
      m.scale.setScalar(size); m.position.y = 0.015 + i * 0.0008; m.renderOrder = 1; m.visible = false
      return m
    })
  }
  clear() { for (const m of this.marks) m.visible = false }
  open(t: number, x: number, z: number) {
    const i = this.next = (this.next + 1) % this.marks.length, m = this.marks[i]
    this.born[i] = t; m.position.x = x; m.position.z = z; m.visible = true
    m.material.uniforms.seed.value = i + ((t * 7) % 5); m.material.uniforms.age.value = 0
  }
  age(t: number) {
    this.marks.forEach((m, i) => { if (m.visible) { const age = m.material.uniforms.age.value = (t - this.born[i]) / this.life; if (age >= 1) m.visible = false } })
  }
}
