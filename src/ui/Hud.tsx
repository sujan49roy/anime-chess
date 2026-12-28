import { useCallback, useEffect, useRef, useState } from 'react'
import { useStory } from '../story/progress'
import { playSide } from '../story/StoryHost'
import { after, now } from '../clock'
import { ONLINE_READY } from '../game/online'
import { other, type Color, type PieceSymbol, type Promotion } from '../game/rules'
import { live } from '../scene/stage'
import { canTurn, sideways } from '../phone'
import { useSettings } from '../settings'
import { actions, savedMatch, useStore, type Level } from '../store'
import { SoundMix, Switch } from './SoundMix'

const GLYPH: Record<PieceSymbol, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }
const SIDE = { w: 'White', b: 'Black' }
const ORDER = 'qrbnp'

function useNames(): Record<Color, string> {
  const mode = useStore((s) => s.mode), you = useStore((s) => s.online?.you ?? 'w'), side = useStore((s) => s.side)
  if (mode === 'computer') return side === 'w' ? { w: 'You', b: 'Computer' } : { w: 'Computer', b: 'You' }
  if (mode === 'online') return you === 'w' ? { w: 'You', b: 'Friend' } : { w: 'Friend', b: 'You' }
  return SIDE
}

function Side({ color, name }: { color: Color; name: string }) {
  const { pieces, score, turn, wins, mode, result } = useStore()
  const taken = pieces.filter((p) => !p.square && p.color !== color).map((p) => p.type).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
  return (
    <div className={`side ${color}${mode && !result && turn === color ? ' active' : ''}`}>
      <div className="who"><b>{name}</b><small>{wins[color] === 1 ? '1 win' : `${wins[color]} wins`}</small></div>
      <output aria-label={`${name}: ${score[color]} points captured`}>{score[color]}</output>
      <div className={`taken ${other(color)}`} aria-hidden="true">{taken.map((t, i) => <i key={i}>{GLYPH[t]}{'\uFE0E'}</i>)}</div>
    </div>
  )
}

function useStatus(names: Record<Color, string>) {
  const { mode, turn, check, result, thinking, online } = useStore()
  if (!mode) return 'Choose a match'
  if (result) return 'Game over'
  if (mode === 'online') {
    if (online?.status === 'reconnecting') return 'Reconnecting'
    if (online?.status === 'waiting') return 'Waiting for your friend'
    if (online?.status === 'paused') return 'Paused. Your friend lost connection.'
  }
  const turnText = thinking ? 'Computer is thinking' : names[turn] === 'You' ? 'Your turn' : `${names[turn]} to move`
  return check ? `Check. ${turnText}` : turnText
}

/** Points, captured pieces, wins and whose turn it is, for whoever asks to see them. */
function Score({ close }: { close(): void }) {
  const names = useNames(), status = useStatus(names), alert = useStore((s) => !!s.check && !s.result), box = useRef<HTMLElement>(null)
  useEffect(() => {
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('pointerdown', outside, true); addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', outside, true); removeEventListener('keydown', key) }
  }, [close])
  return (
    <section className="score" role="dialog" aria-label="Score" ref={box}>
      <Side color="w" name={names.w} />
      <p className={alert ? 'status alert' : 'status'}>{status}</p>
      <Side color="b" name={names.b} />
      <button className="plain" autoFocus onClick={close}>Close</button>
    </section>
  )
}
/** The turn is read out to those who listen to the page; the screen itself stays clear. */
function Spoken() { return <p className="hidden" role="status">{useStatus(useNames())}</p> }

const LEVELS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] as const

/** The player first chooses whom to play, and then presses Play. */
function Start() {
  const [rival, setRival] = useState<'friend' | 'computer'>(ONLINE_READY ? 'friend' : 'computer'), [level, setLevel] = useState<Level>(useStore.getState().level), [side, setSide] = useState<Color>(useStore.getState().side)
  const notice = useStore((s) => s.notice), [left] = useState(savedMatch)
  return (
    <form className="panel start" aria-label="Choose a match" onSubmit={(e) => { e.preventDefault(); if (rival === 'friend') actions.goOnline(null); else actions.start('computer', level, side) }}>
      <h2>Choose a match</h2>
      {notice && <p className="notice" role="alert">{notice}</p>}
      {left && <button type="button" className="gold left" onClick={actions.resume}>Continue your match<small>{SIDE[left.side]} against the computer, move {Math.floor(left.moves.length / 2) + 1}</small></button>}
      <fieldset className="rivals">
        <legend className="hidden">Who you play</legend>
        <label><input type="radio" name="rival" checked={rival === 'friend'} disabled={!ONLINE_READY} onChange={() => setRival('friend')} />
          <span><b>A friend, online</b><small>{ONLINE_READY ? 'You get a link to send them.' : 'Works once the game server is hosted.'}</small></span></label>
        <label><input type="radio" name="rival" checked={rival === 'computer'} onChange={() => setRival('computer')} />
          <span><b>The computer</b><small>You choose your side.</small></span></label>
      </fieldset>
      {rival === 'computer' && <fieldset className="sides">
        <legend className="hidden">Your side</legend>
        {(['w', 'b'] as const).map((c) => <label key={c}><input type="radio" name="side" checked={side === c} onChange={() => setSide(c)} /><span><i className={c} aria-hidden="true">♚︎</i>{SIDE[c]}</span></label>)}
      </fieldset>}
      {rival === 'computer' && <fieldset className="levels">
        <legend className="hidden">Computer level</legend>
        {LEVELS.map(([l, name]) => <label key={l}><input type="radio" name="level" checked={level === l} onChange={() => setLevel(l)} /><span>{name}</span></label>)}
      </fieldset>}
      <button className={left ? 'play' : 'gold play'}>{left ? 'Start a new match' : 'Play'}</button>
      {canTurn() ? <button type="button" className="plain turn" onClick={() => void sideways()}>Turn sideways and fill the screen</button> : <small className="turn">Turn your phone sideways for a wider view.</small>}
    </form>
  )
}

function Invite({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false)
  const link = code ? `${location.origin}${location.pathname}?match=${code}` : ''
  const field = useRef<HTMLInputElement>(null)
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { field.current?.select() }
  }
  return (
    <section className="panel" aria-label="Invite your friend">
      <h2>Invite your friend</h2>
      {code ? <>
        <p>Send them this link. The match starts when they open it.</p>
        <div className="link"><input id="invite" ref={field} readOnly value={link} aria-label="Match link" onFocus={(e) => e.target.select()} /><button className="gold" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button></div>
      </> : <p>Setting up the match.</p>}
      <button className="plain" onClick={actions.chooseMatch}>Cancel</button>
    </section>
  )
}

function Promote({ color }: { color: Color }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  return (
    <section className="panel" role="dialog" aria-label="Promote your pawn">
      <h2>Promote your pawn</h2>
      <div className={`promote ${color}`}>
        {([['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']] as [Promotion, string][]).map(([p, label], i) => (
          <button key={p} ref={i ? undefined : first} onClick={() => actions.promote(p)}><i aria-hidden="true">{GLYPH[p]}{'\uFE0E'}</i>{label}</button>
        ))}
      </div>
      <button className="plain" onClick={() => actions.promote(null)}>Take the move back</button>
    </section>
  )
}

function Over() {
  const names = useNames()
  const { result, mode, online, replay } = useStore(), calm = useSettings((s) => s.calm)
  const side = useStory((s) => s.side) // a match of the story can be tried again from the other side
  const [seen, setSeen] = useState(false)
  // Let the last move and the falling embers play out first.
  useEffect(() => after(Math.max(useSettings.getState().calm ? 1200 : 2200, live.settled - now() + 600), () => setSeen(true)), [])
  if (!result || !seen || replay) return null
  const by = result.by === 'agreement' ? 'You agreed a draw.' : `By ${result.by}.`
  const title = !result.winner ? 'It’s a draw' : names[result.winner] === 'You' ? 'You win' : `${names[result.winner]} wins`
  const asked = online?.asked, gone = online && !online.friendStays
  return (
    <section className="panel" role="dialog" aria-label="Game over">
      <h2>{title}</h2>
      <p>{by}{asked && asked !== online.you ? ' Your friend wants a rematch.' : ''}</p>
      {result.by === 'checkmate' && !side && !calm && <button onClick={actions.watch}>Watch the final moves</button>}
      {gone ? <p>Your friend has left.</p> : <button className="gold" disabled={!!asked && asked === online?.you} onClick={actions.restart}>
        {asked === online?.you && asked ? 'Waiting for your friend' : mode === 'online' ? 'Rematch' : 'Play again'}
      </button>}
      {side && <button className="plain" onClick={() => playSide(side === 'w' ? 'b' : 'w')}>Play as {side === 'w' ? 'Black' : 'White'}</button>}
      <button className="plain" onClick={actions.chooseMatch}>Choose another match</button>
    </section>
  )
}

/** Says in large letters what has just happened to a king, once the move that did it has landed. */
function Herald() {
  const names = useNames(), { move, check, result, mode } = useStore()
  const [shown, setShown] = useState<{ title: string; line: string; tone: string; seq: number } | null>(null)
  const latest = useRef(names)
  latest.current = names
  useEffect(() => {
    setShown(null)
    if (!mode || (!check && !result) || useStore.getState().replay) return
    const { turn } = useStore.getState(), you = (c: Color) => latest.current[c] === 'You'
    const say = result?.by === 'checkmate' ? { title: 'Checkmate', line: you(result.winner!) ? 'The enemy king has fallen.' : `${latest.current[turn] === 'You' ? 'Your' : `${SIDE[turn]}’s`} king has fallen.`, tone: you(turn) ? 'danger' : 'triumph' }
      : result?.by === 'stalemate' ? { title: 'Stalemate', line: 'No legal move is left, so nobody wins.', tone: 'quiet' }
        : result || !check ? null
          : { title: 'Check!', line: you(turn) ? 'Your king is in danger. Protect him.' : `${SIDE[turn]}’s king is in danger.`, tone: you(turn) || !you(other(turn)) ? 'danger' : 'triumph' }
    if (!say) return
    const at = live.lands * 1000 + 150
    const come = after(at, () => setShown({ ...say, seq: move.seq })), go = after(at + (result ? 4200 : 2800), () => setShown(null))
    return () => { come(); go() }
  }, [move, check, result, mode])
  return <div aria-live="assertive">{shown && <p key={shown.seq} className={`herald ${shown.tone}`}><b>{shown.title}</b><span>{shown.line}</span></p>}</div>
}

/** The edges of the screen burn while your own king is in check. */
function Alarm() {
  const names = useNames(), on = useStore((s) => (s.check && !s.result && s.mode ? s.turn : null))
  return on && (names[on] === 'You' || names[on] === SIDE[on]) ? <i className="alarm" aria-hidden="true" /> : null
}

/** Short messages under the score, some with an answer to give. */
function Messages() {
  const { mode, side, result, claim, turn, online, notice } = useStore()
  useEffect(() => { if (!notice || !mode) return; const t = setTimeout(actions.dismiss, 4000); return () => clearTimeout(t) }, [notice, mode])
  if (!mode) return null
  const me = online ? online.you : mode === 'computer' ? side : turn
  const wants = !result && online?.asked
  return (
    <div className="messages">
      {online && !result && (online.status === 'reconnecting' || online.status === 'paused') && <p className="toast">{online.status === 'paused' ? 'Paused. Your friend lost connection.' : 'Reconnecting'}</p>}
      {notice && <p className="toast" role="status">{notice}</p>}
      {wants && wants === me && <p className="toast" role="status">Waiting for your friend to agree to a restart.</p>}
      {wants && wants !== me && <p className="toast" role="alert">Your friend wants to start this game over.
        <button className="gold" onClick={() => actions.answerRestart(true)}>Restart</button><button onClick={() => actions.answerRestart(false)}>Keep playing</button></p>}
      {claim && !result && turn === me && <p className="toast" role="status">You can claim a draw ({claim}). <button className="gold" onClick={actions.claimDraw}>Claim draw</button></p>}
    </div>
  )
}

/** The one settings button, with everything that is not a chess move inside it. */
function Settings({ showScore }: { showScore?(): void }) {
  const [open, setOpen] = useState(false), [asking, setAsking] = useState<'restart' | 'quit' | null>(null)
  const { mode, moveCount, online, result } = useStore(), { calm } = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); setAsking(null) }
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('pointerdown', outside, true); addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', outside, true); removeEventListener('keydown', key) }
  }, [open])
  const [full, setFull] = useState(!!document.fullscreenElement), canFill = document.fullscreenEnabled
  useEffect(() => { const on = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', on); return () => document.removeEventListener('fullscreenchange', on) }, [])
  const friend = mode === 'online', started = !!mode && online?.status !== 'waiting', playing = started && !result && moveCount > 0
  const delay = online?.delay
  return (
    <div className="settings" ref={box}>
      <button className="gear" aria-label="Settings" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d="M10.2 1.8h3.6l.5 2.7 1.7.7 2.3-1.5 2.5 2.5-1.5 2.3.7 1.7 2.7.5v3.6l-2.7.5-.7 1.7 1.5 2.3-2.5 2.5-2.3-1.5-1.7.7-.5 2.7h-3.6l-.5-2.7-1.7-.7-2.3 1.5-2.5-2.5 1.5-2.3-.7-1.7-2.7-.5v-3.6l2.7-.5.7-1.7-1.5-2.3 2.5-2.5 2.3 1.5 1.7-.7ZM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z" /></svg>
      </button>
      {open && (
        <div className="menu" role="dialog" aria-label="Settings">
          {asking ? <>
            <p>{asking === 'restart' ? (friend ? 'Ask your friend to start this game over?' : 'Start this game over?') : playing ? (friend ? 'Quit the match? Your friend wins it.' : 'Quit this game? You cannot go on with it later.') : 'Leave this match?'}</p>
            <button className="danger" autoFocus onClick={() => { if (asking === 'restart') actions.restart(); else actions.quit(); close() }}>{asking === 'restart' ? (friend ? 'Ask to restart' : 'Restart') : 'Quit'}</button>
            <button onClick={() => setAsking(null)}>Keep playing</button>
          </> : <>
            {started && showScore && <button onClick={() => { close(); showScore() }}>Score</button>}
            {started && !friend && !result && <button onClick={() => { close(); actions.pause(true) }}>Pause</button>}
            {started && !result && <button disabled={!moveCount || !!online?.asked || online?.status === 'reconnecting'} onClick={() => setAsking('restart')}>Restart</button>}
            <button onClick={() => (mode ? setAsking('quit') : actions.quit())}>Quit</button>
            <SoundMix />
            <Switch label="Reduced effects" on={calm} change={(calm) => useSettings.setState({ calm })} />
            {canFill && <Switch label="Full screen" on={full} change={(on) => void (on ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen()).catch(() => {})} />}
            {delay?.you != null && <small>Delay to the server: you {delay.you} ms{delay.friend != null && `, friend ${delay.friend} ms`}</small>}
          </>}
        </div>
      )}
    </div>
  )
}

/** Everything stands still behind it until the player goes on. */
function Paused() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); actions.pause(false) } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  return (
    <div className="paused" role="dialog" aria-modal="true" aria-label="Paused">
      <h2>Paused</h2>
      <button className="play" autoFocus onClick={() => actions.pause(false)}>Resume</button>
    </div>
  )
}

export function Hud() {
  const phase = useStore((s) => s.phase), mode = useStore((s) => s.mode), promoting = useStore((s) => s.promoting)
  const result = useStore((s) => s.result), online = useStore((s) => s.online), paused = useStore((s) => s.paused), turn = useStore((s) => s.turn)
  useEffect(() => {
    const code = actions.invitedTo()
    if (code && ONLINE_READY && !useStore.getState().mode) actions.goOnline(code)
  }, [])
  const replay = useStore((s) => s.replay)
  // Out in the open nothing lies over the sky but the one small settings button.
  const [score, setScore] = useState(false), closeScore = useCallback(() => setScore(false), [])
  if (replay && phase === 'play') return <div className="hud reel"><button autoFocus onClick={actions.unwatch}>Skip</button></div>
  if (phase === 'universe') return <div className={`hud universe${paused ? ' still' : ''}`}><Settings />{paused && <Paused />}</div>
  return (
    <div className={`hud${paused ? ' still' : ''}`}>
      <Alarm />
      <Spoken />
      <button className="seat" aria-label="Back to my seat" title="Back to my seat" onClick={() => live.resetView()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v9H7zM5 13h14v3H5zM6 16h2.500v5H6zM15.500 16H18v5h-2.500z" /></svg></button>
      <Settings showScore={() => setScore(true)} />
      {score && mode && <Score close={closeScore} />}
      <Herald />
      <Messages />
      {!mode && <Start />}
      {mode === 'online' && online?.status === 'waiting' && <Invite code={online.code} />}
      {promoting && <Promote color={turn} />}
      {result && <Over />}
      {paused && <Paused />}
    </div>
  )
}
