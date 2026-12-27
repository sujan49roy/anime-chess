import gsap from 'gsap'
import { useEffect, useRef, useState } from 'react'
import { reducedMotion } from '../scene/stage'
import { actions, useStore } from '../store'

/**
 * The jump to the chess universe: one flash per visit, well under the limit of
 * three per second. With reduced motion it becomes a slow fade.
 */
export function Flash({ ready }: { ready: boolean }) {
  const flash = useStore((s) => s.flash)
  const el = useRef<HTMLDivElement>(null)
  const [white, setWhite] = useState(false)
  useEffect(() => {
    if (!flash) return
    const t = gsap.to(el.current, { autoAlpha: 1, duration: reducedMotion() ? 0.9 : 0.1, ease: 'power2.in', onComplete: () => setWhite(true) })
    return () => { t.kill() }
  }, [flash])
  useEffect(() => {
    if (!white || !ready) return
    actions.setPhase('universe')
    const t = gsap.to(el.current, { autoAlpha: 0, delay: 0.35, duration: reducedMotion() ? 0.9 : 1.3, ease: 'power2.out', onComplete: () => setWhite(false) })
    return () => { t.kill() }
  }, [white, ready])
  return <div ref={el} className="flash" role="status">{white && !ready && 'Opening the chess universe'}</div>
}
