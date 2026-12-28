import { useEffect, useRef } from 'react'
import { flight } from '../clouds/sheet'
import { calm } from '../settings'
import { actions, useStore } from '../store'

/**
 * The flight from the opening into the universe. Clouds rush towards the
 * viewer and close over the page; behind them the 3D camera is already flying,
 * and they part around it. If loading is slow, the clouds simply keep coming.
 */
export function Passage({ ready }: { ready: boolean }) {
  const leaving = useStore((s) => s.leaving)
  const canvas = useRef<HTMLCanvasElement>(null), sky = useRef<ReturnType<typeof flight>>(null)
  useEffect(() => {
    const c = canvas.current!, mine = sky.current = flight('rush', c, (news) => { if ('opened' in news) actions.setPhase('universe'); if ('over' in news) c.hidden = true })
    return () => mine.end()
  }, [])
  useEffect(() => {
    if (!leaving) return
    canvas.current!.hidden = false
    sky.current!.tell({ begin: true, still: calm() })
    if (ready) sky.current!.tell({ ready: true })
  }, [leaving, ready])
  return <><canvas ref={canvas} className="passage" hidden aria-hidden="true" /><p className="hidden" role="status">{leaving && !ready ? 'Opening the chess universe' : ''}</p></>
}
