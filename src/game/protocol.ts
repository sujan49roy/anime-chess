import type { Color, Promotion, Result, Square } from './rules.ts'

/** Messages between the browser and the match server, sent as JSON over a WebSocket. */
export type ClientMessage =
  | { t: 'create' }
  | { t: 'join'; code: string; token?: string }
  | { t: 'move'; from: Square; to: Square; promotion?: Promotion; ply: number }
  | { t: 'resign' }
  | { t: 'draw'; answer: 'offer' | 'accept' | 'decline' | 'claim' }
  | { t: 'rematch' }

export interface MatchState {
  /** Goes up by one with every rematch. */
  round: number
  moves: string[]
  result: Result | null
  /** Your colour this round; colours swap on a rematch. */
  you: Color
  friend: 'waiting' | 'here' | 'away'
  drawOffer: Color | null
  rematch: Color | null
  wins: { you: number; friend: number }
}

export type ServerMessage =
  | { t: 'joined'; code: string; token: string }
  | { t: 'state'; state: MatchState }
  | { t: 'error'; code: 'not-found' | 'full' | 'busy' | 'bad-message'; message: string }
