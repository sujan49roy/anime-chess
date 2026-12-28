import type { Color, Result } from './rules.ts'

/** Time for a whole game and what each move adds to it, in seconds. */
export interface TimeControl { base: number; add: number }
/** What each side has left, in milliseconds, at the moment the message was sent. */
export type Clock = Record<Color, number>

/**
 * Messages between the browser and the match server, as JSON over one WebSocket.
 * During play only single moves travel. The full match is sent on joining,
 * reconnecting, or when the server turns a move down.
 */
export type ClientMessage =
  /** The 2D board can ask for a side and for clocks. */
  | { t: 'create'; side?: Color; time?: TimeControl }
  /** `fresh` marks a newly opened tab, which should not push out another tab of the same player. */
  | { t: 'join'; code: string; token?: string; fresh?: boolean }
  /** `u` is from + to + promotion, such as e7e8q. `n` is how many moves came before it. */
  | { t: 'move'; u: string; n: number }
  | { t: 'claim' }
  | { t: 'resign' }
  /** Offers a draw, or takes the one that the friend has offered. */
  | { t: 'draw' }
  | { t: 'no-draw' }
  /** Someone's time seems to be up. The server looks at its own clock. */
  | { t: 'flag' }
  | { t: 'restart' }
  | { t: 'answer'; yes: boolean }
  | { t: 'leave' }
  /** Heartbeat. `rtt` is the last round trip this device measured, in ms. */
  | { t: 'ping'; at: number; rtt?: number }

export type MatchStatus = 'waiting' | 'playing' | 'paused' | 'finished'

export interface MatchState {
  /** Goes up by one with every restart or rematch. */
  round: number
  moves: string[]
  result: Result | null
  status: MatchStatus
  /** Your colour this round; colours swap after a finished game. */
  you: Color
  /** Who asked for a new game and is waiting for an answer. */
  asked: Color | null
  wins: { you: number; friend: number }
  /** False once the other player has quit for good. */
  friendStays: boolean
  /** Who has offered a draw. */
  offer: Color | null
  draws: number
  time: TimeControl | null
  clock: Clock | null
}

export type ServerMessage =
  | { t: 'joined'; code: string; token: string }
  | { t: 'state'; state: MatchState }
  | { t: 'moved'; u: string; n: number; clock?: Clock }
  | { t: 'pong'; at: number; friendRtt: number | null }
  /** The server is about to restart. Reconnect and carry on. */
  | { t: 'restarting' }
  | { t: 'error'; code: 'not-found' | 'full' | 'busy' | 'slow-down' | 'bad-message'; message: string }
