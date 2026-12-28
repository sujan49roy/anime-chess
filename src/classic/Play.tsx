import { useEffect, useRef, useState } from 'react'
import { other, POINTS, type Color, type PieceSymbol } from '../game/rules'
import { Board } from './Board'
import { actions, movable, piecesAfter, remaining, useChess, type Clocks } from './game'
import { play } from './sound'

const SIDE = { w: 'White', b: 'Black' }
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
const ORDER = 'qrbnp'
const half = (n: number) => (n % 1 ? `${Math.floor(n) || ''}½` : String(n))

function useNames(): Record<Color, string> {
  const mode = useChess((s) => s.mode), you = useChess((s) => s.you)
  if (mode === 'local') return SIDE
  const them = mode === 'computer' ? 'Computer' : 'Friend'
  return you === 'w' ? { w: 'You', b: them } : { w: them, b: 'You' }
}

const SHAPES = {
  back: 'M15 5l-7 7 7 7', first: 'M18 5l-7 7 7 7M7 5v14', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', last: 'M6 5l7 7-7 7M17 5v14',
  flip: 'M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', flag: 'M5 21V4M5 4h13l-3 5 3 5H5',
  draw: 'M5 9h14M5 15h14', sound: 'M4 9.500v5h3.500L12.500 19V5L7.500 9.500zM16 9a4.200 4.200 0 0 1 0 6M18.500 6.500a7.800 7.800 0 0 1 0 11', mute: 'M4 9.500v5h3.500L12.500 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
  again: 'M19 12a7 7 0 1 1-2-5M17 2v5h-5', new: 'M12 5v14M5 12h14',
}
const Icon = ({ name }: { name: keyof typeof SHAPES }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPES[name]} /></svg>

function Time({ clocks, color }: { clocks: Clocks; color: Color }) {
  const turn = useChess((s) => s.turn), result = useChess((s) => s.result), warns = useChess((s) => s.sound && (s.mode === 'local' || s.you === color))
  const [, tick] = useState(0), told = useRef(false)
  const runs = clocks.since !== null && turn === color && !result, left = remaining(clocks, color, turn), low = left < 20_000
  useEffect(() => { if (!runs) return; const t = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(t) }, [runs])
  useEffect(() => { if (!low) told.current = false; else if (runs && !told.current) { told.current = true; if (warns) play('low') } }, [low, runs, warns])
  const all = Math.ceil(left / 1000), text = left < 10_000 ? (Math.floor(left / 100) / 10).toFixed(1) : `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`
  return <time className={`${runs ? 'runs' : ''}${low ? ' low' : ''}`} role="timer" aria-label={`${SIDE[color]} has ${text} left`}>{text}</time>
}

/** One player: name, points of the match, what they have captured, how far ahead they are, and their clock. */
function Player({ color, className }: { color: Color; className: string }) {
  const s = useChess(), names = useNames(), live = s.shown === s.moves.length, pieces = live ? s.pieces : piecesAfter(s.shown)
  const taken = pieces.filter((p) => !p.square && p.color !== color).map((p) => (p.id[2] === '2' || p.id[2] === '7' ? 'p' : p.type) as PieceSymbol).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
  const worth = (c: Color) => pieces.reduce((n, p) => n + (p.square && p.color === c ? POINTS[p.type] : 0), 0), lead = worth(color) - worth(other(color))
  const points = color === s.you ? s.points.you : s.points.them, away = s.mode === 'online' && color !== s.you && s.online?.status === 'paused'
  return (
    <section className={`player ${className}${!s.result && s.turn === color ? ' active' : ''}`} aria-label={names[color]}>
      <i className={`piece-art ${color}k`} aria-hidden="true" />
      <div>
        <p><b>{names[color]}</b>{s.mode === 'computer' && color !== s.you && <small>{LEVEL[s.level]}</small>}{away && <small>away</small>}</p>
        <p className="taken" aria-label={`Captured: ${taken.length}${lead > 0 ? `, ahead by ${lead}` : ''}`}>{taken.map((t, i) => <i key={i} className={`piece-art ${other(color)}${t}${taken[i - 1] && taken[i - 1] !== t ? ' next' : ''}`} />)}{lead > 0 && <span>+{lead}</span>}</p>
      </div>
      <output title="Games won" aria-label={`Score ${half(points)}`}>{half(points)}</output>
      {s.clocks && <Time clocks={s.clocks} color={color} />}
    </section>
  )
}

function Moves() {
  const moves = useChess((s) => s.moves), shown = useChess((s) => s.shown), box = useRef<HTMLOListElement>(null)
  // Keeps the shown move in sight without moving anything but the list.
  useEffect(() => {
    const list = box.current!, el = list.querySelector<HTMLElement>('[aria-current]')
    if (!el) { list.scrollTo(0, 0); return } // newer browsers answer with a promise, which is no clean-up
    const a = el.getBoundingClientRect(), b = list.getBoundingClientRect()
    list.scrollBy({ left: a.left - b.left - (b.width - a.width) / 2, top: a.top - b.top - (b.height - a.height) / 2 })
  }, [shown, moves.length])
  const pairs = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => i)
  const one = (n: number) => moves[n - 1] && <button aria-current={shown === n ? 'step' : undefined} onClick={() => actions.look(n)}>{moves[n - 1]}</button>
  return <ol className="moves" ref={box} aria-label="Moves">{pairs.length ? pairs.map((i) => <li key={i}><span>{i + 1}.</span>{one(i * 2 + 1)}{one(i * 2 + 2)}</li>) : <li className="none">The moves appear here.</li>}</ol>
}

function useStatus() {
  const s = useChess(), names = useNames()
  if (s.result) return s.result.winner ? `${names[s.result.winner]} won` : 'Draw'
  if (s.online && !s.online.friendStays) return 'Your friend has left'
  if (s.online?.status === 'reconnecting') return 'Reconnecting'
  if (s.online?.status === 'waiting') return 'Waiting for your friend'
  const turn = s.thinking ? 'Computer is thinking' : names[s.turn] === 'You' ? 'Your turn' : `${names[s.turn]} to move`
  return s.moves.at(-1)?.endsWith('+') ? `Check. ${turn}` : turn
}

/** The buttons of the game. A question takes their place, so that it never covers the board. */
function Controls() {
  const s = useChess(), friend = s.mode === 'online', { asking } = s
  const waiting = friend && s.online?.status === 'waiting', mine = movable(s)
  const ask = (text: string, yes: [string, () => void], no: [string, () => void] | null) => (
    <div className="ask" role="alertdialog" aria-label={text}><p>{text}</p><button className="yes" onClick={yes[1]}>{yes[0]}</button>{no && <button onClick={no[1]}>{no[0]}</button>}</div>
  )
  useEffect(() => { if (!s.notice) return; const t = setTimeout(actions.dismiss, 3500); return () => clearTimeout(t) }, [s.notice])
  const stay: [string, () => void] = ['Keep playing', () => actions.ask(null)]
  if (asking === 'leave') return ask('Leave the match? Your friend wins this game.', ['Leave', actions.leave], stay)
  if (asking === 'resign' && !s.result) return ask(s.mode === 'local' ? `${SIDE[s.turn]} resigns?` : 'Resign this game?', ['Resign', () => { actions.ask(null); actions.resign() }], stay)
  if (asking === 'draw' && !s.result) return ask(friend ? 'Offer a draw to your friend?' : 'Do both players agree to a draw?', [friend ? 'Offer draw' : 'Agree', () => { actions.ask(null); actions.draw() }], stay)
  if (friend && !s.result && !s.online?.friendStays) return <div className="ask"><p>Your friend has left the match.</p><button className="yes" onClick={actions.leave}>New game</button></div>
  if (friend && s.offer && s.offer !== s.you && !s.result) return ask('Your friend offers a draw.', ['Accept', actions.draw], ['Decline', actions.declineDraw])
  if (s.claim && mine) return ask(`You can claim a draw by ${s.claim}, or simply move on.`, ['Claim draw', actions.draw], null)
  if (s.notice) return <div className="ask"><p role="status">{s.notice}</p></div>
  const begun = s.moves.length > 0 && !waiting
  return (
    <div className="controls">
      <button className="ends" aria-label="First move" title="First move" disabled={!s.shown} onClick={() => actions.look(0)}><Icon name="first" /></button>
      <button aria-label="Previous move" title="Previous move" disabled={!s.shown} onClick={() => actions.look(s.shown - 1)}><Icon name="prev" /></button>
      <button aria-label="Next move" title="Next move" disabled={s.shown >= s.moves.length} onClick={() => actions.look(s.shown + 1)}><Icon name="next" /></button>
      <button className="ends" aria-label="Latest move" title="Latest move" disabled={s.shown >= s.moves.length} onClick={() => actions.look(s.moves.length)}><Icon name="last" /></button>
      {s.result ? <>
        <button className="named" disabled={friend && (!s.online?.friendStays || s.online.asked === s.you)} onClick={actions.again}><Icon name="again" />Rematch</button>
        <button className="named" onClick={actions.leave}><Icon name="new" />New game</button>
      </> : <>
        {!friend && <button className="named" disabled={!actions.canUndo()} onClick={actions.undo}><Icon name="undo" />Take back</button>}
        <button className="named" disabled={!begun || s.offer === s.you} onClick={() => (s.mode === 'computer' ? actions.draw() : actions.ask('draw'))}><Icon name="draw" />{s.offer === s.you ? 'Offered' : 'Draw'}</button>
        <button className="named" disabled={!begun} onClick={() => actions.ask('resign')}><Icon name="flag" />Resign</button>
      </>}
    </div>
  )
}

function Over() {
  const s = useChess(), names = useNames(), [seen, setSeen] = useState(false), [closed, setClosed] = useState(false), [copied, setCopied] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSeen(true), 700); return () => clearTimeout(t) }, [])
  const { result, online } = s
  if (!result || !seen || closed) return null
  const by = { resignation: 'by resignation', agreement: 'by agreement', timeout: result.winner ? 'on time' : 'time ran out, and the other side has only a king' }[result.by as string] ?? `by ${result.by}`
  const copy = async () => { try { await navigator.clipboard.writeText(actions.pgn()); setCopied(true) } catch { setCopied(false) } }
  const asked = online?.asked, mine = names[s.you], them = names[other(s.you)]
  return (
    <section className="card over" role="dialog" aria-label="Game over">
      <h2>{!result.winner ? 'Draw' : `${names[result.winner]} won`}</h2>
      <p>{by[0].toUpperCase() + by.slice(1)}</p>
      <p className="points"><span>{mine}</span><b>{half(s.points.you)} – {half(s.points.them)}</b><span>{them}</span></p>
      {online && !online.friendStays ? <p>Your friend has left.</p>
        : <button className="go" disabled={!!asked && asked === s.you} onClick={actions.again}>{asked && asked !== s.you ? 'Accept rematch' : asked ? 'Waiting for your friend' : 'Rematch'}</button>}
      <button onClick={actions.leave}>New game</button>
      <div><button className="quiet" onClick={() => setClosed(true)}>Look at the board</button><button className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy moves'}</button></div>
    </section>
  )
}

function Invite({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false), field = useRef<HTMLInputElement>(null)
  const link = code ? `${location.origin}${location.pathname}?match=${code}` : '', here = /^(localhost|127\.)/.test(location.hostname)
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { field.current?.select() } }
  return (
    <section className="card" aria-label="Invite your friend">
      <h2>Invite your friend</h2>
      {code ? <>
        <p>Send them this link. The game starts when they open it.</p>
        <input ref={field} readOnly value={link} aria-label="Match link" onFocus={(e) => e.target.select()} />
        <button className="go" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        {'share' in navigator && <button onClick={() => void navigator.share({ title: 'Chess', url: link }).catch(() => {})}>Share</button>}
        {here && <p><small>This address works only on this computer.</small></p>}
      </> : <p>Setting up the match.</p>}
      <button className="quiet" onClick={actions.leave}>Cancel</button>
    </section>
  )
}

/** A screen that goes dark while someone thinks would be a nuisance. */
function useBright(on: boolean) {
  useEffect(() => {
    if (!on || !matchMedia('(pointer: coarse)').matches) return
    let lock: WakeLockSentinel | null = null, done = false
    const keep = async () => { if (document.visibilityState === 'visible' && !done) try { const l = await navigator.wakeLock?.request('screen'); if (done) void l?.release(); else lock = l ?? null } catch { /* low battery */ } }
    void keep()
    document.addEventListener('visibilitychange', keep)
    return () => { done = true; document.removeEventListener('visibilitychange', keep); void lock?.release().catch(() => {}) }
  }, [on])
}

export function Play() {
  const s = useChess(), status = useStatus(), bottom = s.view, waiting = s.online?.status === 'waiting'
  useBright(!s.result)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return
      const { shown, moves } = useChess.getState(), to = { ArrowLeft: shown - 1, ArrowRight: shown + 1, ArrowUp: 0, Home: 0, ArrowDown: moves.length, End: moves.length }[e.key]
      if (to !== undefined) { e.preventDefault(); actions.look(to) } else if (e.key === 'f') actions.flip()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const leave = () => (s.online?.friendStays && !s.result && !waiting ? actions.ask('leave') : actions.leave())
  return (
    <main className={`play${s.clocks ? ' timed' : ''}`}>
      <header>
        <button aria-label="Back to the game choice" title="Back" onClick={leave}><Icon name="back" /></button>
        <p role="status">{status}</p>
        <button aria-label="Turn the board" title="Turn the board" onClick={actions.flip}><Icon name="flip" /></button>
        <button aria-label="Sound" aria-pressed={s.sound} title={s.sound ? 'Sound is on' : 'Sound is off'} onClick={() => actions.setSound(!s.sound)}><Icon name={s.sound ? 'sound' : 'mute'} /></button>
      </header>
      <Player color={other(bottom)} className="top" />
      <div className="field"><Board />{waiting && <Invite code={s.online!.code} />}{s.result && <Over key={s.moves.length + s.result.by} />}</div>
      <Player color={bottom} className="bottom" />
      <Moves />
      <Controls />
    </main>
  )
}
