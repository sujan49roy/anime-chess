import { describe, expect, it } from 'vitest'
import { afterLabel } from '../audio/label'
import made from '../audio/book.json'
import recordings from '../audio/music.json'
import { LEVEL, partOf, trim } from '../audio/balance'
import { chord, PIECES, write, type Mood } from '../audio/pieces'
import { ALSO, GROUPS } from './names'
import { SOUNDS } from './sounds'

const book = made as unknown as { packs: Record<string, number>; sounds: Record<string, { pack: string; takes: [number, number][]; loud: number }>; instruments: Record<string, unknown[]> }
describe('sounds', () => {
  it('has every sound that a scene asks for', () => {
    for (const [id, s] of Object.entries(SOUNDS)) {
      for (const [at, cue] of s.cues) { const name = cue.replace(/^(far|soft)-/, ''); expect(GROUPS.has(name) || (ALSO[name] ?? name) in book.sounds, `${id} ${at} ${cue}`).toBe(true) }
      for (const [, beds] of s.beds) for (const b of Object.keys(beds)) expect(b in book.sounds, `${id} ${b}`).toBe(true)
      for (const list of [s.beds, s.ground]) expect(list.map(([t]) => t)).toEqual(list.map(([t]) => t).sort((a, b) => a - b))
    }
  })
  it('finds every take inside its pack', () => { for (const [n, s] of Object.entries(book.sounds)) for (const [at, long] of s.takes) expect(at + long, n).toBeLessThanOrEqual(book.packs[s.pack]) })
  it('plays no sound louder than its part', () => { for (const [n, s] of Object.entries(book.sounds)) if (partOf(n) !== 'none') expect(s.loud + 20 * Math.log10(trim(n, s.loud)), n).toBeLessThanOrEqual(LEVEL[partOf(n)] + 0.01) })
  it('finds the pack behind a label that was written in front of it', () => {
    const pack = Uint8Array.of(1, 2, 3, 4), kept = Uint8Array.of(9, 9, 9, 1, 2, 3, 4)
    for (const file of [pack, kept]) expect([...new Uint8Array(afterLabel(file.buffer, 4))]).toEqual([1, 2, 3, 4])
  })
})
describe('music', () => {
  it('has a recording of every piece', () => { for (const mood of [...Object.keys(PIECES), 'match-hot', 'hum']) expect(mood in recordings, mood).toBe(true) })
  it('writes every bar of every piece for instruments that exist', () => {
    for (const mood of Object.keys(PIECES) as Mood[]) {
      const p = PIECES[mood], bars = p.chords.split(' ').length
      for (const heat of [0, 0.5, 1]) for (let bar = 0; bar < bars; bar++) for (let round = 0; round < 4; round++) {
        const notes = write(p, bar, round, heat)
        expect(notes.length, `${mood} bar ${bar}`).toBeGreaterThan(0)
        for (const n of notes) { expect(n.of in book.instruments, `${mood}: ${n.of}`).toBe(true); expect(n.at).toBeLessThan(p.beats); expect(Math.abs(n.pitch)).toBeLessThan(40) }
      }
      for (const l of p.layers) if (l.tune) for (const bar of l.tune.split('|')) expect(bar.trim().split(/\s+/).reduce((n, x) => n + +(x.split(':')[1] ?? 1), 0), `${mood}: ${bar}`).toBe(p.beats)
    }
  })
  it('reads chords', () => { expect(chord('Am')).toEqual({ bass: -15, notes: [-8, -3, 0, 4, 9, 12] }); expect(chord('C').bass).toBe(-12) })
})
