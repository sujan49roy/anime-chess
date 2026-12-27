import { useEffect, useRef } from 'react'
import { CHARACTERS } from '../characters'
import { reducedMotion } from '../scene/stage'
import { actions } from '../store'

const clamp = (t: number) => Math.min(1, Math.max(0, t))
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const FIRST = 0.07, LAST = 0.72, WINDOW = 0.24

/** A cel-shaded cloud: white puffs over the same puffs in shadow. */
function Cloud({ seed }: { seed: number }) {
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const x = 40 + i * 40, hump = Math.sin(((i + 0.5) / 9) * Math.PI)
    const v = Math.sin(seed * 12.9 + i * 78.2) * 0.5 + 0.5
    return { x, y: 150 - hump * (36 + v * 52), r: 26 + hump * 26 + v * 16 }
  })
  const id = `c${seed}`
  return (
    <svg viewBox="0 0 400 190" aria-hidden="true">
      <clipPath id={id}><rect x="-60" y="-80" width="520" height="248" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <g fill="#a9d3fb">{puffs.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} />)}<rect x="30" y="140" width="340" height="28" rx="14" /></g>
        <g fill="#fff">{puffs.map((p, i) => <circle key={i} cx={p.x - 5} cy={p.y - 9} r={p.r * 0.88} />)}</g>
      </g>
    </svg>
  )
}
// left %, start height in screens, width in vmin-ish units, speed
const CLOUDS = [
  [-9, 0.62, 58, 1.0], [60, 0.7, 64, 1.15], [28, 0.86, 40, 0.7], [80, 0.05, 24, 0.45], [2, 0.08, 20, 0.4],
  [66, 1.7, 60, 1.3], [-12, 2.1, 66, 1.4], [38, 2.7, 34, 0.9], [72, 3.4, 48, 1.2], [-4, 3.8, 44, 1.1], [44, 4.6, 56, 1.35], [8, 5.2, 40, 1.2],
]

export function Landing() {
  const scroller = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const invited = actions.invitedTo()

  useEffect(() => {
    const box = scroller.current!, root = stage.current!
    const find = (q: string) => [...root.querySelectorAll<HTMLElement>(q)]
    const [title] = find('.hero'), clouds = find('.cloud'), cast = find('.faller'), [dusk] = find('.dusk'), [lines] = find('.lines'), [star] = find('.star')
    const calm = reducedMotion()
    let shown = -1, frame = 0
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const goal = box.scrollTop / Math.max(1, box.scrollHeight - box.clientHeight)
      const next = calm || shown < 0 ? goal : shown + (goal - shown) * 0.14
      if (Math.abs(next - shown) < 0.00002) return
      const p = (shown = next), H = box.clientHeight
      title.style.transform = `translateY(${-p * H * 4.4}px)`
      title.style.opacity = String(1 - span(p, 0.05, 0.13))
      title.style.visibility = p > 0.14 ? 'hidden' : 'visible'
      clouds.forEach((c, i) => { const [, y, , speed] = CLOUDS[i]; c.style.transform = `translateY(${(y - p * 5.4 * speed) * H}px)` })
      dusk.style.opacity = String(span(p, 0.4, 0.86))
      const step = (LAST - FIRST) / Math.max(1, cast.length - 1)
      cast.forEach((c, i) => {
        const t = span(p, FIRST + i * step - 0.02, FIRST + i * step + WINDOW)
        const side = i % 2 ? 1 : -1
        // Falls in fast, hangs for a moment mid-screen, then drops away.
        const fall = t + Math.sin(t * Math.PI * 2) * 0.09
        c.style.visibility = t <= 0 || t >= 1 ? 'hidden' : 'visible'
        c.style.transform = `translate3d(0, ${(fall * 2.1 - 1.05) * H}px, 0)`
        const art = c.firstElementChild as HTMLElement
        art.style.transform = calm ? '' : `rotate(${side * (18 - t * 34)}deg) scale(${0.86 + Math.sin(t * Math.PI) * 0.18})`
      })
      const rush = span(p, 0.8, 1)
      lines.style.opacity = calm ? '0' : String(span(p, 0.74, 0.9) * 0.8)
      lines.style.transform = `scale(${1 + rush * 0.5}) rotate(${rush * 8}deg)`
      star.style.opacity = String(span(p, 0.7, 0.8))
      star.style.transform = `scale(${0.04 + rush * rush * 1.5})`
      if (p > 0.985) actions.launch()
    }
    draw()
    box.focus({ preventScroll: true })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div className="landing" ref={scroller} tabIndex={-1}>
      <div className="track" style={{ height: `${260 + CHARACTERS.length * 95}vh` }}>
        <div className="stage" ref={stage}>
          <div className="dusk" />
          <div className="lines" />
          <div className="star" />
          {CLOUDS.map(([left, , width], i) => <div key={i} className="cloud" style={{ left: `${left}%`, width: `max(${width}vw, ${width * 5}px)` }}><Cloud seed={i + 1} /></div>)}
          {CHARACTERS.map((c, i) => (
            <figure key={c.id} className={i % 2 ? 'faller right' : 'faller'}>
              <img src={c.image} alt="" />
              <figcaption>{c.name}</figcaption>
            </figure>
          ))}
          <header className="hero">
            <h1><span>Welcome to</span> anime chess</h1>
            <p>{invited ? 'Your friend is waiting for you in the arena.' : 'Scroll down to fall into the chess universe.'}</p>
            <button className="gold" onClick={actions.launch}>{invited ? 'Join the match' : 'Go straight to the arena'}</button>
          </header>
        </div>
      </div>
    </div>
  )
}
