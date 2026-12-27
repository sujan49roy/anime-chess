import type { Kind } from './scene/court'

/**
 * The cast: an ivory court for White and a midnight court for Black, both made
 * from the character sheets. They drift past in the opening
 * two at a time, one from each court, so keep them in pairs.
 */
export interface Character { id: Kind; name: string; image: string }

export const CHARACTERS: Character[] = (['king', 'queen', 'knight', 'bishop', 'rook', 'pawn'] as const).flatMap((piece) => [
  { id: `w${piece}` as Kind, name: `The ivory ${piece}`, image: `${import.meta.env.BASE_URL}characters/white-${piece}.webp` },
  { id: `b${piece}` as Kind, name: `The midnight ${piece}`, image: `${import.meta.env.BASE_URL}characters/black-${piece}.webp` },
])

type Spot = [number, number, number]
/** Floating ground: its middle at the height feet stand on, its radius, and what is built there. +Z is the light side. */
export interface Islet { at: Spot; r: number; set: 'throne' | 'circle' | 'temple' | 'fort' | 'camp' | 'ruin' | 'bare'; stream?: boolean }
/** What a character does there. `reach` is how far a patrol or a fight spreads. */
export type Role = 'reign' | 'cast' | 'bless' | 'guard' | 'drill' | 'leap' | 'duel'
export interface Figure { kind: Kind; at: Spot; size: number; role: Role; /** Where a leaping horse lands. */ to?: Spot; /** Left out first on slower devices. */ extra?: boolean }

/** Black's side mirrors White's through the middle of the board, so both players see the same court facing them. */
const both = (list: Islet[]): Islet[] => list.flatMap((i) => [i, { ...i, at: [-i.at[0], i.at[1], -i.at[2]] as Spot }])
export const ISLETS: Islet[] = [
  ...both([
    { at: [11, -18, 45], r: 8.5, set: 'throne' },
    { at: [-43, 1, 47], r: 10.5, set: 'circle', stream: true },
    { at: [41, 3, 52], r: 11, set: 'temple', stream: true },
    { at: [-21, -12, 58], r: 7, set: 'ruin' },
    { at: [-4, -7, 78], r: 7, set: 'bare' },
    { at: [52, -5, 27], r: 8, set: 'camp', stream: true },
  ]),
  // The two fortress guards stand side by side, one on each side of the seam.
  { at: [-57, 13, 17], r: 8.5, set: 'fort' },
  { at: [-57, 13, -17], r: 8.5, set: 'fort' },
  { at: [-82, 21, 35], r: 6.5, set: 'ruin' },
  { at: [-82, 21, -35], r: 6.5, set: 'ruin' },
]

const court = (c: 'w' | 'b'): Figure[] => {
  const s = c === 'w' ? 1 : -1, at = (x: number, y: number, z: number): Spot => [x * s, y, z * s], k = (p: string) => `${c}${p}` as Kind
  return [
    { kind: k('king'), at: at(11, -16.7, 45), size: 14.5, role: 'reign' },
    { kind: k('queen'), at: at(-43, 1.65, 47), size: 16, role: 'cast' },
    { kind: k('bishop'), at: at(38.5, 3.55, 47), size: 14.5, role: 'bless' },
    { kind: k('knight'), at: at(-21, -12, 57), size: 11.5, role: 'leap', to: at(-4, -7, 78) },
    { kind: k('rook'), at: [-54.5, 13, 15 * s], size: 12, role: 'guard' },
    { kind: k('pawn'), at: at(51, -4.7, 24), size: 8.5, role: 'drill' },
    { kind: k('pawn'), at: at(54.5, -4.7, 28), size: 8, role: 'drill', extra: true },
    { kind: k('pawn'), at: at(47.5, -4.7, 27.5), size: 8, role: 'drill', extra: true },
  ]
}
export const FIGURES: Figure[] = [
  ...court('w'), ...court('b'),
  // Skirmishes on the far islands, one White and one Black soldier each.
  ...[35, -35].flatMap((z): Figure[] => [{ kind: 'wpawn', at: [-81, 21, z + 2.2], size: 7.5, role: 'duel', extra: true }, { kind: 'bpawn', at: [-81, 21, z - 2.2], size: 7.5, role: 'duel', extra: true }]),
]
