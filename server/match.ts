import { randomInt, randomUUID } from 'node:crypto'
import { Game, other, type Color, type Promotion, type Square } from '../src/game/rules.ts'
import type { ClientMessage, MatchState, ServerMessage } from '../src/game/protocol.ts'

export interface Client { send(message: ServerMessage): void; close(): void }
interface Player { token: string; client: Client | null; wins: number }

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no I, O, 0 or 1
const SQUARE = /^[a-h][1-8]$/

/** One table: two players, one game at a time. The server's game is the only one that counts. */
export class Match {
  game = new Game()
  round = 1
  players: Player[] = []
  drawOffer: Color | null = null
  rematch: Color | null = null
  touched = Date.now()
  private scored = false
  readonly code: string

  constructor(code: string) { this.code = code }

  /** The first player has White in round 1, and colours swap every round. */
  colorOf(p: Player): Color {
    return (this.players.indexOf(p) + this.round) % 2 ? 'w' : 'b'
  }

  join(client: Client, token?: string): Player | null {
    let player = token ? this.players.find((p) => p.token === token) : undefined
    if (!player) {
      // Someone who closed the tab comes back without a token: the link gives them the empty seat.
      player = this.players.length === 2 ? this.players.find((p) => !p.client) : undefined
      if (player) player.token = randomUUID()
      else if (this.players.length === 2) return null
      else this.players.push((player = { token: randomUUID(), client: null, wins: 0 }))
    }
    const old = player.client
    player.client = client
    if (old && old !== client) old.close()
    client.send({ t: 'joined', code: this.code, token: player.token })
    this.sync()
    return player
  }

  leave(player: Player, client: Client) {
    if (player.client !== client) return
    player.client = null
    this.sync()
  }

  handle(player: Player, m: ClientMessage) {
    const me = this.colorOf(player), g = this.game
    this.touched = Date.now()
    if (m.t === 'move') {
      const ok = this.players.length === 2 && g.turn === me && m.ply === g.moves.length &&
        SQUARE.test(m.from) && SQUARE.test(m.to) &&
        (m.promotion === undefined || ['q', 'r', 'b', 'n'].includes(m.promotion))
      if (ok && g.move(m.from as Square, m.to as Square, m.promotion as Promotion)) this.drawOffer = null
    } else if (m.t === 'resign') {
      if (this.players.length === 2) g.resign(me)
    } else if (m.t === 'draw' && !g.result && this.players.length === 2) {
      if (m.answer === 'offer') this.drawOffer ??= me
      if (m.answer === 'claim' && g.turn === me) g.claimDraw()
      if (this.drawOffer === other(me)) {
        if (m.answer === 'accept') g.agreeDraw()
        if (m.answer === 'accept' || m.answer === 'decline') this.drawOffer = null
      }
    } else if (m.t === 'rematch' && g.result) {
      if (this.rematch === other(me)) {
        this.game = new Game()
        this.round++
        this.rematch = this.drawOffer = null
        this.scored = false
      } else this.rematch = me
    }
    const result = this.game.result
    if (result && !this.scored) {
      this.scored = true
      this.drawOffer = null
      for (const p of this.players) if (this.colorOf(p) === result.winner) p.wins++
    }
    this.sync()
  }

  stateFor(player: Player): MatchState {
    const friend = this.players.find((p) => p !== player)
    return {
      round: this.round, moves: this.game.moves, result: this.game.result, you: this.colorOf(player),
      friend: !friend ? 'waiting' : friend.client ? 'here' : 'away',
      drawOffer: this.drawOffer, rematch: this.rematch,
      wins: { you: player.wins, friend: friend?.wins ?? 0 },
    }
  }
  private sync() {
    for (const p of this.players) p.client?.send({ t: 'state', state: this.stateFor(p) })
  }
}

export class Lobby {
  matches = new Map<string, Match>()
  private readonly max: number
  constructor(max = 2000) { this.max = max }

  create(): Match | null {
    if (this.matches.size >= this.max) return null
    let code: string
    do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    while (this.matches.has(code))
    const match = new Match(code)
    this.matches.set(code, match)
    return match
  }

  /** Forget tables that nobody is at: after 1 hour, or 10 minutes if no friend ever came. */
  sweep(now = Date.now()) {
    for (const [code, m] of this.matches) {
      const idle = now - m.touched
      if (m.players.some((p) => p.client)) continue
      if (idle > (m.players.length === 2 ? 3_600_000 : 600_000)) this.matches.delete(code)
    }
  }

  /** Handles one connection. Feed it every message, then call close(). */
  connect(client: Client) {
    let match: Match | null = null
    let player: Player | null = null
    const fail = (code: 'not-found' | 'full' | 'busy' | 'bad-message', message: string) => client.send({ t: 'error', code, message })
    return {
      message: (raw: string) => {
        let m: ClientMessage
        try { m = JSON.parse(raw) } catch { return fail('bad-message', 'That message could not be read.') }
        if (!m || typeof m !== 'object') return fail('bad-message', 'That message could not be read.')
        if (match && player) return match.handle(player, m)
        if (m.t === 'create') {
          const made = this.create()
          if (!made) return fail('busy', 'The server is full. Try again in a few minutes.')
          match = made
          player = made.join(client)
        } else if (m.t === 'join') {
          const found = this.matches.get(String(m.code).toUpperCase())
          if (!found) return fail('not-found', 'This match has ended or the link is wrong. Start a new match and send a new link.')
          player = found.join(client, typeof m.token === 'string' ? m.token : undefined)
          if (!player) return fail('full', 'Two players are already in this match.')
          match = found
          match.touched = Date.now()
        }
      },
      close: () => {
        if (match && player) { match.touched = Date.now(); match.leave(player, client) }
      },
    }
  }
}
