import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useSettings } from '../settings'
import { SoundMix, Switch } from '../ui/SoundMix'
import { useStore } from '../store'
import { Director } from './director'
import { bit, useStory } from './progress'
import { around, VOW } from './universe'
import '@fontsource/crimson-pro/latin-500.css'
import '@fontsource/crimson-pro/latin-600.css'
import './story.css'
import type { Color } from '../game/rules'

/** The line drawings on the medallions. */
const DRAWN = {
  planets: <><circle cx="12" cy="12" r="4.6" /><path d="M4.2 15.4c-1.6-1.9 0-4.1 3-5.9M19.8 8.6c1.8 2-.3 4.7-4 6.7-3.8 2-8 2.7-10.2 1.5" /><path d="M18.4 3.4v3M16.9 4.9h3" /></>,
  door: <><path d="M6 20V10a6 6 0 0 1 12 0v10M4 20h16" /><path d="M10 20V11.4l5-1.8V20" /><circle cx="13.2" cy="14.8" r=".5" /></>,
  hourglass: <><path d="M7 4h10M7 20h10M8 4c0 4.4 3 5.4 3 8s-3 3.6-3 8M16 4c0 4.4-3 5.4-3 8s3 3.6 3 8" /><path d="M9.7 18.2c1-1.7 3.6-1.7 4.6 0zM12 12.500v3" /></>,
  sound: <><path d="M4 9.500v5h3.500L12.500 19V5L7.500 9.500z" /><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /></>,
  quiet: <><path d="M4 9.500v5h3.500L12.500 19V5L7.500 9.500z" /><path d="M16 9.500l5 5M21 9.500l-5 5" /></>,
  onward: <><path d="M5 12h12M12.5 6.5 18 12l-5.5 5.5" /><path d="M4 7.500v9" /></>,
  leave: <path d="M20.5 12H4M10 5.500 3.500 12l6.500 6.500" />,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />, ahead: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
}
/** A round gilded button. */
function Medal({ of, name, word, onClick, pressed, className = '', children }: { of: keyof typeof DRAWN; name: string; word?: string; onClick: () => void; pressed?: boolean; className?: string; children?: React.ReactNode }) {
  return (
    <button className={`medal ${className}`} onClick={onClick} aria-label={name} aria-pressed={pressed} title={word ? undefined : name}>
      <span className="medal-face"><svg className="medal-rim" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" /><circle cx="30" cy="30" r="22.5" /><path d="M30 0l2.6 4.500h-5.200zM30 60l2.6-4.500h-5.200zM0 30l4.5 2.600v-5.200zM60 30l-4.5 2.600v-5.200z" />{children}</svg><svg className="medal-sign" viewBox="0 0 24 24" aria-hidden="true">{DRAWN[of]}</svg></span>
      {word && <b>{word}</b>}
    </button>
  )
}
let walked = false // the hint about walking is given until it has been followed once

/** Everything the player sees and presses while the story is told. Loaded only when it is opened. */
export default function StoryMode({ onWake, onSide, onClose, onLost }: { /** The device has taken the graphics card away: everything has to be built anew. */ onLost?: () => void; /** The last blow has fallen: the match is set up behind it. */ onWake?: (side: Color) => void; /** The player chose a side and the match begins. */ onSide: (side: Color) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), veil = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null), ring = useRef<SVGCircleElement>(null), director = useRef<Director>(null)
  const s = useStory(), sound = useSettings((x) => x.sound), [side, setSide] = useState<Color | null>(null)
  const [mixing, setMixing] = useState(false), mixer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!mixing) return
    const outside = (e: Event) => { if (e.target instanceof Node && !mixer.current?.contains(e.target)) setMixing(false) }
    addEventListener('pointerdown', outside, true)
    return () => removeEventListener('pointerdown', outside, true)
  }, [mixing])
  const calls = useRef({ onWake, onSide, onClose }); calls.current = { onWake, onSide, onClose }
  if (s.free) walked = true

  useEffect(() => {
    const { open } = useStory.getState()
    useStory.setState({ view: 'loading', realm: null, line: null, card: false, paused: false, free: false, ended: false, failed: false, weighed: null, title: '' })
    const d = director.current = new Director({ canvas: canvas.current!, veil: veil.current!, line: () => line.current, labels: () => labels.current, ring: () => ring.current }, (chosen) => (chosen ? calls.current.onSide(chosen) : calls.current.onClose()), (side) => calls.current.onWake?.(side))
    if (open === 'ending') void d.finish(useStore.getState().result?.winner ?? null)
    else void document.fonts.load("400 62px 'Mochiy Pop One'").finally(() => d.story())
    box.current!.focus({ preventScroll: true })
    let here = true
    const seen = () => { if (here && !document.hidden) { here = false; document.removeEventListener('visibilitychange', seen); onLost?.() } }
    canvas.current!.addEventListener('webglcontextlost', () => { if (!here) return; if (document.hidden) document.addEventListener('visibilitychange', seen); else seen() })
    return () => { here = false; document.removeEventListener('visibilitychange', seen); d.dispose(); director.current = null }
  }, [])
  useEffect(() => {
    const held = new Set<string>(), /* right, up, ahead */ WAYS: Record<string, [number, number, number]> = { KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] }
    let fast = false
    const go = () => { let x = 0, y = 0, z = 0; for (const k of held) { x += WAYS[k][0]; y += WAYS[k][1]; z += WAYS[k][2] } director.current?.walk(Math.sign(x), Math.sign(y), Math.sign(z), fast) }
    const key = (e: KeyboardEvent) => {
      const d = director.current, { view, paused, open } = useStory.getState()
      if (e.key === 'Shift') { fast = true; go() }
      if (!d || e.ctrlKey || e.metaKey || e.altKey) return
      const planet = view === 'scene' && open === 'story' && d.onPlanet
      if (e.key === 'Escape') { if (view === 'choice' && useStory.getState().weighed) d.weigh(null); else if (planet || view === 'choice') void d.home(); else if (view === 'scene') d.pause(!paused); else if (view === 'universe') calls.current.onClose() }
      else if (view === 'scene' && e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); d.pause(!paused) }
      else if ((planet || view === 'choice' || (view === 'universe' && (e.code.startsWith('Key') || e.code === 'ArrowUp' || e.code === 'ArrowDown'))) && WAYS[e.code]) { e.preventDefault(); held.add(e.code); go() }
      else if (view === 'scene' && e.key === 'ArrowRight') d.skip()
      else if (view === 'universe' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.repeat) d.turn(e.key === 'ArrowRight' ? 1 : -1)
      else if (view === 'universe' && e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) d.begin()
    }
    const up = (e: KeyboardEvent) => { if (e.key === 'Shift') { fast = false; go() } if (held.delete(e.code)) go() }, none = () => { held.clear(); go() }
    addEventListener('keydown', key); addEventListener('keyup', up); addEventListener('blur', none)
    return () => { removeEventListener('keydown', key); removeEventListener('keyup', up); removeEventListener('blur', none) }
  }, [])

  // One finger or the mouse turns the view, two fingers or the right button move it, the wheel or a pinch zooms.
  const held = useRef(new Map<number, [number, number]>()), dragged = useRef(0)
  const drop = (e: PointerEvent) => { held.current.delete(e.pointerId) }
  const drag = (e: PointerEvent) => {
    const all = held.current, was = all.get(e.pointerId), d = director.current, high = canvas.current!.clientHeight
    if (!was || !d) return
    const x = e.clientX - was[0], y = e.clientY - was[1], other = [...all].find(([id]) => id !== e.pointerId)?.[1]
    dragged.current += Math.hypot(x, y)
    all.set(e.pointerId, [e.clientX, e.clientY])
    if (dragged.current <= 6) return // a press, so far
    const on = e.target as Element
    if (!on.hasPointerCapture(e.pointerId)) on.setPointerCapture(e.pointerId)
    if (other) { d.steer('zoom', Math.log(Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])) / Math.max(1, Math.hypot(e.clientX - other[0], e.clientY - other[1])))); d.steer('move', x / high / 2, y / high / 2) }
    else d.steer(e.buttons & 6 || e.shiftKey ? 'move' : 'turn', x / high, y / high)
  }
  useEffect(() => {
    const el = canvas.current!, wheel = (e: WheelEvent) => { e.preventDefault(); director.current?.steer('zoom', e.deltaY * (e.deltaMode ? 0.03 : 0.0011)) }
    const all: HTMLElement[] = [el, labels.current!]
    for (const x of all) x.addEventListener('wheel', wheel, { passive: false })
    return () => { for (const x of all) x.removeEventListener('wheel', wheel) }
  }, [])
  const grab = (e: PointerEvent) => { held.current.set(e.pointerId, [e.clientX, e.clientY]); if (held.current.size === 1) dragged.current = 0 }

  const spot = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2] as const }
  const lean = (c: Color | null) => { setSide(c); director.current?.consider(c) }
  const d = () => director.current
  const scenes = around(s.realm), names = [...scenes.map((x) => x.title), s.realm ? VOW[s.realm] : 'Choose your side'], vow = s.realm && VOW[s.realm]
  const inside = s.view === 'scene', planet = inside && s.open === 'story' && !!s.title && scenes.some((x) => x.title === s.title), next = scenes[s.stop + 1]
  return (
    <div className={`story at-${s.view} for-${s.open} in-${s.realm ?? 'all'}${s.paused ? ' held' : ''}`} ref={box} tabIndex={-1} role="dialog" aria-label="Story mode">
      <canvas ref={canvas} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={grab} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={drop}
        onPointerMove={(e) => { const [x, y] = spot(e); drag(e); d()?.sway(x, y); if (!held.current.size) d()?.hover(x, y) }}
        onClick={(e) => { if (dragged.current <= 6) d()?.pick(...spot(e)) }} onDoubleClick={(e) => d()?.goto(...spot(e))} />
      <div className="story-veil" ref={veil} />
      {inside && !planet && <div className={`story-card${s.card ? ' on' : ''}`} aria-live="polite"><h2>{s.title}</h2></div>}
      {inside && s.line && <div key={s.line.text} ref={line} className={`story-line is-${s.line.at}${s.line.who ? '' : ' told'}`} aria-live="polite">{s.line.who && <b>{s.line.who}</b>}<span>{s.line.text}</span></div>}

      {s.failed && <div className="story-wait"><span>This part of the story could not be loaded. Check your connection.</span><button className="gold" onClick={onClose}>Back</button></div>}

      <div className="story-names" ref={labels} aria-hidden="true" hidden={s.view !== 'universe'} onContextMenu={(e) => e.preventDefault()} onPointerDown={grab} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
        {names.map((n, i) => {
          const told = !!(s.told & bit(s.realm, i)) && i < scenes.length
          return <button key={`${s.realm}${n}`} tabIndex={-1} className={`${i === s.stop ? 'here' : ''}${told ? ' told' : ''}`} onClick={() => { if (dragged.current <= 6) d()?.visit(i); dragged.current = 0 }}><b>{n}</b></button>
        })}
      </div>
      {s.view === 'universe' && s.title && (
        <div className="story-guide">
          <button className="gold" onClick={() => d()?.begin()}>{s.stop < scenes.length ? (s.told & bit(s.realm, s.stop) ? 'See this story again' : 'Enter this story') : vow ? (s.told & bit(s.realm, scenes.length - 1) ? vow : 'First hear his story') : 'Choose'}</button>
          <nav className="story-list" aria-label="Stories">{names.map((n, i) => <button key={n} aria-current={i === s.stop || undefined} onClick={() => { if (i !== s.stop) d()?.visit(i) }}>{n}</button>)}</nav>
        </div>
      )}
      {s.view === 'universe' && s.title && !s.told && <p className="story-hint">{matchMedia('(pointer: coarse)').matches ? 'Drag to look around, two fingers to fly. Tap an island or a planet to go there' : 'Drag to look around, W A S D to fly, Q and E for down and up. Click an island or a planet to go there'}</p>}
      {planet && s.ended && (
        <div className="story-after">
          <button className={`gold${vow && !next ? ' vow' : ''}`} onClick={() => d()?.next()}>{next ? `Go on to: ${next.title}` : vow ?? 'Choose your side'}</button>
          {!(vow && !next) && <>
            <button onClick={() => void d()?.home()}>The timeline</button>
            <button onClick={() => d()?.again()}>Tell it again</button>
          </>}
        </div>
      )}
      {planet && !s.ended && !walked && <p className="story-hint">{matchMedia('(pointer: coarse)').matches ? 'Drag to look around, use two fingers to fly' : 'Drag to look around, W A S D to fly, Q and E for down and up'}</p>}
      {planet && s.free && !s.ended && <button className="story-follow" onClick={() => d()?.roam(false)}>Follow the story</button>}
      {s.view === 'choice' && s.weighed && (
        <div className="story-choice sure">
          <h2>{s.weighed === 'w' ? 'Stand with King Edward' : 'Stand with King Richard'}<small>{s.weighed === 'w' ? 'Wisdom' : 'Revenge'}</small></h2>
          <div className="story-after"><button className="gold" onClick={() => void d()?.choose(s.weighed!)}>Confirm side</button><button onClick={() => { setSide(null); d()?.weigh(null) }}>Back</button></div>
        </div>
      )}
      {s.view === 'choice' && !s.weighed && (
        <div className="story-choice" onPointerLeave={() => lean(null)}>
          <h2>Two kings, and each has his reasons.<br />Whose will you carry?<small>{matchMedia('(pointer: coarse)').matches ? 'Drag to look around, use two fingers to fly' : 'Drag to look around, W A S D to fly'}</small></h2>
          {([['w', 'Wisdom', 'King Edward', 'Mercy is heavier than any sword. Stand with Edward if you believe that what is broken can still be mended.'], ['b', 'Revenge', 'King Richard', 'A wound that nobody will look at never closes. Stand with Richard if you believe that silence, too, is a crime.']] as const).map(([c, word, name, text]) => (
            <button key={c} className={`side-${c}${side === c ? ' on' : ''}`} onPointerEnter={() => lean(c)} onFocus={() => lean(c)} onClick={() => d()?.weigh(c)}>
              <small>{name}</small><strong>{word}</strong><span>{text}</span>
            </button>
          ))}
        </div>
      )}

      {s.view !== 'white' && s.view !== 'loading' && s.view !== 'flight' && <>
        <div className="story-left">
          {(planet || s.view === 'choice') && <Medal of="planets" name="Back to the timeline" word="Timeline" onClick={() => void d()?.home()} />}
          {s.view === 'universe' && s.realm && <Medal of="leave" name="Back to the choice of a side" word="Choose again" onClick={() => void d()?.rechoose()} />}
          {s.view === 'universe' && !s.realm && <Medal of="leave" name="Leave the story" word="Leave" onClick={onClose} />}
        </div>
        <div className="story-tools">
          {inside && !s.ended && <Medal of="hourglass" className={`sand${s.paused ? ' lying' : ''}`} name={s.paused ? 'Let the story go on' : 'Hold the story still'} pressed={s.paused} onClick={() => d()?.pause(!s.paused)}><circle ref={ring} className="medal-told" cx="30" cy="30" r="27" pathLength="1" strokeDasharray="1" strokeDashoffset="1" /></Medal>}
          {inside && !s.ended && <Medal of="onward" name={planet ? 'Skip to the end of this story' : 'Skip this scene'} onClick={() => d()?.skip()} />}
          <div className="story-sound" ref={mixer}>
            <Medal of={sound ? 'sound' : 'quiet'} name={sound ? 'Sound is on' : 'Sound is off'} pressed={mixing} onClick={() => setMixing(!mixing)} />
            {mixing && <div className="story-mix" role="group" aria-label="Sound"><Switch label="Sound" on={sound} change={(on) => { useSettings.setState({ sound: on }); if (on) dispatchEvent(new Event('pointerdown')) /* the game's sounds begin with a press while sound is on */ }} /><SoundMix /></div>}
          </div>
        </div>
      </>}
    </div>
  )
}
