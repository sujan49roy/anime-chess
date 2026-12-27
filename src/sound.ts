import { live } from './scene/stage'
import { useSettings } from './settings'
import { useStore } from './store'

let ctx: AudioContext | null = null
let out: GainNode
/** Browsers allow sound only after a press, so the audio engine starts with the first one. */
function wake() {
  if (!useSettings.getState().sound) return
  if (!ctx) {
    ctx = new AudioContext()
    out = ctx.createGain()
    out.gain.value = 0.5
    out.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
}

function tone(freq: number, at: number, length: number, volume: number, type: OscillatorType = 'sine', slide = 1) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator(), g = ctx!.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.frequency.exponentialRampToValueAtTime(freq * slide, t + length)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(volume, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + length)
  o.connect(g).connect(out)
  o.start(t); o.stop(t + length)
}
function noise(at: number, length: number, volume: number, cutoff: number) {
  const n = Math.ceil(ctx!.sampleRate * length), b = ctx!.createBuffer(1, n, ctx!.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = volume
  s.connect(f).connect(g).connect(out)
  s.start(ctx!.currentTime + at)
}

const play = {
  /** Porcelain set down on wood. */
  step(at: number) { noise(at, 0.07, 0.5, 2400); tone(190, at, 0.11, 0.35, 'sine', 0.6); tone(1250, at, 0.05, 0.06, 'triangle') },
  /** A piece comes alive: chimes climbing with the light. */
  wake(at: number, notes: number) { [392, 494, 587, 784, 988, 1175].slice(-notes).forEach((f, i) => tone(f, at + i * 0.09, 0.7, 0.045, 'sine', 1.01)) },
  /** The air of a horse's leap. */
  leap(at: number) { noise(Math.max(0, at), 0.5, 0.12, 900) },
  /** A soldier's boot on marble. */
  boot(at: number) { noise(at, 0.05, 0.16, 1500); tone(130, at, 0.06, 0.1, 'sine', 0.6) },
  /** The king's foot: the ground booms and grumbles on. */
  quake(at: number) { tone(68, at, 0.5, 0.7, 'sine', 0.45); noise(at, 0.55, 0.8, 190); noise(at, 0.06, 0.25, 1400) },
  /** A stone ball rolling. */
  roll(at: number, length: number) { for (let t = 0, i = 0; t < length; t += 0.075, i++) noise(at + t, 0.13, 0.42 + 0.16 * (i % 3), 260 + 60 * (i % 2)) },
  /** The queen dissolves, or forms again. */
  blink(at: number, comes: boolean) { tone(comes ? 1900 : 520, at, 0.4, 0.09, 'sine', comes ? 0.3 : 3.6); [1568, 2093, 2637].forEach((f, i) => tone(f, at + 0.05 + i * 0.04, 0.35, 0.03)) },
  /** And turns back into porcelain. */
  settle(at: number) { [1568, 1175, 784].forEach((f, i) => tone(f, at + i * 0.08, 0.6, 0.035)) },
  /** Two weapons meeting. */
  clash(at: number) { noise(at, 0.09, 0.5, 9000); [1240, 1870, 2790, 3630].forEach((f, i) => tone(f, at, 0.5 - i * 0.07, 0.09, 'triangle', 0.985)) },
  /** The fallen go up in light and across to their seat. */
  soar(at: number) { [523, 659, 988, 1319, 1760].forEach((f, i) => tone(f, at + i * 0.07, 0.8, 0.04, 'sine', 1.06)); noise(at, 0.9, 0.09, 3000) },
  take(at: number) { noise(at, 0.22, 0.7, 5200); tone(120, at, 0.28, 0.5, 'sine', 0.45); [2100, 2900, 3700].forEach((f, i) => tone(f, at + 0.02 + i * 0.035, 0.16, 0.05, 'triangle', 0.9)) },
  check(at: number) { tone(392, at, 0.35, 0.16, 'triangle'); tone(415, at + 0.13, 0.5, 0.16, 'triangle') },
  promote(at: number) { [523, 659, 784, 1047].forEach((f, i) => tone(f, at + i * 0.08, 0.5, 0.13, 'triangle')) },
  end(at: number, won: boolean) { (won ? [392, 523, 659, 784, 1047] : [440, 415, 349, 262]).forEach((f, i) => { tone(f, at + i * 0.15, 0.9, 0.16, 'triangle'); tone(f * 2, at + i * 0.15, 0.6, 0.04) }) },
}

/** Plays every sound on this device from the moves it sees. Nothing about sound crosses the network. */
export function startSound() {
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { passive: true })
  useStore.subscribe((s) => s.move, ({ event }) => queueMicrotask(() => { // by now the pieces have begun to move and said when they land
    if (!event || !ctx || !useSettings.getState().sound || document.hidden) return
    const { check, result, mode, online } = useStore.getState(), { lands, alive } = live
    if (alive) {
      play.wake(Math.max(0, alive.wakes), alive.type === 'n' ? 6 : 3)
      if (alive.type === 'n') play.leap(alive.goes)
      for (const at of alive.steps) if (at > 0) (alive.type === 'k' ? play.quake : play.boot)(at)
      for (const [from, to] of alive.rolls) if (to > 0) play.roll(Math.max(0, from), to - Math.max(0, from))
      alive.blinks.forEach((at, i) => { if (at > 0) play.blink(at, i % 2 === 1) })
      play.settle(alive.folds + 0.2)
      if (alive.parry) play.clash(alive.parry)
    }
    if (event.captured) { play.take(lands); if (alive) play.soar(lands + 0.95) } else play.step(lands)
    if (event.rook) play.step(lands + 0.85)
    if (event.promotion) play.promote(lands + 0.1)
    if (result) play.end(lands + 0.5, mode === 'friend' || result.winner === (online?.you ?? 'w'))
    else if (check) play.check(lands + 0.15)
  }))
}
