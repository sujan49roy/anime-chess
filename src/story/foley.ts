import * as THREE from 'three'
import type { Actor } from './actor'
import type { Ground } from './sounds'
import type { Stage } from './theatre'

/**
 * Hears how people and horses move. Whenever a foot or a hoof that was coming down stops falling, it has touched the
 * ground, and that is a step; so steps are always in time with the picture, however fast someone walks. When someone
 * kneels, their clothes are heard.
 */
const STEP: Record<Ground, [string, string]> = { grass: ['bootgrass', 'hoofsoft'], snow: ['bootsnow', 'hoofsnow'], stone: ['boot', 'hoof'], wood: ['bootwood', 'hoof'], cloth: ['shoe', 'hoofsoft'] }
const CLOTHES: Record<string, string> = { defeat: 'kneel' }
/** How far away a step is still heard, in metres; hooves carry further. */
const REACH = 13
interface Ear { feet: { bone: THREE.Object3D; y: number; falls: number }[]; horse: boolean; clip: string }
export interface Heard { name: string; gain: number; pan: number; far: number; rate: number }

const P = new THREE.Vector3(), E = new THREE.Vector3(), R = new THREE.Vector3()
export class Foley {
  private ears = new Map<Actor, Ear>()
  private before = -1; private quiet = 0
  private stage: Stage
  constructor(stage: Stage) { this.stage = stage }

  private ear(a: Actor) {
    let e = this.ears.get(a)
    if (!e) {
      const horse = !!a.bone('hindHoofL'), names = horse ? ['frontHoofL', 'frontHoofR', 'hindHoofL', 'hindHoofR'] : ['footL', 'footR']
      this.ears.set(a, e = { horse, clip: '', feet: names.flatMap((n) => { const bone = a.bone(n); return bone ? [{ bone, y: 0, falls: 0 }] : [] }) })
    }
    return e
  }
  /** Call it after every picture, with the time it shows. */
  listen(t: number, ground: Ground, play: (h: Heard) => void) {
    const { camera, actors } = this.stage, dt = t - this.before
    this.before = t
    if (dt <= 0) return
    // A jump in time: nobody walked there.
    const jumped = dt > 0.3
    camera.getWorldPosition(E); R.setFromMatrixColumn(camera.matrixWorld, 0)
    this.quiet = Math.max(0, this.quiet - dt)
    for (const a of actors) {
      const shown = a.group.visible && a.group.parent?.visible !== false, { clip, moves } = a.doing, e = this.ear(a)
      a.group.getWorldPosition(P)
      const d = P.distanceTo(E), reach = e.horse ? REACH * 2.6 : REACH
      if (!shown || d > reach) { e.clip = clip; for (const f of e.feet) f.falls = 0; continue }
      const gain = Math.min(1, 1.25 * (1 - d / reach) ** 1.5), pan = (P.x - E.x) * R.x + (P.y - E.y) * R.y + (P.z - E.z) * R.z, at = { pan: (pan / Math.max(d, 1)) * 0.75, far: Math.min(0.7, d / (reach * 1.4)) }
      if (e.clip && e.clip !== clip && CLOTHES[clip] && !jumped && gain > 0.12) play({ name: CLOTHES[clip], gain: gain * 0.8, rate: 1, ...at })
      e.clip = clip
      for (const f of e.feet) {
        f.bone.getWorldPosition(P)
        const y = P.y - a.group.position.y, down = f.y - y
        f.y = y
        if (!moves || jumped) { f.falls = 0; continue }
        if (down > 0.0004) { f.falls += down; continue }
        // It came down by more than a tremble, and now it no longer does.
        const fell = f.falls; f.falls = 0
        if (fell < (e.horse ? 0.05 : 0.025) || gain < 0.05) continue
        // A crowd is one pair of feet, not a hundred.
        if (this.quiet > 0) continue
        this.quiet = e.horse ? 0.16 : 0.24
        const small = a.group.scale.x * a.tall
        play({ name: STEP[ground][e.horse ? 1 : 0], gain: gain * (clip === 'run' || clip === 'gallop' ? 1 : 0.75), rate: e.horse ? 1 : Math.min(1.25, Math.max(0.95, 1.6 / small)), ...at })
      }
    }
  }
}
