import { spawn, type ChildProcess } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ClientMessage, MatchState, ServerMessage } from '../src/game/protocol.ts'
import { Bucket, Buckets, Tickets } from './limits.ts'
import { Lobby } from './match.ts'
import { MemoryStore, RedisStore, type Store } from './store.ts'

const tickets = new Tickets('test')
const settle = (ms = 0) => new Promise((r) => setTimeout(r, ms))

function player(lobby: Lobby, wait = 0, ip = 'x') {
  const got: ServerMessage[] = []
  let closed: string | null = null
  const s = lobby.connect({ send: (m) => got.push(structuredClone(m)), close: (why) => { closed = why; void s.close() } }, ip)
  const last = <T extends ServerMessage['t']>(t: T) => got.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined
  return {
    got, raw: s.message,
    send: async (m: ClientMessage) => { await s.message(JSON.stringify(m)); await settle(wait) },
    drop: async () => { await s.close(); await settle(wait) },
    state: (): MatchState => last('state')!.state, joined: () => last('joined')!, error: () => last('error'), moved: () => got.filter((m) => m.t === 'moved').map((m) => m.u),
    closed: () => closed,
  }
}
type P = ReturnType<typeof player>
async function table(lobby = new Lobby(new MemoryStore(), tickets), other = lobby, wait = 0) {
  const a = player(lobby, wait), b = player(other, wait)
  await a.send({ t: 'create' })
  const { code } = a.joined()
  await b.send({ t: 'join', code: code.toLowerCase() })
  await settle(wait)
  return { lobby, a, b, code }
}
const line = async (a: P, b: P, moves: string, from = 0) => { for (const [i, u] of moves.split(' ').entries()) await ((i + from) % 2 ? b : a).send({ t: 'move', u, n: i + from }) }

describe('online matches', () => {
  it('seats two players and refuses a third', async () => {
    const { lobby, a, b, code } = await table()
    expect(a.state()).toMatchObject({ you: 'w', status: 'playing' })
    expect(b.state()).toMatchObject({ you: 'b', status: 'playing' })
    const c = player(lobby); await c.send({ t: 'join', code })
    expect(c.error()?.code).toBe('full')
    const d = player(lobby); await d.send({ t: 'join', code: 'NOPE99' })
    expect(d.error()?.code).toBe('not-found')
  })
  it('cannot be played alone', async () => {
    const a = player(new Lobby(new MemoryStore(), tickets)); await a.send({ t: 'create' })
    await a.send({ t: 'move', u: 'e2e4', n: 0 })
    expect(a.state()).toMatchObject({ moves: [], status: 'waiting' })
  })
  it('sends single moves, and only legal ones, in turn, once', async () => {
    const { a, b } = await table(), before = b.got.length
    await b.send({ t: 'move', u: 'e7e5', n: 0 })
    await a.send({ t: 'move', u: 'e2e5', n: 0 })
    expect(a.moved()).toEqual([])
    await a.send({ t: 'move', u: 'e2e4', n: 0 })
    await a.send({ t: 'move', u: 'e2e4', n: 0 })
    await b.send({ t: 'move', u: 'd2d4', n: 1 })
    expect(b.moved()).toEqual(['e2e4'])
    // The other player heard about the good move only, as a single short message.
    expect(b.got.slice(before).filter((m) => m.t === 'moved')).toEqual([{ t: 'moved', u: 'e2e4', n: 0 }])
    expect(a.state().moves).toEqual(['e2e4']) // the duplicate was answered with the true state
  })
  it('pauses on a dropped connection, gives the seat back, and closes the older tab', async () => {
    const { lobby, a, b, code } = await table()
    await line(a, b, 'e2e4 e7e5')
    await b.drop(); expect(a.state().status).toBe('paused')
    const again = player(lobby); await again.send({ t: 'join', code, token: b.joined().token })
    expect(again.state()).toMatchObject({ you: 'b', moves: ['e2e4', 'e7e5'], status: 'playing' })
    const tab = player(lobby); await tab.send({ t: 'join', code, token: b.joined().token })
    expect(again.closed()).toBe('elsewhere')
    expect(a.state().status).toBe('playing')
  })
  it('lets one browser hold both seats in two tabs', async () => {
    const lobby = new Lobby(new MemoryStore(), tickets), a = player(lobby); await a.send({ t: 'create' })
    const b = player(lobby); await b.send({ t: 'join', code: a.joined().code, token: a.joined().token, fresh: true })
    expect(a.closed()).toBeNull()
    expect(b.state().you).toBe('b')
  })
  it('scores a win once and swaps colours when both want another game', async () => {
    const { a, b } = await table()
    await line(a, b, 'f2f3 e7e5 g2g4 d8h4')
    expect(b.state()).toMatchObject({ status: 'finished', wins: { you: 1, friend: 0 } })
    await a.send({ t: 'restart' }); expect(b.state()).toMatchObject({ asked: 'w', round: 1 })
    await b.send({ t: 'restart' })
    expect(a.state()).toMatchObject({ round: 2, you: 'b', moves: [], result: null, wins: { you: 0, friend: 1 } })
  })
  it('restarts a game in progress only if the other player agrees', async () => {
    const { a, b } = await table()
    await line(a, b, 'e2e4 e7e5')
    await a.send({ t: 'restart' })
    await a.send({ t: 'answer', yes: true }); expect(a.state().round).toBe(1) // nobody agrees with themselves
    await b.send({ t: 'answer', yes: false }); expect(a.state()).toMatchObject({ asked: null, round: 1, moves: ['e2e4', 'e7e5'] })
    await a.send({ t: 'restart' }); await b.send({ t: 'answer', yes: true })
    expect(b.state()).toMatchObject({ round: 2, you: 'b', moves: [] })
  })
  it('gives the win to the player who stays when the other quits', async () => {
    const { a, b } = await table()
    await line(a, b, 'e2e4 e7e5')
    await b.send({ t: 'leave' })
    expect(a.state()).toMatchObject({ status: 'finished', friendStays: false, result: { winner: 'w', by: 'resignation' }, wins: { you: 1, friend: 0 } })
  })
  it('ignores unreadable messages and drops a flood', async () => {
    const { a, b } = await table()
    for (const junk of ['{', 'null', '5', '{"t":"move"}', '{"t":"move","u":{},"n":0}', '{"t":"move","u":"e2e4x","n":0}']) await a.raw(junk)
    expect(b.moved()).toEqual([])
    for (let i = 0; i < 20; i++) await a.raw('{"t":"claim"}')
    expect(a.closed()).toBe('flood')
  })
  it('limits how many matches one address can start', async () => {
    const lobby = new Lobby(new MemoryStore(), tickets)
    const all = Array.from({ length: 14 }, () => player(lobby, 0, 'one')); for (const p of all) await p.send({ t: 'create' })
    expect(all.filter((p) => p.error()?.code === 'slow-down')).toHaveLength(2)
    const other = player(lobby, 0, 'two'); await other.send({ t: 'create' }); expect(other.joined()).toBeTruthy()
  })
})

describe('limits and tickets', () => {
  it('refills a bucket over time', () => {
    const b = new Bucket(5, 3), t = Date.now()
    expect([b.take(t), b.take(t), b.take(t), b.take(t), b.take(t + 200)]).toEqual([true, true, true, false, true])
    const many = new Buckets(1000, 1); many.take('a'); many.sweep()
  })
  it('refuses forged, borrowed and expired tickets', () => {
    const t = tickets.issue('ABCDEF', 1)
    expect(tickets.read(t, 'ABCDEF')).toBe(1)
    expect(tickets.read(t.replace('.1.', '.0.'), 'ABCDEF')).toBeNull()
    expect(tickets.read(t, 'OTHERS')).toBeNull()
    expect(tickets.read(t, 'ABCDEF', Date.now() + 9e7)).toBeNull()
    expect(new Tickets('else').read(t, 'ABCDEF')).toBeNull()
  })
})

const url = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6399'
let redis: ChildProcess | undefined
const up = await (async () => {
  if (process.env.TEST_REDIS_URL) return true
  redis = spawn('redis-server', ['--port', '6399', '--save', '', '--appendonly', 'no'], { stdio: 'pipe' })
  return new Promise<boolean>((ok) => { redis!.on('error', () => ok(false)); redis!.stdout!.on('data', (d) => { if (String(d).includes('Ready to accept')) ok(true) }); setTimeout(() => ok(false), 4000) })
})()

/** Two lobbies stand in for two servers. Skipped where Redis is not installed. */
describe.skipIf(!up)('matches shared between servers', () => {
  const stores: Store[] = []
  const server = () => { const s = new RedisStore(url); stores.push(s); return new Lobby(s, tickets) }
  beforeAll(() => settle(50))
  afterAll(async () => { for (const s of stores) await s.close(); redis?.kill() })

  it('plays one match across two servers, and carries on after one is replaced', async () => {
    const { a, b, code } = await table(server(), server(), 30)
    await line(a, b, 'e2e4 e7e5 g1f3')
    expect(b.moved()).toEqual(['e2e4', 'e7e5', 'g1f3'])
    await b.drop()
    const back = player(server(), 30); await back.send({ t: 'join', code, token: b.joined().token })
    expect(back.state()).toMatchObject({ you: 'b', moves: ['e2e4', 'e7e5', 'g1f3'], status: 'playing' })
    await back.send({ t: 'move', u: 'b8c6', n: 3 })
    expect(a.moved().at(-1)).toBe('b8c6')
  })
  it('accepts one of two moves sent at the same moment', async () => {
    const { a, b } = await table(server(), server(), 30)
    await Promise.all([a.send({ t: 'move', u: 'e2e4', n: 0 }), a.send({ t: 'move', u: 'd2d4', n: 0 }), b.send({ t: 'move', u: 'e7e5', n: 0 })])
    expect(b.moved()).toEqual(['e2e4'])
  })
})
