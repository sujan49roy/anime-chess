import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientMessage, MatchState, ServerMessage } from '../src/game/protocol.ts'
import { Tickets } from './limits.ts'
import { Lobby } from './match.ts'
import { MemoryStore } from './store.ts'

function player(lobby: Lobby) {
  const got: ServerMessage[] = [], s = lobby.connect({ send: (m) => got.push(structuredClone(m)), close: () => {} }, 'x')
  const last = <T extends ServerMessage['t']>(t: T) => got.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }>
  return { send: async (m: ClientMessage) => { await s.message(JSON.stringify(m)); await vi.advanceTimersByTimeAsync(0) }, state: (): MatchState => last('state').state, moved: () => last('moved'), code: () => last('joined').code }
}
async function table(wish: Omit<Extract<ClientMessage, { t: 'create' }>, 't'> = {}) {
  vi.useFakeTimers()
  const lobby = new Lobby(new MemoryStore(), new Tickets('test')), a = player(lobby), b = player(lobby)
  await a.send({ t: 'create', ...wish })
  await b.send({ t: 'join', code: a.code() })
  return { a, b }
}
const wait = (s: number) => vi.advanceTimersByTimeAsync(s * 1000)
afterEach(() => { vi.useRealTimers() })

describe('matches of the 2D board', () => {
  it('gives the host the side they asked for', async () => {
    const { a, b } = await table({ side: 'b' })
    expect([a.state().you, b.state().you]).toEqual(['b', 'w'])
  })
  it('runs a clock from the third move, and adds time for each move', async () => {
    const { a, b } = await table({ time: { base: 60, add: 2 } })
    await wait(9); await a.send({ t: 'move', u: 'e2e4', n: 0 })
    await wait(9); await b.send({ t: 'move', u: 'e7e5', n: 1 })
    expect(a.moved().clock).toEqual({ w: 60_000, b: 60_000 })
    await wait(10); await a.send({ t: 'move', u: 'g1f3', n: 2 })
    expect(b.moved().clock).toEqual({ w: 52_000, b: 60_000 })
  })
  it('ends the game on time only when the time is really up', async () => {
    const { a, b } = await table({ time: { base: 30, add: 0 } })
    await a.send({ t: 'move', u: 'e2e4', n: 0 }); await b.send({ t: 'move', u: 'e7e5', n: 1 })
    await wait(29); await b.send({ t: 'flag' })
    expect(b.state()).toMatchObject({ result: null, clock: { w: 1000, b: 30_000 } })
    await wait(2); await a.send({ t: 'move', u: 'g1f3', n: 2 })
    expect(a.state()).toMatchObject({ result: { winner: 'b', by: 'timeout' }, clock: { w: 0 }, wins: { you: 0, friend: 1 } })
    await a.send({ t: 'restart' }); await b.send({ t: 'answer', yes: true })
    expect(a.state()).toMatchObject({ you: 'b', result: null, clock: { w: 30_000, b: 30_000 } })
  })
  it('lets a player resign, and refuses clocks that make no sense', async () => {
    const { a, b } = await table({ time: { base: 1, add: 999 } })
    expect(a.state().clock).toBeNull()
    await a.send({ t: 'resign' })
    expect(b.state()).toMatchObject({ result: { winner: 'b', by: 'resignation' }, wins: { you: 1, friend: 0 } })
  })
  it('agrees a draw only when both want it', async () => {
    const { a, b } = await table()
    await a.send({ t: 'draw' }); expect(b.state().offer).toBeNull() // not before the first move
    await a.send({ t: 'move', u: 'e2e4', n: 0 })
    await a.send({ t: 'draw' }); expect(b.state().offer).toBe('w')
    await a.send({ t: 'draw' }); expect(b.state().result).toBeNull()
    await b.send({ t: 'no-draw' }); expect(a.state().offer).toBeNull()
    await a.send({ t: 'draw' }); await b.send({ t: 'draw' })
    expect(a.state()).toMatchObject({ result: { winner: null, by: 'agreement' }, draws: 1, offer: null })
  })
})
