import made from '../../src/audio/book.json'
import { LULLABY, PIECES, write, type Note, type Piece } from '../../src/audio/pieces'
import { afterLabel } from '../../src/audio/label'

/** Plays a written piece on the recorded instruments, faster than real time, and gives back its samples. `scripts/music.mjs` runs it. */
const book = made as unknown as { packs: Record<string, number>; instruments: Record<string, [number, number, number][]> }
const db = (v: number) => 10 ** (v / 20), RATE = 48000
/** How soon each way of playing speaks, and how long it rings on, in seconds. */
const TOUCH: Record<Note['how'], [number, number]> = { pad: [0.35, 0.7], tune: [0.045, 0.35], arp: [0.002, 0.9], beat: [0.001, 1] }
const RINGS = new Set(['harp', 'piano', 'timp', 'dagu', 'rim', 'gong', 'spic', 'timproll'])
const HUM: Piece = { bpm: 60, beats: 4, loud: 0, chords: 'C Am F,G C', layers: [{ as: 'tune', of: 'flute', loud: -9, tune: LULLABY, up: 12 }, { as: 'arp', of: 'harp', loud: -17, line: '0 - 2 -', step: 1, pan: 0.2 }] }
/** The same dice every time, so that the same notes give the same file. */
let seed = 1
const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** The echo of a large stone hall. */
function hall(c: BaseAudioContext) {
  const long = 2.8, b = c.createBuffer(2, RATE * long, RATE)
  for (let s = 0; s < 2; s++) { const d = b.getChannelData(s); let last = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE, dull = 0.35 + 0.5 * Math.min(1, t / long); last = last * dull + (dice() * 2 - 1) * (1 - dull); d[i] = t < 0.018 ? 0 : last * Math.exp((-6.2 * t) / long) } }
  return b
}
export async function render(name: string, rounds: number, heat: number) {
  seed = 4711
  const piece = name === 'hum' ? HUM : PIECES[name.replace('-hot', '') as keyof typeof PIECES], beat = 60 / piece.bpm, bars = piece.chords.split(' ').length, long = bars * rounds * piece.beats * beat
  const c = new OfflineAudioContext(2, Math.ceil((long + 5) * RATE), RATE), pack = afterLabel(await (await fetch('/scripts/music/instruments.mp3')).arrayBuffer(), book.packs.music), kept = new Map<string, AudioBuffer>()
  const room = c.createConvolver(), wet = c.createGain(); room.buffer = hall(c); wet.gain.value = 0.5; room.connect(wet).connect(c.destination)
  for (let round = 0; round < rounds; round++) for (let bar = 0; bar < bars; bar++) for (const n of write(piece, bar, round, heat)) {
    const list = book.instruments[n.of], [pitch, from, size] = list.reduce((a, b) => (Math.abs(b[0] - n.pitch) < Math.abs(a[0] - n.pitch) ? b : a)), key = `${n.of}${pitch}`
    if (!kept.has(key)) kept.set(key, await c.decodeAudioData(pack.slice(from, from + size)))
    const b = kept.get(key)!, rate = 2 ** ((n.pitch - pitch) / 12), src = c.createBufferSource(), g = c.createGain(), [slow, tail] = TOUCH[n.how], most = b.duration / rate - 0.05
    // Hands are never quite together.
    const at = ((round * bars + bar) * piece.beats + n.at) * beat + 0.02 + (n.how === 'beat' ? 0.004 : 0.014) * dice(), loud = db(n.loud) * (0.92 + dice() * 0.16)
    src.buffer = b; src.playbackRate.value = rate; src.start(at)
    if (RINGS.has(n.of)) g.gain.setValueAtTime(loud, at)
    else {
      const end = Math.min(most - tail * 0.8, n.long * beat), off = at + Math.max(slow, end - tail * 0.25)
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + slow); g.gain.setValueAtTime(loud, off); g.gain.setTargetAtTime(0, off, tail / 3); src.stop(at + Math.max(slow, end) + tail * 1.6)
    }
    const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, n.pan)); src.connect(g).connect(p); p.connect(c.destination); p.connect(room)
  }
  const out = await c.startRendering(), l = out.getChannelData(0), r = out.getChannelData(1), both = new Float32Array(l.length * 2)
  for (let i = 0; i < l.length; i++) { both[2 * i] = l[i]; both[2 * i + 1] = r[i] }
  return both
}
