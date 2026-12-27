import * as THREE from 'three'
import type { Color, Square } from '../game/rules'

/** One square is 1 unit and the board surface is y = 0. White sits at +Z. */
export const squareToWorld = (s: Square, out = new THREE.Vector3()) =>
  out.set(s.charCodeAt(0) - 97 - 3.5, 0, 3.5 - (+s[1] - 1))
export const worldToSquare = (x: number, z: number): Square | null => {
  const f = Math.floor(x + 4), r = Math.floor(4 - z)
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : (('abcdefgh'[f] + (r + 1)) as Square)
}
export const facing = (c: Color) => (c === 'w' ? Math.PI : 0)

const query = (q: string) => typeof matchMedia !== 'undefined' && matchMedia(q)
const motion = query('(prefers-reduced-motion: reduce)')
export const reducedMotion = () => !!motion && motion.matches
export const isSmall = () => innerWidth < 760 || !!(query('(pointer: coarse)') as MediaQueryList).matches

/** Things the 3D modules share that must not trigger React renders. */
export const live = {
  /** Set when pieces move, so shadows are redrawn only when needed. */
  shadowsDirty: true,
  dragging: null as string | null,
  dragPoint: new THREE.Vector3(),
  hover: null as Square | null,
  enterArena: () => {},
  leaveArena: () => {},
}
