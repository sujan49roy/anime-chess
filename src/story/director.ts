import * as THREE from 'three'
import type { Color } from '../game/rules'
import { calm } from '../settings'
import { frame, share } from '../pace'
import { isSmall } from '../scene/stage'
import { load, release, store } from './assets'
import { clouds } from './dive'
import { Music, type Mood } from './music'
import { bit, useStory } from './progress'
import { breach } from './breach'
import { BLOW, clash, TAKEN } from './clash'
import { ENDINGS } from './outcomes'
import type { Scene } from './scenes'
import { Stage, Theatre } from './theatre'
import { forgetSkies, SKIES } from './sky'
import { around, begun, storeSky, UNIVERSE, Universe, VOW, warmSky } from './universe'

/**
 * Runs the story: the universe of planets, the story and the life on each of them, the choice at the Crown, and
 * then the planets of the king who was chosen, up to the charge that opens the match.
 * Nothing begins until the player asks for it. The page around it only shows what `useStory` says and calls the
 * methods here.
 */
const set = useStory.setState, get = useStory.getState
const MOOD: Record<string, Mood> = {
  morning: 'dawn', family: 'family', invasion: 'night', lost: 'loss', voice: 'prayer', road: 'snow', crown: 'crown', terms: 'stars',
  w1: 'dawn', w2: 'loss', w3: 'snow', w4: 'loss', w5: 'crown', b1: 'dawn', b2: 'prayer', b3: 'winter', b4: 'night', b5: 'night',
  'black-wins': 'winter', 'white-wins': 'dawn', draw: 'stars', clash: 'clash',
}
/** Seconds that the clash and the endings fade in and out. Between the planets it is the clouds that close and open. */
const FADE = 0.7
/** The parts of the page that move with the picture, at every frame. */
/** Where a speech bubble can be, seen from the speaker's head. */
type Side = 'above' | 'right' | 'left' | 'below' | /** Wherever the picture is empty. */ 'free'
const SIDES: Side[] = ['above', 'right', 'left', 'below']

export interface Page { canvas: HTMLCanvasElement; veil: HTMLElement; line(): HTMLElement | null; labels(): HTMLElement | null; ring(): SVGCircleElement | null }
/** How much of a frame may go to building what comes next while something else is being watched, in milliseconds. */
const SHARE = 5
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000))

export class Director {
  private theatre: Theatre
  private music = new Music()
  private universe: Universe | null = null
  private now: { stage: Stage; scene: Scene | null; t: number; done?: () => void } | null = null
  private built = new Map<string, Promise<Stage>>()
  private frame = 0; private last = 0; private clock = 0
  private busy = false
  private gone = false
  private still = false // only a test sets this
  private said = { el: null as HTMLElement | null, w: 0, h: 0 }
  private canvas: HTMLCanvasElement; private veil: HTMLElement
  private sizes: ResizeObserver

  constructor(private page: Page, private leave: (side: Color | null) => void, /** The chess universe wakes behind the last blow. */ private wake: (side: Color) => void = () => {}) {
    const { canvas } = page
    this.canvas = canvas; this.veil = page.veil
    this.theatre = new Theatre(canvas)
    this.sizes = new ResizeObserver(() => { this.theatre.resize(); this.draw() })
    this.sizes.observe(canvas)
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
    if (import.meta.env.DEV) Object.assign(window, { __story: this }) // for tests, which step the clock themselves
  }

  // -------------------------------------------------------------- the clock

  private tick = (at: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const ms = at - this.last, dt = Math.min(0.1, Math.max(0, ms / 1000)) // the first frame can carry a time from before it was asked for
    this.last = at
    if (!document.hidden) this.theatre.work()
    if (document.hidden || this.still) return
    this.clock += dt
    const n = this.now
    // While the story waits, the camera can still go anywhere.
    if (n && !get().paused) {
      n.t += dt
      if (n.scene) this.tell(n.scene, n.t)
      if (n.scene === clash) this.strike(n.t)
      if (n.scene && n.t >= n.scene.seconds && n.done) { const { done } = n; n.done = undefined; done() }
    }
    if (!this.covered) { this.theatre.pace(ms) /* before drawing: a change of size empties the picture */; this.draw() }
    if (n?.scene && !get().paused) this.music.tell(n.t)
  }
  /** The clouds have closed: nothing is drawn behind them, and all the time goes to what comes next. */
  private get covered() { return share.ms > SHARE }
  private cloak(on: boolean) { share.ms = on && !this.gone ? 13 : SHARE }
  /** The first pictures of a place, and only then the clouds open on it. */
  private async reveal() {
    this.cloak(false); this.draw(); await frame(); await frame()
    if (!this.gone) await clouds(false)
  }
  private draw() {
    const n = this.now
    // On a planet, life goes on after its story. Everything else holds its last picture.
    if (n) { this.theatre.draw(n.scene && !n.stage.explorer ? Math.min(n.t, n.scene.seconds) : n.t, n.stage); this.follow(n) }
    else if (this.universe) { this.theatre.draw(this.clock, this.universe.stage); this.name() }
  }
  /** Keeps the words beside whoever says them, or at the edge of the picture on their side. */
  private follow(n: { stage: Stage; scene: Scene | null; t: number }) {
    const { line } = get(), el = this.page.line(), ring = this.page.ring()
    if (ring && n.scene) ring.style.strokeDashoffset = String(1 - Math.min(1, n.t / n.scene.seconds))
    n.stage.speaker = null
    if (!el || !line || line.at !== 'speech' || !n.scene) return
    const said = n.scene.lines.find((l) => l.text === line.text), at = this.mouth
    if (!said || !n.stage.mouth(said.of ?? (said.who ?? '').toLowerCase(), at)) return
    n.stage.speaker = this.face.copy(at)
    if (el.lastChild!.textContent !== line.text) return // the page has not caught up yet
    if (this.said.el !== el) this.said = { el, w: el.offsetWidth, h: el.offsetHeight }
    const { w, h } = this.said, W = this.canvas.clientWidth, H = this.canvas.clientHeight, c = n.stage.camera
    const behind = at.clone().applyMatrix4(c.matrixWorldInverse).z > -0.1
    at.project(c)
    let x = ((at.x + 1) / 2) * W, y = ((1 - at.y) / 2) * H
    if (behind) { x = x < W / 2 ? W : 0; y = H * 0.4 }
    // Above the head if there is room. Otherwise beside the face or under it, wherever the fewest faces are covered.
    const who = said.of ?? (said.who ?? '').toLowerCase(), heads = n.stage.heads(W, H), own = heads.find((o) => o.names.includes(who))?.box
    const inside = (cx: number, cy: number): [number, number] => [Math.min(W - w / 2 - 14, Math.max(w / 2 + 14, cx)), Math.min(H - 40, Math.max(h + 76, cy))]
    const above = inside(x, Math.min(H - 104, y)), b = this.bubble, places: Record<Side, [number, number]> = { above, right: above, left: above, below: above, free: b.free }
    if (own) {
      const middle = (own[1] + own[3]) / 2 + h / 2
      places.right = inside(own[2] + w / 2 + 16, middle); places.left = inside(own[0] - w / 2 - 16, middle); places.below = inside(x, own[3] + h + 16)
    }
    const size = (o: number[]) => Math.max(1, (o[2] - o[0]) * (o[3] - o[1]))
    // The speaker's own face counts most, and a small face far away counts little.
    const covered = ([cx, cy]: [number, number]) => heads.reduce((sum, { names, box }) => {
      const over = Math.max(0, Math.min(cx + w / 2, box[2]) - Math.max(cx - w / 2, box[0])) * Math.max(0, Math.min(cy, box[3]) - Math.max(cy - h, box[1]))
      return sum + (names.includes(who) ? 2 : own ? Math.min(1, (3 * size(box)) / size(own)) : 1) * over / size(box)
    }, 0)
    if (b.el !== el) b.free = places.free = [0, 0]
    const shot = n.stage.shots.findLastIndex((s) => s.t <= n.t), was = b.side, fresh = b.el !== el || b.shot !== shot
    if (fresh || covered(places[b.side]) > 0.12) {
      const cost = (side: Side) => covered(places[side]) + (side === 'above' ? 0 : side === 'free' ? 0.15 : side === 'below' ? 0.1 : 0.05) - (!fresh && side === b.side ? 0.1 : 0)
      // Where a face would be hidden on every side, as on a small screen, it goes to the nearest place that is empty.
      if (Math.min(...SIDES.map((side) => covered(places[side]))) > 0.12) {
        let least = Infinity
        for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
          const spot = inside((i / 6) * W, (j / 6) * H), all = covered(spot) + Math.hypot(spot[0] - x, spot[1] - y) / Math.max(W, H)
          if (all < least) { least = all; places.free = b.free = spot }
        }
      }
      b.side = (places.free[0] ? [...SIDES, 'free' as const] : SIDES).reduce((best, side) => (cost(side) < cost(best) ? side : best))
    }
    // It keeps to its place within a shot, and glides if it has to change it.
    const [tx, ty] = places[b.side], fade = Math.exp(-Math.abs(n.t - b.t) * 7)
    if (fresh) b.dx = b.dy = 0
    else if (b.side !== was) { b.dx += b.x - tx; b.dy += b.y - ty }
    b.dx *= fade; b.dy *= fade; b.x = tx; b.y = ty; b.el = el; b.shot = shot; b.t = n.t
    const cx = tx + b.dx, cy = ty + b.dy
    el.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) translate(-50%, -100%)`
    el.style.visibility = 'visible'
    el.style.setProperty('--tail', `${(x - cx + w / 2).toFixed(1)}px`)
    // The little tip points at the face, unless the edge of the picture has pushed the bubble away from it.
    const level = !behind && !!own && Math.abs(b.dx) + Math.abs(b.dy) < 6 && Math.abs((own[1] + own[3]) / 2 - (cy - h / 2)) < h / 2 - 14
    el.classList.toggle('from-left', level && b.side === 'right' && Math.abs(cx - w / 2 - own[2]) < 20)
    el.classList.toggle('from-right', level && b.side === 'left' && Math.abs(cx + w / 2 - own[0]) < 20)
    el.classList.toggle('far', behind || b.side !== 'above' || Math.abs(x - cx) > w / 2 - 26 || Math.abs(y - cy) > 24)
  }
  private bubble = { el: null as HTMLElement | null, shot: -1, side: 'above' as Side, free: [0, 0] as [number, number], t: 0, x: 0, y: 0, dx: 0, dy: 0 }
  private mouth = new THREE.Vector3(); private face = new THREE.Vector3()
  private spot = { x: 0, y: 0, k: 0 }
  /** How large a name is written. Asking the page at every frame would make it lay itself out again each time. */
  private sizing = new Map<HTMLElement, { key: string; size: [number, number] }>()
  private sized(el: HTMLElement, i: number) {
    const { stop, told, realm } = get(), key = `${realm}${told}${stop === i}${this.canvas.clientWidth}`, was = this.sizing.get(el)
    if (was?.key === key && was.size[0]) return was.size
    if (this.sizing.size > 20) this.sizing.clear()
    // React may write the name a moment later than the state says it.
    const size: [number, number] = [el.offsetWidth, el.offsetHeight]
    if (el.classList.contains('here') === (stop === i)) this.sizing.set(el, { key, size })
    return size
  }
  /** Writes the names of the stories above their islands, and notices which one the camera has drifted to. */
  private name() {
    const u = this.universe!, box = this.page.labels()
    if (u.realm !== get().realm) return // the next universe is still being built behind the clouds
    if (u.near !== get().stop && get().view === 'universe' && !this.busy) this.arrive(u.near)
    if (!box) return
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight, taken: number[][] = [], all = [...box.children] as HTMLElement[]
    // The nearest island first, then the others by how near they are to it: a name that would lie over another one waits.
    for (const i of [...all.keys()].sort((a, b) => Math.abs(a - u.near) - Math.abs(b - u.near) || b - a)) {
      const el = all[i], { x, y, k } = u.label(i, this.spot), size = this.sized(el, i), w = (size[0] / W) * 0.46, h = size[1] / H, top = y - h
      const on = k > 0.3 && x > 0.01 && x < 0.99 && y < 0.88 && (top > 76 / H || (top > 0 && x - w > 215 / W && x + w < 1 - 76 / W)) && !taken.some((r) => x - w < r[1] && x + w > r[0] && top < r[3] && top + h > r[2])
      if (on) taken.push([x - w, x + w, top, top + h])
      el.style.visibility = on ? 'visible' : 'hidden'
      if (on) { el.style.opacity = Math.min(1, 0.45 + k * 0.7).toFixed(2); el.style.transform = `translate(${(x * W).toFixed(1)}px, ${(y * H).toFixed(1)}px) translate(-50%, -100%) scale(${(0.72 + 0.28 * k).toFixed(3)})` }
    }
  }
  /** The words and the card that belong to this moment. */
  private tell(scene: Scene, t: number) {
    const line = scene.lines.find((l) => t >= l.from && t < l.to) ?? null, card = t > 0.8 && t < 5.2 && !this.onPlanet, s = get()
    if (line?.text !== s.line?.text) set({ line: line && { who: line.who, text: line.text, at: line.at ?? 'bottom' } })
    if (card !== s.card) set({ card })
  }
  private async cover(on: boolean, color?: string) {
    if (color) this.veil.style.background = color
    this.veil.style.transitionDuration = `${FADE}s`
    this.veil.style.opacity = on ? '1' : '0'
    await wait(FADE)
  }
  /** The clouds take over from the veil, which is only there for the clash and the endings. */
  private unveil() { this.veil.style.transitionDuration = '0s'; this.veil.style.opacity = '0' }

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
    const ahead = scenes.filter((s) => !!s), keep = new Set([...(get().open === 'story' ? UNIVERSE(get().realm) : []), ...ahead.flatMap((s) => s.needs)])
    for (const [id, stage] of this.built) if (!ahead.some((s) => s.id === id)) { this.built.delete(id); void stage.then((s) => s.dispose(), () => {}) }
    release(keep)
    for (const s of ahead) for (const n of s.needs) void load(n).catch(() => {})
  }
  /** Shows one scene from start to end. Resolves when it is over or was skipped. */
  private async show(scene: Scene, dark = '#0c0820', /** `null` leaves the last picture as it is. */ after: string | null = dark) {
    set({ line: null, card: false, title: scene.title, free: false, ended: false }); this.music.ready(scene.id)
    // If the next scene is slow to come, the clouds fly on until it is there.
    let flying = false
    const early = setTimeout(() => { flying = true; void clouds(true) }, 1100), closed = this.cover(true, dark).then(() => { if (!this.gone) this.prepare(scene) })
    let stage: Stage
    try { stage = await this.stageFor(scene) } finally { clearTimeout(early) }
    await closed
    if (this.gone) return
    this.music.play(MOOD[scene.id] ?? 'stars'); this.music.enter(scene.id, stage)
    this.theatre.show(stage)
    const over = new Promise<void>((done) => { this.now = { stage, scene, t: 0, done } })
    set({ view: 'scene', paused: false })
    this.draw()
    if (flying) { this.unveil(); void clouds(false) } else void this.cover(false)
    await over
    set({ line: null })
    if (after) await this.cover(true, after)
    set({ card: false })
  }
  private fail = (e: unknown) => { console.warn('The story could not be loaded.', e); if (!this.gone) { set({ failed: true }); void clouds(false) } }

  // -------------------------------------------------------------- the universe

  async story() {
    try {
      this.busy = true
      void clouds(true).then(() => { if (this.busy && !this.universe) this.cloak(true) }); this.unveil()
      // Someone who has begun comes back to the first planet they have not heard yet.
      await this.world(null)
      this.busy = false
      if (!this.gone) await this.sky(this.fresh())
    } catch (e) { this.fail(e) } finally { this.cloak(false) }
  }
  /** The first story here that has not been told, or the Crown after them all. */
  private fresh() { const { realm, told } = get(), i = around(realm).findIndex((_, k) => !(told & bit(realm, k))); return i < 0 ? around(realm).length : i }
  /** Builds the planets that everyone knows, or those of one king. Only one universe is kept at a time. */
  private async world(realm: Color | null) {
    set({ realm }); if (!isSmall()) warmSky(realm)
    if (this.universe?.realm === realm) return
    const before = this.universe, next = await (begun(realm) ?? new Universe(realm).build())
    if (this.gone) return next.stage.dispose()
    await this.theatre.ready(next.stage)
    this.universe = next
    before?.stage.dispose()
    if (isSmall()) forgetSkies(SKIES(realm))
  }
  private get scenes() { return around(get().realm) }
  /** How many places the camera can fly to: the stories, and the Crown at the end. */
  private get stops() { return this.scenes.length + 1 }
  /** Comes out of the clouds in front of a planet. */
  private async sky(stop: number) {
    this.now = null
    this.universe!.told = get().told; this.universe!.stand(stop)
    this.theatre.show(this.universe!.stage)
    this.music.play('stars'); this.music.enter('universe')
    set({ view: 'universe', line: null, card: false, paused: false, free: false, ended: false })
    this.arrive(stop)
    await this.reveal()
    store([...this.scenes, ...(get().realm ? [clash] : [])].flatMap((s) => s.needs))
  }
  /** The camera is at a planet now: its name is shown, and its files are fetched ahead. */
  private arrive(stop: number) {
    const next = this.scenes[stop], { realm } = get()
    set({ stop, title: next?.title ?? (realm ? VOW[realm] : 'Choose your side') })
    clearTimeout(this.ahead)
    this.ahead = setTimeout(() => { if (get().view === 'universe' && next) { this.prepare(next); void this.stageFor(next).catch(() => {}) } }, 500)
  }
  private ahead: ReturnType<typeof setTimeout> | undefined
  /** Flies to any planet, from any other. */
  visit(stop: number): void {
    if (this.busy || get().view !== 'universe') return
    if (stop === this.universe!.near) return this.begin()
    this.universe!.go(stop); this.arrive(stop); this.music.sound('gust')
  }
  /** One planet further round, or back. */
  turn(by: number) { this.visit((get().stop + by + this.stops) % this.stops) }
  begin(): void {
    const { view, stop, realm, told } = get(), last = this.scenes.length - 1
    if (view !== 'universe') return
    // The war waits until the king has told how it came to tonight.
    if (realm && stop > last && !(told & bit(realm, last))) return this.visit(last)
    void this.enter(stop)
  }

  // -------------------------------------------------------------- on a planet

  private async enter(stop: number) {
    if (this.busy || this.gone) return
    this.busy = true
    clearTimeout(this.ahead)
    try {
      if (get().view === 'universe' && (stop < this.scenes.length || get().realm)) { this.universe!.plunge(); this.music.sound('doors') }
      if (stop >= this.scenes.length) return await (get().realm ? this.charge() : this.choice())
      const scene = this.scenes[stop]
      this.music.ready(scene.id)
      set({ line: null, free: false, ended: false })
      // What is behind us is let go only once the clouds hide it.
      const closed = clouds(true).then(() => { if (this.gone) return; this.cloak(true); this.prepare(scene) }), coming = this.stageFor(scene)
      coming.catch(() => {})
      await closed
      const stage = await coming
      if (this.gone) return
      this.music.play(MOOD[scene.id] ?? 'stars'); this.music.enter(scene.id, stage)
      stage.release(false); stage.explorer!.drift = false; this.said.el = null
      this.theatre.show(stage)
      this.now = { stage, scene, t: 0, done: () => this.end(stop) }
      set({ view: 'scene', stop, title: scene.title, paused: false, card: false })
      await this.reveal()
      this.foresee(stage, stop, 3500)
    } catch (e) { this.fail(e) } finally { this.busy = false; this.cloak(false) }
  }
  /** The story of a planet is over. Its people go on with their day, and the player may stay. */
  private end(stop: number) {
    set({ told: get().told | bit(get().realm, stop), ended: true, line: null })
    const { stage } = this.now!
    if (!calm()) stage.explorer!.drift = !get().free
    if (!get().free) stage.release(true)
    const next = this.scenes[stop + 1] ?? (get().realm ? clash : null)
    for (const n of next?.needs ?? []) void load(n).catch(() => {})
    this.foresee(stage, stop, 1200, true)
  }
  /** The next story is built while the player is still in this one, so that it is there when they ask for it. A phone waits until the end: it has less room for two. */
  private foresee(stage: Stage, stop: number, after: number, ended = false) {
    const next = this.scenes[stop + 1] ?? (get().realm ? clash : null)
    clearTimeout(this.ahead)
    if (next && (ended || !isSmall())) this.ahead = setTimeout(() => { if (!this.busy && this.now?.stage === stage) void this.stageFor(next).catch(() => {}) }, after)
  }
  get onPlanet() { return !!this.now?.stage.explorer }
  /** Straight on to the next planet, without going through the sky. After the last one comes the choice, or the charge. */
  next() { if (get().view === 'scene' && this.now?.stage.explorer) void this.enter(get().stop + 1) }
  again() { if (get().view === 'scene' && this.now?.stage.explorer) void this.enter(get().stop) }
  /** Back up to the planets. */
  async home() {
    if (this.busy || !this.universe) return
    this.busy = true
    const { stop } = get()
    try {
      // Only the camera has to go back when a side was about to be chosen.
      if (get().view === 'choice') { const at = around(null).length; this.busy = false; this.universe!.go(at); this.music.enter('universe'); set({ view: 'universe' }); return this.arrive(at) }
      await clouds(true); this.cloak(true)
      await this.world(get().realm)
      this.busy = false
      if (!this.gone) await this.sky(stop)
    } catch (e) { this.busy = false; this.fail(e) } finally { this.cloak(false) }
  }
  /** From the planets of a king back to the choice between the two. */
  async rechoose() {
    if (this.busy || !get().realm || get().view !== 'universe') return
    this.busy = true
    try { await this.choice() } catch (e) { this.fail(e) } finally { this.busy = false }
  }
  /** Gives the camera to the player, or back to the story. */
  roam(free: boolean) {
    const { stage } = this.now ?? {}
    if (!stage?.explorer || get().view !== 'scene') return
    stage.explorer.drift = false
    if (stage.explorer.on !== free) stage.release(free)
    set({ free })
  }

  // -------------------------------------------------------------- the player's hand

  /** Skips to the end of what is being told. On an island life goes on there, and the next story can be opened. */
  skip() { const n = this.now; if (n?.scene && n.done && n.stage.explorer) { n.t = n.scene.seconds; return this.pause(false) } if (n?.scene && n.done && !n.stage.explorer) { const { done } = n; n.done = undefined; this.pause(false); done() } }
  pause(paused: boolean) { if (get().view === 'scene' && !get().ended) { set({ paused }); this.music.pause(paused) } }
  /** Turns, moves or zooms the view, among the planets or on one of them. */
  steer(how: 'turn' | 'move' | 'zoom', x: number, y = 0) {
    if (this.among) return this.universe?.steer(how, x, y)
    if (!this.now?.stage.explorer) return
    if (!get().free) this.roam(true)
    this.now.stage.explorer.steer(how, x, y)
  }
  /** Walks on a planet, or drifts among them, for as long as the keys are held. */
  walk(x: number, y: number, ahead: number, fast = false) {
    if (this.universe) { this.universe.walk.set(x, y, ahead).multiplyScalar(this.among ? 1 : 0); this.universe.fast = fast }
    const e = this.now?.stage.explorer
    if (!e || get().view !== 'scene') return
    if ((x || y || ahead) && !get().free) this.roam(true)
    e.walk.set(x, y, ahead); e.fast = fast
  }
  sway(x: number, y: number) { const s = this.now?.stage; if (s && !calm()) s.sway.set(x, y) }
  /** An island or a planet was pressed: the camera flies there. */
  pick(x: number, y: number) {
    const w = this.among ? this.universe?.pick(x, y) : null
    if (!w || this.busy) return
    if (w.side) this.weigh(w.side); else if (w.world !== undefined && get().view === 'universe') this.visit(w.world)
  }
  /** The camera is among the islands: on the way through the stories, or while a side is chosen. */
  private get among() { const { view } = get(); return !!this.universe && (view === 'universe' || view === 'choice') }
  /** Goes to a place on the ground of a planet. */
  goto(x: number, y: number) { const { stage } = this.now ?? {}; if (!stage?.explorer || get().view !== 'scene') return; this.roam(true); stage.explorer.visit(stage.camera, x, y) }
  hover(x: number, y: number) { const w = this.among ? this.universe?.pick(x, y) : null; this.canvas.style.cursor = w != null ? 'pointer' : 'grab' }

  // -------------------------------------------------------------- the choice

  /** Rises above the islands, to where the planets of the two kings hang side by side. The camera stays the player's. */
  private async choice() {
    for (const n of UNIVERSE('w')) void load(n).catch(() => {})
    if (isSmall()) storeSky(null, 'w', 'b'); else { warmSky('w'); warmSky('b') }
    const here = get().view === 'universe' && !get().realm
    if (!here) {
      await clouds(true); this.cloak(true)
      await this.world(null)
      if (this.gone) return
      this.now = null; this.universe!.told = get().told
      this.theatre.show(this.universe!.stage)
    }
    this.universe!.overlook(!here)
    this.music.play('stars'); this.music.enter('choice'); if (here) this.music.sound('gust')
    set({ view: 'choice', weighed: null, realm: null, stop: around(null).length, title: '', line: null, card: false, paused: false, free: false, ended: false })
    if (here) return
    await this.reveal()
  }
  /** The camera leans towards the planet that is being considered. */
  consider(side: Color | null) { if (this.universe) this.universe.lean = side === 'w' ? -1 : side === 'b' ? 1 : 0 }
  /** A side is pressed: the camera goes to its planet and waits until it is confirmed. Without a side it goes back between the two. */
  weigh(side: Color | null) {
    if (this.busy || get().view !== 'choice') return
    this.consider(null); if (side) this.universe!.approach(side); else this.universe!.overlook()
    this.music.sound(side ? 'soft-light' : 'gust'); set({ weighed: side })
  }
  /** A side is chosen: the camera flies to its planet and down into it, and the islands of its king come out of the clouds. */
  async choose(side: Color) {
    if (this.busy || get().view !== 'choice') return
    this.busy = true
    try {
      set({ view: 'flight' })
      this.universe!.depart(side); this.music.sound('gust')
      await wait(calm() ? 0.3 : 2.5)
      await clouds(true); this.cloak(true)
      await this.world(side)
      this.busy = false
      if (!this.gone) await this.sky(this.fresh())
    } catch (e) { this.busy = false; this.fail(e) } finally { this.cloak(false) }
  }
  /** The charge. It ends in white, and the match opens out of that. */
  private async charge() {
    const side = get().realm!
    this.struck = 0; set({ soon: true })
    await this.show(clash, side === 'w' ? '#fff3dc' : '#0c0820', null)
    if (this.gone) return
    this.strike(BLOW); this.strike(TAKEN) // if it was skipped
    set({ view: 'white' }) // nothing but the light, until the universe opens out of it
    this.leave(side)
  }
  private struck = 0
  /** The last blow: the match is set up behind it, and its light takes the picture over. */
  private strike(t: number) {
    const side = get().realm!
    if (t >= BLOW && this.struck < BLOW) { this.struck = BLOW; this.wake(side) }
    if (t >= TAKEN && this.struck < TAKEN) { this.struck = TAKEN; breach(side, clash.seconds - TAKEN - 0.1) }
  }

  // -------------------------------------------------------------- after a match

  /** How it ends. The board alone decides which ending is shown. */
  async finish(winner: Color | null) {
    const scene = ENDINGS[winner ?? 'draw']
    try { this.prepare(scene); await this.show(scene, winner === 'w' ? '#fff3dc' : '#0c0820', winner === 'w' ? '#ffeed3' : '#0c0820') } catch (e) { console.warn('A story scene could not be loaded.', e) }
    if (!this.gone) this.leave(null)
  }
  dispose() {
    this.gone = true; this.cloak(false)
    clearTimeout(this.ahead); void clouds(false)
    cancelAnimationFrame(this.frame); this.sizes.disconnect(); this.music.end()
    for (const s of this.built.values()) void s.then((x) => x.dispose(), () => {})
    this.universe?.stage.dispose()
    release(new Set(), true); if (isSmall()) forgetSkies()
    this.theatre.dispose()
  }
}
