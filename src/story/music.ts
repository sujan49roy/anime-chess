import { audible, Beds, book, forget, hold, hush, now, play, warm, type Voice } from '../audio/engine'
import { hum, hushHum, music, stopMusic, type Mood } from '../audio/score'
import { Foley } from './foley'
import { partOf } from '../audio/balance'
import { ALSO } from './names'
import { SOUNDS, type Ground } from './sounds'
import type { Stage } from './theatre'

export type { Mood }

const real = (cue: string) => { if (cue === 'far-thunder') return 'thunder'; const n = cue.replace(/^(far|soft)-/, ''); return ({ cry: 'babycry', drip: 'teardrop', stones: 'stone' })[n] ?? ALSO[n] ?? n }
/** Sounds that belong together closely, and how soon they may come again, in seconds. */
const AGAIN: Record<string, number> = { heart: 0.35, hammer: 1.6, bell: 2.3, silence: 0, 'swing-heavy': 0, 'titan-blow': 0, neigh: 2, thunder: 3, shutter: 1.6, practice: 3, pieceset: 1.5, fireout: 1.5 }

/** Everything the story sounds like: its music, its places, what happens, and how people move. */
export class Music {
  private beds = new Beds('story')
  private scene = ''; private foley: Foley | null = null; private last = -1; private asked = 0
  private long: Voice[] = []

  /** The music of a place. The song of the opening is let go more slowly, so that the sky grows out of it. */
  play(mood: Mood) { hold(false, 'story'); this.clear(); music(mood, { fade: this.scene ? 2.2 : 4.5 }) }
  /** What still rings of the scene before fades away. */
  private clear() { for (const v of this.long) v.stop(0.8); this.long = []; hush((n) => book.sounds[n]?.pack === 'story' && !n.startsWith('bed-'), 0.7); hushHum() }
  private when = new Map<string, number>()
  /** One thing at a time: whether this may be heard now, so soon after the last one and after the last of its own kind. */
  private free(name: string) {
    const t = now(), own = t - (this.when.get(name) ?? -99), any = t - (this.when.get('') ?? -99), lead = partOf(ALSO[name] ?? name) === 'lead', again = AGAIN[name]
    if (own < (again ?? 5) || (any < 1.1 && !lead && again === undefined)) return false
    this.when.set(name, t); this.when.set('', t)
    return true
  }
  /** A scene begins, or none does. */
  enter(id: string, stage?: Stage) { this.scene = id; this.last = -1; this.foley = stage ? new Foley(stage) : null; this.beds.set(id === 'universe' ? { 'bed-stars': 1 } : id === 'choice' ? { 'bed-stars': 0.8, 'bed-prison': 0.7 } : {}, 1.2) }
  /** Has the sounds of a scene ready before they are heard. */
  ready(id: string) {
    const s = SOUNDS[id]
    if (!s) return
    warm(...new Set([...s.cues.map(([, c]) => real(c)), ...s.beds.flatMap(([, b]) => Object.keys(b)), ...s.ground.flatMap(([, g]) => ({ grass: ['bootgrass', 'hoofsoft'], snow: ['bootsnow', 'hoofsnow'], stone: ['boot', 'hoof'], wood: ['bootwood'], cloth: ['shoe'] })[g]), 'kneel'].filter((n) => book.sounds[n])))
  }
  /** Everything that is to be heard at this moment of the scene, after its picture has been posed. */
  tell(t: number) {
    const s = SOUNDS[this.scene]
    if (!s) return
    const from = this.last; this.last = t
    if (t < from || t - from > 1.5) { this.asked = 0; if (from >= 0) return }
    for (const [at, cue] of s.cues) if (at > from && at <= t) this.sound(cue)
    if (Math.abs(t - this.asked) > 0.4) { this.asked = t; this.beds.set(s.beds.findLast(([at]) => at <= t)?.[1] ?? {}, 1.4) }
    if (audible()) this.foley?.listen(t, (s.ground.findLast(([at]) => at <= t)?.[1] ?? 'stone') as Ground, (h) => play(h.name, { ...h, bus: 'story' }))
  }
  /** One sound. `far-` comes from a long way off, `soft-` is quieter. */
  sound(cue: string) {
    // The clash gathers slowly, breaks loose, and falls silent; the picture says when.
    if (cue === 'charge') { music('charge', { fade: 0.9 }); return }
    if (cue === 'hold') { stopMusic(2.2); return }
    if (!audible() || !this.free(cue.replace(/^(far|soft)-/, ''))) return
    const far = cue.startsWith('far-'), soft = cue.startsWith('soft-'), name = cue.replace(/^(far|soft)-/, ''), small = partOf(real(cue)) === 'small'
    // What is small already need not be made much softer, or it is lost under the music.
    const how = { bus: 'story' as const, gain: far ? 0.8 : soft ? (small ? 0.7 : 0.45) : 1, far: far ? (small ? 0.3 : 0.55) : 0, told: true }
    if (name === 'lullaby') { hum(far ? 0.5 : 1); return }
    if (name === 'cry') { for (let i = 0; i < 2; i++) play('babycry', { ...how, at: i * 1.9 }); return }
    // The sixty-four stones light up one after another, higher and higher.
    if (name === 'stones') { for (let i = 0; i < 10; i++) play('stone', { ...how, take: i % 5, rate: 2 ** (i / 5), at: 12.4 * (i / 10) ** 0.8, pan: Math.sin(i * 2.1) * 0.6 }); return }
    if (name === 'drip') { for (const [at, rate] of [[0, 1], [2.4, 0.85]]) play('teardrop', { ...how, at, rate }); return }
    if (name === 'cart') { const v = play('cart', { ...how, gain: 0.9, long: 11 }); if (v) this.long.push(v); return }
    if (name === 'heart') { play('heart', { ...how, gain: how.gain * 1.2 }); return }
    // Thunder close by cracks; from far away it only rolls.
    const n = far && name === 'thunder' ? name : ALSO[name] ?? name
    if (book.sounds[n]) play(n, how)
  }
  pause(yes: boolean) { hold(yes, 'story') }
  end() { hold(false, 'story'); this.clear(); this.beds.set({}, 0.8); stopMusic(1.2); setTimeout(() => forget('story'), 4000) }
}
