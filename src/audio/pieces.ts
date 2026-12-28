/**
 * The music, written down. Two tunes hold all of it together: the theme of the sixty-four squares, in a minor key, and
 * Rose's lullaby, which Alice hums long before anyone says whose it was. Every place plays one of them in its own way.
 *
 * A tune is written as notes and how many beats each lasts: `a4:1.5 -:1 c5`. A chord is a name, or two that share a bar.
 */
export type Mood = 'road' | 'sky' | 'match' | 'dawn' | 'family' | 'night' | 'loss' | 'prayer' | 'snow' | 'crown' | 'stars' | 'winter' | 'cradle' | 'clash' | 'charge' | 'win' | 'lose' | 'draw' | 'begin'
interface Layer {
  /** pad: the whole chord, held. bass: its lowest note. arp: its notes one after another. tune: a melody. beat: drums. */
  as: 'pad' | 'bass' | 'arp' | 'tune' | 'beat'
  of: string | string[]
  /** Decibels. */ loud: number
  /** Heard only from this much tension on, from 0 to 1. */ from?: number
  /** Heard only up to this much. */ to?: number
  /** For arp: which notes of the chord, in order; `-` is a rest. For beat: `x` strong, `o` soft, `-` nothing. */ line?: string
  /** Seconds are counted in beats: how long each step of `line` is. */ step?: number
  tune?: string
  /** Half steps up or down. */ up?: number
  /** Plays only in these rounds of the piece: the 0th of 2, and so on. */ turn?: [number, number]
  pan?: number
}
export interface Piece { bpm: number; /** Beats in a bar. */ beats: number; chords: string; layers: Layer[]; /** Decibels for the whole piece. */ loud: number; /** Ends after one round. */ once?: boolean }

const THEME = 'a4:1.5 b4:.5 c5:1 e5:1 | d5:1.5 c5:.5 b4:2 | c5:1.5 b4:.5 a4:1 g4:1 | e4:4 | a4:1.5 b4:.5 c5:1 e5:1 | g5:1.5 f5:.5 e5:2 | f5:1 e5:1 d5:1 b4:1 | a4:4'
const THEME_CHORDS = 'Am G F C Am C Dm,E Am'
/** The same tune in the light. */
const BRIGHT = 'c5:1.5 d5:.5 e5:1 g5:1 | a5:1.5 g5:.5 e5:2 | f5:1.5 e5:.5 d5:1 c5:1 | d5:4 | c5:1.5 d5:.5 e5:1 g5:1 | c6:1.5 b5:.5 a5:2 | g5:1 f5:1 e5:1 d5:1 | c5:4'
/** The road to the door: it begins like the tune in the light and then finds its own way home. */
const ROAD = 'c5:1.5 d5:.5 e5:1 g5:1 | a5:1.5 g5:.5 e5:2 | f5:1.5 e5:.5 d5:1 c5:1 | d5:4 | c5:1.5 d5:.5 e5:1 g5:1 | b5:1.5 a5:.5 g5:2 | a5:1 g5:1 e5:1 c5:1 | d5:4 | a5:2 c6:1 a5:1 | g5:3 e5:1 | f5:2 a5:1 f5:1 | e5:4 | f5:1.5 g5:.5 a5:1 c6:1 | g5:2 e5:2 | f5:1 e5:1 d5:1 b4:1 | c5:4'
const BRIGHT_CHORDS = 'C Am F G C F G C'
export const LULLABY = 'g4:1 a4:.5 g4:.5 e4:1.5 d4:.5 | e4:1 c4:3 | g4:1 c5:1 a4:.5 g4:.5 e4:1 | d4:1 c4:3'
const LULLABY_CHORDS = 'C Am F,G C'

export const PIECES: Record<Mood, Piece> = {
  // The opening, from the first screen to the door. It is all that is heard there, so it is a whole little song: the piano
  // tells it, and the second time the flute does, over a cello. Its last bar leans towards the minor of the planets.
  road: { bpm: 72, beats: 4, loud: 3.5, chords: 'C Am F G C Em Am G F C Dm Am F C Dm,G C', layers: [
    { as: 'tune', of: 'piano', loud: -9, tune: ROAD, turn: [0, 2] },
    { as: 'tune', of: 'flute', loud: -9.5, tune: ROAD, turn: [1, 2], pan: -0.15 },
    { as: 'tune', of: 'vc', loud: -15, tune: 'c3:4 | a2:4 | f2:2 a2:2 | b2:2 d3:2 | c3:4 | b2:4 | a2:2 c3:2 | b2:4 | a2:2 c3:2 | e3:4 | d3:2 f3:2 | e3:2 c3:2 | a2:2 c3:2 | e3:2 g3:2 | f3:2 d3:2 | c3:4', turn: [1, 2], pan: 0.2 },
    { as: 'arp', of: 'harp', loud: -17, line: '0 2 3 4 3 2 3 2', step: 0.5, pan: 0.25 },
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -21 },
  ] },
  // Among the planets, before a match: wide and slow.
  sky: { bpm: 60, beats: 4, loud: 4, chords: 'Am F C G Am F Dm,E Am', layers: [
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -15 },
    { as: 'bass', of: 'vc', loud: -15 },
    { as: 'arp', of: 'harp', loud: -14, line: '0 - 3 4 - 5 - -', step: 0.5, pan: 0.3 },
    { as: 'tune', of: 'horn', loud: -13, tune: THEME, up: -12, turn: [1, 3], pan: -0.25 },
    { as: 'tune', of: 'vn', loud: -15, tune: THEME, turn: [2, 3], pan: 0.2 },
    { as: 'beat', of: 'timp', loud: -18, line: 'x - - - - - - -', step: 0.5 },
  ] },
  // The match. It leaves room to think; danger brings in the strings, the drums and at last the horns.
  match: { bpm: 72, beats: 4, loud: 3, chords: 'Am Am F Dm Am G E E', layers: [
    { as: 'pad', of: ['vc', 'va'], loud: -18 },
    { as: 'arp', of: 'harp', loud: -14, line: '0 - 2 - 3 - 2 -', step: 0.5, to: 0.55, pan: 0.3 },
    { as: 'tune', of: 'clarinet', loud: -16, tune: THEME, up: -12, turn: [1, 4], to: 0.6, pan: -0.2 },
    { as: 'tune', of: 'piano', loud: -17, tune: 'a4:3 e4:1 | c5:4 | a4:3 f4:1 | d4:4 | e4:3 a4:1 | b4:4 | b4:2 g4+:2 | e4:4', turn: [3, 4], to: 0.6 },
    { as: 'arp', of: 'spic', loud: -13, line: '0 0 2 0 1 0 2 0', step: 0.5, from: 0.3, up: -12, pan: -0.25 },
    { as: 'bass', of: 'bone', loud: -16, from: 0.55 },
    { as: 'beat', of: 'dagu', loud: -13, line: 'x - - o - - o -', step: 0.5, from: 0.42 },
    { as: 'beat', of: 'rim', loud: -20, line: '- - x - - - x x', step: 0.5, from: 0.65, pan: 0.35 },
    { as: 'tune', of: 'horn', loud: -11, tune: THEME, up: -12, from: 0.6, turn: [0, 2], pan: -0.15 },
    { as: 'pad', of: ['vn'], loud: -19, from: 0.6, up: 12 },
  ] },
  // ---------------------------------------------------------------- the story
  dawn: { bpm: 80, beats: 4, loud: 3.5, chords: BRIGHT_CHORDS, layers: [
    { as: 'arp', of: 'harp', loud: -11, line: '0 2 3 4 5 4 3 2', step: 0.5, pan: 0.3 },
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -16 },
    { as: 'tune', of: 'flute', loud: -14, tune: BRIGHT, turn: [0, 2], pan: -0.2 },
    { as: 'tune', of: 'oboe', loud: -15, tune: BRIGHT, turn: [1, 2], pan: 0.15 },
    { as: 'tune', of: 'horn', loud: -18, tune: 'c4:4 | e4:4 | a3:4 | b3:4 | g3:4 | a3:4 | b3:4 | c4:4', turn: [1, 2] },
  ] },
  family: { bpm: 72, beats: 4, loud: 5, chords: LULLABY_CHORDS, layers: [
    { as: 'arp', of: 'harp', loud: -13, line: '0 2 3 2 4 3 2 3', step: 0.5, pan: 0.25 },
    { as: 'tune', of: 'piano', loud: -10, tune: LULLABY, up: 12, turn: [0, 3] },
    { as: 'tune', of: 'flute', loud: -13, tune: LULLABY, up: 12, turn: [1, 3], pan: -0.2 },
    { as: 'pad', of: ['vc', 'va'], loud: -19 },
  ] },
  night: { bpm: 56, beats: 4, loud: 6, chords: 'Am A#5 Am E', layers: [
    { as: 'pad', of: ['vc'], loud: -13, up: -12 }, { as: 'pad', of: ['va', 'vn'], loud: -20 },
    { as: 'beat', of: 'timp', loud: -17, line: 'x o - - - - - -', step: 0.5 },
    { as: 'arp', of: 'spic', loud: -18, line: '0 0 0 1', step: 1, up: -12 },
    { as: 'tune', of: 'bone', loud: -18, tune: 'a2:4 | a2+:4 | a2:2 c3:2 | b2:4', turn: [1, 2] },
  ] },
  loss: { bpm: 58, beats: 4, loud: 6.5, chords: THEME_CHORDS, layers: [
    { as: 'pad', of: ['vc', 'va'], loud: -16 },
    { as: 'tune', of: 'vc', loud: -10, tune: THEME, up: -12, turn: [0, 2], pan: -0.15 },
    { as: 'tune', of: 'piano', loud: -12, tune: THEME, turn: [1, 2], pan: 0.15 },
    { as: 'arp', of: 'harp', loud: -19, line: '0 - 3 -', step: 1, pan: 0.3 },
  ] },
  prayer: { bpm: 54, beats: 4, loud: 3, chords: 'C G,Am F C F C Dm,G C', layers: [
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -13 }, { as: 'bass', of: 'vc', loud: -14 },
    { as: 'tune', of: 'horn', loud: -14, tune: 'e4:4 | d4:2 c4:2 | a3:2 c4:2 | g3:4 | a3:2 c4:2 | e4:4 | f4:2 d4:2 | e4:4', turn: [0, 2] },
    { as: 'tune', of: 'vn', loud: -15, tune: BRIGHT, turn: [1, 2] },
    { as: 'arp', of: 'harp', loud: -16, line: '3 4 5 -', step: 1, pan: 0.3 },
  ] },
  snow: { bpm: 66, beats: 4, loud: 6, chords: 'Am F C G', layers: [
    { as: 'pad', of: ['vc', 'va'], loud: -16 },
    { as: 'arp', of: 'harp', loud: -13, line: '4 3 2 3 5 3 2 3', step: 0.5, pan: 0.3 },
    { as: 'tune', of: 'oboe', loud: -13, tune: 'e5:3 d5:1 | c5:4 | e5:2 g5:2 | d5:4', turn: [1, 3], pan: -0.2 },
    { as: 'tune', of: 'horn', loud: -15, tune: 'a3:3 b3:1 | c4:4 | g3:2 c4:2 | b3:4', turn: [2, 3] },
  ] },
  crown: { bpm: 62, beats: 4, loud: 3.5, chords: 'C D Em A#,F', layers: [
    { as: 'pad', of: ['vn', 'va', 'vc'], loud: -14 },
    { as: 'arp', of: 'harp', loud: -11, line: '0 1 2 3 4 5 4 3', step: 0.5, up: 12, pan: 0.3 },
    { as: 'arp', of: 'piano', loud: -15, line: '5 - - 4 - - 3 -', step: 0.5, up: 12, pan: -0.3 },
    { as: 'tune', of: 'flute', loud: -15, tune: 'g5:4 | f5+:4 | b5:3 a5:1 | f5:4', turn: [1, 2] },
  ] },
  stars: { bpm: 60, beats: 4, loud: 5, chords: 'Am C Dm F', layers: [
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -15 },
    { as: 'arp', of: 'harp', loud: -13, line: '0 - 3 4 - 5 4 -', step: 0.5, pan: 0.3 },
    { as: 'tune', of: 'clarinet', loud: -14, tune: 'a4:3 b4:1 | c5:3 g4:1 | a4:2 f4:2 | e4:4', turn: [1, 3], pan: -0.2 },
    { as: 'tune', of: 'vn', loud: -16, tune: THEME, turn: [2, 3] },
  ] },
  winter: { bpm: 46, beats: 4, loud: 5, chords: 'Am F', layers: [
    { as: 'pad', of: ['vc'], loud: -14 },
    { as: 'tune', of: 'piano', loud: -16, tune: 'e5:4 | c5:4', turn: [1, 3] }, { as: 'tune', of: 'piano', loud: -18, tune: 'g4:1 a4:.5 g4:.5 e4:2 | c4:4', turn: [2, 3] },
  ] },
  cradle: { bpm: 66, beats: 4, loud: 4.5, chords: LULLABY_CHORDS, layers: [
    { as: 'tune', of: 'piano', loud: -9, tune: LULLABY, up: 12 }, { as: 'arp', of: 'harp', loud: -16, line: '0 - 2 3', step: 1, pan: 0.3 }, { as: 'pad', of: ['va', 'vc'], loud: -21, turn: [1, 2] },
  ] },
  // Both armies wait. Far drums that come nearer, and low strings that do not move.
  clash: { bpm: 66, beats: 4, loud: 5, chords: 'Am Am F E', layers: [
    { as: 'beat', of: 'dagu', loud: -11, line: 'x - - - o - - -', step: 0.5 },
    { as: 'beat', of: 'timp', loud: -15, line: '- - x - - - x o', step: 0.5, pan: 0.2 },
    { as: 'pad', of: ['vc'], loud: -14, up: -12 },
    { as: 'arp', of: 'spic', loud: -15, line: '0 0 1 0', step: 0.5, up: -12, turn: [1, 2], pan: -0.2 },
    { as: 'pad', of: ['va'], loud: -18, turn: [1, 2] },
    { as: 'tune', of: 'bone', loud: -15, tune: 'a2:4 | c3:4 | f2:2 a2:2 | b2:4', turn: [1, 2] },
  ] },
  // The last charge: the theme at full strength.
  charge: { bpm: 132, beats: 4, loud: 3.5, chords: 'Am Am F G Am Am Dm E', layers: [
    { as: 'arp', of: 'spic', loud: -9, line: '0 0 2 0 1 0 2 1', step: 0.5, up: -12, pan: -0.2 },
    { as: 'arp', of: 'spic', loud: -13, line: '3 3 4 3', step: 1, pan: 0.3 },
    { as: 'beat', of: 'dagu', loud: -8, line: 'x - - o x - o o', step: 0.5 }, { as: 'beat', of: 'timp', loud: -11, line: 'x - - - x - - -', step: 0.5 }, { as: 'beat', of: 'rim', loud: -17, line: '- - x - - o x -', step: 0.5, pan: 0.3 },
    { as: 'bass', of: 'bone', loud: -13 },
    { as: 'tune', of: 'horn', loud: -7, tune: 'a3:3 b3:1 | c4:2 e4:2 | d4:3 c4:1 | b3:4 | a3:3 b3:1 | c4:2 e4:2 | f4:2 d4:2 | e4:4', pan: -0.2 },
    { as: 'tune', of: 'trumpet', loud: -13, tune: 'a4:3 b4:1 | c5:2 e5:2 | d5:3 c5:1 | b4:4 | a4:3 b4:1 | c5:2 e5:2 | f5:2 d5:2 | e5:4', pan: 0.2 },
  ] },
  // ---------------------------------------------------------------- how it ends, and how it begins
  win: { bpm: 92, beats: 4, loud: 6, once: true, chords: 'C F,G C,Am F,G C C', layers: [
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -13 }, { as: 'bass', of: 'bone', loud: -14 },
    { as: 'tune', of: 'horn', loud: -8, tune: 'g3:1 c4:1 e4:2 | f4:1 e4:1 d4:2 | e4:1.5 d4:.5 c4:2 | d4:1 e4:1 f4:1 g4:1 | e4:4', pan: -0.2 },
    { as: 'tune', of: 'trumpet', loud: -13, tune: 'g4:1 c5:1 e5:2 | f5:1 e5:1 d5:2 | e5:1.5 d5:.5 c5:2 | d5:1 e5:1 f5:1 g5:1 | g5:4', pan: 0.25 },
    { as: 'arp', of: 'harp', loud: -13, line: '0 1 2 3 4 5 4 3', step: 0.5, pan: 0.3 }, { as: 'beat', of: 'timp', loud: -11, line: 'x - - o x - o o', step: 0.5 },
  ] },
  lose: { bpm: 58, beats: 4, loud: 8, once: true, chords: 'Am F Dm,E Am Am', layers: [
    { as: 'pad', of: ['vc', 'va'], loud: -13 },
    { as: 'tune', of: 'vc', loud: -8, tune: 'c4:1.5 b3:.5 a3:2 | a3:1.5 g3:.5 f3:2 | f3:1 e3:1 d3:1 b2:1 | a2:4', pan: -0.15 },
    { as: 'tune', of: 'piano', loud: -13, tune: '-:4 | -:4 | -:4 | e5:2 c5:2 | a4:4' }, { as: 'beat', of: 'timp', loud: -14, line: 'x - - -', step: 1 },
  ] },
  draw: { bpm: 66, beats: 4, loud: 5.5, once: true, chords: 'F G Am,F C', layers: [
    { as: 'pad', of: ['vc', 'va', 'vn'], loud: -14 }, { as: 'tune', of: 'clarinet', loud: -10, tune: 'a4:1.5 g4:.5 f4:2 | b4:1.5 a4:.5 g4:2 | c5:2 a4:2 | g4:4' }, { as: 'arp', of: 'harp', loud: -14, line: '0 2 3 4', step: 1, pan: 0.3 },
  ] },
  begin: { bpm: 84, beats: 4, loud: 6, once: true, chords: 'Am F,G Am', layers: [
    { as: 'tune', of: 'horn', loud: -9, tune: 'a3:1.5 b3:.5 c4:1 e4:1 | d4:2 b3:2 | a3:4', pan: -0.15 }, { as: 'pad', of: ['vc', 'va', 'vn'], loud: -14 }, { as: 'beat', of: 'timp', loud: -11, line: 'x - - o x - - -', step: 0.5 }, { as: 'beat', of: 'gong', loud: -17, line: 'x', step: 4 },
  ] },
}

export interface Note { of: string; /** Half steps above middle C. */ pitch: number; /** In beats from the beginning of the bar. */ at: number; long: number; loud: number; pan: number; how: 'pad' | 'tune' | 'arp' | 'beat' }

const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
const pitchOf = (name: string) => { const m = /^([a-g])(\d)(\+?)$/.exec(name); if (!m) throw new Error(`note ${name}`); return STEP[m[1]] + 12 * (+m[2] - 4) + (m[3] ? 1 : 0) }
/** The notes of a chord: its root two octaves down, and then six climbing from just below middle C. */
export function chord(name: string) {
  const m = /^([A-G])(#?)(m?)(5?)$/.exec(name)
  if (!m) throw new Error(`chord ${name}`)
  const root = STEP[m[1].toLowerCase()] + (m[2] ? 1 : 0), steps = m[4] ? [0, 7] : [0, m[3] ? 3 : 4, 7], out: number[] = []
  for (let p = -8; out.length < 6; p++) if (steps.includes((((p - root) % 12) + 12) % 12)) out.push(p)
  return { bass: root > 7 ? root - 24 : root - 12, notes: out }
}
const tunes = new Map<string, { pitch: number | null; at: number; long: number }[][]>()
const read = (tune: string) => {
  let t = tunes.get(tune)
  if (!t) tunes.set(tune, t = tune.split('|').map((bar) => { let at = 0; return bar.trim().split(/\s+/).map((n) => { const [name, long = '1'] = n.split(':'), x = { pitch: name === '-' ? null : pitchOf(name), at, long: +long }; at += x.long; return x }) }))
  return t
}

/** All notes of one bar. `round` is how many times the piece has already gone round, `heat` how much tension there is. */
export function write(piece: Piece, bar: number, round: number, heat: number): Note[] {
  const out: Note[] = [], names = piece.chords.split(' ')[bar].split(','), share = piece.beats / names.length
  piece.layers.forEach((l) => {
    if (heat < (l.from ?? 0) || heat > (l.to ?? 1) || (l.turn && !piece.once && round % l.turn[1] !== l.turn[0])) return
    const of = Array.isArray(l.of) ? l.of : [l.of], up = l.up ?? 0, pan = l.pan ?? 0
    if (l.as === 'tune') { for (const n of read(l.tune!)[bar] ?? []) if (n.pitch !== null) out.push({ of: of[0], pitch: n.pitch + up, at: n.at, long: n.long, loud: l.loud, pan, how: 'tune' }); return }
    if (l.as === 'beat') { const line = l.line!.split(' '), step = l.step ?? 0.5; for (let i = 0; i * step < piece.beats; i++) { const hit = line[i % line.length]; if (hit !== '-') out.push({ of: of[0], pitch: 0, at: i * step, long: 4, loud: l.loud - (hit === 'o' ? 7 : 0), pan, how: 'beat' }) } return }
    names.forEach((name, i) => {
      const { bass, notes } = chord(name), at = i * share
      if (l.as === 'bass') out.push({ of: of[0], pitch: bass + up, at, long: share, loud: l.loud, pan, how: 'pad' })
      else if (l.as === 'pad') of.forEach((inst, k) => { const two = inst === 'vc' ? [bass, notes[0]] : inst === 'va' ? [notes[1], notes[2]] : [notes[3], notes[4]]; two.forEach((p, j) => out.push({ of: inst, pitch: p + up, at, long: share, loud: l.loud - j * 1.5, pan: pan + [-0.45, 0.1, 0.45][k] * (j ? 0.6 : 1), how: 'pad' })) })
      else { const line = l.line!.split(' '), step = l.step ?? 0.5; for (let k = 0; k * step < share; k++) { const n = line[(k + Math.round(at / step)) % line.length]; if (n !== '-') out.push({ of: of[0], pitch: notes[+n % 6] + up, at: at + k * step, long: step * 2, loud: l.loud - (k % 4 ? 2 : 0), pan, how: 'arp' }) } }
    })
  })
  return out
}
