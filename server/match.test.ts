import { describe, expect, it } from 'vitest'
import type { ClientMessage, MatchState, ServerMessage } from '../src/game/protocol.ts'
import { Lobby } from './match.ts'

function player(lobby: Lobby) {
  const got: ServerMessage[] = []
  let closed = false
  const s = lobby.connect({ send: (m) => got.push(structuredClone(m)), close: () => { closed = true } })
  const last = <T extends ServerMessage['t']>(t: T) => got.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined
  return {
    send: (m: ClientMessage) => s.message(JSON.stringify(m)), raw: s.message, leave: s.close,
    state: (): MatchState => last('state')!.state, joined: () => last('joined')!, error: () => last('error'),
    isClosed: () => closed,
  }
}
function table() {
  const lobby = new Lobby(), a = player(lobby), b = player(lobby)
  a.send({ t: 'create' })
  b.send({ t: 'join', code: a.joined().code.toLowerCase() })
  return { lobby, a, b, code: a.joined().code }
}
const line = (a: ReturnType<typeof player>, b: ReturnType<typeof player>, moves: string) =>
  moves.split(' ').forEach((u, ply) => (ply % 2 ? b : a).send({ t: 'move', from: u.slice(0, 2) as 'a1', to: u.slice(2, 4) as 'a1', ply }))

describe('online matches', () => {
  it('seats two players and refuses a third', () => {
    const { lobby, a, b, code } = table()
    expect(a.state()).toMatchObject({ you: 'w', friend: 'here' })
    expect(b.state()).toMatchObject({ you: 'b', friend: 'here' })
    const c = player(lobby); c.send({ t: 'join', code })
    expect(c.error()?.code).toBe('full')
    const d = player(lobby); d.send({ t: 'join', code: 'NOPE99' })
    expect(d.error()?.code).toBe('not-found')
  })
  it('cannot be played alone', () => {
    const a = player(new Lobby()); a.send({ t: 'create' })
    a.send({ t: 'move', from: 'e2', to: 'e4', ply: 0 })
    expect(a.state().moves).toEqual([])
  })
  it('accepts only legal moves, in turn, once', () => {
    const { a, b } = table()
    b.send({ t: 'move', from: 'e7', to: 'e5', ply: 0 }); expect(b.state().moves).toEqual([])
    a.send({ t: 'move', from: 'e2', to: 'e5', ply: 0 }); expect(b.state().moves).toEqual([])
    a.send({ t: 'move', from: 'e2', to: 'e4', ply: 0 })
    a.send({ t: 'move', from: 'e2', to: 'e4', ply: 0 })
    expect(b.state().moves).toEqual(['e2e4'])
    b.send({ t: 'move', from: 'd2', to: 'd4', ply: 1 }); expect(b.state().moves).toEqual(['e2e4'])
  })
  it('survives a dropped connection and closes the older tab', () => {
    const { lobby, a, b, code } = table()
    line(a, b, 'e2e4 e7e5')
    b.leave(); expect(a.state().friend).toBe('away')
    const again = player(lobby); again.send({ t: 'join', code, token: b.joined().token })
    expect(again.state()).toMatchObject({ you: 'b', moves: ['e2e4', 'e7e5'] })
    expect(a.state().friend).toBe('here')
    const tab = player(lobby); tab.send({ t: 'join', code, token: b.joined().token })
    expect(again.isClosed()).toBe(true)
    again.leave(); expect(a.state().friend).toBe('here')
  })
  it('gives an empty seat back to someone who reopens the link', () => {
    const { lobby, a, b, code } = table()
    line(a, b, 'e2e4')
    b.leave()
    const back = player(lobby); back.send({ t: 'join', code })
    expect(back.state()).toMatchObject({ you: 'b', moves: ['e2e4'] })
  })
  it('scores a win once and swaps colours when both want a rematch', () => {
    const { a, b } = table()
    line(a, b, 'f2f3 e7e5 g2g4 d8h4')
    expect(b.state().wins).toEqual({ you: 1, friend: 0 })
    a.send({ t: 'rematch' }); expect(b.state()).toMatchObject({ rematch: 'w', round: 1 })
    b.send({ t: 'rematch' })
    expect(a.state()).toMatchObject({ round: 2, you: 'b', moves: [], result: null, wins: { you: 0, friend: 1 } })
  })
  it('needs the other player to accept a draw', () => {
    const { a, b } = table()
    a.send({ t: 'draw', answer: 'offer' }); a.send({ t: 'draw', answer: 'accept' })
    expect(a.state().result).toBeNull()
    b.send({ t: 'draw', answer: 'accept' }); expect(a.state().result?.by).toBe('agreement')
  })
  it('ignores unreadable messages and clears abandoned tables', () => {
    const { lobby, a, b } = table()
    for (const junk of ['{', 'null', '5', '{"t":"move"}', '{"t":"move","from":{},"to":[],"ply":0}']) a.raw(junk)
    expect(b.state().moves).toEqual([])
    lobby.sweep(Date.now() + 9e6); expect(lobby.matches.size).toBe(1)
    a.leave(); b.leave(); lobby.sweep(Date.now() + 9e6); expect(lobby.matches.size).toBe(0)
  })
})
