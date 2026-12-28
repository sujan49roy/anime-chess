import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import { after, now, stand } from './clock'
import type { AiRequest, Level } from './game/ai.worker'
import { Online } from './game/online'
import type { MatchState } from './game/protocol'
import { Game, type Color, type Ending, type MoveEvent, type Piece, type Promotion, type Result, type Square } from './game/rules'
import { live } from './scene/stage'
import { calm } from './settings'
import { useStory } from './story/progress'

export type { Level }
export type Phase = 'landing' | 'universe' | 'play'
export type Mode = 'online' | 'computer' | 'friend'

export type OnlineStatus = MatchState['status'] | 'reconnecting'
export interface OnlineState {
  code: string | null
  status: OnlineStatus
  you: Color
  /** Who has asked for a new game and is waiting for an answer. */
  asked: Color | null
  friendStays: boolean
  /** Round trips to the server in ms, measured on each device. */
  delay: { you: number | null; friend: number | null }
}

export interface State {
  phase: Phase
  /** True from leaving the opening until the clouds have closed over it. */
  leaving: boolean
  mode: Mode | null
  /** Your colour against the computer. */
  side: Color
  level: Level
  pieces: Piece[]
  turn: Color
  check: Square | null
  /** Where the pieces that give the check stand. */
  checkers: Square[]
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
  /** The match stands still: nobody can move, and nothing moves or sounds. Never online, where a friend is playing too. */
  paused: boolean
  notice: string | null
  online: OnlineState | null
  /** The end of the match is being shown again: which part of it. The board then shows an earlier position, and nothing else changes. */
  replay: 'on' | 'last' | null
}

/** A match against the computer, kept on this device after every move, so that a closed page loses nothing. */
interface Saved { level: Level; side: Color; moves: string[]; wins: Record<Color, number>; /** Whether it is the match of the story. */ story: boolean }
const KEY = 'anime-chess:match'
const keep = (m: Saved | null) => { try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY) } catch { /* private mode */ } }
/** The match that was left unfinished, if there is one that can still be played. */
export function savedMatch(): (Saved & { game: Game }) | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    if (!m || !['easy', 'medium', 'hard'].includes(m.level) || !['w', 'b'].includes(m.side) || !Array.isArray(m.moves) || !m.moves.length) return null
    const game = new Game()
    for (const u of m.moves) if (typeof u !== 'string' || !play(game, u)) return null
    const won = (c: Color) => (Number.isInteger(m.wins?.[c]) ? m.wins[c] : 0)
    return game.result ? null : { level: m.level, side: m.side, moves: m.moves, wins: { w: won('w'), b: won('b') }, story: m.story === true, game }
  } catch { return null }
}

let game = new Game()
let worker: Worker | null = null
let request = 0
let net: Online | null = null
let round = 0
let resync: ReturnType<typeof setTimeout> | undefined
let seq = 0

const read = () => ({
  pieces: game.pieces, turn: game.turn, result: game.result, claim: game.claim, score: game.score,
  check: game.inCheck ? game.king(game.turn).square : null, checkers: game.checkers, moveCount: game.moves.length,
})
const lastOf = () => {
  const m = game.moves.at(-1)
  return m ? { from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square } : null
}
const CLEAR = { selected: null, targets: [] as Square[], promoting: null }

export const useStore = create<State>()(
  subscribeWithSelector((): State => ({
    phase: 'landing', leaving: false, mode: null, side: 'w', level: 'medium', ...read(), wins: { w: 0, b: 0 }, last: null,
    move: { seq: 0, event: null, dropped: false }, ...CLEAR, view: 'w', thinking: false, paused: false, notice: null, online: null, replay: null,
  })),
)
const set = useStore.setState
const get = useStore.getState

/** The colour the person at this screen may move right now, or null. */
export function movable(): Color | null {
  const s = get()
  if (!s.mode || s.paused || s.result || s.promoting || s.phase !== 'play') return null
  if (s.mode === 'friend') return s.turn
  if (s.mode === 'computer') return s.turn === s.side ? s.side : null
  // While the friend is away you may still move; they catch up when they return.
  return (s.online?.status === 'playing' || s.online?.status === 'paused') && s.online.you === s.turn ? s.turn : null
}

export const canMove = (square: Square) => game.targets(square).length > 0

function show(event: MoveEvent | null, dropped = false) {
  cut()
  set({ ...read(), ...CLEAR, last: lastOf(), move: { seq: ++seq, event, dropped } })
  const { mode, level, side, wins, result } = get()
  if (mode === 'computer') keep(game.moves.length && !result ? { level, side, moves: game.moves, wins, story: !!useStory.getState().side } : null)
}

/** How many moves are shown again at the end, and how slowly: the ones before, and the very last. */
const SHOWN = 3, SLOW = 0.8, SLOWEST = 0.55
let reel = 0
/** Ends what is being shown again, without putting the pieces back. */
function cut() { reel++; live.pace = 1; if (get().replay) set({ replay: null }) }
function reset() {
  actions.pause(false)
  request++
  game = new Game()
  show(null)
  set({ thinking: false, notice: null })
}
/** Counts a finished local game. Online wins come from the server. */
function tally() {
  const { result, mode, wins } = get()
  if (result?.winner && mode !== 'online') set({ wins: { ...wins, [result.winner]: wins[result.winner] + 1 } })
}

function askComputer() {
  if (get().mode !== 'computer' || game.turn === get().side || game.result) return
  worker ??= new Worker(new URL('./game/ai.worker.ts', import.meta.url), { type: 'module' })
  const id = ++request, began = now()
  set({ thinking: true })
  worker.onmessage = ({ data }: MessageEvent<{ id: number; move: string }>) => {
    if (data.id !== id) return
    // Leave time to see the player's own move before the answer, and let a living knight turn back first.
    const answer = () => {
      if (id !== request) return
      if (get().phase !== 'play' || live.cameraBusy) return void after(300, answer) // it waits until you can see the board
      const u = data.move
      set({ thinking: false })
      const e = game.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined)
      if (e) { show(e); tally() }
    }
    after(Math.max(0, (calm() ? 250 : 900) - (now() - began), live.settled - now() - 350), answer)
  }
  worker.postMessage({ id, fen: game.fen, moves: game.moves, level: get().level } satisfies AiRequest)
}

/** Our newest move while the server has not confirmed it, and when it was sent. */
let pending: { u: string; n: number; at: number; tries: number } | null = null

const play = (g: Game, u: string) => g.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined)
const online = (change: Partial<OnlineState>) => { const o = get().online; if (o) set({ online: { ...o, ...change } }) }

/** One confirmed move from the server: either our own, or the friend's. */
function moved(u: string, n: number) {
  if (pending?.n === n && pending.u === u) {
    console.info(`[delay] move ${n + 1} (${u}) confirmed in ${Math.round(performance.now() - pending.at)} ms`)
    pending = null
    clearTimeout(resync)
    return
  }
  if (n < game.moves.length && game.moves[n] === u) return // already here
  const e = n === game.moves.length ? play(game, u) : null
  // Anything that does not fit means this board is out of step, so ask for the whole match.
  if (!e) return askAgain()
  const o = get().online
  if (o?.delay.you != null) console.info(`[delay] friend's move ${n + 1} (${u}) took about ${Math.round((o.delay.you + (o.delay.friend ?? 0)) / 2)} ms to get here`)
  show(e)
}
/** An out-of-date move number is refused, and the refusal carries the true state. */
const askAgain = () => net?.send({ t: 'move', u: 'a1a1', n: -1 })

/** The full match from the server, which always wins over what this device shows. */
function receive(s: MatchState) {
  actions.unwatch()
  const newRound = s.round !== round, mine = game.moves
  round = s.round
  const agree = !newRound && s.moves.slice(0, mine.length).every((u, i) => u === mine[i]) && mine.slice(0, s.moves.length).every((u, i) => u === s.moves[i])
  const ahead = mine.length - s.moves.length
  if (agree && ahead === 1 && pending && pending.tries < 3 && !s.result) {
    // The server has not seen our newest move yet. Sending it twice is harmless.
    if (performance.now() - pending.at > 700) sendMove(pending.u, pending.n)
  } else if (agree && ahead <= 0) {
    pending = null
    clearTimeout(resync)
    for (const u of s.moves.slice(mine.length)) show(play(game, u))
  } else {
    // Rolled back: the server refused a move, or a new game began.
    pending = null
    clearTimeout(resync)
    game = new Game()
    for (const u of s.moves) play(game, u)
    show(null)
  }
  game.declared = s.result && !['checkmate', 'stalemate'].includes(s.result.by) ? s.result : null
  const me = s.you, o = get().online
  const refused = o?.asked === me && !s.asked && !newRound && !s.result
  set({
    ...(refused ? { notice: 'Your friend wants to keep playing.' } : {}),
    ...read(), wins: me === 'w' ? { w: s.wins.you, b: s.wins.friend } : { w: s.wins.friend, b: s.wins.you },
    ...(newRound ? { view: me } : {}),
  })
  online({ status: s.status, asked: s.asked, you: me, friendStays: s.friendStays })
}
function sendMove(u: string, n: number) {
  const again = pending?.u === u && pending.n === n ? pending : null
  pending = { u, n, at: again?.at ?? performance.now(), tries: (again?.tries ?? 0) + 1 }
  net?.send({ t: 'move', u, n })
  clearTimeout(resync)
  resync = setTimeout(() => { if (pending) askAgain() }, 4000)
}

const matchInUrl = () => new URLSearchParams(location.search).get('match')
function putMatchInUrl(code: string | null) {
  try { history.replaceState(null, '', code ? `?match=${code}` : location.pathname) } catch { /* sandboxed page */ }
}

export const actions = {
  invitedTo: matchInUrl,

  /** Leaves the landing page. The flash layer switches the phase while the screen is white. */
  launch: () => { if (get().phase === 'landing') set({ leaving: true }) },
  setPhase: (phase: Phase) => { if (get().phase !== phase) set({ phase, leaving: false, ...CLEAR }) },

  start(mode: 'computer' | 'friend', level?: Level, side: Color = 'w') {
    actions.leaveOnline()
    set({ mode, side, view: side, wins: { w: 0, b: 0 }, ...(level ? { level } : {}) })
    reset()
    askComputer()
  },
  goOnline(code: string | null) {
    actions.leaveOnline()
    reset()
    round = 0
    pending = null
    set({ mode: 'online', wins: { w: 0, b: 0 }, online: { code, status: 'waiting', asked: null, you: 'w', friendStays: true, delay: { you: null, friend: null } } })
    net = new Online(code, {
      joined: (c) => { putMatchInUrl(c); online({ code: c }) },
      state: receive,
      moved,
      delay: (you, friend) => online({ delay: { you, friend } }),
      lost: () => { if (get().promoting) show(null); online({ status: 'reconnecting' }) },
      failed: (message) => { net = null; actions.leaveOnline(); set({ mode: null, notice: message }) },
    })
  },
  pause(paused: boolean) {
    const { mode, result } = get()
    if (paused && (!mode || mode === 'online' || result)) return
    stand(paused)
    if (get().paused !== paused) set({ paused })
  },
  leaveOnline() {
    net?.send({ t: 'leave' })
    net?.close()
    net = null
    pending = null
    clearTimeout(resync)
    if (get().online) { putMatchInUrl(null); set({ online: null }) }
  },
  chooseMatch() { if (get().mode === 'computer') keep(null); actions.leaveOnline(); set({ mode: null }); reset() },
  /** Goes on with the match that was left. */
  resume() {
    const m = savedMatch()
    if (!m) return
    actions.leaveOnline()
    actions.pause(false)
    request++
    game = m.game
    useStory.setState({ side: m.story ? m.side : null })
    set({ mode: 'computer', level: m.level, side: m.side, view: m.side, wins: m.wins, thinking: false, notice: null })
    show(null)
    askComputer()
  },

  /** Shows the last moves of a match that ended in checkmate once more, slowly and from close by. */
  watch() {
    if (get().result?.by !== 'checkmate' || get().replay || calm()) return
    const { moves } = game, film = new Game(game.fen), first = Math.max(0, moves.length - SHOWN), id = ++reel
    const put = (event: MoveEvent | null) => {
      const m = film.moves.at(-1), n = film.moves.length
      live.pace = !event ? 1 : n === moves.length ? SLOWEST : SLOW
      set({ replay: n === moves.length ? 'last' : 'on', pieces: film.pieces, turn: film.turn, check: film.inCheck ? film.king(film.turn).square : null, checkers: film.checkers, last: m ? { from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square } : null, move: { seq: ++seq, event, dropped: false } })
    }
    const next = () => {
      if (id !== reel) return
      if (film.moves.length === moves.length) return actions.unwatch()
      put(play(film, moves[film.moves.length]))
      after(Math.max(0, live.settled - now()) + 400, next)
    }
    for (const u of moves.slice(0, first)) play(film, u)
    put(null)
    after(2600, next) // whoever fell in these moves comes back from the stands first
  },
  unwatch() { if (get().replay) show(null) },
  /** Leaves the match and the universe, back to the opening. */
  quit() { actions.chooseMatch(); set({ phase: 'landing', leaving: false }) },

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
    if (get().mode === 'online') sendMove(game.moves.at(-1)!, game.moves.length - 1)
    show(e, dropped)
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

  claimDraw() {
    if (get().mode === 'online') return net?.send({ t: 'claim' })
    game.claimDraw()
    set({ ...read(), ...CLEAR })
  },
  /** Starts the game over. Online, the friend has to agree first. */
  restart() {
    if (get().mode === 'online') return net?.send({ t: 'restart' })
    reset()
    askComputer()
  },
  answerRestart: (yes: boolean) => net?.send({ t: 'answer', yes }),
  dismiss: () => set({ notice: null }),
}
