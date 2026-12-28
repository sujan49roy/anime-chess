import { SHARED_TWO } from './north'
import type { Scene } from './scenes'
import { SHARED_ONE } from './whitehaven'

/**
 * The eight planets of the story, told before a side is chosen. Each is a place that can be walked around
 * while its story goes on, with people who live there and go about their own day.
 */
export const SHARED: Scene[] = [...SHARED_ONE, ...SHARED_TWO]
export { birds, butterflies, CLOTHES, GARDEN, go } from './script'
