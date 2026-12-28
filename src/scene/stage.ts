// Only the vector, so that the opening does not wait for the whole 3D library.
import { Vector3 } from 'three/src/math/Vector3.js'
import type { Color, PieceSymbol, Square } from '../game/rules'

/** One square is 1 unit and the board surface is y = 0. White sits at +Z. */
export const squareToWorld = (s: Square, out = new Vector3()) =>
  out.set(s.charCodeAt(0) - 97 - 3.5, 0, 3.5 - (+s[1] - 1))
export const worldToSquare = (x: number, z: number): Square | null => {
  const f = Math.floor(x + 4), r = Math.floor(4 - z)
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : (('abcdefgh'[f] + (r + 1)) as Square)
}
export const facing = (c: Color) => (c === 'w' ? Math.PI : 0)

const query = (q: string) => typeof matchMedia !== 'undefined' && matchMedia(q)
export const isSmall = () => innerWidth < 760 || !!(query('(pointer: coarse)') as MediaQueryList).matches

/** Things the 3D modules share that must not trigger React renders. */
export const live = {
  /** Set when pieces move, so shadows are redrawn only when needed. */
  shadowsDirty: true,
  dragging: null as string | null,
  dragPoint: new Vector3(),
  hover: null as Square | null,
  /** When the last move was made, and when the view was last turned by hand (performance.now). */
  movedAt: -1e9,
  stirred: -1e9,
  /** The newest move, in seconds from when it was played: when the piece lands. `settled` is when all of it is over (performance.now). */
  lands: 0.75,
  settled: -1e9,
  /** Its moments when the piece comes alive for it, in the same seconds. */
  alive: null as { type: PieceSymbol; wakes: number; goes: number; steps: number[]; blinks: number[]; /** From when until when it rolls. */ rolls: [number, number][]; folds: number; /** When the fallen one goes up in light. */ soars?: number } | null,
  /** Pieces that are off their squares as living bodies. */
  away: new Set<string>(),
  /** How fast the pieces act, where 1 is as they do in a match. Slower while the last moves are shown again. */
  pace: 1,
  /** Seconds of play the pieces have acted out. */
  clock: 0,
  /** The capture being filmed: where the two meet, which way the blow goes, and from when until when, in seconds of `clock`. */
  film: null as { at: Vector3; way: Vector3; /** Where all the other pieces stand. */ others: Vector3[]; from: number; until: number; /** How much further off than usual. */ reach?: number; /** When the last blow falls: until then the view closes in on them. */ blow?: number; /** Only from the side that `way` turns to the viewer, and level with whoever stands there: for a face. */ front?: boolean } | null,
  /** A captured piece has turned to light at this place, and now goes to its seat. */
  felled: (_id: string, _at: Vector3) => {},
  /** A piece comes back from the stands as light, which reaches its square after this many seconds. */
  returns: (_id: string, _wait: number) => {},
  /** Every piece forms on its square out of light that comes from its army. The first lands after `wait` seconds, the last `over` seconds later. */
  muster: (_wait: number, _over: number) => {},
  /** A pawn has become something greater on this square. */
  risen: (_id: string, _type: PieceSymbol, _at: Vector3) => {},
  /** Called when something heavy comes down on the board. The greater the reach, the further it is felt. */
  quake: (_x: number, _z: number, _power: number, _reach?: number) => {},
  /** A gust from this place bends the pieces around it. */
  gust: (_x: number, _z: number, _power: number) => {},
  /** Something to be heard now: a name from `sound.ts`, where it is, how loud, and in how many seconds. */
  hear: (_sound: string, _at?: { x: number; y: number; z: number } | null, _gain?: number, _wait?: number) => {},
  /** Something out in the sky to be heard now. How much of it reaches the ear depends on how open the view is. */
  sky: (_sound: string, _at: { x: number; y: number; z: number }, _gain?: number) => {},
  /** Where the crystal prison hangs. */
  prison: new Vector3(0, -99, 0),
  /** Lightning struck here, in the sky. The greater the power, the louder its thunder. */
  thunder: (_at: Vector3, _power: number) => {},
  /** Where the viewer's eye is, and which way is right. */
  eye: new Vector3(),
  right: new Vector3(1, 0, 0),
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
