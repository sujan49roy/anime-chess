import * as THREE from 'three'
import type { Color, PieceSymbol, Square } from '../game/rules'

/** One square is 1 unit and the board surface is y = 0. White sits at +Z. */
export const squareToWorld = (s: Square, out = new THREE.Vector3()) =>
  out.set(s.charCodeAt(0) - 97 - 3.5, 0, 3.5 - (+s[1] - 1))
export const worldToSquare = (x: number, z: number): Square | null => {
  const f = Math.floor(x + 4), r = Math.floor(4 - z)
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : (('abcdefgh'[f] + (r + 1)) as Square)
}
export const facing = (c: Color) => (c === 'w' ? Math.PI : 0)

/** How far one side's floating ground has risen or sunk. Whoever stands on it moves along. */
export const bob = (time: number, side: number) => Math.sin(time * 0.24 + (side > 0 ? 0 : 2)) * 0.7

const query = (q: string) => typeof matchMedia !== 'undefined' && matchMedia(q)
export const isSmall = () => innerWidth < 760 || !!(query('(pointer: coarse)') as MediaQueryList).matches

/** Things the 3D modules share that must not trigger React renders. */
export const live = {
  /** Set when pieces move, so shadows are redrawn only when needed. */
  shadowsDirty: true,
  dragging: null as string | null,
  dragPoint: new THREE.Vector3(),
  hover: null as Square | null,
  /** When the last move was made, and when the view was last turned by hand (performance.now). */
  movedAt: -1e9,
  stirred: -1e9,
  /** The newest move, in seconds from when it was played: when the piece lands. `settled` is when all of it is over (performance.now). */
  lands: 0.75,
  settled: -1e9,
  /** Its moments when the piece comes alive for it, in the same seconds. */
  alive: null as { type: PieceSymbol; wakes: number; goes: number; steps: number[]; blinks: number[]; /** From when until when it rolls. */ rolls: [number, number][]; /** When the two weapons meet. */ parry?: number; folds: number } | null,
  /** Pieces that are off their squares as living bodies. */
  away: new Set<string>(),
  /** Seconds of play the pieces have acted out. */
  clock: 0,
  /** The capture being filmed: where the two meet, which way the blow goes, and from when until when, in seconds of `clock`. */
  film: null as { at: THREE.Vector3; way: THREE.Vector3; /** Where all the other pieces stand. */ others: THREE.Vector3[]; from: number; until: number } | null,
  /** A captured piece has turned to light at this place, and now goes to its seat. */
  felled: (_id: string, _at: THREE.Vector3) => {},
  /** A piece comes back from the stands as light, which reaches its square after this many seconds. */
  returns: (_id: string, _wait: number) => {},
  /** A pawn has become something greater on this square. */
  risen: (_id: string, _type: PieceSymbol, _at: THREE.Vector3) => {},
  /** Called when something heavy comes down on the board. */
  quake: (_x: number, _z: number, _power: number) => {},
  /** How hard the ground shakes now, 0 to about 1. */
  tremor: 0,
  cameraBusy: false,
  distance: 86,
  /** The slow turn around the arena before anyone touches the view. */
  idle: false,
  /** The arrival goes straight on to the board, where the player chooses a match. */
  direct: false,
  /** 0 is full quality; each step up draws less. Set by Quality. */
  level: 0,
  /** Tests set this to keep full quality on a slow machine. */
  holdQuality: false,
  /** The two colossal figures beyond the clouds. Story scenes can turn them off. */
  titans: true,
  /** The Astral Crown and the crystal prison, likewise. */
  relics: true,
  enterArena: () => {},
  resetView: () => {},
}
