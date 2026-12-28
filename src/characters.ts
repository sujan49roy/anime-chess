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
/** What a character does there. */
export type Role = 'reign' | 'cast' | 'bless' | 'guard' | 'drill' | 'leap'
export interface Figure {
  kind: Kind; at: Spot; size: number; role: Role
  /** Where a leaping horse lands. */
  to?: Spot
  /** How wide it is for its height; 1 is as drawn. */
  broad?: number
  /** How long it takes over its work, against others of its kind. */
  pace?: number
}

/**
 * The two sides are not mirror images. White holds together close to the arena. Black is scattered:
 * its greatest stand far off and loom, its scouts are small and near.
 */
export const ISLETS: Islet[] = [
  { at: [11, -18, 45], r: 8.5, set: 'throne' },
  { at: [-48, -10, 65], r: 10.5, set: 'circle', stream: true },
  { at: [41, 3, 52], r: 11, set: 'temple', stream: true },
  { at: [-21, -12, 58], r: 7, set: 'ruin' },
  { at: [-4, -7, 78], r: 7, set: 'bare' },
  { at: [52, -5, 27], r: 8, set: 'camp', stream: true },
  { at: [-57, 13, 17], r: 8.5, set: 'fort' },
  { at: [80, -20, 78], r: 5.5, set: 'ruin' },

  { at: [14, -14, -94], r: 13, set: 'throne', stream: true },
  { at: [30, -9, -57], r: 7.5, set: 'circle' },
  { at: [-72, 20, -84], r: 14, set: 'temple', stream: true },
  { at: [-20, -21, -62], r: 6, set: 'bare' },
  { at: [-51, -14, -72], r: 9, set: 'ruin' },
  { at: [62, 13, -35], r: 6, set: 'camp', stream: true },
  { at: [-61, 13, -21], r: 9.5, set: 'fort' },
  { at: [-26, 33, -74], r: 3.6, set: 'bare' },
  { at: [92, -27, -72], r: 9.5, set: 'ruin' },
]
/** One of each kind for each side, far enough apart that every one of them can be made out. */
export const FIGURES: Figure[] = [
  { kind: 'wking', at: [11, -16.7, 45], size: 15, role: 'reign' },
  { kind: 'wqueen', at: [-48, -9.35, 65], size: 17.5, role: 'cast' },
  { kind: 'wbishop', at: [38.5, 3.55, 47], size: 13, role: 'bless', broad: 1.08 },
  { kind: 'wknight', at: [-21, -12, 57], size: 11.5, role: 'leap', to: [-4, -7, 78] },
  { kind: 'wrook', at: [-54.5, 13, 15], size: 13.5, role: 'guard', broad: 1.12 },
  { kind: 'wpawn', at: [51, -4.7, 24], size: 9.5, role: 'drill' },

  { kind: 'bking', at: [13.7, -12.7, -92], size: 27, role: 'reign', broad: 1.1, pace: 0.73 },
  { kind: 'bqueen', at: [30, -8.35, -57], size: 12.5, role: 'cast', broad: 0.92, pace: 1.31 },
  { kind: 'bbishop', at: [-68.3, 20.55, -79.7], size: 21, role: 'bless', broad: 0.88, pace: 1.6 },
  { kind: 'bknight', at: [-20, -21, -61], size: 14.5, role: 'leap', to: [-51, -14, -71], broad: 1.06, pace: 0.8 },
  { kind: 'brook', at: [-58.2, 13, -19.6], size: 16.5, role: 'guard', broad: 1.18, pace: 0.62 },
  { kind: 'bpawn', at: [60.6, 13.3, -33.2], size: 6.8, role: 'drill', broad: 0.95, pace: 1.45 },
]
