import { useSettings } from '../settings'
import { create } from 'zustand'
import made from './book.json'
import { MOST, partOf, REST, trim, type Part } from './balance'
import { afterLabel } from './label'

/**
 * One sound engine for the whole game: the opening, the story, the sky and the match play through it.
 *
 *   sounds ─► fx ───┐
 *   places ─► air ──┼─► all ─► limiter ─► speakers
 *   buttons ─► ui ──┘
 *
 * `balance.ts` says which part a sound plays and how loud that part is. What is known here is when, where and how often
 * a sound is heard, and what makes way for what. Little is heard at once: that is clearer, and a busy computer can keep up.
 * The music does not pass through here; see `score.ts`. So each of the two has a loudness of its own in the settings.
 */
interface Entry { pack: string; takes: [number, number][]; /** Seconds from its start until the moment it is about. */ lead?: number; loop?: boolean; /** Its loudest moment, in LUFS. */ loud: number }
interface Book { packs: Record<string, number>; /** Changes with what is in a pack, so that no browser plays an old one that it has kept. */ marks: Record<string, string>; sounds: Record<string, Entry>; instruments: Record<string, [number, number, number][]> }
export const book = made as unknown as Book
export type Bus = 'fx' | 'air' | 'ui' | 'story'
export interface How {
  /** Seconds from now until the moment the sound is about, such as the blow in a swing. */ at?: number
  gain?: number; rate?: number
  /** -1 is left, 1 is right. */ pan?: number
  /** 0 is right here, 1 is on the horizon: softer, duller. */ far?: number
  bus?: Bus; /** Which take. */ take?: number
  /** Cuts it off after so many seconds, with a short fade. */ long?: number
  /** The scene asks for it by name: footsteps and other small sounds do not keep it out. */ told?: boolean
}
export interface Voice { name: string; part: Part; level: number; from: number; until: number; gain: GainNode; /** Fades out, now or at a later moment. */ stop(fade?: number, when?: number): void }

let ctx: AudioContext | null = null
let all: GainNode, end: AudioNode | undefined, ear: AnalyserNode | undefined
const buses = {} as Record<Bus, GainNode>
const ready = new Set<() => void>()

/** Whether anything can be heard at all: switched on, allowed by the browser, and the page in sight. */
export const audible = () => !!ctx && useSettings.getState().sound && !document.hidden
export const now = () => ctx?.currentTime ?? 0
export const context = () => ctx
/** Whether sound runs at this moment: allowed, and neither paused nor out of sight. */
export const flowing = () => audible() && !held.size
/** How loud everything that passes through here is: nothing while sound is off, and otherwise as the player likes it. */
const loudness = () => { const { sound, effects } = useSettings.getState(); return sound ? effects : 0 }
/** Runs once sound is allowed; at once if it already is. */
export function whenHeard(run: () => void) { if (ctx) run(); else ready.add(run) }

function wire(c: BaseAudioContext, out: AudioNode) {
  const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n }
  all = g(1, out)
  Object.assign(buses, { fx: g(1, all), air: g(1, all), ui: g(1, all), story: g(1, all) })
}
/** Sets the engine up on a context of its own, so that tests can hear it faster than real time. */
export function offline(c: OfflineAudioContext) { ctx = c as unknown as AudioContext; wire(c, c.destination) }

/** Whether the browser lets us be heard yet. It waits for the first press. */
export const useAwake = create<{ awake: boolean }>()(() => ({ awake: false }))

const held = new Set<string>()
let woken = -1
/** Whether it was this press that started the sound. */
export const wokenBy = (e: { timeStamp: number }) => e.timeStamp === woken
/** Everything stops where it is, and goes on from there. The match and the story each hold it for themselves. */
export function hold(yes: boolean, who: 'match' | 'story') { if (held.has(who) === yes) return; if (yes) { held.add(who); void ctx?.suspend().catch(() => {}) } else { held.delete(who); open() } }
function open(by?: Event) {
  if (!useSettings.getState().sound || document.hidden || held.size) return
  if (!ctx) {
    // Written a little ahead: too short to notice, and long enough that a busy picture does not tear the sound.
    try { ctx = new AudioContext({ latencyHint: ahead }) } catch { return }
    // Only the highest tips are held back, when many blows fall at once.
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -7; limit.knee.value = 5; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.16
    // The browser lifts everything behind a compressor; this takes that back.
    const back = ctx.createGain(); back.gain.value = 0.76
    limit.connect(back).connect(ctx.destination)
    end = back
    ear = ctx.createAnalyser(); ear.fftSize = 2048; back.connect(ear)
    wire(ctx, limit); all.gain.value = loudness()
    woken = by?.timeStamp ?? -1
    const c = ctx, tell = () => { if (c.state === 'running') useAwake.setState({ awake: true }) }
    c.addEventListener('statechange', tell)
    void ctx.resume().then(tell, () => {})
    for (const run of ready) run()
    ready.clear()
  } else void ctx.resume().catch(() => {}) // always: it may still say `running` while it is about to stop
}

// ---------------------------------------------------------------- coming back by itself

const again = new Set<() => void>(), samples = new Float32Array(2048)
/** Runs whenever the sound had to be set up anew. Whatever was playing is gone by then. */
export const whenRenewed = (run: () => void) => { again.add(run) }
/** A new context in place of one that has died. The recordings are kept. */
export function renew() {
  const old = ctx
  ctx = null; bowed = 0; begun.clear(); voices.clear()
  void old?.close().catch(() => {})
  open()
  if (ctx) for (const run of again) run()
}
let time = -1, moved = 0, loud = 0, renewed = -1e9, ahead = 0.08
/** When a stretch of steady playing began, by the clock on the wall and by the sound's own. */
let since = 0, sinceTime = 0
/** Once a second: should there be sound, and is there? Drivers, headphones and sleeping computers can all stop it. */
function watch() {
  const t = performance.now(), c = ctx
  if (!c || held.size || document.hidden || !useSettings.getState().sound) { moved = loud = t; since = 0; return }
  if (c.state !== 'running') void c.resume().catch(() => {})
  if (c.currentTime !== time) { time = c.currentTime; moved = t }
  let peak = 0
  ear!.getFloatTimeDomainData(samples)
  for (const v of samples) if (!(Math.abs(v) <= peak)) peak = Math.abs(v) // one broken number makes it NaN, and it stays so
  // Nothing at all is heard, although something is playing.
  if (peak > 1e-7 || !loudness() || ![...voices].some((v) => v.from < time - 1 && v.until > time && v.gain.gain.value > 0.02)) loud = t
  // The sound's own clock falls behind when the computer is too busy to keep up. Then more is written ahead.
  if (c.state !== 'running' || !since) { since = t; sinceTime = time }
  const late = t - since > 6000 && (time - sinceTime) * 1000 < (t - since) * 0.88 && ahead < 0.2
  if (t - since > 6000) { since = t; sinceTime = time }
  if (late) ahead = 0.24
  const dead = Number.isNaN(peak) || t - moved > 4000 || t - loud > 6000 || late
  if (t - moved > 4000 && c.state !== 'running') useAwake.setState({ awake: false }) // the button says so, and a press helps
  if (dead && t - renewed > 15000) { renewed = moved = loud = t; since = 0; renew() }
}
/** Browsers allow sound only after a press, so everything starts with the first one. A page that nobody sees is silent. */
export function startAudio() {
  // Some browsers allow it at once, for a page that is visited often. A context that is never heard finds out.
  try { const probe = new AudioContext(); setTimeout(() => { if (probe.state === 'running') open(); void probe.close() }, 250) } catch { /* no sound on this device */ }
  for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(e, open, { passive: true, capture: true })
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) void ctx.suspend(); else open() })
  setInterval(watch, 1000)
  useSettings.subscribe((s, was) => {
    if (s.sound === was.sound && s.effects === was.effects) return
    if (s.sound && !was.sound) open()
    if (!ctx) return
    all.gain.cancelScheduledValues(ctx.currentTime); all.gain.setTargetAtTime(loudness(), ctx.currentTime, 0.06)
    if (!s.sound) setTimeout(() => { if (!useSettings.getState().sound) void ctx!.suspend() }, 400)
  })
}
// ---------------------------------------------------------------- the recordings

/** Unpacking takes a computer's full strength, so two at a time, and what was asked for last comes first. */
const queue: (() => void)[] = []
let busy = 0
function unpack(b: ArrayBuffer) {
  return new Promise<AudioBuffer>((done, failed) => {
    queue.push(() => { busy++; const next = () => { busy--; queue.pop()?.() }; if (!ctx) { next(); return failed(new Error('no sound')) } ctx.decodeAudioData(b).then(done, failed).finally(next) })
    if (busy < 2) queue.pop()!()
  })
}
const packs = new Map<string, Promise<ArrayBuffer>>(), takes = new Map<string, Promise<AudioBuffer>>(), here = new Map<string, AudioBuffer>()
function pack(name: string) {
  let p = packs.get(name)
  if (!p) { p = fetch(`${import.meta.env.BASE_URL}sounds/${name}.mp3?v=${book.marks[name]}`).then((r) => { if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`); return r.arrayBuffer() }).then((b) => afterLabel(b, book.packs[name])); p.catch(() => packs.delete(name)); packs.set(name, p) }
  return p
}
function buffer(name: string, from: string, [at, long]: [number, number], loop = false) {
  let t = takes.get(name)
  if (!t) {
    t = pack(from).then((b) => unpack(b.slice(at, at + long))).then((b) => { const x = loop ? seamless(b) : b; if (takes.has(name)) here.set(name, x); return x })
    t.catch(() => takes.delete(name)); takes.set(name, t)
  }
  return t
}
const take = (name: string, i: number) => { const s = book.sounds[name]; return buffer(`${name}.${i}`, s.pack, s.takes[i], s.loop) }
/** Fetches these sounds, or whole packs, before they are needed. */
export function warm(...names: string[]) {
  if (!ctx) return
  for (const n of names) {
    if (n in book.packs) for (const [k, s] of Object.entries(book.sounds)) { if (s.pack === n && !s.loop && partOf(k) !== 'none') s.takes.forEach((_, i) => void take(k, i).catch(() => {})) }
    if (book.sounds[n] && partOf(n) !== 'none') book.sounds[n].takes.forEach((_, i) => void take(n, i).catch(() => {}))
  }
}
/** Lets go of what a part of the game needed, once it is over. */
export function forget(from: string) { for (const [n, s] of Object.entries(book.sounds)) if (s.pack === from) s.takes.forEach((_, i) => { takes.delete(`${n}.${i}`); here.delete(`${n}.${i}`) }) }
/** The same recording with its end melted into its beginning, so that it can go round without a seam. */
function seamless(b: AudioBuffer) {
  const fade = Math.floor(Math.min(b.length * 0.18, b.sampleRate * 1.6)), long = b.length - fade, loop = ctx!.createBuffer(b.numberOfChannels, long, b.sampleRate)
  for (let c = 0; c < b.numberOfChannels; c++) {
    const from = b.getChannelData(c), to = loop.getChannelData(c)
    to.set(from.subarray(0, long))
    for (let i = 0; i < fade; i++) { const k = i / fade; to[i] = from[i] * Math.sqrt(k) + from[long + i] * Math.sqrt(1 - k) }
  }
  return loop
}

// ---------------------------------------------------------------- playing

const voices = new Set<Voice>(), begun = new Map<Part, number>(), last = new Map<string, number>()
/** One of its takes, never the one that was just heard. */
function choose(name: string) {
  const n = book.sounds[name].takes.length, before = last.get(name) ?? -1
  const i = n < 2 ? 0 : (before + 1 + Math.floor(Math.random() * (n - (before < 0 ? 0 : 1)))) % n
  last.set(name, i)
  return i
}
/** Every sound that was played, for tests. */
export const heard: { name: string; at: number; gain: number }[] | null = import.meta.env.DEV ? [] : null

/** Plays one sound, never twice quite the same. */
export function play(name: string, how: How = {}): Voice | null {
  const s = book.sounds[name]
  if (!s) { if (import.meta.env.DEV) console.warn(`no sound "${name}"`); return null }
  const part = partOf(name)
  if (part === 'none' || (!(audible() && loudness()) && !(ctx instanceof OfflineAudioContext))) return null
  const c = ctx!, i = how.take ?? choose(name), b = here.get(`${name}.${i}`), asked = c.currentTime
  if (b) return start(name, b, how, 0)
  // Not there yet: heard as soon as it is, unless its moment has long passed.
  let v: Voice | null = null, off = false
  void take(name, i).then((b) => { const late = c.currentTime - asked; if (!off && audible() && (s.loop || late < 0.35 + (how.at ?? 0))) v = start(name, b, how, late) }).catch(() => {})
  return { name, part, level: 0, from: asked, until: asked, gain: buses.fx, stop: (f) => { off = true; v?.stop(f) } }
}
function start(name: string, b: AudioBuffer, how: How, late: number): Voice | null {
  const c = ctx!, s = book.sounds[name], part = partOf(name), { gain = 1, pan = 0, far = 0, bus = 'fx' } = how
  // A little higher or lower each time, but nothing that is in tune with the music.
  const loose = s.takes.length > 1 && !s.loop ? 0.94 + Math.random() * 0.12 : 1, rate = (how.rate ?? 1) * loose
  const due = c.currentTime + (how.at ?? 0) - late - (s.lead ?? 0) / rate, from = Math.max(c.currentTime, due), skip = Math.min((from - due) * rate, b.duration * 0.6)
  const level = gain * trim(name, s.loud) * (1 - 0.8 * far) * (how.told && (part === 'small' || part === 'air') ? 1 : room(part, name, from, gain))
  if (level < 0.004 && part !== 'bed') return null
  const src = c.createBufferSource(), g = c.createGain()
  src.buffer = b; src.loop = !!s.loop; src.playbackRate.value = rate
  g.gain.value = level
  let tail: AudioNode = src.connect(g)
  if (far > 0.04) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 350 + 15000 * (1 - far) ** 2.6; tail = tail.connect(f) }
  if (Math.abs(pan) > 0.03) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.9, Math.min(0.9, pan)); tail = tail.connect(p) }
  tail.connect(buses[bus])
  const until = src.loop ? Infinity : from + (b.duration - skip) / rate
  const voice: Voice = { name, part, level, from, until: how.long ? Math.min(until, from + how.long) : until, gain: g, stop(fade = 0.15, when = c.currentTime) {
    const t = Math.max(when, from); voice.until = t
    g.gain.cancelScheduledValues(when); g.gain.setTargetAtTime(0, t, fade / 4)
    try { src.stop(t + fade * 1.6) } catch { /* already over */ }
  } }
  src.onended = () => { voices.delete(voice); tail.disconnect() }
  if (skip > 0.02) { g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(level, from + 0.012) }
  src.start(from, skip)
  if (how.long) { const end = from + how.long; g.gain.setValueAtTime(level, end); g.gain.linearRampToValueAtTime(0, end + 0.3); src.stop(end + 0.35) }
  voices.add(voice)
  if (part === 'lead' && far < 0.5) bow(from + (s.lead ?? 0) / rate, Math.min(2.2, b.duration / rate))
  heard?.push({ name, at: from + (s.lead ?? 0) / rate - (skip ? skip / rate : 0), gain })
  return voice
}
/** Whether there is room for one more sound at that moment, from 0 to 1. What matters more pushes the rest back. */
function room(part: Part, name: string, from: number, gain: number) {
  if (part === 'bed') return 1
  const near = begun.get(part) ?? -1e9, on = [...voices].filter((v) => v.part !== 'bed' && v.from <= from + 0.05 && v.until > from), same = on.filter((v) => v.part === part)
  if (Math.abs(from - near) < REST[part] && !(name === 'hoof' && from - near > 0.1)) return 0
  // A quiet sound does not come in under a great one.
  const lead = on.find((v) => v.part === 'lead' && from - v.from < 1.6 && from >= v.from)
  if (lead && part !== 'lead' && part !== 'plain') return 0
  // What has been heard for a while is only an echo by now, and may be cut short.
  if (same.length >= MOST[part]) { const old = same.sort((a, b) => a.from - b.from)[0]; if (from - old.from < (part === 'lead' ? 0.3 : 0.9)) return 0; old.stop(0.25, from) }
  if (part === 'lead' && gain > 0.4) for (const v of on) if (v.part !== 'lead') v.gain.gain.setTargetAtTime(v.level * 0.35, from, 0.05)
  begun.set(part, from)
  return lead && part === 'plain' ? 0.55 : 1
}
/** The music steps back while something great is heard. */
let bowFrom = 0, bowed = 0, soft = 1, asked = 0
function bow(at: number, long: number) { if (at > bowed) bowFrom = at - 0.1; bowed = Math.max(bowed, at + long) }
/** How much of the music is left, from 0 to 1. */
export function softened() {
  const t = ctx?.currentTime ?? 0, p = performance.now(), dt = Math.min(0.2, (p - asked) / 1000), to = t >= bowFrom && t < bowed ? 0.5 : 1; asked = p
  soft += (to - soft) * (1 - Math.exp(-dt / (to < soft ? 0.08 : 0.5)))
  return soft
}
/** Everything of this group fades away. */
export function hush(names?: (name: string) => boolean, fade = 0.6) { for (const v of [...voices]) if (!names || names(v.name)) v.stop(fade) }

/** Places that are heard for as long as they are near: `level` is asked for again and again, and they swell and sink with it. */
export class Beds {
  private on = new Map<string, { voice: Voice; level: number }>()
  private bus: Bus
  private want: Record<string, number> = {}
  constructor(bus: Bus = 'air') { this.bus = bus; whenRenewed(() => { this.on.clear(); this.set(this.want) }) }
  /** Which places are heard now, and how loud. Whatever is not named fades out. */
  set(all: Record<string, number>, slow = 1.6) {
    // One place at a time: the one that is nearest.
    const [first] = Object.entries(all).sort((a, b) => b[1] - a[1]), before = [...this.on].find(([n]) => all[n] > (first?.[1] ?? 0) * 0.75), levels: Record<string, number> = before ? { [before[0]]: all[before[0]] } : first ? { [first[0]]: first[1] } : {}
    this.want = levels
    if (!ctx || !audible()) return
    // One that was cut off by something else begins again.
    for (const [name, b] of this.on) if (b.voice.until <= ctx.currentTime) this.on.delete(name); else if (!(levels[name] > 0.004)) { b.voice.stop(slow); this.on.delete(name) }
    for (const [name, level] of Object.entries(levels)) {
      if (!(level > 0.004)) continue
      const b = this.on.get(name)
      if (!b) {
        if (!here.has(`${name}.0`)) { void take(name, 0).then(() => { if (this.want === levels) this.set(levels, slow) }).catch(() => {}); continue } // it comes in once it is there
        const voice = play(name, { bus: this.bus })
        if (!voice) continue
        const g = voice.gain.gain, t = ctx.currentTime
        g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.setTargetAtTime(level * voice.level, t, slow / 3)
        this.on.set(name, { voice, level })
      } else if (Math.abs(b.level - level) > 0.015) { b.level = level; b.voice.gain.gain.setTargetAtTime(level * b.voice.level, ctx.currentTime, slow / 3) }
    }
  }
}
if (import.meta.env.DEV) Object.assign(window, { __audio: { heard, voices, context, renew, end: () => end } })
