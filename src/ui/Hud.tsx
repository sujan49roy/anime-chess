import { useEffect, useRef, useState } from 'react'
import { useStory } from '../story/progress'
import { playSide } from '../story/StoryHost'
import { ONLINE_READY } from '../game/online'
import { other, type Color, type PieceSymbol, type Promotion } from '../game/rules'
import { live } from '../scene/stage'
import { useSettings } from '../settings'
import { actions, useStore, type Level } from '../store'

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

function Score() {
  const names = useNames(), status = useStatus(names)
  const alert = useStore((s) => !!s.check && !s.result)
  return (
    <header className="score">
      <Side color="w" name={names.w} />
      <p className={alert ? 'status alert' : 'status'} role="status">{status}</p>
      <Side color="b" name={names.b} />
    </header>
  )
}

function Start() {
  const [level, setLevel] = useState<Level>(useStore.getState().level)
  const notice = useStore((s) => s.notice)
  return (
    <section className="panel start" aria-label="Choose a match">
      <h2>Choose a match</h2>
      {notice && <p className="notice" role="alert">{notice}</p>}
      <div className="choice">
        <button className="gold" disabled={!ONLINE_READY} onClick={() => actions.goOnline(null)}>Play a friend online</button>
        <p>{ONLINE_READY ? 'You get a link to send them.' : 'Works once the game server is hosted.'}</p>
      </div>
      <div className="choice">
        <button onClick={() => actions.start('computer', level)}>Play the computer</button>
        <fieldset>
          <legend className="hidden">Computer level</legend>
          {(['easy', 'medium', 'hard'] as const).map((l) => (
            <label key={l}><input type="radio" name="level" checked={level === l} onChange={() => setLevel(l)} /><span>{l[0].toUpperCase() + l.slice(1)}</span></label>
          ))}
        </fieldset>
      </div>
      <div className="choice">
        <button onClick={() => actions.start('friend')}>Share this screen</button>
        <p>Two players take turns here.</p>
      </div>
    </section>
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
  const { result, mode, online } = useStore()
  const side = useStory((s) => s.side) // a match of the story can be tried again from the other side
  const [seen, setSeen] = useState(false)
  // Let the last move and the falling embers play out first.
  useEffect(() => { const t = setTimeout(() => setSeen(true), Math.max(2200, live.settled - performance.now() + 600)); return () => clearTimeout(t) }, [])
  if (!result || !seen) return null
  const by = result.by === 'agreement' ? 'You agreed a draw.' : `By ${result.by}.`
  const title = !result.winner ? 'It’s a draw' : names[result.winner] === 'You' ? 'You win' : `${names[result.winner]} wins`
  const asked = online?.asked, gone = online && !online.friendStays
  return (
    <section className="panel" role="dialog" aria-label="Game over">
      <h2>{title}</h2>
      <p>{by}{asked && asked !== online.you ? ' Your friend wants a rematch.' : ''}</p>
      {gone ? <p>Your friend has left.</p> : <button className="gold" disabled={!!asked && asked === online?.you} onClick={actions.restart}>
        {asked === online?.you && asked ? 'Waiting for your friend' : mode === 'online' ? 'Rematch' : 'Play again'}
      </button>}
      {side && <button className="plain" onClick={() => playSide(side === 'w' ? 'b' : 'w')}>Play as {side === 'w' ? 'Black' : 'White'}</button>}
      <button className="plain" onClick={actions.chooseMatch}>Choose another match</button>
    </section>
  )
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
      {notice && <p className="toast" role="status">{notice}</p>}
      {wants && wants === me && <p className="toast" role="status">Waiting for your friend to agree to a restart.</p>}
      {wants && wants !== me && <p className="toast" role="alert">Your friend wants to start this game over.
        <button className="gold" onClick={() => actions.answerRestart(true)}>Restart</button><button onClick={() => actions.answerRestart(false)}>Keep playing</button></p>}
      {claim && !result && turn === me && <p className="toast" role="status">You can claim a draw ({claim}). <button className="gold" onClick={actions.claimDraw}>Claim draw</button></p>}
    </div>
  )
}

function Switch({ label, on, change }: { label: string; on: boolean; change(on: boolean): void }) {
  return <button className="switch" role="switch" aria-checked={on} onClick={() => change(!on)}><span>{label}</span><i aria-hidden="true" /></button>
}

/** The one settings button, with everything that is not a chess move inside it. */
function Settings() {
  const [open, setOpen] = useState(false), [asking, setAsking] = useState<'restart' | 'quit' | null>(null)
  const { mode, moveCount, online, result } = useStore(), { sound, calm } = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); setAsking(null) }
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('pointerdown', outside, true); addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', outside, true); removeEventListener('keydown', key) }
  }, [open])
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
            <p>{asking === 'restart' ? (friend ? 'Ask your friend to start this game over?' : 'Start this game over?') : playing ? (friend ? 'Quit the match? Your friend wins it.' : 'Quit this game? It will not be saved.') : 'Leave this match?'}</p>
            <button className="danger" autoFocus onClick={() => { if (asking === 'restart') actions.restart(); else actions.chooseMatch(); close() }}>{asking === 'restart' ? (friend ? 'Ask to restart' : 'Restart') : 'Quit'}</button>
            <button onClick={() => setAsking(null)}>Keep playing</button>
          </> : <>
            {started && !result && <button disabled={!moveCount || !!online?.asked || online?.status === 'reconnecting'} onClick={() => setAsking('restart')}>Restart</button>}
            {mode && <button onClick={() => setAsking('quit')}>Quit</button>}
            <Switch label="Sound" on={sound} change={(sound) => useSettings.setState({ sound })} />
            <Switch label="Reduced effects" on={calm} change={(calm) => useSettings.setState({ calm })} />
            {delay?.you != null && <small>Delay to the server: you {delay.you} ms{delay.friend != null && `, friend ${delay.friend} ms`}</small>}
          </>}
        </div>
      )}
    </div>
  )
}

export function Hud() {
  const phase = useStore((s) => s.phase), mode = useStore((s) => s.mode), promoting = useStore((s) => s.promoting)
  const result = useStore((s) => s.result), online = useStore((s) => s.online), turn = useStore((s) => s.turn)
  useEffect(() => {
    const code = actions.invitedTo()
    if (code && ONLINE_READY && !useStore.getState().mode) actions.goOnline(code)
  }, [])
  // Out in the open nothing lies over the sky but the one small settings button.
  if (phase === 'universe') return <div className="hud universe"><Settings /></div>
  return (
    <div className="hud">
      <Score />
      <Settings />
      <Messages />
      {!mode && <Start />}
      {mode === 'online' && online?.status === 'waiting' && <Invite code={online.code} />}
      {promoting && <Promote color={turn} />}
      {result && <Over />}
    </div>
  )
}
