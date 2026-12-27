import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useSettings } from '../settings'
import { useStore } from '../store'
import { Director, ending, memories } from './director'
import { useStory } from './progress'
import { SHARED } from './scenes'
import './story.css'
import type { Color } from '../game/rules'

const NAMES = [...SHARED.map((s) => s.title), 'The Crown']
const icons = { pause: 'M7 5h4v14H7zM13 5h4v14h-4z', play: 'M8 5v14l11-7z', skip: 'M5 5v14l9-7zM15 5h3v14h-3z', close: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z', sound: 'M4 9v6h4l5 5V4L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12', quiet: 'M4 9v6h4l5 5V4L8 9zM16 9.5l5 5M21 9.5l-5 5' }
const Icon = ({ of }: { of: keyof typeof icons }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[of]} fill="currentColor" stroke="currentColor" strokeWidth={of === 'sound' || of === 'quiet' ? 1.6 : 0} strokeLinecap="round" /></svg>

/** Everything the player sees and presses while the story is told. Loaded only when it is opened. */
export default function StoryMode({ onSide, onClose }: { /** The player chose a side and the match begins. */ onSide: (side: Color) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), veil = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), director = useRef<Director>(null)
  const s = useStory(), sound = useSettings((x) => x.sound), [side, setSide] = useState<Color | null>(null)
  const calls = useRef({ onSide, onClose }); calls.current = { onSide, onClose }

  useEffect(() => {
    const { open, side: playing, recall } = useStory.getState()
    useStory.setState({ view: 'loading', line: null, card: false, paused: false, waiting: false, failed: false, title: '', note: '' })
    const d = director.current = new Director(canvas.current!, veil.current!, (chosen) => (chosen ? calls.current.onSide(chosen) : calls.current.onClose()))
    if (open !== 'story') void d.recall(memories(playing!, ...recall), open === 'ending' ? ending(useStore.getState().result?.winner ?? null) : undefined)
    else void document.fonts.load("400 62px 'Mochiy Pop One'").finally(() => d.story())
    box.current!.focus({ preventScroll: true })
    return () => { d.dispose(); director.current = null }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const d = director.current, { view, paused, stop, seen, open } = useStory.getState()
      if (!d) return
      if (e.key === 'Escape') { if (view === 'scene' && !paused) d.pause(true); else if (view === 'choice') d.worlds(); else if (view === 'scene') d.pause(false); else if (open === 'story') calls.current.onClose() }
      else if (view === 'scene' && e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); d.pause(!paused) }
      else if (view === 'scene' && e.key === 'ArrowRight') d.skip()
      else if (view === 'universe' && e.key === 'ArrowRight' && stop < seen) d.visit(stop + 1)
      else if (view === 'universe' && e.key === 'ArrowLeft' && stop > 0) d.visit(stop - 1)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  // The universe can be turned with one finger or the mouse, moved with two fingers or the right button, and zoomed.
  const held = useRef(new Map<number, [number, number]>()), dragged = useRef(0)
  const drop = (e: PointerEvent) => { held.current.delete(e.pointerId) }
  const drag = (e: PointerEvent<HTMLCanvasElement>) => {
    const all = held.current, was = all.get(e.pointerId), d = director.current, high = e.currentTarget.clientHeight
    if (!was || !d) return
    const x = e.clientX - was[0], y = e.clientY - was[1], other = [...all].find(([id]) => id !== e.pointerId)?.[1]
    dragged.current += Math.hypot(x, y)
    if (dragged.current > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
    if (other) { d.steer('zoom', Math.log(Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])) / Math.max(1, Math.hypot(e.clientX - other[0], e.clientY - other[1])))); d.steer('move', x / high / 2, y / high / 2) }
    else d.steer(e.buttons & 6 || e.shiftKey ? 'move' : 'turn', x / high, y / high)
    all.set(e.pointerId, [e.clientX, e.clientY])
  }
  useEffect(() => {
    const el = canvas.current!, wheel = (e: WheelEvent) => { e.preventDefault(); director.current?.steer('zoom', e.deltaY * (e.deltaMode ? 0.03 : 0.0011)) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const spot = (e: PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2] as const }
  const lean = (c: Color | null) => { setSide(c); director.current?.consider(c) }
  const inside = s.view === 'scene', told = s.seen > s.stop
  return (
    <div className={`story at-${s.view} for-${s.open}`} ref={box} tabIndex={-1} role="dialog" aria-label="Story mode">
      <canvas ref={canvas} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { held.current.set(e.pointerId, [e.clientX, e.clientY]); if (held.current.size === 1) dragged.current = 0 }} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={drop}
        onPointerMove={(e) => { const [x, y] = spot(e); drag(e); director.current?.sway(x, y); if (!held.current.size) director.current?.hover(x, y) }} onClick={(e) => { if (dragged.current > 6) return; const [x, y] = spot(e as unknown as PointerEvent); director.current?.pick(x, y) }} />
      <div className="story-veil" ref={veil} />
      {inside && <><i className="story-bar top" /><i className="story-bar" /></>}
      {inside && <div className={`story-card${s.card ? ' on' : ''}`} aria-live="polite">{s.open === 'memory' && <small>A memory</small>}<h2>{s.title}</h2><p>{s.note}</p></div>}
      <p className={`story-line${s.line ? ' on' : ''}${s.line && !s.line.who ? ' told' : ''}`} aria-live="polite">{s.line && <>{s.line.who && <b>{s.line.who}</b>}<span>{s.line.text}</span></>}</p>

      {(s.view === 'loading' || s.waiting) && !s.failed && <p className="story-wait" role="status">{s.open === 'story' && s.view === 'loading' ? <><strong>The Sixty-Four</strong><span>A crown of light and ash</span></> : <span>Opening the scene</span>}<i /></p>}
      {s.failed && <div className="story-wait"><span>This part of the story could not be loaded. Check your connection.</span><button className="gold" onClick={onClose}>Back</button></div>}

      {s.view === 'universe' && s.title && (
        <div className="story-guide">
          <div className="story-now"><h2>{s.title}</h2><p>{told || s.stop === 8 ? s.note : 'The next part of the story'}</p></div>
          <button className="gold" onClick={() => director.current?.begin()}>{s.stop === 8 ? 'Choose a side' : told ? 'Watch again' : 'Begin'}</button>
          <p className="story-hint">Drag to look around, scroll or pinch to zoom.</p>
          <nav className="story-trail" aria-label="Scenes">
            {NAMES.map((n, i) => <button key={n + i} disabled={i > s.seen} aria-current={i === s.stop || undefined} className={i < s.seen ? 'told' : ''} aria-label={i > s.seen ? 'Not told yet' : n} title={i > s.seen ? undefined : n} onClick={() => director.current?.visit(i)}><i /></button>)}
          </nav>
        </div>
      )}
      {s.view === 'choice' && (
        <div className="story-choice" onPointerLeave={() => lean(null)}>
          <h2>Whose side are you on?</h2>
          {([['w', 'Wisdom', 'White', 'Play as Edward. Rescue William and Alice, win the trial and restore the universe.'], ['b', 'Revenge', 'Black', 'Play as Richard. Fight for Blackthorn, win the trial and fulfil your king’s demand.']] as const).map(([c, word, name, text]) => (
            <button key={c} className={`side-${c}${side === c ? ' on' : ''}`} onPointerEnter={() => lean(c)} onFocus={() => lean(c)} onClick={() => director.current?.choose(c)}>
              <small>{name}</small><strong>{word}</strong><span>{text}</span>
            </button>
          ))}
        </div>
      )}

      {s.view !== 'white' && <div className="story-tools">
        {inside && <button onClick={() => director.current?.pause(!s.paused)} aria-label={s.paused ? 'Go on' : 'Pause'} title={s.paused ? 'Go on' : 'Pause'}><Icon of={s.paused ? 'play' : 'pause'} /></button>}
        {inside && <button onClick={() => director.current?.skip()} aria-label="Skip this scene" title="Skip this scene"><Icon of="skip" /></button>}
        <button onClick={() => useSettings.setState({ sound: !sound })} aria-pressed={sound} aria-label="Sound" title="Sound"><Icon of={sound ? 'sound' : 'quiet'} /></button>
        {s.open === 'story' && <button onClick={onClose} aria-label="Leave the story" title="Leave the story"><Icon of="close" /></button>}
      </div>}
      {s.paused && <button className="story-paused gold" onClick={() => director.current?.pause(false)}>Go on</button>}
    </div>
  )
}
