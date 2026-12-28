import '@fontsource/great-vibes/latin-400.css'
import { useEffect, useRef, useState } from 'react'
import { hush, play, warm as fetchSounds, whenHeard } from '../audio/engine'
import { file } from '../files'
import { isSmall, live } from '../scene/stage'
import { calm, useSettings } from '../settings'
import { actions, useStore } from '../store'
import { useStory } from '../story/progress'
import { clouds } from '../story/dive'
import { fetchLater, openStory, warmStory } from '../story/StoryHost'
import './landing.css'

const clamp = (t: number) => Math.min(1, Math.max(0, t))
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const art = (name: string) => file(`opening/${name}.webp`)

/**
 * Six pictures along the road: two from the story that everyone knows, two from King Edward's past and two from King
 * Richard's, from daylight into the night. They show a mood and never a secret. Each carries a line to take along;
 * `shows` is only read out by screen readers. Reaching one makes no sound: the music carries the whole way.
 */
const PICTURES = [
  { art: 'family', shows: 'A queen and her daughter among dancing sparks', says: 'Courage is a small light that refuses to go out.' },
  { art: 'boys', shows: 'Two boys at a chessboard carved into a stone, below a great tree', says: 'Before the crowns, there were two friends and one board.' },
  { art: 'table', shows: 'Two children and a dark queen at a table with one candle', says: 'One small candle can hold back a whole winter.' },
  { art: 'letters', shows: 'An old king in white among flying letters', says: 'Even a golden crown casts a shadow.' },
  { art: 'riders', shows: 'Dark riders below a violet moon', says: 'When the dark rides out, the brave ride to meet it.' },
  { art: 'bargain', shows: 'A king in black in the snow, in violet light', says: 'Love never dies. Sometimes it puts on armour.' },
]

/** A soft storybook cloud: rounded puffs with a blush underneath. */
function Cloud({ seed }: { seed: number }) {
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const x = 44 + i * 39, hump = Math.sin(((i + 0.5) / 9) * Math.PI), v = Math.sin(seed * 12.9 + i * 78.2) * 0.5 + 0.5
    return { x, y: 146 - hump * (34 + v * 50), r: 27 + hump * 27 + v * 15 }
  })
  const id = `c${seed}`, blush = ['#ffd3cb', '#ffdcb5', '#dccdf2'][seed % 3]
  return (
    <svg viewBox="0 0 400 190" aria-hidden="true">
      <linearGradient id={id} x2="0" y2="1"><stop offset=".25" stopColor="#fffdf8" /><stop offset="1" stopColor={blush} /></linearGradient>
      <g fill={blush} opacity=".55" transform="translate(0 9)">{puffs.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} />)}<rect x="26" y="128" width="348" height="46" rx="23" /></g>
      <g fill={`url(#${id})`}>{puffs.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} />)}<rect x="22" y="122" width="356" height="46" rx="23" /></g>
    </svg>
  )
}

function Lantern() {
  return (
    <svg viewBox="0 0 80 130" aria-hidden="true">
      <path d="M40 0V16" stroke="#b87a12" strokeWidth="2.5" />
      <rect x="25" y="14" width="30" height="9" rx="4.5" fill="#c98a24" />
      <path d="M25 22 C2 38 2 78 25 94 H55 C78 78 78 38 55 22Z" fill="#ffc861" />
      <path d="M32 22 C20 40 20 76 32 94 H48 C60 76 60 40 48 22Z" fill="#fff0b8" />
      <path d="M9 44 H71 M9 72 H71" stroke="#e79a35" strokeWidth="2" opacity=".6" />
      <rect x="25" y="92" width="30" height="8" rx="4" fill="#c98a24" />
      <path d="M40 100 V112 M34 112 h12 l-2 16 h-8Z" stroke="#d9574f" strokeWidth="2.5" fill="#f0786a" />
    </svg>
  )
}

/**
 * Something beside the road. `at` is how many steps along it stands; `x` and `y` are how far it is from
 * the middle of the road and above the horizon when it is right in front of the viewer, in screens.
 */
interface Thing { kind: 'cloud' | 'lantern' | 'picture' | 'door'; at: number; x: number; y: number; n: number }
/** How far apart two pictures stand, in viewing distances. The next one is then seen at about a quarter of its size. */
const GAP = 2.8
/** The horizon, from the top of the screen. */
const SKYLINE = 0.54
/** A full step of the road takes this much of a screen to scroll. */
const STEP = 0.55
/** How fast anyone can walk, in steps a second, however hard they scroll. */
const PACE = 1.6
/** Wheel travel that dives into the universe. */
const DIVE = 520
/** How many steps before the door the road ends, and how long the way through it takes, in seconds. */
const THRESHOLD = 0.34, THROUGH = 5.2
/** The parts of that way, from 0 to 1: the handle turns, the door swings, the dark comes slowly nearer, and clouds rise out of it. */
const TURNS = 0.08, SWINGS = 0.44, GLIDES = 0.26, CLOUDS = 0.84

function layOut(count: number): Thing[] {
  const things: Thing[] = [{ kind: 'door', at: count + 2, x: 0, y: 0.05, n: 0 }] // it stands on the road
  for (let i = 0; i < count; i++) things.push({ kind: 'picture', at: i + 1, x: i % 2 ? 0.13 : -0.13, y: 0.09, n: i })
  for (let i = 0; i < count + 3; i++) {
    const side = i % 2 ? 1 : -1
    things.push({ kind: 'cloud', at: i * 0.96 + 0.35, x: side * 0.72, y: 0.02 + (i % 3) * 0.1, n: i + 1 })
    things.push({ kind: 'lantern', at: i * 0.93 + 0.62, x: side * -0.47, y: 0.2 - (i % 3) * 0.05, n: i })
  }
  return things.sort((a, b) => b.at - a.at) // the furthest is drawn first
}

/** What is beyond the door: a quiet dark, soft as the night, with a few stars that drift towards whoever comes. `near` is how far in they are. */
function beyond(c: HTMLCanvasElement, t: number, open: number, near: number) {
  const g = c.getContext('2d')!, W = c.width, H = c.height, x = W / 2, y = H * 0.52
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#0c0820'; g.fillRect(0, 0, W, H)
  const deep = g.createRadialGradient(x, y, 0, x, y, H * 0.62)
  deep.addColorStop(0, '#2c1f63'); deep.addColorStop(0.45, '#1a1244'); deep.addColorStop(1, '#0c082000')
  g.globalAlpha = 0.35 + 0.4 * open * (1 - near); g.fillStyle = deep; g.fillRect(0, 0, W, H)
  for (let i = 0; i < 70; i++) {
    const u = (t * 0.035 + near * 0.5 + i * 0.618) % 1, a = i * 2.39996, d = u ** 1.5 * H * 0.66, s = (0.8 + u * 2.2) * (W / 360) * (i % 9 ? 1 : 1.7)
    g.globalAlpha = Math.sin(u * Math.PI) * (0.5 + 0.5 * open) * (0.6 + 0.4 * Math.sin(t * 1.7 + i * 2)); g.fillStyle = i % 3 === 0 ? '#ffe9b8' : i % 3 === 1 ? '#fff' : '#d5c4ff'
    g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, 7); g.fill()
  }
  g.globalAlpha = 1
}

/**
 * The opening: a chessboard road through the clouds, past pictures from the story, to a walnut door that stands alone.
 * It opens at a press, and the view glides through it into the dark and on through the clouds into the story. Behind it lies a faint comic page of the chess universe; zooming in dives through its middle panel.
 */
export function Landing() {
  const scroller = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
  const ways = useRef({ story: () => {}, universe: () => {}, open: () => {} })
  /** Who won the match that the player has just come back from. The road is dark after Black, and golden after White. */
  const [after] = useState(() => useStory.getState().after)
  const invited = !!actions.invitedTo(), pictures = invited ? [] : PICTURES
  const things = useRef<Thing[]>(null)
  things.current ??= layOut(pictures.length)
  /** Steps from the greeting to the threshold. The door is opened by hand. */
  const steps = pictures.length + 2 - THRESHOLD, coarse = matchMedia('(pointer: coarse)').matches, small = isSmall()
  /** Behind the story a phone puts the whole road away: its layers would take room that the story needs. */
  const away = useStory((s) => small && !!s.open && s.view !== 'loading')

  useEffect(() => {
    const box = scroller.current!, root = stage.current!, all = things.current!
    const one = (q: string) => root.querySelector<HTMLElement>(q)!
    const [hero, hint, end, near, road, comic, real, dusk, night, dark] = ['.hero', '.hint', '.end', '.near', '.road i', '.comic', '.comic .real', '.sky.dusk', '.sky.night', '.dark'].map(one)
    const els = [...root.querySelectorAll<HTMLElement>('.thing')]
    const last = steps - 0.5 // from here on the closing words are read
    let frame = 0, before = performance.now(), shown = -1
    let zoom = 0, dive = 0, touched = -1e9, gone = false // how far into the comic page we are, and where the hand wants to be
    let W = 0, H = 0, F = 0, tile = 0
    let opening = 0, rising = false // when the door was pressed, and whether the clouds beyond it have begun to rise
    // One piece of music goes with the player all the way (sound.ts); besides that only the door is heard.
    whenHeard(() => fetchSounds('door-soft', 'flight'))
    const light = root.querySelector<HTMLCanvasElement>('.beyond')!, leaf = one('.leaf'), lever = one('.lever'), door = one('.thing.door')

    const measure = () => {
      W = box.clientWidth; H = box.clientHeight; F = Math.max(W, H) * 0.6; tile = Math.max(W * 0.11, H * 0.09)
      const plane = road.parentElement!
      plane.style.perspective = `${F}px`
      // Drawn at half size: it is only ever seen at a slant, and a small graphics card has less to hold.
      road.style.width = `${tile * 4}px`; road.style.height = `${Math.ceil((F * 3.4) / tile) * tile * 0.5}px`; road.style.marginLeft = `${-tile * 2}px`
      road.style.backgroundSize = `${tile}px ${tile}px`
    }
    const sizes = new ResizeObserver(measure)
    sizes.observe(box); measure()

    const show = (el: HTMLElement, on: number, rise: number) => {
      el.style.opacity = String(on)
      el.style.visibility = on > 0.01 ? 'visible' : 'hidden'
      el.style.transform = `translateY(${rise}px)`
    }
    const leave = (story: boolean) => {
      if (gone) return
      gone = true
      useStory.setState({ after: null })
      if (story && !invited) openStory()
      else { live.direct = !invited; actions.launch() }
    }
    ways.current = { story: () => leave(true), universe: () => { if (!gone) dive = 1 }, open: () => { if (!gone && !opening) { opening = performance.now(); rising = false; play('door-soft', { bus: 'air' }); void warm() } } }

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.min(0.1, (now - before) / 1000), still = calm()
      before = now
      if (useStory.getState().open || !H) return // the story covers everything
      const goal = clamp(box.scrollTop / Math.max(1, box.scrollHeight - H)) * steps
      if (still || shown < 0) shown = goal
      else { const pull = (goal - shown) * (1 - Math.exp(-dt * 7)), most = PACE * dt; shown += Math.max(-most * 2, Math.min(most, pull)) }
      // The walk slows down in front of every picture, and goes straight on through the door.
      const whole = Math.floor(shown), part = shown - whole, through = opening ? clamp((now - opening) / (still ? 300 : THROUGH * 1000)) : 0, u = (whole >= pictures.length + 1 ? shown : whole + mix(part, ease(part), 0.8)) + ease(span(through, GLIDES, 1)) * (THRESHOLD + 0.34)
      const w = Math.max(u, mix(0.25, 1, u)) // the first picture is already near enough to be curious about
      const t = still ? 0 : now / 1000

      if (dive < 1 && now - touched > 650) dive = Math.max(0, dive - dt * 1.4)
      zoom += (dive - zoom) * (1 - Math.exp(-dt * (still ? 30 : 5)))
      if (dive >= 1 && zoom > 0.93) leave(false)
      const z = ease(clamp(zoom)), breath = still ? 0 : Math.sin(t * 1.1) * (1 - span(u, 0, 0.6))
      comic.style.opacity = String(mix(0.17 + breath * 0.025, 1, z))
      comic.style.transform = `translate(-50%, -50%) scale(${still ? 1 : mix(1, 1.98, z) + breath * 0.006})`
      real.style.opacity = String(span(z, 0.45, 0.95))
      near.style.opacity = String(1 - span(z, 0.05, 0.6))
      near.style.transform = still ? '' : `translateY(${Math.abs(Math.sin(w * Math.PI * 4)) * -H * 0.006}px) scale(${1 + z * 0.9})`

      dusk.style.opacity = String(span(w, last * 0.28, last * 0.5))
      night.style.opacity = String(span(w, last * 0.63, last))
      dark.style.opacity = String(span(through, 0.74, 0.88))
      show(hero, 1 - span(u, 0.12, 0.5), -u * H * 0.25)
      show(hint, 1 - span(u, 0.04, 0.25), 0)
      show(end, span(w, last - 0.05, last + 0.3) * (1 - span(through, 0, 0.12)), (1 - ease(span(w, last - 0.05, last + 0.3))) * 40)
      if (w > last - 1.6) {
        const swing = ease(span(through, TURNS, SWINGS))
        beyond(light, still ? 3 : t, swing, span(through, GLIDES, 1))
        // Hinged on the right, it opens away from whoever stands before it.
        leaf.style.transform = `rotateY(${-86 * swing}deg)`
        // The handle goes down before the door moves, and springs back once it is open.
        lever.style.rotate = `${34 * ease(span(through, 0, TURNS * 0.9)) * (1 - ease(span(through, 0.2, 0.28)))}deg`
        door.style.pointerEvents = w > last && !opening ? 'auto' : 'none'
      }

      const ground = (1 - SKYLINE) * H, gone2 = (w * GAP * F) % (tile * 2)
      road.style.transform = `translate3d(0, ${ground}px, ${gone2}px) rotateX(-90deg) scale(2)`
      const tall = W / H < 0.9
      all.forEach((o, i) => {
        const el = els[i], d = (o.at - w) * GAP, picture = o.kind === 'picture', door = o.kind === 'door'
        const on = door ? 1 - span(d, GAP * 1.1, GAP * 1.7) : (1 - span(d, GAP * 0.95, GAP * 1.35)) * (1 - span(-d, picture ? 0.12 : 0.3, picture ? 0.45 : 0.6))
        el.style.visibility = on > 0.01 ? 'visible' : 'hidden'
        if (on <= 0.01) return
        const s = 1 / Math.max(0.14, 1 + d), sway = o.kind === 'cloud' ? 0 : Math.sin(t * 0.7 + o.n * 2)
        // A picture that has been seen passes by on its own side of the road.
        const x = (picture && tall ? 0 : o.x) * W * s + (picture ? Math.sign(o.x) * Math.max(0, -d) * W * 0.5 : 0), y = -o.y * H * s + sway * H * 0.006 * Math.min(1, s)
        el.style.opacity = String(o.kind === 'cloud' ? on * (1 - span(w, last - 2.5, last) * 0.72) : on)
        el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${s}) rotate(${picture ? Math.sign(o.x) * 1.6 + sway * 0.3 : o.kind === 'lantern' ? sway * 3 : 0}deg)`
      })
      // A phone builds the islands later, so that the walk stays smooth and little is held at once.
      if (w > (small ? last - 1 : 1)) void warm()
      if (through > CLOUDS && !rising && !invited) { rising = true; void clouds(true) }
      if (opening ? through >= 1 : invited && shown > steps - 0.03) leave(!invited)
    }
    // Once the opening stands and is quiet, the rest of the game is fetched behind it.
    const later = setTimeout(() => { if (document.readyState === 'complete') fetchLater(); else addEventListener('load', fetchLater, { once: true }) }, 1200)
    let warmed = false
    const warm = () => { if (!warmed && !invited) { warmed = true; warmStory() } }
    frame = requestAnimationFrame(draw)
    box.focus({ preventScroll: true })

    // Back from the story, a few steps before the door.
    const back = useStory.subscribe((s, was) => {
      if (s.open || was.open !== 'story' || useStore.getState().leaving) return
      gone = false; opening = 0; shown = steps
      box.scrollTop = box.scrollHeight - box.clientHeight
      box.focus({ preventScroll: true })
    })

    // Zooming in: a pinch anywhere, or the wheel turned the other way at the very start of the road.
    const push = (by: number) => { if (gone || dive >= 1) return; dive = clamp(dive + by); touched = performance.now() }
    const atStart = () => box.scrollTop <= 1 && shown < 0.05
    let spun = -1e9, walking = false
    const wheel = (e: WheelEvent) => {
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1)
      if (e.ctrlKey) { e.preventDefault(); return push((-Math.max(-60, Math.min(60, px)) * 5) / DIVE) }
      // A long spin back to the start must not run on into the universe: it takes a fresh turn of the wheel.
      if (e.timeStamp - spun > 260) walking = !atStart()
      spun = e.timeStamp
      if (dive > 0) { e.preventDefault(); push(-px / DIVE) }
      else if (px < 0 && !walking && atStart()) push(-px / DIVE)
    }
    let gap = 0
    const apart = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const touch = (e: TouchEvent) => { gap = e.touches.length === 2 ? apart(e) : 0 }
    const pinch = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !gap) return
      e.preventDefault()
      const now = apart(e)
      push(Math.log(now / gap) * 1.5); gap = now
    }
    // Safari reports a pinch on a trackpad in its own way.
    let scale = 1
    const gesture = (e: Event) => { e.preventDefault(); const now = (e as Event & { scale: number }).scale; if (e.type === 'gesturechange' && !coarse) push(Math.log(now / scale) * 1.5); scale = now }
    const key = (e: KeyboardEvent) => {
      const zoomIn = e.key === '+' || e.key === '='
      if (zoomIn && (e.ctrlKey || e.metaKey)) return // the browser's own zoom
      if (zoomIn || (e.key === 'ArrowUp' && atStart())) { e.preventDefault(); push(0.26) }
      else if (e.key === '-') push(-0.26)
    }
    const twice = () => push(1)
    box.addEventListener('wheel', wheel, { passive: false })
    box.addEventListener('touchstart', touch, { passive: true })
    box.addEventListener('touchmove', pinch, { passive: false })
    for (const g of ['gesturestart', 'gesturechange'] as const) box.addEventListener(g, gesture)
    box.addEventListener('keydown', key)
    box.addEventListener('dblclick', twice)
    return () => { cancelAnimationFrame(frame); clearTimeout(later); sizes.disconnect(); back() }
  }, [])

  // The Black King's laughter follows the player out, and dies away.
  useEffect(() => {
    if (after !== 'b' || !useSettings.getState().sound) return
    whenHeard(() => play('laugh', { gain: 0.9 }))
    return () => hush((n) => n === 'laugh')
  }, [after])

  return (
    <div className="landing" ref={scroller} tabIndex={-1}>
      <nav className="ways" aria-label="Ways in">
        {!invited && <button onClick={() => ways.current.story()}>Go to the story</button>}
        <button onClick={() => ways.current.universe()}>{invited ? 'Join the match' : 'Go to the chess universe'}</button>
      </nav>
      {!invited && !away && <a className="normal-game" href="./classic.html">Play normal game</a>}
      <div style={{ height: `${(steps * STEP + 1) * 100}vh`, display: away ? 'none' : undefined }}>
        <div className="stage" ref={stage}>
          <i className="sky" /><i className="sky dusk" /><i className="sky night" />
          <div className="comic"><img src={art('comic')} alt="" /><img className="real" src={art('universe')} alt="" /></div>
          <div className="near">
            <div className="road"><i /></div>
            <div className="things">
              {things.current.map((o) => {
                if (o.kind === 'cloud') return <div key={`c${o.n}`} className="thing cloud"><Cloud seed={o.n} /></div>
                if (o.kind === 'lantern') return <div key={`l${o.n}`} className="thing lantern"><Lantern /></div>
                if (o.kind === 'door') return (
                  <button key="door" className="thing door" aria-label="Open the door and go into the story" onClick={() => ways.current.open()}>
                    <i className="glow" /><canvas className="beyond" width="360" height="702" />
                    <i className="leaf" style={{ backgroundImage: `linear-gradient(90deg, #1a0a0657, #1a0a0600 5%, #1a0a0600 93%, #1a0a0657), linear-gradient(160deg, #ffe9c42b, #fff0 42%, #1a0a0633), url(${art('leaf')})` }}><i className="lever" style={{ backgroundImage: `url(${art('lever')})` }} /></i>
                    <i className="frame" /><i className="hinge up" /><i className="hinge down" /><i className="step" />
                  </button>
                )
                const p = PICTURES[o.n]
                return <figure key={p.art} className="thing picture"><img src={art(p.art)} srcSet={`${art(`${p.art}-s`)} 640w, ${art(p.art)} 1200w`} sizes="(max-aspect-ratio: 9/10) 88vw, min(58vw, 90vh)" alt={p.shows} decoding="async" /><figcaption>{p.says}</figcaption></figure>
              })}
            </div>
            <header className="hero words">
              <h1>Come forward, <span>storywalker</span></h1>
            </header>
            <div className="hint words"><p>{invited ? 'Your friend is in the arena. Keep scrolling to join them.' : coarse ? 'Swipe up for the story.' : 'Scroll down for the story. Scroll up to play.'}</p>
              {/* A pinch still works, but nobody should have to find it. */}
              {coarse && <button className="gold play" onClick={() => ways.current.universe()}>{invited ? 'Join the match' : 'Play chess'}</button>}</div>
            <div className="end words">
              {!invited && <><h2>Good luck, warrior</h2><p>{coarse ? 'Tap the door to open it.' : 'Click the door to open it.'}</p></>}
            </div>
          </div>
          {after && <i className={`felt felt-${after}`} />}
          <i className="dark" />
        </div>
      </div>
    </div>
  )
}
