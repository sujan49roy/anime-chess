import { beforeEach, describe, expect, it, vi } from 'vitest'

const kept = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) })
vi.stubGlobal('Worker', class { onmessage = null; postMessage() {} })
/** A page that has just been opened: nothing is remembered but what the browser has kept. */
async function opened() {
  vi.resetModules()
  const { actions, savedMatch, useStore } = await import('./store')
  useStore.setState({ phase: 'play' })
  return { actions, savedMatch, useStore, play: (...all: string[]) => all.forEach((u) => expect(actions.tryMove(u.slice(0, 2) as 'a1', u.slice(2, 4) as 'a1', false), u).toBe(true)) }
}

describe('a match against the computer', () => {
  beforeEach(() => kept.clear())
  it('goes on where it was when the page is opened again', async () => {
    const a = await opened()
    a.actions.start('computer', 'hard', 'w'); a.play('e2e4')
    const b = await opened()
    expect(b.savedMatch()).toMatchObject({ level: 'hard', side: 'w', moves: ['e2e4'], story: false })
    b.actions.resume()
    expect(b.useStore.getState()).toMatchObject({ mode: 'computer', level: 'hard', side: 'w', turn: 'b', moveCount: 1, thinking: true })
    expect(b.useStore.getState().pieces).toEqual(a.useStore.getState().pieces)
  })
  it('is let go of when the player leaves it, and not by a match with a friend', async () => {
    const a = await opened()
    a.actions.start('computer', 'easy', 'w'); a.play('e2e4')
    const b = await opened()
    b.actions.start('friend'); b.play('d2d4', 'd7d5')
    expect(b.savedMatch()?.moves).toEqual(['e2e4'])
    b.actions.resume(); b.actions.quit()
    expect(b.savedMatch()).toBeNull()
  })
  it('ignores what does not make sense', async () => {
    for (const bad of ['{', '{}', 'null', '{"level":"easy","side":"w","moves":["e2e5"]}', '{"level":"easy","side":"w","moves":["f2f3","e7e5","g2g4","d8h4"]}']) { kept.set('anime-chess:match', bad); expect((await opened()).savedMatch(), bad).toBeNull() }
  })
})

describe('the last moves shown again', () => {
  it('change nothing about the match', async () => {
    vi.useFakeTimers()
    const { actions, useStore, play } = await opened()
    actions.start('friend'); play('f2f3', 'e7e5', 'g2g4', 'd8h4')
    const end = useStore.getState(), seen: string[] = []
    expect(end).toMatchObject({ result: { winner: 'b', by: 'checkmate' }, wins: { w: 0, b: 1 } })
    const stop = useStore.subscribe((s) => s.move, ({ event }) => seen.push(event ? event.from + event.to : 'place'))
    actions.watch()
    await vi.advanceTimersByTimeAsync(60_000)
    stop()
    expect(seen).toEqual(['place', 'e7e5', 'g2g4', 'd8h4', 'place'])
    const { move: _, ...after } = useStore.getState(), { move: __, ...before } = end
    expect(after).toEqual(before)
    vi.useRealTimers()
  })
})
