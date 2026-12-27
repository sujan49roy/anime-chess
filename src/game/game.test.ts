import { describe, expect, it } from 'vitest'
import { Engine } from './engine'
import { Game, START, type Promotion, type Square } from './rules'

const play = (g: Game, line: string) => {
  let last = null
  for (const u of line.split(' ')) {
    last = g.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, u[4] as Promotion)
    expect(last, u).not.toBeNull()
  }
  return last!
}
const SHUFFLE = 'g1f3 g8f6 f3g1 f6g8'

describe('special moves', () => {
  it('castles both ways and reports the rook', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(play(new Game(fen), 'e1g1').rook).toEqual({ id: 'wh1', from: 'h1', to: 'f1' })
    expect(play(new Game(fen), 'e1c1').rook).toEqual({ id: 'wa1', from: 'a1', to: 'd1' })
  })
  it('refuses to castle through an attacked square', () => {
    expect(new Game('5r1k/8/8/8/8/8/8/4K2R w K - 0 1').targets('e1')).not.toContain('g1')
  })
  it('takes en passant beside the destination, on the next move only', () => {
    const g = new Game()
    const e = play(g, 'e2e4 a7a6 e4e5 d7d5 e5d6')
    expect(e.capturedOn).toBe('d5')
    expect(g.score.w).toBe(1)
    const late = new Game()
    play(late, 'e2e4 a7a6 e4e5 d7d5 a2a3 a6a5')
    expect(late.targets('e5')).not.toContain('d6')
  })
  it('promotes to each piece, and waits for a choice', () => {
    for (const p of ['q', 'r', 'b', 'n'] as const) {
      const g = new Game('7k/P7/8/8/8/8/8/K7 w - - 0 1')
      expect(g.move('a7', 'a8')).toBeNull()
      expect(play(g, 'a7a8' + p).promotion).toBe(p)
      expect(g.at('a8')?.type).toBe(p)
    }
  })
})

describe('endings', () => {
  it('checkmate wins', () => {
    const g = new Game()
    play(g, 'f2f3 e7e5 g2g4 d8h4')
    expect(g.result).toEqual({ winner: 'b', by: 'checkmate' })
    expect(g.targets('e1')).toEqual([])
  })
  it('stalemate and too few pieces are draws', () => {
    expect(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result?.by).toBe('stalemate')
    expect(new Game('7k/8/6K1/8/8/8/8/8 b - - 0 1').result?.by).toBe('dead position')
  })
  it('goes on after 3 repetitions unless claimed, and stops at 5', () => {
    const g = new Game()
    play(g, SHUFFLE); expect(g.claim).toBeNull()
    play(g, SHUFFLE); expect(g.claim).toBe('repetition'); expect(g.result).toBeNull()
    play(g, SHUFFLE); expect(g.result).toBeNull()
    play(g, SHUFFLE); expect(g.result?.by).toBe('fivefold repetition')
    const c = new Game()
    play(c, `${SHUFFLE} ${SHUFFLE}`); c.claimDraw()
    expect(c.result).toEqual({ winner: null, by: 'repetition' })
  })
  it('50 moves can be claimed, 75 is automatic, and checkmate outranks it', () => {
    const fifty = new Game('7k/8/8/8/8/8/R7/K7 w - - 99 90')
    play(fifty, 'a2b2'); expect(fifty.claim).toBe('50-move rule'); expect(fifty.result).toBeNull()
    const auto = new Game('7k/8/8/8/8/8/R7/K7 w - - 149 90')
    play(auto, 'a2b2'); expect(auto.result?.by).toBe('75-move rule')
    const mate = new Game('7k/8/6K1/8/8/8/8/R7 w - - 149 90')
    play(mate, 'a1a8'); expect(mate.result?.by).toBe('checkmate')
  })
  it('resignation loses, or draws against a lone king; agreement draws', () => {
    const g = new Game(); g.resign('w'); expect(g.result).toEqual({ winner: 'b', by: 'resignation' })
    const lone = new Game('7k/8/8/8/8/8/R7/K7 w - - 0 1'); lone.resign('w'); expect(lone.result?.winner).toBeNull()
    const a = new Game(); a.agreeDraw(); expect(a.result?.by).toBe('agreement')
  })
  it('undo restores pieces, score and repetition count', () => {
    const g = new Game()
    play(g, 'e2e4 d7d5 e4d5'); expect(g.score.w).toBe(1)
    g.undo(); expect(g.score.w).toBe(0); expect(g.at('d5')?.color).toBe('b'); expect(g.turn).toBe('w')
  })
  it('a captured promoted piece counts as the pawn it was', () => {
    const g = new Game()
    play(g, 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 b8c6 b7a8q d8a8')
    expect(g.score.b).toBe(1)
  })
})

describe('computer opponent', () => {
  it.each([
    [START, 4, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ])('generates exactly the legal moves (%s)', (fen, depth, nodes) => {
    expect(new Engine(fen).perft(depth)).toBe(nodes)
  })
  it('finds mate in one and in two', () => {
    expect(new Engine('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1').think({ depth: 3, ms: 3000 })?.move).toBe('a1a8')
    const r = new Engine('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1').think({ depth: 5, ms: 5000 })
    expect(r?.move).toBe('a1a6')
  })
  it('finishes legal games against itself at every level', () => {
    for (const lv of [{ depth: 1, ms: 50, noise: 150 }, { depth: 2, ms: 50 }]) {
      const g = new Game()
      const e = new Engine(START)
      for (let i = 0; i < 80 && !g.result; i++) {
        const { move } = e.think(lv)!
        play(g, move); e.play(move)
      }
    }
  })
})
