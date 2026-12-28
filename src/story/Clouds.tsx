import { useEffect, useRef } from 'react'
import { cloudsOn } from './dive'

/** The clouds that every way through the story leads through. They lie over everything else. */
export function Clouds() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => cloudsOn(canvas.current), [])
  return <canvas ref={canvas} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 21, pointerEvents: 'none', visibility: 'hidden' }} />
}
