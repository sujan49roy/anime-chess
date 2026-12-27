import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import type { AiRequest, Level } from './game/ai.worker'
import { Online } from './game/online'
import type { MatchState } from './game/protocol'
import { Game, other, type Color, type Ending, type MoveEvent, type Piece, type Promotion, type Result, type Square } from './game/rules'

export type { Level }
export type Phase = 'landing' | 'universe' | 'play'
export type Mode = 'online' | 'computer' | 'friend'

export interface State {
  phase: Phase
  /** Rises each time the flash fires; the flash layer plays once per value. */
  flash: number
  mode: Mode | null
  level: Level
  pieces: Piece[]
  turn: Color
  check: Square | null
  result: Result | null
  claim: Ending | null
  score: Record<Color, number>
  wins: Record<Color, number>
  last: { from: Square; to: Square } | null
  /** The newest move, for the 3D view to act out. Null event means "just place the pieces". */
  move: { seq: number; event: MoveEvent | null; dropped: boolean }
  moveCount: number
  selected: Square | null
  targets: Square[]
  promoting: { from: Square; to: Square; dropped: boolean } | null
  view: Color
  thinking: boolean
  drawOffer: Color | null
  notice: string | null
  online: { code: string | null; friend: MatchState['friend']; connected: boolean; rematch: Color | null; you: Color } | null
}

let game = new Game()
let worker: Worker | null = null
let request = 0
let net: Online | null = null
let round = 0
let server: MatchState | null = null
let resync: ReturnType<typeof setTimeout> | undefined
let seq = 0

const read = () => ({
  pieces: game.pieces, turn: game.turn, result: game.result, claim: game.claim, score: game.score,
  check: game.inCheck ? game.king(game.turn).square : null, moveCount: game.moves.length,
})
const lastOf = () => {
  const m = game.moves.at(-1)
  return m ? { from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square } : null
}
const CLEAR = { selected: null, targets: [] as Square[], promoting: null }

export const useStore = create<State>()(
  subscribeWithSelector((): State => ({
    phase: 'landing', flash: 0, mode: null, level: 'medium', ...read(), wins: { w: 0, b: 0 }, last: null,
    move: { seq: 0, event: null, dropped: false }, ...CLEAR, view: 'w', thinking: false, drawOffer: null, notice: null, online: null,
  })),
)
const set = useStore.setState
const get = useStore.getState

/** The colour the person at this screen may move right now, or null. */
export function movable(): Color | null {
  const s = get()
  if (!s.mode || s.result || s.promoting || s.phase !== 'play') return null
  if (s.mode === 'friend') return s.turn
  if (s.mode === 'computer') return s.turn === 'w' ? 'w' : null
  return s.online?.connected && s.online.friend !== 'waiting' && s.online.you === s.turn ? s.turn : null
}

export const canMove = (square: Square) => game.targets(square).length > 0

function show(event: MoveEvent | null, dropped = false) {
  set({ ...read(), ...CLEAR, last: lastOf(), move: { seq: ++seq, event, dropped } })
}
function reset() {
  request++
  game = new Game()
  show(null)
  set({ thinking: false, drawOffer: null, notice: null })
}
/** Counts a finished local game. Online wins come from the server. */
function tally() {
  const { result, mode, wins } = get()
  if (result?.winner && mode !== 'online') set({ wins: { ...wins, [result.winner]: wins[result.winner] + 1 } })
}

function askComputer() {
  if (get().mode !== 'computer' || game.turn !== 'b' || game.result) return
  worker ??= new Worker(new URL('./game/ai.worker.ts', import.meta.url), { type: 'module' })
  const id = ++request, began = performance.now()
  set({ thinking: true })
  worker.onmessage = ({ data }: MessageEvent<{ id: number; move: string }>) => {
    if (data.id !== id) return
    // Leave time to see the player's own move before the answer.
    setTimeout(() => {
      if (id !== request) return
      const u = data.move
      set({ thinking: false })
      const e = game.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined)
      if (e) { show(e); tally() }
    }, Math.max(0, 900 - (performance.now() - began)))
  }
  worker.postMessage({ id, fen: game.fen, moves: game.moves, level: get().level } satisfies AiRequest)
}

function receive(s: MatchState, fresh: boolean) {
  server = s
  clearTimeout(resync)
  const newRound = s.round !== round
  round = s.round
  const me = s.you
  const prefix = (a: string[], b: string[]) => a.every((m, i) => m === b[i])
  const mine = game.moves
  if (newRound || !prefix(mine.length < s.moves.length ? mine : s.moves, mine.length < s.moves.length ? s.moves : mine) || mine.length > s.moves.length + 1) {
    rebuild(s)
  } else if (mine.length > s.moves.length) {
    // Our newest move is not in the server's list yet: resend after a reconnect, else wait briefly.
    if (fresh) sendMove(mine.at(-1)!, s.moves.length)
    resync = setTimeout(() => { if (server) rebuild(server) }, 4000)
  } else {
    for (const u of s.moves.slice(mine.length)) show(game.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined))
  }
  game.declared = s.result && !['checkmate', 'stalemate'].includes(s.result.by) ? s.result : null
  set({
    ...read(), drawOffer: s.drawOffer,
    wins: me === 'w' ? { w: s.wins.you, b: s.wins.friend } : { w: s.wins.friend, b: s.wins.you },
    online: { ...get().online!, friend: s.friend, connected: true, rematch: s.rematch, you: me },
    ...(newRound ? { view: me } : {}),
  })
}
function rebuild(s: MatchState) {
  game = new Game()
  for (const u of s.moves) game.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined)
  show(null)
}
const sendMove = (u: string, ply: number) =>
  net?.send({ t: 'move', from: u.slice(0, 2) as Square, to: u.slice(2, 4) as Square, promotion: (u[4] as Promotion) || undefined, ply })

const matchInUrl = () => new URLSearchParams(location.search).get('match')
function putMatchInUrl(code: string | null) {
  try { history.replaceState(null, '', code ? `?match=${code}` : location.pathname) } catch { /* sandboxed page */ }
}

export const actions = {
  invitedTo: matchInUrl,

  /** Leaves the landing page. The flash layer switches the phase while the screen is white. */
  launch: () => { if (get().phase === 'landing') set({ flash: get().flash + 1 }) },
  setPhase: (phase: Phase) => { if (get().phase !== phase) set({ phase, ...CLEAR }) },

  start(mode: 'computer' | 'friend', level?: Level) {
    actions.leaveOnline()
    set({ mode, view: 'w', wins: { w: 0, b: 0 }, ...(level ? { level } : {}) })
    reset()
  },
  goOnline(code: string | null) {
    net?.close()
    reset()
    round = 0
    set({ mode: 'online', wins: { w: 0, b: 0 }, online: { code, friend: 'waiting', connected: false, rematch: null, you: 'w' } })
    net = new Online(code, {
      joined: (c) => { putMatchInUrl(c); set({ online: { ...get().online!, code: c, connected: true } }) },
      state: receive,
      lost: () => set({ online: { ...get().online!, connected: false } }),
      failed: (message) => { actions.leaveOnline(); set({ mode: null, notice: message }) },
    })
  },
  leaveOnline() {
    net?.close()
    net = null
    server = null
    clearTimeout(resync)
    if (get().online) { putMatchInUrl(null); set({ online: null }) }
  },
  chooseMatch() { actions.leaveOnline(); set({ mode: null }); reset() },

  select(square: Square | null) {
    const p = square && game.at(square)
    if (!p || p.color !== movable()) return set({ selected: null, targets: [] })
    set({ selected: square, targets: game.targets(square) })
  },
  /** Returns true if the move was played or is waiting for a promotion choice. */
  tryMove(from: Square, to: Square, dropped: boolean, promotion?: Promotion): boolean {
    if (movable() !== game.at(from)?.color || !game.targets(from).includes(to)) return false
    if (game.needsPromotion(from, to) && !promotion) {
      set({ promoting: { from, to, dropped }, selected: null, targets: [] })
      return true
    }
    const e = game.move(from, to, promotion)
    if (!e) return false
    if (get().mode === 'online') {
      sendMove(game.moves.at(-1)!, game.moves.length - 1)
      clearTimeout(resync)
      resync = setTimeout(() => { if (server && server.moves.length < game.moves.length && get().online?.connected) rebuild(server) }, 4000)
    }
    show(e, dropped)
    set({ drawOffer: null })
    tally()
    askComputer()
    return true
  },
  promote(p: Promotion | null) {
    const w = get().promoting
    if (!w) return
    set({ promoting: null })
    if (p) actions.tryMove(w.from, w.to, w.dropped, p)
    else show(null)
  },

  undo() {
    const { mode, result } = get()
    if (mode === 'online' || result || !mode) return
    request++
    if (mode === 'computer' && game.turn === 'w') game.undo()
    game.undo()
    show(null)
    set({ thinking: false, notice: null })
  },
  resign() {
    if (get().mode === 'online') return net?.send({ t: 'resign' })
    request++
    game.resign(get().mode === 'computer' ? 'w' : game.turn)
    set({ ...read(), ...CLEAR, thinking: false })
    tally()
  },
  draw(answer: 'offer' | 'accept' | 'decline' | 'claim') {
    const { mode, turn, score } = get()
    if (mode === 'online') return net?.send({ t: 'draw', answer })
    if (answer === 'claim') game.claimDraw()
    if (answer === 'accept') game.agreeDraw()
    if (answer === 'offer' && mode === 'computer') {
      // The computer accepts only once it is clearly behind on points.
      if (score.w - score.b >= 3) game.agreeDraw()
      else return set({ notice: 'The computer wants to play on.' })
    }
    set({ ...read(), ...CLEAR, drawOffer: answer === 'offer' && mode === 'friend' ? turn : null })
  },
  again() {
    if (get().mode === 'online') return net?.send({ t: 'rematch' })
    reset()
  },
  flip: () => set({ view: other(get().view) }),
  dismiss: () => set({ notice: null }),
}
