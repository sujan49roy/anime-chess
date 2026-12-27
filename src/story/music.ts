import { useSettings } from '../settings'

/**
 * The story's own quiet music, made while it plays: slow chords, single bells, and air. Rose's lullaby is a
 * tune of eight notes; Alice hums it in the second scene, long before anyone says whose it was.
 */
export type Mood = 'dawn' | 'family' | 'night' | 'loss' | 'prayer' | 'snow' | 'crown' | 'stars' | 'winter' | 'cradle' | 'clash'

const C = 261.63, up = (n: number) => C * 2 ** (n / 12)
const MOODS: Record<Mood, { chords: number[][]; bells: number[]; every: number; soft: number; air: number }> = {
  dawn: { chords: [[-12, 0, 4, 7], [-7, 0, 5, 9], [-5, 2, 7, 11], [-12, 0, 4, 7]], bells: [12, 16, 19, 24], every: 1.3, soft: 1100, air: 0 },
  family: { chords: [[-12, 0, 4, 7], [-8, -1, 4, 7], [-7, 0, 5, 9], [-5, 2, 7, 11]], bells: [], every: 1, soft: 1200, air: 0 },
  night: { chords: [[-24, -12, -5, 1], [-24, -12, -4, 0], [-23, -11, -4, 1]], bells: [], every: 1, soft: 420, air: 0.05 },
  loss: { chords: [[-15, -3, 0, 4], [-19, -7, -3, 0], [-17, -5, -1, 2]], bells: [9, 12, 16], every: 2.6, soft: 700, air: 0 },
  prayer: { chords: [[-12, 0, 7, 12], [-7, 5, 9, 12], [-5, 7, 11, 14], [-12, 4, 7, 12]], bells: [24, 28, 31], every: 2, soft: 1500, air: 0 },
  snow: { chords: [[-15, -3, 4, 7], [-19, -7, 0, 4], [-12, 0, 4, 7], [-17, -5, 2, 7]], bells: [16, 19, 21], every: 2.4, soft: 800, air: 0.13 },
  crown: { chords: [[-12, 0, 6, 11], [-10, 2, 6, 9], [-12, 4, 6, 11]], bells: [18, 23, 26, 30], every: 0.9, soft: 1500, air: 0.02 },
  stars: { chords: [[-15, -3, 4, 9], [-19, -3, 0, 5], [-12, 0, 4, 11], [-17, -5, 2, 9]], bells: [16, 21, 23, 28], every: 2.2, soft: 900, air: 0.02 },
  clash: { chords: [[-24, -12, -5, 0], [-24, -12, -4, 3], [-22, -10, -2, 3], [-17, -5, 2, 7]], bells: [0, 3, 7, 12], every: 0.28, soft: 1700, air: 0.12 },
  cradle: { chords: [[-12, 0, 4, 7], [-7, 0, 5, 9], [-12, 0, 4, 7]], bells: [], every: 1, soft: 900, air: 0 },
  winter: { chords: [[-27, -15, -8, -3], [-24, -12, -5, 1], [-28, -16, -4, -1]], bells: [], every: 1, soft: 380, air: 0.1 },
}
const LULLABY: [number, number][] = [[7, 1], [9, 0.5], [7, 0.5], [4, 1.5], [2, 0.5], [4, 1], [0, 2.4], [7, 1], [12, 1], [9, 0.5], [7, 0.5], [4, 1], [2, 1], [0, 2.8]]

export class Music {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private bed: GainNode | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private mood: Mood | null = null
  private next = 0; private bar = 0; private bell = 0
  private stop = useSettings.subscribe((s) => { if (this.ctx) this.out.gain.setTargetAtTime(s.sound ? 0.5 : 0, this.ctx.currentTime, 0.1) })

  constructor() {
    try {
      this.ctx = new AudioContext()
      this.out = this.ctx.createGain(); this.out.gain.value = useSettings.getState().sound ? 0.5 : 0
      this.out.connect(this.ctx.destination)
      this.timer = setInterval(() => this.write(), 250)
    } catch { this.ctx = null }
  }
  play(mood: Mood) {
    if (!this.ctx || this.mood === mood) return
    this.hush(1.6)
    const now = this.ctx.currentTime, bed = this.bed = this.ctx.createGain(), m = MOODS[mood]
    bed.gain.setValueAtTime(0, now); bed.gain.linearRampToValueAtTime(1, now + 2)
    bed.connect(this.out)
    this.mood = mood; this.next = this.bell = now + 0.1; this.bar = 0
    if (m.air) {
      const long = 4, b = this.ctx.createBuffer(1, this.ctx.sampleRate * long, this.ctx.sampleRate), d = b.getChannelData(0), s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), wave = this.ctx.createOscillator(), depth = this.ctx.createGain()
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 480; f.Q.value = 0.7; g.gain.value = m.air; wave.frequency.value = 0.11; depth.gain.value = 260
      wave.connect(depth).connect(f.frequency); s.connect(f).connect(g).connect(bed); s.start(); wave.start()
    }
    if (mood === 'cradle') this.tune(now + 0.1, 0.42, 0.13)
    if (mood === 'family') this.tune(now + 1.2, 0.5, 0.11)
    this.write()
  }
  private hush(seconds: number) {
    const bed = this.bed, ctx = this.ctx
    if (!bed || !ctx) return
    bed.gain.cancelScheduledValues(ctx.currentTime); bed.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3)
    setTimeout(() => bed.disconnect(), seconds * 2000)
    this.bed = null
  }
  private note(f: number, at: number, long: number, loud: number, type: OscillatorType, soft: number, slow: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createBiquadFilter()
    o.type = type; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 9; l.type = 'lowpass'; l.frequency.value = soft
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(loud, at + slow); g.gain.setTargetAtTime(0.0001, at + Math.max(slow, long * 0.55), long * 0.2)
    o.connect(l).connect(g).connect(this.bed!); o.start(at); o.stop(at + long * 1.6)
  }
  private tune(at: number, beat: number, loud: number) { for (const [n, l] of LULLABY) { this.note(up(n + 12), at, l * beat * 2, loud, 'sine', 3000, 0.05); at += l * beat } }
  private write() {
    if (!this.ctx || !this.bed || !this.mood || this.ctx.state !== 'running') return
    const m = MOODS[this.mood], now = this.ctx.currentTime
    if (this.next < now - 1) this.next = now // the page was asleep
    while (this.next < now + 1) {
      for (const n of m.chords[this.bar++ % m.chords.length]) { this.note(up(n), this.next, 5.4, 0.06, 'sawtooth', m.soft, 1.6); this.note(up(n), this.next, 5.4, 0.05, 'sine', 4000, 1.4) }
      this.next += this.mood === 'clash' ? 1.8 : 4.4
    }
    if (this.bell < now - 1) this.bell = now
    while (m.bells.length && this.bell < now + 1) { this.note(up(m.bells[(Math.random() * m.bells.length) | 0]), this.bell, 2.6, 0.045, 'sine', 6000, 0.006); this.bell += m.every * (0.7 + Math.random() * 0.9) }
  }
  pause(yes: boolean) { void (yes ? this.ctx?.suspend() : this.ctx?.resume()) }
  end() { this.stop(); clearInterval(this.timer); this.hush(0.8); const c = this.ctx; this.ctx = null; setTimeout(() => void c?.close(), 1200) }
}
