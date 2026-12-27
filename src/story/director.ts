import type { Color } from '../game/rules'
import { calm } from '../settings'
import { load, release } from './assets'
import { Music, type Mood } from './music'
import { useStory } from './progress'
import { clash, FLASH } from './clash'
import { ENDINGS, MEMORIES } from './outcomes'
import { CHOICE, INTRO, SHARED, buildChoice, type Scene } from './scenes'
import { Stage, Theatre } from './theatre'
import { CROWN, UNIVERSE, Universe } from './universe'

/**
 * Runs the story: the flight from world to world, the scene inside each one, and the choice at the Crown.
 * The page around it only shows what `useStory` says and calls the methods here.
 */
const set = useStory.setState, get = useStory.getState
const MOOD: Record<string, Mood> = { morning: 'dawn', family: 'family', invasion: 'night', lost: 'loss', voice: 'prayer', road: 'snow', crown: 'crown', terms: 'stars', white: 'stars', black: 'night', 'order-w': 'loss', 'order-b': 'loss', 'winter-w': 'loss', 'winter-b': 'loss', 'bargain-w': 'night', 'bargain-b': 'night', 'lullaby-w': 'cradle', 'lullaby-b': 'cradle', 'black-wins': 'winter', 'white-wins': 'dawn', draw: 'stars', clash: 'clash' }
/** Seconds to rest at a world before its scene opens by itself, and seconds that a scene fades in and out. */
const REST = 2.2, FADE = 0.7
/** A memory keeps its fact on screen a little longer than its pictures. */
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000))

export class Director {
  private theatre: Theatre
  private music = new Music()
  private universe: Universe | null = null
  private now: { stage: Stage; scene: Scene | null; t: number; done?: () => void } | null = null
  private lean: { goal: number; now: number } | null = null
  private built = new Map<string, Promise<Stage>>()
  private frame = 0; private last = 0; private clock = 0
  private due = Infinity
  private busy = false
  private skipped = false
  private gone = false
  private sizes: ResizeObserver

  constructor(private canvas: HTMLCanvasElement, private veil: HTMLElement, private leave: (side: Color | null) => void) {
    this.theatre = new Theatre(canvas)
    this.sizes = new ResizeObserver(() => { this.theatre.resize(); this.draw() })
    this.sizes.observe(canvas)
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  // -------------------------------------------------------------- the clock

  private tick = (at: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const ms = at - this.last, dt = Math.min(0.1, Math.max(0, ms / 1000)) // the first frame can carry a time from before it was asked for
    this.last = at
    if (get().paused || document.hidden) return
    this.clock += dt
    const n = this.now
    if (n) {
      n.t += dt
      if (n.scene) this.tell(n.scene, n.t)
      if (n.scene && n.t >= n.scene.seconds && n.done) { const { done } = n; n.done = undefined; done() }
    } else if (this.clock >= this.due) { this.due = Infinity; void this.enter(get().stop) }
    this.draw()
    this.theatre.pace(ms)
  }
  private draw() {
    if (this.now) this.theatre.draw(this.now.scene ? Math.min(this.now.t, this.now.scene.seconds) : this.now.t, this.now.stage)
    else if (this.universe) this.theatre.draw(this.clock, this.universe.stage)
  }
  /** Subtitles and the plot card that belong to this moment. */
  private tell(scene: Scene, t: number) {
    const line = scene.lines.find((l) => t >= l.from && t < l.to) ?? null, card = get().open === 'memory' ? t > 0.5 : t > 0.8 && t < 5.2, s = get()
    if (line?.text !== s.line?.text) set({ line })
    if (card !== s.card) set({ card })
  }
  private async cover(on: boolean, color?: string) {
    if (color) this.veil.style.background = color
    this.veil.style.transitionDuration = `${FADE}s`
    this.veil.style.opacity = on ? '1' : '0'
    await wait(FADE)
  }

  // -------------------------------------------------------------- scenes

  private build(id: string, make: (s: Stage) => Promise<unknown>, seconds = 10) {
    let b = this.built.get(id)
    if (!b) {
      b = (async () => { const s = new Stage(); s.length = seconds; await make(s); if (!this.gone) await this.theatre.ready(s); return s })()
      b.catch(() => this.built.delete(id))
      this.built.set(id, b)
    }
    return b
  }
  private stageFor = (scene: Scene) => this.build(scene.id, (s) => scene.build(s), scene.seconds)
  /** Frees what is behind us and asks for the files of what comes next. */
  private prepare(...scenes: (Scene | undefined)[]) {
    const ahead = scenes.filter((s) => !!s), keep = new Set([...(get().open === 'story' ? UNIVERSE : []), ...ahead.flatMap((s) => s.needs)])
    for (const [id, stage] of this.built) if (!ahead.some((s) => s.id === id)) { this.built.delete(id); void stage.then((s) => s.dispose(), () => {}) }
    release(keep)
    void (async () => { for (const s of ahead) for (const n of s.needs) await load(n).catch(() => {}) })()
  }
  /** Shows one scene from start to end. Resolves when it is over or was skipped. */
  private async show(scene: Scene, dark = '#0c0820', after = dark) {
    set({ line: null, card: false, title: scene.title, note: scene.note }); this.skipped = false
    const early = setTimeout(() => set({ waiting: true }), 900), closed = this.cover(true, dark)
    let stage: Stage
    try { stage = await this.stageFor(scene) } finally { clearTimeout(early) }
    await closed
    if (this.gone) return
    this.music.play(MOOD[scene.id] ?? 'stars')
    this.theatre.show(stage)
    const over = new Promise<void>((done) => { this.now = { stage, scene, t: 0, done } })
    set({ view: 'scene', waiting: false, paused: false })
    this.draw()
    void this.cover(false)
    await over
    set({ line: null })
    // A memory leaves its fact behind even when it is skipped.
    if (get().open === 'memory') set({ card: true })
    await this.cover(true, after)
    if (get().open === 'memory' && this.skipped) await wait(1.9)
    set({ card: false })
  }
  private fail = (e: unknown) => { console.warn('The story could not be loaded.', e); if (!this.gone) set({ failed: true, waiting: false }) }

  // -------------------------------------------------------------- the whole story

  async story() {
    try {
      this.busy = true
      const start = Math.min(get().seen, CROWN)
      this.prepare(SHARED[start])
      this.universe = await new Universe().build()
      if (this.gone) return
      await this.theatre.ready(this.universe.stage)
      this.universe.reached = start
      this.universe.go(-1, this.clock, 0)
      this.theatre.show(this.universe.stage)
      this.music.play('stars')
      set({ view: 'universe', stop: start })
      this.draw()
      void this.cover(false)
      await wait(calm() ? 0.5 : 2.6)
      this.busy = false
      this.fly(start)
    } catch (e) { this.fail(e) }
  }
  /** Flies to a stop. The next untold scene then opens by itself; one already seen waits to be asked. */
  private fly(stop: number) {
    if (!this.universe || this.gone) return
    const long = this.universe.go(stop, this.clock, calm() ? 0 : undefined)
    const next = SHARED[stop]
    set({ stop, title: next?.title ?? 'The Crown', note: next?.note ?? 'Choose whose side you are on.' })
    this.due = stop === get().seen ? this.clock + long + REST : Infinity
    this.prepare(next, SHARED[stop + 1])
    if (next) void this.stageFor(next).catch(() => {})
  }
  /** Lets the trail grow to `to`. */
  private async grow(to: number) {
    const u = this.universe!, from = u.reached, began = performance.now()
    if (to <= from) return
    await new Promise<void>((done) => { const step = () => { const k = Math.min(1, (performance.now() - began) / 2600); u.reached = from + (to - from) * k; if (k < 1 && !this.gone) requestAnimationFrame(step); else done() }; step() })
  }
  private async enter(stop: number) {
    if (this.busy || this.gone) return
    this.busy = true; this.due = Infinity
    try {
      if (stop >= CROWN) return await this.choice()
      await this.show(SHARED[stop])
      if (this.gone) return
      const told = stop >= get().seen
      if (told) set({ seen: stop + 1 })
      this.now = null
      this.theatre.show(this.universe!.stage)
      this.universe!.go(stop, this.clock, 0)
      this.music.play('stars')
      set({ view: 'universe', stop, waiting: false })
      void this.cover(false)
      this.busy = false
      if (told) { void this.grow(stop + 1); await wait(calm() ? 0.2 : 0.9); if (!this.busy && get().stop === stop) this.fly(stop + 1) }
    } catch (e) { this.fail(e) } finally { this.busy = false }
  }
  /** Goes to a world that has been told already, or to the next one. */
  visit(stop: number) {
    if (this.busy || get().view !== 'universe' || stop > get().seen) return
    if (stop === get().stop) return void this.enter(stop)
    this.fly(stop)
  }
  begin() { if (get().view === 'universe') void this.enter(get().stop) }
  pick(x: number, y: number) { const w = get().view === 'universe' ? this.universe?.pick(x, y) : null; if (w != null) this.visit(w) }
  hover(x: number, y: number) { const w = get().view === 'universe' ? this.universe?.pick(x, y) : null; this.canvas.style.cursor = w != null && w <= get().seen ? 'pointer' : '' }
  skip() { const n = this.now; if (n?.scene && n.done) { const { done } = n; n.done = undefined; this.skipped = true; this.pause(false); done() } }
  pause(paused: boolean) { if (get().view === 'scene') { set({ paused }); this.music.pause(paused) } }
  /** Turns, moves or zooms the view of the universe. */
  steer(how: 'turn' | 'move' | 'zoom', x: number, y = 0) {
    if (get().view !== 'universe' || !this.universe) return
    this.universe.steer(how, x, y)
    if (this.due < Infinity) this.due = Math.max(this.due, this.clock + 5) // no scene opens while the player looks around
  }
  sway(x: number, y: number) { const s = this.now?.stage ?? this.universe?.stage; if (s && !calm()) s.sway.set(x, y) }

  // -------------------------------------------------------------- the choice

  private async choice() {
    this.prepare({ id: 'choice', needs: CHOICE } as Scene, INTRO.w, INTRO.b, clash)
    const closed = this.cover(true, '#0c0820'), late = setTimeout(() => set({ waiting: true }), 900)
    const stage = await this.build('choice', async (s) => { this.lean = await buildChoice(s) })
    clearTimeout(late); await closed
    if (this.gone) return
    this.theatre.show(stage)
    this.now = { stage, scene: null, t: 0 }
    set({ view: 'choice', waiting: false, title: '', note: '', line: null, card: false })
    this.draw()
    void this.cover(false)
  }
  /** The camera leans towards the side that is being considered. */
  consider(side: Color | null) { if (this.lean) this.lean.goal = side === 'w' ? -1 : side === 'b' ? 1 : 0 }
  async choose(side: Color) {
    if (this.busy) return
    this.busy = true
    // The introduction, then the charge. It ends in white, and the match opens out of that.
    try {
      const color = side === 'w' ? '#fff3dc' : '#0c0820'
      this.prepare(INTRO[side], clash)
      await this.show(INTRO[side], color)
      if (this.gone) return
      this.prepare(clash)
      await this.show(clash, color, FLASH)
      if (this.gone) return
      set({ view: 'white' }) // nothing but the light, until the universe opens out of it
      this.leave(side)
    } catch (e) { this.fail(e) }
  }
  /** Back from the choice to the worlds. */
  worlds() {
    if (get().view !== 'choice' || this.busy) return
    this.now = null
    this.theatre.show(this.universe!.stage)
    set({ view: 'universe', stop: CROWN, title: 'The Crown', note: 'Choose whose side you are on.' })
  }

  // -------------------------------------------------------------- during a match

  /** Shows memories, and after them the ending if the match is over. */
  async recall(memories: Scene[], end?: Scene) {
    try {
      for (const [i, scene] of [...memories, ...(end ? [end] : [])].entries()) {
        if (this.gone) return
        set({ open: scene === end ? 'ending' : 'memory' })
        this.prepare(scene, memories[i + 1] ?? (scene === end ? undefined : end))
        await this.show(scene)
      }
    } catch (e) { console.warn('A story scene could not be loaded.', e) }
    if (!this.gone) this.leave(null)
  }
  dispose() {
    this.gone = true
    cancelAnimationFrame(this.frame); this.sizes.disconnect(); this.music.end()
    for (const s of this.built.values()) void s.then((x) => x.dispose(), () => {})
    this.universe?.stage.dispose()
    release(new Set())
    this.theatre.dispose()
  }
}
/** The memories of a side from one number up to another. */
export const memories = (side: Color, from: number, to: number) => MEMORIES[side].slice(from, to)
export const ending = (winner: Color | null) => ENDINGS[winner ?? 'draw']
