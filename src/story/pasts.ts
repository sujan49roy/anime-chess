import type { Color } from '../game/rules'
import { EDWARD } from './edward'
import { RICHARD } from './richard'
import type { Scene } from './scenes'

/** The planets that open once a side is chosen: that king's own life, from long ago to tonight. */
export const PASTS: Record<Color, Scene[]> = { w: EDWARD, b: RICHARD }
